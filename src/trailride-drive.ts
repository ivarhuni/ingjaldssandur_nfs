import { maydayFrom } from './rescue-call'
import { tr } from './i18n'
import type { Car, Drive, Tune } from './types'
import { road624 } from './road-624'
import { RoamDrive } from './roam-drive'
import { terrainFor } from './terrain-height'

export type TrailKind='quad'|'six'|'sled'
export type TrailPhase='intro'|'drive'|'outro'|'done'
type Point={x:number,z:number}
type Station=Point&{stop:boolean}
type Vertex=readonly [number,number,1?]
const road=(from:number,to:number):Vertex[]=>{
  const vertices:Vertex[]=[]
  for(let i=from;i<=to;i+=12){
    const {x,z}=road624.at(i).position
    vertices.push([x,z])
  }
  return vertices
}

// These three expeditions are invented play routes in the existing 624 world.
// Short sections follow the road where the mountains and Áin narrow the way.
const journeys:Record<TrailKind,Vertex[]>={
  quad:[
    [18,5],[54,12],[125,60,1],[226,78],[292,31],[315,-62,1],
    [261,-164],[179,-223],[148,-353,1],[201,-497],[226,-636],
    [142,-741,1],[61,-806],[0,-964],[80,-1063,1],[6,-1089],
    [-45,-1063],[-30,-1021,1],[17,-957],[-42,-813],[-43,-691,1],
    [-54,-495],[-40,-300],[-68,-224,1],[8,-138],[99,-117],[111,-27],[63,22],[29,10,1],
  ],
  six:[
    [-645,-1245],[-584,-1164],[-547,-942],[-593,-811],[-673,-738,1],
    [-732,-814],[-702,-1015],[-570,-1127],...road(7710,7880),[-743,-1389],[-837,-1607],
    [-947,-1821],[-954,-2076],[-1025,-2300],[-1038,-2486],[-1100,-2653,1],
    [-1022,-2719],[-780,-2705],[-662,-2601],[-583,-2428],[-505,-2293],
    [-509,-2087],[-602,-1964],[-642,-1860,1],[-573,-1699],[-504,-1592],
    ...road(7730,7910).reverse(),[-645,-1240,1],
  ],
  sled:[
    [1786,4517],[1645,4435],[1593,4283,1],[1725,4106],[1848,4008,1],
    [1945,3795],[1878,3566,1],[1705,3407],[1653,3298],[1610,3184,1],
    [1590,3018],[1530,2930],[1422,2842,1],[1393,2696],[1503,2507,1],
    [1429,2343],[1279,2279],[1123,2388,1],[967,2479],[847,2438],[802,2328,1],
    [925,2223],[931,2115],[845,2072,1],[770,1980],...road(3950,4605),[592,1399,1],
    [597,1210],[454,1033,1],[318,910],[230,806],[287,680,1],
    [344,538],[299,402],[195,326,1],[129,197],[169,114],[123,38,1],[49,21],[16,4,1],
  ],
}

const gap=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
const heading=(a:Point,b:Point)=>Math.atan2(b.x-a.x,a.z-b.z)
const wrap=(r:number)=>Math.atan2(Math.sin(r),Math.cos(r))
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
const speed:Record<TrailKind,number>={quad:22,six:24,sled:33}
function makeRoute(kind:TrailKind) {
  const vertices=journeys[kind]
  const path:Station[]=[]
  const stops:number[]=[]
  for(let i=0;i<vertices.length;i++) {
    const [x,z,stop]=vertices[i]
    if(i){
      const [x0,z0]=vertices[i-1]
      const count=Math.ceil(Math.hypot(x-x0,z-z0)/5)
      for(let j=1;j<count;j++)path.push({x:x0+(x-x0)*j/count,z:z0+(z-z0)*j/count,stop:false})
    }
    if(stop)stops.push(path.length)
    path.push({x,z,stop:!!stop})
  }
  const limits=new Float32Array(path.length)
  const distances=new Float32Array(path.length)
  for(let i=path.length-2;i>=0;i--) {
    const at=path[i]
    const turn=Math.abs(wrap(heading(path[Math.max(0,i-4)],at)-heading(at,path[Math.min(path.length-1,i+4)])))
    const next=gap(path[i+1],at)
    const cap=kind==='six'&&at.stop?0:turn>1?9:turn>.5?13:turn>.22?18:speed[kind]
    limits[i]=Math.min(cap,Math.sqrt(limits[i+1]**2+7*next))
    distances[i]=distances[i+1]+next
  }
  return {path,stops,limits,distances}
}
export const trailRoutes={quad:makeRoute('quad'),six:makeRoute('six'),sled:makeRoute('sled')}
export const trailTitle=(kind:TrailKind)=>kind==='quad'?tr('Quad · The lost bells','Fjórhjól · Týndu bjöllurnar'):
  kind==='six'?tr('Six-wheeler · Gummi’s workshop','Sexhjól · Verkstæði Gumma'):
  tr('Snowmobile · Star trail','Snjósleði · Stjörnuslóð')

type Store=Pick<Storage,'getItem'|'setItem'>
function storage() {try{return typeof window==='undefined'?undefined:window.localStorage}catch{return undefined}}
const key=(kind:TrailKind)=>'sandur.trail.'+kind+'.v1'
export function readTrail(kind:TrailKind,store:Store|undefined=storage()){
  const fresh={target:0,score:0,best:0}
  try{
    const record=JSON.parse(store?.getItem(key(kind))||'null')
    const valid=(n:unknown,limit:number)=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=limit
    const count=trailRoutes[kind].stops.length
    if(valid(record?.best,count*3)) fresh.best=record.best
    if(valid(record?.target,count-1) && valid(record?.score,record.target*3)) {
      fresh.target=record.target
      fresh.score=record.score
    }
  }catch{ /* Private profiles can still ride. */ }
  return fresh
}

// Seconds: the opening leaves by itself, or for a held pedal a little earlier.
// The welcome home stays for its line. A stop waits a moment with the machine
// at rest, then the thing comes aboard by itself.
const opening=4,opened=1,farewell={quad:8,six:3,sled:3},settled=1
/** Seconds between two hops the player asks for. */
const again=1
/** With no key for this long the game drives on by itself, slowly. */
export const idleHelp=20
const hop=.92

export class TrailDrive {
  readonly run:RoamDrive
  readonly route
  phase:TrailPhase='intro'
  target=0
  cursor=0
  score=0
  best=0
  lift=0
  winch=0
  /** Seconds in this phase. */
  time=0
  /** Seconds since any key or pedal was used on the way. */
  idle=0
  private lostTime=0
  private rest=0
  private wait=0
  private before=Infinity
  private readonly top:number

  constructor(readonly kind:TrailKind,car:Car,tune:Tune,resume=true,private readonly store:Store|undefined=storage()) {
    this.route=trailRoutes[kind]
    // The three trail rigs steer faster than the road bike in the paddock,
    // with independent gearing for the loaded hauler and the descending sled.
    this.top=speed[kind]
    this.run=new RoamDrive(terrainFor(road624),{...car,topSpeed:this.top*3.6,grip:1.23,
      acceleration:kind==='sled'?13:kind==='six'?7.2:10.4},tune)
    const saved=readTrail(kind,store)
    this.best=saved.best
    if(resume && saved.target) {
      this.target=saved.target
      // Rides saved before every stop counted one may hold more.
      this.score=Math.min(saved.score,saved.target)
      this.phase='drive'
    }
    this.place()
  }
  get next(){return this.route.stops[this.target]}
  get goal(){return this.route.path[this.next]}
  get distance(){return gap(this.run,this.goal)}
  get home(){return this.target===this.route.stops.length-1}
  get stopped(){return this.distance<7 && (this.kind==='six'||this.home)}
  get altitude(){return 4.9*this.lift*(hop-this.lift)}

  private save(finish=false){
    if(finish)this.best=Math.max(this.best,this.score)
    try{this.store?.setItem(key(this.kind),JSON.stringify({target:finish?0:this.target,score:finish?0:this.score,best:this.best}))}
    catch{ /* Progress remains in this ride. */ }
  }

  private place() {
    const {run,route}=this
    const index=this.target?route.stops[this.target-1]:0
    this.cursor=index+1
    this.lostTime=this.winch=this.lift=this.rest=this.wait=0
    this.before=Infinity
    run.update(0,{reset:true,throttle:0,steer:0,boost:false,brake:0,clutch:0,
      shiftUp:false,shiftDown:false,handbrake:false})
    const point=route.path[index]
    run.x=point.x
    run.z=point.z
    run.yaw=heading(point,route.path[this.cursor])
    this.refill()
  }
  // The quad has no nitro at all.
  private refill(){this.run.nitro=this.kind==='quad'?0:1}

  advance(){
    if(this.phase==='intro') {this.phase='drive';this.save()}
    else if(this.phase==='outro')this.phase='done'
    else return
    this.time=0
  }

  private collect(){
    this.score++
    this.refill()
    if(this.home){
      this.phase='outro'
      this.time=0
      this.run.speed=this.run.steer=0
      this.run.boosting=false
    }else {
      this.cursor=this.next+1
      this.target++
    }
    this.winch=this.rest=0
    this.before=Infinity
    this.save(this.phase==='outro')
  }

  private guide() {
    const {run,route,next}=this
    // Rejoin the route after a detour without pulling the tyres back to it.
    const start=this.target?route.stops[this.target-1]:0
    let best=Infinity,index=this.cursor
    for(let j=start;j<=next;j++) {
      const p=route.path[j]
      const d=(run.x-p.x)**2+(run.z-p.z)**2
      if(d<best){best=d;index=j}
    }
    const lead=clamp(run.speed*.6,6,20)
    while(index<next && gap(run,route.path[index])<lead)index++
    this.cursor=index
    return route.path[index]
  }

  update(dt:number,input:Drive) {
    this.time+=dt
    this.wait=Math.max(0,this.wait-dt)
    this.lift=Math.max(0,this.lift-dt)
    if(this.phase!=='drive') {
      if(input.item || (this.phase==='intro'?this.time>=opening || this.time>=opened&&input.throttle>.3:
        this.phase==='outro'&&this.time>=farewell[this.kind]))this.advance()
      return
    }
    const {run,route}=this
    if(input.reset){maydayFrom('call',run);this.idle=0;this.place();return}
    const asleep=input.throttle<=.01&&Math.abs(input.steer)<.08&&!input.brake&&!input.item&&!input.boost&&!input.handbrake
    this.idle=asleep?this.idle+dt:0
    if(this.idle>idleHelp)input={...input,throttle:.4}
    const point=this.guide()
    const error=wrap(heading(run,point)-run.yaw)
    const auto=Math.abs(input.steer)<.08&&input.throttle>.01&&!input.brake
    const waiting=this.stopped
    if(this.kind==='six') {
      // The thing comes aboard by itself; the button only fetches it sooner.
      this.rest=waiting&&!this.home&&Math.abs(run.speed)<.35?this.rest+dt:0
      if(waiting&&!this.home&&!this.winch&&(input.item||this.rest>=settled))this.winch=.01
    } else if(this.kind==='sled'&&run.speed>4&&!this.lift) {
      // Up through the star by itself, and as often as he likes in between.
      // From as far off that the top of the hop is where the star hangs.
      const star=!this.home&&this.distance<Math.min(14,2.3+run.speed*.45)
      if(star||input.item&&!this.wait){this.lift=hop;this.wait=again}
    }
    if(waiting && (!input.brake || this.winch || run.speed>.35)) {
      // Even a boosted manual approach that just clips the ring should park.
      // Constrain coasting to the remaining chord, leaving room for steering
      // to unwind. The driver can still back away from an unloaded pickup.
      const along=Math.sign(run.speed)*((this.goal.x-run.x)*Math.sin(run.yaw)-(this.goal.z-run.z)*Math.cos(run.yaw))
      const room=along+Math.sqrt(Math.max(0,along*along+49-this.distance**2))
      run.speed=Math.sign(run.speed)*Math.min(Math.abs(run.speed),Math.sqrt(32*room))
      run.update(dt,{...input,steer:0,throttle:0,handbrake:true,boost:false})
      if(this.home && Math.abs(run.speed)<.25)this.collect()
      else if(this.winch){
        this.winch+=dt*.68
        if(this.winch>=1)this.collect()
      }
      return
    }
    const lost=auto && Math.abs(error)>.9 && gap(run,point)<30
    this.lostTime=lost?this.lostTime+dt:0
    const limit=lost?6:Math.max(5,route.limits[this.cursor])
    const boost=input.boost && this.kind!=='quad' && (!auto || limit>=this.top*.92)
    const throttle=auto?Math.min(input.throttle,limit/this.top):input.throttle
    run.update(dt,{...input,boost,throttle,steer:auto?clamp(error*2.9,-1,1):input.steer})
    if(run.recovered||this.lostTime>4){
      if(!run.recovered)maydayFrom('stuck',run)
      this.place()
      return
    }
    if(this.home || this.kind==='six')return
    // The sled takes its star where it flies through it, not on the way there.
    const {distance}=this
    if(distance<9 && (this.kind==='quad' || distance<2.2 || distance>this.before))this.collect()
    else this.before=distance
  }
}
