import * as T from 'three'
import { measureBody } from './camera-motion'
import { activeGraphics } from './graphics'
import type { Roll } from './hay-store'
import type { SkyLight } from './sky'
import { BaleSet, balesReady, baleSize, type Wrap } from './toy-bale'
import { rememberedGround, Shape, State, ToyBodies, type Shover } from './toy-bodies'
import type { VehicleModel } from './types'

// Every bale the farmers have left in the valley, in one draw. They lie there
// for the eye: the race does not know them, so a car that leaves the road
// goes straight through. Dry hay bursts, a bale in its film is bowled over
// with everything that lay on it, and rolls until the hill lets it lie.

/** Bales that can be on the move at once. */
const loose = 32
/** How far a bale sinks into the grass under its own weight. */
const sink = .05
const film = { shape: Shape.Drum, hx: baleSize.radius, hy: baleSize.radius, hz: baleSize.half, bounce: .42, grip: .62, drag: .04, roll: .42 } as const
const place = new T.Vector3(), nose = new T.Vector3(), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), unit = new T.Vector3(1, 1, 1)
const lotOf = (x: number, z: number) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s) }

interface Bale { readonly home: T.Vector3, readonly turn: T.Quaternion, readonly wrap: Wrap, readonly lot: number, x: number, y: number, z: number, body: number, gone: boolean, knock: number, since: number, /** Drawn smaller than it is, for it is about to hit the lens. */ shy: boolean }
type Car = Pick<VehicleModel, 'root'>
/** For whoever makes more of it than straw and rags (crash-world.ts). */
export interface BaleNews {
  /** A car has hit one: it is in pieces, or on its way. */
  hit(x: number, y: number, z: number, car: Shover, burst: boolean, wrap: Wrap): void
  /** Once a frame for each that is on its way. True where it has run into something that opens it. */
  rolls(x: number, y: number, z: number, vx: number, vz: number): boolean
}

export class FieldBales {
  readonly root: T.Group
  readonly count: number
  private readonly set: BaleSet
  private readonly bodies: ToyBodies
  private readonly bales: Bale[]
  private readonly ground: (x: number, z: number) => number
  private readonly past = new WeakMap<T.Object3D, Shover>()
  /** Which bale a body belongs to. */
  private readonly owner = new Int32Array(loose).fill(-1)
  private now = 0
  /** Those a mission has cleared away (clear): a new morning does not bring them back. */
  private readonly away = new Set<number>()
  news?: BaleNews

  /** Whether bales come from here. Without the model, and below High, farm-bales.ts draws plain ones. */
  static ready = () => activeGraphics().model === 'high' && balesReady()

  /** None where nothing was left in the fields. */
  static of(rolls: readonly Roll[], light: SkyLight, winter: boolean, height: (x: number, z: number) => number) {
    // Nobody leaves dry hay out in the snow.
    const kept = winter ? rolls.filter(r => !r.straw) : rolls
    return kept.length && FieldBales.ready() ? new FieldBales(kept, light, winter, height) : undefined
  }

  private constructor(rolls: readonly Roll[], light: SkyLight, winter: boolean, height: (x: number, z: number) => number) {
    this.ground = rememberedGround(height)
    this.count = rolls.length
    this.set = new BaleSet(rolls.length, light, winter, this.ground)
    // They lie in rows: a few steps away nobody counts the folds.
    this.set.near = 9
    this.set.middle = 32
    this.root = this.set.root
    this.root.name = 'Farms · bales'
    this.root.userData.bales = this
    this.bodies = new ToyBodies(loose, this.ground)
    this.bales = rolls.map(({ origin: { x, y, z }, yaw, straw, film: colour }) => {
      const lot = lotOf(x + y, z), turn = new T.Quaternion().setFromAxisAngle(up, yaw + (lot > .5 ? Math.PI : 0)).multiply(q.setFromAxisAngle(place.set(0, 0, 1), 6.2832 * lotOf(z, x)))
      return { home: new T.Vector3(x, y + baleSize.radius - sink, z), turn, wrap: straw ? 'hay' : colour ?? 'white', lot, x, y, z, body: -1, gone: false, knock: 0, since: 0, shy: false }
    })
    this.reset()
  }

  /** The morning after: everything back where the farmer left it. */
  reset() {
    this.now = 0
    this.set.reset()
    this.bodies.reset()
    this.owner.fill(-1)
    this.bales.forEach((bale, i) => {
      Object.assign(bale, { x: bale.home.x, y: bale.home.y, z: bale.home.z, body: -1, gone: false, knock: 0, shy: false })
      if (this.away.has(i)) { bale.gone = true; this.set.hide(i) }
      else this.set.set(i, m.compose(bale.home, bale.turn, unit), bale.wrap)
    })
  }

  /** How bright their film is. */
  shade(k: number) { this.set.shade(k) }

  /** None lie within r of this place while somebody works there. What it gives back puts them where they were. */
  clear(x: number, z: number, r: number) {
    const taken = this.bales.map((b, i) => !this.away.has(i) && Math.hypot(b.home.x - x, b.home.z - z) < r ? i : -1).filter(i => i >= 0)
    for (const i of taken) { this.away.add(i); this.bales[i].gone = true; this.set.hide(i) }
    return () => { for (const i of taken) { const b = this.bales[i]; this.away.delete(i); b.gone = false; this.set.set(i, m.compose(b.home, b.turn, unit), b.wrap) } }
  }

  /** Where the farmer has left them. */
  places() { return this.bales.map(b => b.home) }

  /** Once a frame. eye and other are the lenses that look at it. */
  update(dt: number, cars: readonly Car[], eye: T.Vector3, other: T.Vector3 = eye) {
    const { bales, bodies, set, owner } = this
    this.now += dt
    this.shovers(cars, dt)
    if (dt > 0 && bodies.carCount) for (let i = 0; i < bales.length; i++) {
      const bale = bales[i]
      if (!bale.gone && (bale.body < 0 || bale.wrap === 'hay')) for (let k = 0; k < bodies.carCount; k++) if (this.reached(bale, bodies.cars[k])) { this.hit(i, bodies.cars[k]); break }
    }
    if (dt > 0) bodies.step(dt)
    for (let k = 0; k < loose; k++) {
      const i = owner[k]
      if (i < 0 || bodies.state[k] !== State.Live && !bales[i].shy) continue
      const bale = bales[i], knock = bodies.knock(k) * .011
      if (knock > .02 && knock > bale.knock * Math.exp(-3.1 * (this.now - bale.since))) { bale.knock = Math.min(.2, knock); bale.since = this.now }
      bale.x = bodies.x(k); bale.y = bodies.y(k); bale.z = bodies.z(k)
      // None of them fills the picture: it shrinks away before the lens and is whole again behind it.
      const away = Math.min(place.set(bale.x, bale.y, bale.z).distanceToSquared(eye), place.distanceToSquared(other)), full = away > 14 ? 1 : Math.max(.001, Math.min(1, (Math.sqrt(away) - 1.4) / 2.3))
      bale.shy = full < 1
      const vx = bodies.velocity(k, 0), vz = bodies.velocity(k, 2)
      if (this.news && dt > 0 && vx * vx + vz * vz > 9 && this.news.rolls(bale.x, bale.y, bale.z, vx, vz)) this.open(i, vx * -.3, vz * -.3)
      else set.set(i, bodies.matrix(k, m, full) as T.Matrix4, bale.wrap, bale.knock, this.now - bale.since)
    }
    set.update(dt, eye, other)
  }

  private shovers(cars: readonly Car[], dt: number) {
    const { bodies, past } = this
    let n = 0
    for (const { root } of cars) {
      place.setFromMatrixPosition(root.matrixWorld)
      let car = past.get(root)
      if (!car) {
        // Its measure is taken with room around it.
        const { x, y, z, w } = measureBody(root)
        past.set(root, car = { x: place.x, y: place.y, z: place.z, fx: 0, fz: 1, vx: 0, vz: 0, wide: x - .3, long: z - .45, high: y + w - 1.5 })
      }
      nose.set(0, 0, -1).transformDirection(root.matrixWorld)
      const flat = Math.hypot(nose.x, nose.z) || 1, step = Math.hypot(place.x - car.x, place.z - car.z)
      // A cut in a film moves a car without driving it.
      const drives = dt > 0 && step < 110 * dt + .2
      car.vx = drives ? (place.x - car.x) / dt : 0
      car.vz = drives ? (place.z - car.z) / dt : 0
      car.x = place.x; car.y = place.y; car.z = place.z; car.fx = nose.x / flat; car.fz = nose.z / flat
      if (drives && step > .4 * dt) bodies.cars[n++] = car
    }
    bodies.carCount = n
  }

  private reached({ x, y, z, lot }: Bale, car: Shover) {
    const dx = x - car.x, dz = z - car.z
    if (dx * dx + dz * dz > 25 || y - car.y > car.high + .5 || car.y - y > .6) return false
    const { fx, fz, wide, long } = car, reach = baleSize.radius * (.82 + .06 * lot)
    return Math.abs(dx * fx + dz * fz) < long + reach && Math.abs(dz * fx - dx * fz) < wide + reach
  }

  /** Nothing is left of it but hay. */
  private open(i: number, vx: number, vz: number) {
    const bale = this.bales[i]
    bale.gone = true
    if (bale.body >= 0) { this.owner[bale.body] = -1; this.bodies.free(bale.body); bale.body = -1 }
    this.set.hide(i)
    this.set.burst(bale.x, bale.y, bale.z, vx, vz, bale.wrap)
  }

  private hit(i: number, car: Shover) {
    const bale = this.bales[i], speed = Math.hypot(car.vx, car.vz), bursts = bale.wrap === 'hay' || speed > 52 && bale.lot > .6
    this.news?.hit(bale.x, bale.y, bale.z, car, bursts, bale.wrap)
    if (bursts) this.open(i, car.vx * .8, car.vz * .8)
    else {
      const off = (bale.x - car.x) * -car.fz + (bale.z - car.z) * car.fx, side = (off < 0 ? -1 : 1) * (2.4 + speed * (.08 + .14 * Math.min(1, Math.abs(off))))
      const go = .55 + .25 * bale.lot, body = this.let(i)
      this.bodies.go(body, car.vx * go - car.fz * side, 2.2 + speed * .07 + 1.4 * bale.lot, car.vz * go + car.fx * side, -car.fz * -speed * .5, 2 * bale.lot - 1, car.fx * -speed * .5)
      bale.knock = .2
      bale.since = this.now
    }
    // What lay on it has lost its footing, and the neighbours may be bowled over.
    for (const [j, b] of this.bales.entries()) {
      if (b.gone || b.body >= 0 || j === i) continue
      const dx = b.x - bale.x, dz = b.z - bale.z, away = Math.hypot(dx, dz)
      if (away > 3.1) continue
      const body = this.let(j)
      if (b.y - bale.y > .5) this.bodies.go(body, car.vx * .18 + dx, .8 + b.lot, car.vz * .18 + dz, 0, b.lot - .5, 0)
      else this.bodies.state[body] = State.Asleep
    }
  }

  /** It is no longer the field that holds it. */
  private let(i: number) {
    const { bodies, owner, bales } = this, bale = bales[i], body = bodies.add(film), was = owner[body]
    if (was >= 0) {
      const old = bales[was]
      old.turn.copy(this.turnOf(body)); old.body = -1
      if (old.shy) { old.shy = false; this.set.set(was, m, old.wrap) }
    }
    owner[body] = i
    bale.body = body
    const { x, y, z, w } = bale.turn
    bodies.place(body, bale.x, bale.y, bale.z, x, y, z, w)
    return body
  }
  private turnOf(body: number) { return q.setFromRotationMatrix(this.bodies.matrix(body, m) as T.Matrix4) }
}
