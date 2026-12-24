import * as T from 'three'
import { hasTallCab } from '../cars'
import type { Car } from '../types'

// What a camera team knows: where to stand so that hills stay out of the
// picture, how to let go of a shot gently, and how a hand shakes.

export const ease = (a: number, b: number, x: number) => T.MathUtils.smootherstep(x, a, b)
export const mix = T.MathUtils.lerp

/** A place for the lens: where it stands, what it looks at. */
export type Pose = { eye: T.Vector3, target: T.Vector3, fov: number, roll: number }
export const makePose = (): Pose => ({ eye: new T.Vector3(), target: new T.Vector3(), fov: 45, roll: 0 })

/** The lens frames its shot by height. A narrow picture opens it so the sides stay in. */
export const framed = (fov: number, aspect: number) =>
  T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(fov / 2)) * Math.max(1, 1.5 / aspect)))

export function put(cam: T.PerspectiveCamera, { eye, target, fov, roll }: Pose) {
  cam.position.copy(eye)
  cam.lookAt(target)
  if (roll) cam.rotateZ(roll)
  cam.fov = framed(fov, cam.aspect)
}

/** Slow, soft wandering, -1 to 1: a hand, or the wind round a drone. */
export const sway = (t: number, lane: number) =>
  .6 * Math.sin(t * .83 + lane * 2.1) + .3 * Math.sin(t * 1.87 + lane * 4.7) + .1 * Math.sin(t * 4.1 + lane * 7.3)

export type Height = (x: number, z: number) => number

/** The share of these points a lens sees past the hills. */
export function seen(eye: T.Vector3, points: readonly T.Vector3[], height: Height, steps = 14) {
  let clear = 0
  for (const p of points) {
    let open = true
    for (let i = 1; i < steps && open; i++) {
      const u = i / steps, x = mix(eye.x, p.x, u), z = mix(eye.z, p.z, u)
      open = height(x, z) < mix(eye.y, p.y + 3, u) + .5
    }
    if (open) clear++
  }
  return clear / Math.max(1, points.length)
}

/** Through every point, at even time. */
export function through(points: readonly T.Vector3[], u: number, out: T.Vector3) {
  const n = points.length - 1, at = T.MathUtils.clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(at)), f = at - i
  const p = (k: number) => points[T.MathUtils.clamp(k, 0, n)]
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)]
  for (const axis of ['x', 'y', 'z'] as const) {
    const v0 = (c[axis] - a[axis]) * .5, v1 = (d[axis] - b[axis]) * .5
    out[axis] = (2 * (b[axis] - c[axis]) + v0 + v1) * f ** 3 + (-3 * (b[axis] - c[axis]) - 2 * v0 - v1) * f * f + v0 * f + b[axis]
  }
  return out
}

/** Holds a cut until the song's next beat, when that is close enough. */
export class Cutter {
  /** How long a shot may wait for a beat. */
  static readonly patience = .42
  private last?: number
  constructor(private readonly beat?: () => number | undefined) {}
  /** Seconds in the shot, and how long it was meant to be. */
  due(seconds: number, planned: number) {
    const next = this.beat?.()
    const struck = next !== undefined && this.last !== undefined && next > this.last + .05
    this.last = next
    if (seconds < planned) return false
    return next === undefined || struck || next > Cutter.patience || seconds >= planned + Cutter.patience
  }
}

/** As much of a machine as a lens needs to hold the whole of it. */
export type Machine = { readonly halfWidth: number, readonly halfLength: number, readonly car: Car }
const ahead = new T.Vector3(), right = new T.Vector3(), above = new T.Vector3(), corner = new T.Vector3()
const high = (r: Machine) => hasTallCab(r.car) ? 3 : 1.5
/** How wide a lens must open to hold the whole machine. All seen from the machine: x to its right, z to its tail. */
export function openFor(r: Machine, aspect: number, eye: T.Vector3, target: T.Vector3) {
  ahead.copy(target).sub(eye).normalize()
  right.set(-ahead.z, 0, ahead.x).normalize()
  above.crossVectors(right, ahead)
  let open = 0
  for (let k = 0; k < 8; k++) {
    corner.set(k & 1 ? r.halfWidth : -r.halfWidth, k & 2 ? high(r) : 0, k & 4 ? r.halfLength : -r.halfLength).sub(eye)
    const deep = corner.dot(ahead)
    // Air on every side, and more above and below: there are the bars of a film.
    open = Math.max(open, Math.abs(corner.dot(right)) / deep / aspect * 1.45, Math.abs(corner.dot(above)) / deep * 1.4)
  }
  return 2 * T.MathUtils.radToDeg(Math.atan(open))
}

/** Metres from the side of a machine that rolls out to the lens beside it, and from the side of a tall one. */
export const besides = { low: 3, tall: 4.6 } as const
// Half a picture is narrow: there the lens stands further off instead of opening wide.
const off = (r: Machine, aspect: number) => besides[hasTallCab(r.car) ? 'tall' : 'low'] * T.MathUtils.clamp(1.42 / aspect, 1, 1.6)
/** The lens runs along beside the tail and draws level with it: u from 0 to 1. Returns how wide it opens. */
export function beside(r: Machine, side: number, u: number, aspect: number, eye: T.Vector3, target: T.Vector3) {
  const tall = hasTallCab(r.car), w = r.halfWidth, l = r.halfLength
  eye.set(side * (w + off(r, aspect)), tall ? 1.3 : .95, l + .5 - 1.4 * u)
  // The middle between its tail and its nose, as this lens sees them.
  const back = l - eye.z, tail = Math.atan2(back, Math.abs(eye.x) + (back > 0 ? -w : w)), front = Math.atan2(-l - eye.z, Math.abs(eye.x) - w), mid = (tail + front) / 2
  target.set(eye.x - side * Math.cos(mid) * 6, high(r) * .5, eye.z + Math.sin(mid) * 6)
  return openFor(r, aspect, eye, target)
}

/** Seconds the lens rolls along with whoever is home before the other one. Then it walks round him. */
export const rolls = 2.4
/** His own film in his own half of the picture, for as long as he waits. Returns how wide it opens. */
export function homeFilm(r: Machine, side: number, seconds: number, aspect: number, eye: T.Vector3, target: T.Vector3) {
  const open = beside(r, side, ease(0, rolls, seconds), aspect, eye, target)
  if (seconds <= rolls) return open
  const on = seconds - rolls, into = ease(0, 1.6, on), from = Math.atan2(eye.x, eye.z), far = Math.hypot(eye.x, eye.z)
  const way = from + side * .3 * (on < 1.6 ? on * on / 3.2 : on - .8), reach = mix(far, Math.hypot(r.halfWidth, r.halfLength) + off(r, aspect), into)
  eye.set(Math.sin(way) * reach, eye.y + .5 * into, Math.cos(way) * reach)
  target.lerp(corner.set(0, high(r) * .5, 0), into)
  return mix(open, openFor(r, aspect, eye, target), into)
}
