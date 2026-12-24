import * as T from 'three'
import { isTractor } from './cars'
import { openGround, treadHeight } from './open-contact'
import { pull } from './rough-body'
import type { SeatRough } from './rough-run'
import type { BodyLoad } from './sprung-body'
import type { Racer, Track, TrackFrame, VehicleModel } from './types'

// How a machine stands on the heath, for the picture: the wheels hammer over
// every mound, the body rides above them and tips slowly, and in the air it
// keeps the attitude it left the ground with and brings its nose down to land.

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

const ways = [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1)] as const
const turn = new T.Quaternion(), about = new T.Vector3(), moved = new T.Vector3()

export class HeathStand {
  private pitch = 0
  private roll = 0
  private pitching = 0
  private rolling = 0
  private live = false
  /** The turn of this flight: over its tail, round like a top, over its side. */
  private somersault?: T.Vector3

  reset() { this.live = false; this.somersault = undefined }

  /**
   * Places the car, already set on the plane of the road and turned, on the open ground. False on the road.
   * calm: no turns in the air, for whoever sits inside.
   */
  pose(dt: number, car: VehicleModel, track: Track, frame: TrackFrame, r: Racer, load?: BodyLoad, calm = false) {
    if (r.stand === undefined) { this.reset(); return false }
    const { root, axles } = car, front = -(axles?.front ?? -1.3), rear = axles?.rear ?? 1.33
    const w = Math.max(.1, axles?.rearTyre?.x ?? .77), nose = isTractor(r.car) ? .84 : w
    const yaw = r.yaw + (r.attitude ?? 0), s = Math.sin(yaw), c = Math.cos(yaw)
    const fl = treadHeight(track, frame, r, c, s, -nose, front), fr = treadHeight(track, frame, r, c, s, nose, front)
    const rl = treadHeight(track, frame, r, c, s, -w, -rear), rr = treadHeight(track, frame, r, c, s, w, -rear)
    const pitch = Math.atan((fl + fr - rl - rr) * .5 / (front + rear)), roll = Math.atan((fr - fl + rr - rl) * .5 / (nose + w))
    const flying = (r.air ?? 0) > .04
    if (!this.live) { this.live = true; this.pitch = pitch; this.roll = roll; this.pitching = this.rolling = 0 }
    // A plane that turns quickly under quick wheels stays calm: two damped springs, slack in the air.
    const path = Math.atan2(r.climb ?? 0, Math.max(6, r.speed)) - Math.atan(frame.forward.y)
    const stiff = flying ? 3.2 : isTractor(r.car) ? 11 : 13, damp = flying ? 1.1 : isTractor(r.car) ? .5 : .75
    const wantP = flying ? clamp(path * .8, -.3, .34) : clamp(pitch, -.42, .42), wantR = flying ? roll * .5 : clamp(roll, -.42, .42)
    for (let left = Math.min(dt, .1); left > 1e-6;) {
      const h = Math.min(left, 1 / 120)
      this.pitching += ((wantP - this.pitch) * stiff * stiff - 2 * damp * stiff * this.pitching) * h
      this.rolling += ((wantR - this.roll) * stiff * stiff - 2 * damp * stiff * this.rolling) * h
      this.pitch += this.pitching * h; this.roll += this.rolling * h
      left -= h
    }
    root.position.y = r.stand + .013
    root.rotateX(this.pitch)
    root.rotateZ(this.roll)
    // Only a trampoline throws a car this high: one whole turn, done before it lands.
    const climb = r.climb ?? 0, thrown = Math.sqrt(climb * climb + 2 * pull * (r.air ?? 0))
    if (!flying || calm) this.somersault = undefined
    else if (thrown > 12 && climb > 7) this.somersault ??= ways[Math.floor(r.distance / 40) % 3]
    if (this.somersault) {
      const flown = clamp((.5 - .5 * climb / thrown - .05) / .83, 0, 1), middle = isTractor(r.car) ? 1.1 : .72
      turn.setFromAxisAngle(this.somersault, 2 * Math.PI * flown * flown * (3 - 2 * flown))
      about.set(0, middle, 0); moved.copy(about).applyQuaternion(turn)
      root.position.add(about.sub(moved).applyQuaternion(root.quaternion))
      root.quaternion.multiply(turn)
    }
    if (load && !flying) {
      const base = r.stand - frame.position.y, tp = Math.tan(this.pitch), tr = Math.tan(this.roll)
      const at = (h: number, x: number, z: number) => clamp(h - base - tp * z - tr * x, -.17, .15)
      load.wheels[0] = at(fl, -nose, front); load.wheels[1] = at(fr, nose, front)
      load.wheels[2] = at(rl, -w, -rear); load.wheels[3] = at(rr, w, -rear)
      load.lift = load.tip = 0
    }
    return true
  }
}

/** What he has earned out there is seen on the car itself: the exhaust spits, quicker and quicker, and roars before the leap home. */
export function spits(leap: number, time: number) {
  if (leap < .15) return false
  const rate = 1.5 + 6.5 * leap * leap
  return time * rate % 1 < (.04 + .06 * leap) * rate
}

/** The lens over the heath: it follows the lie of the land, never each mound, and hears of a hop a moment late. */
export class HeathLens {
  private y = 0
  private v = 0
  private grade = 0
  private last = 0
  private live = false
  private heard = -1
  /** 0 on the road, 1 out in the heath. */
  share = 0

  reset() { this.live = false; this.share = 0; this.heard = -1 }

  /** How hard this car has just come down, 0 to 1, in the one frame it does. All of a leap home is held for this moment. */
  landing(seat: SeatRough | undefined) {
    if (!seat || seat.landed === this.heard) return 0
    const first = seat.landed < this.heard || seat.landed < 0
    this.heard = seat.landed
    return first ? 0 : clamp(.12 + .055 * seat.slam + .2 * seat.aloft + (seat.burst ? .25 + .4 * seat.burst : 0), 0, 1)
  }

  /** here is the point under the car on the plane of the road, f the way ahead. Both are moved. */
  follow(dt: number, track: Track, r: Racer, here: { x: number, y: number, z: number }, f: { x: number, y: number, z: number, normalize(): unknown }) {
    this.share += ((r.heath ?? 0) - this.share) * -Math.expm1(-3.2 * dt)
    if (r.stand === undefined) { this.live = false; return false }
    const g = r.stand - (r.air ?? 0)
    const at = (d: number) => openGround(track, r.distance + d, r.lateral, here.x + f.x * d, here.z + f.z * d, here.y + f.y * d)
    const grade = clamp((at(9) + at(6) - at(-7) - at(-4)) / 26, -.3, .3)
    if (!this.live) { this.live = true; this.y = g; this.v = 0; this.last = g; this.grade = f.y }
    if (dt > 0) {
      const rate = clamp((g - this.last) / dt, -14, 14)
      this.last = g
      const w = 7.5
      for (let left = Math.min(dt, .1); left > 1e-6;) {
        const h = Math.min(left, 1 / 120)
        this.v += (w * w * (g - this.y) + 1.7 * w * (rate - this.v)) * h
        this.y += this.v * h
        left -= h
      }
      this.y = clamp(this.y, g - .9, g + .9)
      this.grade += (grade - this.grade) * -Math.expm1(-4.5 * dt)
    }
    here.y = this.y
    f.y = this.grade
    f.normalize()
    return true
  }
}
