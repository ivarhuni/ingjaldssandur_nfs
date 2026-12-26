import * as T from 'three'
import type { FieldContext } from '../../field'
import { cars, makeTune } from '../../cars'
import { dispose as give } from '../../scene-assets'
import { makeHeroes, type Hero } from '../../story-acting-rig'
import { builds, type HandShape, type HeroPose, type V3 } from '../../story-acting'
import { Parts } from '../../story-machinery-parts'
import { makeVehicle } from '../../vehicle'
import type { VehicleModel } from '../../types'
import type { OwnHeap } from '../../party/heap'
import { Growth, plot } from './growth'
import { Heap, Load, Splats, Steam, mousse } from './mousse'
import { Spreader } from './rigs'
import { spread, type Ledger } from './litres'
import { Fan, Kicks, outdoors } from './spread-fan'
import { Flock } from './sheep'
import { lighter, Targets } from './targets'
import type { FieldPort, Who } from './stage'

// The home field and all that is on it: the red Massey with Jói afi at its wheel, the green spreader with Aron Máni
// at the great lever, the things that answer, the good heap beside the gate, and eight sheep that wait in the clean house.
// Beat 5 tips into it, beat 6 drives over it, beat 7 looks at it from above.

/** The middle of the wagon while the lorries tip: nose into the field, beaters to the lens. */
export const tipAt = { x: 146, z: -8 } as const
export const heapAt = { x: 141.5, z: -12.6 } as const
export { plot }
/** From the middle of the tractor to the pin, and from the pin to the middle of the wagon. */
export const hitch = { pin: 2.12, bar: 3.1 } as const
/** Where Aron Máni stands: up on the front of the wagon, over the roof of the tractor, like a captain. */
const bridge = { high: 2.12, z: -2.62, lever: .30 } as const
/** What the wagon has when it is full. */
const fieldHas = spread().field
const nothing = [undefined, undefined] as const
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v

/** One of the two on his machine. Hands reach for real places; what the back and the face do is told in a few numbers. */
export class Rider {
  readonly hero: Hero
  readonly root: T.Group
  private readonly inverse = new T.Matrix4()
  private readonly v = new T.Vector3()
  private time: number
  private head = { yaw: 0, pitch: 0 }
  private face: HeroPose['face'] = 'smile'
  /** Seconds he still grins at the lens after something big. */
  joy = 0
  constructor(hero: Hero, private readonly seat: number | undefined, size: number) { this.hero = hero; hero.rig.scale.setScalar(size); this.root = hero.rig; this.time = hero.who === 'aron' ? 0 : 1.7 }
  /** hands: places in the world, right and left. look: what he looks at. bounce: a hop, 0 to 1. */
  pose(dt: number, { hands, look, lean = 0, bounce = 0, twist = 0, up = false, beside = 0 }: { hands: readonly [T.Vector3 | undefined, T.Vector3 | undefined], look: T.Vector3, lean?: number, bounce?: number, twist?: number, up?: boolean, /** how far he leans out to his own left (+) or right */ beside?: number }) {
    const { hero, root, inverse, v } = this, b = builds[hero.who], child = hero.who === 'aron'
    this.time += dt; this.joy = Math.max(0, this.joy - dt)
    root.updateWorldMatrix(true, false); inverse.copy(root.matrixWorld).invert()
    v.copy(look).applyMatrix4(inverse)
    const yaw = clamp(Math.atan2(v.x, v.z), -1.45, 1.45), pitch = clamp(Math.atan2(b.eyes * .01 - v.y, Math.hypot(v.x, v.z)), -.5, .7), k = dt ? 1 - Math.exp(-dt * 8) : 1
    this.head.yaw += (yaw - this.head.yaw) * k; this.head.pitch += (pitch - this.head.pitch) * k
    this.face = this.joy > 0 || up ? 'grin' : 'smile'
    const shape = (i: 0 | 1): HandShape => {
      const g = hands[i], s = i ? 1 : -1
      if (up) return { of: 'arm', at: [s * .42, .84 + .05 * Math.sin(this.time * 11 + i), .16], fingers: [s * .2, 1, .1], palm: [0, 0, 1], elbow: [s, .1, -.3], curl: [.2, .15, .15, .2, .25] }
      if (!g) return { of: 'arm', at: [s * .20, -.93, .12], fingers: [-s * .06, -1, .16], palm: [-s, 0, .3], elbow: [s * .5, -.2, -1], curl: [.2, .25, .32, .38, .44] }
      v.copy(g).applyMatrix4(inverse).multiplyScalar(100)
      const palm: V3 = [-s * .3, 0, .95], fingers: V3 = [-s, .15, .2]
      return { of: 'floor', at: [v.x, v.y, v.z], by: 'fist', fingers, palm, elbow: [s, -.7, -.5], curl: [.75, .9, .95, .95, .95] }
    }
    const pose: HeroPose = {
      yaw: clamp(this.head.yaw - twist, -1.15, 1.15), pitch: clamp(this.head.pitch - lean * .8, -.6, .6), roll: .03 * Math.sin(this.time * .9), eyeYaw: clamp(this.head.yaw * .2, -.3, .3), eyePitch: 0, lids: this.time % 3.4 < .14 ? [1, 1] : [0, 0], brows: this.joy > 0 ? [.6, .6] : [.1, .1],
      lean, twist, sway: beside + .02 * Math.sin(this.time * 1.1), drop: this.seat === undefined ? 1.5 + 2.5 * bounce : b.hip - this.seat - (child ? 9.6 : 17.6), fore: 0, shift: 0, breath: .3 * Math.sin(this.time * 1.6), air: (child ? 5 : 3) * bounce,
      seat: this.seat, seatWeight: this.seat === undefined ? 0 : 1, boots: [0, 0], hands: [{ layers: [], curl: [.3, .3, .3, .3, .3] }, { layers: [], curl: [.3, .3, .3, .3, .3] }],
      face: this.face, crest: .14 * Math.sin(this.time * 2.3) + bounce * .4, lock: 0, pulled: 0, drawn: 0, travelled: 0,
    }
    for (const i of [0, 1] as const) { const s = shape(i); pose.hands[i] = { layers: [{ shape: s, w: 1 }], curl: s.curl } }
    hero.apply(pose)
  }
}

export class Field implements FieldPort {
  readonly heap = heapAt
  readonly growth: Growth
  readonly fan: Fan
  readonly targets: Targets
  readonly flock: Flock
  readonly tractor: VehicleModel
  private readonly fine: T.Mesh[]
  readonly wagon = new Spreader()
  readonly load: Load
  readonly kicks: Kicks
  readonly splats: Splats
  readonly steam = new Steam()
  readonly joi: Rider
  readonly aron: Rider
  /** The great lever: 0 upright, 1 pulled right down to him. */
  pull = 0
  /** What stands in the tub, 0 to 1 heaped to double its sides. The beats of the tipping and the spreading write it. */
  full = 0
  /** Where the lens is, for grass that is far and near. */
  readonly eye = new T.Vector3()
  /** How fast the beaters turn, 0 to 1. */
  whirl = 0
  private readonly root = new T.Group()
  private readonly paint = mousse()
  /** The same out in the sun, a little drier. */
  private readonly dull = outdoors(this.paint)
  private readonly straw = new T.MeshLambertMaterial({ color: '#dcb95e', name: 'Moka · straw' })
  private readonly plain = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, name: 'Moka · field gear' })
  private readonly good: Heap
  private readonly lever = new T.Group()
  private readonly ground: (x: number, z: number) => number
  private went = 0
  private went2 = 0
  private readonly was = new T.Vector3(NaN, 0, 0)
  private readonly wasWagon = new T.Vector3(NaN, 0, 0)
  private bend = 0
  private breath = 0
  private breathing = 0
  private readonly a = new T.Vector3()
  private readonly b = new T.Vector3()
  /** The beat that has the field writes how they sit there; else they only breathe. */
  ride = { bounce: 0, up: false, leans: false, aronLooks: undefined as T.Vector3 | undefined, joiLooks: undefined as T.Vector3 | undefined }

  constructor(private readonly ctx: FieldContext, rich: 0 | 1 | 2) {
    const { root, plain, paint } = this, ground = this.ground = ctx.ground
    root.name = 'Moka · field'
    this.growth = new Growth(ground, rich)
    this.fan = new Fan(paint, this.straw, ground)
    this.targets = new Targets(ctx, paint)
    this.flock = new Flock(ground)
    // ---- the red Massey with its roof and steel frames, and a proper driver
    const car = cars.find(c => c.id === 'massey')!
    this.tractor = makeVehicle(car, { ...makeTune(car), wing: false, neon: false })
    this.tractor.clean = true
    ctx.prepareVehicle?.(this.tractor)
    this.fine = lighter(this.tractor.root)
    root.add(this.tractor.root, this.wagon.root)
    const pair = makeHeroes('bale'), stock = this.tractor.root.getObjectByName('Driver and steering wheel')
    pair.root.removeFromParent()
    this.joi = new Rider(pair.joi, 46, 1.1); this.aron = new Rider(pair.aron, undefined, 1.36)
    const sprung = stock?.parent ?? this.tractor.root
    if (stock) stock.visible = false
    const seat = new T.Group(), steering = new Parts()
    seat.position.set(0, .78, 1.02); seat.rotation.y = Math.PI
    seat.add(this.joi.root); this.seatOf = seat; this.joi.root.position.set(0, 0, 0); this.joi.root.rotation.set(0, 0, 0)
    steering.add(0x161922, new T.TorusGeometry(.20, .020, 8, 26)); for (let k = 0; k < 3; k++) steering.bar(0x8d979e, .012, [0, 0, 0], [.19 * Math.cos(k * 2.094 + .5), .19 * Math.sin(k * 2.094 + .5), 0], 6); steering.bar(0x161922, .022, [0, 0, 0], [0, 0, .34], 8)
    const rim = new T.Group(); steering.finish(rim, 'Moka · wheel', plain); rim.position.set(0, 1.55, .52); rim.rotation.set(-.55, Math.PI, 0); sprung.add(seat, rim); this.rim = rim
    // ---- in front of the tub a step, and on it the biggest lever a boy has ever had
    const deck = new Parts()
const h = bridge.high, f = bridge.z - .46, b = bridge.z + .46
    deck.box(0x5d666b, [1.7, .08, .96], [0, h - .04, bridge.z], .02); deck.box(0x2f6b45, [1.74, .16, .05], [0, h - .05, f], .02)
    for (const s of [-1, 1]) { deck.bar(0x5d666b, .045, [s * .70, .62, -2.30], [s * .70, h - .05, b - .1], 8); deck.bar(0x5d666b, .035, [s * .70, .95, -2.30], [s * .70, h - .06, f + .06], 8); for (const z of [f, b]) deck.bar(0xf3e6c8, .028, [s * .82, h, z], [s * .82, h + .60, z], 8); deck.bar(0xf3e6c8, .032, [s * .82, h + .60, f], [s * .82, h + .60, b], 8); deck.bar(0xf3e6c8, .022, [s * .82, h + .30, f], [s * .82, h + .30, b], 8) }
    deck.bar(0xf3e6c8, .032, [-.82, h + .60, f], [.82, h + .60, f], 8); deck.bar(0xf3e6c8, .022, [-.82, h + .30, f], [.82, h + .30, f], 8)
    deck.box(0x3d474c, [.18, .16, .30], [bridge.lever, h + .06, bridge.z + .04], .02)
    this.step = deck.finish(new T.Group(), 'Moka · step', plain); this.step.castShadow = true; this.wagon.body.add(this.step)
    const stick = new Parts()
    stick.bar(0xd9dde0, .032, [0, 0, 0], [0, .64, 0], 12, .026); stick.bar(0x23282c, .038, [0, .28, 0], [0, .54, 0], 12)
    const ball = (hex: number, from: number) => stick.add(hex, new T.SphereGeometry(.155, 24, 16, from, Math.PI).translate(0, .72, 0))
    ball(0x2f66c4, 0); ball(0xc8321f, Math.PI)
    stick.finish(this.lever, 'Moka · lever', plain).castShadow = true
    this.lever.position.set(bridge.lever, bridge.high + .08, bridge.z + .04); this.wagon.body.add(this.lever)
    const stand = new T.Group(); stand.position.set(-.18, bridge.high, bridge.z + .10); this.wagon.body.add(stand); stand.add(this.aron.root); this.aron.root.position.set(0, 0, 0); this.aron.root.rotation.set(0, 0, 0); stand.rotation.y = .9; this.stand = stand
    // ---- what it carries
    this.load = new Load(this.dull, { ...this.wagon.hold, wide: this.wagon.hold.wide + .12 }); this.load.root.position.set(0, this.wagon.hold.floor, this.wagon.hold.long / 2); this.wagon.body.add(this.load.root)
    this.kicks = new Kicks(this.dull); this.splats = new Splats(paint, 60)
    // ---- the good heap beside the gate
    this.good = new Heap(paint, { wide: 3.7, high: 1.35, long: 3.4 }, 4)
    this.good.root.position.set(heapAt.x, ground(heapAt.x, heapAt.z), heapAt.z); this.good.grow(0, true); root.add(this.good.root)
    root.add(this.growth.root, this.fan.root, this.targets.root, this.flock.root, this.kicks.root, this.splats.root, this.steam.root)
    ctx.root.add(root)
    this.gate(); this.clearBales()
    this.park(tipAt.x, tipAt.z + hitch.bar + hitch.pin, 0, 1, tipAt.x, tipAt.z)
    this.grown(false)
    this.update(0)
  }
  private readonly seatOf: T.Group
  private readonly step: T.Mesh
  private readonly rim: T.Group
  private readonly stand: T.Group
  /** Two posts and an open gate where the field begins. */
  private gate() {
    const p = new Parts(), g = this.ground
    for (const x of [140.6, 151.2]) { const y = g(x, -1.5); p.bar(0x7a6242, .10, [x, y - .2, -1.5], [x, y + 1.5, -1.5], 10, .09); p.oval(0x7a6242, [.09, .04, .09], [x, y + 1.5, -1.5]) }
    const y = g(152.5, -1.5)
    for (const h of [.35, .70, 1.05, 1.32]) p.bar(0xd9cdb0, .032, [151.3, y + h, -1.4], [154.6, g(154.6, .6) + h, .6], 7); p.bar(0xd9cdb0, .030, [151.4, y + .35, -1.35], [154.5, y + 1.32, .55], 7); for (const u of [.02, .98]) p.bar(0xd9cdb0, .04, [151.3 + 3.3 * u, y + .25, -1.4 + 2 * u], [151.3 + 3.3 * u, y + 1.42, -1.4 + 2 * u], 7)
    p.finish(this.root, 'Moka · gate', this.plain).castShadow = true
  }

  // ---------- the port ----------
  dock(who: Who) { return { x: tipAt.x + (who ? -5.9 : 5.9), z: tipAt.z, yaw: who ? Math.PI / 2 : -Math.PI / 2 } }
  inlet(out: T.Vector3) { const { wagon } = this; wagon.root.updateWorldMatrix(true, false); return out.set(0, wagon.hold.floor + wagon.hold.high, 0).applyMatrix4(wagon.root.matrixWorld) }
  /** One whole lump goes up out of the heap. */
  kick() { this.wagon.kick(); this.load.knock(1.1) }
  impact(strength: number) { this.wagon.bump(Math.min(3.4, strength)); this.load.knock(strength); for (let k = 0; k < 4; k++) this.steam.puff(this.inlet(this.a).add(this.b.set((k - 1.5) * .5, .4, (k % 2) - .5)), Math.min(1.6, .4 + strength * .25)) }
  hideHeap() { this.gone = true; this.good.root.visible = false }
  /** The celebration has taken the heap away. */
  private gone = false
  private lies = false
  private litres?: Ledger
  /** Told once, when it hits the ground. */
  onHeap?: () => void
  /** What stands in the tub and lies on the heap is what the books say, in the tipping as well. */
  know(litres: Ledger) { this.litres = litres; this.full = litres.of('wagon') / fieldHas; this.lies = litres.of('heap') > 0; this.good.grow(+this.lies, true) }
  grown(all: boolean) { this.growth.set(all); this.fan.clear(); this.kicks.clear(); this.splats.clear(); this.gone = this.lies = false; this.good.root.visible = true; this.good.grow(0, true); this.full = 0; this.board(false); if (all) this.targets.settle(); else this.targets.reset() }
  /** They sit there, or they sit in the lorries. With hop they come up and land on their places. */
  board(on: boolean, hop = false) { this.aron.root.visible = this.joi.root.visible = on; this.boarded = on && hop ? 0 : 9 }
  private boarded = 9
  get heapBody() { return this.good.root }
  /** The same heap as the celebration wants it: it lends the thing, throws the two into it, and hangs it here again. */
  readonly ownHeap: OwnHeap = ((good: () => Heap) => ({
    at: heapAt, get root() { return good().root }, get top() { return good().top },
    get look() { const { wide, high } = good().size; return { wide: wide / 2, high } },
    lay() { /* it lies where it lies */ },
    hit(k: 0 | 1) { good().knock(k ? 2.4 : 1.5, k ? .3 : -.3) },
    update(dt: number) { good().update(dt) },
    reset() { good().grow(1, true); good().still(); good().update(0) },
  }))(() => this.good)

  // ---------- where the two machines stand ----------
  /** The valley's own white bales that lie where the lens has to stand are away for as long as this mission. */
  private readonly bales: { mesh: T.InstancedMesh, i: number, was: T.Matrix4 }[] = []
  private clearBales() {
    let top: T.Object3D = this.ctx.root
    while (top.parent) top = top.parent
    const m = new T.Matrix4(), v = new T.Vector3(), none = new T.Matrix4().makeScale(0, 0, 0)
    top.traverse(o => {
      const mesh = o as T.InstancedMesh
      if (!mesh.isInstancedMesh || !mesh.name.endsWith('· bales')) return
      mesh.updateWorldMatrix(true, false)
      for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); v.setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld); if (Math.hypot(v.x - tipAt.x, v.z - tipAt.z) < 17) { this.bales.push({ mesh, i, was: m.clone() }); mesh.setMatrixAt(i, none); mesh.instanceMatrix.needsUpdate = true } }
    })
  }
  /** Middle of the tractor and the way it looks; the wagon hangs on its pin. Everything follows the ground. */
  park(x: number, z: number, dx: number, dz: number, wx?: number, wz?: number) {
    const { tractor, wagon } = this, px = x - dx * hitch.pin, pz = z - dz * hitch.pin
    this.lay(tractor.root, x, z, dx, dz, 1.43, 1.18, .023)
    if (wx === undefined || wz === undefined) { wx = px - dx * hitch.bar; wz = pz - dz * hitch.bar }
    const far = Math.hypot(px - wx, pz - wz), ux = (px - wx) / far, uz = (pz - wz) / far
    this.lay(wagon.root, px - ux * hitch.bar, pz - uz * hitch.bar, ux, uz, 1.6, 1.2, 0)
    if (!Number.isNaN(this.was.x)) { this.went += Math.min(1, Math.hypot(x - this.was.x, z - this.was.z)); this.went2 += Math.min(1, Math.hypot(wagon.root.position.x - this.wasWagon.x, wagon.root.position.z - this.wasWagon.z)) }
    this.bend = Math.atan2(dx * uz - dz * ux, dx * ux + dz * uz)
    this.was.set(x, 0, z); this.wasWagon.copy(wagon.root.position)
  }
  private lay(root: T.Object3D, x: number, z: number, dx: number, dz: number, front: number, rear: number, lift: number) {
    const g = this.ground, f = g(x + dx * front, z + dz * front), b = g(x - dx * rear, z - dz * rear), right = g(x - dz, z + dx), left = g(x + dz, z - dx)
    root.position.set(x, (f * rear + b * front) / (front + rear) + lift + .06, z)
    root.rotation.set(Math.atan2(f - b, front + rear), Math.atan2(-dx, -dz), Math.atan2(right - left, 2), 'YXZ')
  }
  /** The middle between the beaters in the world. */
  mouth(out: T.Vector3) { const { wagon } = this; wagon.root.updateWorldMatrix(true, false); return out.copy(wagon.mouth).applyMatrix4(wagon.root.matrixWorld) }

  update(dt: number) {
    const { tractor, wagon, load, lever, rim, stand, a, b, ride } = this, speed = dt > 0 ? this.went / dt : 0
    const { good, breathing } = this
    tractor.update(dt, Math.min(speed, 12), clamp(-this.bend * 1.6, -1, 1), false, false)
    wagon.update(dt, this.went2, this.bend); wagon.beat(this.whirl * 4.5); wagon.carry(this.full)
    this.went = this.went2 = 0
    if (this.litres && dt) {
      const { litres } = this
      this.full = litres.of('wagon') / fieldHas
      // The lump that went over the edge of the bed has come down beside the gate: there the good heap is, at once.
      if (!this.lies && litres.of('heap') > 0) { this.lies = true; good.grow(.12, true); good.grow(1); good.knock(1.6); this.splats.crown(good.root.position, 2.6, this.ground); for (let k = 0; k < 3; k++) this.steam.puff(a.copy(good.root.position).add(b.set(k - 1, 1.1, 0)), 1.2); this.onHeap?.() }
    }
    // The celebration may have borrowed it.
    const lent = good.root.parent !== this.root
    if (!this.gone && !lent) good.update(dt)
    this.boarded += dt
    const up = clamp(this.boarded / .34), hop = (1 - up) * -1.25 + .34 * Math.sin(Math.PI * clamp((this.boarded - .2) / .3))
    this.aron.root.position.y = hop; this.seatOf.position.y = .78 + hop * .8 - .13 * Math.abs(this.outOf)
    load.fill(this.full); load.update(dt)
    this.steam.update(dt); this.kicks.draw(); this.splats.update(dt)
    // It breathes while there is something in it, and so does the heap.
    this.breath += dt; this.breathing += dt
    if (this.breath > 1.4) { this.breath = 0; if (this.full > .2) this.steam.puff(this.inlet(a).add(b.set(Math.sin(breathing * 3) * .6, .5, Math.cos(breathing * 5) * .9)), .5); if (this.lies && !this.gone && !lent) this.steam.puff(a.copy(good.root.position).add(b.set(.2 * Math.sin(breathing * 7), 1.2, 0)), .6) }
    this.fan.draw()
    this.targets.update(dt, this.eye)
    // From high over the field nobody sees its bolts.
    const near = !this.eye.x || this.eye.distanceTo(tractor.root.position) < 45; if (this.fine[0]?.visible !== near) for (const m of this.fine) m.visible = near
    this.growth.update(dt, this.eye)
    this.flock.update(dt, this.eye)
    this.flock.eaten((x, z, amount) => this.growth.graze(x, z, 2.3, amount))
    if (!this.aron.root.visible) return
    lever.rotation.set(-.42 + 1.12 * this.pull, 0, .10)
    rim.rotation.z = -this.bend * 3
    // ---- the two: Jói at the wheel, Aron with both hands on the ball
    // He leans out of his cab, on the sunny side, where one sees his face.
    this.outOf += ((ride.leans ? Math.sin(tractor.root.rotation.y) : 0) - this.outOf) * -Math.expm1(-4 * dt)
    this.seatOf.position.x = .30 * this.outOf
    rim.updateWorldMatrix(true, false); lever.updateWorldMatrix(true, false)
    const { grips, holds } = this
    grips[0].set(.17, .06, 0).applyMatrix4(rim.matrixWorld); grips[1].set(-.17, .06, 0).applyMatrix4(rim.matrixWorld)
    // They look where they are going, and a good deal towards the lens that runs beside them.
    const ahead = this.c1.set(0, 1.4, -9).applyMatrix4(tractor.root.matrixWorld).lerp(this.eye, .42), back = this.c2.set(0, 3.2, 9).applyMatrix4(wagon.root.matrixWorld)
    this.joi.pose(dt, { hands: ride.up ? nothing : grips, look: ride.joiLooks ?? ahead, lean: .06, up: ride.up, beside: -.38 * this.outOf })
    stand.rotation.y = Math.PI - .25 + .30 * this.pull
    holds[0].set(0, .50, .02).applyMatrix4(lever.matrixWorld); holds[1].set(0, .36, .02).applyMatrix4(lever.matrixWorld)
    // Pulled over it lies far to his right: he drags it with that hand and holds on to the rail with the other.
    this.step.updateWorldMatrix(true, false)
    holds[1].lerp(this.rail.set(-.50, bridge.high + .63, bridge.z - .46).applyMatrix4(this.step.matrixWorld), clamp(this.pull * 1.6))
    this.aron.pose(dt, { hands: holds, look: ride.aronLooks ?? (Math.sin(this.breathing * .9) > .55 ? back : ahead), lean: .08 - .30 * this.pull, bounce: ride.bounce, up: ride.up })
  }
  private outOf = 0
  private readonly grips = [new T.Vector3(), new T.Vector3()] as const
  private readonly holds = [new T.Vector3(), new T.Vector3()] as const
  private readonly rail = new T.Vector3()
  private readonly c1 = new T.Vector3()
  private readonly c2 = new T.Vector3()
  dispose() {
    this.root.removeFromParent()
    // The step, the lever and he himself stand on a wagon that gives back only its own; and the heap may be with the celebration.
    this.root.add(this.step, this.lever, this.stand, this.load.root); this.good.root.removeFromParent()
    for (const { mesh, i, was } of this.bales) { mesh.setMatrixAt(i, was); mesh.instanceMatrix.needsUpdate = true }
    this.bales.length = 0
    this.growth.dispose(); this.fan.dispose(); this.targets.dispose(); this.flock.dispose(); this.load.dispose(); this.kicks.dispose(); this.splats.dispose(); this.good.dispose(); this.steam.dispose(); this.wagon.dispose()
    give(this.root)
    this.paint.dispose(); this.dull.dispose(); this.straw.dispose(); this.plain.dispose()
  }
}
