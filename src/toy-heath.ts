import * as T from 'three'
import { isTractor } from './cars'
import { activeGraphics } from './graphics'
import type { SceneState } from './replay'
import { roughPlan, type RoughPlan, type Toy, type ToyKind } from './rough-plan'
import type { BallState, RoughState, ToyHit } from './rough-run'
import type { SkyLight } from './sky'
import { drain, type Steps } from './steps'
import { landAt } from './terrain-height'
import { ToyBatch } from './toy-batch'
import { rememberedGround, State, ToyBodies, type BodyWish, type Shover } from './toy-bodies'
import { ToyClouds } from './toy-clouds'
import { reroll, ToyFlecks } from './toy-flecks'
import { hasToys, toyModel } from './toy-models'
import { ToyTouch } from './toy-touch'
import { HeathWater } from './toy-water'
import { ball, goal } from './toy-ball'
import { bales, pyramid } from './toy-bales'
import { gate } from './toy-gate'
import { shoes, strung } from './toy-shoes'
import { trampoline } from './toy-trampoline'
import { washing } from './toy-washing'
import { churns, drums, haystack, tubsOfFish } from './toy-yard'
import { elfstone } from './toy-elf'
import { fence } from './toy-fence'
import { drift, snowball } from './toy-snow'
import { cone, plane } from './toy-strip'
import { GoldenTurnip, turnipSpot } from './toy-turnip'
import { ditch, flowers, ramp } from './toy-wild'
import type { Track, VehicleModel } from './types'

// Everything in the heath that a car can burst, bowl over or bounce on
// (rough-plan.ts says what stands where, the race says what was hit). One
// batch of hard things, one of cloth, one of flecks and one of clouds,
// whatever a course holds. Each kind has a file of its own that stands it up
// and knows what happens to it. The picture's own affair: the race never
// reads anything here.

/** One toy where it stands. */
export interface Stand {
  readonly toy: Toy
  /** On the ground, in the middle of it. */
  readonly x: number
  readonly y: number
  readonly z: number
  /** The way a car goes through it, level, and how much the ground climbs that way and to the right of it. */
  readonly fx: number
  readonly fz: number
  readonly climb: number
  readonly slope: number
  /** Slots in the batch of hard things and in the one of cloth. */
  readonly slots: number[]
  readonly cloth: number[]
  /** Its bodies while it flies about. */
  readonly bodies: number[]
  /** A number of its own, 0 to 1. */
  readonly lot: number
  /** Metres to the nearest player, the copy that shows, and whether it shows at all. */
  near: number
  level: number
  on: boolean
  /** When it was hit, on the heath's own clock, or -1, and what hit it. */
  at: number
  hit?: ToyHit
  /** Metres right of the middle where the car went through. */
  dx: number
  /** For the kind itself. */
  step: number
}
/** What a kind of toy does. */
export interface ToyAct {
  /** Models of the hard batch and of the cloth that it needs. */
  readonly hard: readonly string[]
  readonly soft?: readonly string[]
  /** Slots it takes of either, 1 and 0 unless it says otherwise. */
  room?(toy: Toy, dark: boolean): number
  cloth?(toy: Toy): number
  /** Once broken it stays so until the race is over. */
  readonly stays?: boolean
  /** How far away it is still drawn, and where its middle and its plain copy take over. */
  readonly range: number
  readonly levels: readonly [number, number]
  /** Takes its slots and sets them up. */
  stand(h: HeathToys, s: Stand): void
  /** Puts it back as it was: at the start, and when nobody looks. */
  whole(h: HeathToys, s: Stand): void
  show(h: HeathToys, s: Stand, on: boolean, level: number): void
  hit(h: HeathToys, s: Stand, hit: ToyHit, car: Shover): void
  /** Every frame while it is near, and as long as something happens to it. */
  tick?(h: HeathToys, s: Stand, dt: number): void
}
/** Seconds after which a toy is put up again once nobody is near it. */
const mended = 14, unseen = 130

export const toyActs: Partial<Record<ToyKind, ToyAct>> = {
  gate, shoe: shoes, bale: bales, pyramid, trampoline, ball, goal, washing, haystack,
  churn: churns, drum: drums, tub: tubsOfFish, fence, flowers, ditch, ramp, elfstone, drift, snowball, cone, plane,
}
/** Drawn here as well, by toy-water.ts. */
export const toyWater: ReadonlySet<ToyKind> = new Set(['mud', 'puddle', 'pond'])

const m = new T.Matrix4(), q = new T.Quaternion(), forward = new T.Vector3()

export class HeathToys {
  readonly root = new T.Group()
  readonly stands: Stand[] = []
  readonly hard: ToyBatch
  readonly soft?: ToyBatch
  readonly bodies: ToyBodies
  flecks!: ToyFlecks
  clouds!: ToyClouds
  /** Mud, puddles, ditch water and ice. */
  water!: HeathWater
  /** The hidden one. Its found() tells the menus. */
  turnip?: GoldenTurnip
  readonly ground: (x: number, z: number) => number
  readonly plan: RoughPlan
  readonly low = activeGraphics().model === 'low'
  /** Seconds since the start, by the frames that were drawn. */
  now = 0
  readonly cars: Shover[] = []
  /** Where the balls are, and whether the race itself says so and who hit what. */
  balls?: readonly BallState[]
  told = false
  /** The breeze of the valley: a unit vector, the way it blows. */
  readonly wind = { x: -.92, z: -.39 }
  /** Where the players are; one of them twice when he is alone. */
  readonly eyes = [{ x: 0, z: 0 }, { x: 0, z: 0 }]
  /** The machines as they are drawn, in the order of the race. */
  readonly vehicles: VehicleModel[] = []
  private readonly clock = { value: 0 }
  private readonly byId: (Stand | undefined)[] = []
  private readonly pieces: number[] = []
  private readonly pieceName: string[] = []
  private readonly touch: ToyTouch
  private serial = 0
  private readonly strings: number[] = []
  private readonly busy = new Set<Stand>()

  /** The second half of the building: a menu runs it a step at a time. */
  readonly rest: Steps<void>

  constructor(readonly track: Track, readonly light: SkyLight, readonly winter: boolean, whole = true) {
    this.root.name = 'Heath toys'
    this.plan = roughPlan(track, winter)
    const land = landAt(track)
    this.ground = rememberedGround((x, z) => land.height(x, z))
    this.touch = new ToyTouch(track, this.plan)
    const kinds = new Set(this.plan.toys.map(t => t.kind)), hard = new Set<string>(), soft = new Set<string>()
    for (const kind of kinds) { const act = toyActs[kind]; act?.hard.forEach(n => hard.add(n)); act?.soft?.forEach(n => soft.add(n)) }
    const loose = this.low ? 130 : 330
    // Room for everything that stands, and for the pieces that fly.
    const room = this.plan.toys.reduce((n, t) => n + (toyActs[t.kind] ? toyActs[t.kind]!.room?.(t, light === 'aurora') ?? 1 : 0), 0)
    const spot = toyModel('turnip') && turnipSpot(track, roughPlan(track, false))   // the same place in the snow
    if (spot) hard.add('turnip')
    this.hard = new ToyBatch([...hard], room + loose + (spot ? 1 : 0), light, winter, false)
    const cloths = this.plan.toys.reduce((n, t) => n + (toyActs[t.kind]?.cloth?.(t) ?? 0), 0)
    if (soft.size) this.soft = new ToyBatch([...soft], cloths, light, winter, true)
    this.bodies = new ToyBodies(loose, this.ground)
    const first = [...hard][0]
    for (let i = 0; i < loose; i++) { this.pieces.push(this.hard.take(first)); this.pieceName.push(first) }
    this.rest = this.fill(spot)
    if (whole) drain(this.rest)
  }

  private *fill(spot: ReturnType<typeof turnipSpot>): Steps<void> {
    const { track, light, winter } = this
    yield
    for (const [i, toy] of this.plan.toys.entries()) {
      if (i % 12 === 11) yield
      this.put(toy)
    }
    yield
    this.flecks = new ToyFlecks(this.low ? 500 : 2600, this.clock)
    this.clouds = new ToyClouds(this.low ? 40 : 180, this.clock)
    yield
    this.water = new HeathWater(track, this.plan, light, winter, this.clock, this.ground)
    this.water.addTo(this.root)
    this.root.add(this.hard.mesh, this.flecks.mesh, this.clouds.mesh)
    if (this.soft) this.root.add(this.soft.mesh)
    if (spot) this.turnip = new GoldenTurnip(this, spot)
    this.root.matrixAutoUpdate = false
    this.reset()
  }

  private put(toy: Toy) {
    const act = toyActs[toy.kind]
    if (!act) return
    const { position: p, forward: f, right: r } = this.track.at(toy.s), flat = Math.hypot(f.x, f.z), c = Math.cos(toy.yaw), n = Math.sin(toy.yaw)
    const x = p.x + r.x * toy.x, z = p.z + r.z * toy.x, fx = f.x / flat * c + r.x * n, fz = f.z / flat * c + r.z * n
    const w = Math.max(.8, toy.width * .48), l = Math.max(.8, toy.length * .48), { ground } = this
    // Right of the way is (-fz, fx).
    const stand: Stand = { toy, x, z, y: ground(x, z), fx, fz, climb: (ground(x + fx * l, z + fz * l) - ground(x - fx * l, z - fz * l)) / (2 * l),
      slope: (ground(x - fz * w, z + fx * w) - ground(x + fz * w, z - fx * w)) / (2 * w), slots: [], cloth: [], bodies: [],
      lot: (Math.sin(toy.id * 91.7 + 13.1) * 43758.5453 % 1 + 1) % 1, near: Infinity, level: 2, on: false, at: -1, dx: 0, step: 0 }
    act.stand(this, stand)
    this.stands.push(stand)
    this.byId[toy.id] = stand
  }

  /** The place of a toy: x to the right, y up, -z the way through. Leaning as the ground does across, upright or not along. */
  frame(s: Stand, lie = false, out = m) {
    const e = out.elements, a = Math.hypot(1, s.slope)
    if (lie) {
      const b = Math.hypot(1, s.climb), rx = -s.fz / a, ry = s.slope / a, rz = s.fx / a, bx = -s.fx / b, by = -s.climb / b, bz = -s.fz / b
      let ux = by * rz - bz * ry, uy = bz * rx - bx * rz, uz = bx * ry - by * rx
      const l = Math.hypot(ux, uy, uz)
      ux /= l; uy /= l; uz /= l
      // Backwards again, square to both.
      const cx = ry * uz - rz * uy, cy = rz * ux - rx * uz, cz = rx * uy - ry * ux
      e[0] = rx; e[1] = ry; e[2] = rz; e[4] = ux; e[5] = uy; e[6] = uz; e[8] = cx; e[9] = cy; e[10] = cz
    } else {
      // Posts stand upright, rails follow the slope.
      e[0] = -s.fz; e[1] = s.slope; e[2] = s.fx; e[4] = 0; e[5] = 1; e[6] = 0; e[8] = -s.fx; e[9] = 0; e[10] = -s.fz
    }
    e[3] = e[7] = e[11] = 0; e[15] = 1
    e[12] = s.x; e[13] = s.y; e[14] = s.z
    return out
  }

  /** Something happened to it that the race knows nothing of: it is put right again like the rest. */
  stir(s: Stand, seat: number) {
    s.at = this.now
    s.hit ??= { toy: s.toy.id, seat, time: 0, speed: Math.hypot(this.cars[seat].vx, this.cars[seat].vz), dx: 0, away: 0, weight: 1 }
    this.busy.add(s)
  }
  /** A body that something else is drawn with. */
  unseen(s: Stand, wish: BodyWish) {
    const i = this.bodies.add(wish)
    // Whoever had it before has lost it.
    for (const other of this.busy) { const k = other.bodies.indexOf(i); if (k >= 0) other.bodies.splice(k, 1) }
    s.bodies.push(i)
    this.pieceName[i] = ''
    this.hard.show(this.pieces[i], false)
    return i
  }
  /** A loose piece of this model, still held. */
  piece(s: Stand, name: string, wish: BodyWish) {
    const i = this.unseen(s, wish)
    this.pieceName[i] = name
    this.hard.model(this.pieces[i], name, 0)
    this.hard.own(this.pieces[i], 1, 1, 1, 0)
    this.hard.act(this.pieces[i], 0, 0)
    this.hard.show(this.pieces[i], true)
    return i
  }
  /** The slot that shows a body. */
  slot(body: number) { return this.pieces[body] }
  drop(s: Stand, body: number) {
    this.bodies.free(body)
    this.hard.show(this.pieces[body], false)
    const k = s.bodies.indexOf(body)
    if (k >= 0) s.bodies.splice(k, 1)
  }

  reset() {
    this.now = this.clock.value = 0
    this.serial = 0
    this.bodies.reset()
    this.flecks.reset()
    this.clouds.reset()
    this.touch.reset()
    this.water.reset()
    this.strings.length = 0
    this.busy.clear()
    reroll(624)
    for (const slot of this.pieces) this.hard.show(slot, false)
    for (const s of this.stands) this.mend(s)
    this.turnip?.reset(this)
  }
  private mend(s: Stand) {
    s.at = -1; s.step = 0; s.hit = undefined
    s.bodies.length = 0
    this.busy.delete(s)
    toyActs[s.toy.kind]!.whole(this, s)
    toyActs[s.toy.kind]!.show(this, s, s.on, s.level)
  }

  /** Once a frame, after the machines have been set in their places. */
  update(dt: number, race: SceneState, vehicles: readonly VehicleModel[], state: RoughState | undefined, seats: number) {
    this.now += dt
    this.clock.value = this.now
    this.shovers(race, vehicles)
    // A replay keeps no record, and a race that was laid out for another season keeps the wrong one.
    const told = this.told = !!state && state.plan.toys.length === this.plan.toys.length
    this.balls = told ? state!.balls : undefined
    if (!told) this.touch.watch(race.time, race.racers)
    const news: RoughState = told ? state! : this.touch
    this.look(vehicles, seats)
    if (news.serial < this.serial) this.serial = news.serial
    for (let k = Math.max(0, news.hits.length - (news.serial - this.serial)); k < news.hits.length; k++) {
      const hit = news.hits[k], s = this.byId[hit.toy], car = this.cars[hit.seat]
      if (!s || !car) continue
      if (s.at >= 0) this.mend(s)
      s.at = this.now; s.hit = hit; s.step = 0
      s.dx = Math.max(-s.toy.width / 2, Math.min(s.toy.width / 2, (car.x - s.x) * -s.fz + (car.z - s.z) * s.fx))
      this.busy.add(s)
      toyActs[s.toy.kind]!.hit(this, s, hit, car)
    }
    this.serial = news.serial
    if (told) for (let i = 0; i < seats && i < state!.seats.length; i++) {
      const at = state!.seats[i].string
      if (at > (this.strings[i] ?? -1) && at >= 0) strung(this, i)
      this.strings[i] = at
    }
    if (dt > 0) {
      this.bodies.step(dt)
      this.follow()
    }
    for (const s of this.stands) {
      const act = toyActs[s.toy.kind]!
      if (s.on || s.at >= 0) act.tick?.(this, s, dt)
      if (s.at >= 0 && !act.stays && this.now - s.at > mended && s.near > unseen) this.mend(s)
    }
    this.water.update(this, dt)
    this.turnip?.update(this, dt, seats)
    this.hard.flush()
    this.soft?.flush()
    this.flecks.flush()
    this.clouds.flush()
  }

  private shovers(race: SceneState, vehicles: readonly VehicleModel[]) {
    let near = 0
    this.vehicles.length = 0
    for (let i = 0; i < vehicles.length; i++) {
      const c = this.cars[i] ??= { x: 0, y: 0, z: 0, fx: 0, fz: 1, vx: 0, vz: 0, wide: .92, long: 2.15, high: 1.45 }, { root } = vehicles[i], r = race.racers[i]
      this.vehicles[i] = vehicles[i]
      forward.set(0, 0, -1).applyQuaternion(root.quaternion)
      const flat = Math.hypot(forward.x, forward.z) || 1
      c.x = root.position.x; c.y = root.position.y; c.z = root.position.z
      c.fx = forward.x / flat; c.fz = forward.z / flat
      c.vx = c.fx * r.speed; c.vz = c.fz * r.speed
      const big = isTractor(r.car)
      c.wide = big ? 1.05 : r.car.id === 'motorbike' ? .4 : .92
      c.long = big ? 2 : r.car.id === 'motorbike' ? 1.1 : 2.15
      c.high = big ? 2.4 : 1.42
      if (root.visible || i === 0) this.bodies.cars[near++] = c
    }
    this.bodies.carCount = near
  }

  private look(vehicles: readonly VehicleModel[], seats: number) {
    const a = vehicles[0].root.position, b = seats > 1 ? vehicles[1].root.position : a, { eyes } = this
    eyes[0].x = a.x; eyes[0].z = a.z; eyes[1].x = b.x; eyes[1].z = b.z
    for (const s of this.stands) {
      s.near = Math.min(Math.hypot(s.x - a.x, s.z - a.z), Math.hypot(s.x - b.x, s.z - b.z))
      const act = toyActs[s.toy.kind]!, on = s.near < act.range, far = this.low ? .45 : 1, level = s.near < act.levels[0] * far ? this.low ? 1 : 0 : s.near < act.levels[1] * far ? 1 : 2
      if (on === s.on && level === s.level) continue
      s.on = on; s.level = level
      act.show(this, s, on, level)
    }
    // Pieces have copies too.
    for (let i = 0; i < this.pieces.length; i++) if (this.bodies.state[i] !== State.Free && this.pieceName[i]) {
      const x = this.bodies.x(i), z = this.bodies.z(i), d = Math.min(Math.hypot(x - a.x, z - a.z), Math.hypot(x - b.x, z - b.z))
      this.hard.show(this.pieces[i], d < 260)
      this.hard.model(this.pieces[i], this.pieceName[i], d < 20 && !this.low ? 0 : d < 70 ? 1 : 2)
    }
  }

  private follow() {
    for (let i = 0; i < this.pieces.length; i++) if (this.bodies.state[i] === State.Live || this.bodies.state[i] === State.Held) this.hard.set(this.pieces[i], this.bodies.matrix(i, m) as T.Matrix4)
  }

  /** A body starts exactly where this matrix puts its model. */
  lay(body: number, at: T.Matrix4) {
    q.setFromRotationMatrix(square(at))
    const e = at.elements
    this.bodies.place(body, e[12], e[13], e[14], q.x, q.y, q.z, q.w)
  }
  /** Where a body starts: this place in the frame of a toy, turned like it. */
  hang(body: number, frame: T.Matrix4, x: number, y: number, z: number, roll = 0, tip = 0) {
    const e = frame.elements
    q.setFromRotationMatrix(square(frame))
    if (roll) q.multiply(turn.setFromAxisAngle(axisZ, roll * Math.PI / 180))
    if (tip) q.multiply(turn.setFromAxisAngle(axisX, tip * Math.PI / 180))
    this.bodies.place(body, e[12] + e[0] * x + e[4] * y + e[8] * z, e[13] + e[1] * x + e[5] * y + e[9] * z, e[14] + e[2] * x + e[6] * y + e[10] * z, q.x, q.y, q.z, q.w)
  }
}
const turn = new T.Quaternion(), axisZ = new T.Vector3(0, 0, 1), axisX = new T.Vector3(1, 0, 0), plain = new T.Matrix4(), a0 = new T.Vector3(), a1 = new T.Vector3(), a2 = new T.Vector3()
function square(from: T.Matrix4) {
  from.extractBasis(a0, a1, a2)
  a0.normalize(); a2.crossVectors(a0, a1).normalize(); a1.crossVectors(a2, a0)
  return plain.makeBasis(a0, a1, a2)
}

/** The toys of a course, when it is open and their files are here. */
export const heathToys = (track: Track, light: SkyLight, winter: boolean) => drain(heathSteps(track, light, winter))
export function* heathSteps(track: Track, light: SkyLight, winter: boolean): Steps<HeathToys | undefined> {
  if (!hasToys()) return
  for (const act of Object.values(toyActs)) for (const name of [...act.hard, ...act.soft ?? []]) if (!toyModel(name)) return
  if (!roughPlan(track, winter).toys.some(t => toyActs[t.kind])) return
  yield
  const heath = new HeathToys(track, light, winter, false)
  yield* heath.rest
  return heath
}
