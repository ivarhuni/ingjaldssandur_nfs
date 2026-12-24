import type { Object3D } from 'three'
import { extraSpan, type TrickMark } from './race-tricks'

// How a car turns in the air. A pure function of the distance between the
// press and the way out, so slow motion, a replay and a ghost all agree, and
// every pose ends exactly on its wheels.

export interface TrickFrame { lift: number, yaw: number, roll: number, pitch: number }
const tau = 2 * Math.PI
const soft = (t: number) => t * t * t * (t * (6 * t - 15) + 10)

/** Peak metres above the deck, whole turns, by grade. */
export const trickLift = [.7, 1.9, 2.5, 3.3] as const
/** In the helix the car lets go of the road upside down and falls through the middle until the road comes round to catch it. */
const helixDrop = [.7, 2.6, 4.6, 7.2] as const
export const trickTurns = [0, 1, 2, 3] as const

export function trickPose(mark: TrickMark, distance: number, out: TrickFrame): TrickFrame {
  out.lift = out.yaw = out.roll = out.pitch = 0
  const u = (distance - mark.from) / (mark.to - mark.from)
  if (!(u > 0) || u >= 1) return out
  const { grade, side, flair } = mark, turn = soft(u), arc = 4 * u * (1 - u)
  out.lift = (mark.style === 'helix' ? helixDrop : trickLift)[grade] * arc
  if (!grade) {
    // Nobody who misses comes to harm: he skids round once and looks surprised.
    out.yaw = side * tau * turn
    out.roll = .3 * Math.sin(u * 5 * Math.PI) * arc
    return out
  }
  switch (mark.style) {
    case 'helix':
      out.roll = -side * tau * trickTurns[grade] * turn
      out.pitch = .22 * Math.sin(tau * u)
      if (flair === 1) out.yaw = side * .5 * Math.sin(tau * u) * arc
      break
    case 'whale':
      out.pitch = tau * (grade > 1 ? 2 : 1) * turn
      if (grade === 3 || flair === 2) out.roll = side * tau * turn
      break
    case 'cod': {
      // The salmon: up on its tail, three strokes with it, and over.
      const strokes = 2.5 + .5 * flair
      out.yaw = side * (.55 + .12 * grade) * Math.sin(strokes * tau * u) * Math.min(1, 5 * u, 5 * (1 - u))
      out.roll = .35 * Math.cos(strokes * tau * u) * arc + side * tau * (grade - 1) * turn
      out.pitch = .5 * Math.cos(Math.PI * u) * Math.min(1, 6 * u, 6 * (1 - u))
    }
  }
  if (mark.extra) {
    const more = (distance - mark.last!) / extraSpan
    if (more > 0 && more < 1) {
      if (mark.style === 'whale') out.pitch += tau * soft(more)
      else out.roll += (mark.style === 'helix' ? -side : side) * tau * soft(more)
    }
  }
  return out
}

const rising: TrickFrame = { lift: 0, yaw: 0, roll: 0, pitch: 0 }
/** Metres a car is over its road because of the trick, for the lens. */
export const trickRise = (mark: TrickMark | null | undefined, distance: number) => mark ? trickPose(mark, distance, rising).lift : 0

const frame: TrickFrame = { lift: 0, yaw: 0, roll: 0, pitch: 0 }
/** Turns a model about its middle, over the deck it was put on. True while it is in the air. */
export function applyTrick(root: Object3D, mark: TrickMark | null | undefined, distance: number, tall: boolean) {
  if (!mark) return false
  trickPose(mark, distance, frame)
  if (!frame.lift && !frame.yaw && !frame.roll && !frame.pitch) return false
  const centre = tall ? 1.25 : .72
  root.translateY(frame.lift + centre)
  if (frame.yaw) root.rotateY(frame.yaw)
  if (frame.pitch) root.rotateX(frame.pitch)
  if (frame.roll) root.rotateZ(frame.roll)
  root.translateY(-centre)
  return true
}
