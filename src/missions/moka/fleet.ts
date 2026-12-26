import * as T from 'three'
import type { FieldContext } from '../../field'
import type { HeroPose } from '../../story-acting'
import { dispose as give } from '../../scene-assets'
import { makeHeroes, type Hero, type HeroPair } from '../../story-acting-rig'
import type { Ledger } from './litres'
import { coatTile } from '../../coat-tile'
import { gpuJob } from '../../gpu-jobs'
import { Load, mousse, Splats, Steam, Threads } from './mousse'
import { BigLorry, cabLight } from './rigs'
import { Route, type Place } from './route'
import { both, type FleetPort, type HousePort, type View, type Visit, type Who } from './stage'

// The two lorries, whole: what carries them, what lies in them and who sits in them. The beats only say where
// they stand and what happens to them. Everything that moves here answers a push: nothing is played back.

const V = () => new T.Vector3()
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
/** Metres of the house: where the root of each lorry stands while they shovel (B's layout). */
const bays = [{ x: -5.05, y: -2.2, z: 14, yaw: Math.PI / 2 }, { x: .9, y: -3.05, z: 17.85, yaw: Math.PI }] as const

/** One of the two behind his wheel, leaning out of his window. He looks where he is told, with chest and head. */
export class Driver {
  readonly root = new T.Group()
  /** What he looks at, in the world. */
  readonly look = V()
  /** 0 calm, 1 laughs with his arms up. */
  joy = 0
  /** Seconds he still ducks. */
  duck = 0
  /** 0 in his seat, 1 as far out of the window as he goes. */
  out = 1
  /** At the near window: metres higher in his seat. The lens looks down at him on the road and up at him in the air, past the upper edge of the window. */
  raise = 0
  private turn = 0
  private nod = 0
  private leant = 1
  private glad = 0
  private time: number
  private readonly v = V()
  private readonly m = new T.Matrix4()
  /** His hips stay on the seat; from there he leans out sideways. */
  private readonly side = new T.Group()
  constructor(readonly who: Who, private readonly hero: Hero) {
    this.time = who * 2.3
    this.root.add(this.side); this.side.add(hero.rig)
    hero.bust(true)
    hero.rig.scale.setScalar(who ? 1.18 : 1.42)
    this.update(0)
  }
  update(dt: number) {
    const { hero, who, root, v } = this, k = dt ? 1 - Math.exp(-dt * 7) : 1, side = who ? 1 : -1, size = hero.rig.scale.x
    this.time += dt; this.duck = Math.max(0, this.duck - dt)
    this.leant += (this.out - this.leant) * k; this.glad += (this.joy - this.glad) * (1 - Math.exp(-dt * 9))
    root.updateWorldMatrix(true, false)
    v.copy(this.look).applyMatrix4(this.m.copy(root.matrixWorld).invert())
    let goal = this.look.lengthSq() ? Math.atan2(-v.x, -v.z) : 0
    // What lies behind him he sees over the outer shoulder, out of the window, never through the cab.
    if (goal * side > 1.7) goal -= side * 2 * Math.PI
    goal = clamp(goal, who ? -2.75 : -1.2, who ? 1.2 : 2.75)
    const far = Math.hypot(v.x, v.z)
    this.turn += (goal - this.turn) * k
    this.nod += (clamp(Math.atan2(size * hero.eyeHeight - .55 * size - v.y, Math.max(1, far)), -.45, .5) - this.nod) * k
    const body = clamp(this.turn * .62, -1.6, 1.6), hop = this.glad * Math.abs(Math.sin(this.time * 8.5)), down = this.duck > 0 ? 1 : 0
    // His hips stand on the seat; the window is beside him, and he leans out of it over the sill.
    this.side.position.x = side * (.10 + .46 * this.leant)
    this.side.rotation.z = -side * .42 * this.leant
    hero.rig.position.set(0, -(who ? .81 : .51) * size + .07 * hop - .10 * down + (who ? 0 : .16) + this.raise * Math.max(0, -this.leant), 0)
    hero.rig.rotation.set(0, Math.PI + body, 0)
    const arm = (i: 0 | 1) => {
      const s = i ? 1 : -1, up = this.glad * (this.leant < 0 ? .62 : 1), w = .16 * Math.sin(this.time * 9 + i * 2)
      return { layers: [{ w: 1, shape: { of: 'arm' as const, at: [s * (.30 + .28 * up + w * up), -.72 + 1.45 * up, .42 - .25 * up] as const, fingers: [-s * .1, -.3 + 1.2 * up, .9 - .7 * up] as const, palm: [0, -1 + up, .4 * up] as const, elbow: [s, -.6, -.6] as const, curl: [.2, .3, .35, .4, .45].map(c => c * (1 - .7 * up)) as [number, number, number, number, number] } }], curl: [.2, .3, .35, .4, .45] as [number, number, number, number, number] }
    }
    const pose: HeroPose = {
      yaw: clamp(this.turn - body, -1.1, 1.1), pitch: this.nod + .35 * down, roll: .05 * Math.sin(this.time * 1.3) - side * .06 * this.leant, eyeYaw: 0, eyePitch: 0, lids: down || this.time % 4.1 < .14 ? [1, 1] : [0, 0], brows: [.5 * this.glad, .5 * this.glad],
      lean: .10 * this.leant + .25 * down, twist: 0, sway: 0, drop: 0, fore: 0, shift: 0, breath: .3 * Math.sin(this.time * 1.7), air: 0, seat: undefined, seatWeight: 0, boots: [0, 0], hands: [arm(0), arm(1)],
      face: down ? 'oh' : this.glad > .3 ? 'grin' : 'smile', crest: .12 * Math.sin(this.time * 7) + .3 * hop, lock: 0, pulled: 0, drawn: 0, travelled: 0,
    }
    hero.apply(pose)
  }
}

/** One lorry with its load and its man. */
export class Truck {
  readonly rig: BigLorry
  readonly load: Load
  driver?: Driver
  /** Metres along the way, and to its right. */
  s = 0
  right = 0
  /** How far the wheels are off the road, how it lies in the air, and how far the load is out of its bed. */
  air = 0
  tip = 0
  roll = 0
  lift = 0
  mirrors = 0
  steer = 0
  /** Metres the wheels have run since they were last drawn. */
  went = 0
  /** The share that is seen in the bed goes after what the ledger says. */
  shown = 0
  private readonly was = V()
  private readonly pace = V()
  private readonly turned = new T.Quaternion()
  private readonly v = V()
  private readonly a = V()
  private fresh = true
  private readonly p: Place = { x: 0, y: 0, z: 0, yaw: 0 }
  constructor(readonly who: Who, paint: T.Material) {
    this.rig = new BigLorry(who)
    this.rig.root.name = 'Moka · lorry ' + (who ? 'red' : 'blue')
    this.rig.root.rotation.order = 'YXZ'
    this.load = new Load(paint, this.rig.hold)
    this.rig.bed.add(this.load.root)
  }
  /** Stands somewhere else at once. */
  jump() { this.fresh = true; this.went = 0 }
  /** On the road at s and right: both axles on it, the bed over them, or all of it so much higher. */
  onRoad(route: Route) {
    const { p, rig: { root } } = this, front = route.high(this.s + 3, this.right), rear = route.high(this.s - 2.8, this.right)
    route.at(this.s, this.right, p)
    root.position.set(p.x, (front + rear) / 2 + this.air, p.z)
    root.rotation.set(Math.atan2(front - rear, 5.8) + this.tip, p.yaw + this.steer * .10, this.roll)
  }
  mouth(out: T.Vector3, up = 0, back = .5) { const { bed, hold } = this.rig; bed.updateWorldMatrix(true, false); return out.set(0, hold.high + up, -hold.long * back).applyMatrix4(bed.matrixWorld) }
  /** A place in the lorry's own metres. */
  spot(x: number, y: number, z: number, out: T.Vector3) { const { root } = this.rig; root.updateWorldMatrix(true, false); return out.set(x, y, z).applyMatrix4(root.matrixWorld) }
  /** What the load feels, measured in the steps of the play and not in pictures: between two pictures there may be three steps, or none. */
  sense(dt: number) {
    const { rig: { root }, was, pace, v, a } = this
    this.quiet = 0
    v.copy(root.position).sub(was).divideScalar(dt)
    if (this.fresh || v.lengthSq() > 2500) { v.set(0, 0, 0); pace.set(0, 0, 0); this.felt.set(0, 0, 0); this.secs = 0; this.fresh = false }
    a.copy(v).sub(pace).divideScalar(dt).clampLength(0, 26)
    pace.copy(v); was.copy(root.position)
    this.felt.addScaledVector(a, dt); this.secs += dt
  }
  private readonly felt = V()
  private secs = 0
  /** Seconds since a step last moved it; one that nobody moves stands. */
  private quiet = 0
  private readonly push = V()
  update(dt: number, share: number, bend: number) {
    const { rig, load, a, turned } = this, { root } = rig
    if (!dt) return
    this.shown = this.fresh ? share : this.shown + (share - this.shown) * (1 - Math.exp(-dt * 9))
    if ((this.quiet += dt) > .1) { this.fresh = true; this.sense(dt) }
    if (this.secs) { this.push.copy(this.felt).divideScalar(this.secs); this.felt.set(0, 0, 0); this.secs = 0 }
    a.copy(this.push)
    // In a bend the bed pushes the load round it.
    a.applyQuaternion(turned.copy(root.quaternion).invert())
    load.push(a.x, a.y, -a.z)
    load.lift(this.lift); load.fill(this.shown); load.update(dt)
    rig.carry(this.shown); rig.fold(this.mirrors);
    rig.update(dt, this.went, clamp(bend * 9 + this.steer * .5, -1, 1))
    this.went = 0
    this.driver?.update(dt)
  }
  /** The rig throws away what hangs on it: the guests get off first. */
  dispose() { this.load.root.removeFromParent(); this.driver?.root.removeFromParent(); this.load.dispose(); this.rig.root.removeFromParent(); this.rig.dispose() }
}

export class Fleet implements FleetPort {
  readonly root = new T.Group()
  readonly route: Route
  readonly paint = mousse()
  readonly trucks: readonly [Truck, Truck]
  readonly splats = new Splats(this.paint, 120)
  readonly steam = new Steam()
  readonly threads = new Threads(this.paint, 6)
  readonly drivers?: readonly [Driver, Driver]
  private readonly pair?: HeroPair
  private readonly way: T.Mesh
  private readonly verge?: T.Group
  /** They stand on the road, or in front of the house, or at the field. */
  private place: 'house' | 'road' | 'dock' = 'house'
  private breath = 0
  private readonly v = V()
  private readonly w = V()
  /** The road where there is one, the land where there is none. */
  readonly floor = (x: number, z: number) => this.place === 'road' ? this.route.under(x, z, (this.trucks[0].s + this.trucks[1].s) / 2) : this.ctx.ground(x, z)

  constructor(private readonly ctx: FieldContext, readonly rich: 0 | 1 | 2, private ledger?: Ledger) {
    this.root.name = 'Moka · the two lorries'
    this.route = new Route(ctx.ground)
    this.way = this.route.mesh(rich)
    // Only High has blades in its meadow.
    if (rich === 2) this.way.add(this.verge = this.route.verge())
    this.trucks = [new Truck(0, this.paint), new Truck(1, this.paint)]
    // From the hinge down into the tub of the wagon, not through its floor.
    for (const t of this.trucks) t.load.drop = .9
    this.root.add(this.way, ...this.trucks.map(t => t.rig.root), this.splats.root, this.steam.root, this.threads.root)
    if (typeof document !== 'undefined') {
      const pair = this.pair = makeHeroes('bale')
      cabLight(pair.root)
      this.drivers = [new Driver(0, pair.aron), new Driver(1, pair.joi)]
      for (const w of both) { const t = this.trucks[w]; t.driver = this.drivers[w]; t.rig.seat.add(this.drivers[w].root); this.drivers[w].root.visible = false }
    }
    // The grain of the muck is worked out once, before the first picture.
    this.free = gpuJob(r => coatTile.bake(r))
    ctx.root.add(this.root)
    this.root.updateMatrixWorld(true)
    // No grass grows through the lane.
    ctx.bare?.(this.way)
    this.toRoad()
  }
  /** Whose books the loads are drawn from. Drive and Tip say it once, before anything is seen. */
  know({ litres }: Visit) { this.ledger = litres }
  toHouse(house: HousePort) {
    this.place = 'house'
    for (const w of both) {
      const t = this.trucks[w], { x, y, z, yaw } = bays[w], { root } = t.rig
      house.at(x, y, z, root.position); root.rotation.set(0, house.yaw + yaw, 0)
      this.reset(t)
    }
  }
  /** Both in the yard, one beside the other, noses to the way. */
  toRoad(s = 9, lead = 0) {
    this.place = 'road'
    for (const w of both) { const t = this.trucks[w]; this.reset(t); t.s = s + (w ? lead : 0); t.right = w ? 2.08 : -2.08; t.onRoad(this.route) }
  }
  toDock(who: Who, x: number, z: number, yaw: number) {
    this.place = 'dock'
    const { root } = this.trucks[who].rig
    root.position.set(x, this.ctx.ground(x, z), z); root.rotation.set(0, yaw, 0)
  }
  reset(t: Truck) { t.air = t.tip = t.roll = t.lift = t.mirrors = t.steer = 0; t.load.slide(0); t.rig.float(0); t.rig.screen(0, 0); t.rig.tip(0, false); t.jump() }
  rim(who: Who, out: T.Vector3) { return this.trucks[who].mouth(out) }
  impact(who: Who, strength: number) {
    const t = this.trucks[who]
    t.rig.bump(1.1 * strength); t.load.knock(strength)
    if (strength > 3) t.mirrors = 1
    this.steam.puff(this.rim(who, this.v), strength)
  }
  /** Fat ones all round, thrown up out of a place that itself goes on at vx, vz: they come down on the road and lie there. */
  burst(at: T.Vector3, many: number, up: number, out: number, wide: number, vx = 0, vz = 0, ring = .8) {
    for (let i = 0; i < many; i++) {
      const { roll } = this, a = roll() * 2 * Math.PI, r = .3 + .7 * roll(), b = .45 + .55 * roll()
      this.w.set(at.x + Math.cos(a) * r * ring, at.y, at.z + Math.sin(a) * r * ring)
      this.splats.toss(this.w, vx + Math.cos(a) * out * r, up * b, vz + Math.sin(a) * out * r, wide * (.25 + .75 * roll() ** 2), this.floor, 5)
    }
  }
  private seed = 11
  private readonly roll = () => (this.seed = Math.imul(this.seed, 1664525) + 1013904223 | 0, (this.seed >>> 0) / 4294967296)
  crew(who: Who, aboard: boolean) { const d = this.drivers?.[who]; if (d) d.root.visible = aboard }
  stop() { for (const t of this.trucks) { t.went = 0; t.steer = 0 } }
  update(dt: number) {
    const { trucks, ledger, route } = this
    for (const w of both) {
      const t = trucks[w]
      t.mirrors = Math.max(0, t.mirrors - dt * 1.4)
      t.update(dt, ledger ? ledger.share(w ? 'bed1' : 'bed0') : 0, this.place === 'road' ? route.bend(t.s + 3) : 0)
    }
    // A full load breathes: one puff a second and a half, now here and now there.
    if ((this.breath -= dt) < 0) {
      this.breath = .8
      const w: Who = this.puffs++ & 1 ? 1 : 0, t = trucks[w]
      if (t.shown > .5 && this.place !== 'house') { t.mouth(this.v, .8); this.w.set(Math.sin(this.puffs * 2.4) * .8, 0, Math.sin(this.puffs * 1.7) * 1.8); this.steam.puff(this.v.add(this.w), .5) }
    }
    this.splats.update(dt); this.steam.update(dt); this.threads.update(dt)
  }
  private readonly free: () => void
  private puffs = 0
  dispose() {
    this.free()
    this.root.removeFromParent()
    for (const t of this.trucks) t.dispose()
    this.splats.dispose(); this.steam.dispose(); this.threads.dispose()
    if (this.verge) { const all = this.verge.children as T.InstancedMesh[]; all[0].geometry.dispose(); (all[0].material as T.Material).dispose(); for (const mesh of all) mesh.dispose() }
    this.way.geometry.dispose(); (this.way.material as T.Material).dispose()
    if (this.pair) give(this.pair.root)
    for (const d of this.drivers ?? []) give(d.root)
    this.paint.dispose()
  }
}

// ---------- the lens of beats 4 and 5 ----------
/** Where a lens stands round something: metres of the pair (along the way, to the right, over the road), and round it from behind (0) by its right side to the front (PI). */
export interface Shot { along: number, right: number, up: number, round: number, far: number, high: number, fov: number }
const keys = ['along', 'right', 'up', 'round', 'far', 'high', 'fov'] as const
/** Goes from one way of looking to the next, round the lorries and never through them. */
export class Lens {
  private from: Shot
  private to: () => Shot
  private u = 1
  private secs = 1
  readonly now: Shot
  constructor(first: () => Shot) { this.to = first; this.now = { ...first() }; this.from = { ...this.now } }
  cut(to: () => Shot) { this.to = to; this.u = 1; Object.assign(this.now, to()) }
  glide(to: () => Shot, secs: number) { this.from = { ...this.now }; this.to = to; this.u = 0; this.secs = secs }
  get still() { return this.u >= 1 }
  step(dt: number) {
    const { now, from } = this, to = this.to()
    this.u = Math.min(1, this.u + dt / this.secs)
    const v = this.u, k = v * v * v * (v * (6 * v - 15) + 10)
    for (const key of keys) now[key] = from[key] + (to[key] - from[key]) * k
  }
  /** x, y, z and yaw: the middle of the pair and the way it goes. */
  place(at: Place, ground: (x: number, z: number) => number, out: View) {
    const { along, right, up, round, far, high, fov } = this.now, fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw), rx = -fz, rz = fx
    out.aim.set(at.x + fx * along + rx * right, at.y + up, at.z + fz * along + rz * right)
    const b = -Math.cos(round) * far, r = Math.sin(round) * far
    out.eye.set(out.aim.x + fx * b + rx * r, at.y + high, out.aim.z + fz * b + rz * r)
    out.eye.y = Math.max(out.eye.y, ground(out.eye.x, out.eye.z) + .7)
    out.fov = fov
  }
}
