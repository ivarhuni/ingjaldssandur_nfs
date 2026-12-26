import * as T from 'three'
import { jet, lift, newBrush, onto, pad, type Done, type Hit, type Washable, type Work } from './coat'
import type { FieldContext } from './field'
import type { Wish } from './hands-aim'
import { makeTool, nozzles, type Tool, type ToolName } from './hands-tools'
import type { Worker } from './hands-worker'
import { WashSound, type WashState } from './coat-sound'
import type { Water } from './coat-water'

// Somebody with a tool in front of something dirty: the aim glides over a face, the jet goes
// where the tool really points, the coat gives way where it hits, and water, flakes, mist
// and sound follow. One Washer for each pair of hands.

/** What is worked on, as a flat window: its middle, the way it looks, and half its width and height. The aim lives on it. */
export interface Face { at: T.Vector3, normal: T.Vector3, up: T.Vector3, wide: number, high: number }
export const face = (at: T.Vector3, normal: T.Vector3, wide: number, high: number, up = new T.Vector3(0, 1, 0)): Face => ({ at, normal: normal.clone().normalize(), up: up.clone().addScaledVector(normal, -up.dot(normal) / normal.lengthSq()).normalize(), wide, high })
/** What is still to do: a part of a coat, or a place somebody names (in the world). */
export interface Target { coat?: Washable, part?: number, /** Metres of the coat that he looks to one side: what lies that way comes first. */ lead?: T.Vector3, seek?(from: T.Vector3, out: T.Vector3): boolean }

/** What a second in the middle of each nozzle takes: storm dirt, moss, the third and the fourth kind. */
const strength: readonly (readonly [number, number, number, number])[] = [[60, 60, 60, 0], [22, 15, 20, 0], [13, 6, 11, 0], [5, 1.6, 4, 0]]
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x

export class Washer {
  readonly tools = new Map<ToolName, Tool>()
  /** The aim in the world, and its place on the face from -1 to 1. */
  readonly target = new T.Vector3()
  u = 0; v = 0
  /** How far to the left and to the right this one goes, for two who share a face. */
  lo = -1; hi = 1
  nozzle = 1
  /** Seconds of a burst that are left, and until the next one is ready (0 to 1). */
  burst = 0
  charge = 1
  readonly hit: Hit = { point: new T.Vector3(), normal: new T.Vector3(0, 0, 1), far: 0, part: -1 }
  /** Where it hits, in the world. */
  readonly spot = new T.Vector3()
  readonly slope = new T.Vector3(0, 0, 1)
  on: Washable | undefined
  /** Moss let go there: so many square metres since the last word about it. */
  onMoss?: (at: T.Vector3, area: number) => void
  /** Where water and what it took along come down, for a yard (coat-yard.ts): place, how much of a full jet, how dirty, how much soap. */
  onWater?: (at: T.Vector3, slope: T.Vector3, much: number, dirt: number, soap: number) => void
  private moss = 0
  /** The two colours of what flies off: of the first kind of dirt, and of the second. */
  crumbs: readonly (readonly [number, number])[] = [[0x5d584c, 0x3d3a33], [0x4c6420, 0x2e3d14]]
  /** How much broader than usual it blows. */
  spread = 1
  /** How much more than usual comes off: soaked in foam, for instance. */
  power = 1
  /** How much of the spray is seen where it hits: less where somebody stands in the water. */
  mist = 1
  /** How hard it works right now, and what the last frame took off. */
  press = 0
  gone = 0
  /** Square metres since the start. */
  washed = 0
  foamed = 0
  /** Metres a second the wiper is pulled. */
  pull = 0
  private idle = 0
  private alone = 0
  private seek = new T.Vector3()
  private look = 0
  private stuck = 0
  /** The place that is sought, and seconds of water on it. */
  private readonly sought = new T.Vector3()
  private held = 0
  /** A last bit that goes by itself, and the seconds it still takes: it fades, it is not gone at once. */
  private readonly rubbed = new T.Vector3()
  private rub = 0
  /** Square metres a second that come off, evened out: when nothing does, the help lends a hand. */
  private fruit = 0
  /** Below this many it counts as nothing: more for a big thing full of corners. */
  least = .008
  private left = 0
  private vu = 0
  private vv = 0
  private sweep = 0
  private readonly brush = newBrush()
  private readonly own = newBrush()
  /** The splash round the jet. It takes nothing off, it wets. */
  private readonly splash = newBrush()
  private readonly a = new T.Vector3()
  private readonly b = new T.Vector3()
  private readonly side = new T.Vector3()
  private readonly up = new T.Vector3()
  private readonly colour = new T.Color()
  private fresh = true
  private readonly before = new T.Vector3()
  private click = false
  constructor(private readonly ctx: FieldContext, readonly worker: Worker, private readonly water: Water, readonly seat: 0 | 1 = 0) {}

  use(name: ToolName | undefined) {
    if (!name) { this.worker.hold(undefined); return }
    let tool = this.tools.get(name)
    if (!tool) this.tools.set(name, tool = makeTool(name))
    if (this.worker.tool !== tool) this.sound?.hit('click', .7)
    this.worker.hold(tool)
  }
  /** Behind the loading card: every tool is there once, so nothing has to link later. */
  ready(...names: ToolName[]) { for (const n of names) if (!this.tools.has(n)) this.tools.set(n, makeTool(n)); return names.map(n => this.tools.get(n)!.root) }
  get sound() { return this.ctx.soundKit?.('wash', (c, out) => new WashSound(c, out)) }
  get kind() { return this.worker.tool?.name }
  jump(u: number, v: number) { this.u = u; this.v = v; this.vu = this.vv = this.rub = 0; this.fresh = true }

  /** Moves the aim: by hand, and by itself along what is still dirty when nobody steers. */
  aim(dt: number, wish: Wish, f: Face, goal: Target | undefined, speed = 2.3) {
    const { side } = this
    side.crossVectors(f.up, f.normal)
    this.idle = wish.press > .1 || wish.own ? 0 : this.idle + dt
    this.alone = wish.own ? 0 : this.alone + dt
    this.look -= dt
    let gu = wish.x * speed / f.wide, gv = wish.y * speed * .85 / f.high
    const helps = goal && (wish.press > .1 && this.alone > .5 || this.idle > 15)
    if (goal) {
      if (this.look <= 0) {
        this.look = .16
        if (goal.seek) { if (!goal.seek(this.spot, this.seek)) this.seek.copy(this.target) }
        else {
          this.a.copy(this.spot).applyMatrix4(goal.coat!.toRest)
          if (goal.lead) this.a.add(goal.lead)
          if (goal.coat!.toDo(goal.part ?? 0, this.a, this.seek)) this.seek.applyMatrix4(goal.coat!.toWorld)
          else this.seek.copy(this.target)
          // A corner that no jet reaches from here: it has had its water, and goes by itself.
          this.stuck = wish.press > .1 && this.kind !== 'foamer' && this.fruit < this.least && this.left < .6 ? this.stuck + .16 : 0
          // And no place takes longer than two and a half seconds of water, however little still comes off it.
          const same = wish.press > .1 && this.kind === 'lance' && this.left < .8 && this.seek.distanceTo(this.sought) < .35
          this.held = same ? this.held + .16 : 0
          if (!same) this.sought.copy(this.seek)
          if (this.stuck > .75 || this.held > 2.5) { this.stuck = .3; this.held = 0; this.rub = .4; this.rubbed.copy(this.seek).applyMatrix4(goal.coat!.toRest) }
        }
      }
      if (this.rub > 0 && goal.coat) { this.rub -= dt; goal.coat.polish(goal.part ?? 0, this.rubbed, .5, dt * 2.6) }
      this.b.copy(this.seek).sub(f.at)
      const tu = clamp(this.b.dot(side) / f.wide, this.lo, this.hi), tv = clamp(this.b.dot(f.up) / f.high, -1, 1), du = (tu - this.u) * f.wide, dv = (tv - this.v) * f.high, far = this.left = Math.hypot(du, dv)
      if (helps && far > .02) { const go = Math.min(speed * .72, far * 3.4) / far; gu = du * go / f.wide; gv = dv * go / f.high }
      // A hand that steers is only nudged.
      else if (wish.own && wish.press > .1 && far > .05 && far < 1.2) { gu += du / far * .28 / f.wide; gv += dv / far * .28 / f.high }
    }
    const k = 1 - Math.exp(-dt * 11)
    this.vu += (gu - this.vu) * k; this.vv += (gv - this.vv) * k
    this.u = clamp(this.u + this.vu * dt, this.lo, this.hi); this.v = clamp(this.v + this.vv * dt, -1, 1)
    this.sweep += dt * (helps ? 1 : .4)
    // Nobody holds a lance still: a small eight of the hand.
    const wave = wish.press > .1 ? .10 : .03
    this.target.copy(f.at).addScaledVector(side, this.u * f.wide + wave * Math.sin(this.sweep * 5.1)).addScaledVector(f.up, this.v * f.high + wave * .8 * Math.sin(this.sweep * 7.3))
  }

  /** The tool works for a frame. press 0 to 1. */
  work(dt: number, press: number, coats: readonly Washable[], f: Face) {
    const { worker, water, a, b, up, spot, slope, hit, brush, splash } = this, tool = worker.tool, kind = tool?.name, j = water.jets[this.seat], clock = water.clock.value
    if (worker.swapping) press = 0
    this.press += (press - this.press) * (1 - Math.exp(-dt * (worker.swapping ? 40 : press > this.press ? 16 : 9)))
    this.charge = Math.min(1, this.charge + dt / 5)
    this.burst = Math.max(0, this.burst - dt)
    this.gone = 0
    const strong = this.burst > 0, on = strong ? 1 : this.press
    // ---- where it really points
    a.copy(worker.tip); b.copy(worker.way)
    // The last bit of the way the help holds the nozzle straight, or a slow hand would miss small things.
    up.copy(this.target).sub(a).normalize()
    if (up.dot(b) > .75) b.lerp(up, .8).normalize()
    let far = 14
    this.on = undefined
    for (const coat of coats) {
      const p = this.side.copy(a).applyMatrix4(coat.toRest), w = up.copy(b).transformDirection(coat.toRest)
      if (coat.meets(p, w, far, hit)) { far = hit.far; this.on = coat; spot.copy(hit.point).applyMatrix4(coat.toWorld); slope.copy(hit.normal).transformDirection(coat.toWorld) }
    }
    if (!this.on) { const d = f.normal.dot(b), t = d < -.05 ? this.side.copy(f.at).sub(a).dot(f.normal) / d : 14; far = clamp(t, 1, 14); spot.copy(a).addScaledVector(b, far); slope.copy(f.normal) }
    const jets = kind === 'lance' || kind === 'foamer', foam = kind === 'foamer'
    if (jets) {
      const n = nozzles[this.nozzle], wide = (strong ? .24 : foam ? .13 : n.wide) * this.spread, tall = (strong ? .24 : foam ? .13 : n.tall) * this.spread
      up.set(0, 1, 0)
      // A flat fan lies across the way the hand goes, so a stroke is always a broad one.
      if (!foam && !strong && this.nozzle > 0 && this.nozzle < 3) { const across = Math.abs(this.vu) * f.wide > Math.abs(this.vv) * f.high * 1.3 ? 1 : 0; this.lean += (across - this.lean) * (1 - Math.exp(-dt * 9)); up.copy(this.side.crossVectors(b, up).normalize()).multiplyScalar(Math.sin(this.lean * Math.PI / 2)).addScaledVector(this.side.set(0, 1, 0), Math.cos(this.lean * Math.PI / 2)) }
      jet(brush, a, b, up, wide, tall, far + 2.2)
      jet(splash, a, b, up, wide + .36 / far, tall + .36 / far, far + 2.2)
      splash.hard = .5
      brush.round = foam || strong || this.nozzle === 0 || this.nozzle === 3 ? 2 : 4
      brush.hard = .35
      if (this.fresh) { lift(brush); lift(splash); this.fresh = false }
      j.set(clock, a, b, foam ? 15 : 30, far, foam ? .03 : .008 + .010 * on, Math.max(.03, Math.min(wide, foam ? .24 : .16) * far * (foam ? .9 : .75)), on, foam ? .85 : 0)
      if (on > .04) {
        const s = strength[this.nozzle], k = on * (strong ? 2.6 : 1) * this.power
        const work: Work = foam ? { foam: 5.5 * on, take: [.25, .10, .25, 0] } : { take: [s[0] * k, s[1] * k, s[2] * k, 0], water: 5 * on, rinse: 9 * on, silt: 3.2 * on }
        const got = this.stroke(brush, dt, work, coats)
        // A dark wet edge runs ahead of the clean patch: one sees at once where the water hits.
        if (!foam && this.on) this.on.stroke(onto(splash, this.on.toWorld, this.on.toRest, this.own), dt, { damp: 6 * on })
        if (foam) this.foamed += dt * on
        this.scatter(got, dt, on, wide * far, strong, foam)
        this.onWater?.(spot, slope, on * dt * (strong ? 2 : foam ? .25 : 1), Math.min(1, got.all / Math.max(dt, 1e-3) * .7), foam ? 1 : .05)
        worker.kick(on * dt * (strong ? 5 : foam ? .5 : 1.1))
      }
    } else {
      j.set(clock, a, b, 20, 1, .01, .01, 0)
      if (kind) {
        // A pad pressed against the face, broad across the way it goes.
        const w = (kind === 'wiper' ? .20 : kind === 'brush' ? .22 : kind === 'roller' ? .13 : .11) * this.spread, h = (kind === 'wiper' ? .035 : kind === 'brush' ? .14 : .08) * this.spread
        pad(brush, spot, slope, f.up, w, h, .22)
        brush.round = 6; brush.hard = .6
        if (this.fresh || on < .1) { lift(brush); this.fresh = on < .1 }
        if (kind === 'wiper') { const goal = this.on && far < 1.9 ? .37 + far / worker.size : .38; this.pole += (goal - this.pole) * (1 - Math.exp(-dt * 7)); tool!.act(this.pole) }
        this.pull = on > .1 ? this.before.distanceTo(spot) / Math.max(dt, 1e-3) : 0
        this.before.copy(spot)
        if (on > .1) {
          const wipes = kind === 'wiper'
          const got = this.stroke(brush, dt, wipes ? { take: [30, 4, 30, 40], rinse: 60 } : { take: [9 * this.power, 6 * this.power, 9 * this.power, 3], foam: 1.4, water: .5 }, coats)
          this.scatter(got, dt, on, w, false, !wipes)
        }
      }
    }
  }
  private lean = 0
  /** How far the wiper's pole is out. */
  private pole = .38
  private readonly sum = { all: 0, moss: 0, at: new T.Vector3() }
  private stroke(b: typeof this.brush, dt: number, work: Work, coats: readonly Washable[]) {
    const { sum } = this
    sum.all = sum.moss = 0
    for (const coat of coats) {
      const got: Done = coat.stroke(onto(b, coat.toWorld, coat.toRest, this.own), dt, work)
      if (got.all > sum.all) sum.at.copy(got.at).applyMatrix4(coat.toWorld)
      sum.all += got.all; sum.moss += got.gone[1]
    }
    this.gone = sum.all
    this.fruit += (sum.all / Math.max(dt, 1e-3) - this.fruit) * (1 - Math.exp(-dt * 5))
    this.washed += sum.all
    return sum
  }
  private bits = 0
  private scatter(got: { all: number, moss: number, at: T.Vector3 }, dt: number, on: number, wide: number, strong: boolean, foam: boolean) {
    const { water, spot, slope, worker } = this, r = () => Math.random(), s = () => Math.random() * 2 - 1
    const jets = this.kind === 'lance' || this.kind === 'foamer'
    if (jets && !foam) water.burst(spot, slope, worker.way, on * (strong ? 2.6 : 1) * this.mist, Math.min(.5, wide) * this.mist, dt)
    else if (foam && jets) { if (r() < dt * 26) water.heap(spot.x + s() * .2, spot.y + s() * .2, spot.z + s() * .2, slope.x * 1.2 + s(), .8 + r(), slope.z * 1.2 + s(), .4, .18, .8, .1) }
    else if (r() < dt * 18 * on) water.drop(spot.x, spot.y, spot.z, s() * .8 + slope.x, .4 * r(), s() * .8 + slope.z, .5, .006)
    if (this.onMoss) { this.moss += got.moss; if (this.moss > .16) { this.onMoss(got.at, this.moss); this.moss = 0 } }
    // What came off flies: small for dust, whole cushions for moss.
    this.bits = Math.min(14, this.bits + got.all * (jets ? 34 : 8) + got.moss * 46)
    for (; this.bits > 1; this.bits--) {
      const moss = r() < got.moss / Math.max(1e-6, got.all), q = strong ? 1.7 : 1
      this.colour.setHex(this.crumbs[moss ? 1 : 0][r() < .5 ? 0 : 1])
      water.flake(got.at.x + s() * wide * .7, got.at.y + s() * wide * .7, got.at.z + s() * wide * .7, (slope.x * (1.2 + 2.6 * r()) + s() * 1.5) * q, (1 + 2.6 * r()) * q, (slope.z * (1.2 + 2.6 * r()) + s() * 1.5) * q, moss ? .018 + .035 * r() : .006 + .016 * r() * r(), this.colour, moss ? 9 : 4)
    }
    if (strong && !this.click) { this.click = true; this.sound?.hit('whoosh', 1.2) }
    if (!strong) this.click = false
  }
  /** Everything at once for a second: the hands feel it. */
  blast() {
    if (this.charge < 1 || this.kind !== 'lance') return false
    this.charge = 0; this.burst = .95
    this.worker.kick(1.1)
    return true
  }
  /** What the sound of this frame is made of. */
  hear(into: WashState, tin = 0) {
    const jets = this.kind === 'lance' || this.kind === 'foamer', foam = this.kind === 'foamer'
    into.jet = Math.max(into.jet, jets && !foam ? this.press : 0)
    into.wall = Math.max(into.wall, this.on ? clamp(1.35 - this.hit.far / 7, .2, 1) : 0)
    into.tin = Math.max(into.tin, this.on ? tin : 0)
    into.dirt = Math.max(into.dirt, Math.min(1, this.gone * 60))
    into.foam = Math.max(into.foam, foam ? this.press : 0)
    into.squeak = Math.max(into.squeak, this.kind === 'wiper' ? clamp(this.pull / 2.2, 0, 1) : 0)
    into.pump = Math.max(into.pump, .3 + .7 * this.press)
  }
}
