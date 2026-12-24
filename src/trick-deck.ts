import { MathUtils, Vector3 } from 'three'
import { codSize, jumpArc, makeJumpPose } from './race-jumps'
import type { PieceSpec } from './set-piece'
import { makeTrackFrame } from './tracks'
import type { Track, TrackFrame } from './types'

// The roads of the great places, as pure functions of the station. The base
// road stays the simulation; only the frame that is drawn moves. Every one
// begins and ends exactly on the road it left.

const tau = 2 * Math.PI
const smooth = (t: number) => { const x = MathUtils.clamp(t, 0, 1); return x * x * (3 - 2 * x) }

/** Half the width of the driven ribbon, as for the ring: every lane and the shoulder fit on it. */
export const trickHalf = (track: Pick<Track, 'width'>) => track.width / 2 + 2.5

// ——— The double helix ———
// The road climbs to an axis, turns once about it from end to end, and comes
// down. The two pipes that carry it run along its edges.
export const helix = { climb: .24, axis: 14 } as const
const eased = (q: number) => {
  const v = MathUtils.clamp(q, 0, 1), ease = .18, k = 2 * ease * (1 - ease)
  return v < ease ? v * v / k : v > 1 - ease ? 1 - (1 - v) * (1 - v) / k : (v - ease / 2) / (1 - ease)
}
/** Height of the middle of the ribbon and how far it has turned, at a share of the span. */
export function helixAt(u: number) {
  const { climb, axis } = helix, x = Math.min(u, 1 - u)
  return { high: axis * smooth(x / climb), turn: tau * eased((u - climb) / (1 - 2 * climb)) }
}
const road = makeTrackFrame(), up = new Vector3(), ahead = new Vector3(), behind = new Vector3(), side = new Vector3()

function helixPoint(track: Track, spec: PieceSpec, d: number, lane: number, point: Vector3, right?: Vector3) {
  const { high, turn } = helixAt((d - spec.start) / spec.span)
  track.at(d, road)
  up.crossVectors(road.right, road.forward).normalize()
  side.copy(road.right).multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn))
  point.copy(road.position).addScaledVector(up, high).addScaledVector(side, lane)
  right?.copy(side)
}

export function poseHelix(track: Track, spec: PieceSpec, d: number, lane: number, frame: TrackFrame) {
  const end = spec.start + spec.span
  if (d <= spec.start + 1e-9 || d >= end - 1e-9) return
  helixPoint(track, spec, Math.min(end, d + .1), lane, ahead)
  helixPoint(track, spec, Math.max(spec.start, d - .1), lane, behind)
  helixPoint(track, spec, d, 0, frame.position, frame.right)
  frame.forward.subVectors(ahead, behind)
  frame.forward.addScaledVector(frame.right, -frame.right.dot(frame.forward)).normalize()
}

// ——— The cod ———
// A leap from the old bridge, in through the mouth and down the gullet.
export const cod = { mouth: .53, out: .885 } as const
const air = makeJumpPose()
/** Metres of the flight above the road. */
export function codLift(spec: PieceSpec, along: number) {
  jumpArc(MathUtils.clamp(along, 0, spec.span), spec.span, 0, air, undefined, 0, codSize(spec))
  return air.lift
}

// ——— The lens ———
// It rides behind the car on the road the car is on, upside down with it, as on
// a roller coaster. eye and target are blended from the caller's chase and back;
// the way up is written into `above`, for the caller's camera to look with.
const deck = makeTrackFrame(), normal = new Vector3(), vantage = new Vector3(), focus = new Vector3()
export type DeckPose = (d: number, lane: number, frame: TrackFrame) => void

export function rideDeck(track: Track, spec: PieceSpec, d: number, lateral: number, pose: DeckPose,
                         eye: Vector3, target: Vector3, above: Vector3, rise = 0, back = 8.6, high = 3.5) {
  const along = d - spec.start, weight = smooth(Math.min(along, spec.span - along) / 14)
  if (!(weight > 0)) { above.set(0, 1, 0); return 0 }
  const lane = lateral * .82
  const place = (at: number, h: number, out: Vector3) => {
    track.at(at, deck)
    if (at > spec.start && at < spec.start + spec.span) pose(at, lane, deck)
    normal.crossVectors(deck.right, deck.forward).normalize()
    return out.copy(deck.position).addScaledVector(deck.right, lane).addScaledVector(normal, h)
  }
  // The way up is that of the road just behind the car, so the turn is led by the car.
  place(d - 2.5, 0, focus)
  above.set(0, 1, 0).lerp(normal, weight).normalize()
  place(d - back - .35 * rise, high + .5 * rise, vantage)
  place(d + 7, .9 + .72 * rise, focus)
  eye.lerp(vantage, weight)
  target.lerp(focus, weight)
  return weight
}
