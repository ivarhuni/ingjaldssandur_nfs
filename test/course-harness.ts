import assert from 'node:assert/strict'
import test from 'node:test'
import rules from '../desktop/lan-rules.json'
import { cars, makeTune } from '../src/cars'
import { courseCard, courseFeatures, featureReady, type CourseFeature } from '../src/course-cards'
import { checkCourse, formatCourseReport, type CheckOptions, type Generation } from '../src/course-rules'
import { courseGenerations } from '../src/family-circuits'
import { CircuitHost, snapshotTicks, tickRate } from '../src/network-circuit-sim'
import { Race } from '../src/race'
import { makePiecePose, pieceKinds, type PieceSpec } from '../src/set-piece'
import { road624 } from '../src/road-624'
import { makeTrackFrame, racingTracks, tracks } from '../src/tracks'
import type { Handicap } from '../src/handicap'
import type { Drive, Track } from '../src/types'

// Shared checks for the course cards: the G3 lap with the accelerator held
// and the host half of G4 (decision 7.2 in .studio/t3/tracks/decision.md).

export const heldAccelerator: Drive = {
  throttle: 1, steer: 0, brake: 0, clutch: 0, boost: false, handbrake: false,
  shiftUp: false, shiftDown: false, reset: false,
}

// Lap one of the held-accelerator Rookie race on each long layout before
// set-pieces, in seconds (decision 1.1). A lane that changes its polygon
// re-runs the probe and records its own band in its track test.
export const longLapOne: Readonly<Record<string, number>> = {
  brekka: 176.7, astun: 156.8, saebol: 155.9, hraun: 173.6, vonarland: 158.9, 'saebol-1': 143.8,
  alfadalur: 152.4, 'saebol-3': 183.1, villingadalur: 196.0, hals: 166.6, airport: 156.3,
}
// The child's two-lap race may not exceed 6:30 (decision 3).
export const twoLapCeiling = 390

// SANDUR_TRACK=<id>[,<id>] narrows an optional sweep to those routes and
// circuits. Without it the sweep keeps its whole list. An id that names no
// route or circuit throws rather than sweep nothing.
export function sweepTracks<T extends { readonly id: string }>(list: readonly T[]): T[] {
  const only = process.env.SANDUR_TRACK?.split(',').map(id => id.trim()).filter(Boolean)
  if (!only?.length) return [...list]
  const known = new Set([...tracks, ...racingTracks, road624].map(t => t.id))
  const unknown = only.filter(id => !known.has(id))
  if (unknown.length) throw new Error('SANDUR_TRACK names no route or circuit: ' + unknown.join(', '))
  return list.filter(track => only.includes(track.id))
}

interface RaceInternals {
  readonly road: { sample(data: Float32Array, distance: number): number }
  readonly safeSpeed?: Float32Array
  readonly opponents: readonly { readonly slot: number, readonly speeds: Float32Array }[]
}

// A car slower than this inside a piece has stalled there.
export const stallSpeed = 5

export interface LapReport {
  readonly lapOne: number | null
  readonly twoLaps: number | null
  // The slowest car's laps when the player crosses the line after two.
  readonly slowestLaps: number
  readonly racers: number
  readonly edgeTicks: number
  readonly carryDips: readonly string[]
  // Metres after a carry piece where a speed plan sits under its floor.
  readonly planDips: readonly { readonly plan: string, readonly piece: string, readonly after: number, readonly deficit: number }[]
  readonly stalls: readonly string[]
}

const wrap = (track: Track, distance: number) => ((distance % track.length) + track.length) % track.length
const inside = (track: Track, spec: PieceSpec, distance: number) => {
  const u = (wrap(track, distance) - spec.start) / spec.span
  return u >= 0 && u <= 1 ? u : undefined
}

// G3: a two-lap Rookie race, twelve cars, Corner assist, the accelerator
// held, at 120 Hz on the raced card of this track. A handicap boosts the
// player alone; the rivals keep their stock cars and plans.
export function runLap(track: Track, handicap: Handicap = 0): LapReport {
  const pieces = courseCard(track)?.pieces ?? []
  const race = new Race({ ...track, laps: 2 }, cars[0], makeTune(cars[0]), false, 'rookie', 0, true,
    undefined, undefined, false, undefined, undefined, handicap)
  const internals = race as unknown as RaceInternals
  // Item hits off: G3 measures the course and the speed plans only, so
  // every car is checked on every piece.
  race.items.step = () => {}
  const length = track.length
  const carried = pieces.filter(p => pieceKinds[p.kind]?.carry)
  const carryDips: string[] = [], stalls: string[] = []
  const planDips: LapReport['planDips'][number][] = []
  const note = (list: string[], message: string) => { if (list.length < 20) list.push(message) }

  // The speed plans hold the floor for 120 m after every carry piece, so
  // nothing brakes a car right after it lands.
  const plans: [string, Float32Array][] = internals.opponents.map(o => ['rival ' + o.slot, o.speeds])
  if (internals.safeSpeed) plans.push(['assist', internals.safeSpeed])
  for (const spec of carried) {
    const carry = pieceKinds[spec.kind].carry!
    let floor = 0, last = 0
    for (let i = 0; i <= 1000; i++) {
      const v = carry(spec, i / 1000)
      if (v > 0) { floor = Math.max(floor, v); last = i / 1000 }
    }
    const from = spec.start + last * spec.span
    for (const [name, plan] of plans) {
      let worst = {after: 0, deficit: 0}
      for (let d = from; d <= from + 120; d++) {
        const deficit = floor - internals.road.sample(plan, d)
        if (deficit > worst.deficit) worst = {after: Math.round(d - from), deficit}
      }
      if (worst.deficit > 1e-3) planDips.push({plan: name, piece: spec.id, ...worst})
    }
  }

  const player = race.player
  let edgeTicks = 0
  const limit = (race.countdown + 2 * length / 20) * tickRate
  for (let tick = 0; tick < limit && player.finished === null; tick++) {
    race.step(1 / tickRate, heldAccelerator)
    if (Math.abs(player.lateral) >= player.limit) edgeTicks++
    race.racers.forEach((d, i) => {
      if (race.countdown > 0 || d.finished !== null) return
      if (d.speed < stallSpeed) {
        const spec = pieces.find(p => inside(track, p, d.distance) !== undefined)
        if (spec) note(stalls, 'car ' + i + ' at ' + d.speed.toFixed(1) + ' m/s inside ' + spec.id)
      }
      for (const spec of carried) {
        const u = inside(track, spec, d.distance)
        if (u === undefined) continue
        const floor = pieceKinds[spec.kind].carry!(spec, u)
        if (d.speed < floor - 1e-6)
          note(carryDips, 'car ' + i + ' at ' + d.speed.toFixed(1) + ' m/s under ' + floor + ' in ' + spec.id)
      }
    })
  }
  return {
    lapOne: race.lapTimes[0] ?? null,
    twoLaps: player.finished,
    slowestLaps: Math.min(...race.racers.map(d => d.distance)) / length,
    racers: race.racers.length,
    edgeTicks, carryDips, planDips, stalls,
  }
}

export interface LapBand {
  // Lap one of the held-accelerator race, seconds; G3 allows 10% either way.
  readonly lapOne: number
  readonly tolerance?: number
  // m/s a speed plan may sit under a carry floor after the piece. Zero
  // for new cards; today's cards keep their measured value.
  readonly planSlack?: number
}

export function assertLap(track: Track, band: LapBand) {
  const report = runLap(track)
  const tolerance = band.tolerance ?? .1
  assert.equal(report.racers, 12, track.id)
  assert.ok(report.slowestLaps >= 1, track.id + ': the slowest car covered ' + report.slowestLaps.toFixed(2) + ' laps')
  assert.deepEqual(report.carryDips, [], track.id)
  const slack = band.planSlack ?? 0
  assert.deepEqual(report.planDips.filter(d => d.deficit > slack), [], track.id)
  assert.deepEqual(report.stalls, [], track.id)
  assert.equal(report.edgeTicks, 0, track.id + ': the player reached the lateral limit')
  assert.ok(report.lapOne !== null && Math.abs(report.lapOne / band.lapOne - 1) <= tolerance,
    track.id + ': lap one ' + report.lapOne?.toFixed(1) + ' s against ' + band.lapOne + ' s')
  assert.ok(report.twoLaps !== null && report.twoLaps <= twoLapCeiling, track.id + ': two laps in ' + report.twoLaps?.toFixed(1) + ' s')
  return report
}

// G4, host half: every seat of a full LAN grid finishes one lap with the
// accelerator held inside the host's deadline, and every snapshot fits the
// 24 KiB envelope of src/network-powers.ts.
export const snapshotEnvelope = 24 * 1024
export function runHostLap(track: Track, seats = rules.capacity.circuit) {
  const models = Array.from({ length: seats }, (_, i) => cars[i % cars.length])
  const host = new CircuitHost(track, models)
  const commands = models.map(() => heldAccelerator)
  const online = models.map(() => true)
  let largest = 0
  while (!host.done) {
    host.advance(1 / tickRate, commands, online)
    if (host.tick % snapshotTicks === 0) largest = Math.max(largest, Buffer.byteLength(JSON.stringify(host.snapshot())))
  }
  const finished = host.drivers.map(d => d.player.finished)
  return { finished, deadline: host.deadline, tick: host.tick, largest }
}

export function assertHostLap(track: Track, seats?: number) {
  const run = runHostLap(track, seats)
  assert.ok(run.finished.every(f => f !== null), track.id + ': a seat missed the deadline ' + JSON.stringify(run.finished))
  assert.ok(run.tick < run.deadline, track.id + ': the round ran to its deadline')
  assert.ok(run.largest < snapshotEnvelope, track.id + ': a snapshot took ' + run.largest + ' bytes')
  return run
}

// G4: a pose is pure. The same arguments give the same pose in any order
// and at any time: the clocks jump a minute between the two passes.
export function assertPurePoses(track: Track, pieces: readonly PieceSpec[]) {
  const calls: [PieceSpec, number, number, number, number][] = []
  for (const spec of pieces) if (pieceKinds[spec.kind]?.pose) {
    for (const u of [.05, .3, .5, .7, .95]) for (const lap of [0, 1])
      calls.push([spec, spec.start + u * spec.span, (u - .5) * 8, 18 + 25 * u, lap])
  }
  const pose = ([spec, station, lateral, speed, lap]: typeof calls[number]) => {
    const frame = track.at(station, makeTrackFrame()), out = makePiecePose()
    const hit = pieceKinds[spec.kind].pose!(track, spec, station, lateral, speed, lap, frame, out)
    return [hit, frame.position.toArray(), frame.forward.toArray(), frame.right.toArray(), out]
  }
  const first = calls.map(pose)
  const dateNow = Date.now, perfNow = performance.now
  Date.now = () => dateNow() + 60000
  performance.now = () => perfNow.call(performance) + 60000
  try {
    const again = [...calls].reverse().map(pose).reverse()
    assert.deepEqual(again, first, track.id)
  } finally {
    Date.now = dateNow
    performance.now = perfNow
  }
}

export interface CourseSuite {
  // Lap one in seconds: the long-layout table unless the lane's own probe
  // recorded a new band after changing its polygon.
  readonly lapOne?: number
  // Unbuilt kinds are listed as pending, as in track step a.
  readonly allowPending?: boolean
}

// The per-track test (decision 7.5). Each track lane copies
// test/course-track-template.ts to test/course-<id>.test.ts. It races the
// newest card of the track: v5 once it exists, else v4.
export function courseSuite(id: string, suite: CourseSuite) {
  const file = courseGenerations[id]
  if (!file) throw new Error('No course card for ' + id)
  const generation: Generation = file.v5 ? 5 : 4
  const card = file.v5 ?? file.v4
  const g1 = (list: 'A' | 'all') => {
    const options: CheckOptions = { generation, list, allowPending: suite.allowPending }
    const report = checkCourse(card, options)
    assert.ok(report.ok, formatCourseReport(report))
    return report
  }
  test(id + ' v' + generation + ' passes every course rule on list A alone', () => { g1('A') })
  test(id + ' v' + generation + ' passes every course rule on the full list', () => { g1('all') })
  const track = racingTracks.find(t => t.id === id)!
  const raced = courseCard(track) === card
  test(id + ' v' + generation + ' builds every festival feature of the circuit', { skip: !raced && 'set SANDUR_COURSES=5 before importing the game' }, () => {
    // The race builds a feature only when the raced card holds what it reads.
    const features = (Object.keys(courseFeatures) as CourseFeature[]).filter(f => courseFeatures[f].track === id)
    assert.deepEqual(features.filter(f => !featureReady(f)), [], id)
  })
  test(id + ' v' + generation + ' holds G3 with the accelerator held', { skip: !raced && 'set SANDUR_COURSES=5 before importing the game' }, () => {
    const lapOne = suite.lapOne ?? (generation === 5 ? longLapOne[id] : undefined)
    if (lapOne === undefined) throw new Error(id + ' v4 needs its lap-one band')
    assertLap(track, {lapOne})
  })
  test(id + ' v' + generation + ' holds the host half of G4', { skip: !raced && 'set SANDUR_COURSES=5 before importing the game' }, () => {
    assertPurePoses(track, card.pieces)
    assertHostLap(track)
  })
}
