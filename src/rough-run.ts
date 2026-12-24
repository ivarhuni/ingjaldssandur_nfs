import { extraRoom, vergeEdge } from './open-verges'
import { groundKinds, roundKinds, roughPlan, toyWorth, type RoughPlan, type Toy } from './rough-plan'
import { makeTrackFrame } from './tracks'
import { landAt } from './terrain-height'
import type { Car, Track } from './types'

// What has happened to the heath in this race. The simulation writes it (solo,
// split and the LAN host alike), drawing and sound only read it.

/** One touch of one toy. A toy is back in place on the next lap, so the last touch counts. */
export interface ToyHit {
  readonly toy: number     // Toy.id
  readonly seat: number    // index into race.racers
  readonly time: number    // race seconds
  readonly speed: number   // m/s of the car
  readonly dx: number      // metres the car went right of the toy's middle, seen along the way through it
  readonly away: number    // radians from the course's forward: the way the car was going
  readonly weight: number  // 1 a car, 2.2 a tractor, .4 the motorbike
}
export interface BallState {
  readonly toy: number
  s: number                // lap station and metres right of the centreline, moving
  x: number
  y: number                // height of its underside over the ground
  vs: number
  vx: number
  vy: number
  turn: number             // metres rolled, for the picture
  scored: number           // race seconds of the last goal, -1 for none
}
export interface SeatRough {
  /** 0 to 1: what the leap home will be worth. */
  leap: number
  /** Links of the running chain, and the seconds until it ends. */
  chain: number
  left: number
  /** Race seconds of the last leap home and what it was worth. */
  home: number
  homeSize: number
  /** Four wheels are off the road. */
  out: boolean
  /** Horseshoes of the present string, and race seconds since a whole string was won (-1 never). */
  shoes: number
  string: number
  /** Race seconds of the last thing that paid, -1 for never. */
  paid: number
  /** Race seconds of the last touchdown after a flight in the heath or out of it, -1 for never. A new number is a new landing. */
  landed: number
  /** How that was: m/s down, seconds in the air, and what the leap home was worth that ended there (0 for any other hop). */
  slam: number
  aloft: number
  burst: number
}
export interface RoughState {
  readonly plan: RoughPlan
  /** Newest last; at most 64 are kept. serial counts every hit of the race, so a reader never misses one. */
  readonly hits: readonly ToyHit[]
  readonly serial: number
  /** Race seconds of the last touch of each toy, by toy id, -1 for never. */
  readonly touched: Float64Array
  readonly balls: readonly BallState[]
  readonly seats: readonly SeatRough[]
  /** Is this toy standing in its place now? */
  standing(toy: number, time: number): boolean
}

/** Seconds until the farmers have put a toy back. A lap takes about a minute. */
export const backAfter = 34
/** Links of a chain come within this many seconds of each other. */
export const chainTime = 2.5
/** How high a thing reaches, metres: whoever flies higher misses it. */
const tall = (t: Toy) => {
  switch (t.kind) {
    case 'gate': case 'haystack': case 'goal': case 'washing': case 'drift': return t.size + .3
    case 'bale': case 'ball': case 'snowball': case 'fence': return t.size
    case 'pyramid': return t.size > 6 ? 4.4 : 3.4
    case 'churn': case 'drum': case 'tub': case 'cone': return 1.2
    case 'trampoline': return 1.6
  }
  return .5
}

export interface RoughSeat {
  readonly car: Car
  distance: number
  lateral: number
  speed: number
  sideSpeed: number
  heath: number
  air: number
  /** m/s up while it flies. */
  readonly climb?: number
  readonly halfWidth: number
  readonly halfLength: number
  readonly limit: number
  readonly finished: number | null
}
/** What the heath does to the car of a person. Bots only knock things over. */
export interface RoughHand {
  throw(up: number): void
  /** Seconds of push home and how high the edge throws the car, m/s. */
  rocket(seconds: number, up: number): void
  /** 0 to 1: how slippery it is under the wheels right now. */
  soap: number
  /** 0 to 1: what waits for the leap home. It pushes a little out there already. */
  leap: number
  /** So much of the nitro bottle again, 0 to 1. */
  fill(share: number): void
  /** One item into a free pocket. */
  gift(): void
  readonly helped: boolean
}

const wrap = (d: number, lap: number) => d - Math.round(d / lap) * lap
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const pitch = 24

export class RoughRun implements RoughState {
  readonly plan: RoughPlan
  readonly hits: ToyHit[] = []
  serial = 0
  readonly touched: Float64Array
  readonly balls: BallState[]
  readonly seats: SeatRough[]
  private readonly cells: Toy[][] = []
  private readonly last: { s: number, aloft: number, fall: number, off: number, trail: number, bottle: number, over: Set<number> }[]
  private readonly frame = makeTrackFrame()
  private readonly strings: number[]

  constructor(readonly track: Track, seats: number) {
    this.plan = roughPlan(track, false)
    const { toys, trails } = this.plan
    this.touched = new Float64Array(toys.length).fill(-1)
    this.balls = toys.filter(t => t.kind === 'ball').map(t => ({ toy: t.id, s: t.s, x: t.x, y: 0, vs: 0, vx: 0, vy: 0, turn: 0, scored: -1 }))
    this.seats = Array.from({ length: seats }, () => ({ leap: 0, chain: 0, left: 0, home: -1, homeSize: 0, out: false, shoes: 0, string: -1, paid: -1, landed: -1, slam: 0, aloft: 0, burst: 0 }))
    this.last = this.seats.map(() => ({ s: NaN, aloft: 0, fall: 0, off: 0, trail: -1, bottle: 0, over: new Set<number>() }))
    this.strings = trails.map((_, i) => toys.reduce((n, t) => n + Number(t.kind === 'shoe' && t.trail === i), 0))
    const n = Math.ceil(track.length / pitch)
    for (let i = 0; i < n; i++) this.cells.push([])
    for (const t of toys) {
      const reach = t.length / 2 + Math.abs(Math.sin(t.yaw)) * t.width / 2 + (roundKinds.has(t.kind) ? 34 : 3)
      for (let i = Math.floor((t.s - reach) / pitch); i <= Math.floor((t.s + reach) / pitch); i++) this.cells[((i % n) + n) % n].push(t)
    }
  }

  standing(toy: number, time: number) {
    const at = this.touched[toy]
    return at < 0 || this.plan.toys[toy].kind !== 'fence' && time - at > backAfter
  }

  private hit(t: Toy, seat: number, p: RoughSeat, time: number, dx: number) {
    this.tell({ toy: t.id, seat, time, speed: p.speed, dx, away: Math.atan2(p.sideSpeed, Math.max(4, p.speed)),
      weight: p.car.id.startsWith('massey') ? 2.2 : p.car.id === 'motorbike' ? .4 : 1 }, this.serial + 1)
  }

  /** A hit of this race, or one that the host of a LAN race tells of. */
  tell(h: ToyHit, serial: number) {
    this.serial = serial
    if (!(h.toy in this.touched)) return
    this.touched[h.toy] = h.time
    this.hits.push(h)
    if (this.hits.length > 64) this.hits.shift()
  }

  /** Puts a ball back on its place. */
  rest(b: BallState) {
    const toy = this.plan.toys[b.toy]
    Object.assign(b, { s: toy.s, x: toy.x, y: 0, vs: 0, vx: 0, vy: 0 })
    this.touched[b.toy] = -1
  }

  /** Something nice happened to a person: it feeds the leap, more with every link of the chain. */
  pay(seat: number, worth: number, time: number) {
    const s = this.seats[seat]
    s.chain = s.left > 0 ? s.chain + 1 : 1
    s.left = chainTime
    s.paid = time
    const more = worth * (1 + .1 * Math.min(15, s.chain - 1))
    s.leap = Math.min(1, s.leap + more)
    this.last[seat].bottle += .07 * more
  }

  /** One tick of one car. hand is undefined for a rival. */
  move(dt: number, time: number, seat: number, p: RoughSeat, hand?: RoughHand) {
    const me = this.seats[seat], was = this.last[seat], lap = this.track.length, off = Math.abs(p.lateral) - p.limit
    me.left = Math.max(0, me.left - dt)
    if (!me.left) me.chain = 0
    if (hand) hand.soap = Math.max(0, hand.soap - 4 * dt)
    if (p.finished !== null) return
    const far = off > -1.2
    if (far) {
      const s = ((p.distance % lap) + lap) % lap
      for (const t of this.cells[Math.floor(s / pitch) % this.cells.length]) this.meet(dt, t, seat, p, s, time, hand)
    } else if (was.over.size) was.over.clear()
    if (!hand) return
    // A flight that ends pays by its length.
    if (p.air > .04) { was.aloft += dt; was.fall = Math.max(0, -(p.climb ?? 0)) }
    else {
      // The moment for a ring of torn turf, a nod of the lens and a thump.
      if (was.aloft > .14) {
        me.burst = me.home >= 0 && time - me.home < was.aloft + .12 ? me.homeSize : 0
        me.landed = time; me.slam = was.fall; me.aloft = was.aloft
      }
      if (was.aloft > .25 && (off > 0 || me.out)) this.pay(seat, was.aloft > .8 ? .12 : .06, time)
      was.aloft = 0
    }
    // Home: the edge of the road throws the car, and everything it has earned pushes.
    if (off > 1.4) me.out = true
    else if (me.out && off < .3) {
      me.out = false
      if (p.lateral * p.sideSpeed <= .5) {
        const size = me.leap
        me.home = time; me.homeSize = size
        hand.rocket(.4 + 1.8 * size, Math.sqrt(2 * 14 * (.3 + .9 * size)))
      }
      me.leap = 0; me.chain = me.left = 0; me.shoes = 0
    }
    hand.leap = me.leap
    if (was.bottle) { hand.fill(was.bottle); was.bottle = 0 }
  }

  private meet(dt: number, t: Toy, seat: number, p: RoughSeat, s: number, time: number, hand?: RoughHand) {
    const me = this.seats[seat], was = this.last[seat]
    if (t.kind === 'ball') return
    const ds = wrap(s - t.s, this.track.length), dx = p.lateral - t.x, c = Math.cos(t.yaw), n = Math.sin(t.yaw)
    const shoe = t.kind === 'shoe', stone = roundKinds.has(t.kind)
    // A thing one drives round is a ring, whichever way it looks.
    const u = stone ? ds : ds * c + dx * n, v = stone ? dx : -ds * n + dx * c, long = stone ? t.width : t.length
    const reachU = long / 2 + (groundKinds.has(t.kind) || t.kind === 'mud' || t.kind === 'puddle' || t.kind === 'flowers' ? 0 : p.halfLength * .8)
    const reachV = t.width / 2 + (shoe ? (hand?.helped ? 2.1 : 1.3) : p.halfWidth * .9) + (stone ? 5 : 0)
    const inside = u <= reachU + (stone ? 5 : 0) && u >= (stone ? -34 : -reachU) && Math.abs(v) <= reachV
    if (groundKinds.has(t.kind)) {
      // Ground stays: it pays once each time somebody goes over it.
      if (inside) { if (!was.over.has(t.id)) { was.over.add(t.id); this.hit(t, seat, p, time, v); if (hand) this.pay(seat, toyWorth[t.kind], time) } }
      else was.over.delete(t.id)
      return
    }
    if (!inside) { if (stone) was.over.delete(t.id); return }
    if (stone) {
      // Nobody touches the stone of the elves, a mast or a parked plane: something
      // leads every car softly round it, on the side where there is room.
      const clear = t.width / 2 + p.halfWidth + 1, out = t.x < 0 ? -1 : 1
      let side = v < 0 ? -1 : 1
      if (side === out && out * t.x + clear + p.halfWidth > vergeEdge(this.track, t.s, out)) side = -out
      const gap = clear - side * v
      if (gap > 0 && u < long / 2 + .5) {
        const need = gap / Math.max(.1, (-u - long / 2) / Math.max(8, p.speed)) - side * p.sideSpeed
        if (need > 0) p.sideSpeed += side * Math.min(need, 150 * dt)
      }
      if (t.kind === 'post' || u < -long / 2 - 5 || was.over.has(t.id)) return
      was.over.add(t.id)
      if (this.standing(t.id, time)) { this.hit(t, seat, p, time, v); if (hand) { this.pay(seat, .1, time); if (t.kind === 'elfstone') hand.gift() } }
      return
    }
    if (hand && (t.kind === 'mud' || t.kind === 'pond')) hand.soap = 1
    if (!this.standing(t.id, time)) return
    if (shoe) {
      if (Math.abs(p.air + .9 - t.size) > (hand?.helped ? 2.6 : 1.9)) return
    } else if (p.air > tall(t)) return
    this.hit(t, seat, p, time, v)
    if (t.kind === 'bale' || t.kind === 'pyramid' || t.kind === 'haystack') {
      // A tractor does not notice. A car feels it, and loses next to nothing.
      if (!p.car.id.startsWith('massey')) p.speed *= t.kind === 'pyramid' ? .965 : .985
    }
    if (!hand) return
    if (t.kind === 'trampoline') hand.throw(13.4)
    if (shoe) {
      if (was.trail !== t.trail) { was.trail = t.trail; me.shoes = 0 }
      me.shoes++
      // The last one of the string, on the edge of the road: the whole string pays again.
      if (me.shoes >= this.strings[t.trail] * .7 && this.lastShoe(t)) { me.string = time; this.pay(seat, .25, time) }
    }
    this.pay(seat, toyWorth[t.kind], time)
  }

  private lastShoe(t: Toy) {
    const next = this.plan.toys[t.id + 1]
    return next?.kind !== 'shoe' || next.trail !== t.trail
  }

  /** The balls of the heath, once a tick after every car has moved. */
  roll(dt: number, time: number, cars: readonly RoughSeat[], hands: number) {
    const { track } = this, lap = track.length
    for (const b of this.balls) {
      const toy = this.plan.toys[b.toy], r = toy.size / 2
      let near = false
      for (let i = 0; i < cars.length; i++) {
        const p = cars[i]
        if (p.finished !== null) continue
        const ds = wrap(p.distance - b.s, lap)
        if (Math.abs(ds) < 130) near = true
        if (Math.abs(ds) > p.halfLength + r + 1 || p.air > b.y + toy.size) continue
        const dx = b.x - p.lateral, along = -ds
        if (Math.abs(dx) > p.halfWidth + r || Math.abs(along) > p.halfLength + r) continue
        // Shoved: away from the car, a little faster than the car, and up. It wants to go into the goal.
        const goal = this.plan.toys.find(q => q.kind === 'goal' && q.trail === toy.trail && wrap(q.s - b.s, lap) > 4)
        const push = Math.max(9, p.speed * 1.16)
        if (b.vs < push - 1) {
          b.vs = push
          b.vy = Math.max(b.vy, 2.4 + .045 * p.speed)
          const free = p.sideSpeed + 5.5 * dx / (p.halfWidth + r)
          const aim = goal ? (goal.x - b.x) / Math.max(.4, wrap(goal.s - b.s, lap) / push) : free
          b.vx = goal ? free * .3 + aim * .7 : free
          if (time - this.touched[b.toy] > .5) { this.hit(toy, i, p, time, -dx); if (i < hands) this.pay(i, toyWorth.ball, time) }
          else this.touched[b.toy] = time
        }
        if (along >= 0) b.s = (((p.distance + p.halfLength + r) % lap) + lap) % lap
      }
      const moving = b.vs || b.vx || b.vy || b.y
      if (moving) {
        const f = track.at(b.s, this.frame), before = b.s
        b.s += b.vs * dt / clamp(1 - f.curvature * b.x, .6, 1.4)
        b.x += b.vx * dt
        b.turn += Math.hypot(b.vs, b.vx) * dt
        b.y += b.vy * dt; b.vy -= 14 * dt
        if (b.y <= 0) {
          b.y = 0
          b.vy = b.vy < -1.6 ? -.56 * b.vy : 0
          const land = landAt(track), X = f.position.x + f.right.x * b.x, Z = f.position.z + f.right.z * b.x, h = land.height(X, Z)
          b.vx -= 9 * dt * (land.height(X + f.right.x, Z + f.right.z) - h)
          b.vs -= 9 * dt * clamp(land.height(X + f.forward.x, Z + f.forward.z) - h, -.3, .3)
          const slow = Math.exp(-.34 * dt)
          b.vs *= slow; b.vx *= slow
          if (Math.hypot(b.vs, b.vx) < .35) b.vs = b.vx = 0
        }
        // It stays in its meadow: the road and the bank at the edge both send it back.
        const side = toy.x < 0 ? -1 : 1, edge = vergeEdge(track, b.s, side), room = extraRoom(track, b.s, side)
        const lo = edge - room + r + .4, hi = Math.max(lo + .2, edge - r)
        // Where the meadow ends it comes back too.
        if (room < 2 * r + 1.4 && extraRoom(track, b.s - 9 * Math.sign(b.vs), side) > room) { b.s = before; b.vs *= -.5 }
        if (side * b.x < lo) { b.x = side * lo; if (side * b.vx < 0) b.vx *= -.6 }
        if (side * b.x > hi) { b.x = side * hi; if (side * b.vx > 0) b.vx *= -.6 }
        for (const g of this.plan.toys) if (g.kind === 'goal' && g.trail === toy.trail && (b.scored < 0 || time - b.scored > 5)) {
          const a = wrap(before - g.s, lap), z = wrap(b.s - g.s, lap)
          if (a < 0 && z >= 0 && Math.abs(b.x - g.x) < g.width / 2 && b.y < g.size) {
            b.scored = time
            const by = this.hits.findLast(q => q.toy === b.toy)?.seat ?? 0
            const p = cars[by]
            this.hit(g, by, p, time, 0)
            if (by < hands) this.pay(by, toyWorth.goal, time)
            b.vs *= .3; b.vx *= .3   // the net
          }
        }
        b.s = ((b.s % lap) + lap) % lap
      }
      if (this.touched[b.toy] >= 0 && time - this.touched[b.toy] > backAfter && !near) {
        this.rest(b)
      }
    }
  }
}
