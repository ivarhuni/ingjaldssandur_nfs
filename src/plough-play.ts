import { write } from './party/album'
import { tr } from './i18n'
import { performance } from './performance'
import { descentLength, runout } from './descent'
import { road624 } from './road-624'
import { RoamDrive } from './roam-drive'
import type { StoryLine, StorySpeaker } from './story-book'
import { storyVoiceClips } from './story-voices'
import { terrainFor } from './terrain-height'
import type { Car, Drive, Tune } from './types'
import { closing } from './closing'

// Mission 16, Ljósin á Sæbóli. The red Massey ploughs the last 900 m of road
// 624 and the spur into Sæból. Small drifts burst at any speed. A big drift
// is three slices: a slow hit bites one and holds the tractor back, a fast
// square hit bursts all three. Nothing here fails, and every press of the
// pedal gets through, whatever the stick does. Each frame runs in equal
// sub-steps of at most 1/120 s (dt/ceil(120 dt), so 6.67 ms at 50 Hz); the
// bites, bursts and lamps come out the same at 30, 60 and 120 Hz.

export const ploughTuning={
  guidedCap:8.2, manualCap:11.5, burstSpeed:9.6,
  boostAdd:5.5, boostTime:2.2, bite:2.2, slice:1.7,
  lampEvery:45, lampLead:12, callWait:9, length:900,
  // The first lamp's station. Every lamp then stands 45 m on, which keeps
  // each one at least 5 m clear of every drift and 10 m clear of a big one.
  lampStart:55,
  idleWait:20, idlePedal:.8,
} as const

// Seconds after the tractor parks. The camera looks back up the lit road,
// Bettý switches on Sæból, and only once the church strings have run round
// the roof does a press finish: a press before that hurries nothing. Without
// a press it ends by itself.
// That is the story, where she gives her spare wheel away. On a visit there is
// one picture: she is at the switch, Sæból lights up, and the blanket has them.
export const ploughOutro={lookBack:3.8, lights:6.6, line:8, ready:10.2, end:13} as const
const visitOutro={lookBack:0, lights:.5, line:.6, ready:.8, end:closing} as const
// The surveyed road ends here; the plough takes it to its end, as the
// Christmas drive does, then turns up Sæból's farm track.
export const roadEnd=descentLength+runout

type Point={x:number,z:number}
export type DriftSize='small'|'big'
export type Drift={readonly index:number,readonly s:number,readonly size:DriftSize,readonly x:number,readonly z:number,
  readonly yaw:number,readonly slices:{readonly s:number,alive:boolean}[],gone:boolean,gold:boolean,touched:boolean,bites:number}
export type Lamp={readonly index:number,readonly s:number,readonly side:-1|1,readonly x:number,readonly z:number,lit:boolean}
export type Skittle={readonly index:number,readonly s:number,readonly off:number,readonly x:number,readonly z:number,alive:boolean}
export type PloughEvent=
  |{type:'burst',drift:number,gold:boolean,size:DriftSize,speed:number}
  |{type:'bite',drift:number,slice:number,speed:number}
  |{type:'lamp',lamp:number}
  |{type:'skittle',skittle:number,speed:number}
  |{type:'sink',drift:number}
  |{type:'boost'}|{type:'answer'}|{type:'parked'}|{type:'lights'}|{type:'line',id:string}
export type PloughPhase='drive'|'outro'|'done'

// Along the route, in metres from the start of the run (the prototype's
// stations on its 900 m valley; the fourth big drift sits 5 m on, clear of
// the lamp at 685 m).
const driftPlan:[number,DriftSize][]=[[120,'small'],[215,'big'],[300,'small'],[380,'big'],[455,'small'],
  [540,'big'],[612,'small'],[695,'big'],[770,'small'],[845,'big']]
const skittlePlan:[number,number][]=[[598,-1.5],[610,2.6],[622,.9],[634,-2.6],[646,-.8],[658,2.4]]

const gap=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
// RoamDrive's forward is (sin yaw, -cos yaw).
const heading=(a:Point,b:Point)=>Math.atan2(b.x-a.x,a.z-b.z)
const wrap=(r:number)=>Math.atan2(Math.sin(r),Math.cos(r))
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
const smooth=(a:number,b:number,v:number)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)}

// The surveyed road down to its end at 8910 m, then the farm spur Christmas
// already drives to the yard at Sæból, resampled every metre. `roadEnd`
// is where the road part stops and the farm track begins.
function makeRoute() {
  const spur=[{x:-695,z:-2397},{x:-754,z:-2408},{x:-831,z:-2420},{x:-865,z:-2465},{x:-891,z:-2494}]
  let length=0
  for(let i=1;i<spur.length;i++)length+=gap(spur[i-1],spur[i])
  const frame=road624.at(0)
  // `at` writes into the frame it is given: copy the end out first.
  const {x:lx,z:lz}=road624.at(roadEnd,frame).position,last={x:lx,z:lz}
  length+=gap(last,spur[0])
  const from=roadEnd-(ploughTuning.length-length)
  const corners:Point[]=[]
  for(let d=from;d<roadEnd;d+=2){const {x,z}=road624.at(d,frame).position;corners.push({x,z})}
  corners.push(last)
  const metres=[0]
  for(let i=1;i<corners.length;i++)metres.push(metres[i-1]+gap(corners[i-1],corners[i]))
  const road=metres.at(-1)!
  corners.push(...spur)
  for(let i=metres.length;i<corners.length;i++)metres.push(metres[i-1]+gap(corners[i-1],corners[i]))
  const total=metres.at(-1)!
  const count=Math.round(total)
  const xs=new Float64Array(count+1),zs=new Float64Array(count+1)
  let k=1
  for(let i=0;i<=count;i++) {
    const d=i*total/count
    while(k<corners.length-1 && d>metres[k])k++
    const t=(d-metres[k-1])/(metres[k]-metres[k-1])
    xs[i]=corners[k-1].x+(corners[k].x-corners[k-1].x)*t
    zs[i]=corners[k-1].z+(corners[k].z-corners[k-1].z)*t
  }
  const step=total/count
  return {xs,zs,step,length:total,count,road,from}
}
export type PloughRoute=ReturnType<typeof makeRoute>
let cached:PloughRoute|undefined
export const ploughRoute=()=>cached??=makeRoute()

export type RoutePoint={x:number,z:number,yaw:number}
// Writes the point s metres along the route into `out`: the guidance reads
// one every sub-step, so it never allocates.
export function routeInto(route:PloughRoute,s:number,out:RoutePoint) {
  const f=clamp(s/route.step,0,route.count),i=Math.min(route.count-1,Math.floor(f)),t=f-i
  out.x=route.xs[i]+(route.xs[i+1]-route.xs[i])*t
  out.z=route.zs[i]+(route.zs[i+1]-route.zs[i])*t
  out.yaw=Math.atan2(route.xs[i+1]-route.xs[i],route.zs[i]-route.zs[i+1])
  return out
}
export const routeAt=(route:PloughRoute,s:number)=>routeInto(route,s,{x:0,z:0,yaw:0})

function say(id:string,speaker:StorySpeaker,is:string,en:string) {
  return {id,speaker,get text() {return tr(en,is)}}
}
export type PloughLine=StoryLine & {readonly id:string}
// Bettý's call comes over the radio while the tractor can already move.
// A line is on the glass while it is spoken: one without a recording is not shown.
export const ploughLines={
  b1:say('b1','betty','Brekka, Brekka, Sæból kallar. Allt er á kafi í snjó hjá mér.',
    'Brekka, Brekka, Sæból calling. Everything is buried in snow here.'),
  b2:say('b2','betty','Enginn kemst til mín! Getið þið rutt veginn? Skipti.',
    'Nobody can reach me! Can you clear the road? Over.'),
  ok:say('ok','betty','Takk, elskurnar. Ég bíð inni með kakóið.',
    'Thank you, dears. I’ll wait inside with the cocoa.'),
  c1:say('c1','kristjan','Í gegn! Áfram með ykkur.','Through! Keep going.'),
  g1:say('g1','gauja','Snjókeilur frá krökkunum. Keyrið beint í gegn!',
    'Snow skittles from the kids. Drive straight through!'),
  w1:say('w1','betty','Þið komust! Nú kveiki ég.','You made it! Now I’ll switch them on.'),
  // In the story the power is out in the whole valley until the great switch: Sæból has a machine of its own.
  own:say('own','betty','Þið komust! Ég set ljósavélina í gang.','You made it! I’ll start the generator.'),
  w2:say('w2','betty','Sjáið þið ljósin? Nú rata allir heim.','Can you see the lights? Now everyone can find their way home.'),
  // In the story the road was cleared for this: Kolla's fourth wheel.
  wheel:say('wheel','betty','Nú má Kolla fá varadekkið mitt.','Now Kolla can have my spare wheel.'),
} satisfies Record<string,PloughLine>
type LineId=keyof typeof ploughLines
const ofTheStory:Readonly<Record<string,string>>={wheel:'s09-mid-1',own:'s09-mid-6'}
/** The recording of a line: her words about the generator and the spare wheel belong to the story. */
export const ploughClip=({id}:PloughLine)=>ofTheStory[id]??'plough-'+id

// A finished run is recorded: the road stays ploughed and later missions
// drive on it.
export const ploughKey='sandur.story.plough.v1'
type Store=Pick<Storage,'getItem'|'setItem'>
function storage() {try{return typeof window==='undefined'?undefined:window.localStorage}catch{return undefined}}
export type PloughRecord={ploughed:boolean,best:number}
export function readPlough(store:Store|undefined=storage()):PloughRecord {
  try {
    const data=JSON.parse(store?.getItem(ploughKey)||'null')
    const best=Number.isInteger(data?.best) && data.best>=0 && data.best<=5?data.best:0
    return {ploughed:data?.ploughed===true,best}
  } catch {return {ploughed:false,best:0}}
}

// A road left half way is taken up again where the last lamp was lit, with the
// lamps burning and the drifts gone. Kept apart from the finished run.
export const ploughAtKey='sandur.story.plough.at.v1'
export function readAt(store:Store|undefined=storage()) {
  try{
    const at=Number(store?.getItem(ploughAtKey)||0)
    return at>0 && at<ploughTuning.length?at:0
  }catch{return 0}
}

export type PloughInput=Drive & {kvitta?:boolean}

export class PloughPlay {
  readonly route=ploughRoute()
  readonly run:RoamDrive
  readonly drifts:Drift[]
  readonly lamps:Lamp[]
  readonly skittles:Skittle[]
  readonly events:PloughEvent[]=[]
  phase:PloughPhase='drive'
  // Seconds nobody has touched anything on the road.
  idle=0
  /** Somebody has a key down in this frame: the tractor that goes by itself is no hand. */
  touched=false
  // The arrival takes the wheel gently and parks in the yard.
  arriving=false
  parked=false
  // Bettý waits indoors with the cocoa until the tractor parks.
  bettyOut=false
  lightsOn=false
  answered=false
  // Seconds since the tractor parked.
  arrival=0
  time=0
  s=0
  far=0
  lateral=0
  boost=0
  charge=.5
  manual=0
  gold=0
  bites=0
  cleared=0
  lit=0
  toppled=0
  // Drifts gone, kept as a count so the HUD reads it without a filter.
  gone=0
  line?:PloughLine
  lineTime=0
  private queue:LineId[]=[]
  private said=new Set<LineId>()
  // Presses in the yard before the finish is offered: each gets a reaction.
  cheers=0
  private cheered=-1
  private cursor=0
  // The last projection onto the route: progress and signed offset.
  private ps=0
  private pl=0
  private readonly ahead:RoutePoint={x:0,z:0,yaw:0}
  private readonly lastBig:Drift
  private readonly car:Car
  private readonly limit:number
  private readonly power:number

  /** wheel: in chapter nine of the story she hands over her spare wheel at the end.
   *  called: the film before it has just told her first call. */
  constructor(car:Car,tune:Tune,private readonly store:Store|undefined=storage(),resume=false,readonly wheel=false,private readonly called=false) {
    const spec=performance(tune)
    this.power=spec.power
    // Throttle maps straight to the target speed: full pedal is 18 m/s.
    this.limit=18
    this.car={...car,topSpeed:this.limit*3.6/spec.top,acceleration:3.4/spec.power,grip:1}
    this.run=new RoamDrive(terrainFor(road624),this.car,tune)
    const {route}=this
    this.drifts=driftPlan.map(([s,size],index)=>{
      const {x,z,yaw}=routeAt(route,s)
      const slices=(size==='big'?[s-ploughTuning.slice,s,s+ploughTuning.slice]:[s]).map(s=>({s,alive:true}))
      return {index,s,size,x,z,yaw,slices,gone:false,gold:false,touched:false,bites:0}
    })
    this.lastBig=this.drifts.findLast(d=>d.size==='big')!
    this.lamps=[]
    for(let s=ploughTuning.lampStart,i=0;s<=870;s+=ploughTuning.lampEvery,i++) {
      const side=i%2?1:-1,{x,z,yaw}=routeAt(route,s)
      this.lamps.push({index:i,s,side,x:x+Math.cos(yaw)*5.6*side,z:z+Math.sin(yaw)*5.6*side,lit:false})
    }
    this.skittles=skittlePlan.map(([s,off],index)=>{
      const {x,z,yaw}=routeAt(route,s)
      return {index,s,off,x:x+Math.cos(yaw)*off,z:z+Math.sin(yaw)*off,alive:true}
    })
    const at=resume?readAt(store):0
    if(!resume)this.keep(0)
    const start=routeAt(route,at)
    this.run.x=start.x
    this.run.z=start.z
    this.run.yaw=start.yaw
    if(called)this.said.add('b1')
    if(at)this.takeUp(at)
  }

  // Everything behind the tractor is as he left it, and nobody says it twice.
  private takeUp(at:number) {
    this.s=this.far=this.ps=at
    this.cursor=Math.round(at/this.route.step)
    for(const lamp of this.lamps)if(lamp.s-ploughTuning.lampLead<=at){lamp.lit=true;this.lit++}
    for(const d of this.drifts) {
      if(d.s-5>=at)continue
      d.gone=true
      this.gone++
      if(d.size==='big'){this.cleared++;this.said.add('c1')}
      for(const q of d.slices)q.alive=false
    }
    for(const k of this.skittles)if(k.s-4<at){k.alive=false;this.toppled++}
    this.answered=true
    for(const id of ['b1','b2','ok'] as const)this.said.add(id)
    if(at>570)this.said.add('g1')
  }
  private keep(at:number) {
    try{if(this.store)write(this.store,ploughAtKey,String(Math.round(at)))}
    catch{ /* The next visit starts at the first metre. */ }
  }

  get bigDrifts(){return this.drifts.filter(d=>d.size==='big')}
  get score(){return this.gold}
  get calling(){return !this.answered}
  get nextDrift() {
    const {drifts}=this
    for(let i=0;i<drifts.length;i++)if(!drifts[i].gone)return drifts[i]
    return undefined
  }
  // The finish is offered once the lights have run round the church.
  get ready(){return this.phase==='outro' && this.arrival>=this.outro.ready}
  /** When what happens in the yard, in seconds after the tractor stood. */
  get outro(){return this.wheel?ploughOutro:visitOutro}
  // A line spoken from Sæból or another farm comes through the handset.
  get overRadio(){return !!this.line && !this.parked}

  private say(id:LineId) {
    if(this.said.has(id))return
    this.said.add(id)
    this.queue.push(id)
    this.events.push({type:'line',id})
  }

  // Each caption holds for its reading time; the next one follows.
  private captions(dt:number) {
    this.lineTime+=dt
    const hold=this.line?Math.max(3.2,this.line.text.length*.075,(storyVoiceClips[ploughClip(this.line)]?.duration??0)+.6):0
    if(this.line && this.lineTime<hold)return
    const next=this.queue.shift()
    if(next){this.line=ploughLines[next];this.lineTime=0}
    else if(this.line && this.lineTime>hold+1.2 && !this.parked)this.line=undefined
  }

  // Progress along the route and the signed distance from its centre line
  // into `ps` and `pl`, searched near the tractor's last answer so a
  // detour cannot jump ahead. Returns the nearest sample.
  private project(x:number,z:number) {
    const {route}=this
    let best=Infinity,index=this.cursor
    for(let i=Math.max(0,this.cursor-30);i<=Math.min(route.count,this.cursor+30);i++) {
      const d=(route.xs[i]-x)**2+(route.zs[i]-z)**2
      if(d<best){best=d;index=i}
    }
    const i=Math.min(index,route.count-1)
    const dx=route.xs[i+1]-route.xs[i],dz=route.zs[i+1]-route.zs[i],l=Math.hypot(dx,dz)||1
    this.ps=i*route.step+((x-route.xs[i])*dx+(z-route.zs[i])*dz)/l
    this.pl=((x-route.xs[i])*-dz+(z-route.zs[i])*dx)/l
    return index
  }

  // In the yard a press before the lights have run gets a wave and the
  // horn, and hurries nothing. After that it finishes.
  advance() {
    if(this.phase!=='outro')return
    if(!this.ready) {
      if(this.time-this.cheered>.4){this.cheered=this.time;this.cheers++}
      return
    }
    this.finish()
  }

  private finish() {
    if(this.phase==='done')return
    this.phase='done'
  }

  private record() {
    this.keep(0)
    const best=Math.max(readPlough(this.store).best,this.gold)
    try{if(this.store)write(this.store,ploughKey,JSON.stringify({ploughed:true,best}))}
    catch{ /* The road is still ploughed for this sitting. */ }
  }

  update(dt:number,input:PloughInput) {
    this.events.length=0
    if(this.phase==='done')return
    const steps=Math.max(1,Math.ceil(dt*120-1e-9)),h=dt/steps
    // An edge input counts once, on the first sub-step.
    const {held}=this
    held.steer=input.steer;held.throttle=input.throttle;held.brake=input.brake;held.clutch=input.clutch
    held.boost=input.boost;held.handbrake=input.handbrake;held.shiftUp=input.shiftUp;held.shiftDown=input.shiftDown
    held.reset=input.reset;held.kvitta=false;held.item=false
    for(let i=0;i<steps && !this.finished;i++)this.tick(h,i?held:input)
    this.captions(dt)
  }
  get finished(){return this.phase==='done'}
  private readonly controls:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,
    shiftUp:false,shiftDown:false,reset:false}
  // RoamDrive's own boost stays off: the plough sets its own pace.
  private steering(steer:number,throttle:number,brake:number,handbrake:boolean) {
    const c=this.controls
    c.steer=steer;c.throttle=throttle;c.brake=brake;c.handbrake=handbrake
    return c
  }
  private readonly held:PloughInput={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,
    shiftUp:false,shiftDown:false,reset:false}

  private tick(dt:number,input:PloughInput) {
    this.time+=dt
    const {run}=this
    // The call never blocks the road. Kvitta answers; silence is fine too.
    if(this.time>.3)this.say('b1')
    if(this.time>(this.called?.9:4.6))this.say('b2')
    // She thanks whoever answered her; without an answer her call is simply over.
    if(!this.answered && input.kvitta && this.time>.3) {
      this.answered=true
      this.say('ok')
      this.events.push({type:'answer'})
    }
    if(this.time>ploughTuning.callWait)this.answered=true
    if(this.phase==='outro') {
      this.arrival+=dt
      if(this.arrival>this.outro.lights && !this.lightsOn) {
        this.lightsOn=true
        this.events.push({type:'lights'})
        // A drift nobody hit sinks by itself as Sæból lights up.
        for(const d of this.drifts) {
          if(d.gone)continue
          d.gone=true
          this.gone++
          for(const q of d.slices)q.alive=false
          this.events.push({type:'sink',drift:d.index})
        }
      }
      if(this.wheel && this.arrival>this.outro.line)this.say('wheel')
      run.update(dt,this.steering(0,0,1,true))
      if(input.item || input.kvitta)this.advance()
      if(this.arrival>=this.outro.end)this.finish()
      return
    }
    let throttle=clamp(input.throttle,0,1),steer=clamp(input.steer,-1,1),brake=input.brake
    // Nobody drives for a while: the tractor goes on slowly by itself until somebody does.
    this.touched=throttle>.01 || brake>.01 || Math.abs(steer)>.08 || !!(input.boost || input.handbrake || input.item || input.kvitta)
    this.idle=this.touched?0:this.idle+dt
    if(this.idle>ploughTuning.idleWait)throttle=ploughTuning.idlePedal
    const auto=this.arriving
    if(auto){steer=0;brake=this.s>=this.route.length-3?1:0;throttle=brake?0:.6}
    const manual=Math.abs(steer)>.08 && !auto
    this.manual=manual?.8:Math.max(0,this.manual-dt)
    if(throttle>.01) {
      const target=routeInto(this.route,this.s+9+Math.abs(run.speed)*.6,this.ahead)
      const error=wrap(heading(run,target)-run.yaw)
      const guided=clamp(2.4*error,-1,1)
      // A hand on the stick steers, but the deep snow off the road and a
      // nose turned away from Sæból both pull the tractor back to the road:
      // pedal and any stick position still get there.
      const pull=manual?Math.max(smooth(4,10,Math.abs(this.lateral)),smooth(.7,1.7,Math.abs(error))):1
      steer+=(guided-steer)*pull
    }
    if(input.boost && this.charge>=.5 && this.boost<=0 && !auto) {
      this.boost=ploughTuning.boostTime
      this.charge-=.5
      this.events.push({type:'boost'})
    }
    this.boost=Math.max(0,this.boost-dt)
    this.charge=Math.min(1,this.charge+dt*.04)
    const deep=smooth(6,15,Math.abs(this.lateral))
    let cap=(this.manual>0?ploughTuning.manualCap:ploughTuning.guidedCap)+(this.boost>0?ploughTuning.boostAdd:0)
    cap*=1-.5*deep
    if(auto)cap=Math.min(cap,6)
    this.car.acceleration=(this.boost>0?6:3.4)/this.power
    run.update(dt,this.steering(steer,throttle*cap/this.limit,brake,auto&&brake>0))
    this.cursor=this.project(run.x,run.z)
    this.s=this.ps
    this.lateral=this.pl
    this.far=Math.max(this.far,this.s)
    this.blade()
    for(let i=0;i<this.lamps.length;i++) {
      const lamp=this.lamps[i]
      if(lamp.lit)continue
      if(this.far<lamp.s-ploughTuning.lampLead)break
      lamp.lit=true
      this.lit++
      this.keep(this.far)
      this.events.push({type:'lamp',lamp:lamp.index})
    }
    if(this.far>570)this.say('g1')
    // The arrival starts once the last big drift is gone or the tractor is
    // nearly in the yard, whatever is still standing behind it.
    if(!this.arriving && ((this.lastBig.gone && this.far>this.lastBig.s) || this.far>this.route.length-12)) {
      this.arriving=true
      this.say(this.wheel?'own':'w1')
    }
    if(this.arriving && this.s>=this.route.length-6 && Math.abs(run.speed)<.25) {
      this.parked=this.bettyOut=true
      this.phase='outro'
      this.events.push({type:'parked'})
      this.record()
    }
  }

  // The blade sits 2.5 m ahead of the tractor's centre.
  private blade() {
    const {run}=this
    const speed=run.speed
    if(speed<=.3)return
    const fx=Math.sin(run.yaw),fz=-Math.cos(run.yaw)
    const bx=run.x+fx*2.5,bz=run.z+fz*2.5
    this.project(bx,bz)
    const bs=this.ps,lateral=this.pl
    if(Math.abs(lateral)>13)return
    for(let i=0;i<this.drifts.length;i++) {
      const d=this.drifts[i]
      if(d.gone || Math.abs(bs-d.s)>4)continue
      let slice=-1
      for(let k=0;k<d.slices.length && slice<0;k++)if(d.slices[k].alive && Math.abs(bs-d.slices[k].s)<=.9)slice=k
      if(slice<0)continue
      if(d.size==='small') {
        d.slices[0].alive=false
        d.gone=true
        this.gone++
        run.speed*=.9
        this.charge=Math.min(1,this.charge+.5)
        this.events.push({type:'burst',drift:d.index,gold:false,size:'small',speed})
      } else if(!d.touched && speed>=ploughTuning.burstSpeed) {
        for(let k=0;k<d.slices.length;k++)d.slices[k].alive=false
        d.gone=d.gold=true
        this.gone++
        this.gold++
        run.speed*=.8
        this.events.push({type:'burst',drift:d.index,gold:true,size:'big',speed})
        this.clearedBig()
      } else {
        d.touched=true
        d.slices[slice].alive=false
        d.bites++
        this.bites++
        run.speed=Math.min(run.speed,ploughTuning.bite)
        let standing=false
        for(let k=0;k<d.slices.length;k++)standing||=d.slices[k].alive
        if(!standing) {
          d.gone=true
          this.gone++
          this.events.push({type:'burst',drift:d.index,gold:false,size:'big',speed})
          this.clearedBig()
        } else this.events.push({type:'bite',drift:d.index,slice,speed})
      }
      break
    }
    for(let i=0;i<this.skittles.length;i++) {
      const k=this.skittles[i]
      if(!k.alive)continue
      // What the blade misses goes down when the snow it throws aside gets there:
      // 6.5 m aside of it, and by then the blade is 10.5 m farther on.
      const aside=Math.abs(lateral-k.off),past=bs-k.s
      if(aside<6.5 && past<12 && past>Math.max(-1.1,(aside-2.3)*2.5)) {
        k.alive=false
        this.toppled++
        this.events.push({type:'skittle',skittle:k.index,speed})
      }
    }
  }

  private clearedBig() {
    this.cleared++
    this.say('c1')
  }
}
