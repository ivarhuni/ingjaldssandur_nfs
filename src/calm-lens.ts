import * as T from 'three'

// A lens that stands still and goes to the next place in one slow move, and round
// what stands in its way.

export interface Sight { readonly eye: T.Vector3, readonly aim: T.Vector3, readonly fov: number }
const soft = (u: number) => u * u * u * (u * (6 * u - 15) + 10)

export class CalmLens {
  readonly eye = new T.Vector3(); readonly aim = new T.Vector3()
  fov = 45
  private readonly from = { eye: new T.Vector3(), aim: new T.Vector3(), fov: 45 }
  /** The place its way bends towards, if it bends. */
  private round?: T.Vector3
  private t = 1; private seconds = 1
  constructor(private to: Sight, private readonly ground: (x: number, z: number) => number) { this.at(to) }
  get sight() { return this.to }
  /** 0 to 1: how far the move has come. */
  get there() { return this.t }
  /** At once. */
  at(to: Sight) { this.to = to; this.t = 1; this.eye.copy(to.eye); this.aim.copy(to.aim); this.fov = to.fov }
  /** round: a place its way bends towards, when something stands on the straight line. */
  go(to: Sight, seconds = 2.2, round?: T.Vector3) {
    if (to === this.to) return
    const { from } = this
    from.eye.copy(this.eye); from.aim.copy(this.aim); from.fov = this.fov
    this.to = to; this.t = 0; this.seconds = seconds; this.round = round
  }
  update(dt: number) {
    const { eye, aim, from, to } = this
    this.t = Math.min(1, this.t + dt / this.seconds)
    const k = soft(this.t)
    eye.lerpVectors(from.eye, to.eye, k)
    if (this.round) eye.addScaledVector(from.eye, -k * (1 - k)).addScaledVector(to.eye, -k * (1 - k)).addScaledVector(this.round, 2 * k * (1 - k))
    aim.lerpVectors(from.aim, to.aim, k); this.fov = from.fov + (to.fov - from.fov) * k
    if (k < 1) eye.y = Math.max(eye.y, this.ground(eye.x, eye.z) + 1.5)
    else { eye.copy(to.eye); aim.copy(to.aim); this.fov = to.fov }
  }
}
