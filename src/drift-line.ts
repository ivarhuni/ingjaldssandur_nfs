import { Vector3 } from 'three'
import { terrainFor } from './terrain-height'
import type { DriftVenue } from './drift-run'

// Centre stations are a metre apart. Follow the existing Sæbólsvík tide line
// west of Áin or the runway's actual graded road, including its 55 m lead-in.
// Sampling once also leaves camera, gates and both tyres on the same strip.
export function driftLine({track,length}:DriftVenue) {
  const beach=track.id==='saebol'
  const land=terrainFor(track)
  const n=length+48
  const line=new Float64Array((n+1)*3)
  const shore=(x:number)=>(land.shoreline(x-16)+2*land.shoreline(x-8)+
    3*land.shoreline(x)+2*land.shoreline(x+8)+land.shoreline(x+16))/9+19
  let x=-175
  for(let i=0;i<=n;i++) {
    if(beach) {
      line[3*i]=x
      line[3*i+2]=shore(x)
      x+=1/Math.hypot(1,shore(x+1)-line[3*i+2])
    } else {
      const p=track.at(50+i-20).position
      line[3*i]=p.x
      line[3*i+1]=p.y
      line[3*i+2]=p.z
    }
  }
  const sample=(s:number,j:number)=>{
    const m=Math.min(n-1,Math.max(0,s+20))
    const i=Math.floor(m),p=i*3+j
    return line[p]+(line[p+3]-line[p])*(m-i)
  }
  const heading=(s:number)=>Math.atan2(sample(s+3,0)-sample(s-3,0),sample(s-3,2)-sample(s+3,2))
  function at(s:number,side:number,out=new Vector3()) {
    const phi=heading(s)
    const x=sample(s,0)+Math.cos(phi)*side
    const z=sample(s,2)+Math.sin(phi)*side
    return out.set(x,beach?land.height(x,z):sample(s,1),z)
  }
  return {at,heading,beach}
}
export type DriftLine=ReturnType<typeof driftLine>
