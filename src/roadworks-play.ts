import { tr } from './i18n'
import type { Drive } from './types'
import type { StoryLine, StorySpeaker } from './story-book'

export const roadworksTitle=()=>tr('Fixing Road 624','Við gerum við veg 624')
function say(speaker:StorySpeaker,is:string,en:string):StoryLine {
  return {speaker,get text(){return tr(en,is)}}
}
const opening=[
  say('gummi','Aron Máni og Jói! Regnið skolaði burt mölinni á leiðinni að Brekku.',
    'Aron Máni and Jói! The rain washed away the gravel on the way to Brekka.'),
  say('brodir','Ég sótti sex vélar. Annar ykkar getur ekið og hinn stjórnað skóflunni!',
    'I brought six machines. One of you can drive and the other can work the bucket!'),
]
const closing=[
  say('gummi','Sjáið hvað vegurinn er sléttur! Nú komumst við heim að Brekku.',
    'Look how smooth the road is! Now we can get back to Brekka.'),
  say('arelia','Takk, Aron Máni og Jói! Vöfflurnar eru tilbúnar.',
    'Thank you, Aron Máni and Jói! The waffles are ready.'),
]

// All metres refer to the centre of the rig. A bucket works ahead of the
// tracks, both beds tip behind the wheels, and the blade and drum move on.
export const roadJobs=[
  {kind:'tracked',offset:-4.9,seconds:1.9,pass:0,
    get name(){return tr('Tracked excavator','Beltagrafa')},get action(){return tr('Lift the rocks','Lyfta grjótinu')}},
  {kind:'wheeled',offset:-4.9,seconds:1.9,pass:0,
    get name(){return tr('Wheeled excavator','Hjólagrafa')},get action(){return tr('Scoop out the mud','Moka upp leðjunni')}},
  {kind:'hauler',offset:3.37,seconds:2.15,pass:0,
    get name(){return tr('Dump truck','Búkolla')},get action(){return tr('Tip the stones','Sturta grjótinu')}},
  {kind:'truck',offset:3.37,seconds:2.15,pass:0,
    get name(){return tr('Truck','Vörubíll')},get action(){return tr('Pour the gravel','Sturta mölinni')}},
  {kind:'dozer',offset:-2.48,seconds:2.5,pass:6,
    get name(){return tr('Bulldozer','Jarðýta')},get action(){return tr('Spread the gravel','Dreifa mölinni')}},
  {kind:'roller',offset:-1.42,seconds:2.5,pass:6,
    get name(){return tr('Road roller','Vegvaltari')},get action(){return tr('Roll it smooth','Valta veginn')}},
] as const

export const roadworksKey='sandur.roadworks.v1'
type Store=Pick<Storage,'getItem'|'setItem'>
type Stop={step:number,target:number,completed:boolean,active:boolean,stars:number,ending?:boolean}
const empty=():Stop=>({step:0,target:0,completed:false,active:false,stars:0})
const pending=new WeakMap<Store,string>()
const unavailable:Store={getItem:()=>null,setItem:()=>{throw Error('Storage unavailable')}}
function localStore(){
  if(typeof window==='undefined')return
  try{return window.localStorage}catch{return unavailable}
}
export function readRoadworks(store:Store|undefined=localStore()):Stop {
  if(!store)return empty()
  try {
    const saved=JSON.parse(pending.get(store)??store.getItem(roadworksKey)??'null')
    const result=empty()
    result.completed=saved?.completed===true
    if(result.completed&&saved.ending===true) {
      result.ending=true
      if(Number.isInteger(saved.stars)&&saved.stars>=0&&saved.stars<(1<<18))result.stars=saved.stars
    }
    if(saved?.active!==true)return result
    const {step,target,stars}=saved
    if(!Number.isInteger(step)||step<0||step>=roadJobs.length||
       !Number.isInteger(target)||target<0||target>=3)return result
    const total=step*3+target
    return {...result,step,target,active:true,stars:Number.isInteger(stars)&&stars>=0&&stars<(1<<total)?stars:0}
  } catch {return empty()}
}

const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const smooth=(x:number)=>x*x*(3-2*x)
type Layout={stations:readonly number[],lanes:readonly number[]}

// Three forgiving stops per machine. The throttle alone is sufficient.
// A helper can queue a press anywhere on the approach or help mid-stroke.
export class RoadworksPlay {
  phase:'intro'|'drive'|'outro'|'done'='intro'
  step=0
  target=0
  stars=0
  station=0
  lateral=0
  steer=0
  speed=0
  work=0
  sparkle=0
  assisted=false
  private index=0
  private waiting=0
  private completed=false
  constructor(private readonly layout:Layout,resume:boolean,
    private readonly store:Store|undefined=localStore()){
    const saved=readRoadworks(store)
    this.completed=saved.completed
    if(resume&&saved.active) {
      this.step=saved.step
      this.target=saved.target
      this.stars=saved.stars
      this.phase='drive'
    }
    this.place()
    // The valley stamp is issued when the final speaker is dismissed.
    // Return here if the family left after rolling the very last patch.
    if(resume&&saved.ending) {
      this.step=roadJobs.length-1
      this.target=2
      this.work=1
      this.stars=saved.stars
      this.lateral=layout.lanes[this.target]
      this.station=this.stop+this.job.pass
      this.phase='outro'
    }
  }

  get line(){return (this.phase==='intro'?opening:closing)[this.index]}
  get lastLine(){return this.index===(this.phase==='intro'?opening:closing).length-1}
  get job(){return roadJobs[this.step]}
  get count(){return this.step*3+this.target+Number(this.work===1)}
  get stop(){return this.layout.stations[this.target]+this.job.offset-this.job.pass/2}
  get remaining(){return Math.max(0,this.stop-this.station)}
  get ready(){return this.remaining===0 && this.work===0}
  get load(){
    const pouring=smooth(clamp((this.work-.36)/.33))
    return 1-(this.target+pouring)/3
  }
  private place(){
    this.station=this.stop-(this.target?6:10)
    this.lateral=this.layout.lanes[this.target]
    this.steer=this.speed=0
  }
  private save(count:number) {
    const complete=count===roadJobs.length*3
    if(!this.store)return
    const saved:Stop={active:!complete,completed:this.completed||complete,ending:complete&&this.phase!=='done',
      step:Math.floor(count/3),target:count%3,stars:this.stars}
    const text=JSON.stringify(saved)
    try {this.store.setItem(roadworksKey,text);pending.delete(this.store)}
    catch {pending.set(this.store,text)}
  }
  advance(){
    if(this.phase==='intro' && ++this.index===opening.length){
      this.phase='drive'
      this.index=0
      this.save(0)
    } else if(this.phase==='outro' && ++this.index===closing.length){
      this.phase='done'
      this.save(this.count)
    }
  }

  update(dt:number,input:Drive){
    if(this.phase!=='drive'||!Number.isFinite(dt)||dt<=0)return
    // Integrate large input samples with the same stop guard as 120 Hz play.
    const ticks=Math.ceil(Math.min(.1,dt)*120)
    const slice=Math.min(.1,dt)/ticks
    for(let i=0;i<ticks&&this.phase==='drive';i++)this.tick(slice,input,i===0&&!!input.item)
  }
  private tick(dt:number,input:Drive,press:boolean){
    if(this.sparkle>0){
      this.sparkle=Math.max(0,this.sparkle-dt)
      if(this.sparkle>0)return
      if(this.count===roadJobs.length*3){
        this.phase='outro'
        return
      }
      this.work=this.waiting=0
      this.assisted=false
      if(++this.target===3){
        this.target=0
        this.step++
        this.place()
      }
      return
    }
    if(press)this.assisted=true
    const throttle=input.brake>.1||input.handbrake?0:clamp(input.throttle)
    if(!this.work && !this.ready){
      const range=this.remaining
      const desire=Math.min((this.assisted?5.7:4.8)*throttle,Math.sqrt(9*range))
      this.speed+=Math.min(4*dt,Math.max(-7*dt,desire-this.speed))
      this.station=Math.min(this.stop,this.station+this.speed*dt)
      const aim=this.layout.lanes[this.target]
      // Keep the last few metres straight for the bucket. Even a wheel
      // held hard over cannot steer into a ditch or miss a work area.
      const freedom=clamp((this.remaining-.4)/4)
      const offset=aim+freedom*Math.max(-1,Math.min(1,input.steer))*.86
      const drift=offset-this.lateral
      this.steer=Math.max(-1,Math.min(1,drift*2))
      this.lateral+=drift*(1-Math.exp(-this.speed*dt*1.25))
      if(this.ready){
        this.speed=this.steer=0
        this.lateral=aim
      }
      return
    }
    if(!this.work){
      this.waiting+=dt*throttle
      if(!this.assisted && this.waiting<.95)return
    }
    const before=this.station
    this.work=Math.min(1,this.work+dt*(this.assisted?1.14:1)/this.job.seconds)
    this.station=this.stop+this.job.pass*smooth(this.work)
    this.speed=(this.station-before)/dt
    if(this.work===1){
      this.speed=0
      this.sparkle=this.target===2?1.05:.46
      if(this.assisted)this.stars|=1<<(this.count-1)
      // Commit at the instant the world changes so even an immediate exit
      // resumes at the next spot, including when changing machines.
      this.save(this.count)
    }
  }
}
