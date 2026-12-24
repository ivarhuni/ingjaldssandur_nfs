// What a quiet day at the river sounds like, made on the spot: the ratchet of
// the reel, a plop, a splash, the hush under water, and two soft notes when
// something is done. All of it but the notes is noise. Nothing is held and
// nothing glides. A fixed set of nodes; the short sounds bring and free their own.
export interface WaterState {
  /** 0 to 1: how fast the reel is wound. */
  reel:number
  under:boolean
}
export type WaterHit='plop'|'splash'|'done'
const near=(p:AudioParam,v:number,t:number,lag=.05)=>p.setTargetAtTime(v,t,lag)

export class WaterSound {
  private readonly out:GainNode
  private readonly noise:AudioBuffer
  private readonly dull:BiquadFilterNode
  private readonly sources:AudioScheduledSourceNode[]=[]
  private readonly tick:OscillatorNode
  private readonly tickGain:GainNode
  private readonly hush:GainNode
  private readonly stream:GainNode
  private disposed=false
  constructor(private readonly ctx:BaseAudioContext,destination:AudioNode) {
    this.out=ctx.createGain()
    this.out.gain.value=.8
    this.dull=ctx.createBiquadFilter()
    this.dull.type='lowpass'
    this.dull.frequency.value=18000
    this.out.connect(this.dull).connect(destination)
    this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const data=this.noise.getChannelData(0)
    // Even noise: one that repeats itself hums.
    let seed=7654321
    for(let i=0;i<data.length;i++) {
      seed=(seed+0x6d2b79f5)|0
      let n=Math.imul(seed^seed>>>15,seed|1)
      n^=n+Math.imul(n^n>>>7,n|61)
      data[i]=((n^n>>>14)>>>0)/2147483648-1
    }
    const gain=(to:AudioNode)=>{const g=ctx.createGain();g.gain.value=0;g.connect(to);return g}
    const bed=(type:BiquadFilterType,f:number,q:number,to:AudioNode)=>{
      const s=ctx.createBufferSource(), b=ctx.createBiquadFilter()
      s.buffer=this.noise;s.loop=true;b.type=type;b.frequency.value=f;b.Q.value=q
      s.connect(b).connect(to);s.start();this.sources.push(s)
    }
    // The ratchet: a saw so slow that every tooth is a click, through a small box.
    const box=ctx.createBiquadFilter()
    box.type='bandpass';box.frequency.value=1500;box.Q.value=.7
    this.tickGain=gain(this.out)
    box.connect(this.tickGain)
    this.tick=ctx.createOscillator()
    this.tick.type='sawtooth'
    this.tick.frequency.value=14
    this.tick.connect(box)
    this.tick.start()
    this.sources.push(this.tick)
    this.hush=gain(destination)
    bed('lowpass',190,-3,this.hush)
    // Running water beside the stone.
    this.stream=gain(this.out)
    bed('bandpass',950,.45,this.stream)
  }
  update({reel,under}:WaterState) {
    if(this.disposed)return
    const t=this.ctx.currentTime
    near(this.dull.frequency,under?520:18000,t,under?.05:.09)
    near(this.hush.gain,under?.30:0,t,.12)
    near(this.stream.gain,.030,t,.4)
    // Nobody winds like a machine: a little faster, a little slower.
    near(this.tick.frequency,9+12*reel+3*Math.sin(t*2.3)+1.6*Math.sin(t*5.9),t)
    near(this.tickGain.gain,reel>.02?.11:0,t,.03)
  }
  private burst(at:number,seconds:number,level:number,type:BiquadFilterType,from:number,to:number,q=.7) {
    const {ctx}=this, s=ctx.createBufferSource(), f=ctx.createBiquadFilter(), g=ctx.createGain()
    s.buffer=this.noise
    f.type=type;f.Q.value=q
    f.frequency.setValueAtTime(from,at)
    f.frequency.exponentialRampToValueAtTime(to,at+seconds)
    g.gain.setValueAtTime(0,at)
    g.gain.linearRampToValueAtTime(level,at+.006)
    g.gain.exponentialRampToValueAtTime(.0008,at+seconds)
    s.connect(f).connect(g).connect(this.out)
    s.onended=()=>g.disconnect()
    s.start(at,(at*7.31)%1.2)
    s.stop(at+seconds+.05)
  }
  /** One struck note, or the body of a splash: it only fades. */
  private tone(at:number,seconds:number,level:number,type:OscillatorType,pitch:number) {
    const {ctx}=this, o=ctx.createOscillator(), g=ctx.createGain()
    o.type=type
    o.frequency.value=pitch
    g.gain.setValueAtTime(0,at)
    g.gain.linearRampToValueAtTime(level,at+.006)
    g.gain.exponentialRampToValueAtTime(.0008,at+seconds)
    o.connect(g).connect(this.out)
    o.onended=()=>g.disconnect()
    o.start(at)
    o.stop(at+seconds+.05)
  }
  hit(what:WaterHit,force=1) {
    if(this.disposed)return
    const t=this.ctx.currentTime+.005, f=Math.max(.05,Math.min(1.2,force))
    switch(what) {
      case 'plop':this.tone(t,.12,.30*f,'sine',190);this.burst(t+.01,.26,.14*f,'bandpass',1300,800);break
      case 'splash':this.burst(t,.5*f+.2,.30*f,'bandpass',1500,800,.5);this.tone(t,.14,.18*f,'sine',120);break
      // Wood, struck softly: one note and the fourth above it.
      case 'done':for(const [at,pitch] of [[0,440],[.2,587]]) {this.tone(t+at,.35,.30*f,'sine',pitch);this.tone(t+at,.10,.05*f,'sine',pitch*4)}break
    }
  }
  dispose() {
    this.disposed=true
    for(const s of this.sources)s.stop()
    this.out.disconnect()
    this.hush.disconnect()
  }
}
