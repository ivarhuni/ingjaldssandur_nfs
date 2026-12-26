import { write } from './party/album'
import { maydayFrom } from './rescue-call'
import { road624 } from './road-624'
import { roamStart } from './roam-drive'
import type { StoryVehicle } from './story-vehicle'
import type { FieldContext } from './field'
import type { HeldCue } from './scene-sound'
import type { StoryChapter, StoryId, StoryLine } from './story-book'
import type { StoryInput } from './story-controls'
import type { Honk } from './story-horn'
import { storyGrip, storyProfiles, storyTop, type StoryCaps } from './story-profiles'
import { cars } from './cars'
import { StoryPage } from './story-games'
import { stroke } from './story-song'
import { clipSeconds, storyVoiceId } from './story-voice'
import type { Drive } from './types'

export type PenHint='demo'|'call'|'tap'
export type StoryAction = 'call'|'pen'|'mow'|'rake'|'bale'|'home'|'wrap'|'stack'|'load'|
  'feed'|'hand'|'collect'|'sort'|'wood'|'deliver'|'watch'|'snow'|'gate'|'finish'
type Point = {x:number,z:number}
export type StoryGoal = Point & {radius:number,action:StoryAction}
/** The three ways a sheep chews on Kolla's page. */
export const munches=[{gain:.6,take:1},{gain:.6,take:2,pitch:.88},{gain:.6,take:3,pitch:1.12}] as const
type Route = readonly (readonly StoryGoal[])[]
type Checkpoint = {id:StoryId,step:number,target:number,game?:true}
export type StorySave = {completed:StoryId[],active:Checkpoint|null}
type Journal = StorySave & {checkpoints:Partial<Record<StoryId,Checkpoint>>}
type Store = Pick<Storage,'getItem'|'setItem'>

export const storyBarn = {x:24,z:0}
// The tool keeps working as the vehicle rolls through. Brief handoffs are
// the only places where the crew parks, and they start on their own.
const pickupSeconds:Partial<Record<StoryAction,number>>={
  call:.16, bale:3, wrap:3, load:.65, feed:.4, collect:.25, wood:.25,
}
const handoffs=new Set<StoryAction>(['stack','sort','deliver'])
// A hand on the stick takes over at once. Guidance returns only after the
// stick has rested near the centre for a moment, then eases its steering
// back in, so a wobbling thumb cannot make the wheel twitch between owners.
const handTakeover=.1,handRelease=.06,handSettle=.18,handBlend=.3
// Arrival before a page or the ending: the speed at the goal in m/s, so the
// handbrake's 21 m/s² stops within a metre, and the deceleration (m/s²)
// planned when braking, or sliding the rally car in on the handbrake.
const arrivalSpeed=4.5,arrivalBrake=13,arrivalSlide=19
// Before a handoff the vehicle eases in as if braking at this rate (m/s²),
// down to a crawl near the ring.
const handoffEase=3.5
// Further than this from the way to the goal, the helicopter brings him back.
const strayMetres=300
function goal(action:StoryAction,x:number,z:number,radius=pickupSeconds[action]?9:7):StoryGoal {
  return {action,x,z,radius}
}
function barn(action:StoryAction) { return goal(action,storyBarn.x,storyBarn.z,action==='load'?9:6) }
function rows(action:'mow'|'rake') {
  const strips=action==='mow'?[4,24,44]:[44,24,4]
  return strips.flatMap((z,row)=>Array.from({length:5},(_,i)=>
    goal(action,row===1?98-10*i:58+10*i,z,4)))
}
function rolls(action:'bale'|'wrap') {
  return [goal(action,88,4),goal(action,65,24),goal(action,88,44)]
}
const station = (d:number):Point=>{
  const {x,z}=road624.at(d).position
  return {x,z}
}
// The courses and work sites are play spaces. Coordinates use the existing
// Brekka frame, survey line, farm footprints and shoreline in the 624 world.
const grid = 6010
export const storyGates:readonly number[] = [6180,6460,6920,7410,7910,8330,8750]
const starts:Record<StoryId,Point>={
  sheep:roamStart, mow:storyBarn, rake:storyBarn, bale:storyBarn, wrap:storyBarn,
  feed:roamStart, rubbish:{x:-1030,z:-2590}, bonfire:{x:-573,z:-769},
  snowmobile:{x:64,z:712}, rally:station(grid),
}
const routes:Record<StoryId,Route>={
  sheep:[[goal('call',52,8,9),goal('call',92,37,9),goal('call',55,66,9)],[goal('pen',33,4,8)]],
  mow:[rows('mow'),[barn('home')]],
  rake:[rows('rake'),[barn('home')]],
  bale:[rolls('bale'),[barn('home')]],
  wrap:[rolls('wrap'),[barn('stack')]],
  feed:[[barn('load')],[goal('feed',60,5,9),goal('feed',78,42,9),goal('feed',34,47,9)],
    // No way to drive: the page behind the racks is the whole of this step.
    [goal('hand',34,47,9)]],
  rubbish:[[goal('collect',-998,-2653),goal('collect',-921,-2692),goal('collect',-834,-2647),
    goal('collect',-757,-2671),goal('collect',-690,-2637)],
    [goal('sort',-888,-2572)]],
  bonfire:[[goal('wood',-625,-769),goal('wood',-670,-744)],[goal('deliver',-653,-693)],
    [goal('watch',-686,-716)]],
  snowmobile:[[goal('snow',73,790,11),goal('snow',8,856,11),goal('snow',-87,812,11),
    goal('snow',-113,702,11),goal('snow',-27,621,11)],[goal('home',64,691,10)]],
  rally:[storyGates.map(d=>{const {x,z}=station(d); return goal('gate',x,z,6.5)}),
    [goal('finish',-902,-2434,7)]],
}
export function storyRoute(id:StoryId):Route {return routes[id]}

// Use the same gate headings as the posts. A car can take a gate in either
// direction, but merely grazing its approach ring never counts as crossing.
const axes=new Map<StoryGoal,Point>()
routes.rally[0].forEach((gate,i)=>axes.set(gate,road624.at(storyGates[i]).forward))
// On the road nobody speaks in the first seconds. Then there is air between two lines,
// and the jingle of a finished place rings out before anybody answers it.
const firstWord=3, air=8, jingle=1.5
// A step's call is about its first place and too late once he has been there. These two answer what was said before them.
const answers:readonly StoryId[]=['rake','rubbish']
const finish=routes.rally[1][0]
axes.set(finish,{x:-71,z:-14})
const snowLoop=routes.snowmobile.flat()
routes.snowmobile[0].forEach((gate,i)=>{
  const prev=snowLoop[i-1]??snowLoop.at(-1)!,next=snowLoop[i+1]
  axes.set(gate,{x:next.x-prev.x,z:next.z-prev.z})
})
export function storyGateAxis(gate:StoryGoal):Point {
  const axis=axes.get(gate)
  if(!axis)throw Error('Expected a story gate')
  return axis
}
function sideOfGate(at:Point,gate:StoryGoal,axis:Point) {
  return (at.x-gate.x)*axis.x+(at.z-gate.z)*axis.z
}

export const storyKey='sandur.story.year.v1'
// Continue in this window when storage is disabled or temporarily full.
const pending=new WeakMap<Store,string>()
let session:string|null=null
const unavailable:Store={getItem:()=>session,setItem:(_,text)=>{session=text}}
function browserStore() {
  if(typeof window==='undefined')return undefined
  try {return window.localStorage} catch {return unavailable}
}
function isId(value:unknown):value is StoryId {
  return typeof value==='string' && Object.hasOwn(routes,value)
}
// A page opens between jobs at the start of an existing drive step. Aron
// starts the rally himself before the bridge, and songs follow delivery.
export function pageStep(id:StoryId) {
  return id==='rally'?0:id==='bonfire'||id==='feed'?2:1
}
function checkpoint(value:unknown):Checkpoint|null {
  if(!value || typeof value!=='object')return null
  const {id,step,target,game}=value as Checkpoint
  if(!isId(id) || !Number.isInteger(step) || !Number.isInteger(target) ||
    !routes[id][step]?.[target])return null
  if(game===true && target===0 && step===pageStep(id))return {id,step,target,game:true}
  return {id,step,target}
}
// A visit to another chapter must not erase a child's half-finished job.
// Nothing in this journal can replace garage settings or previous race wins.
export function readStoryJournal(store:Store|undefined=browserStore()):Journal {
  const data:Journal={completed:[],active:null,checkpoints:{}}
  try {
    const raw=store && (pending.get(store) ?? store.getItem(storyKey))
    const saved=JSON.parse(raw || '{}')
    if(Array.isArray(saved?.completed)) data.completed=[...new Set<StoryId>(saved.completed.filter(isId))]
    for(const value of Object.values(saved?.checkpoints ?? {})) {
      const p=checkpoint(value)
      if(p)data.checkpoints[p.id]=p
    }
    data.active=checkpoint(saved?.active)
    if(data.active)data.checkpoints[data.active.id]=data.active
  } catch { /* Private storage and malformed saves both allow a fresh game. */ }
  return data
}
function keep(data:Journal,store:Store|undefined) {
  if(!store)return
  const text=JSON.stringify(data)
  try {
    write(store,storyKey,text)
    pending.delete(store)
  } catch {pending.set(store,text)}
}
function complete(data:Journal,id:StoryId) {
  if(!data.completed.includes(id))data.completed.push(id)
  forget(data,id)
}
/** Nothing of this chapter is half finished any more. The others keep their places. */
function forget(data:Journal,id:StoryId) {
  delete data.checkpoints[id]
  if(data.active?.id===id)data.active=Object.values(data.checkpoints).at(-1)??null
}
/** A page whose road was driven outside the book: done, with nothing of it left half finished. */
export function finishPage(id:StoryId,store:Store|undefined=browserStore()) {
  const data=readStoryJournal(store)
  complete(data,id)
  keep(data,store)
}
export function readStory(store:Store|undefined=browserStore()):StorySave {
  const {completed,active}=readStoryJournal(store)
  return {completed,active}
}

const heading=(from:Point,to:Point)=>Math.atan2(to.x-from.x,from.z-to.z)
const angle=(r:number)=>Math.atan2(Math.sin(r),Math.cos(r))
const gap=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)

// Sweep the tyre footprint across the ring, so a glancing pass still counts
// when both ends of a physics step fall outside it.
function clipsPickup(from:Point,to:Point,goal:StoryGoal) {
  const dx=to.x-from.x,dz=to.z-from.z
  const x=goal.x-from.x,z=goal.z-from.z
  const t=Math.min(1,Math.max(0,(x*dx+z*dz)/(dx*dx+dz*dz||1)))
  return Math.hypot(x-t*dx,z-t*dz)<=goal.radius+1
}

// Along 624 look ahead through the bends between the seven big gates. The
// final run turns off towards Sæból along the continuation of the survey.
const roadLegs=routes.rally.map((goals,step)=>goals.map((_,i)=>{
  if(step)return [{x:-681,z:-2364},{x:-695,z:-2397},{x:-754,z:-2411},{x:-775,z:-2418.5},{x:-812,z:-2421},{x:-849,z:-2426}]
  const points:Point[]=[]
  const stride=i<2?6:12
  for(let d=(storyGates[i-1]??grid)+stride;d<storyGates[i];d+=stride)points.push(station(d))
  return points
}))

export class StoryPlay {
  readonly route:Route
  // Speed caps in m/s, and the story body's full-throttle speed.
  private readonly caps:StoryCaps
  private readonly top:number
  private readonly grip:number
  game?:StoryPage
  private replayFrom?:'drive'|'cheer'
  phase:'intro'|'drive'|'outro'|'done'='intro'
  // Intro lines still being heard after a fresh pedal press started the
  // drive. Lines that begin once the vehicle moves come over the radio.
  carried=false
  private departLine=-1
  // How many of them there are, and fewer when a place is done before they had their turn.
  private calls=0
  // The line that has the floor or had it last, the clock at which it ends and the one at which the next may begin.
  private told?:{phase:StoryPlay['phase'],index:number}
  private until=0
  private floor=0
  /** The lens is still on its way down to the vehicle: nobody speaks yet. */
  flying=false
  step=0
  target=0
  lineIndex=0
  progress=0
  distance=0
  bearing=0
  private bend=0
  private approach=0
  private from={x:0,z:0}
  helped=false
  // One pull of the helper's twine prepares this row. Don't start the
  // baler or slow the tractor until it would normally accept a pickup.
  baleReady=false
  get baleCue() {
    if(this.phase!=='drive' || this.game || this.goal.action!=='bale')return
    if(this.baleReady || (this.progress && this.helped))return 'tied'
    if(!this.progress && this.distance<=23)return 'bale'
  }
  wave=0
  waveGate=-2
  penCall=false
  penPressed=false
  penCue?:PenHint
  cancelPenCall() {
    this.penCall=this.penPressed=false
    if(this.penCue)this.penCue='call'
  }
  get penHint() {
    if(this.phase==='drive' && !this.game && this.goal.action==='pen')return this.penCue
  }
  private turning=0
  // Seconds of play in this chapter, and the last Kvitta sounded on the move.
  clock=0
  honk?:Honk
  // After a page or the ending opens, the vehicle rolls to rest on the
  // handbrake instead of stopping dead. Nothing is collected meanwhile.
  private rollOut=false
  get rolling() {return this.rollOut}
  private manual=false
  private calm=0
  // Seconds the pedal has been down without a break.
  private pressed=0
  private guidance=1
  // Guidance steers while nobody holds the stick.
  get guided() {return !this.manual}
  spark=0
  get streak() {
    let count=this.target+Number(this.phase==='outro'||this.phase==='done')
    for(let i=0;i<this.step;i++)count+=this.route[i].length
    return count
  }

  constructor(readonly chapter:StoryChapter,resume=true,private readonly chime?:()=>void,
    private readonly store:Store|undefined=browserStore(),
    private readonly effects:Pick<FieldContext,'motion'|'chime'|'sceneCue'>={}) {
    this.route=storyRoute(chapter.id)
    this.caps=storyProfiles[chapter.id].caps
    const car=cars.find(c=>c.id===chapter.car)!
    this.top=storyTop(car)
    this.grip=storyGrip(car)
    const journal=readStoryJournal(store), saved=journal.checkpoints[chapter.id]
    if(saved && !resume) {
      // Begun anew is begun anew, also for whoever leaves in the introduction.
      forget(journal,chapter.id)
      keep(journal,store)
    } else if(saved) {
      this.step=saved.step
      this.target=saved.target
      this.phase='drive'
      this.floor=firstWord
      if(saved.game)this.openPage()
    }
  }

  private openPage() {
    if(this.step===pageStep(this.chapter.id))
      this.game=new StoryPage(this.chapter.id,this.effects.motion!==false,
        this.chapter.id==='bonfire'?this.strum:this.chapter.id==='feed'?this.munch:this.effects.chime)
  }

  // Hay is chewed, and no two mouthfuls sound alike.
  private mouthful=0
  private readonly munch=()=>{this.effects.sceneCue?.('crunch',munches[this.mouthful++%munches.length])}

  // The guitar has strings, not bells. A new note damps the one before.
  private string?:HeldCue
  private readonly strum=(hz:number)=>{
    this.string?.stop(.3)
    this.string=this.effects.sceneCue?.('strum',stroke(hz))
  }

  get replayId():StoryId|undefined {
    if(this.phase!=='drive')return
    if(this.game)return this.game.id
    // The first target after the page is also the saved position after a
    // win. Advancing the goal closes the offer, even after a reload.
    if(this.step===pageStep(this.chapter.id) && this.target===0)return this.chapter.id
  }

  replayPage() {
    if(!this.replayId)return false
    this.cancelPenCall()
    if(!this.game)this.replayFrom='drive'
    else if(this.game.won)this.replayFrom??='cheer'
    this.rollOut=false
    this.openPage()
    return true
  }

  get goals() {return this.route[this.step]}
  get goal() {return this.goals[this.target]}
  get pickup() {return !!pickupSeconds[this.goal.action]}
  get interact() {return handoffs.has(this.goal.action)}
  get canHelp() {
    return this.phase==='drive' && !this.game && (this.pickup
      ? !this.progress && this.distance<=this.goal.radius+7
      : this.interact && this.inRange && !this.helped)
  }
  get inRange() {return this.distance<=this.goal.radius}
  // The last goal before a page or the ending.
  get arriving() {
    return this.target===this.goals.length-1 &&
      (this.step+1===this.route.length || this.step+1===pageStep(this.chapter.id))
  }
  // Both bonfire calls describe an arrival. A replay from the road keeps
  // the lookout cue, so it must keep the silence of that drive as well.
  get quietLeg() {
    if(this.finishing)return false
    if(this.parted)return true
    if(this.waits || this.stale)return true
    // Intro lines carried onto the road are heard out first.
    if(this.carried || this.chapter.id!=='bonfire' || this.phase!=='drive')return false
    if(this.step===1)return !this.inRange && !this.progress
    return this.step===2 && (!this.game || this.replayFrom==='drive')
  }
  /** Whoever has the floor is still on what came before. */
  private get finishing() {return this.clock<this.until && !this.toldNow}
  private get toldNow() {return !!this.told && this.told.phase===this.next.phase && this.told.index===this.next.index}
  private get waits() {return this.phase!=='intro' && this.clock<this.floor && !this.toldNow}
  /** A line of the page is next to speak, as soon as there has been air. */
  get speaksNext() {return this.waits && !this.stale}
  private get stale() {
    if(this.phase!=='drive' || this.carried || this.toldNow)return false
    const {id}=this.chapter
    return this.game?id==='snowmobile':this.target>0 && !(this.step===0 && answers.includes(id))
  }
  private listen() {
    if(this.flying || this.phase==='done' || this.quietLeg || this.finishing || this.toldNow)return
    this.told=this.next
    const end=this.clock+clipSeconds(storyVoiceId(this)!)
    this.until=end+.4
    // At the end they talk as people do.
    this.floor=this.phase==='outro'?0:end+air
  }
  /** An introduction line is heard on the road just now: the next press answers it. */
  get calling() {return this.carried && !this.quietLeg}
  get overRadio() {return this.carried && this.lineIndex>this.departLine}
  // A chapter whose first step is a page keeps its parked introduction.
  private get departs() {return pageStep(this.chapter.id)!==0}
  // Whether the natural end of the current line moves the conversation on.
  get voiceAdvances() {
    return this.carried || this.phase==='intro' || this.phase==='outro'
  }
  lineEnded() {
    if(this.finishing) {this.until=0;return}
    this.until=0
    if(!this.carried) {
      if(this.voiceAdvances)this.advance()
      return
    }
    if(++this.lineIndex<this.calls)return
    this.carried=false
    this.lineIndex=0
  }
  private depart() {
    this.phase='drive'
    this.carried=true
    this.departLine=this.lineIndex
    this.calls=this.chapter.intro.length
    this.floor=Math.max(this.floor,this.clock+firstWord)
    this.openPage()
    this.save()
  }
  /** A film told the introduction: the drive is on, at the speed the vehicle has.
   *  Its introduction lines that were skipped come over the radio. */
  enter(run:StoryVehicle,unheard:readonly string[]=[]) {
    if(this.phase!=='intro')return
    const {intro,id}=this.chapter
    const first=intro.findIndex((_,i)=>unheard.includes(`${id}-intro-${i+1}`))
    this.lineIndex=first<0?intro.length-1:first
    // A chapter that starts with a page keeps its parked conversation.
    if(first>=0 && !this.departs) {run.speed=0;return}
    if(first<0)this.advance()
    else {this.depart();this.departLine=first-1}
    if(this.game)run.speed=0
    this.measure(run)
  }
  /** The kit has the closing lines: the page itself says nothing more. */
  parted=false
  /** A film told the ending. */
  close() {if(this.phase==='outro')this.phase='done'}

  // The checkpoint already points at the next leg. Keep the current
  // speaker until the child can act on the next driving instruction.
  get cue() {return this.finishing?this.told!:this.next}
  private get next():{phase:StoryPlay['phase'],index:number} {
    if(this.carried)return {phase:'intro' as const,index:this.lineIndex}
    if(this.phase==='outro' && this.lineIndex===-1)return {phase:'drive' as const,index:this.step}
    if(this.phase!=='drive')return {phase:this.phase,index:this.lineIndex}
    if(this.replayFrom==='drive')return {phase:this.phase,index:this.step}
    if(this.game && this.step===0)return {phase:'intro' as const,index:this.chapter.intro.length-1}
    // A page with no road after it says nothing more.
    return {phase:'drive' as const,index:this.step-Number(!!this.game || this.goal.action==='hand')}
  }
  get line():StoryLine {
    const {phase,index}=this.cue
    if(phase==='drive')return this.chapter.steps[index].line
    return (phase==='intro'?this.chapter.intro:this.chapter.outro)[index]
  }
  get cargo() {
    if(this.phase!=='drive')return 0
    switch(this.chapter.id) {
      case 'sheep': case 'rubbish': case 'wrap':
        return this.step?this.route[0].length:this.target
      case 'bonfire':return this.step===2?0:this.step?2:this.target
      case 'feed':return this.step===1?this.goals.length-this.target:0
      default:return 0
    }
  }

  private save(done=false) {
    const data=readStoryJournal(this.store)
    const id=this.chapter.id
    if(done)complete(data,id)
    else {
      data.active={id,step:this.step,target:this.target}
      if(this.game && !this.game.won)data.active.game=true
      data.checkpoints[id]=data.active
    }
    keep(data,this.store)
  }

  advance() {
    if(this.phase!=='intro' && this.phase!=='outro')return
    if(this.finishing) {this.until=0;return}
    this.until=0
    const intro=this.phase==='intro'
    const lines=intro?this.chapter.intro:this.chapter.outro
    if(this.lineIndex+1<lines.length) {this.lineIndex++;return}
    if(intro) {
      this.phase='drive'
      this.lineIndex=0
      this.floor=Math.max(this.floor,this.clock+firstWord)
      this.openPage()
      this.save()
    } else this.phase='done'
  }

  private measure(run:StoryVehicle) {
    // The swath belongs to the implement, a few metres behind the driver.
    const reach=this.goal.action==='mow'?2.85:this.goal.action==='rake'?3.18:0
    this.distance=reach?Math.hypot(this.goal.x-run.x+Math.sin(run.yaw)*reach,
      this.goal.z-run.z-Math.cos(run.yaw)*reach):gap(run,this.goal)
    this.bearing=angle(heading(run,this.goal)-run.yaw)
  }

  // Where the way to this goal began.
  private get mark():Point {
    return this.goals[this.target-1] ?? this.route[this.step-1]?.at(-1) ?? starts[this.chapter.id]
  }
  private strayed(run:StoryVehicle) {
    const near=(at:Point)=>gap(run,at)<=strayMetres
    return !near(this.goal) && !near(this.mark) &&
      !(this.chapter.id==='rally' && roadLegs[this.step][this.target].some(near))
  }

  place(run:StoryVehicle) {
    this.baleReady=false
    this.wave=0
    this.waveGate=-2
    this.penCall=this.penPressed=false
    this.penCue=undefined
    const {mark}=this
    run.x=mark.x
    run.z=mark.z
    this.bend=this.progress=this.turning=this.spark=this.calm=0
    this.helped=this.manual=this.rollOut=false
    this.guidance=1
    run.yaw=heading(run,this.guide(run))
    run.speed=run.steer=0
    run.braking=run.boosting=false
    run.recovered=true
    this.measure(run)
  }

  // Slow for the deck and the tight turn at the Hraun junction beyond it.
  private get crossing() {
    return this.step===0 && (this.target===0 || this.target===1 && this.bend<22)
  }

  /** A place further on along the way that is shown, round what stands between. */
  lead?:(run:StoryVehicle)=>{x:number,z:number}|undefined
  private guide(run:StoryVehicle) {
    const {action}=this.goal
    if(this.chapter.id!=='rally')
      return this.distance>this.goal.radius+16 && action!=='mow' && action!=='rake' && this.lead?.(run) || this.goal
    const points=roadLegs[this.step][this.target]
    const ahead=Math.max(this.crossing?9:15,run.speed*.7)
    while(this.bend<points.length && gap(run,points[this.bend])<ahead)this.bend++
    return points[this.bend]??this.goal
  }

  private hold(dt:number,steer:number) {
    const stick=Math.abs(steer)
    if(stick>handTakeover) {
      this.manual=true
      this.calm=0
    } else if(this.manual) {
      this.calm=stick<handRelease?this.calm+dt:0
      if(this.calm>=handSettle-1e-9)this.manual=false
    }
    this.guidance=this.manual?0:Math.min(1,this.guidance+dt/handBlend)
  }

  // Only the story feeds these controls into its vehicle. Steering by hand
  // instantly overrides guidance. No steering input ever moves a parked car.
  controls(dt:number,run:StoryVehicle,input:StoryInput):Drive {
    const parked:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:true,
      item:false,shiftUp:false,shiftDown:false,reset:false}
    // A replay can begin at speed. Stop before the first physics tick so
    // braking distance cannot carry the car through the next gate. A page
    // reached by driving lets the vehicle roll out instead.
    if(this.rollOut && run.speed===0)this.rollOut=false
    if(this.game && !this.rollOut)run.speed=run.steer=0
    if(this.phase!=='drive' || this.game)return parked
    this.measure(run)
    const axis=axes.get(this.goal)
    if(axis)this.approach=sideOfGate(run,this.goal,axis)
    this.from.x=run.x
    this.from.z=run.z
    if(this.interact && (this.progress || this.inRange && !input.brake))return parked
    // Run straight through a bale even when the nose has passed its centre.
    const working=this.pickup && this.progress>0
    const error=working?0:angle(heading(run,this.guide(run))-run.yaw)
    this.hold(dt,input.steer)
    const assist=!this.manual && input.throttle>.01 && !input.brake
    // If a child lets go halfway through a tight turn the tool can be
    // inside the tractor’s turning circle. Rejoin at the last completed mark.
    this.turning=assist && Math.abs(error)>1 && this.distance<12?this.turning+dt:0
    // With the pedal held down a wide bend costs no speed: the stick goes no further than the push it leans on,
    // or as far as the mark asks when it lies inside that bend. Whoever taps turns tight and slow.
    // The body turns by 1.85 rad/s at full stick, a little less the faster it goes.
    this.pressed=input.throttle>.01?this.pressed+dt:0
    const {carve}=this.caps, wide=!!carve && this.pressed>1.5, pace=Math.max(1,run.speed)
    const ask=this.distance>this.goal.radius?2*pace*pace*Math.sin(Math.min(Math.abs(error),Math.PI/2))/Math.max(30,this.distance):0
    const lock=wide?Math.min(1,Math.max(carve,ask)*(1+.029*pace)/(1.85*this.grip*pace)):1
    const guided=Math.max(-lock,Math.min(lock,2.4*error))
    const steer=assist?guided*this.guidance+input.steer*(1-this.guidance):input.steer
    const rally=this.chapter.id==='rally'
    const work=this.goal.action==='mow' || this.goal.action==='rake'
    // Guided and by-hand caps in m/s. Guidance stays gentle for the child;
    // a grown-up steering by hand may drive the same job a little quicker.
    const hand=this.manual
    const {caps}=this
    const cruise=work && caps.work || caps
    let speed=hand?cruise.hand:cruise.guided
    if(working && caps.load && (this.goal.action==='bale'||this.goal.action==='wrap'))speed=caps.load
    if(caps.crossing && this.crossing)speed=caps.crossing
    if(assist && !wide && Math.abs(error)>.42)speed=Math.min(speed,caps.turn)
    if(this.interact)speed=Math.min(speed,Math.sqrt(2*handoffEase*Math.max(1,this.distance-this.goal.radius*.6)))
    // Ease in before a page or the ending, so the vehicle arrives slowly
    // and rolls to rest where the next thing happens. The rally car slides
    // in on the handbrake.
    let brake=input.brake,handbrake=input.handbrake
    if(this.arriving && !this.interact) {
      // A load completes after its pickup time, which an early press can
      // start up to 7 m before its ring; a gate completes at its line,
      // anything else at the edge of its ring.
      const firm=rally?arrivalSlide:arrivalBrake
      const loading=(pickupSeconds[this.goal.action]??0)*(1-this.progress)
      const left=this.progress?0:Math.max(0,axis?this.distance:this.distance-this.goal.radius-(this.pickup?7:0))
      const ease=Math.sqrt((arrivalSpeed+firm*loading)**2+2*firm*left)
      speed=Math.min(speed,ease)
      if(run.speed>ease+.3) {
        if(rally)handbrake=true
        else brake=1
      }
    }
    // A passenger can call for nitro, but the steering aid still needs room
    // to turn a trailer and to park for handoffs.
    const helper=input.helper && input.boost && this.distance>14 && Math.abs(error)<.4
    return {...input,steer,brake,handbrake,boost:rally && input.boost || !!helper,
      throttle:Math.min(input.throttle,speed/this.top)}
  }

  update(dt:number,run:StoryVehicle,input:StoryInput) {
    this.tick(dt,run,input)
    this.listen()
  }
  private tick(dt:number,run:StoryVehicle,input:StoryInput) {
    this.penPressed=false
    this.clock+=Math.max(0,dt)
    // The flags finish their salute on the same poles, even when the
    // rider passes them or the last gate opens the jumping game.
    if(this.wave>0) {
      this.wave-=dt/1.1
      if(this.wave<1e-8) {
        this.wave=0
        this.waveGate=-2
      }
    }
    this.spark=Math.max(0,this.spark-dt/1.2)
    if(!this.spark && !this.progress)this.helped=false
    if(this.game) {
      const won=this.game.won
      const close=this.game.update(dt,input)
      // A child who leaves during the cheer has still finished this page.
      if(!won && this.game.won && !this.replayFrom)this.save()
      if(close) {
        this.game=undefined
        this.replayFrom=undefined
        // The start page of the rally: he drives a little first, and there the river is.
        if(!this.step)this.floor=Math.max(this.floor,this.clock+firstWord)
        if(this.goal.action==='hand')this.earn(run)
      }
      return
    }
    // Kvitta answers a spoken line like the item button does. On the move
    // it is the horn, which never moves the vehicle.
    if(this.phase!=='drive') {
      if(input.item || input.kvitta)this.advance()
      else if(input.go && this.phase==='intro' && this.departs)this.depart()
      return
    }
    if(input.kvitta)this.honk={x:run.x,z:run.z,at:this.clock}
    // The pause menu's reset recovers the vehicle, which lands it back on
    // the last mark here.
    if(run.recovered || this.turning>3.5 || this.strayed(run)) {
      if(!run.recovered)maydayFrom('stuck',run)
      this.place(run)
      return
    }
    this.measure(run)
    if(input.item && dt>0 && !this.wave && this.goal.action==='snow') {
      this.waveGate=this.target
      this.wave=1
    }
    if(this.goal.action==='pen' && input.item && dt>0 && !this.penCall)this.penPressed=this.penCall=true
    if(dt<=0 && this.goal.action==='bale')return
    // Don't turn a stray tap made under the Nitro hint into a prepared row.
    if(input.helper && input.item && this.baleCue==='bale') {
      this.baleReady=true
      this.effects.chime?.(784)
    }
    const help=(this.baleReady || input.item) && this.canHelp
    // Once hooked, a load stays hooked through the turn.
    if(!this.progress && !this.inRange && !help && !(this.pickup && clipsPickup(this.from,run,this.goal)))return
    const axis=axes.get(this.goal)
    if(axis && this.approach*sideOfGate(run,this.goal,axis)>0)return
    const seconds=pickupSeconds[this.goal.action] ?? (this.interact ? .9 : 0)
    if(seconds) {
      if(!this.progress)this.helped=false
      if(help) {
        // Solo taps still grab early and speed up unloading.
        this.helped=true
        if(input.helper && !this.baleReady)this.effects.chime?.(784)
        this.baleReady=false
      }
      const rate=this.interact && this.helped ? 2 : 1
      this.progress=Math.min(1,this.progress+Math.min(.1,dt)*rate/seconds)
      if(this.progress<1)return
    }
    this.earn(run)
  }

  private earn(run:StoryVehicle) {
    this.baleReady=false
    this.bend=this.progress=this.turning=0
    this.spark=1
    run.nitro=1
    if(this.target+1<this.goals.length)this.target++
    else if(this.step+1<this.route.length) {
      // Whoever speaks finishes. What had not had its turn belonged to the place he leaves.
      if(this.carried) {
        this.calls=this.lineIndex+Number(!this.waits)
        if(this.waits) {this.carried=false;this.lineIndex=0}
      }
      this.step++
      this.target=0
      this.openPage()
      if(this.game)this.rollOut=true
    } else {
      this.penCall=this.carried=false
      this.phase='outro'
      // At the lookout, play Adda Langamma's existing drive clip before the two
      // closing lines. One stop and the same completed chapter checkpoint.
      this.lineIndex=this.goal.action==='watch'?-1:0
      this.rollOut=true
    }
    this.measure(run)
    this.save(this.phase==='outro')
    // In the hayfield a whole row is one piece of work.
    const row=(this.chapter.id==='mow'||this.chapter.id==='rake') && this.step===0
    if(row && this.target%5)return
    this.chime?.()
    const rung=this.clock+jingle
    this.floor=this.phase==='outro'?Math.max(rung,this.until):Math.max(rung,this.floor)
  }
}
