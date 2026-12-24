import { extraRoom, vergeEdge } from './open-verges'
import type { Track } from './types'

type Side = -1 | 1
type Row = { x:number, z:number, rx:number, rz:number, width:number }

// Keep hard edges away from a driver's corners as they cross the shoulder.
// Each diagonal rail return runs a further four metres into its gap.
export function openShoulder(track:Track, d:number, side:Side) {
  if (!track.openSides) return false
  for (let i=-8;i<=8;i+=2) if (extraRoom(track,d+i,side)>0) return true
  return false
}

// A small setback on a taper, where a car may reach a post obliquely.
export function fixtureOffset(track:Track, d:number, side:Side, normal:number, margin:number) {
  if (!track.openSides || !openShoulder(track,d,side)) return normal
  let offset=normal
  for (let i=-5;i<=5;i++) offset=Math.max(offset,vergeEdge(track,d+i,side)+margin)
  return offset
}

// Scattered scenery is placed in world space. The nearest stretch of road
// can be the wrong one on a hairpin, so test every nearby open cross section.
// Built only for open races, once per track and never in the driving loop.
function build(track:Track) {
  const cells=new Map<number,Row[]>()
  const key=(x:number,z:number)=>x+z*65536
  const cell=(n:number)=>Math.floor(n/32)
  const count=Math.ceil(track.length/1.5),step=track.length/count
  const frame=track.at(0)
  for(const side of [-1,1] as const) {
    // The start and its approach are always closed.
    for(let i=0;i<=count;i++) {
      const distance=i*step
      const width=extraRoom(track,distance,side)
      if(width<=0 || i===count) continue
      const {position,right}=track.at(distance,frame)
      const rx=side*right.x,rz=side*right.z,inner=vergeEdge(track,distance,side)-width
      const x=position.x+rx*inner,z=position.z+rz*inner
      const row={x,z,rx,rz,width}
      // The largest query is the 12 m utility clearance plus 5 m buffer.
      const a=x+rx*width,b=z+rz*width
      for(let u=cell(Math.min(x,a)-22);u<=cell(Math.max(x,a)+22);u++)
        for(let v=cell(Math.min(z,b)-22);v<=cell(Math.max(z,b)+22);v++) {
          const id=key(u,v)
          let rows=cells.get(id)
          if(!rows)cells.set(id,rows=[])
          rows.push(row)
        }
    }
  }
  function occupied(x:number,z:number,radius:number) {
    const rows=cells.get(key(cell(x),cell(z)))
    if(!rows)return false
    for(const p of rows) {
      const dx=x-p.x,dz=z-p.z
      if(Math.abs(dx*p.rz-dz*p.rx)>radius+1.7)continue
      const offset=dx*p.rx+dz*p.rz
      if(offset>=-radius-.5 && offset<=p.width+radius+.5)return true
    }
    return false
  }
  return {occupied}
}

const layouts=new WeakMap<Track,ReturnType<typeof build>>()
export function openScenery(track:Track) {
  if(!track.openSides)return
  let plan=layouts.get(track)
  if(!plan)layouts.set(track,plan=build(track))
  return plan
}
