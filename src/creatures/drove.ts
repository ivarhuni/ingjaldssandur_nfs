import type { Track } from '../types'
import { flies, lots, threatTo, type Car, type Land, type Threat, type Weather } from './flock'
import { Beast, near } from './rig'

// Seven horses that graze in a field beside the road and take no notice of whoever
// drives by. Only when a car comes through their own grass do they step aside.

const step = 6, turn = 2 * Math.PI, pull = 12.5
const angle = (a: number) => a - turn * Math.round(a / turn)
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x

/** A strip of open ground beside the road: metres along the course, and how far from its middle at every sixth metre. */
export interface Strip { from: number; side: 1 | -1; off: readonly number[] }
export const lengthOf = (s: Strip) => (s.off.length - 1) * step

/** The best field beside a course: long, level, and near enough to see the manes. */
export function stripFor(track: Track, land: Land, least = 170, most = 440, apart = [9.5, 11, 12.5, 14, 16, 18.5, 21.5], gap = 5.5): Strip | undefined {
  const half = track.width / 2, rows = Math.floor(track.length / step), lanes = apart.map(o => half + o)
  let best: Strip | undefined, worth = 0
  for (const side of [1, -1] as const) {
    const open: boolean[][] = []
    for (let r = 0; r < rows; r++) {
      const { position: p, right } = track.at(r * step)
      open.push(lanes.map(o => [-1.4, 0, 1.4].every(d => land.open(p.x + right.x * side * (o + d), p.z + right.z * side * (o + d)))
        // The road comes back on itself: the grass of one stretch is the asphalt of another.
        && land.roadEdge(p.x + right.x * side * o, p.z + right.z * side * o) > gap))
    }
    for (let r = 12; r < rows - 12; r += 3) {
      const off: number[] = []
      let lane = open[r].indexOf(true)
      if (lane < 0) continue
      let cost = 0
      for (let k = r; k < rows - 8 && off.length * step < most; k++) {
        const next = [lane, lane - 1, lane + 1].find(l => open[k][l] && (k + 1 >= rows || open[k + 1][l] !== undefined))
        if (next === undefined) break
        lane = next
        off.push(lanes[lane])
        cost += lanes[lane] - lanes[0]
      }
      const long = (off.length - 1) * step, value = long - cost * .55
      if (long >= least && value > worth) { worth = value; best = { from: r * step, side, off } }
    }
  }
  if (!best) return
  // Even out the steps from one lane to the next.
  const { off } = best
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < off.length - 1; i++) (off as number[])[i] = (off[i - 1] + 2 * off[i] + off[i + 1]) / 4
  return best
}

export interface Runner {
  body: Beast; coat: ArrayLike<number>
  u: number; w: number; v: number
  homeU: number; homeW: number
  goalU: number; goalW: number; until: number; mood: 'graze' | 'shake' | 'stroll'
  air: number; vy: number
  readonly bolt: Bolt
}

/** Metres along a strip and across it, and the same place in the world. */
export class Run {
  readonly long: number
  /** The place that at() found last. */
  readonly place = { x: 0, z: 0, yaw: 0 }
  private readonly line: { x: number; z: number }[] = []
  constructor(private readonly track: Track, private readonly land: Land, readonly strip: Strip) {
    this.long = lengthOf(strip)
    for (let u = 0; u <= this.long; u += step) { const { x, z } = this.at(u, 0); this.line.push({ x, z }) }
  }
  at(u: number, w: number) {
    const { track, strip, place } = this, k = clamp(u / step, 0, strip.off.length - 1.001), i = Math.floor(k), f = k - i
    const { position, right, forward } = track.at(strip.from + u), off = strip.side * (strip.off[i] + (strip.off[i + 1] - strip.off[i]) * f + w)
    place.x = position.x + right.x * off
    place.z = position.z + right.z * off
    place.yaw = Math.atan2(forward.x, forward.z)
    return place
  }
  open(u: number, w: number) { const { x, z } = this.at(u, w); return this.land.open(x, z) }
  /** Whether a place lies in the field. */
  near(x: number, z: number, metres: number) { return this.line.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (metres + step) ** 2) }
}

/** Which way somebody on a strip runs from a car in the grass, and until when. */
export interface Bolt { until: number; yaw: number }
const seen: Threat = { car: undefined, eta: Infinity, miss: 0, ux: 0, uz: 1 }
/**
 * Clear of a car that has left the road. At a run already it swerves out of its line, from a
 * standing start it goes off to the side. Never towards the road if there is another way.
 */
export function boltFrom(bolt: Bolt, h: { body: Beast; u: number; w: number; v: number }, clock: number, cars: readonly Car[], land: Land, run: Run, early: number): boolean {
  const { body, u, w } = h, t = threatTo(body.x, body.z, cars, land, early, clock < bolt.until ? 2.6 : 4, seen)
  if (t.car) {
    const side = Math.abs(t.miss) < .4 ? run.strip.side * (t.ux * Math.sin(run.at(u, w).yaw) + t.uz * Math.cos(run.place.yaw) > 0 ? -1 : 1) : Math.sign(t.miss), lean = clamp(1.2 - h.v / 34, .42, 1.2)
    const { x, z, yaw } = run.at(u, w), ahead = Math.atan2(t.ux, t.uz)
    let best = -Infinity
    for (const way of [side, -side]) {
      const a = ahead + way * lean, dx = Math.sin(a), dz = Math.cos(a), out = w - 7 * Math.sin(a - yaw) * run.strip.side
      const worth = (way === side ? 1 + Math.abs(t.miss) : 0) + (land.open(x + dx * 7, z + dz * 7) ? 2 : 0) + (land.open(x + dx * 3.5, z + dz * 3.5) ? 2 : 0) + (out > -4.5 ? 5 : 0)
      if (worth > best) { best = worth; bolt.yaw = a }
    }
    bolt.until = clock + .75
  }
  return clock < bolt.until
}

/** Whoever can jump: how high it is over the ground or over what it stands on, and how fast it goes up. */
export interface Leaper { body: Beast; air: number; vy: number }
/** A car where an animal is: it goes over it like a fence, whatever the car does. One that flies over its head it leaves alone. */
export function leapOver(h: Leaper, cars: readonly Car[], dt: number, floor = 0, tallest = 1.2) {
  const { body } = h
  for (const c of cars) {
    const rx = body.x - c.x, rz = body.z - c.z, on = Math.abs(rx * c.noseX + rz * c.noseZ), across = Math.abs(rx * c.noseZ - rz * c.noseX)
    if (on > c.half + 1.2 + c.speed * .34 || across > c.wide + .75 || flies(c, body.x, body.z, h.air + tallest * body.size)) continue
    if (h.air <= floor) { h.vy = Math.sqrt(2 * pull * (c.tall + .9)); h.air = floor + 1e-3 }
    if (on < c.half + 1.2 && h.air < c.tall + .15) { h.air = c.tall + .15; h.vy = Math.max(h.vy, 2.5) }
  }
  if (h.air <= floor && !h.vy) { h.air = body.air = floor; body.tuck = 0; return }
  h.vy -= pull * dt
  h.air = Math.max(floor, h.air + h.vy * dt)
  body.air = h.air
  body.tuck = Math.min(1, (h.air - floor) * 1.6)
  if (h.air <= floor) { h.vy = 0; body.bounce = 1.6 }
}

export class Drove {
  readonly horses: Runner[]
  readonly x: number
  readonly z: number
  private clock = 0
  private random: () => number
  private readonly run: Run
  private readonly long: number

  constructor(track: Track, private readonly land: Land, readonly strip: Strip, coats: readonly ArrayLike<number>[], private readonly seed: number, private readonly weather: Weather) {
    this.random = lots(seed)
    this.run = new Run(track, land, strip)
    this.long = this.run.long
    this.horses = coats.map((coat, i) => ({ body: new Beast(0, 0, 0, 1, (i * .618 + .13) % 1), coat, u: 0, w: 0, v: 0, homeU: 0, homeW: 0, goalU: 0, goalW: 0, until: 0, mood: 'graze', air: 0, vy: 0, bolt: { until: 0, yaw: 0 } }))
    this.reset()
    this.x = this.horses.reduce((n, h) => n + h.body.x, 0) / coats.length
    this.z = this.horses.reduce((n, h) => n + h.body.z, 0) / coats.length
  }

  reset() {
    const random = this.random = lots(this.seed)
    this.clock = 0
    const taken: { u: number; w: number }[] = []
    for (const h of this.horses) {
      let u = 0, w = 0
      for (let tries = 0; tries < 40; tries++) {
        u = 14 + 34 * random()
        w = -2 + 11 * random()
        if (this.run.open(u, w) && taken.every(t => Math.hypot(t.u - u, t.w - w) > 3.1)) break
      }
      taken.push({ u, w })
      const place = this.run.at(u, w), fresh = new Beast(place.x, place.z, turn * random(), .97 + .1 * random(), h.body.seed)
      fresh.coat = h.coat
      if (this.weather.rain) fresh.wet = 1
      if (this.weather.snow) fresh.snow = .3 + .3 * random()
      Object.assign(h.body, fresh)
      h.bolt.until = 0
      Object.assign(h, { u, w, v: 0, homeU: u, homeW: w, goalU: u, goalW: w, until: random() * 6, mood: 'graze', air: 0, vy: 0 })
    }
  }

  /** Whether a place lies in their field. */
  near(x: number, z: number, metres: number) { return this.run.near(x, z, metres) }

  get stirred() { return this.horses.some(h => Math.hypot(h.u - h.homeU, h.w - h.homeW) > 9) }

  step(dt: number, cars: readonly Car[]) {
    if (!(dt > 0)) return
    dt = Math.min(dt, .1)
    this.clock += dt
    for (const h of this.horses) this.live(h, dt, cars)
  }

  private live(h: Runner, dt: number, cars: readonly Car[]) {
    const { body } = h, { clock, random } = this
    if (clock > h.until) {
      const lot = random()
      h.mood = lot < .7 ? 'graze' : lot < .8 ? 'shake' : 'stroll'
      h.until = clock + (h.mood === 'shake' ? 1.3 : 4 + 8 * random())
      if (h.mood === 'stroll' || h.mood === 'graze' && random() < .5) for (let tries = 0; tries < 5; tries++) {
        const u = clamp(h.u + (random() - .5) * 7, 4, this.long - 4), w = h.w + (random() - .5) * 5
        if (this.horses.some(o => o !== h && Math.hypot(o.goalU - u, o.goalW - w) < 2.6) || !this.run.open(u, w)) continue
        h.goalU = u
        h.goalW = w
        break
      }
    }
    const toU = h.goalU, toW = h.goalW, far = Math.hypot(toU - h.u, toW - h.w)
    let fast = far > .25 ? Math.min(h.mood === 'graze' ? .7 : 1.25, far * 1.5) : 0
    let graze = h.mood === 'graze' ? 1 : 0, shake = h.mood === 'shake' && clock > h.until - 1.2 ? 1 : 0
    // A car comes through the grass: apart, and out of its line.
    const bolting = boltFrom(h.bolt, h, clock, cars, this.land, this.run, 1.35 + .5 * body.seed)
    if (bolting) {
      fast = 12.5
      graze = shake = 0
      h.goalU = clamp(h.u, 4, this.long - 4)
      h.goalW = clamp(h.w, -1, 9)
      h.mood = 'stroll'
      h.until = clock + 2 + 3 * body.seed
    }
    // Where it wants to go, in the world; it turns that way and never goes sideways.
    const { place } = this.run
    this.run.at(h.u, h.w)
    const ahead = clamp(toU - h.u, -1, 1), aside = clamp(toW - h.w, -1, 1)
    const heading = bolting ? h.bolt.yaw : place.yaw + (Math.abs(ahead) + Math.abs(aside) > 1e-3 ? Math.atan2(-aside * this.strip.side, ahead) : 0)
    let slip = 1
    if (fast > .05) {
      const off = angle(heading - body.yaw), most = (bolting ? 8 : 1.7) * dt
      body.yaw += clamp(off, -most, most)
      slip = Math.max(.05, Math.cos(clamp(off, -1.5, 1.5)))
    }
    h.v += clamp(fast * slip - h.v, -(bolting ? 14 : 3) * dt, (bolting ? 24 : 2) * dt)
    // Straight on along its own nose, then read back where that is on the strip.
    const bend = angle(body.yaw - place.yaw)
    h.u += h.v * Math.cos(bend) * dt
    h.w += -h.v * Math.sin(bend) * this.strip.side * dt
    h.u = clamp(h.u, bolting ? -24 : Math.min(0, h.u), bolting ? this.long + 24 : Math.max(this.long, h.u))
    leapOver(h, cars, dt, 0, 2)
    this.run.at(h.u, h.w)
    body.vx = (place.x - body.x) / dt
    body.vz = (place.z - body.z) / dt
    body.x = place.x
    body.z = place.z
    body.graze = graze
    body.shake = shake
    body.chew = graze ? 0 : .3
    body.alarm = near(body.alarm, bolting ? 1 : 0, 5, dt)
    const every = 3 + 3 * body.seed, t = (clock + body.seed * 11) % every
    body.blink = t < .18 ? Math.sin(Math.PI * t / .18) : 0
  }
}
