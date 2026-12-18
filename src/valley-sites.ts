import { airstripFrame } from './airstrip'
import { bridge } from './descent'
import { descentDrives } from './descent-drives'
import { road624 } from './road-624'
import { roamStart, type RoamDrive } from './roam-drive'
import type { AtlasId } from './story-atlas'
import type { Drive } from './types'

type Point={x:number,z:number}
type Node=Point & {links:number[]}
export type ValleySite=Point & {at:number,yaw:number,ids:readonly AtlasId[]}
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
const heading=(a:Point,b:Point)=>Math.atan2(b.x-a.x,a.z-b.z)
const wrap=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle))
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))

// 624, its bridge, the Hraun and Samkomuhúsið lanes and the old strip use
// the same survey frames as Free Roam and Christmas. The turnouts, meadow
// links and festival signs are play placements near each activity.
function network() {
  const nodes:Node[]=[],sites:ValleySite[]=[]
  function node(x:number,z:number,prev?:number) {
    const index=nodes.length
    nodes.push({x,z,links:prev===undefined?[]:[prev]})
    if(prev!==undefined)nodes[prev].links.push(index)
    return index
  }
  function branch(start:number,...path:number[][]) {
    for(const [x,z] of path) {
      const p=nodes[start],n=Math.ceil(distance(p,{x,z})/5)
      for(let j=1;j<=n;j++)start=node(p.x+(x-p.x)*j/n,p.z+(z-p.z)*j/n,start)
    }
    return start
  }
  function stop(at:number,...ids:AtlasId[]) {
    const {x,z}=nodes[at]
    sites.push({x,z,at,yaw:heading(nodes[at],nodes[nodes[at].links[0]]),ids})
    return at
  }
  const frame=road624.at(0)
  const road=(d:number)=>d/5
  for(let d=0;d<=8910;d+=5) {
    const {x,z}=road624.at(d,frame).position
    node(x,z,d?road(d)-1:undefined)
  }
  const meadow=branch(road(5980),[141,220],[115,92])
  const brekka=branch(meadow,[56,11])
  const start=branch(brekka,[roamStart.x,roamStart.z])
  stop(branch(start,[-22,7]),'year')
  stop(branch(start,[-17,34],[-56,61]),'fishing')
  stop(branch(brekka,[76,13]),'shepherd')
  stop(branch(meadow,[128,39]),'quad')
  stop(road(6365),'roadworks')
  stop(branch(road(6230),...descentDrives[0].points.slice(1,-1),[64,688]),'christmas')
  stop(branch(road(7300),[-452,-769],[-687,-769]),'kubb')
  stop(branch(road(7800),[-518,-1262],[-635,-1262]),'bakery','six')
  const strip=airstripFrame(road624).at(27)
  stop(branch(road(7875),[strip.x,strip.z]),'heli','plane','haywing')
  stop(branch(road(8910),[-695,-2397],[-754,-2408],[-831,-2420],[-865,-2465],
    [-879,-2506],[-895,-2615],[-920,-2709]),'birds')
  stop(road(8290),'plough')
  stop(road(25),'sled')
  return {nodes,sites,start}
}
let cached:ReturnType<typeof network>|undefined
const routes=()=>cached??=network()
export function valleySites(){return routes().sites}
const siteFor=(id:AtlasId)=>valleySites().find(s=>s.ids.includes(id))!
const deck=road624.at(bridge).position

// The road and its spurs form a tree. Walk outwards from the selected
// destination once. Every lane then has a next turn, remaining distance,
// and a safe approach speed in the right direction, including return trips.
export class ValleyRoute {
  private readonly net=routes()
  private readonly next=new Int32Array(this.net.nodes.length)
  private readonly depth=new Int32Array(this.net.nodes.length)
  private readonly metres=new Float32Array(this.net.nodes.length)
  private readonly speed=new Float32Array(this.net.nodes.length)
  private nearest=0
  private manual=0
  private steering=0
  private lost=0
  private departure?:ValleySite
  target:AtlasId
  goal:ValleySite
  nearby?:ValleySite
  selected:AtlasId
  guided=false
  remaining=0
  bearing=0
  constructor(target:AtlasId) {
    this.goal=siteFor(target)
    this.target=this.selected=target
    this.route(target)
  }

  route(id:AtlasId) {
    this.goal=siteFor(id)
    if(this.goal===this.departure)this.departure=undefined
    this.target=this.selected=id
    const {nodes}=this.net
    const queue=[this.goal.at]
    this.next[this.goal.at]=this.goal.at
    this.depth[this.goal.at]=0
    this.metres[this.goal.at]=this.speed[this.goal.at]=0
    for(let i=0;i<queue.length;i++) {
      const at=queue[i],p=nodes[at]
      for(const j of p.links) {
        if(j===this.next[at])continue
        const q=nodes[j],step=distance(p,q)
        queue.push(j)
        this.next[j]=at
        this.depth[j]=this.depth[at]+1
        this.metres[j]=this.metres[at]+step
        const delta=at===this.goal.at?0:Math.abs(wrap(heading(q,p)-heading(p,nodes[this.next[at]])))
        const cap=delta>.38?7:delta>.14?12:delta>.065||distance(q,deck)<42?18:delta>.03?27:43
        this.speed[j]=Math.min(cap,Math.sqrt(this.speed[at]**2+step*12))
      }
    }
  }

  private ahead(steps:number) {
    let i=this.nearest
    for(let k=0;k<steps;k++)i=this.next[i]
    return i
  }
  mark(index:number) {
    // Keep each chevron on a fixed piece of ground as the car drives by.
    const first=(this.depth[this.nearest]+1)%3+2
    const i=this.ahead(first+index*3)
    const p=this.net.nodes[i]
    return this.metres[i]>9?{x:p.x,z:p.z,yaw:heading(p,this.net.nodes[this.next[i]])}:undefined
  }
  private place(run:RoamDrive,at:number) {
    const {nodes}=this.net
    this.nearest=at
    run.update(0,{reset:true,throttle:0,steer:0,brake:0,handbrake:false,clutch:0,boost:false,
      shiftUp:false,shiftDown:false})
    const p=nodes[at]
    run.x=p.x; run.z=p.z
    run.yaw=heading(p,nodes[this.ahead(3)])
    run.nitro=1
    this.lost=this.manual=0
    this.observe(run)
  }
  start(run:RoamDrive,from?:AtlasId) {
    const at=from?siteFor(from).at:this.net.start
    if(from&&at!==this.goal.at)this.departure=siteFor(from)
    // Revisit a neighbouring job at the same farm from its approach lane.
    let launch=at
    if(at===this.goal.at)for(let i=0;i<7;i++) {
      const neighbours=this.net.nodes[launch].links
      launch=neighbours.find(n=>this.depth[n]>this.depth[launch])??launch
    }
    this.place(run,launch)
  }
  observe(run:RoamDrive) {
    const {nodes,sites}=this.net
    let best=Infinity
    for(let i=0;i<nodes.length;i++) {
      const dx=nodes[i].x-run.x,dz=nodes[i].z-run.z
      const gap=dx*dx+dz*dz
      if(gap<best){best=gap;this.nearest=i}
    }
    this.remaining=this.metres[this.nearest]+Math.sqrt(best)
    const look=this.ahead(clamp(Math.round(Math.abs(run.speed)*.14),2,7))
    this.bearing=wrap(heading(run,nodes[look])-run.yaw)
    if(this.departure && distance(this.departure,run)>18)this.departure=undefined
    const site=sites.find(s=>s!==this.departure && distance(s,run)<18)
    if(site!==this.nearby) {
      this.nearby=site
      this.selected=site && site!==this.goal?site.ids[0]:this.target
    }
  }
  get grouped(){return !!this.nearby && this.nearby.ids.length>1}
  choose(dir:number) {
    const ids=this.nearby?.ids
    if(ids)this.selected=ids[(ids.indexOf(this.selected)+dir+ids.length)%ids.length]
  }
  cycle() {
    const {sites}=this.net
    this.route(sites[(sites.indexOf(this.goal)+1)%sites.length].ids[0])
  }
  controls(dt:number,run:RoamDrive,input:Drive):Drive {
    if(input.reset||run.recovered&&distance(run,this.net.nodes[this.nearest])>30) {
      this.place(run,this.nearest)
      return {...input,steer:0,reset:false,handbrake:true}
    }
    const turn=Math.abs(input.steer)>.45?Math.sign(input.steer):0
    const choosing=this.grouped && Math.abs(run.speed)<1 && !input.throttle
    if(choosing && turn && turn!==this.steering)this.choose(turn)
    this.steering=turn
    this.manual=(!choosing && Math.abs(input.steer)>.09)?.85:Math.max(0,this.manual-dt)
    this.guided=this.manual===0 && input.throttle>.01 && !input.brake && !input.handbrake
    if(!this.guided) {
      this.lost=0
      return choosing?{...input,steer:0}:input
    }
    if(distance(run,this.goal)<13) {
      this.lost=0
      return {...input,throttle:0,steer:0,brake:0,boost:false,handbrake:true}
    }
    const error=Math.abs(this.bearing)
    const off=distance(run,this.net.nodes[this.nearest])
    this.lost=error>1.3||off>28?this.lost+dt:0
    if(this.lost>3) {
      this.place(run,this.nearest)
      return {...input,steer:0,throttle:0,boost:false}
    }
    const limit=Math.min(this.speed[this.nearest],error>.54?7:error>.28?15:off>8?19:50)
    const boost=input.boost&&limit>25
    return {...input,steer:clamp(2.5*this.bearing,-1,1),boost,
      throttle:Math.min(Math.max(input.throttle,.25),limit/64),
      brake:run.speed>limit*(boost?1.14:1.055)+.2?1:0}
  }
}
