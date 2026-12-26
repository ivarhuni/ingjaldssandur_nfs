import { Beast, near } from './rig'

// What sheep are about. They graze round their own patch, chew, lie down, and look
// up at a car that goes by on the road. When one comes through their grass they go
// off in a line behind the one in front, and come home when it is quiet. Nothing
// here can be hurt: before a car would touch a sheep, the sheep is in the air
// above it.
//
// The game's rules know nothing of this. A race is the same with and without them.

export interface Land {
  height(x: number, z: number): number
  /** Metres from the edge of the road. Less than nothing on it. */
  roadEdge(x: number, z: number): number
  /** Dry, level, and nothing built on it. */
  open(x: number, z: number): boolean
}
/** Something that drives: where it is, how fast it goes, and half its length and width. */
export interface Car { x: number; z: number; vx: number; vz: number; speed: number; half: number; wide: number; tall: number
  /** Where its nose points. */
  noseX: number; noseZ: number
  /** Somebody drives it and looks on from behind. */
  led?: boolean
  /** It has left the road and goes through the grass. Left out, the land is asked. */
  loose?: boolean
  /** How far its belly is off the ground when it flies, and how fast it climbs. */
  low?: number; climb?: number }
/** Whether a car that is in the air stays well above whatever is so tall here, from its nose to its tail. Then nobody has to leap: they look up. */
export function flies(c: Car, x: number, z: number, high: number) {
  if (!c.low || c.low < .25) return false
  const v = Math.max(c.speed, 4), on = (x - c.x) * c.noseX + (z - c.z) * c.noseZ, long = c.half + 1.1
  const then = (t: number) => t > 0 ? c.low! + (c.climb ?? 0) * t - 8 * t * t : c.low!
  return then((on + long) / v) > high && then((on - long) / v) > high
}
export interface Home { x: number; z: number; yaw: number; size: number; coat: ArrayLike<number>; lamb?: boolean; mother?: number }
export interface Weather { rain: boolean; snow: boolean; night: boolean }

const pull = 12.5   // How fast a leap falls again. A little more than the earth's: small animals look quick.
const turn = 2 * Math.PI
const angle = (a: number) => a - turn * Math.round(a / turn)
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x

/** Out in the grass a car may come from anywhere: who sees it when, which side of its line one stands on, and how far off that. */
export interface Threat { car: Car | undefined; eta: number; miss: number; ux: number; uz: number }
/** The car off the road that is here first, if it comes within so many metres of the place. From 28 metres off they all go, and from further when it is quick. */
export function threatTo(x: number, z: number, cars: readonly Car[], land: Pick<Land, 'roadEdge'>, early: number, broad: number, out: Threat): Threat {
  out.car = undefined
  out.eta = Infinity
  for (const c of cars) {
    const rx = x - c.x, rz = z - c.z
    if (c.speed < 1.5 || Math.abs(rx) > 190 || Math.abs(rz) > 190) continue
    const ux = c.vx / c.speed, uz = c.vz / c.speed, along = rx * ux + rz * uz - c.half
    if (along < -c.half - 1.5 || along > Math.max(29, c.speed * early)) continue
    const miss = rx * uz - rz * ux, eta = Math.max(0, along) / c.speed
    if (Math.abs(miss) > c.wide + broad || eta >= out.eta || !(c.loose ?? land.roadEdge(c.x, c.z) > .3)) continue
    out.car = c
    out.eta = eta
    out.miss = miss
    out.ux = ux
    out.uz = uz
  }
  return out
}

/** Lots that fall the same way on every lap and in every replay. */
export function lots(seed: number) {
  let s = (Math.floor(seed) ^ 0x5bd1e995) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

type Act = 'graze' | 'chew' | 'lie' | 'shake' | 'play' | 'go' | 'dodge' | 'watch'

export class Sheep {
  readonly body: Beast
  act: Act = 'graze'
  /** The patch it keeps to for now. */
  spotX: number; spotZ: number
  goalX: number; goalZ: number
  speed = 0
  /** Seconds of its own clock at which it thinks of something else. */
  until = 0
  vy = 0; flight = 0; aloft = 0; flips = 0; roll = 0
  /** Seconds before a car arrives at which this one loses its nerve. */
  brave = 1
  lag = 0; hop = 0
  // What it knows of the cars, worked out once a frame.
  gap = Infinity; carX = 0; carZ = 0; eta = Infinity; miss = 0; reach = 0; awayX = 0; awayZ = 0; stare = 0
  /** Until when it runs for it, at full stretch, and when it looked over its shoulder last. */
  bolt = 0; glance = 0
  constructor(readonly home: Home, readonly index: number, seed: number) {
    this.body = new Beast(home.x, home.z, home.yaw, home.size, seed)
    this.body.coat = home.coat
    this.spotX = this.goalX = home.x
    this.spotZ = this.goalZ = home.z
  }
}

export class Fold {
  readonly sheep: Sheep[]
  readonly x: number
  readonly z: number
  mood: 'calm' | 'away' | 'back' = 'calm'
  private line: Sheep[] = []
  /** Seconds that went by since it moved last. Kept by whoever moves it. */
  due = 0
  private clock = 0
  private quiet = 0
  private rest = 0
  private random: () => number
  /** How near a car may come before they go. Some flocks only stare. */
  private nerve = 1
  private readonly threat: Threat = { car: undefined, eta: Infinity, miss: 0, ux: 0, uz: 1 }

  constructor(private readonly land: Land, readonly homes: readonly Home[], private readonly seed: number, private readonly weather: Weather) {
    this.random = lots(seed)
    this.sheep = homes.map((h, i) => new Sheep(h, i, (seed * .618034 + i * .754877) % 1))
    this.x = homes.reduce((n, h) => n + h.x, 0) / homes.length
    this.z = homes.reduce((n, h) => n + h.z, 0) / homes.length
    this.reset()
  }

  /** As it was before the race: a restart sees the same sheep in the same places. */
  reset() {
    const random = this.random = lots(this.seed)
    this.mood = 'calm'
    this.line.length = 0
    this.clock = this.quiet = this.rest = this.due = 0
    this.nerve = .55 + .7 * random()
    for (const s of this.sheep) {
      const { home, body } = s, fresh = new Beast(home.x, home.z, home.yaw, home.size, body.seed)
      fresh.coat = home.coat
      Object.assign(body, fresh)
      s.spotX = s.goalX = home.x
      s.spotZ = s.goalZ = home.z
      s.speed = s.vy = s.flight = s.aloft = s.lag = s.hop = s.stare = s.bolt = s.glance = 0
      s.brave = .46 + .5 * random()
      s.act = 'graze'
      s.until = random() * 5
      if (this.weather.rain) body.wet = 1
      if (this.weather.snow) body.snow = .45 + .4 * random()
      this.think(s, true)
    }
  }

  get stirred() { return this.mood !== 'calm' || this.sheep.some(s => s.act === 'dodge' || s.act === 'watch') }

  step(dt: number, cars: readonly Car[]) {
    if (!(dt > 0)) return
    dt = Math.min(dt, .1)
    this.clock += dt
    let nearest = Infinity
    for (const s of this.sheep) {
      this.notice(s, cars)
      nearest = Math.min(nearest, s.gap)
    }
    this.quiet = nearest > 46 ? this.quiet + dt : 0
    this.gather(nearest)
    for (const s of this.sheep) {
      this.live(s, dt, cars)
      for (const c of cars) if (s.body.air < c.tall + .12 && this.inside(s, c) && !flies(c, s.body.x, s.body.z, s.body.air + 1.15 * s.body.size)) {
        this.vault(s, c)
        s.body.air = c.tall + .12
        s.vy = Math.max(s.vy, 2)
      }
    }
  }

  // ---- what a sheep sees

  private notice(s: Sheep, cars: readonly Car[]) {
    const { body } = s
    s.gap = s.eta = Infinity
    s.miss = 9
    for (const c of cars) {
      const rx = body.x - c.x, rz = body.z - c.z, d = Math.sqrt(rx * rx + rz * rz)
      if (d < s.gap) {
        s.gap = d
        s.carX = c.x
        s.carZ = c.z
        if (s.eta === Infinity && d > .01) { s.awayX = rx / d; s.awayZ = rz / d }
      }
      if (c.speed < 1.5) continue
      const ux = c.vx / c.speed, uz = c.vz / c.speed, along = rx * ux + rz * uz
      if (along < -c.half - 1) continue
      const eta = Math.max(0, along - c.half - .6 * body.size) / c.speed
      if (eta >= s.eta) continue
      s.eta = eta
      s.miss = rx * uz - rz * ux
      s.reach = c.wide
      const side = s.miss < 0 ? -1 : 1
      s.awayX = uz * side
      s.awayZ = -ux * side
    }
  }

  // ---- the flock

  /** They stand and look at what drives by on the road. Only a car in their grass sends them off. */
  private gather(nearest: number) {
    const { sheep, line } = this
    if (this.mood === 'calm') {
      if (nearest > 8.5 * this.nerve) return
      const way = this.escape()
      if (!way) return
      this.mood = 'away'
      this.rest = 0
      line.length = 0
      line.push(...sheep.filter(s => !s.home.lamb).sort((a, b) => (b.body.x - a.body.x) * way.x + (b.body.z - a.body.z) * way.z))
      line.forEach((s, i) => { s.lag = this.clock + i * .13 + .22 * this.random(); s.act = 'go'; s.hop = 0 })
      const first = line[0] ?? sheep[0]
      first.goalX = way.toX
      first.goalZ = way.toZ
      for (const s of sheep) if (s.home.lamb) { s.act = 'go'; s.lag = this.clock + .15 * this.random() }
      return
    }
    const first = line[0]
    if (!first) { this.mood = 'calm'; return }
    if (this.mood === 'away') {
      if (first.act === 'go' && Math.hypot(first.goalX - first.body.x, first.goalZ - first.body.z) > .7) return
      if (!this.rest) {
        this.rest = this.clock + 9 + 12 * this.random()
        for (const s of sheep) { s.spotX = s.body.x; s.spotZ = s.body.z; s.act = 'graze'; s.until = this.clock + 1 + 4 * this.random() }
      }
      if (this.clock < this.rest || this.quiet < 5) return
      // Home again, the last one now in front.
      this.mood = 'back'
      line.reverse()
      line.forEach((s, i) => { s.lag = this.clock + i * .5; s.act = 'go'; s.hop = 0 })
      line[0].goalX = line[0].home.x
      line[0].goalZ = line[0].home.z
      for (const s of sheep) if (s.home.lamb) { s.act = 'go'; s.lag = this.clock + 1 }
      return
    }
    if (sheep.every(s => s.act !== 'go')) this.mood = 'calm'
  }

  /** Where they run to: away from the road, over open ground. */
  private escape() {
    const { land, x, z } = this, e = 3
    let gx = land.roadEdge(x + e, z) - land.roadEdge(x - e, z), gz = land.roadEdge(x, z + e) - land.roadEdge(x, z - e)
    if (Math.hypot(gx, gz) < .1) { const s = this.sheep.reduce((a, b) => a.gap < b.gap ? a : b); gx = s.awayX; gz = s.awayZ }
    const base = Math.atan2(gx, gz), lean = this.random() < .5 ? 1 : -1
    for (const metres of [17, 11, 7]) for (const swing of [.35, -.35, .8, -.8, 1.2, -1.2]) {
      const a = base + swing * lean, dx = Math.sin(a), dz = Math.cos(a)
      let fine = true
      for (let d = 3; d <= metres + 2 && fine; d += 3) fine = land.open(x + dx * d, z + dz * d)
      if (fine) return { x: dx, z: dz, toX: x + dx * metres, toZ: z + dz * metres }
    }
  }

  // ---- one sheep

  private send(s: Sheep, x: number, z: number, pace: number) {
    s.act = 'go'
    s.goalX = x
    s.goalZ = z
    s.hop = pace
    s.lag = this.clock
  }

  private live(s: Sheep, dt: number, cars: readonly Car[]) {
    const { body, home } = s, { clock } = this
    // Whatever else happens, nobody is touched.
    for (const c of cars) if ((this.inside(s, c) || this.coming(s, c)) && !flies(c, body.x, body.z, 1.35 * body.size)) { this.vault(s, c); break }
    // A car in the grass: the flock bursts apart in front of it, each to its own side.
    if (clock > s.glance) {
      const t = threatTo(body.x, body.z, cars, this.land, 1 + s.brave + .4 * body.lying, s.bolt > clock ? 3 : 6.5, this.threat)
      if (t.car) {
        const fresh = s.bolt < clock
        this.scatter(s, t)
        s.glance = clock + .22
        if (fresh && !s.aloft) {
          this.leap(s, 2.2 + 1.1 * this.random(), 0)
        }
      }
    }
    if (s.aloft) return this.fly(s, dt)

    // Out of the way, each when its own nerve goes.
    const wide = s.reach + 1.7
    if (s.act !== 'dodge' && s.eta < s.brave && Math.abs(s.miss) < wide && s.gap < 90) {
      const off = this.aside(s)
      s.goalX = off.x
      s.goalZ = off.z
      s.act = 'dodge'
      s.until = clock + 3
      this.leap(s, 2.7 + .8 * this.random(), 0)
      return this.fly(s, dt)
    }
    let pace = 0, sharp = 2.6, graze = 0, lie = 0, shake = 0, chew = 0, alarm = 0
    const watch = s.gap < 80 || s.eta < 3.2
    s.stare = watch ? clock + .8 + body.seed : s.stare
    const staring = s.stare > clock
    switch (s.act) {
      case 'dodge': {
        const left = Math.hypot(s.goalX - body.x, s.goalZ - body.z)
        pace = left > .5 ? s.bolt > clock ? 7.4 : 6.2 : 0
        sharp = s.bolt > clock ? 12 : 9
        alarm = 1
        if (left <= .5 || clock > s.until) {
          s.act = 'watch'
          s.bolt = 0
          s.spotX = body.x
          s.spotZ = body.z
          s.until = clock + 1.5 + 3 * this.random()
          s.lag = this.random()
        }
        break
      }
      case 'watch':
        // Safe on the verge. It looks after the car, shakes itself and has a bite.
        if (clock > s.until) { graze = staring ? 0 : 1; if (this.quiet > 6) this.send(s, home.x, home.z, .8) }
        else if (clock > s.until - 1.1 && !staring) shake = 1
        break
      case 'go': {
        if (clock < s.lag) { alarm = .6; break }
        const lead = this.ahead(s), hurry = this.mood === 'away'
        if (lead) {
          const gap = (home.lamb ? 1.0 : 1.5) * lead.body.size, side = home.lamb ? (body.seed > .5 ? .8 : -.8) : 0
          const sn = Math.sin(lead.body.yaw), cs = Math.cos(lead.body.yaw)
          s.goalX = lead.body.x - sn * gap + cs * side
          s.goalZ = lead.body.z - cs * gap - sn * side
          const left = Math.hypot(s.goalX - body.x, s.goalZ - body.z)
          pace = clamp(lead.speed + (left - .25) * 1.6, 0, hurry ? 6 : 2.7)
          if (this.mood === 'back' && Math.hypot(home.x - body.x, home.z - body.z) < 6) this.send(s, home.x, home.z, .8)
          if (left < .4 && lead.speed < .2 && lead.act !== 'go') this.settle(s)
        } else {
          const left = Math.hypot(s.goalX - body.x, s.goalZ - body.z)
          pace = s.hop || (hurry ? (s.gap < 26 ? 4.6 : 2.5) : 1.15)
          if (left < .35) { if (this.mood === 'away') s.act = 'watch'; else this.settle(s) }
        }
        sharp = hurry ? 5 : 2.6
        alarm = hurry ? .8 : 0
        break
      }
      case 'play': {
        const mum = this.mother(s), a = clock * 1.5 * (body.seed > .5 ? 1 : -1) + body.seed * 9
        s.goalX = mum.body.x + Math.sin(a) * 2.6
        s.goalZ = mum.body.z + Math.cos(a) * 2.6
        pace = 3.1
        sharp = 6
        if (clock > s.lag) { this.leap(s, 1.9 + 1.2 * this.random(), 0); s.lag = clock + s.flight + .12 + .5 * this.random() }
        if (clock > s.until) this.think(s)
        break
      }
      default: {
        if (clock > s.until && !staring) this.think(s)
        const left = Math.hypot(s.goalX - body.x, s.goalZ - body.z)
        lie = s.act === 'lie' ? 1 : 0
        shake = s.act === 'shake' && clock > s.until - 1.15 ? 1 : 0
        chew = s.act === 'chew' || lie ? 1 : 0
        if (s.act === 'graze') { graze = 1; pace = left > .3 ? .42 : 0 }
        // A lamb never lets its mother get far.
        if (home.lamb && s.act !== 'lie' && left > 2.6) pace = left > 6 ? 3 : 1.4
      }
    }
    const curious = body.seed < .82
    if (staring && curious && !lie) { graze = 0; if (s.act === 'graze' && s.gap < 40 && !home.lamb) pace = 0 }
    if (staring && curious) { body.look = 1; body.lookX = s.carX; body.lookZ = s.carZ; body.lookY = body.y + .7 } else body.look = 0
    body.graze = graze
    body.lie = lie
    body.shake = shake
    body.chew = chew
    body.perk = near(body.perk, staring && curious ? 1 : 0, 6, dt)
    body.alarm = near(body.alarm, alarm, 8, dt)
    // Half of them turn round to see better: two eyes and two ears towards the road.
    if (staring && !pace && !lie && s.act !== 'dodge' && s.act !== 'go' && body.seed > .3 && curious) {
      const off = angle(Math.atan2(s.carX - body.x, s.carZ - body.z) - body.yaw), over = Math.abs(off) - .55
      if (over > 0) body.yaw += Math.sign(off) * Math.min(over, (home.lamb ? 3 : 1.9) * dt)
    }
    this.walk(s, pace, sharp, dt)
    this.blink(s)
    body.air = body.tuck = body.spin = body.twist = 0
  }

  private inside(s: Sheep, c: Car) {
    const { x, z, size } = s.body, rx = x - c.x, rz = z - c.z
    return Math.abs(rx * c.noseX + rz * c.noseZ) < c.half + .62 * size && Math.abs(rx * c.noseZ - rz * c.noseX) < c.wide + .36 * size
  }
  /** Whether the car is here in a third of a second, and this sheep too. */
  private coming(s: Sheep, c: Car) {
    if (c.speed < .8) return false
    const { body } = s, ux = c.vx / c.speed, uz = c.vz / c.speed, rx = body.x - c.x, rz = body.z - c.z
    const along = rx * ux + rz * uz, reach = c.half + .62 * body.size
    if (along < 0 || along > reach + c.speed * .32) return false
    const broad = c.wide + .36 * body.size, now = rx * uz - rz * ux, eta = Math.max(0, along - reach) / c.speed
    const then = now + (body.vx * uz - body.vz * ux) * eta
    return Math.min(Math.abs(now), Math.abs(then)) < broad || now * then < 0
  }
  /** Off to the side of a car in the grass, and on ahead of it a little, where there is room. */
  private scatter(s: Sheep, t: Threat) {
    const { body } = s, { land } = this, near = Math.abs(t.miss) < .35, side = near ? (body.seed > .5 ? 1 : -1) : Math.sign(t.miss)
    const far = Math.max(3, t.car!.wide + 5.5 + 5 * body.seed - Math.abs(t.miss))
    s.act = 'dodge'
    s.bolt = this.clock + 1.6
    s.until = this.clock + 2.4
    for (const way of [side, -side]) for (const on of [.55, 1.3, -.3]) {
      const x = body.x + (t.uz * way + t.ux * on) * far, z = body.z + (-t.ux * way + t.uz * on) * far
      s.goalX = x
      s.goalZ = z
      if (land.open(x, z) && land.open((x + body.x) / 2, (z + body.z) / 2)) return
    }
    // Nowhere to go but straight aside. If that is not enough it goes over the roof.
    s.goalX = body.x + t.uz * side * 4
    s.goalZ = body.z - t.ux * side * 4
  }
  /** Up and over the roof, head over heels. */
  private vault(s: Sheep, c: Car) {
    if (s.aloft && s.flips) return
    this.leap(s, Math.sqrt(2 * pull * (c.tall + 1.05)), 1)
  }

  private blink(s: Sheep) {
    const every = 2.6 + 3 * s.body.seed, t = (this.clock + s.body.seed * 11) % every
    s.body.blink = t < .16 ? Math.sin(Math.PI * t / .16) : 0
  }

  /** Turns towards its goal and goes there at a pace. It never walks sideways. */
  private walk(s: Sheep, pace: number, sharp: number, dt: number) {
    const { body } = s
    let dx = s.goalX - body.x, dz = s.goalZ - body.z
    const left = Math.hypot(dx, dz)
    if (pace > 0 && left > .02) {
      dx /= left
      dz /= left
      // A little room between one fleece and the next.
      for (const o of this.sheep) {
        if (o === s) continue
        const ox = body.x - o.body.x, oz = body.z - o.body.z, d = Math.sqrt(ox * ox + oz * oz), room = .62 * (body.size + o.body.size)
        if (d > 1e-3 && d < room) { const k = 1.4 * (1 - d / room) / d; dx += ox * k; dz += oz * k }
      }
      const off = angle(Math.atan2(dx, dz) - body.yaw), most = sharp * dt
      body.yaw += clamp(off, -most, most)
      pace *= Math.max(pace > 3 ? .35 : .06, Math.cos(clamp(off, -1.5, 1.5)))
      pace = Math.min(pace, .25 + left * 2.4)
    } else pace = 0
    // Nobody walks off lying down.
    if (body.lying > .3) pace = 0
    const eager = pace > s.speed ? (sharp > 5 ? 26 : 3.4) : (sharp > 5 ? 14 : 4.5)
    s.speed += clamp(pace - s.speed, -eager * dt, eager * dt)
    body.vx = Math.sin(body.yaw) * s.speed
    body.vz = Math.cos(body.yaw) * s.speed
    body.x += body.vx * dt
    body.z += body.vz * dt
  }

  private leap(s: Sheep, up: number, flips: number) {
    s.vy = up
    s.aloft = 1e-6
    s.flight = 2 * up / pull
    s.flips = flips
    s.roll = flips ? 0 : (this.random() - .5) * .5
  }

  private fly(s: Sheep, dt: number) {
    const { body } = s
    s.aloft += dt
    s.vy -= pull * dt
    body.air += s.vy * dt
    const share = Math.min(1, s.aloft / s.flight), arc = Math.sin(Math.PI * share)
    if (s.flips) {
      const e = share * share * (3 - 2 * share)
      body.spin = -turn * s.flips * e
      body.tuck = Math.min(1, arc * 2.2)
    } else {
      body.twist = s.roll * arc
      body.tuck = .35 * arc
    }
    body.graze = body.lie = body.shake = 0
    body.look = 0
    body.alarm = near(body.alarm, s.flips || s.act === 'dodge' ? 1 : 0, 9, dt)
    if (s.act === 'dodge' || s.act === 'play' || s.act === 'go') this.walk(s, s.act === 'dodge' ? s.bolt > this.clock ? 7.4 : 6.2 : 3.1, s.act === 'dodge' ? s.bolt > this.clock ? 12 : 9 : 5, dt)
    else {
      s.speed = near(s.speed, 1.6, 4, dt)
      body.x += (body.vx = Math.sin(body.yaw) * s.speed) * dt
      body.z += (body.vz = Math.cos(body.yaw) * s.speed) * dt
    }
    if (body.air > 0) return
    body.air = body.tuck = body.spin = body.twist = 0
    body.bounce = 1.5 + .3 * -s.vy
    s.aloft = 0
    if (s.flips && s.act !== 'go') {
      // On its feet again, and off to the side with it.
      const off = this.aside(s)
      s.goalX = off.x
      s.goalZ = off.z
      s.act = 'dodge'
      s.until = this.clock + 2.5
    }
  }

  /** Where to skip to: out of the line of the car. */
  private aside({ body, reach, miss, awayX, awayZ }: Sheep) {
    const far = Math.max(1.2, reach + 2.6 - Math.abs(miss))
    return { x: body.x + awayX * far, z: body.z + awayZ * far }
  }

  private mother(s: Sheep) { return this.sheep[s.home.mother ?? 0] ?? s }
  private ahead(s: Sheep): Sheep | undefined {
    if (s.home.lamb) return this.mother(s)
    const i = this.line.indexOf(s)
    return s.hop ? undefined : i > 0 ? this.line[i - 1] : undefined
  }

  private settle(s: Sheep) {
    s.hop = 0
    s.act = 'chew'
    s.spotX = s.body.x
    s.spotZ = s.body.z
    s.until = this.clock + .5 + 2 * this.random()
  }

  /** Something else to do, from what sheep do all day. */
  private think(s: Sheep, first = false) {
    const { random, weather, clock } = this, { home, body } = s, lot = random()
    s.hop = 0
    if (home.lamb) {
      const mum = this.mother(s)
      if (mum !== s && mum.act !== 'lie' && !weather.night && lot < .42 && !first) { s.act = 'play'; s.until = clock + 3 + 4 * random(); s.lag = clock; return }
      s.act = lot < .72 ? 'graze' : lot < .86 ? 'chew' : 'lie'
      s.until = clock + 3 + 6 * random()
      const a = turn * random(), m = mum.body
      s.goalX = m.x + Math.sin(a) * 1.25
      s.goalZ = m.z + Math.cos(a) * 1.25
      return
    }
    // Left behind somewhere: home first, at a walk.
    if (this.mood === 'calm' && this.quiet > 6 && Math.hypot(body.x - home.x, body.z - home.z) > 6) return this.send(s, home.x, home.z, .8)
    const rest = weather.night ? .6 : weather.rain ? .08 : .2
    if (lot < rest) { s.act = 'lie'; s.until = clock + 16 + 30 * random(); if (first) body.lying = 1; return }
    if (lot < rest + (weather.rain ? .16 : .035)) { s.act = 'shake'; s.until = clock + 1.25; return }
    if (lot < rest + .24) { s.act = 'chew'; s.until = clock + 3 + 6 * random(); return }
    s.act = 'graze'
    s.until = clock + 5 + 9 * random()
    if (first || random() < .4) return
    // On to the next tuft, never on top of a neighbour.
    for (let tries = 0; tries < 5; tries++) {
      const a = body.yaw + (random() - .5) * 2.4, d = .7 + 1.7 * random()
      const x = body.x + Math.sin(a) * d, z = body.z + Math.cos(a) * d
      if (Math.hypot(x - s.spotX, z - s.spotZ) > 3.6 || !this.land.open(x, z)) continue
      if (this.sheep.some(o => o !== s && !o.home.lamb && Math.hypot(o.goalX - x, o.goalZ - z) < 1.35)) continue
      s.goalX = x
      s.goalZ = z
      return
    }
    s.goalX = s.spotX
    s.goalZ = s.spotZ
  }
}
