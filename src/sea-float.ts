import * as T from 'three'
import { seaPoint } from './sea-waves'
import type { Sea } from './sea-water'

// Whatever floats: a buoy, a barrel, a bottle, a seal's back. It rides the very
// surface one sees, leans with its slope, swings past the upright and settles,
// drifts with the wind and can be knocked about.

export interface FloatWays {
  /** Metres its middle stands over the water at rest. */
  ride: number
  /** How stiffly it follows the water, and how fast it calms down. */
  stiff: number, calm: number
  /** 1 lies on the water like a plate, 0 stands up like a buoy with a heavy foot. */
  flat: number
  /** How much of the water's own way it goes, and what pulls it back to its mooring, 1/s². */
  drift: number, moor: number
}
const point = seaPoint()
const axis = new T.Vector3(), lean = new T.Quaternion(), upright = new T.Vector3(0, 1, 0), slope = new T.Vector3()

export class Floater {
  x: number; z: number; y = 0
  vx = 0; vy = 0; vz = 0
  /** How it leans: the slope of its deck to the right and backwards, and how fast that changes. */
  tx = 0; tz = 0; wx = 0; wz = 0
  yaw = 0; spin = 0
  private started = false
  constructor(readonly homeX: number, readonly homeZ: number, readonly ways: FloatWays) { this.x = homeX; this.z = homeZ }

  /** A knock with a speed: it goes with it, heels over and turns. */
  knock(vx: number, vz: number, up = 0) {
    this.vx += vx; this.vz += vz; this.vy += up
    this.wx -= vx * .55; this.wz -= vz * .55
    this.spin += (vx * .3 - vz * .2)
  }

  step(sea: Sea, dt: number, t: number) {
    const w = this.ways, s = sea.read(this.x, this.z, t, point), want = s.y + w.ride
    if (!this.started) { this.started = true; this.y = want }
    const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n
    for (let i = 0; i < n; i++) {
      const wet = Math.min(1, Math.max(0, (want + .35 - this.y) / .35))
      this.vy += ((want - this.y) * w.stiff * wet - (this.vy - s.up) * w.calm * wet - 9.81 * (1 - wet)) * h
      this.y += this.vy * h
      this.vx += (((s.vx * w.drift - this.vx) * 1.1 * wet) + (this.homeX - this.x) * w.moor) * h
      this.vz += (((s.vz * w.drift - this.vz) * 1.1 * wet) + (this.homeZ - this.z) * w.moor) * h
      this.x += this.vx * h; this.z += this.vz * h
      const stiff = 9 + 14 * w.flat
      this.wx += ((-s.sx * (.35 + .65 * w.flat) - this.tx) * stiff - this.wx * (1.1 + 2.4 * w.flat)) * h
      this.wz += ((-s.sz * (.35 + .65 * w.flat) - this.tz) * stiff - this.wz * (1.1 + 2.4 * w.flat)) * h
      this.tx += this.wx * h; this.tz += this.wz * h
      this.spin *= Math.exp(-h * .9)
      this.yaw += this.spin * h
    }
    this.tx = Math.min(1.3, Math.max(-1.3, this.tx)); this.tz = Math.min(1.3, Math.max(-1.3, this.tz))
  }

  /** Its place and lean, for a model whose y is up. */
  pose(position: T.Vector3, turn: T.Quaternion) {
    position.set(this.x, this.y, this.z)
    slope.set(this.tx, 1, this.tz).normalize()
    turn.setFromUnitVectors(upright, slope).multiply(lean.setFromAxisAngle(axis.set(0, 1, 0), this.yaw))
  }
}
