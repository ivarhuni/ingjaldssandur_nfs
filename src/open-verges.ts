import { airstrip, runwayFraction } from './airstrip'
import { vergeData, type ShortField } from './open-verge-data'
import { isRacingTrack } from './tracks'
import type { Track } from './types'

type Profile = [left: Uint8Array, right: Uint8Array, field?: ShortField]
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
  const lines: Profile = [controls(track.length, data[1]), controls(track.length, data[2]), data[3]]
  profiles.set(track.at, lines)
  return lines
}

// Round a straight ramp with two box averages, 3 m then .5 m. The result
// joins flat ground with zero slope and zero second derivative. It reaches
// unit slope after 3.5 m, changing slope by at most 1/3 per metre.
function ramp(x: number) {
  if (x >= 3.5) return x - 1.75
  return (x ** 3 - Math.max(0, x - .5) ** 3 - Math.max(0, x - 3) ** 3) / 9
}

// Reflect the same taper at the middle and the exit. Peak change in width
// matches eight fifths of a metre per six-metre knot on the regular spline.
function shortWidth(start: number, end: number, station: number) {
  const half = (end - start) / 2
  const d = Math.min(station - start, end - station)
  return (d < half / 2 ? ramp(d) : half - 3.5 - ramp(half - d)) * (1.6 / 6)
}

// Preview only the surveyed short bank on this side. Start lining up
// after the preceding stunt, never more than 16 m before the opening.
// This is a steering cue. Only extraRoom grants physical space.
export function shortFieldAhead(track: Track, distance: number, side: -1 | 1, ahead: number) {
  const field = profile(track)?.[2]
  if (!field || (field[2] !== 0 && field[2] !== side)) return 0
  const at = distance % track.length
  const target = Math.max(at, field[0]) + ahead
  if (at < field[0] - 16 || target >= field[1]) return 0
  return shortWidth(field[0], field[1], target)
}

/** Metres outside the ordinary driving limit. Callers opt in on openSides. */
export function extraRoom(track: Track, distance: number, side: -1 | 1): number {
  const data = profile(track)
  if (!data || !Number.isFinite(distance)) return 0
  const station = distance % track.length
  const d = station < 0 ? station + track.length : station
  const field = data[2]
  if (field && d > field[0] && d < field[1] && (field[2] === 0 || field[2] === side))
    return shortWidth(field[0], field[1], d)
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

/** Unsigned distance from the centreline to the outer edge of the car. */
export function vergeEdge(track: Track, distance: number, side: -1 | 1) {
  const shoulder = track.width * .5 + 1.19
  return shoulder + (airstrip.width * .5 - shoulder) * runwayFraction(track, distance) + extraRoom(track, distance, side)
}
