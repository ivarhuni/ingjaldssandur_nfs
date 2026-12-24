import { airstrip, runwayFraction } from './airstrip'
import { vergeData } from './open-verge-data'
import { isRacingTrack } from './tracks'
import type { Track } from './types'

type Profile = [left: Uint8Array, right: Uint8Array, leanLeft: number[], leanRight: number[]]
const profiles = new WeakMap<Track['at'], Profile>()

// Only decode the two lines that are actually driven. The generator drops
// straight-run interior knots. Each stored pair is [knot index, width].
function controls(length: number, points: number[]) {
  const values = new Uint8Array(Math.ceil(length / 6))
  for (let i = 2; i < points.length; i += 2) {
    const first = points[i-2], start = points[i-1], last = points[i]
    const step = (points[i+1] - start) / (last - first)
    for (let k = first; k <= last; k++) values[k] = start + (k - first) * step
  }
  return values
}

// A cup or local setup can copy the track. The route function stays the
// same. Never apply a table to a valley route or a newly laid-out circuit.
function profile(track: Track) {
  const known = profiles.get(track.at)
  if (known) return known
  if (!isRacingTrack(track)) return
  const length = Math.round(track.length * 1000)
  const today = vergeData[track.id + '4']
  const data = today?.[0] === length ? today : vergeData[track.id + '5']
  if (data?.[0] !== length) return
  const lines: Profile = [controls(track.length, data[1]), controls(track.length, data[2]), data[3], data[4]]
  profiles.set(track.at, lines)
  return lines
}

/** Metres of open heath outside the ordinary driving limit. Callers ask track.openSides first. */
export function extraRoom(track: Track, distance: number, side: -1 | 1): number {
  const data = profile(track)
  if (!data || !Number.isFinite(distance)) return 0
  const station = distance % track.length
  const d = station < 0 ? station + track.length : station
  const u = d / 6
  const i = Math.floor(u), t = u - i, s = 1 - t
  const v = data[side < 0 ? 0 : 1]
  // Uniform cubic B-spline. Nonnegative weights keep the edge within
  // the four surveyed limits. The last and first 50 m are always closed.
  if (i < 1 || i + 2 >= v.length) return 0
  const b = v[i]
  // Differences keep long straight sections exact, including a zero verge.
  return (b + (s*s*s * (v[i-1] - b) + (4 - s*s*(6 - 3*s)) * (v[i+1] - b) +
          t*t*t * (v[i+2] - b)) / 6) / 5
}

/** How the heath leans on this side, metres up for each metre away from the road. */
export function extraLean(track: Track, distance: number, side: -1 | 1): number {
  const data = profile(track)
  if (!data) return 0
  const d = distance % track.length, line = data[side < 0 ? 2 : 3]
  return (line[Math.min(line.length - 1, Math.floor((d < 0 ? d + track.length : d) / 24))] ?? 0) / 20
}

/** Unsigned distance from the centreline to the outer edge of the car. */
export function vergeEdge(track: Track, distance: number, side: -1 | 1) {
  const shoulder = track.width * .5 + 1.19
  return shoulder + (airstrip.width * .5 - shoulder) * runwayFraction(track, distance) + extraRoom(track, distance, side)
}
