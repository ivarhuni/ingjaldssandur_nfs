import { approach, clamp, Rig } from './flight-sound'

// What TF-LÓA sounds like: nine tonnes on five blades. Far away only the beat
// of the rotor carries over the hill, so she is heard before she is seen;
// nearer comes the air, then the slap of the blades, the two turbines and the
// buzz of the tail rotor. She rises in pitch as she comes and falls as she
// goes. A few native nodes, set once a picture; nothing is made per beat.

const pass=17.2

export interface RotorPlace {
  /** Metres from the lens, and how fast that shrinks, m/s. */
  distance:number
  closing:number
  /** -1 left to 1 right. */
  pan:number
  /** How hard she pulls, 0 to 1.6. */
  load:number
  /** 0 to 1: fades in and out with the show. */
  level:number
}
export class RescueRotor {
  private readonly rig:Rig
  private readonly blades:OscillatorNode
  private readonly weight:OscillatorNode
  private readonly tail:OscillatorNode
  private readonly turbines:OscillatorNode[]
  private readonly side:StereoPannerNode
  private readonly far:BiquadFilterNode
  private readonly level:GainNode
  private readonly body:GainNode
  private readonly slap:GainNode
  private readonly air:GainNode
  private readonly whine:GainNode
  private readonly buzz:GainNode
  private bend=1
  private disposed=false
  constructor(private readonly ctx:AudioContext,destination:AudioNode) {
    const r=this.rig=new Rig(ctx,destination), {a,b}=r
    r.out.gain.value=1
    this.side=r.pan(r.out,0)
    // Everything goes through the air between her and the ear.
    this.far=new BiquadFilterNode(ctx,{type:'lowpass',frequency:300,Q:.4})
    r.nodes.push(this.far)
    this.far.connect(this.side)
    this.level=r.gain(this.far,0)
    this.blades=r.osc('blade',pass)
    const soft=r.pulse(this.blades,1.6), hard=r.pulse(this.blades,6)
    // The thump: low air and a deep note, both breathing with the blades.
    this.body=r.gain(this.level,0)
    const thump=r.gain(this.body,.06)
    r.band(a,'bandpass',118,.8).connect(thump)
    r.drive(soft,thump.gain,1.5)
    this.weight=r.osc('sine',pass*3)
    const deep=r.gain(this.body,.02)
    this.weight.connect(deep)
    r.drive(soft,deep.gain,.30)
    this.slap=r.gain(this.level,0)
    const crack=r.gain(this.slap,0)
    r.band(b,'bandpass',760,.9).connect(crack)
    r.drive(hard,crack.gain,1)
    this.air=r.gain(this.level,0)
    const wash=r.gain(this.air,.45)
    r.band(b,'bandpass',1500,.5).connect(wash)
    r.drive(soft,wash.gain,.55)
    this.whine=r.gain(this.level,0)
    // Two turbines never agree completely.
    this.turbines=[2310,2342].map(f=>{const o=r.osc('triangle',f);o.connect(this.whine);return o})
    r.band(a,'bandpass',4100,3).connect(r.gain(this.whine,3))
    this.tail=r.osc('whirr',94)
    this.buzz=r.gain(this.level,0)
    r.band(this.tail,'lowpass',900,.6).connect(this.buzz)
    r.start(ctx.currentTime)
  }
  update(dt:number,{distance,closing,pan,load,level}:RotorPlace) {
    if(this.disposed)return
    const t=this.ctx.currentTime, set=(p:AudioParam,v:number,lag=.05)=>p.setTargetAtTime(v,t,lag), near=1/(1+(distance/26)**1.35)
    this.bend=approach(this.bend,1+clamp(closing,-90,90)/340*.7,Math.max(.001,dt),.12)
    const turn=pass*this.bend*(1+.03*(load-1))
    set(this.blades.frequency,turn);set(this.weight.frequency,turn*3);set(this.tail.frequency,94*this.bend)
    this.turbines.forEach((o,i)=>set(o.frequency,(i?2342:2310)*this.bend))
    set(this.far.frequency,clamp(16000/(1+(distance/22)**1.5),190,15000),.08)
    set(this.side.pan,clamp(pan,-.7,.7),.08)
    // The low beat carries further than the rest.
    set(this.level.gain,level*.95*Math.max(near,.30/(1+(distance/150)**2)),.07)
    set(this.body.gain,.85+.35*load)
    set(this.slap.gain,.20+.34*Math.max(0,load-.8))
    set(this.air.gain,.12+.08*load)
    set(this.whine.gain,.007)
    set(this.buzz.gain,.022)
  }
  get running() {return !this.disposed}
  stop(fade=.25) {
    if(this.disposed)return
    this.disposed=true
    const t=this.ctx.currentTime
    this.level.gain.setTargetAtTime(0,t,fade/3)
    this.rig.a.onended=()=>this.rig.release()
    this.rig.stop(t+fade+.1)
  }
}
