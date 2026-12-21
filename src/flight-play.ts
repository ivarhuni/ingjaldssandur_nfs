import {
  flightRoute, flightStart, runway, runwayYaw, touchdown,
  type FlightAction, type FlightGoal, type FlightGround, type FlightId,
} from './flight-routes'
import { tr } from './i18n'
import type { StoryLine, StorySpeaker } from './story-book'
import { FixedClock, fixedStep } from './fixed-clock'
import { road624 } from './road-624'
import { terrainFor } from './terrain-height'
import type { Drive } from './types'

function say(speaker:StorySpeaker,is:string,en:string):StoryLine {
  return {speaker,get text() {return tr(en,is)}}
}

export const flightIntro:Record<FlightId,readonly StoryLine[]>={
  heli:[
    say('gummi','Aron Máni og Jói! Hjólið datt af Masseynum og rúllaði niður í fjöru!',
      'Aron Máni and Jói! The wheel fell off my Massey and rolled to the beach!'),
    say('gummi','Sækið það á þyrlunni! Haldið inni og upp, upp, upp!',
      'Fetch it in the helicopter! Hold down and up, up, up!'),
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
  heli:say('gummi','Þið björguðuð hjólinu og lambinu hennar Kollu! Besta björgunarsveitin í dalnum!',
    'You rescued the wheel and Kolla’s lamb! The best rescue team in the valley!'),
  plane:say('betty','Fimm pokar á réttum stað! Og sjáið, hér er bréf til ykkar.',
    'Five bags delivered! And look, here’s a letter for you.'),
  haywing:say('brodir','Sjáið allar litræmurnar! Ætli við getum líka flogið á sláttuvélinni?',
    'Look at all those ribbons! Do you think the mower can fly too?'),
}
const instructions:Record<FlightAction,readonly [string,string]>={
  takeoff:['Take off','Hefja flug'],
  ring:['Fly through the ring','Fljúga í gegnum hringinn'],
  search:['Turn on the light','Kveikja á ljósinu'],
  lift:['Winch up the wheel','Hífa hjólið upp'],
  deliver:['Lower the wheel','Láta hjólið síga'],
  mail:['Drop the mail','Sleppa póstinum'],
  gust:['Catch the updraft','Grípa uppstreymið'],
  streamer:['Unfurl the ribbon','Sleppa litræmunni'],
  approach:['Line up with the airstrip','Stefna á flugbrautina'],
  land:['Land gently','Lenda mjúklega'],
  touchdown:['Land on the pad','Lenda á pallinum'],
}
// search, lift, deliver and touchdown are the helicopter's alone.
const duration:Partial<Record<FlightAction,number>>={
  search:4.5,lift:2.6,deliver:3,mail:2.2,gust:2.8,streamer:3.5,touchdown:3.6,
}
const isJob=(g:FlightGoal)=>!!duration[g.action]
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
const approach=(a:number,b:number,step:number)=>a+clamp(b-a,-step,step)
const smooth=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t)}
const angle=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v))
const perSecond=(rate:number,dt:number)=>-Math.expm1(-dt*rate)
const limit:Record<FlightId,number>={heli:39,plane:57,haywing:46}
// Bank into turns and nose down at cruise speed, in radians: a pose only,
// the path is the same. The helicopter leans like one.
const lean:Record<FlightId,{bank:number,nose:number}>={heli:{bank:.42,nose:.16},plane:{bank:.59,nose:0},haywing:{bank:.59,nose:0}}
// Counted pulls: the winch stops at each third for the next tap.
const pulls:Partial<Record<FlightId,Partial<Record<FlightAction,number>>>>={heli:{lift:3}}
// Nobody can stall: an unanswered prompt is done for the child after this
// long, and a winch pull after pullWait (spec heli 6 rule 5).
const promptWait=12,pullWait=3.5

type Store=Pick<Storage,'getItem'|'setItem'>
type Checkpoint={target:number,score:number,queued:boolean}
export type FlightSave={active:Checkpoint|null,best:number,completed:number}
export const flightKey=(id:FlightId)=>'sandur.flight.'+id+'.v1'
// A route that changed shape drops old checkpoints; best and completed stay.
export const flightRouteVersion:Partial<Record<FlightId,number>>={heli:2}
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
    if(saved?.active && saved.route===flightRouteVersion[id]) {
      const {target,score,queued}=saved.active
      const goals=flightRoute(id,()=>0)
      if(valid(target,goals.length-1) && valid(score,target*100))
        result.active={target,score,queued:queued===true && isJob(goals[target])}
    }
  } catch { /* A damaged or missing save starts at the strip. */ }
  return result
}

// lift is the story seat's height axis (decision P12), up on the stick
// meaning up. Drive itself has no such field, so racing never sees it.
type Controls=Drive & {helper?:boolean,lift?:number,go?:boolean}

// One rule per aircraft for a hand on the height (decision P13). Rates in
// m/s. The helicopter hovers when let go and can settle on open ground at
// a walk; the plane always flies forward and trades height for speed; the
// hay-wing glides, sinking a little unless an updraft carries it.
const handRate:Record<FlightId,number>={heli:7,plane:9,haywing:2.2}
const updraft=8
const sink=1.1
const ceiling:Record<FlightId,number>={heli:110,plane:150,haywing:120}
// Hysteresis on the axis: hands on at once above .10, hands off below .06.
const handOn=.1,handOff=.06
// Released, the hand height holds this long before guidance eases back
// over handReturn seconds. A helicopter with no pedal keeps it: a hover.
const handHold=1.5,handReturn=1.2
// A hand sets the helicopter down only where the ground is open: not on the
// sea or a river, not on a farm yard with the rotor's reach, and not on a
// slope steeper than this rise per metre. Elsewhere it hovers hoverClear over it.
const rotorReach=6,steepest=.3,hoverClear=4
// The flights are laid out in the 624 frame (src/flight-routes.ts).
let terrain:ReturnType<typeof terrainFor>|undefined
const land=()=>terrain??=terrainFor(road624)
type Circuit={x:number,z:number,yaw:number,angle:number}
type Pose={x:number,y:number,z:number,yaw:number}
export class FlightPlay {
  readonly goals:readonly FlightGoal[]
  readonly total:number
  phase:'intro'|'drive'|'outro'|'done'='intro'
  target=0
  lineIndex=0
  jobs=0
  score=0
  best=0
  // The latest fixed step's pose, its motion per second over that step,
  // and the pose drawn between steps: carried forward by the clock's
  // leftover time, as StoryChassis does, so any display rate moves evenly.
  private readonly at:Pose={x:flightStart.x,y:0,z:flightStart.z,yaw:runwayYaw}
  private readonly motion:Pose={x:0,y:0,z:0,yaw:0}
  private readonly shown:Pose & {ground:number}={x:0,y:0,z:0,yaw:0,ground:0}
  private showing=false
  // The step just taken placed the aircraft rather than flew it.
  private placed=false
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
  // Seconds the helicopter keeps its hover after a job (the mark's hold),
  // and seconds since the last mark was done: the cast's clock.
  stay=0
  since=0
  // Seconds of the outro, for its guard and its own ending.
  outroTime=0
  // The intro line showing when the flight began, so a voice carries on.
  departed=-1
  // Seconds a prompt or a winch pull has waited for a tap; auto is up while
  // the game does a job for the child, autos counts those; pull counts the
  // winch pulls begun and awaiting holds the winch for the next one.
  wait=0
  auto=false
  autos=0
  pull=0
  awaiting=false
  private started=false
  private hover=false
  private circuit?:Circuit
  private manual=0
  // How far the pilot's own height has taken over from guidance, 0 to 1,
  // and the height it asks for (decision P12).
  hand=0
  private handY=0
  private handIdle=0
  private holding=false
  private climbRate=0
  private readonly clock=new FixedClock()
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

  get x(){return this.showing?this.shown.x:this.at.x}
  set x(value:number){this.at.x=value;this.still()}
  get y(){return this.showing?this.shown.y:this.at.y}
  set y(value:number){this.at.y=value;this.still()}
  get z(){return this.showing?this.shown.z:this.at.z}
  set z(value:number){this.at.z=value;this.still()}
  get yaw(){return this.showing?this.shown.yaw:this.at.yaw}
  set yaw(value:number){this.at.yaw=value;this.still()}
  get goal(){return this.goals[this.target]}
  get height(){return this.showing?this.shown.y-this.shown.ground:this.at.y-this.groundY}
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
  get label(){return tr(...(this.goal.label??instructions[this.goal.action]))}
  // A helicopter the pilot has set down on open ground by hand.
  get settled(){return this.id==='heli' && this.phase==='drive' && this.hand>0 && this.height<.05 && this.speed<.5}

  private save() {
    if(this.phase==='outro') {
      this.journal.active=null
      this.best=this.journal.best=Math.max(this.best,this.score)
      this.journal.completed++
    } else this.journal.active={target:this.target,score:this.score,queued:this.queued||this.progress>0}
    if(!this.store)return
    const key=flightKey(this.id),text=JSON.stringify({...this.journal,route:flightRouteVersion[this.id]})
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
      this.depart()
    } else if(this.phase==='outro') {
      // The helicopter's finisher cannot be skipped by a stray tap for 8 s.
      if(this.id!=='heli' || this.outroTime>=8)this.phase='done'
    } else if(this.phase==='drive')this.help()
  }

  // A fresh pedal press or the last Confirm takes off from any intro line.
  private depart() {
    this.departed=this.lineIndex
    this.lineIndex=0
    this.phase='drive'
    this.save()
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
    this.stay=0
    this.since=99
    this.wait=this.pull=0
    this.auto=this.awaiting=false
    this.hand=this.handIdle=this.climbRate=0
    this.holding=false
    this.clock.drop()
    this.queued ||= this.progress>0
    this.progress=0
    this.circuit=undefined
    this.precise=this.hover=this.landed=false
    const past=this.goals.slice(0,this.target)
    this.jobs=past.filter(isJob).length
    this.cargo=past.filter(g=>g.action==='lift'||g.action==='deliver').at(-1)?.action==='lift'
  }

  private help() {
    if(this.awaiting) {this.nextPull();return}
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
    } else if(action==='ring') {
      this.score+=this.precise?35:10
      // Every ring the helicopter flies through gives a short boost.
      if(this.id==='heli')this.burst=2
    }
    this.spark=1
    this.progress=this.signal=this.hand=0
    this.queued=this.hover=false
    this.circuit=undefined
    this.since=0
    this.stay=this.goal.hold??0
    this.wait=this.pull=0
    this.auto=this.awaiting=false
    if(action==='land' || action==='touchdown') {
      if(action==='land')this.score+=100
      this.landed=true
      this.speed=this.boost=this.bank=this.pitch=0
      // The helicopter idles on the pad; the winged aircraft stop dead.
      this.rotor=action==='touchdown'?.35:0
      this.phase='outro'
      this.outroTime=0
    } else this.target++
    this.chime?.(action==='land'||action==='touchdown'?1046.5:job||this.precise?987.77:783.99)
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
    // The orbit for another pass is guidance's, height included.
    this.hand=0
    this.speed=approach(this.speed,22,dt*9)
    c.angle=Math.min(Math.PI*2,c.angle+this.speed*dt/radius)
    this.yaw=angle(c.yaw+c.angle)
    this.bank=approach(this.bank,.42,dt*1.2)
    this.pitch=approach(this.pitch,0,dt*.6)
    this.boost=0
    const x=c.x+radius*(Math.cos(c.yaw)-Math.cos(this.yaw))
    const z=c.z+radius*(Math.sin(c.yaw)-Math.sin(this.yaw))
    // A pilot who flew in high or low by hand eases onto the circle's height.
    this.position(x,z,Math.max(approach(this.y,this.goal.y,dt*14),this.ground(x,z)+20))
    // An off-centre orbit can miss the inner 13 m on every pass.
    // At loop closure we're back at the original valid drop point.
    const returned=c.angle>=Math.PI*2
    if(this.queued && (this.distance<13 || returned))this.beginAction()
    else if(returned) {
      this.yaw=c.yaw
      c.angle=0
    }
  }

  private get pulls() {return pulls[this.id]?.[this.goal.action]??1}
  private nextPull() {
    this.pull++
    this.awaiting=false
    this.wait=0
    this.chime?.(523.25+this.pull*130)
  }
  // The game presses for a child who has not, after promptWait or pullWait.
  private press() {
    if(this.awaiting) {this.nextPull();return}
    this.queued=this.auto=true
    this.autos++
    this.save()
  }

  private beginAction() {
    this.circuit=undefined
    this.queued=false
    this.pull=1
    this.awaiting=false
    this.wait=0
    this.baseY=this.y
    this.progress=.0001
    this.boost=0
  }

  private perform(dt:number) {
    const {action}=this.goal
    const stop=Math.min(1,this.pull/this.pulls)
    this.progress=Math.min(stop,this.progress+dt/duration[action]!)
    if(this.progress<1 && this.progress>=stop)this.awaiting=true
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
    if(action==='touchdown') {
      // A counted, eased descent from the hover onto the pad.
      const ground=Math.max(0,this.ground(this.x,this.z))
      this.position(this.x,this.z,this.baseY+(ground-this.baseY)*smooth(this.progress))
      this.pitch=approach(this.pitch,0,dt*.4)
    }
    this.bank=approach(this.bank,0,dt*1.35)
    if(this.progress>=1)this.complete()
  }

  // The clearance a flying aircraft keeps. Only a helicopter at a walk may
  // come down to the grass.
  private flying(minimum:number) {
    return this.id==='heli'?minimum*smooth((this.speed-2)/10):minimum
  }
  // Ground a helicopter may set down on: above the sea, off the river and
  // the farm yards with room for the rotor, and not too steep.
  private open(x:number,z:number,ground:number) {
    if(ground<=.3)return false
    const {ground:at}=this
    if(Math.hypot(at(x+2,z)-at(x-2,z),at(x,z+2)-at(x,z-2))/4>steepest)return false
    const terrain=land()
    return !terrain.wet(x,z) && !terrain.inYard(x,z,rotorReach)
  }
  // The clearance a hand may take the aircraft down to. Over ground that is
  // not open a slow helicopter hovers hoverClear above it instead of settling.
  private clearance(minimum:number,x:number,z:number,ground:number) {
    const fly=this.flying(minimum)
    return this.id!=='heli' || fly>=hoverClear || this.open(x,z,ground)?fly:hoverClear
  }
  // The lowest the pilot may take the aircraft: the ground under it and
  // one and two seconds ahead, plus the clearance.
  private floorAhead(x:number,z:number,surface:number,minimum:number) {
    const ahead=this.speed,dx=Math.sin(this.yaw)*ahead,dz=-Math.cos(this.yaw)*ahead
    const ground=Math.max(surface,this.ground(x+dx,z+dz),this.ground(x+2*dx,z+2*dz))
    return ground+this.clearance(minimum,x,z,ground)
  }

  // The height cruise steers to: guidance's, or the pilot's while a hand
  // is on the axis and for a moment after. Hands off, a helicopter with
  // no pedal keeps the pilot's height, which is its hover.
  private handHeight(dt:number,lift:number,input:Controls,guided:number,stable:boolean,
    floor:number,surface:number) {
    const glider=this.id==='haywing'
    const rising=glider && this.goal.action==='gust' && this.distance<this.goal.radius+45
    // Over a job, and on the approach so the landing starts from the guided
    // glide, guidance takes the height back.
    if(stable || this.goal.action==='approach')this.hand=approach(this.hand,0,dt/.4)
    else if(lift) {
      if(!this.hand)this.handY=this.y
      this.hand=1
      this.handIdle=0
      this.manual=.65
      // A plane short of speed climbs less: height is paid for with speed.
      const slow=this.id==='plane'?clamp(this.speed/30,.35,1):1
      const rate=lift>0?(rising?updraft:handRate[this.id]*slow):Math.max(handRate[this.id],9)
      this.handY+=lift*rate*dt
    } else if(this.hand) {
      this.handIdle+=dt
      if(glider)this.handY+=(rising?updraft*.5:-sink)*dt
      const hover=this.id==='heli' && input.throttle<=.05
      if(!hover && this.handIdle>handHold)this.hand=approach(this.hand,0,dt/handReturn)
    }
    if(!this.hand)return guided
    this.handY=clamp(this.handY,floor,Math.max(floor,surface+ceiling[this.id]))
    return guided+(this.handY-guided)*smooth(this.hand)
  }

  private cruise(dt:number,input:Controls,lift=0) {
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
    // Height trades with speed under a pilot's hand: a climb costs speed
    // and a dive gives it back. The job and landing caps below still hold.
    if(!heli && this.hand)desired=clamp(desired-1.1*this.climbRate*smooth(this.hand),12,limit[this.id]*1.31)
    if(job || goal.action==='approach') {
      const cap=heli && job?0:goal.action==='approach'?32:26
      desired=Math.min(desired,Math.sqrt(cap*cap+15*Math.max(0,distance-20)))
    }
    // The last 72 m into a job, or once a tap is queued, fly themselves.
    if(heli && job && (distance<72 || this.queued) && !input.brake && !input.handbrake)
      desired=Math.max(desired,Math.min(11,Math.sqrt(15*Math.max(0,distance-20))))
    if(stable)desired=Math.min(11,distance*1.5)
    this.speed=approach(this.speed,desired,dt*(desired>this.speed?9.4:14))
    this.yaw=angle(this.yaw+turning*dt)
    this.bank+=(lean[this.id].bank*turn-this.bank)*perSecond(3.6,dt)
    const step=Math.min(this.speed*dt,stable?distance:Infinity)
    const x=this.x+Math.sin(this.yaw)*step,z=this.z-Math.cos(this.yaw)*step
    const surface=Math.max(0,this.ground(x,z))
    const minimum=stable?10:heli?12:18
    let desiredY=goal.y+(surface+66-goal.y)*smooth((distance-55)/280)
    // A low leg keeps within its cap above the gate instead of climbing.
    if(goal.cruise!==undefined)desiredY=Math.min(desiredY,goal.y+goal.cruise)
    const oldY=this.y
    const target=this.handHeight(dt,lift,input,desiredY,stable,this.floorAhead(x,z,surface,minimum),surface)
    // On the approach guidance glides down to the gate in time, however
    // high a hand left the aircraft, so the landing starts from its glide.
    const glide=goal.action==='approach'?clamp((this.y-goal.y)*Math.max(10,this.speed)/Math.max(20,distance),14,30):14
    const y=approach(this.y,target,dt*glide)
    // A hard floor at the flying clearance; ground that is not open lifts
    // the hand's floor above instead, so the helicopter rises off it smoothly.
    const clear=minimum+(this.flying(minimum)-minimum)*smooth(this.hand)
    this.position(x,z,Math.max(y,surface+clear))
    this.climbRate=(this.y-oldY)/dt
    const climb=Math.atan2(this.y-oldY,Math.max(10,this.speed)*dt)
    const pitch=heli?-lean.heli.nose*this.speed/39-.005*(this.speed-oldSpeed)/dt:clamp(climb,-.26,.31)
    this.pitch+=(pitch-this.pitch)*perSecond(3.4,dt)
    this.rotor=approach(this.rotor,this.settled?.35:.66+.34*power,dt*.86)
    if(this.settled)this.pitch=this.bank=0
    // Lock on once this whole step moves no more than an ordinary step, so a
    // helicopter brought in high by hand eases down instead of jumping.
    if(stable && this.distance<.55 && Math.abs(goal.y-oldY)<=dt*14+1e-9) {
      this.position(goal.x,goal.z,goal.y)
      this.placed=true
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

  private still() {
    this.showing=false
    this.motion.x=this.motion.y=this.motion.z=this.motion.yaw=0
  }

  // What the last step moved, per second. A lock onto a mark is a placement.
  private measure(x:number,y:number,z:number,yaw:number) {
    const {at,motion}=this
    if(this.placed || this.phase!=='drive') {this.placed=false;this.still();return}
    motion.x=(at.x-x)/fixedStep
    motion.y=(at.y-y)/fixedStep
    motion.z=(at.z-z)/fixedStep
    motion.yaw=angle(at.yaw-yaw)/fixedStep
  }

  // Carry the drawn pose forward by the time the clock has not stepped yet.
  private show() {
    const {at,motion,shown}=this
    const carry=this.clock.carry
    if(this.phase!=='drive' || !carry || !(motion.x || motion.y || motion.z || motion.yaw))return
    shown.x=at.x+motion.x*carry
    shown.z=at.z+motion.z*carry
    shown.yaw=angle(at.yaw+motion.yaw*carry)
    shown.ground=Math.max(0,this.ground(shown.x,shown.z))
    shown.y=Math.max(shown.ground,at.y+motion.y*carry)
    this.showing=true
  }

  update(dt:number,input:Controls) {
    this.showing=false
    if(this.phase!=='drive') {
      // The same child, the same pedal: a fresh press leaves the intro.
      if(this.phase==='intro' && input.go) {this.depart();return}
      if(this.phase==='outro')this.outroTime+=Math.max(0,dt)
      if(input.item)this.advance()
      // and moves on by itself after 12 s.
      if(this.id==='heli' && this.phase==='outro' && this.outroTime>=12)this.phase='done'
      return
    }
    if(input.reset) {this.reset();return}
    if(input.item)this.help()
    if(input.throttle>.05)this.started=true
    // Input edges are read once a frame; the flight steps on the shared
    // fixed 120 Hz clock, so 30, 60 and 120 Hz fly the same path.
    const lift=Number.isFinite(input.lift)?clamp(input.lift!,-1,1):0
    this.holding=Math.abs(lift)>(this.holding?handOff:handOn)
    this.clock.add(clamp(dt,0,.1))
    const step=fixedStep
    while(this.phase==='drive' && this.clock.step()) {
      const {x,y,z,yaw}=this.at
      this.signal=Math.max(0,this.signal-step/1.5)
      this.spark=Math.max(0,this.spark-step)
      this.burst=Math.max(0,this.burst-step)
      this.manual=Math.max(0,this.manual-step)
      this.since+=step
      if(this.id==='heli' && (this.canAct || this.awaiting)) {
        this.wait+=step
        if(this.wait>=(this.awaiting?pullWait:promptWait))this.press()
      } else this.wait=0
      if(this.stay>0) {
        // Hold the hover over the job just done so the scene below plays out.
        this.stay=Math.max(0,this.stay-step)
        this.speed=0
        this.bank=approach(this.bank,0,step*1.35)
      } else if(this.goal.action==='takeoff') {
        if(this.started)this.takeoff(step)
      } else if(this.goal.action==='land')this.land(step)
      else if(this.progress) {if(!this.awaiting)this.perform(step)}
      else if(this.hover) {
        if(this.queued)this.beginAction()
      } else if(this.circuit)this.circle(step)
      else this.cruise(step,input,this.holding?lift:0)
      this.measure(x,y,z,yaw)
    }
    this.clock.settle()
    this.show()
  }
}
