import * as T from 'three'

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
