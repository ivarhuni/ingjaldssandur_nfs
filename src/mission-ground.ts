import { parcels } from './farm-parcels'
import type { Track } from './types'

// Where the houses of the valley stand, for a lens that must not fly through
// a wall and a party that must not end in a kitchen.

export type HouseGap=(x:number,z:number)=>number
/** Metres from a place to the nearest wall in the track's own frame, 0 inside a house. without: a building the mission has brought itself, and works in. */
export function houseGap(track:Pick<Track,'lat'|'lon'>,without?:string):HouseGap {
  const houses=parcels.filter(([kind])=>kind!=='footing'&&kind!=='cellar'&&kind!==without).map(([,lat,lon,bearing,wide,deep,,dx=0,dz=0])=>{
    const a=(180-bearing)*Math.PI/180, c=Math.cos(a), s=Math.sin(a)
    return {x:(lon-track.lon)*45400+c*dx+s*dz,z:(track.lat-lat)*111500-s*dx+c*dz,w:wide/2,d:deep/2,c,s}
  })
  return (x,z)=>{
    let least=Infinity
    for(const h of houses) {
      const dx=x-h.x, dz=z-h.z
      if(Math.abs(dx)+Math.abs(dz)>120&&least<Infinity)continue
      least=Math.min(least,Math.hypot(Math.max(0,Math.abs(dx*h.c-dz*h.s)-h.w),Math.max(0,Math.abs(dx*h.s+dz*h.c)-h.d)))
    }
    return least
  }
}
/** The highest ridge of them stands this far above its yard. */
export const ridge=9.5
/** How much a flight from one place to another has to rise in its middle to clear the houses between them. */
export function overHouses(gap:HouseGap,a:{x:number,y:number,z:number},b:{x:number,y:number,z:number},ground:(x:number,z:number)=>number) {
  let lift=0
  for(let i=1;i<14;i++) {
    const u=i/14, x=a.x+(b.x-a.x)*u, z=a.z+(b.z-a.z)*u
    if(gap(x,z)>.9)continue
    const short=ground(x,z)+ridge-(a.y+(b.y-a.y)*u)
    if(short>0)lift=Math.max(lift,Math.min(40,short/Math.max(.22,Math.sin(Math.PI*u))))
  }
  return lift
}
