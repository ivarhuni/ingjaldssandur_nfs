import * as T from 'three'
import { rowSpace, type P3, type Row, type Space } from './yard-kit'
import { makeTrackFrame } from './tracks'
import type { Track, TrackFrame } from './types'

// A road that leaves the ground: laid in even steps of its own length, so
// nothing built on it stretches where it climbs, turns over or closes a ring.

export interface Ribbon {
  readonly rows:readonly (Row & { readonly clear:number })[]
  readonly step:number
  /** Metres of deck. */
  readonly long:number
  readonly space:Space
  /** Metres of deck at a station of the lap. */
  at(station:number):number
  /** Air under the middle of the deck. */
  clear(s:number):number
  /** A path along the deck at x to the right and h over it, for a sweep. */
  path(x:number, h:number, s0?:number, s1?:number, every?:number):{ o:P3, side:P3, up:P3 }[]
}

export function layRibbon(track:Track, start:number, end:number, pose:(d:number, frame:TrackFrame)=>void,
    ground:(x:number,z:number)=>number, want = 2.4):Ribbon {
  const fine = 2400, frame = makeTrackFrame(), run = new Float64Array(fine+1), last = new T.Vector3()
  const put = (d:number) => { track.at(d,frame); pose(d,frame); return frame }
  for(let i=0;i<=fine;i++) {
    put(start+(end-start)*i/fine)
    run[i] = i ? run[i-1]+frame.position.distanceTo(last) : 0
    last.copy(frame.position)
  }
  const long = run[fine], count = 2*Math.round(long/want), step = long/count
  const rows:(Row & { clear:number })[] = []
  for(let i=0,k=0;i<=count;i++) {
    const at = Math.min(long,i*step)
    while(k<fine-1 && run[k+1]<at) k++
    const {position,right,forward} = put(i===count ? end : start+(end-start)*(k+(at-run[k])/(run[k+1]-run[k]))/fine)
    rows.push({position:position.clone(),right:right.clone(),up:right.clone().cross(forward).normalize(),forward:forward.clone(),clear:position.y-ground(position.x,position.z)})
  }
  return {
    rows,step,long,space:rowSpace(rows,0,step),
    at(station) {
      const x = T.MathUtils.clamp((station-start)/(end-start),0,1)*fine, i = Math.min(fine-1,Math.floor(x))
      return T.MathUtils.lerp(run[i],run[i+1],x-i)
    },
    clear:s=>rows[Math.max(0,Math.min(count,Math.round(s/step)))].clear,
    path(x,h,s0 = 0,s1 = long,every = 1) {
      const n = Math.max(1,Math.round((s1-s0)/step/every))
      return Array.from({length:n+1},(_,i)=>({o:[x,h,s0+(s1-s0)*i/n] as P3,side:[-1,0,0] as P3,up:[0,1,0] as P3}))
    },
  }
}
