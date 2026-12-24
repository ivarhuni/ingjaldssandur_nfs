// Two sounds: the fan, low and even for as long as somebody stands on it, and
// one soft flap of cloth when he folds. Both are made of noise, so there is no
// tone in either, and neither of them ever changes its pitch.

const rng=(seed:number)=>()=>(seed=seed*16807%2147483647)/2147483647*2-1
/** Noise below hz, twice over: soft at the top. */
const below=(hz:number,rate:number)=>{const k=1-Math.exp(-2*Math.PI*hz/rate);let a=0,b=0;return (x:number)=>{a+=(x-a)*k;b+=(a-b)*k;return b}}
const loud=(out:Float32Array,to:number)=>{let top=1e-6;for(const v of out)top=Math.max(top,Math.abs(v));for(let i=0;i<out.length;i++)out[i]*=to/top;return out}

/** Four seconds that go round and round without a seam. */
export function humSamples(rate=44100) {
  const n=4*rate,lap=Math.round(.6*rate),out=new Float32Array(n),r=rng(4711),low=below(130,rate),air=below(460,rate)
  for(let i=-rate;i<n+lap;i++) {
    const x=r(),v=low(x)*2.4+air(x)*.5
    if(i<0)continue
    if(i<n)out[i]=v
    // Laid over its own beginning, as loud all the way.
    else {const u=(i-n)/lap;out[i-n]=out[i-n]*Math.sqrt(u)+v*Math.sqrt(1-u)}
  }
  return loud(out,.8)
}
/** A sheet that falls over a bonnet, a third of a second. */
export function flapSamples(rate=44100) {
  const n=Math.round(.36*rate),out=new Float32Array(n),r=rng(99),cloth=below(760,rate),weight=below(150,rate)
  for(let i=0;i<n;i++){const t=i/rate,x=r();out[i]=(cloth(x)*Math.exp(-13*t)+weight(x)*2.4*Math.exp(-9*t))*Math.min(1,t/.018)*Math.min(1,(.36-t)/.05)}
  return loud(out,.8)
}

export class WindSound {
  private readonly hum:AudioBufferSourceNode
  private readonly level:GainNode
  private readonly flaps:AudioBuffer
  constructor(private readonly ctx:BaseAudioContext,private readonly out:AudioNode) {
    const make=(s:Float32Array)=>{const b=ctx.createBuffer(1,s.length,ctx.sampleRate);b.copyToChannel(s as Float32Array<ArrayBuffer>,0);return b}
    this.flaps=make(flapSamples(ctx.sampleRate))
    this.level=ctx.createGain();this.level.gain.value=0;this.level.connect(out)
    this.hum=ctx.createBufferSource();this.hum.buffer=make(humSamples(ctx.sampleRate));this.hum.loop=true;this.hum.connect(this.level);this.hum.start()
  }
  /** Every frame: how loud the fans are here, 0 to 1. It comes and goes slowly. */
  fans(loud:number) {this.level.gain.setTargetAtTime(.4*loud,this.ctx.currentTime,.5)}
  flap(loud:number) {
    const {ctx}=this,s=ctx.createBufferSource(),g=ctx.createGain()
    s.buffer=this.flaps;g.gain.value=.34*loud;s.connect(g).connect(this.out);s.start()
    s.onended=()=>{s.disconnect();g.disconnect()}
  }
  dispose() {this.hum.stop();this.hum.disconnect();this.level.disconnect()}
}
