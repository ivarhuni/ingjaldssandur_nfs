import * as T from 'three'
import { clamp, curveAt, ease, part, partAt, smooth, spotAt, type PartId, type Trail } from './trail'
import type { Trials } from './trials'

// The lens keeps close to the cake: it is the one they are all looking after.
// Every part of the way has a place of its own to be seen from.

interface View { back: number, up: number, side: number, fov: number, ahead: number }
const views: Readonly<Record<PartId, View>> = {
  start: { back: 3.6, up: 1.75, side: .9, fov: 50, ahead: 4 },
  wall: { back: 3.9, up: 1.45, side: 1.75, fov: 52, ahead: 3.2 },
  bog: { back: 3.7, up: 1.65, side: -1.25, fov: 52, ahead: 3.4 },
  crag: { back: 4.3, up: 1.75, side: 1.9, fov: 54, ahead: 2.2 },
  snow: { back: 4.1, up: 1.95, side: -1.5, fov: 54, ahead: 3.6 },
  rim: { back: 4.4, up: 1.8, side: -1.9, fov: 58, ahead: 4.6 },
  scree: { back: 4.6, up: 1.85, side: 1.2, fov: 62, ahead: 4.5 },
  rocks: { back: 3.9, up: 1.85, side: 1.6, fov: 54, ahead: 2.8 },
  heath: { back: 4.4, up: 1.55, side: -1.1, fov: 62, ahead: 4.5 },
  sand: { back: 4.5, up: 1.35, side: 1.3, fov: 68, ahead: 6 },
}
const spot = { x: 0, z: 0, fx: 0, fz: 0 }

export class Lens {
  readonly eye = new T.Vector3()
  readonly aim = new T.Vector3()
  fov = 55
  private readonly now: View = { ...views.start }
  private y = 0
  private look = 0
  private roll = 0
  private shake = 0
  private fresh = true
  constructor(private readonly trail: Trail) {}
  cut() { this.fresh = true }
  thud(hard: number) { this.shake = Math.max(this.shake, Math.min(1, hard / 9)) }

  update(dt: number, r: Trials, time: number) {
    const cut = this.fresh, { now, trail } = this, v = views[partAt(r.s + 2).id], go = (a: number, b: number, rate: number) => cut ? b : ease(a, b, rate, dt)
    this.fresh = false
    for (const k of ['back', 'up', 'side', 'fov', 'ahead'] as const) now[k] = go(now[k], v[k], 1.3)
    const fast = clamp((r.vs - 8) / 16), back = now.back + .8 * fast, side = now.side - curveAt(r.s + 4) * 30
    const s = r.s - back, lat = r.lat * .7 + side
    const ground = Math.max(trail.height(s, r.lat * .7), trail.skin(s, lat)) + trail.wave(s), want = Math.max(ground + .62, trail.height(s, r.lat * .5) * .35 + r.y * .65 + now.up)
    this.y = cut ? want : this.y + (want - this.y) * -Math.expm1(-(want > this.y ? 6 : 3.6) * dt)
    this.y = Math.max(this.y, ground + .5)
    spotAt(s, lat, spot)
    this.eye.set(spot.x, this.y, spot.z)
    const { ahead } = now
    spotAt(r.s + ahead, r.lat * .8, spot)
    const down = trail.floor(r.s + ahead) + trail.rise(r.s + ahead) + .7
    this.look = go(this.look, (r.y + 1.12) * .64 + down * .36, 8)
    this.aim.set(spot.x, this.look, spot.z)
    this.roll = go(this.roll, r.lean, 4)
    this.shake = ease(this.shake, 0, 6, dt)
    if (this.shake > .01) this.eye.y += Math.sin(time * 58) * .07 * this.shake
    this.fov = go(this.fov, now.fov + 8 * fast, 3)
  }
}
void part; void smooth
