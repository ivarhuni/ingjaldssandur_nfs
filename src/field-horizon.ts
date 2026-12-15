import { elevation } from './elevation'
import type { Track } from './types'
import { bearings, skylineAt } from './valley-reflections'

export interface FieldHorizon {
  readonly rows: Uint8Array<ArrayBuffer>
  /** Mark the ridge texture dirty only if station() changes this value. */
  readonly version: number
  station(x:number, z:number): number
}

const spacing = 40, steps = 64
const height = (steps+1)*2

// In the fields, the nearest section of road can be on another hillside.
// Survey the four corners of the car's cell instead. Each X stop has two
// rows so the existing linear texture sampler interpolates Z continuously.
// X changes every 62.5 cm, without a texture upload until the next cell.
export function fieldHorizon(track:Track):FieldHorizon {
  const rows = new Uint8Array(height*bearings)
  const corners = Array.from({length:4},()=>({x:NaN,z:NaN,data:new Uint8Array(bearings)}))
  let cellX=NaN, cellZ=NaN, version=0

  function corner(x:number,z:number) {
    // Integer parity gives each of the four corners a stable slot. Crossing
    // one edge keeps both shared samples, even west or north of the origin.
    const point = corners[(x&1)+2*(z&1)]
    if(point.x!==x || point.z!==z) {
      const east=x*spacing, south=z*spacing
      const y=elevation(track.lat-south/111500,track.lon+east/45400)
      skylineAt(track,east,y,south,point.data,0)
      point.x=x
      point.z=z
    }
    return point.data
  }

  function station(x:number,z:number) {
    const u=x/spacing, v=z/spacing
    const ix=Math.floor(u), iz=Math.floor(v)
    if(ix!==cellX || iz!==cellZ) {
      cellX=ix
      cellZ=iz
      for(let side=0;side<2;side++) {
        const west=corner(ix,iz+side), east=corner(ix+1,iz+side)
        for(let i=0;i<=steps;i++) {
          const f=i/steps, start=(2*i+side)*bearings
          for(let j=0;j<bearings;j++) {
            rows[start+j]=Math.round(west[j]+(east[j]-west[j])*f)
          }
        }
      }
      version++
    }
    const pair=Math.round((u-ix)*steps)
    return (2*pair+.5+(v-iz))/height
  }
  return {rows,station,get version(){return version}}
}
