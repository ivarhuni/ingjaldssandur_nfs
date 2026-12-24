import { courseCard } from './course-cards'
import type { PieceSpec } from './set-piece'
import type { Drive, Track } from './types'

// The special trick of the great places. Three bars go by in an even beat, the
// fourth beat is the flash: one press there, and the car turns over in the air
// and is thrown out ahead of the field. Everything is read from the station of
// the lap, so a replay, a ghost and the other computers see the same picture,
// and nobody who misses pays for it.

export type TrickStyle = 'helix' | 'cod' | 'whale'
/** 0 rode it plain, 1 nice, 2 great, 3 perfect. */
export type TrickGrade = 0 | 1 | 2 | 3
export const trickStyles: readonly TrickStyle[] = ['helix', 'cod', 'whale']

export interface TrickPlace {
  readonly id: string
  readonly style: TrickStyle
  readonly spec: PieceSpec
  /** Where the great signs begin to speak. */
  readonly call: number
  readonly bars: readonly [number, number, number]
  /** The flash. */
  readonly sweet: number
  /** Where the car is thrown out: the pose is over, the push begins. */
  readonly out: number
}

/** What a car is doing in the air. Its pose follows from the distance alone. */
export interface TrickMark {
  readonly style: TrickStyle
  readonly grade: TrickGrade
  readonly side: -1 | 1
  /** A rival's own way of doing it: 0 to 2. */
  readonly flair: 0 | 1 | 2
  readonly from: number
  readonly to: number
  /** Further turns, one for every further press on the way out, and where the last one began. */
  readonly extra?: number
  readonly last?: number
}
/** Metres one further turn takes, and how many fit. */
export const extraSpan = 12
export const mostExtra = 5
/** Seconds of throw that each of them adds. */
const extraSeconds = .2

/** Metres between two beats: half a second at racing speed. */
export const trickBeat = 22
export const trickCall = 150
// Where the flash and the way out lie, as shares of the span.
const shapes: Readonly<Record<TrickStyle, { readonly sweet: number, readonly out: number }>> = {
  helix: { sweet: .5, out: .86 },
  cod: { sweet: .53, out: .885 },
  whale: { sweet: .5, out: .84 },
}

const known = new WeakMap<Track['at'], readonly TrickPlace[]>()
export function trickPlaces(track: Track): readonly TrickPlace[] {
  const had = known.get(track.at)
  if (had) return had
  const places = (courseCard(track)?.pieces ?? []).flatMap(spec => {
    const style = trickStyles.find(s => s === spec.profile)
    if (!style) return []
    const { sweet, out } = shapes[style], at = spec.start + sweet * spec.span
    return [{ id: spec.id, style, spec, call: spec.start - trickCall, sweet: at, out: spec.start + out * spec.span,
      bars: [at - 3 * trickBeat, at - 2 * trickBeat, at - trickBeat] as const }]
  })
  known.set(track.at, places)
  return places
}

/** Seconds either side of the flash for perfect, great and nice. */
export function trickWindow(level: 'rookie' | 'club' | 'pro', assisted: boolean): readonly [number, number, number] {
  if (assisted) return level === 'rookie' ? [.17, .36, .8] : [.14, .3, .6]
  return level === 'rookie' ? [.12, .27, .5] : level === 'club' ? [.1, .22, .42] : [.075, .18, .34]
}

/** The throw: seconds, and the speed as a share of the car's best with the bottle open. */
export const trickThrow: Readonly<Record<TrickGrade, { readonly seconds: number, readonly speed: number }>> = {
  0: { seconds: 0, speed: 1 }, 1: { seconds: .8, speed: 1.12 }, 2: { seconds: 1.3, speed: 1.28 }, 3: { seconds: 2.1, speed: 1.5 },
}
/** Speed gained a second while it throws. */
export const trickPull = 62

/** Which way the car turns on this lap; the signs show the same. */
export const trickSide = (place: TrickPlace, lap: number): -1 | 1 => (lap + place.style.length) % 2 ? 1 : -1

export type TrickPhase = 'away' | 'call' | 'bars' | 'now' | 'done'

interface Seat {
  readonly distance: number
  readonly speed: number
  readonly finished: number | null
  trick?: TrickMark | null
}

/** One person's trick, from the first sign to the end of the throw. */
export class TrickRun {
  phase: TrickPhase = 'away'
  place?: TrickPlace
  /** Bars gone by. */
  bars = 0
  side: -1 | 1 = 1
  /** Seconds until the flash at this speed, negative after it. */
  until = Infinity
  grade?: TrickGrade
  /** Seconds since the press was judged, and since the car was thrown. */
  judged = Infinity
  thrown = Infinity
  /** Seconds of throw left. */
  push = 0
  power: TrickGrade = 0
  /** Counts judged presses, so that a sound or a picture answers each once. */
  count = 0
  /** Further turns so far, and seconds since the last. */
  extra = 0
  spun = Infinity
  /** Did the game press by itself? */
  helped = false
  private held = false
  private called = false
  private round = -1
  private at = 0
  readonly window: readonly [number, number, number]
  readonly #places: readonly TrickPlace[]

  constructor(private readonly track: Track, private readonly level: 'rookie' | 'club' | 'pro', private readonly assisted: boolean) {
    this.#places = trickPlaces(track)
    this.window = trickWindow(level, assisted)
  }

  get offered() { return this.#places.length > 0 }
  /** In the air after the flash, with room for one more turn. */
  get more() { return !!this.grade && this.place !== undefined && this.at < this.place.out - extraSpan - 1 && this.extra < mostExtra }

  /** Round the outside of the place, through the heath: nothing is called or judged there, and a throw runs out. */
  pass(dt: number, p: Seat, drive: Drive): Drive {
    this.held = drive.handbrake || drive.boost
    this.judged += dt
    this.spun += dt
    this.thrown += dt
    this.push = Math.max(0, this.push - dt)
    this.leave(p)
    return drive
  }

  /** A driver who brakes gets his own speed back. */
  letGo() {
    this.push = 0
    this.power = 0
  }

  /** The drive as the car gets it: on the way up the button belongs to the trick. */
  step(dt: number, p: Seat, drive: Drive): Drive {
    if (!this.#places.length) return drive
    const press = drive.handbrake || drive.boost, fresh = press && !this.held
    this.held = press
    this.judged += dt
    this.spun += dt
    this.thrown += dt
    this.push = Math.max(0, this.push - dt)
    if (p.finished !== null || p.distance < 0) { this.leave(p); return drive }
    const place = this.arrive(p), at = this.at
    if (!place) { this.leave(p); return drive }
    const [perfect, great, nice] = this.window, off = Math.abs(this.until)
    if (this.grade === undefined) {
      if (fresh && off <= nice) {
        let grade: TrickGrade = off <= perfect ? 3 : off <= great ? 2 : 1
        // Without help the best throw also wants the arrow held.
        if (grade === 3 && !this.assisted && this.level !== 'rookie' && drive.steer * this.side < .2) grade = 2
        this.judge(p, place, grade, at)
      } else if (this.until < -nice) {
        // Whoever only holds the pedal still turns over, and is still thrown a little.
        // Not somebody who comes in from the heath behind the flash.
        this.helped = this.assisted && this.called
        this.judge(p, place, this.helped ? 1 : 0, at)
      }
    } else if (fresh && p.trick && this.grade && this.extra < mostExtra &&
        p.distance - (p.trick.last ?? p.trick.from) >= extraSpan * (this.extra ? 1 : .5) && p.trick.to - p.distance > extraSpan + 1) {
      // Every further press is a further turn: nobody can do too many.
      this.extra++
      this.spun = 0
      p.trick = { ...p.trick, extra: this.extra, last: p.distance }
    }
    this.phase = this.grade !== undefined ? 'done' : off <= nice ? 'now' : this.bars ? 'bars' : 'call'
    if (this.grade !== undefined && at >= place.out && this.thrown > 1e9) {
      this.power = this.grade
      this.push = trickThrow[this.grade].seconds + extraSeconds * this.extra
      this.thrown = this.grade ? 0 : Infinity
      p.trick = null
    }
    const mine = at >= place.bars[0] - 12 && at < place.out
    return mine && drive.handbrake ? { ...drive, handbrake: false } : drive
  }

  /** The same told from outside: a guest on the network sees what the host has judged. */
  watch(dt: number, p: Seat) {
    if (!this.#places.length) return
    this.judged += dt
    this.spun += dt
    this.thrown += dt
    this.push = Math.max(0, this.push - dt)
    const place = p.finished === null && p.distance >= 0 ? this.arrive(p) : undefined
    if (!place) {
      this.place = undefined
      this.clear()
      return
    }
    const nice = this.window[2]
    if (this.grade === undefined && (p.trick || this.until < -nice - .4)) {
      this.grade = p.trick?.grade ?? 0
      this.count++
      this.judged = 0
      this.thrown = Infinity
    }
    const extra = p.trick?.extra ?? this.extra
    if (extra !== this.extra) { this.extra = extra; this.spun = 0 }
    this.phase = this.grade !== undefined ? 'done' : Math.abs(this.until) <= nice ? 'now' : this.bars ? 'bars' : 'call'
    if (this.grade && this.at >= place.out && this.thrown > 1e9) {
      this.power = this.grade
      this.push = trickThrow[this.grade].seconds
      this.thrown = 0
    }
  }

  /** Which place this is, how far the bars are and how long to the flash. */
  private arrive(p: Seat): TrickPlace | undefined {
    const { length } = this.track, lap = Math.floor(p.distance / length), at = this.at = p.distance - lap * length
    let place: TrickPlace | undefined
    for (const q of this.#places) if (at >= q.call && at < q.out + 60) place = q
    if (!place) return
    if (place !== this.place || lap !== this.round) {
      this.place = place
      this.round = lap
      this.grade = undefined
      this.helped = false
      this.called = at < place.sweet
      this.extra = 0
      this.side = trickSide(place, lap)
    }
    this.bars = Number(at >= place.bars[0]) + Number(at >= place.bars[1]) + Number(at >= place.bars[2])
    this.until = (place.sweet - at) / Math.max(12, p.speed)
    return place
  }

  /** The least speed the throw holds this car to, 0 when it does not throw. most is what the road ahead allows. */
  hold(dt: number, speed: number, best: number, most: number) {
    if (this.push <= 0) return 0
    const { speed: share } = trickThrow[this.power]
    return Math.min(Math.max(speed, Math.min(best * share, most)), speed + trickPull * dt)
  }

  private judge(p: Seat, place: TrickPlace, grade: TrickGrade, at: number) {
    this.grade = grade
    this.extra = 0
    this.count++
    this.judged = 0
    this.thrown = Infinity
    p.trick = grade ? { style: place.style, grade, side: this.side, flair: 0, from: p.distance, to: p.distance + Math.max(6, place.out - at) } : null
  }

  private leave(p: Seat) {
    if (this.place) { this.place = undefined; p.trick = null }
    this.clear()
  }
  private clear() {
    this.phase = 'away'
    this.grade = undefined
    this.bars = 0
    this.until = Infinity
    if (this.push <= 0) this.thrown = Infinity
  }
}

/** A mark on the wire: which move, how good, which way, whose flair, from where to where. */
export type TrickWire = readonly [style: number, grade: number, side: number, flair: number, from: number, to: number, extra: number, last: number]
export const wireTrick = (m: TrickMark): TrickWire =>
  [trickStyles.indexOf(m.style), m.grade, m.side, m.flair, Math.round(m.from * 100) / 100, Math.round(m.to * 100) / 100,
    m.extra ?? 0, Math.round((m.last ?? 0) * 100) / 100]
export const validTrick = (w?: TrickWire): boolean => w === undefined || Array.isArray(w) && w.length === 8 &&
  w.every(n => Number.isFinite(n)) && !!trickStyles[w[0]] && Number.isInteger(w[1]) && w[1] >= 0 && w[1] <= 3 &&
  Math.abs(w[2]) === 1 && Number.isInteger(w[3]) && w[3] >= 0 && w[3] <= 2 && Math.abs(w[4]) < 1e5 && w[5] > w[4] && w[5] - w[4] < 400 &&
  Number.isInteger(w[6]) && w[6] >= 0 && w[6] <= mostExtra && (!w[6] || w[7] >= w[4] && w[7] <= w[5])
export const readTrick = (w?: TrickWire): TrickMark | null => w ? { style: trickStyles[w[0]], grade: w[1] as TrickGrade,
  side: w[2] as -1 | 1, flair: w[3] as 0 | 1 | 2, from: w[4], to: w[5], ...(w[6] ? { extra: w[6], last: w[7] } : undefined) } : null

function dice(seed: number, slot: number, lap: number, place: number) {
  let t = Math.imul(seed ^ slot * 0x9e3779b1, 0x2c1b3c6d) + lap * 0x6d2b79f5 + place * 0x1b873593 | 0
  t = Math.imul(t ^ t >>> 15, 0x297a2d39)
  t ^= t >>> 13
  t = Math.imul(t, 0x165667b1)
  return ((t ^ t >>> 16) >>> 0) / 4294967296
}

/** What a rival makes of a place: fixed by who he is and which lap it is. */
export function rivalTrick(seed: number, slot: number, lap: number, place: number, level: 'rookie' | 'club' | 'pro') {
  const luck = dice(seed, slot, lap, place), skill = level === 'pro' ? .3 : level === 'club' ? .18 : .1
  const grade: TrickGrade = luck < skill ? 3 : luck < skill + .3 ? 2 : luck < skill + .55 ? 1 : 0
  const more = dice(seed + 77, slot, lap, place)
  return { grade, late: (more - .5) * .5, side: more * 8 % 1 < .5 ? -1 as const : 1 as const, flair: Math.floor(more * 97 % 3) as 0 | 1 | 2 }
}

interface Showman { place: number, lap: number, done: boolean, push: number, grade: TrickGrade }

/** The rivals at the same places, with their own turns and their own misses. */
export class RivalTricks {
  private readonly men = new Map<number, Showman>()
  readonly #places: readonly TrickPlace[]
  constructor(private readonly track: Track, private readonly level: 'rookie' | 'club' | 'pro', private readonly family: boolean) {
    this.#places = trickPlaces(track)
  }

  /** Round the outside through the heath: he has let this one go. */
  pass(slot: number, d: Seat) {
    const man = this.men.get(slot)
    if (man) { man.done = true; man.push = 0 }
    if (d.trick) d.trick = null
  }

  /** The least speed of this rival now, 0 for his own. */
  step(dt: number, slot: number, d: Seat, best: number) {
    if (!this.#places.length || d.distance < 0) return 0
    const { length } = this.track, lap = Math.floor(d.distance / length), at = d.distance - lap * length
    let man = this.men.get(slot)
    const i = this.#places.findIndex(q => at >= q.call && at < q.out + 60)
    if (i < 0) {
      if (d.trick) d.trick = null
      return 0
    }
    const place = this.#places[i], plan = rivalTrick(this.track.seed, slot, lap, i, this.level)
    if (!man || man.place !== i || man.lap !== lap) this.men.set(slot, man = { place: i, lap, done: at > place.sweet, push: 0, grade: 0 })
    if (!man.done && at >= place.sweet + plan.late * d.speed * .5) {
      man.done = true
      man.grade = plan.grade
      d.trick = { style: place.style, grade: plan.grade, side: plan.side, flair: plan.flair, from: d.distance, to: d.distance + Math.max(6, place.out - at) }
    }
    if (d.trick && d.distance >= d.trick.to) {
      d.trick = null
      // The family's rivals show off for nothing.
      man.push = this.family ? 0 : trickThrow[man.grade].seconds * .45
    }
    man.push = Math.max(0, man.push - dt)
    return man.push > 0 ? Math.min(best * (1 + .08 * man.grade), d.speed + 26 * dt) : 0
  }
}
