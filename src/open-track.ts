import { courseCard } from './course-cards'
import { isRacingTrack } from './tracks'
import type { Racer, Track } from './types'

const closed = new WeakMap<Track, Track>()
const standard = new WeakMap<Track, Track>()

// Every racing circuit is open to the heath beside it, for everybody. A closed
// copy shares the course geometry and keeps scenery of its own: for a test, or
// for a mode that wants the marked road only.
export function withOpenSides(track:Track,enabled:boolean):Track {
  const original=standard.get(track)??track
  if(enabled || !isRacingTrack(original))return original
  let field=closed.get(original)
  if(!field){
    const {openSides:_,...rest}=original
    field={...rest}
    closed.set(original,field)
    standard.set(field,original)
  }
  return field
}

// Beside a ramp and a loop the road and the heath are two ways: one through the
// stunt, one round it. In between stands what holds the stunt up. Metres from
// the edge of the road that nobody drives on, widest along the stunt itself.
export const stuntWidth={air:5.5,orbit:9} as const
const run=42
type Divide=readonly [start:number,end:number,wide:number]
const divides=new WeakMap<Track['at'],readonly Divide[]>()
function dividesOf(track:Track) {
  let known=divides.get(track.at)
  if(!known) divides.set(track.at,known=(courseCard(track)?.pieces ?? []).flatMap(p=>
    p.kind in stuntWidth ? [[p.start,p.start+p.span,stuntWidth[p.kind as keyof typeof stuntWidth]] as const] : []))
  return known
}
/** Metres between the edge of the road and the heath at this station, 0 where a car may cross. */
export function stuntDivide(track:Track,distance:number) {
  const list=dividesOf(track)
  if(!list.length)return 0
  const s=distance%track.length, d=s<0?s+track.length:s
  for(const [start,end,wide] of list) {
    if(d<=start-run || d>=end+run*.5)continue
    const u=Math.min((d-start+run)/run,(end+run*.5-d)/(run*.5),1)
    return wide*u*u*(3-2*u)
  }
  return 0
}

/** This racer drives round the stunt through the heath: no ramp lifts him and no loop turns him. */
export function roundTheStunt(track:Track,r:Pick<Racer,'distance'|'lateral'>&{limit?:number}) {
  if(!track.openSides || Math.abs(r.lateral)<track.width*.5+1)return false
  const wide=stuntDivide(track,r.distance)
  return wide>0 && Math.abs(r.lateral)>(r.limit ?? track.width*.5+.2)+wide*.5
}
