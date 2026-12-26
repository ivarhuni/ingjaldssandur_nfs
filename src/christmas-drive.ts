import { write } from './party/album'
import { maydayFrom } from './rescue-call'
import { crash } from './crash-guard'
import { bridge } from './descent'
import { descentDrives } from './descent-drives'
import { tr } from './i18n'
import { road624 } from './road-624'
import { linePlaces } from './farm-line'
import { closing } from './closing'
import type { RoamDrive } from './roam-drive'
import type { StoryLine, StorySpeaker } from './story-book'
import type { Drive } from './types'

type Point = {x:number,z:number}
type Post = Point & {yaw:number}
/** Where a pair of lanterns or an arch stands on the way, and at the end the stop itself. */
export type ChristmasPost = Post & {radius:number}
export type ChristmasStop = Post & {id:'hraun'|'hall'|'astun'|'saebol',name:string}
export const christmasStops:readonly ChristmasStop[]=[
  {id:'hraun',name:'Hraun',x:64,z:688,yaw:-2.25},
  {id:'hall',name:'Samkomuhúsið',x:-687,z:-769,yaw:-2.1},
  {id:'astun',name:'Ástún',x:-645,z:-1240,yaw:-1.25},
  {id:'saebol',name:'Sæból',x:-891,z:-2494,yaw:-.75},
]
function say(speaker:StorySpeaker,is:string,en:string,clip=0):StoryLine & {clip:number} {
  return {speaker,clip,get text() {return tr(en,is)}}
}
// clip: the number the recording was given when a phase had more lines.
const intro=[
  say('arelia','Aron Máni og Jói! Það vantar jólaljós í dalinn.',
    'Aron Máni and Jói! We need Christmas lights in the valley.'),
  say('gauja','Komið fyrst til mín í Hraun. Ég finn ekki allar perurnar!',
    'Come to Hraun first. I can’t find all the bulbs!',2),
]
// To Hraun nobody calls: Gauja asked for you in the opening.
const calls=[
  say('sigurvins','Sleðinn er á leið að Samkomuhúsinu. Hjálpið mér með pakkana!',
    'The sleigh’s coming to the hall. Help me with the presents!',1),
  say('gummi','Heyrið þið þetta? Kindurnar í Ástúni ætla að syngja!',
    'Can you hear that? The sheep at Ástún are going to sing!',2),
  say('betty','Við bíðum eftir ykkur á Sæbóli með stjörnuna.',
    'We’re waiting for you at Sæból with the star.',3),
]
/** Bettý while the star comes on and over the leap, Guðni at the photograph. */
export const finale=[
  say('betty','Þarna kviknaði á stjörnunni! Sjáið hvað hún skín langt.',
    'The star is shining! Look how far the light goes.'),
  say('gudni','Takk, Aron Máni og Jói. Gleðileg jól!',
    'Thank you, Aron Máni and Jói. Merry Christmas!',2),
]
// Seconds: a line stays this long, and a held pedal sets off a little sooner.
const lineTime=4,callTime=5,opened=1
/** Seconds of a held pedal that light a whole house. */
export const lightTime=6
/** From here on a pedal counts as held: on the road, at a house and at the start. */
export const held=.05
/** With no key for this long the evening goes on by itself. */
export const idleHelp=20

const gap=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.z-a.z)
const heading=(a:Point,b:Point)=>Math.atan2(b.x-a.x,a.z-b.z)
const angle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
const deck=road624.at(bridge).position
const [hraun,hall,astun,saebol]=christmasStops
function road(from:number,to:number) {
  const points:Point[]=[]
  for(let d=from;d<to;d+=6)points.push(road624.at(d).position)
  points.push(road624.at(to).position)
  return points
}
// Up the lane to Hraun, a step to the side where a cairn and a pole stand at its edge.
const lane=[[-110,246],[-103.5,259.5],[-63.56,334.5],[-45.5,415],[-37.5,449],[-26,473],[-18.16,490.6],[18.16,546.35],[54.48,624.4]].map(([x,z])=>({x,z}))
const hallTurn={x:-435,z:descentDrives[1].points[0][1]}
// Use 624 and both surveyed farm drives. The links through the snowy fields,
// parking places and the turn into the festival are playful approximations.
// Nothing that can be hit stands within three metres of them.
const itineraries=[
  [{x:14,z:2},{x:56,z:11},{x:104,z:92},{x:98,z:170},{x:91,z:215},{x:84,z:236},
    ...road(6046,6221),{x:-112,z:231},...lane,hraun],
  [hraun,...[...lane].reverse(),{x:-114,z:226},...road(6249,7292),hallTurn,hall],
  [hall,hallTurn,...road(7312,7730),{x:-524,z:-1195},astun],
  // Before Sæból between the ends of two fences, and then along the inside of the first.
  [astun,{x:-525,z:-1246},...road(7816,8910),{x:-695,z:-2397},{x:-754,z:-2408},
    {x:-773.4,z:-2417},{x:-790,z:-2421},{x:-835,z:-2422.5},{x:-866,z:-2463},saebol],
]

const poles=linePlaces(road624)

// Resample into equal distances so the wheel can look through a bend while
// the lanterns remain widely spaced. Work backwards from each bend to
// start slowing early, giving even a turbo tune room to coast down.
function route(points:Point[]) {
  const metres=[0]
  for(let i=1;i<points.length;i++)metres.push(metres[i-1]+gap(points[i-1],points[i]))
  const length=metres.at(-1)!
  const count=Math.ceil(length/4)
  const step=length/count
  let end=1
  function at(d:number):Point {
    while(end<points.length-1 && d>metres[end])end++
    const t=(d-metres[end-1])/(metres[end]-metres[end-1])
    const a=points[end-1],b=points[end]
    return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}
  }
  const line=Array.from({length:count+1},(_,i)=>at(i*step))
  const speed=new Float32Array(count+1)
  speed[count]=3
  for(let i=count-1;i>=0;i--) {
    const p=line[i]
    const bend=i===0?0:Math.abs(angle(heading(line[Math.max(i-3,0)],p)-
      heading(p,line[Math.min(i+3,count)])))
    const cap=bend>.6?8:bend>.3?13:bend>.15 || gap(p,deck)<50?18:28
    speed[i]=Math.min(cap,Math.sqrt(speed[i+1]**2+step*9))
  }
  const marks=Math.round(length/37)
  const indices=Array.from({length:marks},(_,i)=>{
    const at=Math.round((i+1)*count/marks)
    // A few metres on or back, wherever no pole of the power line stands in
    // the picture of the arch or beside a lantern.
    return i===marks-1?at:[0,1,-1,2,-2,3,-3,4,-4,5,-5].map(n=>at+n).find(k=>free(line,k))??at
  })
  return {line,indices,length,speed,step}
}
function free(line:Point[],k:number) {
  const p=line[k],yaw=heading(line[k-1],line[k+1]),s=Math.sin(yaw),c=Math.cos(yaw)
  return poles.every(q=>Math.abs((q.x-p.x)*c+(q.z-p.z)*s)>9.5||Math.abs((q.x-p.x)*s-(q.z-p.z)*c)>11)
}
type Route = ReturnType<typeof route>
const routes=itineraries.map(route)
/** The way to each farm, four metres from point to point. */
export const christmasRoutes:readonly (readonly Point[])[]=routes.map(r=>r.line)
function lightTrail({line,indices}:Route,stop:ChristmasStop):ChristmasPost[] {
  return indices.map((i,k)=>k===indices.length-1?{...stop,radius:5}:
    {...line[i],yaw:heading(line[i-1],line[i+1]),radius:10})
}

/**
 * The convoy home. Mission 16 (Y17) records the stretch of 624 it ploughed;
 * once it registers that record here, the finale can add a last leg that
 * drives the lit convoy home on it. Until then it returns nothing and the
 * round ends at Sæból as before.
 */
export const christmasConvoy:{ploughed:()=>readonly {x:number,z:number}[]|undefined}={ploughed:()=>undefined}

export const christmasKey='sandur.story.christmas.v1'
type Store=Pick<Storage,'getItem'|'setItem'>
type Checkpoint={leg:number,target:number,phase:'drive'|'game',earned:number}
export type ChristmasSave={completed:number,best:number,active:Checkpoint|null}
// An unavailable or full store still lets a family resume in this session.
const pending=new WeakMap<Store,string>()
let session:string|null=null
const unavailable:Store={getItem:()=>session,setItem:(_,text)=>{session=text}}
function browserStore() {
  if(typeof window==='undefined')return undefined
  try {return window.localStorage} catch {return unavailable}
}
function valid(n:number,max=Number.MAX_SAFE_INTEGER) {return Number.isSafeInteger(n) && n>=0 && n<=max}
export function readChristmas(store=browserStore()):ChristmasSave {
  const data:ChristmasSave={completed:0,best:0,active:null}
  try {
    const raw=store && (pending.get(store)??store.getItem(christmasKey))
    const saved=JSON.parse(raw||'{}')
    if(valid(saved?.completed))data.completed=saved.completed
    if(valid(saved?.best))data.best=saved.best
    if(saved?.active) {
      const {leg,target,phase,earned}=saved.active
      if(valid(leg,routes.length-1) && valid(target,routes[leg].indices.length-1) &&
          valid(earned,8) &&
          (phase==='drive' && earned===0 || phase==='game' && target===routes[leg].indices.length-1))
        // A stop counts its lights out of 8. Format 2 counted rounds of
        // 3, 3 and 2 lights.
        data.active={leg,target,phase,earned:saved.format===2?[0,3,6,8][earned]??0:earned}
    }
  } catch { /* A damaged journal can be replaced on the next drive. */ }
  return data
}

function keep(data:ChristmasSave,store?:Store) {
  if(!store)return
  const text=JSON.stringify({...data,format:3})
  try {
    write(store,christmasKey,text)
    pending.delete(store)
  } catch {pending.set(store,text)}
}

export class ChristmasDrive {
  phase:'intro'|'drive'|'game'|'finale'|'done'='intro'
  leg=0
  target=0
  /** Eighths of this stop's lights that are on, as they are saved. */
  earned=0
  /** How far the lights of this stop have come, 0 to 1. */
  glow=0
  lineIndex=0
  posts:readonly ChristmasPost[]
  arrival=0
  /** Seconds this line or this phase has lasted. */
  time=0
  /** Seconds the next farm's call still stays on the glass. */
  talk=0
  /** Seconds since any key or pedal was used. */
  idle=0
  /** Somebody has a key down in this frame: the car that goes by itself is no hand. */
  touched=false
  private nearest=0
  private lost=0
  private second=0

  constructor(resume=true,private readonly chime?:(hz:number)=>void,private readonly store=browserStore()) {
    const kept=readChristmas(store)
    if(resume)Object.assign(this,kept.active)
    // Begun anew is begun anew, also for whoever leaves in the introduction.
    else if(kept.active)keep({...kept,active:null},store)
    this.glow=this.earned/8
    this.posts=lightTrail(this.route,this.stop)
  }

  private get route() {return routes[this.leg]}
  /** The whole drive to the next house, as a line on the ground. */
  get path():readonly Point[] {return this.route.line}
  get goal() {return this.posts[this.target]}
  get stop() {return christmasStops[this.leg]}
  get lit() {return this.phase==='finale' || this.phase==='done'?4:this.leg}
  get score() {return this.lit*100}
  get lineCount() {return this.phase==='intro'?intro.length:1}
  get line() {return this.phase==='intro'?intro[this.lineIndex]:this.lit===4?finale[0]:calls[Math.max(0,this.leg-1)]}
  /** Somebody at the next farm is speaking. */
  get calling() {return this.phase==='drive' && !this.arrival && this.talk>0}

  private save() {
    if(!this.store)return
    const data=readChristmas(this.store)
    const {leg,target,phase,earned}=this
    if(phase==='finale') {
      data.completed++
      data.best=Math.max(data.best,this.score)
      data.active=null
    } else if(phase==='game' || phase==='drive')data.active={leg,target,phase,earned}
    else return
    keep(data,this.store)
  }

  advance() {
    if(this.phase!=='intro' && this.phase!=='finale')return
    if(this.phase==='finale') {this.phase='done';return}
    this.time=0
    if(this.lineIndex+1<this.lineCount) {this.lineIndex++;return}
    this.setOff()
  }
  private setOff() {
    this.phase='drive'
    this.lineIndex=this.time=0
    this.save()
  }

  private milestone(earned:number) {
    if(earned<=this.earned)return
    this.earned=earned
    this.save()
  }

  light(run:RoamDrive) {
    if(this.phase!=='game')return
    this.time=this.lineIndex=0
    if(this.leg===christmasStops.length-1) {
      this.phase='finale'
      this.earned=8
    } else {
      this.phase='drive'
      this.leg++
      this.posts=lightTrail(this.route,this.stop)
      this.earned=this.glow=this.target=0
      this.place(run)
      this.arrival=1
      this.talk=callTime
    }
    this.save()
    this.chime?.(392)
    this.second=.25
  }

  place(run:RoamDrive) {
    const {line,indices}=this.route
    this.nearest=indices[this.target-1]??0
    const parked=this.phase==='game' || this.lit===4
    const p=parked?this.stop:line[this.nearest]
    // A house may just have thrown the car back: that flight ends here.
    crash.guard?.moved?.(run)
    run.x=p.x
    run.z=p.z
    run.yaw=parked?this.stop.yaw:heading(p,line[this.nearest+1])
    run.speed=run.steer=run.impact=0
    run.braking=run.boosting=false
    run.recovered=true
    this.lost=this.arrival=0
  }

  private measure(run:RoamDrive) {
    const {indices,line}=this.route
    // Keep measurement local to the current stretch. Passing close to the
    // outward lane later on cannot accidentally skip the active destination.
    const start=indices[this.target-1]??0,end=indices[this.target]
    let dist=Infinity
    for(let i=start;i<=end;i++) {
      const d=gap(run,line[i])
      if(d<dist) {this.nearest=i;dist=d}
    }
    return dist
  }

  // Real throttle and steering go to the same physics as free roaming.
  // On release of the stick, a child holding only gas gets a gentle steer.
  controls(dt:number,run:RoamDrive,input:Drive):Drive {
    if(this.phase!=='drive' || this.arrival>0 || input.reset)
      return {...input,steer:0,throttle:0,brake:0,boost:false,handbrake:true,reset:false}
    if(this.idle>idleHelp)input={...input,throttle:.5}
    const {speed,line}=this.route
    const dist=this.measure(run)
    const cap=speed[this.nearest]
    const assist=Math.abs(input.steer)<.08 && input.throttle>held && !input.brake && !input.handbrake
    const look=clamp(Math.round(Math.abs(run.speed)*.17),2,8)
    const aim=line[Math.min(line.length-1,this.nearest+look)]
    const error=angle(heading(run,aim)-run.yaw)
    this.lost=assist && (dist>24 || Math.abs(error)>1.25)?this.lost+dt:0
    const steer=assist?clamp(2.5*error,-1,1):input.steer
    const limit=assist && Math.abs(error)>.5?Math.min(cap,7):cap
    return {...input,steer,boost:false,throttle:Math.min(input.throttle,limit/66),
      brake:assist && run.speed>limit*1.06?1:input.brake}
  }

  update(dt:number,run:RoamDrive,input:Drive) {
    this.time+=dt
    // The second of the two soft notes for a house that is lit.
    if(this.second>0 && (this.second-=dt)<=0)this.chime?.(523.25)
    // At a house only the pedal and the press light anything, so nothing else counts as awake.
    const asleep=input.throttle<=held && !input.item &&
      (this.phase==='game' || Math.abs(input.steer)<.08 && !input.brake && !input.handbrake && !input.reset)
    this.touched=!asleep
    this.idle=asleep?this.idle+dt:0
    if(this.phase==='intro' || this.phase==='finale') {
      if(this.phase==='intro' && this.time>=opened && input.throttle>held)this.setOff()
      else if(input.item || this.time>=(this.phase==='finale'?closing:lineTime))this.advance()
      return
    }
    if(this.phase==='game') {
      // Bulb after bulb while a pedal is held, an eighth of them for a press.
      if(input.item)this.glow+=1/8
      if(input.throttle>held || this.idle>=idleHelp)this.glow+=dt/lightTime
      this.glow=Math.min(1,this.glow)
      if(this.glow<1)this.milestone(Math.floor(this.glow*8))
      else this.light(run)
      return
    }
    if(this.phase!=='drive')return
    if(this.arrival>0) {this.arrival=Math.max(0,this.arrival-dt/2.2);return}
    this.talk=Math.max(0,this.talk-dt)
    if(input.reset || run.recovered || this.lost>2.2) {
      if(!run.recovered)maydayFrom(input.reset?'call':'stuck',run)
      this.place(run)
      return
    }
    this.measure(run)
    const goal=this.goal
    if(this.target===this.posts.length-1) {
      if(gap(run,goal)>goal.radius)return
      this.phase='game'
      this.time=this.glow=0
      this.place(run)
      this.save()
      return
    }
    // Recover on the centreline, never in a verge.
    const along=(run.x-goal.x)*Math.sin(goal.yaw)-(run.z-goal.z)*Math.cos(goal.yaw)
    if(along<0 || gap(run,goal)>15)return
    this.target++
    this.measure(run)
    this.save()
  }
}
