import { treadHeight } from './open-contact'
import { springsFor } from './sprung-body'
import type { Racer, Track, TrackFrame } from './types'

// The up and down of a car beside the road, on the tick of the race. Its weight
// rides one spring over the ground that is drawn there. A short bump goes into
// the spring; where the ground falls away faster than the car can, the wheels
// leave it and the car flies. Solo, split, LAN and bots run the same few lines.

/** Arcade gravity, m/s². */
export const pull = 14
/** Fastest a slope alone throws a car, m/s. */
const fastest = 9.6
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

export interface Afloat {
  /** World height of the car's feet when it rides at rest, undefined on the road. */
  stand?: number
  /** Metres between the hanging wheels and the ground, 0 while they touch. */
  air: number
  /** m/s² the ground throws the body up (+) or lets it drop, for its springs. */
  heave: number
  /** Metres the ground climbs for each metre to the right and for each metre ahead. */
  tilt: number
  climb: number
}

export class RoughBody {
  private y = 0
  private v = 0
  private ground = 0
  private rise = 0
  private low = 0
  private live = false
  private rest = 9
  /** Seconds in the air so far, 0 on the ground. */
  aloft = 0
  /** Seconds and m/s down of the last landing, in the tick it happens. */
  landed = 0
  slam = 0
  private kicked = 0

  reset(r?: Afloat) {
    this.live = false
    this.rest = 9
    this.aloft = this.landed = this.slam = this.kicked = 0
    if (r) { r.air = r.heave = r.tilt = r.climb = 0; r.stand = undefined }
  }

  /** Thrown up by something: a trampoline, the edge of the road. m/s. */
  throw(up: number) { this.kicked = Math.max(this.kicked, up) }

  /** `out`: how far off the road, 0 to 1. On the road this only finishes a flight. */
  step(dt: number, track: Track, frame: TrackFrame, r: Racer & Afloat & { sideSpeed: number }, out: number) {
    this.landed = this.slam = 0
    if (!out && !this.aloft && !this.kicked && (this.rest += dt) > .25) { if (this.live) this.reset(r); return }
    if (out || this.kicked) this.rest = 0
    // Nose and tail, and both sides, along the way the car is really going.
    const v = Math.max(1, r.speed), s = clamp(r.sideSpeed / v, -.8, .8), c = Math.sqrt(1 - s * s)
    const nose = treadHeight(track, frame, r, c, s, 0, 1.35), tail = treadHeight(track, frame, r, c, s, 0, -1.25)
    const left = treadHeight(track, frame, r, 1, 0, -1.3, 0), right = treadHeight(track, frame, r, 1, 0, 1.3, 0)
    const base = frame.position.y, g = base + (nose + tail) * .5
    const w = 2 * Math.PI * springsFor(r.car.id).heave[0], tractor = r.car.id.startsWith('massey'), bump = tractor ? .1 : .14, droop = pull / (w * w)
    if (!this.live) {
      this.live = true
      this.y = this.low = this.ground = g
      this.v = this.rise = 0
      this.aloft = 0
    }
    const climbing = clamp((g - this.ground) / dt, -30, 30)
    const before = this.rise
    this.rise += (climbing - this.rise) * -Math.expm1(-60 * dt)
    this.ground = g
    // How much of a hill this has been. A small bump throws a car a little and a
    // ramp throws it far, whatever the speed: nobody is flung over the hill by a mole.
    this.low = Math.min(g, this.low + (g - this.low) * -Math.expm1(-1.6 * dt))
    const hill = g - this.low, most = Math.min(fastest, Math.sqrt(2 * pull * hill * (.45 + 1.75 * smooth(.7, 1.6, hill))) + .35)
    if (this.kicked) { this.v = Math.max(this.v, this.kicked); this.y = Math.max(this.y, g + droop); this.kicked = 0 }
    let u = this.y - g
    const hanging = u >= droop, up = Math.min(this.rise, most)
    const a = hanging ? -pull : Math.max(-pull, -w * w * u - 2 * (tractor ? .26 : .5) * w * (this.v - up))
    this.v += a * dt
    this.y += this.v * dt
    u = this.y - g
    const was = this.aloft
    if (u < droop) {
      if (was > .06) {
        this.landed = was
        this.slam = Math.max(0, this.rise - this.v)
      }
      this.aloft = 0
      if (u < -bump) {
        // The stop. A tractor bounces on its tyres, a car sits down.
        this.y = g - bump
        const hit = up - this.v
        if (hit > 0) this.v = up + (tractor ? .42 : .14) * Math.min(6, hit)
      }
    } else this.aloft += dt
    r.stand = this.y
    r.air = Math.max(0, u - droop)
    r.climb = this.aloft ? this.v : 0
    r.heave = this.aloft ? 0 : clamp(-(this.rise - before) / dt, -34, 34)
    const lean = clamp((right - left) / 2.6, -.6, .6)
    r.tilt += (lean - r.tilt) * -Math.expm1(-14 * dt)
  }
}
