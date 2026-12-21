// The radio's own sounds, synthesised here like every effect in the game
// (no samples): the three guitar notes before an ident, the dial tuning in,
// the dead air with the ghost's three notes inside it (story-final.md 2.6),
// and the hiss of a station the storm has taken off the air. Each is rendered
// once into a buffer and heard through the car radio's narrow band.

export type RadioSound='guitar'|'tune'|'dead'|'static'
/** How long each sound runs before the next part of a break may start. */
export const radioSoundSeconds:Readonly<Record<RadioSound,number>>={guitar:.95,tune:.5,dead:6,static:3.4}

/** The ghost's tune (design/sound.md 14.3, the score lane's src/ghost-voice.ts):
    D4 for 0.7 s, A4 for 1.1 s, then a slow slide down to a note that is wrong
    by a hair. Here it is far inside the hiss, from deadAirGhost seconds. */
export const deadAirGhost=1.1
export const ghostSeconds=3.7
const d4=293.66, a4=440
export function ghostPitch(t:number) {
  if(t<.7)return d4
  if(t<1.8)return a4
  const u=Math.min(1,(t-1.8)/1.1)
  return a4*2**(-(u*u*(3-2*u))/12)
}

// One small seeded generator, so every render is the same.
function noise(seed:number) {
  let s=seed>>>0||1
  return ()=>{ s^=s<<13; s^=s>>>17; s^=s<<5; return (s>>>0)/2147483648-1 }
}

// Robert Bristow-Johnson's biquads, run in place.
type Kind='lowpass'|'highpass'|'bandpass'
export function biquad(x:Float32Array,rate:number,kind:Kind,hz:number,q=.707) {
  const w=2*Math.PI*hz/rate, c=Math.cos(w), a=Math.sin(w)/(2*q)
  let b0,b1,b2
  if(kind==='lowpass') { b0=(1-c)/2; b1=1-c; b2=(1-c)/2 }
  else if(kind==='highpass') { b0=(1+c)/2; b1=-(1+c); b2=(1+c)/2 }
  else { b0=a; b1=0; b2=-a }
  const a0=1+a, a1=-2*c, a2=1-a
  let x1=0,x2=0,y1=0,y2=0
  for(let i=0;i<x.length;i++) {
    const v=x[i], y=(b0*v+b1*x1+b2*x2-a1*y1-a2*y2)/a0
    x2=x1; x1=v; y2=y1; y1=y; x[i]=y
  }
  return x
}
// The car radio's speaker: nothing under 150 Hz, nothing bright.
const band=(x:Float32Array,rate:number)=>biquad(biquad(biquad(biquad(x,rate,'highpass',150),rate,'highpass',150),rate,'lowpass',3900),rate,'lowpass',4200)

// A plucked string: Karplus and Strong, with a soft pick and a warm loop.
function pluck(out:Float32Array,rate:number,at:number,hz:number,level:number,rand:()=>number) {
  const period=rate/hz, n=Math.floor(period), frac=period-n
  const ring=new Float32Array(n+2)
  for(let i=0;i<ring.length;i++)ring[i]=rand()
  for(let pass=0;pass<3;pass++)for(let i=1;i<ring.length;i++)ring[i]=.5*(ring[i]+ring[i-1])
  const start=Math.round(at*rate), length=Math.min(out.length-start,Math.round(2.2*rate))
  let read=0, last=0
  for(let i=0;i<length;i++) {
    const a=ring[read], b=ring[(read+1)%ring.length]
    const v=a+(b-a)*frac
    const next=.4985*(v+last)
    last=v
    ring[read]=next
    read=(read+1)%ring.length
    // A short pick, then the string rings down.
    out[start+i]+=level*v*Math.min(1,i/(.004*rate))
  }
}

/** Three guitar notes, D, A and the D above: the station's own tune, in
    tune, the warm answer to the ghost's three notes. */
export function renderGuitar(rate:number) {
  const out=new Float32Array(Math.round(1.9*rate)), rand=noise(624)
  pluck(out,rate,0,146.83,.42,rand)
  pluck(out,rate,.17,220,.38,rand)
  pluck(out,rate,.34,293.66,.4,rand)
  for(let i=0;i<out.length;i++)out[i]=Math.tanh(1.3*out[i])/1.3
  const tail=Math.round(.5*rate)
  for(let i=0;i<tail;i++)out[out.length-1-i]*=i/tail
  return band(out,rate)
}

function hiss(out:Float32Array,rate:number,level:number,seed:number,swell=(_t:number)=>1) {
  const rand=noise(seed), x=new Float32Array(out.length)
  for(let i=0;i<x.length;i++)x[i]=rand()
  biquad(x,rate,'bandpass',1400,.45)
  let crackle=0
  for(let i=0;i<x.length;i++) {
    if(rand()>.99965)crackle=.9
    crackle*=.992
    out[i]+=level*swell(i/rate)*(x[i]+crackle*rand())
  }
}

/** The dial swept onto 62,4: a whistle sliding down through a wisp of hiss. */
export function renderTune(rate:number) {
  const seconds=.5, out=new Float32Array(Math.round(seconds*rate))
  hiss(out,rate,.07,62,t=>Math.sin(Math.PI*Math.min(1,t/seconds)))
  let phase=0
  for(let i=0;i<out.length;i++) {
    const t=i/rate, u=t/seconds
    phase+=2*Math.PI*(2600-1700*u)/rate
    out[i]+=.045*Math.sin(Math.PI*u)**2*Math.sin(phase)
  }
  return band(out,rate)
}

/** Six seconds of nothing on the air but hiss, with the three notes far
    inside it. No hard start, nothing low, never loud. */
export function renderDeadAir(rate:number) {
  const seconds=radioSoundSeconds.dead, out=new Float32Array(Math.round(seconds*rate))
  hiss(out,rate,.05,4,t=>(.75+.25*Math.sin(t*1.3))*Math.min(1,t/.12,(seconds-t)/.4))
  const rand=noise(99)
  let phase=0, breath=0
  const start=Math.round(deadAirGhost*rate), length=Math.round(ghostSeconds*rate)
  for(let i=0;i<length;i++) {
    const t=i/rate, note=t<.7?0:t<1.8?.7:1.8
    // Each note sways after half a second, 4.6 times a second, 18 cents.
    const sway=t-note>.5?18/1200*Math.sin(2*Math.PI*4.6*t):0
    phase+=2*Math.PI*ghostPitch(t)*2**sway/rate
    // One breath: in over 0.18 s, thin between the first two notes, out slowly.
    const env=Math.min(1,t/.18)*(1-.7*Math.exp(-(((t-.7)/.11)**2)))*Math.min(1,(ghostSeconds-t)/.9)
    breath=.96*breath+.04*rand()
    out[start+i]+=.075*env*(Math.sin(phase)+.045*Math.sin(3*phase)+.6*breath)
  }
  return band(out,rate)
}

/** The storm took the station: the dial finds only hiss. */
export function renderStatic(rate:number) {
  const seconds=radioSoundSeconds.static, out=new Float32Array(Math.round(seconds*rate))
  hiss(out,rate,.06,9,t=>(.6+.4*Math.abs(Math.sin(t*2.1)))*Math.min(1,t/.1,(seconds-t)/.6))
  return band(out,rate)
}

const renders:Record<RadioSound,(rate:number)=>Float32Array>={guitar:renderGuitar,tune:renderTune,dead:renderDeadAir,static:renderStatic}

/** Plays the radio's sounds on the effects bus. Buffers are made on first use. */
export class RadioSounds {
  private readonly buffers=new Map<RadioSound,AudioBuffer>()
  private readonly playing=new Set<AudioBufferSourceNode>()
  constructor(private readonly ctx:BaseAudioContext,private readonly out:AudioNode) {}
  private buffer(name:RadioSound) {
    let buffer=this.buffers.get(name)
    if(!buffer) {
      const rate=this.ctx.sampleRate, data=renders[name](rate)
      buffer=this.ctx.createBuffer(1,data.length,rate)
      buffer.getChannelData(0).set(data)
      this.buffers.set(name,buffer)
    }
    return buffer
  }
  /** Starts a sound now. Returns how long the break waits for it. */
  play(name:RadioSound) {
    try {
      const source=this.ctx.createBufferSource()
      source.buffer=this.buffer(name)
      source.connect(this.out)
      source.onended=()=>{ this.playing.delete(source); source.disconnect() }
      source.start()
      this.playing.add(source)
    } catch { /* A sound that cannot play leaves the break's clock running. */ }
    return radioSoundSeconds[name]
  }
  stop() {
    for(const source of this.playing) {
      source.onended=null
      try { source.stop() } catch { /* already over */ }
      source.disconnect()
    }
    this.playing.clear()
  }
}
