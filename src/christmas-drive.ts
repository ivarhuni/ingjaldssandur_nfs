import { bridge } from './descent'
import { descentDrives } from './descent-drives'
import { tr } from './i18n'
import { road624 } from './road-624'
import type { RoamDrive } from './roam-drive'
import type { StoryLine, StorySpeaker } from './story-book'
import type { Drive } from './types'

type Point = {x:number,z:number}
type Post = Point & {yaw:number}
export type ChristmasStar = Post & {radius:number,bonus:boolean}
export type ChristmasStop = Post & {id:'hraun'|'hall'|'astun'|'saebol',name:string}
export const christmasStops:readonly ChristmasStop[]=[
  {id:'hraun',name:'Hraun',x:64,z:688,yaw:-2.25},
  {id:'hall',name:'Samkomuhúsið',x:-687,z:-769,yaw:-2.1},
  {id:'astun',name:'Ástún',x:-635,z:-1262,yaw:-1.25},
  {id:'saebol',name:'Sæból',x:-891,z:-2494,yaw:-.75},
]
function say(speaker:StorySpeaker,is:string,en:string):StoryLine {
  return {speaker,get text() {return tr(en,is)}}
}
const intro=[
  say('arelia','Aron Máni og Jói! Það vantar jólaljós í dalinn.',
    'Aron Máni and Jói! We need Christmas lights in the valley.'),
  say('kristjan','Sjáið þið stjörnurnar í snjónum? Þær vísa ykkur veginn.',
    'See the stars in the snow? They’ll show you the way.'),
  say('gauja','Komið fyrst til mín í Hraun. Ég finn ekki allar perurnar!',
    'Come to Hraun first. I can’t find all the bulbs!'),
]
const calls=[
  say('gauja','Yfir brúna og svo heim að Hrauni!',
    'Over the bridge and on to Hraun!'),
  say('sigurvins','Sleðinn er á leið að Samkomuhúsinu. Hjálpið mér með pakkana!',
    'The sleigh’s coming to the hall. Help me with the presents!'),
  say('gummi','Heyrið þið þetta? Kindurnar í Ástúni ætla að syngja!',
    'Can you hear that? The sheep at Ástún are going to sing!'),
  say('betty','Við bíðum eftir ykkur á Sæbóli með stjörnuna.',
    'We’re waiting for you at Sæból with the star.'),
]
const finale=[
  say('betty','Þarna kviknaði á stjörnunni! Sjáið hvað hún skín langt.',
    'The star is shining! Look how far the light goes.'),
  say('arelia','Ég sé hana alla leið heim að Brekku!',
    'I can see it all the way from Brekka!'),
  say('gudni','Takk, Aron Máni og Jói. Gleðileg jól!',
    'Thank you, Aron Máni and Jói. Merry Christmas!'),
]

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
const lane=descentDrives[0].points.slice(1,-1).map(([x,z])=>({x,z}))
const hallTurn={x:-435,z:descentDrives[1].points[0][1]}
// Use 624 and both surveyed farm drives. The links through the snowy fields,
// parking places and the turn into the festival are playful approximations.
const itineraries=[
  [{x:14,z:2},{x:56,z:11},{x:115,z:92},{x:141,z:207},{x:138,z:237},
    ...road(5992,6221),{x:-112,z:231},...lane,hraun],
  [hraun,...[...lane].reverse(),{x:-114,z:226},...road(6249,7292),hallTurn,hall],
  [hall,hallTurn,...road(7312,7790),{x:-507,z:-1262},astun],
  [astun,{x:-508,z:-1262},...road(7816,8910),{x:-695,z:-2397},
    {x:-754,z:-2408},{x:-831,z:-2420},{x:-865,z:-2465},saebol],
]

// Resample into equal distances so the wheel can look through a bend while
// the visible stars remain widely spaced. Work backwards from each bend to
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
    const cap=bend>.6?8:bend>.3?13:bend>.15 || gap(p,deck)<50?18:38
    speed[i]=Math.min(cap,Math.sqrt(speed[i+1]**2+step*9))
  }
  const marks=Math.round(length/37)
  const indices=Array.from({length:marks},(_,i)=>Math.round((i+1)*count/marks))
  const bonuses=indices.map((i,k)=>k<marks-1 && k%3===1 && speed[i]>20 && gap(line[i],deck)>80)
  return {line,indices,length,speed,step,bonuses}
}
type Route = ReturnType<typeof route>
const routes=itineraries.map(route)
const available=routes.map(({bonuses},leg)=>{
  let total=routes.slice(0,leg).reduce((n,r)=>n+r.bonuses.filter(Boolean).length,0)
  return bonuses.map(bonus=>bonus?total++:total)
})
function lightTrail(route:Route,stop:ChristmasStop,seed:number):ChristmasStar[] {
  const {line,indices,bonuses}=route
  return indices.map((i,k)=>{
    if(k===indices.length-1)return {...stop,radius:5,bonus:false}
    const {x,z}=line[i]
    const yaw=heading(line[i-1],line[i+1])
    const bonus=bonuses[k]
    const side=bonus?((Math.imul(seed^i,0x9e3779b1)>>>31)?2.5:-2.5):0
    return {x:x+side*Math.cos(yaw),z:z+side*Math.sin(yaw),yaw,radius:bonus?1.65:10,bonus}
  })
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
type Checkpoint={leg:number,target:number,bonus:number,seed:number,phase:'drive'|'game',earned:number}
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
      const {leg,target,bonus,seed,phase,earned}=saved.active
      if(valid(leg,routes.length-1) && valid(target,routes[leg].indices.length-1) &&
          valid(bonus,available[leg][target]) && valid(seed,0xffffffff) && valid(earned,8) &&
          (phase==='drive' && earned===0 || phase==='game' && target===routes[leg].indices.length-1))
        // Before format 2 a stop counted its lights out of 8; rounds of
        // 3, 3 and 2 lights end at 3, 6 and 8.
        data.active={leg,target,bonus,seed,phase,earned:saved.format===2?earned:earned>=8?3:earned>=6?2:earned>=3?1:0}
    }
  } catch { /* A damaged journal can be replaced on the next drive. */ }
  return data
}

export class ChristmasDrive {
  readonly seed:number
  phase:'intro'|'drive'|'game'|'finale'|'done'='intro'
  leg=0
  target=0
  bonus=0
  earned=0
  lineIndex=0
  stars:readonly ChristmasStar[]
  distance=0
  bearing=0
  boost=0
  spark=0
  arrival=0
  canCollect=false
  private call=false
  private nearest=0
  private lost=0

  constructor(resume=true,private readonly chime?:(hz:number)=>void,
    private readonly store=browserStore(),seed=Math.floor(Math.random()*0x100000000)) {
    const saved=resume && readChristmas(store).active
    if(saved)Object.assign(this,saved)
    this.seed=saved?saved.seed:seed>>>0
    this.stars=lightTrail(this.route,this.stop,this.seed)
  }

  private get route() {return routes[this.leg]}
  get goal() {return this.stars[this.target]}
  get stop() {return christmasStops[this.leg]}
  get called() {return this.call}
  get lit() {return this.phase==='finale' || this.phase==='done'?4:this.leg}
  get score() {return this.lit*100+this.bonus*10}
  get lineCount() {return this.phase==='intro'?intro.length:this.lit===4?finale.length:1}
  get line() {return this.phase==='intro'?intro[this.lineIndex]:this.lit===4?finale[this.lineIndex]:calls[this.leg]}

  private save() {
    if(!this.store)return
    const data=readChristmas(this.store)
    const {leg,target,bonus,seed,phase,earned}=this
    if(phase==='finale') {
      data.completed++
      data.best=Math.max(data.best,this.score)
      data.active=null
    } else if(phase==='game' || phase==='drive')data.active={leg,target,bonus,seed,phase,earned}
    else return
    const text=JSON.stringify({...data,format:2})
    try {
      this.store.setItem(christmasKey,text)
      pending.delete(this.store)
    } catch {pending.set(this.store,text)}
  }

  advance() {
    if(this.phase!=='intro' && this.phase!=='finale')return
    if(this.lineIndex+1<this.lineCount) {this.lineIndex++;return}
    if(this.phase==='finale') {this.phase='done';return}
    this.phase='drive'
    this.lineIndex=0
    this.save()
  }

  milestone(earned:number) {
    if(this.phase!=='game' || !valid(earned,8) || earned<=this.earned)return
    this.earned=earned
    this.save()
  }

  light(run:RoamDrive) {
    if(this.phase!=='game')return
    if(this.leg===christmasStops.length-1) {
      this.phase='finale'
      this.earned=8
      this.lineIndex=0
    } else {
      this.phase='drive'
      this.leg++
      this.stars=lightTrail(this.route,this.stop,this.seed)
      this.earned=this.target=0
      this.place(run)
      this.arrival=1
    }
    this.save()
    this.chime?.(this.lit===4?1046.5:783.99)
  }

  place(run:RoamDrive) {
    const {line,indices}=this.route
    this.nearest=indices[this.target-1]??0
    const parked=this.phase==='game' || this.lit===4
    const p=parked?this.stop:line[this.nearest]
    run.x=p.x
    run.z=p.z
    run.yaw=parked?this.stop.yaw:heading(p,line[this.nearest+1])
    run.speed=run.steer=run.impact=0
    run.braking=run.boosting=false
    run.recovered=true
    this.boost=this.spark=this.lost=this.arrival=0
    this.call=false
    this.measure(run)
  }

  private measure(run:RoamDrive) {
    const {indices,length,line,step}=this.route
    // Keep measurement local to the current stretch. Passing close to the
    // outward lane later on cannot accidentally skip the active destination.
    const start=indices[this.target-1]??0,end=indices[this.target]
    let dist=Infinity
    for(let i=start;i<=end;i++) {
      const d=gap(run,line[i])
      if(d<dist) {this.nearest=i;dist=d}
    }
    // Interpolate between samples to keep the metre display counting down,
    // including on slow approaches to the farm doors.
    const approach=Math.min(end,this.nearest+1)
    this.distance=length-approach*step+gap(run,line[approach])
    this.bearing=angle(heading(run,this.goal)-run.yaw)
    const star=this.goal.bonus?this.goal:this.stars[this.target+1]
    this.canCollect=this.phase==='drive' && !this.call && !!star?.bonus && gap(run,star)<53
    return dist
  }

  // Real throttle and steering go to the same physics as free roaming.
  // On release of the stick, a child holding only gas gets a gentle steer.
  controls(dt:number,run:RoamDrive,input:Drive):Drive {
    if(this.phase!=='drive' || this.arrival>0 || input.reset)
      return {...input,steer:0,throttle:0,brake:0,boost:false,handbrake:true,reset:false}
    const {speed,line}=this.route
    const dist=this.measure(run)
    const cap=speed[this.nearest]
    const assist=Math.abs(input.steer)<.08 && input.throttle>.01 && !input.brake && !input.handbrake
    const look=clamp(Math.round(Math.abs(run.speed)*.17),2,8)
    const aim=line[Math.min(line.length-1,this.nearest+look)]
    const error=angle(heading(run,aim)-run.yaw)
    this.lost=assist && (dist>24 || Math.abs(error)>1.25)?this.lost+dt:0
    const steer=assist?clamp(2.5*error,-1,1):input.steer
    const limit=assist && Math.abs(error)>.5?Math.min(cap,7):cap
    const boost=this.boost>0 && limit>=13
    return {...input,steer,boost,throttle:Math.min(input.throttle,limit/66),
      brake:assist && run.speed>limit*(boost?1.17:1.06)?1:input.brake}
  }

  update(dt:number,run:RoamDrive,input:Drive & {helper?:boolean}) {
    this.spark=Math.max(0,this.spark-dt/.9)
    this.boost=Math.max(0,this.boost-dt/2)
    if(this.phase!=='drive') {
      if(input.item)this.advance()
      return
    }
    if(this.arrival>0) {this.arrival=Math.max(0,this.arrival-dt/2.2);return}
    if(input.reset || run.recovered || this.lost>2.2) {this.place(run);return}
    this.measure(run)
    // The passenger can call a star for the driver. Give little hands a
    // full second to press before it comes within reach of the car.
    if(this.canCollect && (input.item || input.helper && input.boost)) {
      this.call=true
      this.canCollect=false
    }
    const goal=this.goal
    if(this.target===this.stars.length-1) {
      if(gap(run,goal)>goal.radius)return
      this.phase='game'
      this.place(run)
      this.save()
      return
    }
    const hit=goal.bonus && gap(run,goal)<=(this.call?15:goal.radius)
    // Blue stars are always optional. Even a miss advances the route when
    // the car crosses their lane. Recover on its centreline, never in a verge.
    const along=(run.x-goal.x)*Math.sin(goal.yaw)-(run.z-goal.z)*Math.cos(goal.yaw)
    if(!hit && (along<0 || gap(run,goal)>15))return
    if(goal.bonus)this.call=false
    if(hit) {
      this.bonus++
      this.boost=this.spark=run.nitro=1
      this.chime?.([659.25,783.99,987.77,1174.66][(this.bonus-1)%4])
    }
    this.target++
    this.measure(run)
    this.save()
  }
}
