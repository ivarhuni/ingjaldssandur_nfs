import { runwayBlend } from './road-surface'
import type { Track } from './types'

// How rough the ground is, as the tyres, the body, the lens, the sound and the
// pad feel it. One function of the station and the place across the road, so
// every machine hops over the same stone at the same spot, lap after lap, in a
// replay and on the other computer. The simulation never reads it.

/** Metres of travel for one ripple, half its height in metres, and how far it differs from rut to rut. */
type Ripple = readonly [length:number, height:number, turn:number]
// What the tyre rides over. Small enough that the picture of the road still fits.
const stones: readonly Ripple[] = [[.62, .0034, 5.1], [1.37, .0042, 3.7], [2.9, .0051, 2.3], [6.1, .0062, 1.1]]
// Longer waves that only the springs feel. At 25 to 60 m/s they pass at one to three a second, where a car moves on its springs.
const waves: readonly Ripple[] = [[11.3, .0045, .9], [17.9, .0095, .53], [27.7, .0165, .31], [43.1, .0260, .19]]

const wrap = (d:number, length:number) => { const s = d % length; return s < 0 ? s + length : s }
const hash = (n:number, seed:number) => {
  let h = Math.imul(n ^ Math.imul(seed, 0x9e3779b1), 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  return ((h ^ h >>> 16) >>> 0) / 4294967296
}

/** 0 on a smooth runway, 1 on the gravel road, more in the grass beside it. */
export function roughness(track:Track, distance:number, lateral:number) {
  const strip = track.id === 'airport' ? runwayBlend(track, wrap(distance, track.length)) : 0
  const verge = Math.max(0, Math.min(1, (Math.abs(lateral) - track.width * .5 + .6) / 1.4)) * (1 - strip)
  return (track.id === 'airport' ? .2 : 1) * (1 - strip) + .12 * strip + 2.1 * verge
}

function sum(list:readonly Ripple[], track:Track, s:number, lateral:number) {
  let y = 0
  for (let i = 0; i < list.length; i++) {
    const [length, height, turn] = list[i]
    // A whole number of ripples a lap, so that the finish line is no step.
    const k = 2 * Math.PI * Math.round(track.length / length) / track.length
    y += height * Math.sin(k * s + turn * lateral + track.seed * (1.7 + i))
  }
  return y
}

/** Height of the ground under one tyre against the drawn road, in metres. */
export function tyreBump(track:Track, distance:number, lateral:number) {
  return sum(stones, track, wrap(distance, track.length), lateral) * roughness(track, distance, lateral)
}

/** How the long waves throw the body up (+) and down, in m/s², at a speed. side is half the track width: the two halves of the car ride different waves. */
export function roadHeave(track:Track, distance:number, lateral:number, speed:number, out:{lift:number, tip:number}, side = .77) {
  const s = wrap(distance, track.length), rough = roughness(track, distance, lateral), v2 = speed * speed
  let left = 0, right = 0
  for (let i = 0; i < waves.length; i++) {
    const [length, height, turn] = waves[i], k = 2 * Math.PI * Math.round(track.length / length) / track.length
    const push = height * k * k * v2, phase = k * s + track.seed * (2.3 + i)
    left += push * Math.sin(phase + turn * (lateral - side))
    right += push * Math.sin(phase + turn * (lateral + side))
  }
  const cap = 9 * Math.min(1.4, Math.max(.2, rough))
  left = cap * Math.tanh(left * rough / cap)
  right = cap * Math.tanh(right * rough / cap)
  const hit = roughSpot(track, s, speed) * Math.min(1.3, rough)
  out.lift = (left + right) * .5 + hit
  out.tip = (right - left) * .5
  return out
}

// Every hundred metres or so the road has a hump that everybody knows after a lap.
const every = 104
function roughSpot(track:Track, s:number, speed:number) {
  const cells = Math.max(1, Math.round(track.length / every)), size = track.length / cells
  const i = Math.floor(s / size) % cells
  if (hash(i, track.seed + 7) < .24) return 0
  const at = (i + .2 + .6 * hash(i, track.seed)) * size, long = 7 + 5 * hash(i, track.seed + 3)
  const u = (s - at) / long
  if (u <= -.5 || u >= .5) return 0
  // Second derivative of a raised cosine hump of 5 to 9 cm: up, down, up.
  const height = .05 + .04 * hash(i, track.seed + 5), k = 2 * Math.PI / long
  return Math.max(-26, Math.min(26, -.5 * height * k * k * Math.cos(2 * Math.PI * u) * speed * speed))
}
