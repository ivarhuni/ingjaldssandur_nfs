import { Vector3 } from 'three'
import type { Look } from './shepherd-camera'
import type { Spot } from './shepherd-land'

// The drone's own picture of a narrow place: from high above, with the way through
// pointing up, eighty animals are one stream. The pedal and the wheel do what they
// always do, and because the way points up the picture, left is left.

/** A narrow place: its mouth, and the way through it. */
export interface Narrow extends Spot { dx: number; dz: number }
/** Metres over the ground, how far the lens leans the way through, its field of view, and half of that. */
const up = 26, lean = 18 * Math.PI / 180, fov = 40, half = fov / 2 * Math.PI / 180
/** Metres along the way from under the lens to the lower and to the upper edge of the picture. */
export const lower = up * Math.tan(lean - half), upper = up * Math.tan(lean + half)
/** Seconds up, seconds down, the longest it stays, and how far off the way the quad may look when it begins. */
export const rise = 2.6, fall = 2.2, longest = 18, astray = 40 * Math.PI / 180

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))

export class SkySight {
  /** The place it is over, and none while the lens of the quad has the picture. */
  place?: Narrow
  /** 0 the picture of play, 1 this one; and whether it is going up. */
  share = 0
  rising = false
  /** Seconds since it came on. */
  time = 0
  /** Where the lens stands, metres along the way from the mouth, and to its right. */
  along = 0
  across = 0

  get on() { return this.rising || this.share > 0 }
  /** Begins to rise. from: where the lower edge of the picture is to lie, along the way. */
  begin(place: Narrow, from: number) {
    this.place = place; this.rising = true; this.time = 0
    this.along = from - lower; this.across = 0
  }
  end() { this.rising = false }
  /** At once, for a new start. */
  clear() { this.rising = false; this.share = this.time = 0; this.place = undefined }

  /** bottom: where the lower edge should lie, along the way; side: what should be in the middle, to the right of the way. */
  update(dt: number, bottom: number, side = 0) {
    if (!this.place) return
    this.time += dt
    if (this.time > longest) this.rising = false
    this.share = clamp(this.share + (this.rising ? dt / rise : -dt / fall))
    if (!this.share && !this.rising) { this.place = undefined; return }
    // It drifts along as a drone does, and never hurries.
    const go = (now: number, to: number, fast: number) => now + clamp((to - now) * 1.1, -fast, fast) * dt
    this.along = go(this.along, bottom - lower, 3.4)
    this.across = go(this.across, side, 1.6)
  }
  /** Whether the quad looks through it, more or less. yaw is clockwise from north. */
  static faces({ dx, dz }: Narrow, yaw: number) { return Math.sin(yaw) * dx - Math.cos(yaw) * dz > Math.cos(astray) }

  /** The picture itself. */
  look(out: Look, ground: (x: number, z: number) => number) {
    const { place, along, across } = this
    if (!place) return out
    const { dx, dz } = place, x = place.x + dx * along - dz * across, z = place.z + dz * along + dx * across, y = ground(place.x, place.z)
    out.eye.set(x, y + up, z)
    out.aim.copy(out.eye).add(way.set(dx * Math.sin(lean), -Math.cos(lean), dz * Math.sin(lean)).multiplyScalar(up / Math.cos(lean)))
    out.fov = fov
    return out
  }
}
const way = new Vector3()
