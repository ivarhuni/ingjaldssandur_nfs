import { descentPosts } from './descent-props'
import { isDescent } from './descent'
import { parcels } from './farm-parcels'
import { openShoulder } from './open-scenery'
import { onGravel } from './road-kind'
import { roughPlan, type ToyKind } from './rough-plan'
import { coursePieces } from './set-piece-director'
import { terrainFor } from './terrain-height'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

// What stands beside the road and is big enough to be heard when a car goes past
// it: posts, guard rails, the arches of the course, houses, and the bales and
// barrels of the heath. For the ear only: road.ts and its neighbours draw them.
export type StandKind = 'post' | 'rail' | 'arch' | 'house' | 'heap'
export interface Stand {
  readonly s:number    // lap station, metres
  readonly x:number    // metres right of the centreline, its side nearest the road
  readonly kind:StandKind
  readonly long:number // metres along the road
}

const heaps:Partial<Record<ToyKind, number>> = {pyramid:2.6, haystack:3.4, bale:1.3, gate:.6, washing:.5, drum:2, churn:1.6, tub:2, goal:2.4, elfstone:4, drift:2.4, snowball:1.6}
const known = new WeakMap<Track['at'], [Stand[]?, Stand[]?]>()

/** In lap order. The same list for every car, made once for each course and season. */
export function roadside(track:Track, winter = false):readonly Stand[] {
  let of = known.get(track.at)
  if (!of) known.set(track.at, of = [])
  return of[Number(winter)] ??= look(track, winter).sort((a, b) => a.s - b.s)
}

function look(track:Track, winter:boolean) {
  const out:Stand[] = [], lap = track.length, frame = makeTrackFrame(), wrap = (s:number) => ((s % lap) + lap) % lap
  if (isDescent(track)) for (const {distance, offset} of descentPosts(track))
    for (const side of [-1, 1]) out.push({s:distance, x:side * offset, kind:'post', long:.1})
  else {
    // The rules of road.ts: a rail outside a hard bend and along the river, posts
    // every twenty or forty metres elsewhere, and nothing where the heath is open.
    const gravel = onGravel(track), count = Math.ceil(lap / 4), pitch = lap / count, land = terrainFor(track)
    for (const side of [-1, 1] as const) {
      const x = side * (track.width / 2 + 1.73)
      let rail = -1
      for (let i = 0; i <= count; i++) {
        const d = i * pitch, at = track.at(d, frame), edge = Math.min(d, lap - d), open = !!track.openSides && openShoulder(track, d, side)
        const px = at.position.x + at.right.x * x, pz = at.position.z + at.right.z * x
        const fixed = i < count && !open && (edge > 35 && -side * at.curvature > (gravel ? .0065 : .0031) || land.nearbyRiver(px, pz) < 14)
        if (fixed && rail < 0) rail = d
        if (!fixed && rail >= 0) { out.push({s:rail, x, kind:'rail', long:d - rail}); rail = -1 }
        if (!fixed && !open && edge > 39 && i % (gravel ? 10 : 5) === 0) out.push({s:d, x, kind:'post', long:.1})
      }
    }
  }
  for (const piece of coursePieces(track)) if (piece.kind === 'dress' || piece.kind === 'air')
    for (const side of [-1, 1]) out.push({s:wrap(piece.start), x:side * (track.width / 2 + 1), kind:'arch', long:1.2})
  for (const toy of roughPlan(track, winter).toys) {
    const wide = heaps[toy.kind]
    if (wide) out.push({s:toy.s, x:toy.x - Math.sign(toy.x) * toy.width / 2, kind:'heap', long:wide})
  }
  // Houses, where the road runs right past one.
  for (const [, lat, lon, bearing, width, long, , dx = 0, dz = 0] of parcels) {
    const turn = (180 - bearing) * Math.PI / 180, c = Math.cos(turn), n = Math.sin(turn)
    const x = (lon - track.lon) * 45400 + c * dx + n * dz, z = (track.lat - lat) * 111500 - n * dx + c * dz
    let best = Infinity, s = 0, aside = 0
    for (let d = 0; d < lap; d += 6) {
      const {position:p, right} = track.at(d, frame), gap = Math.hypot(x - p.x, z - p.z)
      if (gap < best) { best = gap; s = d; aside = (x - p.x) * right.x + (z - p.z) * right.z }
    }
    if (best < 34) out.push({s, x:Math.sign(aside) * Math.max(track.width / 2 + 1, Math.abs(aside) - Math.min(width, long) / 2), kind:'house', long:Math.max(width, long)})
  }
  return out
}
