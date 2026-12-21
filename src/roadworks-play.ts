import { tr } from './i18n'
import { RoadworksFinale } from './roadworks-finale'

// Vegavinna: six machines, one big button each. The pedal moves the machine
// (and is the tool on the three passes); the tool button works the tool at a
// stop. Nothing can fail: an idle ladder ends in a demo stroke. Pure rules:
// no three.js, no DOM. Stations are metres along road 624, lateral metres are
// positive to the right of travel (the Áin and Brekka side).

export type MachineKind='tracked'|'wheeled'|'hauler'|'truck'|'dozer'|'roller'
export const holeStations=[6352,6368,6384] as const
export const holeLanes=[.65,-.65,0] as const
export const stripStart=6344, stripEnd=6392
export const tapeStation=6402
export const verge=-6.2
// Beltagrafa parks nearest the site, Vegvaltari last.
export const parkStations=[6338,6333.2,6328.4,6323.6,6318.8,6314] as const
// Noses turned toward the road; 50 degrees keeps the long booms clear of
// the next machine in the park (the spec's 35 degrees overlapped them).
export const parkHeading=.87
// The first machine to finish takes the far slot of the done-row.
export const doneStations=[6424,6419,6414,6409,6404] as const
export const roverSpot={station:6416,lateral:1.9}
export const strayBoulders=[6352,6364,6376,6388] as const
export const bumpStations=Array.from({length:8},(_,i)=>6347+i*6)
export const finaleStop=6406

type Verb='bite'|'scoop'|'tip'|'pour'|'push'|'roll'
type Spec={kind:MachineKind,verb:Verb,speed:number,ahead:number,facing:1|-1,pass:boolean,
  readonly name:string,readonly action:string}
const machine=(kind:MachineKind,verb:Verb,speed:number,ahead:number,facing:1|-1,pass:boolean,
  en:string,is:string,doEn:string,doIs:string):Spec=>({kind,verb,speed,ahead,facing,pass,
  get name(){return tr(en,is)},get action(){return tr(doEn,doIs)}})
// ahead: metres from the rig's centre to its tool point along its nose.
// Búkolla faces back up the road and reverses tail-first to each hole.
export const roadMachines=[
  machine('tracked','bite',2.6,4.9,1,false,'Tracked excavator','Beltagrafa','Lift the rocks','Lyfta grjótinu'),
  machine('wheeled','scoop',3.4,4.9,1,false,'Wheeled excavator','Hjólagrafa','Scoop out the mud','Moka upp leðjunni'),
  machine('hauler','tip',2.4,-3.37,-1,false,'Dump truck','Búkolla','Tip the stones','Sturta grjótinu'),
  machine('truck','pour',4,-3.37,1,true,'Truck','Vörubíll','Pour the gravel','Sturta mölinni'),
  machine('dozer','push',2.6,3.2,1,true,'Bulldozer','Jarðýta','Spread the gravel','Dreifa mölinni'),
  machine('roller','roll',2.6,1.42,1,true,'Road roller','Vegvaltari','Roll it smooth','Valta veginn'),
] as const
export const roadworksTitle=()=>tr('Road crew','Vegavinna')

export type PlayInput={throttle:number,steer:number,press:boolean,held:boolean,kvitta?:boolean}
export type EventKind='open-end'|'hero'|'work'|'arrive'|'plant'|'lift'|'bite'|'drop'|'slam'|'shatter'|
  'scoop'|'fling'|'splash'|'bed-up'|'pour'|'bed-slam'|'lock'|'shake'|'blade'|'shove'|'boulder'|
  'bump'|'spot'|'machine'|'demo'|'hint'|'rev'|'finale'|'press'|'snap'|'answer'|'all-answer'|
  'rover'|'crane'|'sticker'|'card'|'honk-prompt'|'end'
export type Hint='press'|'hold'|'release'|'go'|'try-turbo'|'try-vibro'
export type PlayEvent={kind:EventKind,step:number,spot?:number,value?:number,hint?:Hint,strong?:boolean}
export type Mode='open'|'hero'|'leg'|'tool'|'pass'|'finale'|'done'
type Stroke={t:number,dur:number,demo:boolean,value:number,fired:number}

// Seconds. The opening runs while the pedal can already start the first
// machine. Each handover is a short beat: whip-pan, hero shot, roll.
export const openingSeconds=13, heroSeconds=4.5, firstHeroSeconds=2
const spotNeeds=[[3,5,3],[2,2,1],[1,1,1]]
const sparkleSeconds=.6

export const roadworksKey='sandur.roadworks.v2'
const legacyKey='sandur.roadworks.v1'
type Store=Pick<Storage,'getItem'|'setItem'>
export type Saved={completed:boolean,active:boolean,step:number,spot:number,metres:number,gold:number,ending:boolean}
const empty=():Saved=>({completed:false,active:false,step:0,spot:0,metres:0,gold:0,ending:false})
const pending=new WeakMap<Store,string>()
const unavailable:Store={getItem:()=>null,setItem:()=>{throw Error('Storage unavailable')}}
function localStore() {
  if(typeof window==='undefined')return
  try{return window.localStorage}catch{return unavailable}
}
const integer=(x:unknown,lo:number,hi:number):x is number=>Number.isInteger(x)&&(x as number)>=lo&&(x as number)<=hi
export function readRoadworks(store:Store|undefined=localStore()):Saved {
  const result=empty()
  if(!store)return result
  try {
    const saved=JSON.parse(pending.get(store)??store.getItem(roadworksKey)??'null')
    if(!saved) {
      // An old record keeps only the fact that the road was once mended.
      const old=JSON.parse(store.getItem(legacyKey)??'null')
      result.completed=old?.completed===true
      return result
    }
    result.completed=saved.completed===true
    if(integer(saved.gold,0,63))result.gold=saved.gold
    if(saved.active!==true)return result
    const {step,spot,metres}=saved
    if(!integer(step,0,roadMachines.length-1)||!integer(spot,0,2))return {...result,gold:0}
    const pass=roadMachines[step].pass
    const m=pass&&Number.isFinite(metres)?Math.max(0,Math.min(stripEnd-stripStart,metres)):0
    return {...result,active:true,step,spot:pass?0:spot,metres:m,ending:saved.ending===true}
  } catch {return empty()}
}

const clamp=(x:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
// An idle child's machine creeps at 40 percent, then a little faster.
const creep=(idle:number,from:number)=>idle<from?0:.4+.35*clamp((idle-from)/5)
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}

export class RoadworksPlay {
  phase:'drive'|'done'='drive'
  mode:Mode='open'
  step=0
  spot=0
  station:number=parkStations[0]
  lateral:number=verge
  heading=parkHeading
  speed=0
  steer=0
  // Mission clock and the clock of the current mode.
  clock=0
  modeTime=0
  // Tools. tilt: the bed (0 down, 1 full tilt); legs: outriggers (1 planted);
  // charge: the wheeled bucket's fill; blade: dozer blade down (1).
  stroke?:Stroke
  strokes=0
  cracks=0
  charge=0
  charging=false
  full=0
  dug=0
  tilt=0
  pouring=-1
  load=1
  legs=0
  blade=0
  shove=0
  cooldown=0
  vibro=false
  pushed=0
  flattened=0
  // Gold rims: bit per machine finished without a demo stroke.
  gold=0
  demoed=false
  readonly events:PlayEvent[]=[]
  finale?:RoadworksFinale
  // Timers of the idle ladder (seconds) and what was already said.
  idle=0
  hints=0
  private queued=false
  private ladder=0
  private revs=0
  private pedalDown=false
  private sparkle=0
  private offset=0
  private legFrom=0
  private legLateral=0
  private hitStop=0
  private slow=0
  private told=new Set<string>()
  private triedPower=false
  private saidRelease=false
  private completed=false

  constructor(resume:boolean,private readonly store:Store|undefined=localStore()) {
    const saved=readRoadworks(store)
    this.completed=saved.completed
    this.park(0)
    if(!resume||!saved.active)return
    this.gold=saved.gold
    this.step=saved.step
    this.spot=saved.spot
    if(saved.ending) {
      this.startFinale(true)
      return
    }
    const spec=this.spec
    // Return at the start of the current spot, already on the lane.
    if(spec.pass) {
      this.tool=stripStart+saved.metres
      this.lateral=0
      this.heading=spec.facing>0?0:Math.PI
      if(spec.kind==='truck'&&saved.metres>0){this.tilt=1;this.mode='pass'}
      else if(spec.kind==='dozer'){this.blade=1;this.mode='pass'}
      else if(spec.kind==='roller')this.mode='pass'
      else this.mode='tool'
      this.pushed=strayBoulders.filter(s=>s<this.tool).length
      this.flattened=bumpStations.filter(s=>s<this.tool).length
      if(this.mode==='tool')this.tool=stripStart
    } else {
      this.tool=this.stopAt(this.spot)-6
      this.lateral=holeLanes[this.spot]
      this.heading=spec.facing>0?0:Math.PI
      this.beginLeg()
      this.load=1-this.spot/3
    }
    if(this.mode==='open')this.mode='leg'
  }

  get spec():Spec{return roadMachines[this.step]}
  get kind(){return this.spec.kind}
  get beat(){return this.mode==='open'?'open':this.mode==='hero'?'handover':this.mode==='finale'||this.mode==='done'?'finale':'work'}
  // The tool point: bucket teeth, tailboard, blade edge or drum.
  get tool(){return this.station+this.spec.facing*this.spec.ahead}
  set tool(at:number){this.station=at-this.spec.facing*this.spec.ahead}
  stopAt(spot:number){return this.spec.pass?stripStart:holeStations[spot]}
  get remaining(){return this.mode==='leg'?Math.max(0,this.stopAt(this.spot)-this.tool):0}
  get need(){return this.spec.pass?1:spotNeeds[Math.min(2,this.step)][this.spot]}
  get progress() {
    if(this.spec.pass)return clamp((this.tool-stripStart)/(stripEnd-stripStart))
    if(this.kind==='tracked')return this.strokes/this.need
    if(this.kind==='wheeled')return Math.min(1,(this.dug+(this.charging?this.charge:0))/this.need)
    return this.pouring>=0?.5+.5*clamp(this.pouring):.5*clamp(this.tilt/.5)
  }
  // The rig's work cycle for the existing animation (0 to 1).
  get work(){return this.stroke?clamp(this.stroke.t/this.stroke.dur):0}
  get timeScale(){return this.finale?this.finale.timeScale:this.hitStop>0?.04:this.slow>0?.35:1}
  // What the HUD asks for now: the tool button, the pedal or nothing.
  get wants():'tool'|'hold'|'pedal'|'horn'|'none' {
    if(this.finale)return this.finale.wants
    if(this.mode==='leg'||this.mode==='pass')return 'pedal'
    if(this.mode!=='tool'||this.sparkle>0||this.legs<1&&this.kind==='wheeled')return 'none'
    if(this.charging)return 'hold'
    if(this.stroke||this.pouring>=0)return 'none'
    return this.kind==='tracked'?'tool':'hold'
  }
  get settled(){return this.mode==='tool'&&this.sparkle===0}
  get success(){return this.sparkle>0}

  private emit(kind:EventKind,extra:Partial<PlayEvent>={}) {
    this.events.push({kind,step:this.step,spot:this.spot,...extra})
  }

  private park(step:number) {
    this.step=step
    this.spot=0
    const spec=this.spec
    this.station=parkStations[step]
    this.lateral=verge
    // Noses turned toward the road (parkHeading).
    // Búkolla parks tail toward the road so she can back straight out.
    this.heading=spec.facing>0?parkHeading:Math.PI+parkHeading
    this.speed=this.steer=this.offset=0
    this.tilt=this.charge=this.full=this.dug=this.strokes=this.cracks=0
    this.legs=this.blade=this.shove=this.cooldown=0
    this.pouring=-1
    this.load=1
    this.charging=this.vibro=this.demoed=this.queued=false
    this.stroke=undefined
    this.hints=this.revs=this.ladder=this.idle=0
    this.pushed=this.flattened=0
    this.saidRelease=false
    this.triedPower=false
  }

  private beginLeg() {
    this.mode='leg'
    this.modeTime=0
    this.legFrom=this.tool
    this.legLateral=this.lateral
    this.offset=0
    this.idle=this.ladder=0
    this.hints=0
  }

  private save(ending=false) {
    if(!this.store)return
    const spec=this.spec
    const metres=spec.pass&&this.mode==='pass'?Math.floor((this.tool-stripStart)/8)*8:0
    const done=this.phase==='done'
    const saved={v:2,active:!done,completed:this.completed,step:this.step,spot:spec.pass?0:this.spot,
      metres,gold:this.gold,ending}
    const text=JSON.stringify(saved)
    try {this.store.setItem(roadworksKey,text);pending.delete(this.store)}
    catch {pending.set(this.store,text)}
  }

  // Confirm: only the finisher can be skipped, from its horn party on.
  advance() {
    this.finale?.advance()
  }

  update(dt:number,input:PlayInput) {
    this.events.length=0
    if(this.phase==='done'||!Number.isFinite(dt)||dt<=0)return
    // Integrate large frame steps in 120 Hz slices, with one press edge.
    const total=Math.min(.1,dt)
    const ticks=Math.ceil(total*120)
    const slice=total/ticks
    for(let i=0;i<ticks&&this.phase==='drive';i++)
      this.tick(slice,i===0?input:{...input,press:false,kvitta:false})
  }

  private tick(real:number,input:PlayInput) {
    this.clock+=real
    if(this.finale) {
      this.finale.update(real,input)
      for(const e of this.finale.events)this.events.push({...e,step:this.step})
      this.finale.events.length=0
      if(this.finale.ended&&this.phase==='drive') {
        this.phase='done'
        this.mode='done'
        this.completed=true
        this.save()
      }
      return
    }
    this.hitStop=Math.max(0,this.hitStop-real)
    this.slow=Math.max(0,this.slow-real)
    const dt=real*this.timeScale
    this.modeTime+=dt
    const throttle=input.throttle>.1?clamp(input.throttle):0
    const pedalEdge=throttle>.5&&!this.pedalDown
    this.pedalDown=throttle>.5
    if(input.press)this.emit('press')
    switch(this.mode) {
      case 'open':
        if(throttle>0||this.modeTime>=openingSeconds) {
          this.emit('open-end')
          if(throttle>0){this.beginLeg();this.emit('work')}
          else {this.mode='hero';this.modeTime=0;this.emit('hero',{value:firstHeroSeconds})}
        }
        return
      case 'hero':
        if(this.modeTime>=(this.step?heroSeconds:firstHeroSeconds)||this.modeTime>2.5&&throttle>0) {
          this.beginLeg()
          this.emit('work')
        }
        return
      case 'leg':return this.leg(dt,throttle,input)
      case 'tool':return this.atTool(dt,pedalEdge,input)
      case 'pass':return this.pass(dt,throttle,input)
    }
  }

  // Free to 1.5 m either side of the lane, straightened in the last 2.5 m
  // before a stop so the tool always lines up with the hole.
  private steerTo(dt:number,steer:number,allowance:number) {
    const s=clamp(steer,-1,1)
    this.offset=clamp(this.offset+s*1.2*dt,-1.5*allowance,1.5*allowance)
    this.steer+=(s-this.steer)*(1-Math.exp(-dt*6))
  }

  private drive(dt:number,want:number) {
    const top=this.spec.speed
    const rate=want>this.speed?top/.7:top/.4
    this.speed+=clamp(want-this.speed,-rate*dt,rate*dt)
  }

  private leg(dt:number,throttle:number,input:PlayInput) {
    const spec=this.spec
    // Outriggers fold up before the wheels turn.
    if(this.kind==='wheeled'&&this.legs>0) {
      this.legs=Math.max(0,this.legs-dt/.6)
      if(this.legs===0)this.emit('lift')
      return
    }
    const target=this.stopAt(this.spot)
    const remaining=Math.max(0,target-this.tool)
    this.idle=throttle>0?0:this.idle+dt
    let pedal=throttle
    if(this.idle>=5&&this.ladder<1){this.ladder=1;this.hint('go')}
    pedal=Math.max(pedal,creep(this.idle,10))
    const want=Math.min(spec.speed*pedal,Math.sqrt(2*(spec.speed/.4)*remaining))
    this.drive(dt,want)
    const step=Math.min(remaining,this.speed*dt)
    const before=this.lateral
    this.tool=this.tool+step
    const lane=spec.pass?0:holeLanes[this.spot]
    const merge=Math.max(3,Math.min(10,target-this.legFrom-2.5))
    const base=this.legLateral+(lane-this.legLateral)*smooth((this.tool-this.legFrom)/merge)
    this.steerTo(dt,input.steer,clamp((remaining-.35)/2.5))
    this.lateral=base+this.offset
    this.face(step,this.lateral-before,dt)
    if(remaining-step<=.35) {
      this.tool=target
      this.lateral=lane
      this.offset=this.speed=0
      this.steer*=.5
      this.arrive()
    }
  }

  // The body turns toward its motion. Búkolla's nose points the other way.
  private face(ds:number,dl:number,dt:number) {
    if(Math.hypot(ds,dl)<1e-5)return
    const motion=Math.atan2(dl,ds)+this.steer*.105
    const want=this.spec.facing>0?motion:motion+Math.PI
    let d=want-this.heading
    d=Math.atan2(Math.sin(d),Math.cos(d))
    this.heading+=d*(1-Math.exp(-dt*5))
  }

  private arrive() {
    this.mode='tool'
    this.modeTime=0
    this.idle=this.ladder=this.revs=0
    this.queued=false
    this.heading=this.spec.facing>0?0:Math.PI
    this.emit('arrive')
    if(this.kind==='tracked'&&this.spot===1)this.emit('arrive',{value:1})
    if(this.kind==='roller'){this.mode='pass';this.save()}
  }

  private hint(hint:Hint) {
    if(hint!=='go'&&hint!=='try-turbo'&&hint!=='try-vibro') {
      if(this.hints>=2)return
      this.hints++
    }
    this.emit('hint',{hint})
  }

  private finishSpot() {
    this.sparkle=sparkleSeconds
    this.emit('spot')
    this.stroke=undefined
    this.queued=false
  }

  private atTool(dt:number,pedalEdge:boolean,input:PlayInput) {
    const kind=this.kind
    if(this.sparkle>0) {
      this.sparkle=Math.max(0,this.sparkle-dt)
      if(this.sparkle>0)return
      if(this.spot<2) {
        this.spot++
        this.strokes=this.cracks=this.dug=this.charge=this.full=0
        this.saidRelease=false
        this.pouring=-1
        this.tilt=0
        this.save()
        this.beginLeg()
      } else this.machineDone()
      return
    }
    // The dozer's blade drops by itself, then the pass begins.
    if(kind==='dozer') {
      this.blade=Math.min(1,this.blade+dt/.5)
      if(this.blade===1){this.emit('blade');this.mode='pass';this.modeTime=0;this.idle=this.ladder=0;this.save()}
      return
    }
    if(kind==='wheeled'&&this.legs<1) {
      this.legs=Math.min(1,this.legs+dt/.8)
      if(this.legs===1)this.emit('plant')
      return
    }
    // Pressing the pedal at a stop revs the engine; after two tries the
    // tool prompt is repeated.
    if(pedalEdge) {
      this.emit('rev')
      if(++this.revs===2)this.hint(kind==='tracked'?'press':'hold')
    }
    const touched=input.press||input.held
    const waiting=this.wants!=='none'
    if(waiting&&!touched) {
      this.idle+=dt
      const verb:Hint=kind==='tracked'?'press':'hold'
      if(this.idle>=1&&this.ladder<1) {
        this.ladder=1
        if(!this.told.has(this.step+verb)){this.told.add(this.step+verb);this.hint(verb)}
      }
      if(this.idle>=3&&this.ladder<2){this.ladder=2;this.hint(verb)}
      if(this.idle>=6&&this.ladder<3||this.ladder>=3&&this.idle>=4) {
        this.ladder=3
        this.demo()
        // The next demo comes 4 s after this one started.
        this.idle=this.stroke?this.stroke.dur:0
      }
    } else if(touched)this.idle=0
    if(this.mode!=='tool')return
    switch(kind) {
      case 'tracked':return this.bucket(dt,input)
      case 'wheeled':return this.scoop(dt,input)
      case 'hauler':return this.tip(dt,input)
      case 'truck':return this.lock(dt,input)
    }
  }

  private demo() {
    this.demoed=true
    this.emit('demo')
    const kind=this.kind
    if(kind==='tracked')this.startStroke(true)
    else if(kind==='wheeled'){this.charge=1;this.fling(true)}
    else if(kind==='hauler'&&this.pouring<0){this.tilt=Math.max(this.tilt,.5);this.pouring=0;this.emit('pour')}
    else if(kind==='truck'){this.tilt=1;this.locked()}
  }

  private startStroke(demo=false) {
    const slam=this.spot===1
    this.stroke={t:0,dur:slam?1:1.3,demo,value:1,fired:0}
  }

  private bucket(dt:number,input:PlayInput) {
    if(input.press) {
      if(!this.stroke)this.startStroke()
      else this.queued=true
    }
    const s=this.stroke
    if(!s)return
    s.t+=dt
    const u=s.t/s.dur
    const slam=this.spot===1
    if(slam) {
      if(u>=.45&&s.fired<1) {
        s.fired=1
        this.cracks++
        if(this.cracks>=5){this.emit('shatter');this.hitStop=.12}
        else this.emit('slam',{value:this.cracks})
      }
    } else {
      if(u>=.3&&s.fired<1){s.fired=1;this.emit('bite')}
      if(u>=.78&&s.fired<2){s.fired=2;this.emit('drop')}
    }
    if(u<1)return
    this.stroke=undefined
    this.strokes++
    if(this.strokes>=this.need)return this.finishSpot()
    if(this.queued){this.queued=false;this.startStroke()}
  }

  private scoop(dt:number,input:PlayInput) {
    const giant=this.spot===2
    if(!this.stroke) {
      if(input.press&&!this.charging) {
        this.charging=true
        this.charge=0
        this.full=0
        this.emit('scoop')
      }
      if(this.charging) {
        if(input.held||input.press) {
          this.charge=Math.min(1,this.charge+dt/(giant?2:1.2))
          if(this.charge>=1) {
            this.full+=dt
            if(this.full>=.6&&!this.saidRelease){this.saidRelease=true;this.hint('release')}
            // A bucket held full long enough lets go by itself.
            if(this.full>=3)this.fling(false)
          }
        } else this.fling(false)
      }
      return
    }
    if(input.press)this.queued=true
    const s=this.stroke
    s.t+=dt
    const u=s.t/s.dur
    if(u>=.45&&s.fired<1){s.fired=1;this.emit('fling',{value:s.value,strong:giant&&s.value>=1})}
    if(u>=.85&&s.fired<2){s.fired=2;this.emit('splash',{value:s.value})}
    if(u<1)return
    this.stroke=undefined
    this.dug+=s.value
    if(this.dug>=this.need-1e-6)return this.finishSpot()
    if(this.queued){this.queued=false;this.charging=true;this.charge=0;this.full=0;this.emit('scoop')}
  }

  private fling(demo:boolean) {
    const value=Math.max(1/3,this.charge)
    this.charging=false
    this.charge=0
    this.full=0
    const giant=this.spot===2&&value>=1
    if(giant)this.slow=.5
    this.stroke={t:0,dur:1.1,demo,value,fired:0}
  }

  // Búkolla: the bed rises while held, each press is worth 0.6 s of
  // holding, released it sinks at a fifth of the speed. Above half tilt the
  // stone pours on its own clock and the bed comes down by itself.
  private tip(dt:number,input:PlayInput) {
    const rise=1/1.4
    if(this.pouring<0) {
      const was=this.tilt
      if(input.held)this.tilt+=rise*dt
      else this.tilt-=rise*dt/5
      if(input.press)this.tilt+=rise*.6
      this.tilt=clamp(this.tilt)
      if(was===0&&this.tilt>0)this.emit('bed-up')
      if(this.tilt>=.5){this.pouring=0;this.emit('pour',{strong:this.spot===2})}
      return
    }
    if(this.pouring<1) {
      this.tilt=Math.min(1,this.tilt+rise*dt)
      this.pouring=Math.min(1,this.pouring+dt/1.8)
      this.load=1-(this.spot+smooth(this.pouring))/3
      return
    }
    this.tilt=Math.max(0,this.tilt-dt/.35)
    if(this.tilt===0){this.emit('bed-slam');this.finishSpot()}
  }

  // Vörubíll: the bed rises and locks at full tilt, then the pedal pours.
  private lock(dt:number,input:PlayInput) {
    const rise=1/2
    const was=this.tilt
    if(input.held)this.tilt+=rise*dt
    else this.tilt-=rise*dt/5
    if(input.press)this.tilt+=rise*.6
    this.tilt=clamp(this.tilt)
    if(was===0&&this.tilt>0)this.emit('bed-up')
    if(this.tilt>=1)this.locked()
  }
  private locked() {
    this.emit('lock')
    this.mode='pass'
    this.modeTime=0
    this.idle=this.ladder=0
    this.save()
  }

  private pass(dt:number,throttle:number,input:PlayInput) {
    const kind=this.kind
    this.idle=throttle>0?0:this.idle+dt
    let pedal=throttle
    if(this.idle>=4&&this.ladder<1){this.ladder=1;this.hint('go')}
    pedal=Math.max(pedal,creep(this.idle,8))
    let top=kind==='truck'?3:this.spec.speed
    if(kind==='dozer') {
      this.cooldown=Math.max(0,this.cooldown-dt)
      if(this.shove>0){this.shove=Math.max(0,this.shove-dt);if(this.shove===0)this.cooldown=1}
      else if(input.press&&this.cooldown===0){this.shove=1.5;this.triedPower=true;this.emit('shove')}
      if(this.shove>0){top=3.6;pedal=1}
      if(!this.triedPower&&this.modeTime>=4&&throttle>0&&this.ladder<2){this.ladder=2;this.triedPower=true;this.hint('try-turbo')}
    }
    if(kind==='roller') {
      this.vibro=input.held||input.press
      if(this.vibro)this.triedPower=true
      if(!this.triedPower&&this.modeTime>=3&&throttle>0&&this.ladder<2){this.ladder=2;this.triedPower=true;this.hint('try-vibro')}
    }
    if(kind==='truck'&&input.press)this.emit('shake')
    const want=top*pedal
    const rate=want>this.speed?top/.7:top/.4
    this.speed+=clamp(want-this.speed,-rate*dt,rate*dt)
    const before=this.tool,lateral=this.lateral
    this.tool=Math.min(stripEnd,this.tool+this.speed*dt)
    this.steerTo(dt,input.steer,1)
    this.lateral=this.offset
    this.face(this.tool-before,this.lateral-lateral,dt)
    if(kind==='truck')this.load=1-clamp((this.tool-stripStart)/(stripEnd-stripStart))
    if(kind==='dozer')while(this.pushed<strayBoulders.length&&this.tool>=strayBoulders[this.pushed])
      this.emit('boulder',{value:this.pushed++,strong:this.shove>0})
    if(kind==='roller')while(this.flattened<bumpStations.length&&this.tool>=bumpStations[this.flattened]) {
      this.emit('bump',{value:this.flattened++,strong:this.vibro})
      if(this.flattened===bumpStations.length)this.hitStop=.12
    }
    if(Math.floor((before-stripStart)/8)!==Math.floor((this.tool-stripStart)/8))this.save()
    if(kind==='roller'&&this.flattened===bumpStations.length)return this.startFinale(false)
    if(this.tool>=stripEnd)this.machineDone()
  }

  private machineDone() {
    if(!this.demoed)this.gold|=1<<this.step
    this.emit('machine',{strong:!this.demoed})
    const next=this.step+1
    this.park(next)
    this.mode='hero'
    this.modeTime=0
    this.save()
    this.emit('hero',{value:heroSeconds})
  }

  private startFinale(resumed:boolean) {
    if(!resumed) {
      if(!this.demoed)this.gold|=1<<this.step
      this.emit('machine',{strong:!this.demoed})
    }
    this.step=roadMachines.length-1
    this.mode='finale'
    this.tool=stripEnd
    this.lateral=0
    this.heading=0
    this.speed=0
    this.finale=new RoadworksFinale(this.station,resumed)
    this.save(true)
    this.emit('finale',{value:Number(resumed)})
  }
}
