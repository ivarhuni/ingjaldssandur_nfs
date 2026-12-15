import type { Race } from './race'
import type { Car, Racer } from './types'
import type { engineSpec } from './audio'
import { Powertrain } from './engine-worklet.js'
import { isDescent } from './descent'

type Studio = {
  ctx: AudioContext
  noise: AudioBuffer
  bus:(destination: AudioNode, gain?:number)=>GainNode
  burst:(out:AudioNode,t:number,pitch:number,q:number,length:number,gain:number,
    pan?:number,attack?:number)=>void
}

type Surface = 'snow'|'gravel'|'wet'|'runway'

type Motor = ReturnType<typeof engineSpec>
const rpmAt = (m:Motor,x:number) => m.idle + x*(7200*m.rate-m.idle)

// On hosts without an audio render thread use the same pressure model
// once to prepare a small bank for the selected car. Crossfade across the
// beginning of every loop so that the crank needn't land on a loop point.
export function engineLoop(motor:Motor,revs:number) {
  const rate=24000, warmup=3600, size=13312, blend=1216
  const left=new Float32Array(warmup+size+blend), right=left.slice()
  const unit=new Powertrain(rate,motor)
  // Keep the top sample just off the limiter. Missed firings are scheduled
  // independently at actual crank speed instead of repeating with the clip.
  const reference=Math.min(.98,revs)
  unit.render(left,right,900+6300*reference,revs>0?.86:0,0,0)
  for (const data of [left,right]) {
    for(let i=0;i<blend;i++) {
      const k=i/blend, at=warmup+i
      data[at]=data[at+size]*(1-k)+data[at]*k
    }
  }
  return {rate,size,rpm:rpmAt(motor,reference),
    channels:[left.subarray(warmup,warmup+size),right.subarray(warmup,warmup+size)]}
}

export class BackupMotor {
  private readonly layers:{loop:AudioBufferSourceNode, gain:AudioParam, rpm:number}[]=[]
  private readonly throat:BiquadFilterNode
  private readonly limiter:AudioParam
  private nextMiss=0
  private seed:number
  constructor(s:Studio,out:AudioNode,private motor:Motor) {
    this.seed=motor.seed
    const pipe=s.bus(out)
    this.limiter=pipe.gain
    this.throat=new BiquadFilterNode(s.ctx,{type:'peaking',frequency:1150,Q:.73})
    this.throat.connect(pipe)
    for(let i=0;i<=4;i++) {
      const x=i/4
      const {rate,size,channels,rpm}=engineLoop(motor,x)
      const clip=s.ctx.createBuffer(2,size,rate)
      for(let c=0;c<2;c++) clip.getChannelData(c).set(channels[c])
      const loop=new AudioBufferSourceNode(s.ctx,{buffer:clip,loop:true})
      const gain=s.bus(this.throat,0)
      loop.connect(gain)
      this.layers.push({loop,gain:gain.gain,rpm})
    }
    for(const layer of this.layers) layer.loop.start()
  }
  update(t:number,x:number,load:number,cut:number,boost=false) {
    const rpm=rpmAt(this.motor,x)
    // Part-throttle intake loses its upper bark, while opening the bottle
    // brings the brighter throat resonance forward, even at constant RPM.
    const opening=load*(1-cut)
    this.throat.gain.setTargetAtTime((boost?4.5:0)-6*(1-opening)*x,t,.047)
    this.throat.frequency.setTargetAtTime(this.motor.pipe*(685+685*x+325*opening),t,.039)
    if(x>.993 && opening>.85) {
      const tick=120/(rpm*this.motor.pulses.length)
      this.nextMiss=Math.max(this.nextMiss,t)
      while(this.nextMiss<t+.04) {
        this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
        this.limiter.setTargetAtTime(.63,this.nextMiss,.0008)
        this.limiter.setTargetAtTime(1,this.nextMiss+tick,.0015)
        this.nextMiss+=tick*(11+(this.seed%6))
      }
    }
    for(let i=0;i<this.layers.length;i++) {
      const {loop,gain,rpm:base}=this.layers[i]
      const level=(i===0?1:.4+.68*load)*(1-.82*cut)
      gain.setTargetAtTime(level*Math.sqrt(Math.max(0,1-Math.abs(4*x-i))),t,.034)
      loop.playbackRate.setTargetAtTime(Math.min(2.5,Math.max(.35,rpm/base)),t,.025)
    }
  }
  stop(at:number) { for (const layer of this.layers) layer.loop.stop(at) }
}

const roadTone = {
  // Carcass, tread blocks, spray and high-frequency drag.
  snow: [385, 1040, .35, .042],
  gravel: [235, 1380, .41, .026],
  wet: [502, 3650, .32, .086],
  runway: [143, 825, .26, .016],
}

// Distinct random offsets on each side. Grass progressively muffles the
// harder edge in the tread; the actual stalks and mud are separate hits.
export class WheelWells {
  private readonly roll:GainNode
  private readonly rub:GainNode
  private readonly grit:BiquadFilterNode
  private readonly texture: AudioBufferSourceNode
  private readonly other: AudioBufferSourceNode
  private readonly tone: number[]

  constructor(s:Studio, out:AudioNode, surface:Surface) {
    const {ctx}=s
    const tone=this.tone=roadTone[surface]
    this.roll=s.bus(out,0)
    this.rub=s.bus(out,0)
    this.grit=new BiquadFilterNode(ctx,{type:'lowpass',frequency:2600})
    this.grit.connect(this.roll)
    const tyre=(side:number)=>{
      const source=new AudioBufferSourceNode(ctx,{buffer:s.noise,loop:true})
      const ear=new StereoPannerNode(ctx,{pan:side})
      source.connect(ear)
      ear.connect(new BiquadFilterNode(ctx,{type:'bandpass',frequency:tone[0],Q:1.17})).connect(this.grit)
      ear.connect(new BiquadFilterNode(ctx,{type:'bandpass',frequency:tone[1],Q:.78})).connect(this.rub)
      source.start(0,side<0?.133:1.33)
      return source
    }
    this.texture=tyre(-.69)
    this.other=tyre(.71)
  }
  update(t:number, speed:number, scrub:number, grass:number) {
    const k=Math.sqrt(speed)
    this.roll.gain.setTargetAtTime(k*(.85+.35*scrub)*this.tone[2],t,.048)
    this.rub.gain.setTargetAtTime(k*(1+2.7*scrub)*this.tone[3],t,.05)
    this.grit.frequency.setTargetAtTime(530+1500*speed*(1-.76*grass),t,.08)
    this.texture.playbackRate.setTargetAtTime(.416+speed*.859,t,.066)
    this.other.playbackRate.setTargetAtTime(.383+speed*.899,t,.069)
  }
  stop(at:number) {
    this.texture.stop(at)
    this.other.stop(at)
  }
}

type FiringOrder = {wave:PeriodicWave, rate:number, idle:number, pipe:number}
type Voice = {
  exhaust:OscillatorNode, bank:BiquadFilterNode, gain:GainNode, pan:StereoPannerNode,
  driver?:Racer, motor?:FiringOrder, gap:number, selected:boolean,
  sounding?:PeriodicWave, switchAt:number
}

// Three independent exhaust positions. Assign the closest three once per
// update without re-creating voices or cross-wiring them as cars overtake.
export class RivalPack {
  private readonly slots:Voice[]=[]
  private readonly nearby:(Racer|undefined)[]=Array(3).fill(undefined)
  private readonly ranks=new Float32Array(3)
  private nextPass=0

  constructor(private s:Studio, private out:AudioNode, count:number,
              private voice:(car:Car)=>FiringOrder) {
    const {ctx}=s
    for(let i=0;i<Math.min(count,3);i++) {
      const exhaust=new OscillatorNode(ctx,{frequency:27+i})
      const bank=new BiquadFilterNode(ctx,{type:'lowpass',frequency:690})
      const pan=new StereoPannerNode(ctx)
      pan.connect(out)
      const gain=s.bus(pan,0)
      exhaust.connect(bank).connect(gain)
      exhaust.start()
      this.slots.push({exhaust,bank,gain,pan,gap:0,selected:false,switchAt:0})
    }
  }

  update(race:Race,t:number) {
    if(!this.slots.length) return
    const p=race.player
    const n=this.slots.length
    this.ranks.fill(62*62)
    this.nearby.fill(undefined)
    const length=race.track.length
    const circuit=!isDescent(race.track)
    for(const other of race.racers) {
      if(other===p || other.finished!=null)continue
      const dx=other.lateral-p.lateral
      let dz=other.distance-p.distance
      if(circuit) dz-=Math.round(dz/length)*length
      const d=dx*dx+dz*dz
      if(d>=this.ranks[n-1])continue
      let j=n-1
      while(j>0&&d<this.ranks[j-1]) {
        this.ranks[j]=this.ranks[j-1]
        this.nearby[j]=this.nearby[j-1]
        j--
      }
      this.ranks[j]=d
      this.nearby[j]=other
    }
    for(const v of this.slots) v.selected=!!v.driver && this.nearby.includes(v.driver)
    for(const driver of this.nearby) {
      if(!driver) continue
      let target:Voice|undefined
      for(const v of this.slots) {
        if(v.driver===driver) {target=v;break}
        if(!v.selected)target=v
      }
      if(!target)continue
      const dx=driver.lateral-p.lateral
      let dz=driver.distance-p.distance
      if(circuit) dz-=Math.round(dz/length)*length
      const dist=Math.hypot(dx,dz)
      const close=1-dist/62
      const pan=Math.max(-.9,Math.min(.9,dx/(dist*.73+1)))
      if(!target.selected) {
        target.driver=driver
        target.motor=this.voice(driver.car)
        target.gap=dz
        target.selected=true
      }
      const motor=target.motor!
      // setPeriodicWave changes the oscillator immediately. When the nearest
      // three change, silence the previous waveform before replacing it.
      // Use the audio clock so that a suspended context cannot skip the fade.
      if(target.sounding!==motor.wave) {
        if(target.sounding && !target.switchAt) {
          target.gain.gain.setTargetAtTime(0,t,.003)
          target.switchAt=t+.024
        }
        if(t<target.switchAt) {
          target.gap=dz
          continue
        }
        target.exhaust.setPeriodicWave(motor.wave)
        target.sounding=motor.wave
      }
      target.switchAt=0
      const relative=p.speed-driver.speed
      const doppler=1+relative*dz/((dist+.25)*343)
      const pace=Math.min(1.2,Math.abs(driver.speed)*3.6/driver.car.topSpeed)
      const gear=Math.min(5,Math.floor(pace*6.2))
      const rpm=motor.idle+(7200*motor.rate-motor.idle)*Math.min(1,pace/(.238+gear*.156))
      target.exhaust.frequency.setTargetAtTime(rpm*doppler/120,t,.043)
      target.bank.frequency.setTargetAtTime(270+motor.pipe*close*(710+pace*1220),t,.045)
      target.pan.pan.setTargetAtTime(pan,t,.044)
      target.gain.gain.setTargetAtTime((.061+.032*pace)*close*close,t,.054)
      if(t>this.nextPass && Math.abs(relative)>6 && target.gap*dz<0 && dist<9){
        this.nextPass=t+.19
        this.s.burst(this.out,t,675,.69,.42,.22,pan,.034)
        this.s.burst(this.out,t+.056,1800,.97,.26,.128,pan,.026)
      }
      target.gap=dz
    }
    for(const v of this.slots) if(!v.selected && v.driver){
      v.driver=undefined
      if(!v.switchAt) v.gain.gain.setTargetAtTime(0,t,.067)
    }
  }

  stop(at:number) {
    for(const v of this.slots) v.exhaust.stop(at)
  }
}
