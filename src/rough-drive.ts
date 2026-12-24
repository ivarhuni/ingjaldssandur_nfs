import { stuntDivide } from './open-track'
import { extraRoom } from './open-verges'
import { RoughBody } from './rough-body'
import { roughPlan, trailAt, type Trail } from './rough-plan'
import type { Car, Track } from './types'

// Driving in the heath: who leaves the road and how fast, what the help does out
// there, and what a machine keeps of its speed.

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Share of its road speed that a machine keeps in the heath without playing. */
export function heathPace(id: Car['id']) {
  if (id.startsWith('massey')) return 1
  switch (id) {
    case 'rover': case 'toggi': return .98
    case 'motorbike': return .99
    case 'lancer': return .86
    case 'lundi': return .84
  }
  return .9
}
/** How much a machine longs to be out there, 0 to 1. A rival with a mind of his own may bring another number. */
export function heathLove(id: Car['id']) {
  if (id.startsWith('massey')) return 1
  switch (id) {
    case 'rover': case 'toggi': return .9
    case 'motorbike': return .8
    case 'legacy01': case 'legacy03': case 'volvo': return .5
    case 'lancer': return .1
    case 'lundi': return .15
  }
  return .35
}
/** Seconds the stick has to be held before it means "out" or "home", and until the road lets go for good. */
export const meantIt = .15, letGo = .22

interface Driver { distance: number, lateral: number, sideSpeed: number, speed: number, limit: number }

export class HeathDrive {
  /** The side this driver has chosen: -1, 1, or 0 for the road. */
  away: -1 | 0 | 1 = 0
  /** On his way over the edge: the help lets go of him. */
  leaving = false
  /** Still holding: now the road itself throws him out, at any speed. */
  surge = false
  /** Holding for the road from out there: the way home is as quick, whatever the bend. */
  homing = false
  private hold = 0
  private back = 0
  private home = 0
  private idle = 0

  reset() { this.away = 0; this.leaving = this.surge = false; this.hold = this.home = this.idle = 0 }

  /** Metres a second towards the road that a driver on his way home gets, 0 for everybody else. */
  homeward(dt: number, p: Driver, steer: number, flying: boolean) {
    const side = p.lateral < 0 ? -1 : 1, off = side * p.lateral - p.limit, press = -side * steer
    this.back = off > .3 && press > .65 ? this.back + dt : 0
    // The leap lands him well on the road, not on its edge, in a bend too.
    this.homing = this.back > letGo || this.homing && (off > -2.2 || flying) && press > -.3
    return this.homing ? Math.min(16, .5 * p.speed, Math.max(.8, 3 + 4 * (off + 2.2))) : 0
  }

  /**
   * steer is the raw stick, lock the share of it that the bend itself asks for (right positive).
   * busy: he is drifting, or picking a lane.
   */
  intend(dt: number, track: Track, p: Driver, steer: number, lock: number, busy: boolean, helped: boolean) {
    const side = steer < 0 ? -1 : 1, off = Math.abs(p.lateral) - p.limit
    const wide = stuntDivide(track, p.distance + p.speed * .5) || stuntDivide(track, p.distance)
    if (wide) {
      // A stunt is coming up: whoever is out stays out, whoever is not yet out stays in.
      if (off < wide * .5) return this.reset()
      this.away = p.lateral < 0 ? -1 : 1
      this.home = -this.away * steer > .35 ? this.home + dt : 0
      this.leaving = this.surge = false
      this.idle = 0
      return
    }
    if (this.away) {
      const press = this.away * steer, over = this.away * p.lateral > p.limit - .3
      this.home = -press > .35 ? this.home + dt : 0
      const closing = extraRoom(track, p.distance + p.speed * .55, this.away) < 2.2
      this.idle = !over && press < .25 ? this.idle + dt : 0
      if (this.home > meantIt || closing && off < 2 || this.idle > .04) return this.reset()
      this.hold += press > .3 ? dt : 0
      this.leaving = off < 1.6 && press > .3
      this.surge = this.leaving && this.hold > letGo && press > .65
      return
    }
    const near = side * p.lateral > p.limit * .5
    const ask = side * steer - Math.max(0, side * lock) * .9
    const room = Math.min(extraRoom(track, p.distance + p.speed * .3, side), extraRoom(track, p.distance + p.speed * .75, side))
    // A light hand moves about on the road, and only goes out from its edge.
    // The other half of the road is still road: nobody jumps out across it.
    if (busy || ask < (near ? .3 : helped ? .7 : .45) || room < 3.5 || side * p.lateral < -1) {
      this.hold = Math.sign(this.hold) * Math.max(0, Math.abs(this.hold) - 4 * dt)
      return
    }
    this.hold = side * (dt + Math.max(0, side * this.hold))
    if (Math.abs(this.hold) < meantIt) return
    this.away = side
    this.leaving = true
    this.hold = meantIt
    this.home = this.idle = 0
  }

  /** Metres right of the centreline that the help steers for out there. */
  line(track: Track, p: Driver, steer: number) {
    const side = this.away as -1 | 1, ahead = p.distance + p.speed * .42
    const room = extraRoom(track, ahead, side), s = ((ahead % track.length) + track.length) % track.length
    const trail = trailHere(track, side, s)
    let x = p.limit + clamp(room * .45, 2.4, 11)
    if (trail) x = Math.abs(trailAt(trail.line, s).x)
    // The stick still moves him about, as far as the ground goes.
    x += side * steer * 7
    return side * clamp(x, p.limit + 1.2, p.limit + Math.max(1.4, room - 3))
  }
}

const bySide = new WeakMap<Track['at'], Trail[][]>()
export function trailHere(track: Track, side: -1 | 1, s: number) {
  let known = bySide.get(track.at)
  if (!known) {
    const { trails } = roughPlan(track, false)
    bySide.set(track.at, known = [trails.filter(t => t.side < 0), trails.filter(t => t.side > 0)])
  }
  for (const t of known[side < 0 ? 0 : 1]) if (s >= t.start && s <= t.end) return t
}

const dice = (n: number) => {
  let t = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
  t = Math.imul(t ^ (t >>> 12), 0x297a2d39)
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296
}

/** Two or three of the eleven are out in the heath on every lap, the tractors most, and best of all where a person sees it. */
export class Outing {
  trail?: Trail
  readonly body = new RoughBody()
  private asked = -1
  private rested = 420

  /** Does this one go out where a string of horseshoes begins just ahead of him? */
  choose(track: Track, d: Driver, slot: number, love: number, seen: boolean, company: number) {
    const lap = track.length, at = d.distance + d.speed * .45, s = ((at % lap) + lap) % lap
    if (d.distance < this.rested) return
    const { trails } = roughPlan(track, false), i = trails.findIndex(t => s >= t.start - 4 && s < t.start + 6 && t.side * d.lateral > -1.5)
    const key = Math.floor(at / lap) * trails.length + i
    if (i < 0 || key === this.asked) return
    this.asked = key
    if (company >= 3 || dice(track.seed + slot * 7919 + key * 104729) >= love * (seen ? .5 : .08)) return
    this.trail = trails[i]
  }

  /** Metres right of the centreline that he aims for, and how fast that line moves across. */
  aim(track: Track, d: Driver, slot: number) {
    const t = this.trail!, lap = track.length, s = ((d.distance % lap) + lap) % lap, ahead = s + d.speed * .3
    if (ahead > t.end - 6 || s < t.start - 60) return { x: t.side * (d.limit - 2.2), slope: 0, home: true }
    const a = trailAt(t.line, Math.max(t.start + 8, ahead))
    return { x: a.x + (slot % 3 - 1) * .9, slope: Math.tan(a.yaw), home: false }
  }
  back(d: Driver) { this.trail = undefined; this.rested = d.distance + 700 }
}
