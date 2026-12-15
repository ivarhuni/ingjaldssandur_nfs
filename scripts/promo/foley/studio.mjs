// Offline stereo field. Times are seconds on the final cut, never frame counts.
import { readFileSync } from 'node:fs'

export const cuts=JSON.parse(readFileSync(new URL('../cuts.json',import.meta.url),'utf8'))
export const duration=cuts.at(-1)[0]
export const sampleRate = 48000, tau = 2*Math.PI
export const output = new Float32Array(duration*sampleRate*2)
export const clamp = x => Math.min(1,Math.max(0,x))
export const smooth = x => (x=clamp(x), x*x*(3-2*x))
export const db = x => Math.pow(10,x/20)
export const mix = (a,b,x) => a+(b-a)*x
let seed = 0x624b2026
export const random = () => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
export const noise = () => 2*random()-1
export const slew = hz => 1-Math.exp(-tau*hz/sampleRate)

// A two-pole damped resonance, driven by white or mechanical excitation.
export function mode(hz,q) {
  const w=tau*hz/sampleRate, a=Math.sin(w)/(2*q), c=a/(1+a)
  const m=2*Math.cos(w)/(1+a), n=(a-1)/(a+1)
  let x1=0,x2=0,y1=0,y2=0
  return input=>{
    const value=c*(input-x2)+m*y1+n*y2
    x2=x1; x1=input; y2=y1; y1=value
    return value
  }
}

export function curve(nodes) {
  let i=0
  return time=>{
    while(i<nodes.length-2 && time>nodes[i+1][0])i++
    const [a,x]=nodes[i], [b,y]=nodes[i+1]
    return mix(x,y,smooth((time-a)/(b-a)))
  }
}

// Source points use constant-power panning and a small differential ear
// delay. All voices retain a mono-compatible direct path. Only the distant
// wall returns cross the centre, and their delays differ on the two sides.
export function voice(start,duration,gain,source,{attack=.01,release=.09,pan=0,echo=.082}={}) {
  const offset = Math.round(sampleRate*start), count=Math.round(duration*sampleRate)
  if (!(count>0) || !Number.isFinite(offset+count+gain)) throw Error('Invalid sound event at '+start)
  const panning = typeof pan==='function' ? pan : ()=>pan
  let filtered=0, position=0
  const tapA=1457+Math.floor(random()*480),tapB=2137+Math.floor(random()*500)
  const scale=db(gain), span=sampleRate*attack, end=sampleRate*release
  for(let i=0; i<count; ++i) {
    const time=i/sampleRate, p=i/count
    const wave=source(time,p,i)*scale*smooth(i/span)*smooth((count-i)/end)
    position+=.017*(panning(time,p)-position)
    const pan=Math.max(-.98,Math.min(.98,position))
    const l=wave*Math.sqrt(1-pan),r=wave*Math.sqrt(1+pan)
    const j=2*(offset+i),a=2*Math.round(16*Math.max(0,pan)),b=2*Math.round(16*Math.max(0,-pan))
    if(j<0 || j>=output.length)continue
    output[j]+=.74*l
    output[j+1]+=.74*r
    output[j+a]+=.26*l
    output[j+1+b]+=.26*r
    filtered+=.264*(wave-filtered)
    output[j+tapA*2]+=filtered*echo*(1+.22*pan)
    output[j+tapB*2+1]+=filtered*echo*(1-.22*pan)
  }
}

export function metal(start,gain,pan,pitch=1,length=1) {
  const bands=[[257,.52,.067],[539,.36,.047],[936,.32,.107],[1627,.19,.143],[2743,.17,.081],[4569,.073,.064]]
  const clack=mode(1830*pitch,1.06)
  const parts=bands.map(([f,g,d])=>[tau*f*pitch*(1+.008*noise()),g,d*length])
  voice(start,.49*length,gain,t=>{
    let v=1.13*clack(noise())*Math.exp(-t/.009)
    for(const [w,a,decay] of parts)v+=a*Math.sin(w*t)*Math.exp(-t/decay)
    return v
  },{attack:.00135,release:.036,pan,echo:.144})
}

export function thud(start,gain,pan,base=95,length=.35) {
  const impact=mode(182,.87),punch=mode(792,1.8)
  let phase=0
  voice(start,length,gain,(t,f)=>{
    const n=noise()
    phase+=tau*base*(1+1.24*Math.exp(-t/.021))/sampleRate
    return (.77*Math.sin(phase)+1.91*impact(n))*Math.exp(-4.6*f)
          +0.61*punch(n)*Math.exp(-t/.023)
  },{pan,attack:.0042,release:.072,echo:.074})
}

export function burst(start,duration,gain,pan,frequency,q=.74,attack=.002) {
  const band=mode(frequency,q)
  voice(start,duration,gain,(t,p)=>2.9*band(noise())*Math.exp(-4.15*p),
    {attack,release:.029,pan})
}

export function gust(start,duration,gain,from,to,weight=1) {
  const deep=mode(107*weight,.87), body=mode(543*weight,.8),air=mode(2880*weight,.65)
  const flutter=mode(9,.72)
  voice(start,duration,gain,(t,p)=>{
    const n=noise(), top=Math.sin(Math.PI*p)
    const texture=.75+clamp(.43+18*flutter(n))
    return (3.77*deep(n)+1.46*body(n)+.54*air(n)*top)*Math.pow(top,2.7)*texture
  },{pan:(t,p)=>mix(from,to,smooth(p)),echo:.161})
}

export function field(start,duration,gain,kind='wind',fade=.6) {
  const [base,mid,treble,cycle,roll,bodyGain,highGain]={
    wind: [149,505,2520,.18,4.2,.57,.15],
    sea: [138,720,3410,.253,4.87,1.29,.58],
    water:[310,1140,4320,.61,2.44,1.34,.54],
    grass: [211,940,3820,.47,2.2,1.2,.51],
    rain: [298,1290,6050,.87,1.72,1.53,.73],
  }[kind]
  for(const side of [-1,1]) {
    const low=mode(base*(1+.026*side),.78),body=mode(mid,.64),high=mode(treble,.89),flutter=mode(12,.57)
    voice(start,duration,gain,t=>{
      const n=noise()
      const sea=kind==='sea',angle=tau*cycle*t+.42*side+.48*Math.sin(1.59*t)+.33*Math.sin(2.06*t)
      const swell=.5+.5*Math.cos(angle)
      const crest=.5+.5*Math.cos(angle-.76)
      const surface=1+.24*Math.cos(2.15*angle)+.45*Math.max(-1,Math.min(1,25*flutter(n)))
      return (roll*low(n)*(.49+.63*swell)
        +bodyGain*body(n)*(.29+.81*crest)
        +highGain*high(n)*surface*(sea?.11+1.6*crest**4:.9)) * (sea?1:.89)
    },{attack:fade,release:fade,pan:side*.74,echo:.029})
  }
}

// Delayed reflections decay into the air between the two slopes. Use
// only a short, filtered return to keep the five relays and impacts crisp.
export function finish(envelope) {
  const times=[.115,.184,.245,.279],buffers=times.map(t=>new Float32Array(Math.round(t*sampleRate)))
  const damped=new Float64Array(4)
  for(let i=0;i<output.length/2;i++){
    const t=i/sampleRate,L=2*i,R=L+1
    const sum=.5*(output[L]+output[R])
    for(let j=0;j<4;j++){
      const buf=buffers[j],k=i%buf.length
      damped[j]+=.176*(buf[k]-damped[j])
      buf[k]=sum+.36*damped[j]
    }
    output[L]+=.073*damped[0]-.049*damped[3]
    output[R]+=.069*damped[1]-.055*damped[2]
    const gate=smooth(t/.65)*smooth((duration-.16-t)/1.8)*envelope(t)
    output[L]=Math.tanh(output[L]*1.27)*gate
    output[R]=Math.tanh(output[R]*1.27)*gate
  }
}
