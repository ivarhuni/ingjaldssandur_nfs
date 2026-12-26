import * as T from 'three'
import type { Sight } from './calm-lens'
import { bedRoom, Lorry } from './roadworks-lorry'
import { crown, halfRoad, roadTarget, rolled, stretch } from './roadworks-lay'
import { makeRoadMachine } from './roadworks-machines'
import { drumSight, tailSight } from './roadworks-sights'
import { roadAcross } from './roadworks-slide'
import { clamp, type Step, type Work, type Works } from './roadworks-works'

// The two that make it flat. The lorry lays an even band of gravel behind it, all
// along the new stretch, and behind the drum of the roller it is dark, flat and
// smooth.

const gravel = Float32Array.of(1, 0, 0, 0)
const soft = (k: number) => { const t = clamp(k); return t * t * (3 - 2 * t) }

/** A machine on the new stretch: it stands on the ground as it changes under it. */
class Rig {
  speed = 0; heading = 0; steer = 0
  readonly machine
  private readonly up = new T.Vector3(0, 1, 0); private readonly v = new T.Vector3(); private readonly lean = new T.Quaternion()
  private readonly spot = { x: 0, z: 0, heading: 0 }
  constructor(kind: 'wheeled' | 'hauler' | 'dozer' | 'roller', private readonly works: Works, readonly scale: number, private readonly track: number) {
    this.machine = makeRoadMachine(kind)
    const { root } = this.machine
    root.scale.setScalar(scale)
    works.ctx.root.add(root)
    works.above(root)
  }
  get root() { return this.machine.root }
  /** Ahead of its middle, metres. */
  ahead(d: number, side: number, into: T.Vector3) { const s = Math.sin(this.heading), c = Math.cos(this.heading), p = this.root.position; into.x = p.x + s * d + c * side; into.z = p.z - c * d + s * side; into.y = this.works.site.height(into.x, into.z); return into }
  /** There it is now, metres along the site and across it. turn: how far it looks to the right of the road. */
  put(u: number, v: number, turn: number, dt: number) {
    const { root, works } = this, p = works.on(u, v, this.spot)
    root.position.x = p.x; root.position.z = p.z
    if (!dt) root.position.y = works.site.height(root.position.x, root.position.z)
    this.heading = p.heading + turn
    this.stands(dt)
  }
  private stands(dt: number) {
    const { root, works: { site }, track, scale, v } = this, s = Math.sin(this.heading), c = Math.cos(this.heading), h = (a: number, b: number) => site.height(root.position.x + s * a + c * b, root.position.z - c * a + s * b), e = 1.35 * scale
    const fl = h(e, -track), fr = h(e, track), bl = h(-e, -track), br = h(-e, track), k = dt > 0 ? 1 - Math.exp(-dt * 7) : 1, rise = (fl + fr - bl - br) / (4 * e), bank = (fr + br - fl - bl) / (4 * track)
    root.position.y += ((fl + fr + bl + br) / 4 - root.position.y) * k
    this.up.lerp(v.set(-s * rise - c * bank, 1, c * rise - s * bank).normalize(), k).normalize()
    this.lean.setFromUnitVectors(v.set(0, 1, 0), this.up)
    root.quaternion.setFromAxisAngle(v.set(0, 1, 0), -this.heading).premultiply(this.lean)
  }
}
/** Metres a second it has now, on its way to so many. */
const towards = (now: number, want: number, dt: number) => now + clamp(want - now, -2.6 * dt, 1.4 * dt)

/** How far behind the lorry's middle the gravel comes down, metres. */
const tail = 4.1
/** Where it stands when it has gone on, beside the road. */
const parked = { u: 66, v: roadAcross + 5 } as const
/** Cubic metres on its bed at first. */
const heaped = bedRoom * 1.15
/** 0 to 1 along the road, never twice the same. */
const ragged = (u: number) => .5 + .22 * Math.sin(u * 1.7) + .17 * Math.sin(u * 4.3 + 1) + .11 * Math.sin(u * 9.1 + 2)
const lumps = (u: number, v: number) => { const s = Math.sin(Math.round(u * 5) * 12.9898 + Math.round(v * 5) * 78.233) * 43758.5453; return s - Math.floor(s) }

/** The lorry again, full of gravel: it drives slowly over the stretch with its bed raised, and lays it behind it in one even band. */
export class GravelStep implements Step {
  readonly lorry = new Lorry()
  /** Beside it, at the height of its tailgate. */
  readonly sight: Sight
  private u = 0; private after = 0; private runs = 0
  private readonly from = stretch.from; private readonly to = stretch.to + tail + 1.2
  private readonly spot = { x: 0, z: 0, heading: 0 }
  private readonly v = new T.Vector3()
  /** over: the lens comes high over that place. */
  constructor(private readonly works: Works, over?: T.Vector3) { this.sight = { eye: new T.Vector3(), aim: new T.Vector3(), fov: 46, travel: 3.6, round: over }; works.ctx.root.add(this.lorry.root); works.above(this.lorry.root); this.wait() }
  get root() { return this.lorry.root }
  get cab() { return this.lorry.cab }
  get wanted() { return !this.after }
  /** From the middle of the stretch on the second of two drives. */
  get helps() { return !this.after && this.u - tail > (stretch.from + stretch.to) / 2 }
  get done() { return this.after > 1.2 }
  get power() { return clamp(.25 + this.lorry.speed * .35) }
  get speed() { return this.lorry.speed }
  get sound() { return { tracked: false, stone: 0, gravel: this.runs * .8 } }
  /** It stands ready on the old road, and its bed is full. */
  wait() {
    const { lorry } = this
    this.u = this.from; this.after = this.runs = 0
    lorry.box.empty(); lorry.rocks = 0; lorry.speed = 0; lorry.tilt = 0; lorry.steer = 0; lorry.narrow = true
    for (let i = 0; i < 60; i++) lorry.box.fill((Math.random() - .5) * 2.1, .2 + Math.random() * 2.9, heaped / 60, gravel, .2, .4)
    this.pose(this.u, roadAcross, 0, 0)
  }
  begin() { this.wait(); this.see() }
  private pose(u: number, v: number, turn: number, dt: number) {
    const { lorry, works } = this, { position } = lorry.root, p = works.on(u, v, this.spot)
    position.x = p.x; position.z = p.z
    if (!dt) position.y = works.site.height(position.x, position.z)
    lorry.heading = p.heading + turn
    lorry.place(dt, works.site)
  }
  private see() {
    // On the side of the brook, where the lens was before: the gravel comes down at arm's length.
    const { position } = this.lorry.root
    tailSight(this.sight, position, this.works.along, position.y)
  }
  update(dt: number, { pace }: Work) {
    const { lorry, works, v } = this, { site } = works, left = this.to - this.u, on = left > .05
    // The bed goes up on the way to the first gravel; it is up before any falls.
    lorry.tilt = clamp(lorry.tilt + (on ? Math.min(.52 - lorry.tilt, dt * .26 * pace) : -dt * .3), 0, .52)
    const ready = this.u < stretch.from + tail - 1.4 ? 1 : clamp((lorry.tilt - .3) / .15)
    lorry.speed = towards(lorry.speed, on ? Math.min(1.16 * pace * ready, Math.sqrt(1.2 * left)) : 0, dt)
    if (on) this.u = Math.min(this.to, this.u + lorry.speed * dt); else lorry.speed = 0
    lorry.brake(on && !pace && lorry.speed > .05)
    this.pose(this.u, roadAcross, 0, dt)
    const lays = lorry.speed > .05 && this.u - tail > stretch.from - .8 && this.u - tail < stretch.to
    this.runs += ((lays ? 1 : 0) - this.runs) * (1 - Math.exp(-dt * 8))
    if (dt > 0) this.lay(dt, lays)
    // The heap on the bed goes down as the band grows longer.
    if (lays) {
      lorry.box.drain(heaped * clamp((stretch.to + tail - this.u) / (stretch.to + tail - this.from)))
      const s = Math.sin(lorry.heading), c = Math.cos(lorry.heading)
      for (let k = dt * 120; k > Math.random(); k--) {
        const t = Math.random() + Math.random() - 1
        lorry.bed.localToWorld(v.set(t * 1.15, .1, .12))
        site.fall.pour(v.x, v.y, v.z, -s * .5 + c * t * 1.9, -.4, c * .5 + s * t * 1.9, .0022, gravel, .22, .24)
      }
    }
    lorry.box.step(dt, (x, y, z, vx, vy, vz, volume, mix, wet) => site.fall.pour(x, y, z, vx, vy, vz, volume, mix, wet, .3), .35)
    if (!on) this.after += dt
    this.see()
  }
  /** What has come down runs out to both sides until the road is as high as it shall be. */
  private lay(dt: number, lays: boolean) {
    const { field } = this.works.site, end = this.u - tail + .5, step = .2
    for (let d = 0; d < 4.4; d += step) {
      const u = Math.round((end - d) / step) * step
      if (u < stretch.from - .4 || u > stretch.to + .4) continue
      // Its edge is as ragged as gravel leaves it.
      const half = 1.2 + (halfRoad + .3 - .9 * ragged(u + 40) - 1.2) * soft((d - .3) / 2.7)
      for (let t = -half; t <= half; t += step) {
        const v = roadAcross + Math.round(t / step) * step, x = field.worldX(u, v), z = field.worldZ(u, v), k = field.index(x, z)
        if (k < 0) continue
        const low = roadTarget(field, u, v) + .015 + .035 * lumps(u, v) - field.h[k]
        // At its ends it fills the hollows of the old road and leaves the rest of it as it is.
        if (low < .06 && crown(u, v) < .06) continue
        // What lies under it is not seen through it.
        if (low < .03 && (low > -.04 || Math.abs(t) < rolled) && field.loose[k] > .05 && field.kind[4 * k] < 235) field.cover(k, gravel)
        if (low > .012) field.drop(x, z, Math.min(low, dt * .55) * step * step * 1.15, gravel, .22, .24)
      }
    }
    if (lays && Math.random() < dt * 5) { const { x, z } = this.lorry.root.position, s = Math.sin(this.lorry.heading), c = Math.cos(this.lorry.heading), a = (Math.random() - .5) * 3; this.works.site.dust(x - s * tail + c * a, z + c * tail + s * a, .7, .03, .8) }
  }
  /** Empty: it goes on along the road to its place beside it, so many metres so far. */
  leave(dt: number, gone: number) {
    const { lorry } = this, whole = parked.u - this.to
    if (gone >= whole) return gone
    const now = Math.min(whole, gone + 3.3 * dt * clamp(gone / 4 + .12) * clamp((whole - gone) / 4 + .05))
    lorry.speed = dt > 0 ? (now - gone) / dt : 0
    lorry.tilt = Math.max(0, lorry.tilt - dt * .3)
    this.stands(now, dt)
    if (now >= whole) lorry.speed = 0
    return now
  }
  private stands(gone: number, dt: number) {
    const long = parked.u - this.to, k = clamp(gone / long), over = parked.v - roadAcross, turn = Math.atan(over * 6 * k * (1 - k) / long)
    this.lorry.steer = -turn * .8
    this.pose(this.to + gone, roadAcross + over * soft(k), turn, dt)
  }
  /** It has been there for a while. */
  park() { const { lorry } = this, whole = parked.u - this.to; lorry.box.empty(); lorry.speed = lorry.tilt = 0; this.stands(whole, 0); return whole }
}

/** The three that do nothing here stand beside the old road beyond the slide, one behind the other, and wait for other work. */
export function bystanders(works: Works) {
  return (['wheeled', 'hauler', 'dozer'] as const).map((kind, i) => { const rig = new Rig(kind, works, 1.25, 1.2); rig.put(57 + 10 * i, roadAcross - 5.6, 0, 0); return rig.root })
}

/** How far from the middle of the road the roller goes, metres. */
const lane = 1.4
/** Out along one half of the road and back along the other. */
export class RollStep implements Step {
  private readonly rig: Rig
  /** Before its drum and beside it. */
  readonly sight: Sight = { eye: new T.Vector3(), aim: new T.Vector3(), fov: 44, travel: 3.4 }
  private s = 0; private after = 0
  private readonly a = new T.Vector3()
  private readonly from = stretch.from - 3.5; private readonly long = stretch.to - stretch.from + 4
  constructor(private readonly works: Works) {
    this.rig = new Rig('roller', works, 1.4, 1.2)
  }
  get root() { return this.rig.root }
  get cab() { return this.rig.machine.cab }
  private see() { const { rig, a } = this; drumSight(this.sight, rig.ahead(1.43 * rig.scale, 0, a), this.works.along, rig.root.position.y) }
  private get back() { return this.s > this.long }
  private get over() { return this.s >= this.long * 2 - .02 }
  get wanted() { return !this.over }
  /** The second time over it is the second seat's. */
  get helps() { return this.back && !this.over }
  get done() { return this.after > 1.4 }
  get power() { return clamp(.2 + Math.abs(this.rig.speed) / 6) }
  get speed() { return this.rig.speed }
  get sound() { return { tracked: false, gravel: clamp(Math.abs(this.rig.speed) / 5), stone: 0 } }
  /** beside: off the road, while the lorry goes by. */
  park(beside: boolean) { this.rig.speed = 0; this.rig.put(beside ? -25 : -17, roadAcross - (beside ? 7.4 : lane), 0, 0) }
  /** Done: it rolls on backwards out of the way of the car. */
  leave(dt: number) {
    const far = 2 * this.long + 21, speed = Math.min(3.2, Math.sqrt(1.6 * Math.max(0, far - this.s)))
    if (far - this.s < .02) return
    this.rig.speed = towards(this.rig.speed, -speed, dt)
    this.s = Math.min(far, this.s - this.rig.speed * dt)
    this.pose(dt)
    this.rig.machine.update(dt, this.rig.speed, 0, 0, 1, { shake: 0, active: true })
  }
  begin() { this.s = this.after = 0; this.rig.speed = 0; this.pose(0); this.see() }
  private pose(dt: number) {
    // It does not turn round: it comes back as it went, and changes over on its way.
    const { s, long } = this, home = s > long ? 2 * long - s : s, k = s > long ? soft((s - long) / 9) : 0, turn = s > long ? -.33 * Math.sin(Math.PI * clamp((s - long) / 9)) : 0
    this.rig.steer = -turn * 1.6
    // The two stripes lie over each other a little: no seam is left between them.
    this.rig.put(this.from + home, roadAcross - lane + 2 * lane * k, turn, dt)
  }
  update(dt: number, work: Work) {
    const { rig, works, a, long } = this, { site, drops } = works, { field } = site, back = this.back, pace = back && work.pair ? work.mate : work.pace
    const left = (back ? 2 * long : long) - this.s, speed = towards(Math.abs(rig.speed), Math.min(2.4 * pace, Math.sqrt(1.6 * left) + .12), dt)
    this.s = Math.min(this.s + speed * dt, 2 * long)
    rig.speed = this.over ? 0 : back ? -speed : speed
    this.pose(dt)
    this.see()
    const s = Math.sin(rig.heading), c = Math.cos(rig.heading), wide = 2.14 * rig.scale
    if (speed > .04 && !this.over) {
      rig.ahead(1.43 * rig.scale, 0, a)
      for (let i = 0; i < 2; i++) field.press(a.x, a.z, s, -c, .7, wide, .75)
      site.ground.drum({ x: a.x, z: a.z, dx: s, dz: -c, long: speed * dt + .10, width: wide, edge: 0 })
      // Its water lies dark on the gravel behind the drum. At the side of the road the gravel gives way under it: there it stays loose, more here and less there.
      const loose = wide / 2 - .5 * ragged(field.along(a.x, a.z) + (back ? 17 : 0)), out = back ? 1 : -1
      for (let t = -wide / 2 + .05; t <= wide / 2; t += .1) {
        const k = field.index(a.x + c * t, a.z + s * t)
        if (k < 0) continue
        if (t * out > loose) field.state[4 * k] = Math.min(70, field.state[4 * k]); else field.wet[k] = Math.min(.72, field.wet[k] + dt * 2.6)
      }
      for (let i = 0; i < 4; i++) { const t = (Math.random() - .5) * wide; drops.throw(a.x + c * t + s * .95, a.y + 1.05, a.z + s * t - c * .95, s * (.7 + Math.random() * .5), .2 + Math.random() * .3, -c * (.7 + Math.random() * .5), .004 + .005 * Math.random()) }
    }
    rig.machine.update(dt, rig.speed, rig.steer, 0, 1, { shake: 0, active: true })
    if (this.over) this.after += dt
  }
}
