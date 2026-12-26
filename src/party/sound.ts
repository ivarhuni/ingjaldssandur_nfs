import type { HeapKind } from './strands'

// What the throw sounds like: wool that catches somebody, cloth and air on the
// way up, a bar of accordion for every throw, and what they fall into. Native
// Web Audio nodes only, made once for a visit (FieldContext.soundKit). No note
// is ever held and none is ever bent: every reed is struck and let go, and the
// air is noise whose level moves and whose colour does not.

const step=[0,2,4,5,7,9,11]
/** Hertz of a step of the scale of G, counted from the G below middle C. */
export const scale=(n:number)=>196*2**((12*Math.floor(n/7)+step[((n%7)+7)%7])/12)
/** The bar: when, which step of the chord, how long, in beats. */
const tune:readonly (readonly [beat:number,degree:number,long:number])[]=[[0,4,.45],[.5,5,.4],[1,6,.45],[1.5,4,.4],[2,7,.9]]
const chord:readonly (readonly [beat:number,degrees:readonly number[],long:number])[]=[[0,[-7],.5],[.5,[0,2,4],.3],[1,[-3],.5],[1.5,[0,2,4],.3],[2,[-7,0,2,4],.8]]

export class PartySound {
  private readonly hiss:AudioBuffer
  private readonly out:GainNode
  private readonly beds:{source:AudioBufferSourceNode,level:GainNode}[]=[]
  private lot=77
  constructor(private readonly ctx:BaseAudioContext,to:AudioNode) {
    const out=this.out=ctx.createGain(), n=Math.floor(ctx.sampleRate*1.9), hiss=this.hiss=ctx.createBuffer(1,n,ctx.sampleRate), d=hiss.getChannelData(0)
    out.gain.value=.9
    out.connect(to)
    for(let i=0;i<n;i++)d[i]=this.random()*2-1
  }
  private random() {return (this.lot=this.lot*48271%2147483647)/2147483647}
  private noise(type:BiquadFilterType,hz:number,q:number,gain:number,rise:number,fall:number,late=0,pan=0) {
    const {ctx}=this, t=ctx.currentTime+late, s=ctx.createBufferSource(), f=ctx.createBiquadFilter(), g=ctx.createGain(), p=ctx.createStereoPanner()
    s.buffer=this.hiss;s.loop=true
    f.type=type;f.frequency.value=hz;f.Q.value=q
    p.pan.value=pan
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(gain,t+rise);g.gain.exponentialRampToValueAtTime(.0006,t+rise+fall)
    s.connect(f).connect(g).connect(p).connect(this.out)
    s.start(t,this.random()*1.5);s.stop(t+rise+fall+.03)
  }
  /** A body of air that is struck: one low pitch, gone at once. */
  private knock(hz:number,gain:number,fall:number,late=0) {
    const {ctx}=this, t=ctx.currentTime+late, o=ctx.createOscillator(), g=ctx.createGain()
    o.frequency.value=hz
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(gain,t+.008);g.gain.exponentialRampToValueAtTime(.0006,t+fall)
    o.connect(g).connect(this.out);o.start(t);o.stop(t+fall+.03)
  }
  /** Thick wool takes somebody: deep and soft, and the threads creak a little. power 0 to 1. */
  whump(power=1) {
    this.knock(58,.62*power,.34);this.knock(87,.22*power,.20)
    this.noise('lowpass',330,.5,.55*power,.012,.26)
    this.noise('bandpass',1250,.6,.10*power,.02,.16,.02)
  }
  /** Five pairs of arms fling the blanket: it cracks once, and the air closes behind it. */
  fling(power=1) {
    this.noise('bandpass',620,.6,.34*power,.05,.20)
    this.noise('highpass',1900,.4,.13*power,.004,.06,.09)
    this.knock(74,.30*power,.18,.03)
  }
  /** Every picture: how fast they go through the air, 0 to 1, and how much cloth flutters over them. */
  air(rush:number,cloth:number) {
    const {ctx,beds}=this
    if(!beds.length) {
      if(rush<.02&&cloth<.02)return
      for(const [type,hz,q] of [['lowpass',520,.3],['bandpass',240,.8]] as const) {
        const source=ctx.createBufferSource(), f=ctx.createBiquadFilter(), level=ctx.createGain()
        source.buffer=this.hiss;source.loop=true;f.type=type;f.frequency.value=hz;f.Q.value=q;level.gain.value=0
        source.connect(f).connect(level).connect(this.out);source.start()
        beds.push({source,level})
      }
    }
    // Cloth beats, unevenly, and the wind behind it does not whistle.
    const t=ctx.currentTime, beat=.55+.45*Math.sin(t*41+2*Math.sin(t*13))
    beds[0].level.gain.setTargetAtTime(.16*Math.min(1,rush)**1.4,t,.09)
    beds[1].level.gain.setTargetAtTime(.34*Math.min(1,cloth)*beat,t,.012)
  }
  /** One bar for the first, the second and the third throw: each a step of the scale higher than the one before. */
  bar(n:number,beat=.24) {
    for(const [at,degree,long] of tune)this.reed(scale(degree+n+7),.115,long*beat*.95,at*beat)
    for(const [at,degrees,long] of chord)for(const d of degrees)this.reed(scale(d+n),d<0?.10:.048,long*beat*.9,at*beat)
  }
  /** One short note for a trick, struck and let go: whoever goes on pressing climbs the scale. */
  note(n:number) {this.reed(scale(n+7),.10,.10,0)}
  /** Two reeds a hair apart, opened and shut by a finger. */
  private reed(hz:number,gain:number,long:number,late:number) {
    const {ctx}=this, t=ctx.currentTime+late, g=ctx.createGain(), f=ctx.createBiquadFilter()
    f.type='lowpass';f.frequency.value=Math.min(5200,hz*5.5);f.Q.value=.4
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(gain,t+.018);g.gain.setTargetAtTime(gain*.72,t+.02,.07);g.gain.setTargetAtTime(.0001,t+long,.022)
    for(const [off,share] of [[-4,.5],[5,.5]] as const) {
      const o=ctx.createOscillator()
      o.type='sawtooth';o.frequency.value=hz;o.detune.value=off
      const s=ctx.createGain();s.gain.value=share
      o.connect(s).connect(f);o.start(t);o.stop(t+long+.16)
    }
    f.connect(g).connect(this.out)
  }
  /** An umbrella turns inside out. */
  pop(late=0) {this.noise('bandpass',900,1.1,.42,.003,.07,late);this.knock(196,.20,.08,late)}
  /** Something small and soft lands on somebody. */
  plop(late=0,pan=0) {this.noise('lowpass',760,.6,.30,.004,.08,late,pan);this.knock(147,.18,.07,late)}
  /** They go in. */
  flump(kind:HeapKind,heavy=1) {
    this.knock(52,.80*heavy,.40);this.knock(78,.30*heavy,.24)
    this.noise('lowpass',420,.5,.62*heavy,.010,.34)
    const wet=kind==='sea', soft=kind==='foam'||kind==='snow'||kind==='wool'||kind==='windman'
    if(kind==='dung') {
      // Plump: a heavy fall into something deep, a slap on top of it, and a few lumps that come after.
      this.knock(44,.75*heavy,.30);this.noise('lowpass',520,.6,.85*heavy,.004,.22);this.noise('bandpass',1500,.5,.22*heavy,.003,.10,.03)
    } else if(kind==='mud') {
      // A flat slap. What it has to say about it comes later (after).
      this.noise('lowpass',950,.6,.80*heavy,.004,.16);this.noise('bandpass',1900,.5,.26*heavy,.003,.20,.02)
    } else if(wet) {
      this.noise('bandpass',1500,.4,.62*heavy,.016,.40);this.noise('highpass',3200,.3,.20*heavy,.03,.42,.05)
    } else this.noise('bandpass',soft?900:2100,.45,(soft?.22:.34)*heavy,.012,soft?.36:.42)
  }
  /** The second of silence is over, and what they lie in goes on: mud says blub, and the sea drips. */
  after(kind:HeapKind) {
    if(kind==='mud')for(let i=0;i<7;i++) {const late=.05+i*.31+.16*this.random();this.knock(118+34*this.random(),.15,.075,late);this.noise('bandpass',640,1.4,.09,.003,.045,late+.03,this.random()-.5)}
    // A few lumps that come after.
    else if(kind==='dung')for(let i=0;i<4;i++)this.noise('lowpass',760,.7,.12,.003,.06,.05+i*.17+.08*this.random(),this.random()-.5)
    else if(kind==='sea')for(let i=0;i<9;i++)this.noise('bandpass',1700+380*this.random()*3,2.2,.10,.002,.05,.05+.9*this.random(),this.random()-.5)
  }
  /** Paper that comes down and lies: a flutter, and a tap. */
  paper() {for(let i=0;i<3;i++)this.noise('bandpass',2600,.5,.09,.02,.07,i*.22);this.noise('bandpass',1500,.8,.26,.003,.06,.78);this.knock(220,.08,.05,.78)}
  /** They stop at once: the visit is over, or another throw begins. */
  hush() {for(const {level} of this.beds)level.gain.setTargetAtTime(0,this.ctx.currentTime,.05)}
  dispose() {
    for(const {source} of this.beds)try {source.stop()} catch {/* it never began */}
    this.beds.length=0
    this.out.disconnect()
  }
}
