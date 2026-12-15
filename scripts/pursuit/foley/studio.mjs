// Stereo soundstage for Síðasti hringurinn. No global mixer state is
// imported from other films. 120 game ticks map to 48,000 samples.
import 'tsx/esm'
const {strikePCM}=await import('../../../src/material-audio.ts')
export const rate=48000, duration=72, frames=rate*duration, tau=Math.PI*2
export const db=x=>10**(x/20)
export const clip=x=>Math.max(0,Math.min(1,x))
export function ease(t,a,b) { const u=clip((t-a)/(b-a)); return u*u*(3-2*u) }
export const lerp=(a,b,x)=>a+(b-a)*x
let seed=0x20261213
export const white=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1
export const field=new Float32Array(frames*2)
export const motors=new Float32Array(frames*2)
export const cues=[]
export const mark=(t,type,extra={})=>cues.push({t:+t.toFixed(4),sample:Math.round(t*rate),type,...extra})

export function band(hz,q) {
  const w=tau*hz/rate, a=Math.sin(w)/(2*q)
  const c=a/(1+a), m=2*Math.cos(w)/(1+a), n=(a-1)/(a+1)
  let x=0,z=0,y=0,v=0
  return input=>{
    const out=c*(input-z)+m*y+n*v
    z=x;x=input;v=y;y=out
    return out
  }
}
export function point(start,length,gain,pan,source,attack=.005,tail=.09) {
  const offset=Math.round(start*rate), count=Math.round(length*rate), scale=db(gain)
  for(let i=0;i<count;i++) {
    const t=i/rate,f=i/count
    const v=scale*source(t,f,i)*ease(t,0,attack)*ease(t,length,length-tail)
    const pos=typeof pan==='number'?pan:pan(f)
    const j=2*(offset+i)
    if(j<0||j>=field.length)continue
    field[j]+=v*Math.sqrt(1-pos)
    field[j+1]+=v*Math.sqrt(1+pos)
  }
}
const samples=new Map()
export function strike(t,kind,gain,pan=0,pitch=1) {
  if(!samples.has(kind))samples.set(kind,strikePCM(kind))
  const raw=samples.get(kind)
  point(t,(raw.length-2)*2/(rate*pitch),gain,pan,(_t,_f,i)=>{
    const p=i*.5*pitch, a=Math.floor(p)
    return lerp(raw[a],raw[a+1],p-a)
  },.00024,.003)
}
export function note(t,hz,end,length,gain,pan=0) {
  let phase=0
  point(t,length,gain,pan,(s,f)=>{
    phase+=tau*lerp(hz,end,ease(f,0,.56))/rate
    return (Math.sin(phase)+.24*Math.sin(phase*2.003)+.07*Math.sin(phase*4.01))*Math.exp(-4.8*f)
  },.006,.06)
}
export function rush(t,length,hz,gain,from,to=from,attack=.046) {
  const colour=band(hz,.85), edge=band(Math.min(6900,hz*3.1),1.2)
  point(t,length,gain,f=>lerp(from,to,ease(f,0,1)),(s,f)=>{
    const v=white()
    return (colour(v)*2.5+edge(v)*.83)*Math.exp(-2.97*f)
  },attack,.07)
}
export function wind(t,length,level,kind,fade) {
  const [lo,body,high,period,edge]={
    hill:[135,451,3510,.43,.18],sea:[187,800,2740,.25,.87],rain:[339,1630,5910,1.17,1.34],
  }[kind]
  for(const side of [-1,1]) {
    const air=band(lo,.75), gust=band(body,.68), spray=band(high,.61), flutter=band(13,.67)
    point(t,length,level,.78*side,s=>{
      const wave=tau*period*s+.55*side+.47*Math.sin(1.74*s)
      const size=.5+.5*Math.sin(wave), fine=.5+.5*Math.sin(wave-.73)
      const value=white()
      return 4*air(value)*(.46+size)+1.4*gust(value)*(.52+fine)+
        edge*spray(value)*(.25+fine**3+.48*flutter(value))
    },fade,fade)
  }
}
