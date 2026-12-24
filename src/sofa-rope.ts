import type { Racer } from './types'

// Two people on one sofa and one rope between their cars. When the one behind
// comes within reach the hook flies out, the rope goes tight, and whoever is
// in front helps the other one home: a pull up to him and a swing past. The
// one in front loses nothing and gets a push for the kindness.
export const rope = { from: 9, reach: 46, wait: .7, hold: 4.2, rest: 8, near: 7.5, pull: 10, over: 6, sling: 1, thanks: .6 } as const

// Nobody may be pulled by a rope he cannot see: on when the drawing of it is in.
export const ropes = { drawn: false }

interface Towed extends Racer { sideSpeed: number }

export class SofaRope {
  // 0 slack, up to 1 tight. The drawing and the sound read these.
  tight = 0
  // Index of the one being pulled, -1 when the hook hangs on its rack.
  tail = -1
  slings = 0
  private wait = 0
  private held = 0
  private rest = 6

  step(dt: number, cars: readonly [Towed, Towed], free: readonly [boolean, boolean], turbo: (index: number, seconds: number) => void) {
    this.rest = Math.max(0, this.rest - dt)
    const lead = cars[0].distance >= cars[1].distance ? 0 : 1, tail = 1 - lead
    const a = cars[lead], b = cars[tail], gap = a.distance - b.distance
    const racing = a.finished === null && b.finished === null && free[0] && free[1]
    if (this.tail < 0) {
      const reach = racing && !this.rest && gap > rope.from && gap < rope.reach && b.speed > 14
      this.wait = reach ? this.wait + dt : 0
      this.tight = Math.max(0, this.tight - dt * 4)
      if (this.wait > rope.wait) { this.tail = tail; this.held = this.wait = 0 }
      return
    }
    this.held += dt
    this.tight = Math.min(1, this.tight + dt * 3)
    const done = gap < rope.near && this.tail === tail
    if (!racing || this.tail !== tail || done || this.held > rope.hold || gap > rope.reach * 1.5) {
      if (done || this.held > rope.hold) { turbo(tail, rope.sling); turbo(lead, rope.thanks); this.slings++ }
      this.tail = -1
      this.rest = rope.rest
      return
    }
    const want = a.speed + rope.over
    if (b.speed < want) b.speed = Math.min(want, b.speed + rope.pull * this.tight * dt)
    b.sideSpeed += Math.max(-1.6, Math.min(1.6, (a.lateral - b.lateral) * .5)) * this.tight * dt
  }
}
