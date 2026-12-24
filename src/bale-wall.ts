import * as T from 'three'
import { activeGraphics } from './graphics'
import { aloft } from './aloft'
import { baleHalf, baleHigh, WallField, wallStacks } from './bale-wall-field'
import { isTractor } from './cars'
import { Grain } from './grains'
import { impacts } from './impact-events'
import { extraRoom } from './open-verges'
import { bodyHalf, noseAhead } from './piece-pop'
import type { SceneState } from './replay'
import { roadGround } from './road-ground'
import type { SkyLight } from './sky'
import { landAt } from './terrain-height'
import { BaleSet, type Wrap } from './toy-bale'
import { Shape, State, ToyBodies, type Shover } from './toy-bodies'
import { roll, spread } from './toy-flecks'
import { makeTrackFrame } from './tracks'
import type { Track, VehicleModel } from './types'

// Baggaveggur. Round bales stacked across the road from edge to edge, white with
// yellow tape. It looks as if there were no way through, and there is one for
// everybody: what a car meets turns to straw, what stands beside it flies out and
// ahead and rolls on over the grass, and the rest of the wall is still there for
// whoever comes next. Nobody loses a metre to it.

/** Bales on their way, at most. */
const loose = 26
/** A bale in its film: it bounces, shivers and rolls until the hill lets it lie. */
const film = { shape: Shape.Drum, hx: baleHalf, hy: baleHalf, hz: baleHigh / 2, bounce: .46, grip: .6, drag: .05, roll: .42 } as const
/** Seconds of a hop over a rival, metres it goes up, and how long before him it starts. */
const hop = { seconds: .95, high: 4.4, before: .17 } as const
const drop = { seconds: .5, from: 6 } as const
const never = Infinity
const straw = [0xc9a64f, 0xd8bd6e, 0xb48d3c, 0xe2cd8c]

const m = new T.Matrix4(), tilt = new T.Matrix4(), q = new T.Quaternion(), x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3(0, 1, 0), forward = new T.Vector3()

interface Bale {
  readonly stack: number, readonly level: number, readonly wrap: Wrap
  /** Where it stands: its middle, and which way its seam looks. */
  readonly x: number, readonly y: number, readonly z: number, readonly yaw: number
  /** Seconds into a hop over a rival, and into falling back into its place. Below zero it waits its turn, never while neither. */
  hop: number, drop: number
  /** Seconds since it last came down, and how hard. */
  since: number, knock: number
}

/** An armful of straw between a car and the lens behind it: 0 in the way, 1 well clear of it. */
export function clearOf(car: Shover, px: number, py: number, pz: number) {
  const dx = px - car.x, dz = pz - car.z, behind = -(dx * car.fx + dz * car.fz), along = Math.max(0, Math.min(1, (behind - .5) / 8))
  const aside = dx * -car.fz + dz * car.fx, over = py - car.y - (.9 + 1.7 * along), back = behind - .5 - 8 * along
  return T.MathUtils.smoothstep(Math.hypot(aside, over, back), .9, 2.1)
}

/** A whole bale beside or behind a person's car is near the lens that follows him: 0 there, 1 well ahead of it. */
export function roomy(car: Shover, px: number, pz: number) {
  const dx = px - (car.x - 6.8 * car.fx), dz = pz - (car.z - 6.8 * car.fz)
  return T.MathUtils.smoothstep(Math.hypot(dx, dz), 7.5, 12.5)
}

export class BaleWall {
  readonly root: T.Group
  readonly field: WallField
  private readonly set: BaleSet
  private readonly bales: Bale[] = []
  private readonly bodies: ToyBodies
  private readonly wraps: Wrap[] = Array(loose).fill('white')
  private readonly shiver = new Float32Array(loose)
  private readonly shaken = new Float32Array(loose).fill(9)
  private readonly age = new Float32Array(loose)
  private readonly cars: Shover[] = []
  private readonly humans = new Uint8Array(24)
  private readonly told = new Float64Array(24).fill(-1)
  private readonly middle = new T.Vector3()
  private readonly frame = makeTrackFrame()
  private clock = -Infinity
  private seats = 1

  constructor(private readonly track: Track, readonly station: number, light: SkyLight, winter: boolean) {
    const at = track.at(station, this.frame), land = landAt(track), flat = Math.hypot(at.forward.x, at.forward.z)
    this.middle.copy(at.position)
    const height = (lateral: number) => {
      const px = at.position.x + at.right.x * lateral, pz = at.position.z + at.right.z * lateral
      return Math.abs(lateral) > track.width / 2 ? land.height(px, pz) : at.position.y
    }
    const stacks = wallStacks(track.width, lateral =>
      extraRoom(track, station, lateral < 0 ? -1 : 1) > Math.abs(lateral) - track.width / 2 + 2 && Math.abs(height(lateral) - at.position.y) < .5)
    this.field = new WallField(track.length, station, stacks)
    const yaw = Math.atan2(at.forward.x / flat, at.forward.z / flat)
    stacks.forEach(({ lateral, high, taped }, i) => {
      const lot = (Math.sin(i * 12.9898 + track.seed) * 43758.5453 % 1 + 1) % 1, foot = height(lateral)
      const wrap: Wrap = taped ? 'tape' : i % 2 ? 'green' : 'white'
      for (let level = 0; level < high; level++) {
        const off = .05 * Math.sin(i * 5.1 + level * 2.3)
        this.bales.push({ stack: i, level, wrap, yaw: yaw + 6.28 * ((lot * 7 + level * .37) % 1), hop: never, drop: never, since: 9, knock: 0,
          x: at.position.x + at.right.x * lateral + at.forward.x * off, z: at.position.z + at.right.z * lateral + at.forward.z * off, y: foot + (level + .5) * baleHigh })
      }
    })
    const low = activeGraphics().model === 'low', ground = roadGround(track, station - 24, station + 190)
    this.set = new BaleSet(this.bales.length + loose, light, winter, ground, low)
    this.set.near = 5
    this.set.middle = 24
    this.set.left = (px, py, pz) => {
      let left = 1
      for (let i = 0; i < this.seats && i < this.cars.length; i++) left = Math.min(left, clearOf(this.cars[i], px, py, pz))
      return left
    }
    this.bodies = new ToyBodies(loose, ground)
    this.root = this.set.root
    this.root.name = 'Bale wall'
    this.reset()
  }

  reset() {
    this.clock = -Infinity
    this.field.reset()
    this.bodies.reset()
    this.set.reset()
    this.told.fill(-1)
    this.shaken.fill(9)
    this.bales.forEach((b, i) => { b.hop = b.drop = never; b.since = 9; this.stand(b, i) })
  }

  /** Metres a bale is above its place, in a hop over a rival or on its way back. */
  private lift(b: Bale) {
    if (b.hop >= 0 && b.hop < hop.seconds) { const u = b.hop / hop.seconds; return 4 * hop.high * u * (1 - u) * (1 + .12 * b.level) }
    if (b.drop >= 0 && b.drop < drop.seconds) { const u = b.drop / drop.seconds; return drop.from * (1 - u * u) }
    return 0
  }

  /** Puts a standing bale where it is this frame. */
  private stand(b: Bale, i: number) {
    const up = this.lift(b)
    let lean = 0
    if (b.hop >= 0 && b.hop < hop.seconds) { const u = b.hop / hop.seconds; lean = 6.283 * u * u * (3 - 2 * u) * (b.stack % 2 ? 1 : -1) }
    x.set(Math.sin(b.yaw), 0, Math.cos(b.yaw))
    y.crossVectors(z.set(0, 1, 0), x)
    m.makeBasis(x, y, z).setPosition(b.x, b.y + up, b.z)
    if (lean) m.multiply(tilt.makeRotationX(lean))
    this.set.set(i, m, b.wrap, b.knock, b.since)
  }

  private shovers(race: SceneState, vehicles: readonly VehicleModel[]) {
    const { bodies } = this
    bodies.carCount = 0
    for (let i = 0; i < vehicles.length; i++) {
      const { root } = vehicles[i], r = race.racers[i]
      const c = this.cars[i] ??= { x: 0, y: 0, z: 0, fx: 0, fz: 1, vx: 0, vz: 0, wide: .92, long: 2.15, high: 1.45 }
      forward.set(0, 0, -1).applyQuaternion(root.quaternion)
      const flat = Math.hypot(forward.x, forward.z) || 1, big = isTractor(r.car), bike = r.car.id === 'motorbike'
      c.x = root.position.x; c.y = root.position.y; c.z = root.position.z
      c.fx = forward.x / flat; c.fz = forward.z / flat
      c.vx = c.fx * r.speed; c.vz = c.fz * r.speed
      c.wide = big ? 1.05 : bike ? .4 : .92; c.long = big ? 2 : bike ? 1.1 : 2.15; c.high = big ? 2.4 : 1.42
      if (root.visible || !i) bodies.cars[bodies.carCount++] = c
    }
  }

  /** The bale leaves the wall whole, flung by this car. What lay on top of a hole goes up over the roof. */
  private fling(i: number, car: Shover, off: number, force = 1, over = 0) {
    const b = this.bales[i], { bodies } = this, k = bodies.add(film), side = off < 0 ? -1 : 1, near = Math.max(0, 1 - (Math.abs(off) - 1.6) / 3.4)
    x.set(Math.sin(b.yaw), 0, Math.cos(b.yaw))
    y.crossVectors(z.set(0, 1, 0), x)
    q.setFromRotationMatrix(m.makeBasis(x, y, z))
    bodies.place(k, b.x, b.y + this.lift(b), b.z, q.x, q.y, q.z, q.w)
    const go = (.62 + .34 * near + .12 * roll()) * force, out = side * (4.6 + 3.4 * roll() + 2.6 * near) * force * (1 - .6 * over), rx = -car.fz, rz = car.fx, spin = -5 - 8 * roll()
    bodies.go(k, car.vx * go + rx * out, (2.4 + 2.2 * Math.min(2, b.level) + 2.6 * roll() + 2.4 * near) * force + 3.5 * over, car.vz * go + rz * out,
      rx * spin + 2 * spread(), 4 * spread(), rz * spin + 2 * spread())
    this.wraps[k] = b.wrap
    this.age[k] = 0
    this.shiver[k] = .16
    this.shaken[k] = 0
    this.set.hide(i)
  }

  private burst(from: number, to: number, race: SceneState, live: boolean) {
    const { events } = this.field, racer = events.racer[from], car = this.cars[racer], r = race.racers[racer], human = !!this.humans[racer]
    if (!car) return
    let cx = 0, cy = 0, cz = 0, n = 0
    for (let e = from; e < to; e++) {
      const unit = events.unit[e], { taped, lateral } = this.field.stacks[unit]
      this.bales.forEach((b, i) => {
        if (b.stack !== unit) return
        const high = this.lift(b)
        cx += b.x; cy += Math.min(b.y, 1.8 * baleHigh + b.y - (b.level + .5) * baleHigh); cz += b.z; n++
        // What he meets turns to straw. What lies above his roof goes up and over.
        if (!taped || b.level > 1 || high > .8) this.fling(i, car, lateral - r.lateral, 1, taped ? 1 : 0)
        b.hop = b.drop = never
        if (!taped || b.level > 1 || high > .8) return
        this.set.hide(i)
        // A little faster than the car, so the straw goes ahead of it and not into the lens.
        this.set.burst(b.x + car.fx * .8, b.y, b.z + car.fz * .8, car.vx * 1.08, car.vz * 1.08, 'tape', 1, human ? .1 : 1)
      })
    }
    if (!n) return
    cx /= n; cy /= n; cz /= n
    // What leaned on them goes too: two stacks to each side for a person, one for a rival.
    const { stacks, standing } = this.field, wide = human ? 3 : 1.6
    for (let s = 0; s < stacks.length; s++) if (standing[s]) {
      const off = stacks[s].lateral - r.lateral, gap = Math.abs(off) - baleHalf - bodyHalf
      if (gap > wide || (!human && this.field.left <= 9) || this.awaited(s, racer, race)) continue
      standing[s] = 0
      this.bales.forEach((b, i) => { if (b.stack === s) { this.fling(i, car, off, 1 - .3 * Math.max(0, gap) / wide); b.hop = b.drop = never } })
    }
    const grains = aloft.air?.grains, now = aloft.air?.seconds ?? 0
    if (grains && live) for (let k = 0; k < (human ? 620 : 260); k++) {
      const go = .2 + .95 * roll(), a = 6.283 * roll(), out = 7 * roll()
      grains.add(Grain.Straw, cx + (roll() - .5) * 3.2 * -car.fz, cy + spread() * 1.1, cz + (roll() - .5) * 3.2 * car.fx, now,
        car.vx * go + Math.cos(a) * out, 1.5 + 8 * roll(), car.vz * go + Math.sin(a) * out, .035 + .07 * roll(), 5 + 7 * roll(), straw[k % 4], roll(), cy - baleHigh)
    }
    if (!live) return
    impacts.emit({ kind: 'crash', intensity: .62, cause: 'bale', x: cx, y: cy, z: cz })
    if (human) impacts.emit({ kind: 'crash', intensity: .5, cause: 'bale', seat: racer, audio: false, shake: .3, punch: 2.6, kick: .35, x: cx, y: cy, z: cz })
  }

  /** Somebody at the wheel will be there in a moment: his bales stay. */
  private awaited(stack: number, by: number, race: SceneState) {
    const L = this.track.length
    for (let h = 0; h < race.racers.length; h++) if (h !== by && this.humans[h]) {
      const o = race.racers[h], ahead = ((this.station - o.distance - noseAhead) % L + L) % L
      if (ahead < 240 && Math.abs(this.field.stacks[stack].lateral - o.lateral) < 2.6) return true
    }
    return false
  }

  /** The bales in front of a rival who may not burst them jump over him. */
  private jump(race: SceneState) {
    const L = this.track.length, { racers } = race
    for (let r = 0; r < racers.length; r++) {
      if (this.humans[r]) continue
      const { distance, speed, lateral } = racers[r], ahead = ((this.station - baleHalf - distance - noseAhead + 1) % L + L) % L
      if (speed < 4 || ahead > speed * hop.before || this.told[r] === Math.floor((distance + 40) / L)) continue
      this.told[r] = Math.floor((distance + 40) / L)
      if (!this.field.yields(0, r, racers, this.humans)) continue
      this.bales.forEach(b => {
        const s = this.field.stacks[b.stack]
        if (this.field.standing[b.stack] && Math.abs(s.lateral - lateral) < baleHalf + bodyHalf + .35 && b.hop === never) b.hop = -.02 * (1 - b.level)
      })
    }
  }

  update(dt: number, race: SceneState, vehicles: readonly VehicleModel[], seats: number) {
    const a = vehicles[0].root.position, b = seats > 1 ? vehicles[1].root.position : a
    const { racers } = race, far = Math.min(a.distanceTo(this.middle), b.distanceTo(this.middle))
    this.root.visible = far < 620
    if (!(dt > 0)) return
    this.seats = seats
    const live = race.time > this.clock
    if (live) this.clock = race.time
    this.humans.fill(0)
    for (let i = 0; i < seats; i++) this.humans[i] = 1
    this.shovers(race, vehicles)
    this.jump(race)
    const events = this.field.step(racers, dt, this.humans)
    for (let e = 0; e < events.count;) {
      let end = e + 1
      while (end < events.count && events.racer[end] === events.racer[e]) end++
      this.burst(e, end, race, live)
      e = end
    }
    if (events.restocked) this.bales.forEach((b, i) => { b.drop = -.035 * (i % 7) - .22 * b.level; b.hop = never; b.since = 9; this.set.hide(i) })
    this.bales.forEach((b, i) => {
      if (!this.field.standing[b.stack]) return
      if (b.drop !== never) {
        b.drop += dt
        if (b.drop < 0) return
        if (b.drop >= drop.seconds) { b.drop = never; b.since = 0; b.knock = .15 }
      } else if (b.hop !== never) {
        b.hop += dt
        if (b.hop >= hop.seconds) { b.hop = never; b.since = 0; b.knock = .2 }
      } else if (b.since > 3) return
      b.since += dt
      this.stand(b, i)
    })
    this.roll(dt, a, b)
    this.set.update(dt, a, b)
  }

  private roll(dt: number, a: T.Vector3, b: T.Vector3) {
    const { bodies } = this
    let any = false
    for (let k = 0; k < loose; k++) if (bodies.state[k] !== State.Free) any = true
    if (!any) return
    bodies.step(dt)
    for (let k = 0; k < loose; k++) {
      const slot = this.bales.length + k
      if (bodies.state[k] === State.Free) continue
      this.age[k] += dt
      this.shaken[k] += dt
      const px = bodies.x(k), pz = bodies.z(k), away = Math.min(Math.hypot(px - a.x, pz - a.z), Math.hypot(px - b.x, pz - b.z))
      // They lie about until nobody looks any more.
      if (this.age[k] > 20 && away > 160) { bodies.free(k); this.set.hide(slot); continue }
      const hard = Math.min(.22, bodies.knock(k) * .012)
      if (hard > .02 && hard > this.shiver[k] * Math.exp(-3.1 * this.shaken[k])) { this.shiver[k] = hard; this.shaken[k] = 0 }
      // What a person flings aside never flies past his lens as large as his car.
      let clear = 1
      for (let i = 0; i < this.seats && i < this.cars.length; i++) clear = Math.min(clear, roomy(this.cars[i], px, pz))
      this.set.set(slot, bodies.matrix(k, m, Math.max(.001, clear)) as T.Matrix4, this.wraps[k], this.shiver[k], this.shaken[k])
    }
  }
}
