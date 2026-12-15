import {
  flightRoute, flightStart, runway, runwayYaw, touchdown,
  type FlightAction, type FlightGoal, type FlightGround, type FlightId,
} from './flight-routes'
import { tr } from './i18n'
import type { StoryLine, StorySpeaker } from './story-book'
import type { Drive } from './types'

function say(speaker:StorySpeaker,is:string,en:string):StoryLine {
  return {speaker,get text() {return tr(en,is)}}
}

export const flightIntro:Record<FlightId,readonly StoryLine[]>={
  heli:[
    say('gummi','Aron Máni og Jói! Við týndum tveimur kössum á leiðinni heim.',
      'Aron Máni and Jói! We lost two crates on the way home.'),
    say('gummi','Takið þyrluna og leitið með ljóskastaranum!',
      'Take the helicopter and look for them with the searchlight!'),
  ],
  plane:[
    say('betty','Pósturinn er kominn, strákar! Fimm pokar og ein flugvél.',
      'The mail is here, boys! Five bags and one plane.'),
    say('betty','Sleppið einum poka við hvern fána. Fallhlífin sér um rest!',
      'Drop one bag at each flag. The parachute will do the rest!'),
  ],
  haywing:[
    say('brodir','Sjáið þið hvað ég smíðaði úr gömlu rakstrarvélinni?',
      'See what I made from the old hay rake?'),
    say('brodir','Grípið uppstreymið og skreytið himininn með litum!',
      'Catch the updrafts and paint the sky with colour!'),
  ],
}
const endings:Record<FlightId,StoryLine>={
  heli:say('gummi','Báðir kassarnir komnir heim! Nú get ég loksins lagað dráttarvélina.',
    'Both crates are home! Now I can fix the tractor.'),
  plane:say('betty','Fimm pokar á réttum stað! Og sjáið, hér er bréf til ykkar.',
    'Five bags delivered! And look, here’s a letter for you.'),
  haywing:say('brodir','Sjáið allar litræmurnar! Ætli við getum líka flogið á sláttuvélinni?',
    'Look at all those ribbons! Do you think the mower can fly too?'),
}
const instructions:Record<FlightAction,readonly [string,string]>={
  takeoff:['Take off','Hefja flug'],
  ring:['Fly through the ring','Fljúga í gegnum hringinn'],
  search:['Switch on the searchlight','Kveikja á ljóskastaranum'],
  lift:['Winch up the crate','Hífa kassann upp'],
  deliver:['Lower the crate','Láta kassann síga'],
  mail:['Drop the mail','Sleppa póstinum'],
  gust:['Catch the updraft','Grípa uppstreymið'],
  streamer:['Unfurl the ribbon','Sleppa litræmunni'],
  approach:['Line up with the airstrip','Stefna á flugbrautina'],
  land:['Land gently','Lenda mjúklega'],
}
const duration:Partial<Record<FlightAction,number>>={
  search:2.4,lift:2.6,deliver:2.6,mail:2.2,gust:2.8,streamer:3.5,
}
const isJob=(g:FlightGoal)=>!!duration[g.action]
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
const approach=(a:number,b:number,step:number)=>a+clamp(b-a,-step,step)
const smooth=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t)}
const angle=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v))
const perSecond=(rate:number,dt:number)=>-Math.expm1(-dt*rate)
const limit:Record<FlightId,number>={heli:39,plane:57,haywing:46}

type Store=Pick<Storage,'getItem'|'setItem'>
type Checkpoint={target:number,score:number,queued:boolean}
export type FlightSave={active:Checkpoint|null,best:number,completed:number}
export const flightKey=(id:FlightId)=>'sandur.flight.'+id+'.v1'
const fallback=new Map<string,string>()
const session:Store={getItem:k=>fallback.get(k)??null,setItem:(k,v)=>{fallback.set(k,v)}}
const pending=new WeakMap<Store,Map<string,string>>()
function browserStore() {
  if(typeof window==='undefined')return undefined
  try {return window.localStorage} catch {return session}
}
const valid=(n:number,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n) && n>=0 && n<=max
export function readFlight(id:FlightId,store=browserStore()):FlightSave {
  const key=flightKey(id)
  const result:FlightSave={active:null,best:0,completed:0}
  try {
    const raw=store && (pending.get(store)?.get(key)??store.getItem(key))
    const saved=JSON.parse(raw||'{}')
    if(valid(saved?.best))result.best=saved.best
    if(valid(saved?.completed))result.completed=saved.completed
    if(saved?.active) {
      const {target,score,queued}=saved.active
      const goals=flightRoute(id,()=>0)
      if(valid(target,goals.length-1) && valid(score,target*100))
        result.active={target,score,queued:queued===true && isJob(goals[target])}
    }
  } catch { /* A damaged or missing save starts at the strip. */ }
  return result
}

type Controls=Drive & {helper?:boolean}
type Circuit={x:number,z:number,yaw:number,angle:number}
export class FlightPlay {
  readonly goals:readonly FlightGoal[]
  readonly total:number
  phase:'intro'|'drive'|'outro'|'done'='intro'
  target=0
  lineIndex=0
  jobs=0
  score=0
  best=0
  x=flightStart.x
  y=0
  z=flightStart.z
  yaw=runwayYaw
  pitch=0
  bank=0
  speed=0
  rotor=0
  boost=0
  spark=0
  signal=0
  precise=false
  progress=0
  cargo=false
  landed=false
  queued=false
  private started=false
  private hover=false
  private circuit?:Circuit
  private manual=0
  private burst=0
  private baseY=0
  private groundY=0
  private readonly journal:FlightSave

  constructor(readonly id:FlightId,private readonly ground:FlightGround,resume=true,
    private readonly chime?:(hz:number)=>void,private readonly store=browserStore()) {
    this.goals=flightRoute(id,ground)
    this.total=this.goals.filter(isJob).length
    this.journal=readFlight(id,store)
    this.best=this.journal.best
    if(resume && this.journal.active) {
      this.phase='drive'
      const {target,score,queued}=this.journal.active
      this.target=target
      this.score=score
      this.queued=queued
    }
    this.reset()
  }

  get goal(){return this.goals[this.target]}
  get height(){return this.y-this.groundY}
  get distance(){return Math.hypot(this.goal.x-this.x,this.goal.z-this.z)}
  get bearing(){return this.distance<1?0:angle(Math.atan2(this.goal.x-this.x,this.z-this.goal.z)-this.yaw)}
  get interact(){return isJob(this.goal)}
  get inRange(){return this.distance<=this.goal.radius}
  get canAct(){
    return this.phase==='drive' && this.interact && !this.queued && !this.progress &&
      (this.distance<=(this.id==='heli'?72:148) || !!this.circuit)
  }
  get lineCount(){return this.phase==='intro'?flightIntro[this.id].length:1}
  get hostIndex(){return this.phase==='intro'?this.lineIndex:undefined}
  get hasFollowingLine(){return this.phase==='intro' && this.lineIndex+1<this.lineCount}
  get line():StoryLine {
    if(this.phase==='intro')return flightIntro[this.id][this.lineIndex]
    if(this.phase!=='drive')return endings[this.id]
    const speaker=flightIntro[this.id][0].speaker
    return {speaker,text:this.label}
  }
  get label(){return tr(...instructions[this.goal.action])}

  private save() {
    if(this.phase==='outro') {
      this.journal.active=null
      this.best=this.journal.best=Math.max(this.best,this.score)
      this.journal.completed++
    } else this.journal.active={target:this.target,score:this.score,queued:this.queued||this.progress>0}
    if(!this.store)return
    const key=flightKey(this.id),text=JSON.stringify(this.journal)
    try {
      this.store.setItem(key,text)
      pending.get(this.store)?.delete(key)
    } catch {
      const map=pending.get(this.store)??new Map<string,string>()
      map.set(key,text)
      pending.set(this.store,map)
    }
  }

  advance() {
    if(this.phase==='intro') {
      if(this.hasFollowingLine) {this.lineIndex++;return}
      this.lineIndex=0
      this.phase='drive'
      this.save()
    } else if(this.phase==='outro')this.phase='done'
    else if(this.phase==='drive')this.help()
  }

  private reset() {
    const previous=this.goals[this.target-1]
    const start=previous??flightStart
    this.x=start.x
    this.z=start.z
    this.groundY=Math.max(0,this.ground(this.x,this.z))
    this.y=previous?.y??this.groundY
    this.yaw=previous?Math.atan2(this.goal.x-this.x,this.z-this.goal.z):runwayYaw
    this.started=!!previous
    this.speed=previous && this.id!=='heli'?23:0
    this.rotor=previous ? .85 : 0
    this.pitch=this.bank=this.boost=this.spark=this.burst=this.signal=this.manual=0
    this.queued ||= this.progress>0
    this.progress=0
    this.circuit=undefined
    this.precise=this.hover=this.landed=false
    const past=this.goals.slice(0,this.target)
    this.jobs=past.filter(isJob).length
    this.cargo=past.filter(g=>g.action==='lift'||g.action==='deliver').at(-1)?.action==='lift'
  }

  private help() {
    if(this.progress || this.queued)return
    // Accept a tap before the visible cue. A passenger can also point out
    // the next ring on long stretches without using up an upcoming action.
    if(this.interact && (this.canAct || this.distance<(this.id==='heli'?115:214))) {
      this.queued=true
      this.save()
      this.chime?.(659.25)
    } else if(this.signal<.72) {
      this.signal=1
      this.chime?.(493.88)
    }
  }

  private complete() {
    const {action}=this.goal,job=this.interact
    this.precise=action==='ring' && this.manual>0 && Math.hypot(this.distance,this.y-this.goal.y)<9
    if(job) {
      this.jobs++
      this.score+=100
      if(action==='lift')this.cargo=true
      if(action==='deliver')this.cargo=false
      if(action==='gust')this.burst=2.5
    } else if(action==='ring')this.score+=this.precise?35:10
    this.spark=1
    this.progress=this.signal=0
    this.queued=this.hover=false
    this.circuit=undefined
    if(action==='land') {
      this.score+=100
      this.landed=true
      this.speed=this.boost=this.bank=this.pitch=this.rotor=0
      this.phase='outro'
    } else this.target++
    this.chime?.(action==='land'?1046.5:job||this.precise?987.77:783.99)
    this.save()
  }

  private position(x:number,z:number,y:number) {
    this.x=x
    this.z=z
    this.groundY=Math.max(0,this.ground(x,z))
    this.y=Math.max(this.groundY,y)
  }

  private along(distance:number,height:number) {
    const p=runway.at(distance)
    this.position(p.x,p.z,this.ground(p.x,p.z)+height)
  }

  private takeoff(dt:number) {
    const heli=this.id==='heli'
    this.rotor=approach(this.rotor,1,dt*(heli?.7:1.35))
    const d=runway.project(this.x,this.z).along
    const end=runway.project(this.goal.x,this.goal.z).along
    const soaring=!heli || this.rotor>.8
    if(soaring)this.speed=approach(this.speed,limit[this.id]*.81,dt*(heli?8:9))
    const next=Math.min(end,d+this.speed*dt)
    const lift=heli?this.height+(soaring?dt*6:0):
      smooth((next-85)/(end-85))*(this.goal.y-this.ground(this.goal.x,this.goal.z))
    this.along(next,Math.min(lift,35))
    this.pitch=heli?-.095*this.speed/32:.18*smooth((next-55)/50)
    if(next>=end)this.complete()
  }

  private land(dt:number) {
    const heli=this.id==='heli'
    const {along,lateral}=runway.project(this.x,this.z)
    const stop=runway.project(this.goal.x,this.goal.z).along
    const remaining=Math.max(0,stop-along)
    const desired=Math.min(heli?29:36,Math.sqrt(remaining*(heli?7:4.8)))
    this.speed=approach(this.speed,desired,dt*8)
    const d=along+Math.min(remaining,this.speed*dt)
    const offset=lateral*Math.exp(-dt*1.65)
    const p=runway.at(d,offset)
    this.yaw+=angle(runwayYaw-this.yaw)*perSecond(2.2,dt)
    this.bank*=Math.exp(-dt*2.8)
    this.pitch=approach(this.pitch,heli?0:-.063*smooth((touchdown-d)/120),dt*.28)
    this.boost=0
    const rise=38*smooth(((heli?stop:touchdown)-d)/((heli?stop:touchdown)+200))
    const surface=this.ground(p.x,p.z)
    // The brook cuts into the ground just before the southern threshold.
    // Follow a smooth glide slope over the cut instead of copying the dip.
    this.position(p.x,p.z,approach(this.y,surface+rise,dt*8))
    if(stop-d<.05) {
      this.along(stop,0)
      this.yaw=runwayYaw
      this.complete()
    }
  }

  // An unclaimed drop gets another pass. Fly a level circle tangent to
  // the incoming track so the next pass starts above the same marker.
  private circle(dt:number) {
    const c=this.circuit!
    const radius=43
    this.speed=approach(this.speed,22,dt*9)
    c.angle=Math.min(Math.PI*2,c.angle+this.speed*dt/radius)
    this.yaw=angle(c.yaw+c.angle)
    this.bank=approach(this.bank,.42,dt*1.2)
    this.pitch=approach(this.pitch,0,dt*.6)
    this.boost=0
    const x=c.x+radius*(Math.cos(c.yaw)-Math.cos(this.yaw))
    const z=c.z+radius*(Math.sin(c.yaw)-Math.sin(this.yaw))
    this.position(x,z,Math.max(this.goal.y,this.ground(x,z)+20))
    // An off-centre orbit can miss the inner 13 m on every pass.
    // At loop closure we're back at the original valid drop point.
    const returned=c.angle>=Math.PI*2
    if(this.queued && (this.distance<13 || returned))this.beginAction()
    else if(returned) {
      this.yaw=c.yaw
      c.angle=0
    }
  }

  private beginAction() {
    this.circuit=undefined
    this.queued=false
    this.baseY=this.y
    this.progress=.0001
    this.boost=0
  }

  private perform(dt:number) {
    const {action}=this.goal
    this.progress=Math.min(1,this.progress+dt/duration[action]!)
    if(action==='search') {
      // Pan the lamp to the discovered crate, including when it was behind
      // the aircraft on approach. The helicopter stays over its own mark.
      const next=this.goals[this.target+1]
      const toward=Math.atan2(next.x-this.x,this.z-next.z)
      this.yaw=angle(this.yaw+angle(toward-this.yaw)*perSecond(2.6,dt))
    } else if(this.id!=='heli') {
      this.speed=approach(this.speed,action==='mail'?28:32,dt*10)
      const x=this.x+Math.sin(this.yaw)*this.speed*dt,z=this.z-Math.cos(this.yaw)*this.speed*dt
      const lift=action==='gust'?24*smooth(this.progress):0
      this.position(x,z,Math.max(this.baseY+lift,this.ground(x,z)+18))
      this.pitch=approach(this.pitch,action==='gust'?.35*Math.sin(Math.PI*this.progress):0,dt*.65)
    }
    this.bank=approach(this.bank,0,dt*1.35)
    if(this.progress>=1)this.complete()
  }

  private cruise(dt:number,input:Controls) {
    const {goal,distance,bearing}=this
    const heli=this.id==='heli'
    const job=this.interact
    const stable=heli && job && distance<32
    // A soft boundary points the nose back into the valley. Keep the
    // pilot in the mapped area even with a stuck steering axis.
    const edge=this.x< -1430 || this.x>675 || this.z< -2980 || this.z>1150 ||
      this.groundY>140 || distance>900
    const manual=!edge && !stable && Math.abs(input.steer)>.08 && !input.brake
    if(manual)this.manual=.65
    const turn=manual?clamp(input.steer,-1,1):clamp(bearing*1.74,-1,1)
    const turning=turn*(heli?1.43:this.id==='plane'?.98:1.18)
    const oldSpeed=this.speed
    const power=clamp(input.throttle,0,1)
    const boost=(input.boost||this.burst>0) && power>.05 && !input.brake && !edge && distance>112
    this.boost=approach(this.boost,boost?1:0,dt*3)
    let desired=(heli?power:.39+.61*power)*limit[this.id]*(1+.31*this.boost)
    if(input.brake || input.handbrake)desired=heli?0:18
    if(!manual && Math.abs(bearing)>.65)desired=Math.min(desired,heli?9:19)
    if(job || goal.action==='approach') {
      const cap=heli && job?0:goal.action==='approach'?32:26
      desired=Math.min(desired,Math.sqrt(cap*cap+15*Math.max(0,distance-20)))
    }
    if(stable)desired=Math.min(11,distance*1.5)
    this.speed=approach(this.speed,desired,dt*(desired>this.speed?9.4:14))
    this.yaw=angle(this.yaw+turning*dt)
    this.bank+=((heli?.26:.59)*turn-this.bank)*perSecond(3.6,dt)
    const step=Math.min(this.speed*dt,stable?distance:Infinity)
    const x=this.x+Math.sin(this.yaw)*step,z=this.z-Math.cos(this.yaw)*step
    const surface=Math.max(0,this.ground(x,z))
    const minimum=stable?10:heli?12:18
    const desiredY=goal.y+(surface+66-goal.y)*smooth((distance-55)/280)
    const oldY=this.y
    const y=approach(this.y,desiredY,dt*14)
    this.position(x,z,Math.max(y,surface+minimum))
    const climb=Math.atan2(this.y-oldY,Math.max(10,this.speed)*dt)
    const pitch=heli?-.1*this.speed/39-.005*(this.speed-oldSpeed)/dt:clamp(climb,-.26,.31)
    this.pitch+=(pitch-this.pitch)*perSecond(3.4,dt)
    this.rotor=approach(this.rotor,.66+.34*power,dt*.86)
    if(stable && this.distance<.55 && Math.abs(this.y-goal.y)<.6) {
      this.position(goal.x,goal.z,goal.y)
      this.speed=this.bank=this.pitch=0
      this.hover=true
      if(this.queued)this.beginAction()
      return
    }
    if(this.distance>goal.radius || stable)return
    const along=(this.x-goal.x)*Math.sin(goal.yaw)-(this.z-goal.z)*Math.cos(goal.yaw)
    if(this.distance>5 && along<0)return
    if(job) {
      if(this.queued)this.beginAction()
      else this.circuit={x:this.x,z:this.z,yaw:this.yaw,angle:0}
    } else this.complete()
  }

  update(dt:number,input:Controls) {
    if(this.phase!=='drive') {
      if(input.item)this.advance()
      return
    }
    if(input.reset) {this.reset();return}
    if(input.item)this.help()
    if(input.throttle>.05)this.started=true
    const seconds=clamp(dt,0,.1)
    const steps=Math.ceil(seconds*60)
    if(!steps)return
    const step=seconds/steps
    for(let i=0;i<steps && this.phase==='drive';i++) {
      this.signal=Math.max(0,this.signal-step/1.5)
      this.spark=Math.max(0,this.spark-step)
      this.burst=Math.max(0,this.burst-step)
      this.manual=Math.max(0,this.manual-step)
      if(this.goal.action==='takeoff') {
        if(this.started)this.takeoff(step)
      } else if(this.goal.action==='land')this.land(step)
      else if(this.progress)this.perform(step)
      else if(this.hover) {
        if(this.queued)this.beginAction()
      } else if(this.circuit)this.circle(step)
      else this.cruise(step,input)
    }
  }
}
