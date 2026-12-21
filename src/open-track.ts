import { isRacingTrack } from './tracks'
import type { Track } from './types'

const open = new WeakMap<Track, Track>()
const standard = new WeakMap<Track, Track>()

// Keep derived scenery and grids apart while sharing the course geometry.
export function withOpenSides(track:Track,enabled:boolean):Track {
  const original=standard.get(track)??track
  if(!enabled || !isRacingTrack(original))return original
  let field=open.get(original)
  if(!field){
    field={...original,openSides:true}
    open.set(original,field)
    standard.set(field,original)
  }
  return field
}
