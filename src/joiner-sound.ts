// The joiner's sounds, made while they are heard, and only while something is
// touched: teeth in wood, a hammer on a nail, a board that is laid down, a roller
// full of paint. Nothing hums by itself, nothing glides and nothing climbs.
//
//   const noise=()=>ctx.soundKit?.('joiner',(audio,out)=>new JoinerSound(audio,out))
//   noise()?.nail()            a blow
//   noise()?.board(2.4,1)      a board of 2.4 metres, laid down hard
//   noise()?.saw(speed)        every frame: metres a second, 0 lets it be quiet
//   noise()?.roll(much)        every frame: 0 to 1, how fast the wet roller runs
//   noise()?.plop()            a roller leaves the pot
//   noise()?.done()            a step is done: two soft wooden notes

type Partials=readonly (readonly [ratio:number,gain:number,decay:number])[]
const bar:Partials=[[1,1,1],[2.76,.45,.5],[5.4,.18,.3]]
const steel:Partials=[[1,1,1],[1.51,.4,.7],[2.34,.3,.5]]
interface Bed {source:AudioBufferSourceNode,tones:BiquadFilterNode[],level:GainNode}

export class JoinerSound {
  private readonly hiss:AudioBuffer
  private readonly bus:GainNode
  private sawing?:Bed
  private rolling?:Bed
  private last=new Map<string,number>()
  constructor(private readonly ctx:BaseAudioContext,out:AudioNode) {
    this.bus=ctx.createGain();this.bus.gain.value=.8;this.bus.connect(out)
    this.hiss=ctx.createBuffer(1,ctx.sampleRate*1.7,ctx.sampleRate)
    const d=this.hiss.getChannelData(0);let s=77
    for(let i=0;i<d.length;i++){s=s*16807%2147483647;d[i]=s/1073741823.5-1}
  }
  /** Not twice within gap seconds. */
  private may(name:string,gap:number) {const t=this.ctx.currentTime;if(t-(this.last.get(name)??-9)<gap)return false;this.last.set(name,t);return true}
  private place(pan:number,gain:number) {
    const g=this.ctx.createGain();g.gain.value=gain
    const p=this.ctx.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,pan));g.connect(p);p.connect(this.bus)
    return g
  }
  private ring(hz:number,parts:Partials,seconds:number,gain:number,pan=0,late=0) {
    const {ctx}=this, t=ctx.currentTime+late, out=this.place(pan,gain)
    for(const [ratio,level,decay] of parts) {
      const o=ctx.createOscillator(), g=ctx.createGain(), long=Math.max(.02,seconds*decay)
      o.frequency.value=hz*ratio
      g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(level,t+.004);g.gain.exponentialRampToValueAtTime(.0008,t+long)
      o.connect(g);g.connect(out);o.start(t);o.stop(t+long+.02)
    }
  }
  private air(hz:number,q:number,seconds:number,gain:number,pan=0) {
    const {ctx}=this, t=ctx.currentTime, s=ctx.createBufferSource(), f=ctx.createBiquadFilter(), g=ctx.createGain()
    s.buffer=this.hiss;s.loop=true;f.type='bandpass';f.Q.value=q;f.frequency.value=hz
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(1,t+.003);g.gain.exponentialRampToValueAtTime(.0008,t+Math.max(.02,seconds))
    s.connect(f);f.connect(g);g.connect(this.place(pan,gain));s.start(t,(t*7.3)%1.5);s.stop(t+seconds+.05)
  }
  /** One blow that drives a nail home: iron on iron, and the wall behind it. */
  nail(pan=0) {this.ring(1650,steel,.09,.07,pan);this.ring(165,bar,.13,.42,pan);this.air(2400,.8,.03,.20,pan)}
  /** A board that is laid down or knocked, by its length in metres. */
  board(long:number,hard=1,pan=0) {if(this.may('board',.05))this.ring(Math.max(95,Math.min(700,380/Math.max(.4,long)**.9)),bar,.09+.04*Math.min(3,long),.22*Math.min(1.2,hard),pan)}
  /** Something heavy comes to rest. */
  thud(big=1,pan=0) {if(this.may('thud',.12)){this.ring(66,[[1,1,1],[1.7,.4,.6]],.26,.6*big,pan);this.air(240,.6,.12,.4*big,pan)}}
  /** Thick paint lets go of a roller: soft, wet and low. */
  plop(pan=0) {this.ring(128,[[1,1,1],[1.6,.35,.6]],.11,.34,pan);this.air(420,.7,.10,.26,pan)}
  /** A step is done: two soft wooden notes, a fourth apart. */
  done(pan=0) {const wood:Partials=[[1,1,1],[2.76,.10,.25]];this.ring(392,wood,.34,.26,pan);this.ring(523.25,wood,.40,.24,pan,.18)}
  private bed(hz:readonly number[],q:number):Bed {
    const {ctx}=this, source=ctx.createBufferSource(), level=ctx.createGain()
    source.buffer=this.hiss;source.loop=true;level.gain.value=0
    const tones=hz.map(f=>{const b=ctx.createBiquadFilter();b.type='bandpass';b.Q.value=q;b.frequency.value=f;source.connect(b);b.connect(level);return b})
    level.connect(this.bus);source.start()
    return {source,tones,level}
  }
  /** Every frame while somebody saws: how fast the blade runs, metres a second. One way it bites, the other it slides. */
  saw(speed:number) {
    if(!this.sawing){if(Math.abs(speed)<.05)return;this.sawing=this.bed([640,1500],1.6)}
    const v=Math.min(1.3,Math.abs(speed)/1.8)
    this.sawing.level.gain.setTargetAtTime((speed>0?.50:.30)*v,this.ctx.currentTime,.03)
  }
  /** Every frame while a roller lays paint on: 0 to 1. */
  roll(much:number) {
    if(!this.rolling){if(much<.02)return;this.rolling=this.bed([900],.7)}
    this.rolling.level.gain.setTargetAtTime(.16*Math.min(1,much),this.ctx.currentTime,.07)
  }
  dispose() {
    for(const s of [this.sawing?.source,this.rolling?.source])try{s?.stop()}catch{/* never started */}
    this.sawing=this.rolling=undefined;this.bus.disconnect()
  }
}
