import * as T from 'three'
import { parcels } from '../farm-parcels'
import { raceRows } from '../race-rows'
import { coursePieces } from '../set-piece-director'
import { makeTrackFrame } from '../tracks'
import type { Track } from '../types'
import { seen, type Height } from './camera-moves'

// Where the podium stands. On the road, because that is flat, and wherever the
// lap has the best view behind three cars: the church, the strand, a mountain.

/** The church by the sea, in the metres of this course. */
export function churchIn(track: Track, height: Height) {
  const at = parcels.find(([model]) => model === 'church')
  if (!at) return
  const x = (at[2] - track.lon) * 45400, z = (track.lat - at[1]) * 111500
  return new T.Vector3(x, height(x, z) + 4, z)
}

export type PodiumSpot = { station: number, centre: T.Vector3, /** The way the noses point, towards the lens. */ facing: T.Vector3, score: number, view: 'church' | 'sea' | 'mountain' }

export function podiumSpot(track: Track, height: Height, sun: T.Vector3): PodiumSpot {
  const frame = makeTrackFrame(), ahead = makeTrackFrame(), facing = new T.Vector3(), eye = new T.Vector3(), far = new T.Vector3()
  const church = churchIn(track, height), pieces = coursePieces(track), rows = raceRows(track), light = sun.clone().setY(0).normalize()
  const wrap = (d: number) => { const m = ((d % track.length) + track.length) % track.length; return Math.min(m, track.length - m) }
  let best: PodiumSpot | undefined
  for (let station = 60; station < track.length - 40; station += 14) {
    if (pieces.some(p => station > p.start - 34 && station < p.start + p.span + 34)) continue
    if (rows.some(r => wrap(r.distance - station) < 22)) continue
    track.at(station, frame)
    track.at(station + 16, ahead)
    if (Math.abs(frame.curvature) > .006 || Math.abs(frame.forward.y) > .035 || Math.abs(ahead.position.y - frame.position.y) > .7) continue
    const at = frame.position
    for (let k = 0; k < 20; k++) {
      const turn = k / 20 * Math.PI * 2
      facing.set(Math.sin(turn), 0, Math.cos(turn))
      eye.copy(at).addScaledVector(facing, 14)
      const under = height(eye.x, eye.z)
      // The lens stands beside the road, neither in a ditch nor inside a bank.
      if (under > at.y + 1.1 || under < at.y - 3.5) continue
      let score = 0, view: PodiumSpot['view'] = 'mountain'
      // The sun on their faces, a little from the side.
      score += 1.5 * (1 - Math.abs(facing.dot(light) - .62))
      const horizon = (reach: number) => {
        far.copy(at).addScaledVector(facing, -reach)
        return (height(far.x, far.z) - at.y - 2) / reach
      }
      const near = Math.max(horizon(25), horizon(45), horizon(80))
      if (near > .12) continue
      if (height(at.x - facing.x * 900, at.z - facing.z * 900) < 1 || height(at.x - facing.x * 450, at.z - facing.z * 450) < 1) {
        score += 1.1
        view = 'sea'
      }
      const peak = Math.max(horizon(500), horizon(900), horizon(1400), horizon(2000))
      if (peak > .07 && peak < .32) score += .9
      if (church) {
        far.copy(church).sub(at)
        const away = Math.hypot(far.x, far.z), beside = Math.abs(far.x * facing.z - far.z * facing.x), behind = -(far.x * facing.x + far.z * facing.z)
        if (behind > 30 && away < 260 && beside / behind < .42 && beside / behind > .1 && seen(eye.setY(at.y + 2.4), [church], height) > 0) {
          score += 2.6 - away / 260
          view = 'church'
        }
      }
      score -= Math.min(station, track.length - station) / track.length * .3
      if (!best || score > best.score) best = { station, centre: at.clone(), facing: facing.clone(), score, view }
    }
  }
  if (best) return best
  track.at(70, frame)
  return { station: 70, centre: frame.position.clone(), facing: frame.right.clone().setY(0).normalize(), score: 0, view: 'mountain' }
}
