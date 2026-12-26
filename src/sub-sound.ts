import type { FieldContext } from './field'
import type { SceneCueName } from './scene-cues'

// What it sounds like in the submarine's missions: her motor, a low wooden hum
// that hardly changes, the water along the hull, and a few cues of the scene
// shelf for things that touch each other. Nothing here sings.

const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))

/** Audio nodes only: made once for a visit (FieldContext.soundKit). */
class Deep {
  private readonly motor:OscillatorNode
  private readonly motor2:OscillatorNode
  private readonly wash:AudioBufferSourceNode
  private readonly motorGain:GainNode
  private readonly washGain:GainNode
  private readonly washTone:BiquadFilterNode
  private readonly air:BiquadFilterNode
  private readonly airGain:GainNode
  private lump=77
  constructor(private readonly c:BaseAudioContext,out:AudioNode) {
    const n=c.sampleRate*4, noise=c.createBuffer(1,n,c.sampleRate), d=noise.getChannelData(0)
    let k=0, seed=9
    for(let i=0;i<n;i++) {seed=(seed*16807)%2147483647;k+=((seed/2147483647*2-1)-k)*.16;d[i]=k*2.2}
    // The end runs into the beginning, so the loop is not heard.
    const seam=c.sampleRate>>2;for(let i=0;i<seam;i++) {const u=i/seam;d[n-seam+i]=d[n-seam+i]*(1-u)+d[i]*u}
    this.motorGain=c.createGain();this.motorGain.gain.value=0
    const wood=c.createBiquadFilter();wood.type='lowpass';wood.frequency.value=170;wood.Q.value=.5
    this.motor=c.createOscillator();this.motor.type='triangle';this.motor.frequency.value=52
    this.motor2=c.createOscillator();this.motor2.type='sawtooth';this.motor2.frequency.value=78
    const soft=c.createGain();soft.gain.value=.2
    this.motor.connect(wood);this.motor2.connect(soft);soft.connect(wood);wood.connect(this.motorGain);this.motorGain.connect(out)
    this.wash=c.createBufferSource();this.wash.buffer=noise;this.wash.loop=true;this.wash.loopStart=.25;this.wash.loopEnd=4
    this.washTone=c.createBiquadFilter();this.washTone.type='lowpass';this.washTone.frequency.value=300
    this.washGain=c.createGain();this.washGain.gain.value=0
    this.wash.connect(this.washTone);this.washTone.connect(this.washGain);this.washGain.connect(out)
    // Air on its way up: the same water, a little higher and in soft lumps. No pitch in it.
    this.air=c.createBiquadFilter();this.air.type='bandpass';this.air.frequency.value=520;this.air.Q.value=.6
    this.airGain=c.createGain();this.airGain.gain.value=0
    this.wash.connect(this.air);this.air.connect(this.airGain);this.airGain.connect(out)
    this.motor.start();this.motor2.start();this.wash.start()
  }
  run(speed:number,motor:number,water:number,air=0) {
    this.lump=(this.lump*16807)%2147483647
    this.airGain.gain.setTargetAtTime(air*(.10+.16*(this.lump/2147483647)),this.c.currentTime,.07)
    const t=this.c.currentTime, v=clamp(Math.abs(speed)/8)
    this.motor.frequency.setTargetAtTime(50+v*8,t,.6);this.motor2.frequency.setTargetAtTime(75+v*12,t,.6)
    this.motorGain.gain.setTargetAtTime(motor*(.06+.08*v),t,.35)
    this.washGain.gain.setTargetAtTime(water*(.05+.10*v),t,.4);this.washTone.frequency.setTargetAtTime(230+v*260,t,.5)
  }
  dispose() {for(const o of [this.motor,this.motor2,this.wash]) {try {o.stop()} catch {/* It never started. */}}this.motorGain.disconnect();this.washGain.disconnect();this.airGain.disconnect()}
}

export class SubSound {
  constructor(private readonly ctx:FieldContext,cues:readonly SceneCueName[]=[]) {for(const c of cues)ctx.prepareCue?.(c)}
  /** Every frame. motor, water and air on its way up: 0 silent, 1 as loud as they get. */
  run(speed:number,motor:number,water:number,air=0) {this.ctx.soundKit?.('submarine',(c,out)=>new Deep(c,out))?.run(speed,motor,water,air)}
  cue(name:SceneCueName,gain=1,{pan=0,pitch}:{pan?:number,pitch?:number}={}) {this.ctx.sceneCue?.(name,{gain,pan,pitch})}
}
