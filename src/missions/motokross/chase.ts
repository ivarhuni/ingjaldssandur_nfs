import * as T from 'three'
import { curveAt, spotAt, tunnel, type Pit } from './course'
import type { Ride } from './ride'

// The lens behind the bike. It keeps to the track, stays low while they fly so
// that the ground they are coming down on is in the picture, and swings to the
// outside of a bend, where grandson and grandfather are both seen.

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * -Math.expm1(-rate * dt)
const spot = { x: 0, z: 0, fx: 0, fz: 0 }

export class Chase {
  readonly eye = new T.Vector3()
  readonly aim = new T.Vector3()
  fov = 62
  private y = 0
  private look = 0
  private side = 1.1
  private back = 5.2
  private lift = 1.8
  private fast = 0
  private fresh = true
  private shake = 0
  constructor(private readonly pit: Pit) {}
  /** 0 to 1: beside them in the air, where a trick is seen best. */
  private beside = 0
  private hand = 1
  /** 0 behind them, 1 round to the front: the heroes are cheered. */
  round = 0
  private turned = 0
  cut() { this.fresh = true; this.beside = this.turned = 0 }
  thud(hard: number) { this.shake = Math.max(this.shake, Math.min(1, hard / 12)) }

  update(dt: number, r: Ride, time: number) {
    const now = this.fresh
    this.fresh = false
    const go = (from: number, to: number, rate: number) => now ? to : ease(from, to, rate, dt)
    this.fast = go(this.fast, clamp(r.vs / 24), 2.5)
    const flying = r.air ? clamp(r.airTime * 2) * clamp((r.high - .6) / 2) : 0
    this.back = go(this.back, 4.7 + 1.5 * this.fast + 1.7 * flying, 3)
    this.side = go(this.side, clamp(-curveAt(r.s + 3) * 26, -2.0, 2.0) + (r.lat > 1.5 ? -1.0 : 1.0), 1.8)
    const s = r.s - this.back, lat = clamp(r.lat * .86 + this.side, -5.6, 5.6)
    const ground = this.pit.floor(s) * .5 + this.pit.height(s, lat) * .5
    // Half of what the rider climbs, not more: the landing stays in sight.
    // Under the tyres it ducks, so that none of them hangs into the picture.
    const duck = s > tunnel[0] - 5 && s < tunnel[1] + .6 ? .45 : 0
    this.lift = go(this.lift, 1.75 + .35 * this.fast - duck, 3)
    const want = Math.max(this.pit.height(s, lat) + .75, ground + this.lift, r.y + .55 - .15 * flying - duck)
    this.y = now ? want : this.y + (want - this.y) * -Math.expm1(-(want > this.y ? 7.5 : 4.2) * dt)
    this.y = Math.max(this.y, this.pit.height(s, lat) + .6)
    spotAt(s, lat, spot)
    this.eye.set(spot.x, this.y, spot.z)
    const ahead = 4.5 + 4 * this.fast
    spotAt(r.s + ahead, r.lat * .7, spot)
    const down = this.pit.floor(r.s + ahead) + .9
    this.look = go(this.look, (r.y + 1.0) * (.62 - .12 * flying) + down * (.38 + .12 * flying), 9)
    this.aim.set(spot.x, this.look, spot.z)
    // A big trick: the lens floats out to the side and lets the riders come into the middle.
    const show = r.air && r.trick && r.toGround > .42 && r.trick.id !== 'wave' && r.trick.id !== 'hat' ? 1 : 0
    if (show && this.beside < .05) this.hand = r.lat > 0 ? -1 : 1
    this.beside = go(this.beside, show, show ? 4.2 : 5.5)
    if (this.beside > .005) {
      const k = this.beside * this.beside * (3 - 2 * this.beside)
      spotAt(r.s - 2.6, r.lat + this.hand * 4.4, spot)
      this.eye.x += (spot.x - this.eye.x) * k; this.eye.z += (spot.z - this.eye.z) * k
      this.eye.y += (Math.max(r.y + .15, this.pit.height(r.s - 2.6, clamp(r.lat + this.hand * 4.4, -7, 7)) + .8) - this.eye.y) * k * .8
      spotAt(r.s + .9, r.lat, spot)
      this.aim.x += (spot.x - this.aim.x) * k * .92; this.aim.z += (spot.z - this.aim.z) * k * .92; this.aim.y += (r.y + .75 - this.aim.y) * k * .92
    }
    this.turned = go(this.turned, this.round, 1.5)
    if (this.turned > .004) {
      const k = this.turned * this.turned * (3 - 2 * this.turned), a = Math.PI * (.12 + .74 * k) + .16 * Math.sin(time * .5), far = 4.4
      spotAt(r.s, r.lat, spot)
      const fx = spot.fx, fz = spot.fz, x = spot.x - fx * Math.cos(a) * far - fz * Math.sin(a) * far, z = spot.z - fz * Math.cos(a) * far + fx * Math.sin(a) * far
      this.eye.x += (x - this.eye.x) * k; this.eye.z += (z - this.eye.z) * k; this.eye.y += (Math.max(r.y + .95, this.pit.ground(this.eye.x, this.eye.z) + .5) - this.eye.y) * k
      this.aim.x += (spot.x - this.aim.x) * k; this.aim.z += (spot.z - this.aim.z) * k; this.aim.y += (r.y + 1.22 - this.aim.y) * k
    }
    this.shake = ease(this.shake, 0, 6, dt)
    if (this.shake > .01) this.eye.y += Math.sin(time * 61) * .10 * this.shake
    this.fov = go(this.fov, 60 + 12 * this.fast + (r.burn ? 9 : 0) - 14 * this.beside - 22 * this.round, 3)
  }
}
