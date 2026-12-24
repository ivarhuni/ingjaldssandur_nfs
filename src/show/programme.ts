import { coursePieces, posePieceAt } from '../set-piece-director'
import { makePiecePose } from '../set-piece'
import { makeTrackFrame } from '../tracks'
import type { Track } from '../types'
import { roundTheStunt } from '../open-track'
import { spot, type RaceTape } from './tape'

// The editor of the replay. Reads the thin film and the notes on the tape and
// makes a programme of forty to sixty seconds: the start, the best moments of
// the people who drove, the finish. It decides what and when; where a camera
// stands is for tv-cameras.ts.

export type ChapterKind = 'start' | 'ring' | 'jump' | 'splash' | 'wild' | 'hit' | 'pass' | 'slide' | 'finish'
export type ShotKind = 'lamps' | 'edge' | 'tripod' | 'drone' | 'heli' | 'ring' | 'leap' | 'wing' | 'line'
export type Slow = { at: number, rate: number, half: number }
export type Cut = {
  kind: ShotKind
  /** Ticks of the tape. */
  from: number, to: number
  /** Whom the lens follows, and who has to be in the picture too. */
  car: number, other?: number
}
export type Chapter = { kind: ChapterKind, peak: number, car: number, other?: number, score: number, /** What it happened at, so that no place comes twice. */ place?: string, cuts: Cut[], slow?: Slow }

const second = 120
/** How many moments between the start and the finish. */
const most = 5
/** Moments keep this many ticks from each other. */
const apart = 6.5 * second
export const opening = 6.2 * second
export const ending = 5 * second

/** The first tick a car has come this far, or undefined. */
export function reached(tape: RaceTape, car: number, distance: number) {
  const at = spot()
  if (tape.pose(tape.ticks, car, at).distance < distance) return
  let low = 0, high = tape.ticks
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (tape.pose(mid, car, at).distance < distance) low = mid
    else high = mid
  }
  return high
}

type Found = Omit<Chapter, 'cuts'> & { from?: number, to?: number, /** When the wheels leave the ramp, and when they are down again. */ up?: number, down?: number }

function found(tape: RaceTape, track: Track, own: readonly number[]) {
  const list: Found[] = [], at = spot(), to = spot()
  const away = (tick: number, a: number, b: number) => tape.pose(tick, a, at).distance - tape.pose(tick, b, to).distance
  const frame = makeTrackFrame(), pose = makePiecePose()
  const flying = (tick: number, car: number) => {
    tape.pose(tick, car, at)
    // The road first: a piece moves the frame it is given.
    track.at(at.distance, frame)
    return !!posePieceAt(track, at.distance, at.lateral, at.speed, frame, pose) && pose.airborne
  }
  const crowd = (tick: number, car: number, reach: number) => {
    let n = 0
    for (let i = 0; i < tape.field; i++) if (i !== car && Math.abs(away(tick, i, car)) < reach) n++
    return n
  }
  for (const car of own) {
    for (const piece of coursePieces(track)) {
      if (piece.kind !== 'orbit' && piece.kind !== 'air' && piece.kind !== 'ford') continue
      for (let lap = 0; lap < track.laps; lap++) {
        const from = reached(tape, car, lap * track.length + piece.start), out = reached(tape, car, lap * track.length + piece.start + piece.span)
        if (!from || !out) continue
        // Whoever drove round it through the heath was not on it.
        if (roundTheStunt(track, tape.pose((from + out) / 2, car, at))) continue
        let up = from, down = out, top = 0
        if (piece.kind === 'orbit') {
          // The ring itself, between two long ramps.
          const high = (tick: number) => { flying(tick, car); return frame.position.y }, floor = Math.max(high(from), high(out)) + 3
          while (up < out && high(up) < floor) up += 2
          while (down > up && high(down) < floor) down -= 2
          for (let tick = up, most = -Infinity; tick <= down; tick += 2) if (high(tick) > most) [most, top] = [frame.position.y, tick]
        }
        if (piece.kind === 'air') {
          while (up < out && !flying(up, car)) up += 2
          while (down > up && !flying(down, car)) down -= 2
          // Whoever rolled over it did not jump.
          if (down - up < 30) continue
        }
        const peak = top || Math.round((up + down) / 2), base = piece.kind === 'orbit' ? 1 : piece.kind === 'air' ? .72 + Math.min(.2, (out - from) / second * .1) : .5
        list.push({ kind: piece.kind === 'orbit' ? 'ring' : piece.kind === 'air' ? 'jump' : 'splash', peak, car, from, to: out, up, down, place: piece.id, score: base + Math.min(.3, .1 * crowd(peak, car, 26)) })
      }
    }
    // Side by side, and then in front: it has to hold for a second and a half.
    for (let other = 0; other < tape.field; other++) {
      if (other === car) continue
      let before = away(tape.green + opening, car, other)
      for (let tick = tape.green + opening; tick < tape.ticks; tick += 12) {
        const now = away(tick, car, other)
        if (before <= 0 && now > 0 && tick + 180 < tape.ticks && away(tick + 180, car, other) > 1.5 && away(tick - 180, car, other) < -1.5) {
          let place = 1
          for (let i = 0; i < tape.field; i++) if (i !== car && away(tick + 60, i, car) > 0) place++
          list.push({ kind: 'pass', peak: tick, car, other, score: (place === 1 ? .98 : place <= 3 ? .74 : .55) + Math.min(.2, .05 * crowd(tick, car, 24)) })
        }
        before = now
      }
    }
  }
  tape.moments.forEach((m, k) => {
    if (m.kind === 'hit') {
      const mine = m.by !== undefined && own.includes(m.by) && m.by !== m.racer, me = own.includes(m.racer)
      let volley = 0
      for (const o of tape.moments) if (o !== m && o.kind === 'hit' && o.by === m.by && Math.abs(o.tick - m.tick) < 70) volley++
      const near = own.some(i => Math.abs(away(m.tick, i, m.racer)) < 45)
      // The first of a volley stands for all of it.
      if (volley && tape.moments.slice(0, k).some(o => o.kind === 'hit' && o.by === m.by && m.tick - o.tick < 70)) return
      list.push({ kind: 'hit', peak: m.tick, car: m.racer, other: mine ? m.by : undefined, score: (mine ? .92 : me ? .8 : near ? .5 : .2) + .16 * Math.min(2, volley) })
    } else if (m.kind === 'leap') {
      // Out in the heath, high over everything. A little hop is not news.
      if (own.includes(m.racer) && m.power > .8) list.push({ kind: 'wild', peak: m.tick, car: m.racer, from: m.from, to: m.to, up: m.from, down: m.to, score: .6 + .2 * Math.min(2, m.power) })
    } else if (m.kind === 'toys') {
      if (own.includes(m.racer) && m.power > .11) list.push({ kind: 'wild', peak: m.tick, car: m.racer, from: m.tick, to: m.tick + 70, up: m.tick, down: m.tick + 70, score: .5 + .7 * Math.min(.6, m.power) })
    } else if (m.kind === 'turbo') list.push({ kind: 'slide', peak: m.tick, car: m.racer, score: .5 })
    else if (m.kind === 'bump') list.push({ kind: 'hit', peak: m.tick, car: m.racer, score: .3 + .25 * Math.min(1, m.power) })
  })
  return list
}

const mix = (a: number, b: number, u: number) => a + (b - a) * u
function cutsOf(m: Found, tape: RaceTape): Cut[] {
  const { peak: t, car, other } = m, from = m.from ?? t, to = m.to ?? t, up = m.up ?? t, down = m.down ?? t
  const cut = (kind: ShotKind, a: number, b: number, who = car, too = other): Cut => ({ kind, from: Math.round(a), to: Math.round(b), car: who, other: too })
  switch (m.kind) {
    case 'start': return [cut('lamps', t - 170, t + 150), cut('edge', t + 150, t + 350), cut('drone', t + 350, t + opening)]
    // The ring whole, from far enough out for all of it, up one side and down the other.
    case 'ring': return [cut('tripod', up - 300, up - 70), cut('ring', up - 70, down + 20), cut('tripod', down + 20, down + 200)]
    case 'jump': {
      // Behind the car up to the lip: what holds the ramp up would stand before any camera beside it.
      const lip = Math.max(from - 100, up - 14), air = Math.max(lip + 60, mix(up, down, .42)), land = Math.max(air + 56, down + 10)
      return [cut('drone', lip - 200, lip), cut('leap', lip, air), cut('wing', air, land), cut('tripod', land, land + 190)]
    }
    case 'splash': return [cut('tripod', from - 220, from - 40), cut('leap', from - 40, to + 70), cut('drone', to + 70, to + 240)]
    // The heath: from low in the grass, then beside him in the air.
    case 'wild': return [cut('tripod', up - 260, up - 60), cut('leap', up - 60, Math.max(down, up + 60) + 30), cut('wing', Math.max(down, up + 60) + 30, Math.max(down, up + 60) + 190)]
    // Whoever threw it, then whoever got it.
    case 'hit': return [other !== undefined ? cut('drone', t - 250, t - 40, other, car) : cut('drone', t - 230, t - 40), cut('tripod', t - 40, t + 190), cut('drone', t + 190, t + 340, other ?? car, car)]
    case 'pass': return [cut('tripod', t - 320, t - 80), cut('drone', t - 80, t + 290)]
    case 'slide': return [cut('tripod', t - 260, t + 40), cut('drone', t + 40, t + 220)]
    case 'finish': return [cut('heli', tape.ticks - ending, tape.ticks - 350), cut('drone', tape.ticks - 350, tape.ticks - 170), cut('line', tape.ticks - 170, tape.ticks + 130)]
  }
}

/** The whole programme, in the order it happened. own is whoever drives here. */
export function programme(tape: RaceTape, track: Track, own: readonly number[]): Chapter[] {
  const first: Found = { kind: 'start', peak: tape.green, car: own[0], score: 1 }
  // On a shared screen the finish belongs to whoever crossed last: the tape ends there.
  const at = spot()
  const home = own.length > 1 && tape.pose(tape.ticks, own[1], at).speed > 1 && tape.pose(tape.ticks, own[1], at).distance < tape.pose(tape.ticks, own[0], at).distance ? own[1] : own[0]
  const last: Found = { kind: 'finish', peak: tape.ticks, car: home, score: 1 }
  const left = found(tape, track, own).filter(m => (m.from ?? m.peak) - 330 > tape.green + opening && (m.to ?? m.peak) + 380 < tape.ticks - ending)
  const picked: Found[] = []
  const lap = (m: Found) => Math.floor(tape.pose(m.peak, m.car, at).distance / track.length)
  while (picked.length < most) {
    let best: Found | undefined, worth = .2
    for (const m of left) {
      if (picked.some(p => Math.abs(p.peak - m.peak) < apart)) continue
      let score = m.score
      for (const p of picked) score *= (p.kind === m.kind ? .72 : 1) * (p.place && p.place === m.place ? .4 : 1) * (lap(p) === lap(m) ? .86 : 1) * (own.length > 1 && (p.other ?? p.car) === (m.other ?? m.car) ? .8 : 1)
      if (score > worth) [best, worth] = [m, score]
    }
    if (!best) break
    picked.push({ ...best, score: worth })
  }
  // One slow motion a lap, for the best of it, and one on the line.
  const slowest = new Map<number, Found>()
  for (const p of picked) if (p.kind !== 'pass' && p.kind !== 'slide' && (slowest.get(lap(p))?.score ?? 0) < p.score) slowest.set(lap(p), p)
  const slow = (m: Found): Slow | undefined => m.kind === 'finish' ? { at: tape.ticks + 4, rate: .22, half: 28 }
    : slowest.get(lap(m)) !== m || m === first ? undefined
    : m.kind === 'hit' ? { at: m.peak + 34, rate: .3, half: 46 }
    : m.kind === 'wild' ? { at: mix(m.up!, m.down!, .5), rate: .3, half: Math.max(26, (m.down! - m.up!) * .36) }
    : m.kind === 'ring' ? { at: mix(m.peak, m.down!, .42), rate: .3, half: (m.down! - m.peak) * .36 }
    : m.kind === 'jump' ? { at: mix(m.up!, m.down!, .62), rate: .32, half: (m.down! - m.up!) * .2 }
    : { at: m.peak, rate: .36, half: 30 }
  return [first, ...picked.sort((a, b) => a.peak - b.peak), last].map(m => ({ kind: m.kind, peak: m.peak, car: m.car, other: m.other, score: m.score, place: m.place, cuts: cutsOf(m, tape), slow: slow(m) }))
}

/** How fast the tape runs here, 1 as it happened. */
export function pace(chapter: Chapter, tick: number) {
  const { slow } = chapter
  if (!slow) return 1
  const u = Math.abs(tick - slow.at) / slow.half, soft = Math.max(0, Math.min(1, (u - 1) / .7))
  return slow.rate + (1 - slow.rate) * soft * soft * (3 - 2 * soft)
}
