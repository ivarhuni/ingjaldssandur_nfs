import * as T from 'three'
import { measureBody } from '../camera-motion'
import { drivingSurface } from '../field-session'
import { activeGraphics } from '../graphics'
import type { SkyLight } from '../sky'
import { terrainFor } from '../terrain-height'
import type { Track } from '../types'
import { makeBales } from '../farm-bales'
import { horseCoats, horseRow } from './coats'
import { Drove, stripFor } from './drove'
import { Fold, lots, type Car, type Land, type Weather } from './flock'
import type { Party } from './fowl'
import { Herd } from './herd'
import { packOf } from './pack'
import { foldsOf, Obstacles, pastureLand, posted, type Wish } from './pasture'
import { horseWay, Rig, sheepWay } from './rig'
import { roughPlan } from '../rough-plan'
import type { BallState } from '../rough-run'
import { roostsOf } from './roost'
import { Seals, skerryFor } from './seals'
import { offingFor, Whale } from './whale'
import { BirdRig, wings, type Bird } from './wing'

// All that lives beside the road, in one place for the stage: it puts the animals
// out, moves them once a frame, and puts them back for a restart.

export interface Setting { track: Track; light: SkyLight; winter: boolean; farm: T.Object3D; still: readonly T.Object3D[]; mode: 'race' | 'tour' | 'field' }

const place = new T.Vector3(), nose = new T.Vector3(), none: readonly BallState[] = []
/** From so many metres on nobody can see that an animal moves twenty times a second and not with every picture. */
const distant = 130, beat = .045

/** Seven horses in at least five colours. */
function sevenOf(seed: number) {
  const random = lots(seed * 3 + 1), names = Object.keys(horseCoats), out: string[] = []
  while (out.length < 7) {
    const name = names[Math.floor(random() * names.length)]
    if (!out.includes(name) || out.length > 5) out.push(name)
  }
  return out.map(horseRow)
}

export class Wildlife {
  readonly root = new T.Group()
  readonly folds: Fold[]
  /** Where the sheep are now, x and z of one after the other, for whoever makes them bleat. */
  readonly places: number[] = []
  /** The horses in their field. */
  readonly drove?: Drove
  private droveDue = 0
  /** Seals on the rocks near the mouth of the river, and a whale off the shore, on the courses that run there. */
  readonly seals?: Seals
  readonly whale?: Whale
  /** The few birds high over the cliffs and the shore, and one table for each kind. */
  readonly parties: Party[] = []
  private readonly flights = new Map<Party['kind'], Herd<Bird>>()
  private readonly herd?: Herd
  private readonly horses?: Herd
  private readonly ground: (x: number, z: number) => number
  private readonly edge: (x: number, z: number) => number
  private readonly past = new WeakMap<T.Object3D, { x: number; y: number; z: number; vx: number; vy: number; vz: number; body: T.Vector4 }>()
  private readonly cars: Car[] = []
  private readonly track: Track
  private ballSize?: number

  constructor({ track, light, winter, farm, still, mode }: Setting) {
    this.root.name = 'Wildlife'
    this.track = track
    const land = terrainFor(track), pack = packOf('sheep'), weather: Weather = { rain: light === 'rain', snow: winter, night: light === 'aurora' }
    this.ground = drivingSurface(track)
    this.edge = (x, z) => land.roadEdge(x, z)
    const wish: Wish = { more: mode !== 'field', lambs: mode !== 'field' }
    const open = pastureLand(land, this.ground, wish.more ? new Obstacles(still, land).toys(track, winter) : undefined)
    const plain = activeGraphics().model !== 'high', horse = packOf('horse')
    if (horse && wish.more) {
      const sheep = posted(farm), strip = stripFor(track, { ...open, open: (x, z) => sheep.every(s => Math.hypot(s.x - x, s.z - z) > 4) && open.open(x, z) })
      if (strip) {
        this.drove = new Drove(track, open, strip, sevenOf(track.seed), track.seed * 7 + 3, weather)
        this.horses = new Herd(horse, new Rig(horse, horseWay), this.drove.horses.length, 'horse', horse.measure.tall, plain ? { near: 7, middle: 28, far: 300 } : { near: 17, middle: 55, far: 500 }, weather.night)
        for (const h of this.drove.horses) this.horses.beasts.push(h.body)
        this.root.add(this.horses.root)
      }
    }
    // No flock in the way of the horses.
    const { drove } = this, room: Land = drove ? { ...open, open: (x, z) => !drove.near(x, z, 9) && open.open(x, z) } : open
    this.folds = pack ? foldsOf(track, land, room, farm, wish).map(f => new Fold(room, f.homes, f.seed, weather)) : []
    if (wish.more) {
      this.parties = roostsOf(track, land, this.ground).filter(p => packOf(p.kind))
      for (const { kind, birds } of this.parties) {
        const body = packOf(kind)!, flight = new Herd<Bird>(body, new BirdRig(body, wings[kind]), birds.length, kind, Number(body.measure.span ?? .5) * 1.6, plain ? { near: 6, middle: 24, far: 420 } : { near: 13, middle: 48, far: 520 })
        flight.beasts.push(...birds)
        this.flights.set(kind, flight)
        this.root.add(flight.root)
      }
    }
    if (wish.more) {
      const rocks = skerryFor(track, land, () => true)
      if (rocks) this.root.add((this.seals = new Seals(rocks, light, track.seed * 23 + 7)).root)
      const sea = offingFor(track, land)
      if (sea) this.root.add((this.whale = new Whale(sea, light, track.seed * 29 + 1)).root)
    }
    const count = this.folds.reduce((n, f) => n + f.sheep.length, 0)
    if (!pack || !count) return
    this.herd = new Herd(pack, new Rig(pack, sheepWay), count, 'sheep', pack.measure.tall, plain ? { near: 9, middle: 34, far: 420 } : undefined, weather.night)
    for (const f of this.folds) for (const s of f.sheep) this.herd.beasts.push(s.body)
    this.root.add(this.herd.root)
    this.note()
  }

  /** The nth sheep, for a lens that wants to look at it. */
  at(i: number) { return this.folds.flatMap(f => f.sheep)[i]?.body }

  /** balls: what rolls over the heath by itself. A ball frightens like a car. */
  update(dt: number, vehicles: readonly { root: T.Object3D }[], eyes: readonly T.Vector3[], balls: readonly BallState[] = none) {
    if (!this.herd && !this.horses && !this.parties.length) return
    const cars = this.traffic(vehicles, dt, balls), { drove } = this
    for (const c of cars) c.led = eyes.some(e => Math.hypot(e.x - c.x, e.z - c.z) < 14)
    if (drove) {
      let seen = Infinity
      for (const e of eyes) for (const { body } of drove.horses) seen = Math.min(seen, Math.hypot(e.x - body.x, e.z - body.z))
      if (seen > 380) { if (drove.stirred) drove.reset() } else {
        this.droveDue += dt
        if (seen < distant || this.droveDue >= beat) { drove.step(this.droveDue, cars); this.droveDue = 0 }
      }
      this.horses!.update(dt, eyes, this.ground)
    }
    if (this.seals) {
      const { seals } = this
      let seen = Infinity
      for (const e of eyes) seen = Math.min(seen, Math.hypot(e.x - seals.x, e.z - seals.z))
      if (seen < 300) seals.step(dt, cars)
      else if (seals.stirred) seals.reset()
      seals.root.visible = seen < 420
    }
    if (this.whale) {
      const { whale } = this
      whale.root.visible = eyes.some(e => Math.hypot(e.x - whale.x, e.z - whale.z) < 1100)
      if (whale.root.visible) whale.step(dt, cars)
    }
    for (const fold of this.folds) {
      let seen = Infinity
      for (const e of eyes) seen = Math.min(seen, Math.hypot(e.x - fold.x, e.z - fold.z))
      // Out of sight they are back where they belong, ready for the next lap.
      if (seen > 330) { if (fold.stirred && cars.every(c => Math.hypot(c.x - fold.x, c.z - fold.z) > 120)) fold.reset(); continue }
      fold.due += dt
      if (seen > distant && fold.due < beat) continue
      fold.step(fold.due, cars)
      fold.due = 0
    }
    this.herd?.update(dt, eyes, this.ground)
    for (const party of this.parties) if (eyes.some(e => Math.hypot(e.x - party.x, e.z - party.z) < party.reach)) party.step(dt)
    for (const flight of this.flights.values()) flight.update(dt, eyes, this.ground)
    this.note()
  }

  private note() {
    let n = 0
    for (const f of this.folds) for (const { body } of f.sheep) { this.places[n++] = body.x; this.places[n++] = body.z }
    this.places.length = n
  }

  private traffic(vehicles: readonly { root: T.Object3D }[], dt: number, balls: readonly BallState[] = none) {
    const { cars } = this
    let n = 0
    for (const { root } of vehicles) {
      place.setFromMatrixPosition(root.matrixWorld)
      nose.set(0, 0, -1).transformDirection(root.matrixWorld)
      let last = this.past.get(root)
      if (!last) this.past.set(root, last = { x: place.x, y: place.y, z: place.z, vx: 0, vy: 0, vz: 0, body: measureBody(root) })
      if (dt > 0) {
        const vx = (place.x - last.x) / dt, vz = (place.z - last.z) / dt
        // A car that is put somewhere else has not driven there.
        const jumped = Math.hypot(vx, vz) > 130
        last.vx = jumped ? 0 : vx
        last.vz = jumped ? 0 : vz
        last.vy = jumped ? 0 : (place.y - last.y) / dt
        last.x = place.x
        last.y = place.y
        last.z = place.z
      }
      const flat = Math.hypot(nose.x, nose.z) || 1, { body } = last
      const car = cars[n++] ??= { x: 0, z: 0, vx: 0, vz: 0, speed: 0, half: 0, wide: 0, tall: 0, noseX: 0, noseZ: 1 }
      car.x = place.x; car.z = place.z; car.vx = last.vx; car.vz = last.vz
      car.speed = Math.hypot(last.vx, last.vz)
      car.half = Math.max(1, body.z - .45)
      car.wide = Math.max(.5, body.x - .3)
      car.low = Math.max(0, place.y - this.ground(place.x, place.z))
      car.climb = last.vy
      car.tall = Math.max(.8, Math.min(3.4, body.w + body.y - 1.5)) + car.low
      car.noseX = nose.x / flat; car.noseZ = nose.z / flat
      car.loose = this.edge(place.x, place.z) > .3
    }
    for (const b of balls) {
      const speed = Math.hypot(b.vs, b.vx)
      if (speed < 1) continue
      const { position: p, forward: f, right: r } = this.track.at(((b.s % this.track.length) + this.track.length) % this.track.length), flat = Math.hypot(f.x, f.z) || 1
      const car = cars[n++] ??= { x: 0, z: 0, vx: 0, vz: 0, speed: 0, half: 0, wide: 0, tall: 0, noseX: 0, noseZ: 1 }, round = this.ballSize ??= roughPlan(this.track, false).toys.find(t => t.kind === 'ball')?.size ?? 2.6
      car.x = p.x + r.x * b.x; car.z = p.z + r.z * b.x
      car.vx = f.x / flat * b.vs + r.x * b.vx; car.vz = f.z / flat * b.vs + r.z * b.vx
      car.speed = speed
      car.noseX = car.vx / speed; car.noseZ = car.vz / speed
      car.half = car.wide = round / 2
      car.low = b.y; car.climb = b.vy; car.tall = round + b.y
      car.led = false; car.loose = true
    }
    cars.length = n
    return cars
  }

  reset() {
    for (const f of this.folds) f.reset()
    for (const p of this.parties) p.reset()
    this.drove?.reset()
    this.seals?.reset()
    this.whale?.reset()
    this.note()
  }

  dispose() {
    this.herd?.dispose()
    this.horses?.dispose()
    for (const flight of this.flights.values()) flight.dispose()
    this.seals?.dispose()
    this.whale?.dispose()
    this.root.removeFromParent()
  }
}
