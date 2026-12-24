import { airstrip, airstripFrame } from './airstrip'
import { courseProblems, type CourseCard } from './course-cards'
import { elevation } from './elevation'
import { circuitCards, courseGenerations } from './family-circuits'
import { parcels } from './farm-parcels'
import { cardRows, type RaceRow } from './race-rows'
import { cardForks, type ForkSection } from './race-stunts'
import { popKit } from './piece-pop'
import { defaultVisibleWithin, makePiecePose, pieceKinds, validatePiece, type KindId, type PieceSpec } from './set-piece'
import { circuit, isRacingTrack, makeTrackFrame, racingTracks, tracks } from './tracks'
import type { Track } from './types'

// The rules every course card meets before it is raced (decision 2.4 in
// .studio/t3/tracks/decision.md). Values no source fixes are starting
// values: a slice may move one with a recorded reason, never drop the
// check. Today's v4 cards are grandfathered at their own measured values.

export interface CourseLimits {
  // 1 Length, as a multiple of the v4 lap.
  readonly lengthRatio: readonly [number, number]
  // 2 Shape. Metres, or a rise over run for the grade.
  readonly radius: number
  readonly grade: number
  readonly terrain: number
  readonly buildingShoulder: number
  readonly airstripShoulder: number
  readonly separation: number
  readonly turnSamples: number
  readonly openRun: number
  readonly openRunEvery: number
  // 3 Start: the grid and its first 90 m, the green roof, the 624 bridge.
  readonly startShift: number
  readonly gridDrift: number
  readonly roof: readonly [number, number]
  readonly bridgeMiss: number
  // 4 Terrain box margin.
  readonly terrainMargin: number
  // 5 Placement.
  readonly placementStart: number
  readonly placementEnd: number
  readonly gridZone: readonly [number, number]
  // The first item row; rows also keep the placement end clear.
  readonly firstRow: number
  // 6 Base road: the least radius a piece's span may hold, by kind or by
  // kind.profile, the steepest grade under an orbit, and the widest bend a
  // wall may ride over a stretch of its span.
  readonly baseRadius: Readonly<Record<string, number>>
  readonly orbitGrade: number
  readonly wallBend: number
  readonly wallStretch: number
  // 7 Pads: no pad in the window before a bend tighter than the radius.
  readonly padWindow: number
  readonly padBend: number
  // 8 Spacing.
  readonly carrySpacing: number
  readonly spacing: number
  readonly combos: number
  // 9 Forks.
  readonly forks: number
  readonly forkRadius: number
  readonly forkAfter: number
  readonly forkBuildings: number
  // 10 Counts.
  readonly pieces: readonly [number, number]
  readonly jumps: number
  readonly family: number
  readonly kinds: number
  // 11 Automatic share of the lap.
  readonly carryShare: number
  // 12 Pacing: the longest stretch without a piece.
  readonly pacing: number
  // 13 Readable: a marker spot at least this far before a carry piece,
  // inside the window behind it, and fork signs clear of piece ends.
  readonly marker: number
  readonly markerWindow: number
  readonly forkSigns: number
  // 15 Buildings, 16 the 624 bridge.
  readonly buildings: number
  readonly bridge: number
  // 17 Budget.
  readonly drawsPerPiece: number
  readonly drawsPerLap: number
  readonly trianglesPerLap: number
  // New shader programs across the whole registry, beyond today's kinds.
  readonly programs: number
  // Pieces drawn at once, each within its kind's visibleWithin.
  readonly inView: number
}

export const courseLimits: CourseLimits = {
  lengthRatio: [2, 3],
  radius: 32, grade: .09, terrain: 8, buildingShoulder: 8, airstripShoulder: 2, separation: 12,
  turnSamples: 35, openRun: 150, openRunEvery: 1500,
  startShift: 1.5, gridDrift: 2, roof: [20, 40], bridgeMiss: 1,
  terrainMargin: 128,
  placementStart: 250, placementEnd: 200, gridZone: [-35, 90], firstRow: 90,
  // fable.md 2.6. The carry profiles (swing, lift, float, deck) have none.
  baseRadius: {'air.ramp': 125, 'air.big': 125, 'air.glide': 110, 'air.hops': 100, 'orbit': 145, 'ripple.humps': 100},
  orbitGrade: .08,
  // A wall rides the outside of a real bend: opus.md 5.9 gives 60-200 m,
  // held here over 20 m of its span (a starting value). Pipes and berms
  // need no bend.
  wallBend: 200, wallStretch: 20,
  padWindow: 150, padBend: 60,
  carrySpacing: 80, spacing: 60, combos: 1,
  forks: 4, forkRadius: 110, forkAfter: 70, forkBuildings: 105,
  pieces: [5, 10], jumps: 3, family: 2, kinds: 3,
  carryShare: .18,
  pacing: 1300,
  // The marker window and the sign zone are starting values; the sign
  // zone covers the reflector pairs of src/race-fork-art.ts (8-32 m).
  marker: 90, markerWindow: 60, forkSigns: 35,
  buildings: 100, bridge: 150,
  // drawsPerLap counts every declared draw, a proxy: a frame draws at most
  // inView pieces, and an instanced draw with no live instances (a bank's
  // dust at rest) issues no GL call. Raised from 36 for the bank kind's
  // dust draw and the dress kind's two draws a piece; F2 confirms.
  drawsPerPiece: 3, drawsPerLap: 40, trianglesPerLap: 320000, programs: 4, inView: 4,
}

// Sæból 1 and Álfadalur have three forks a lap.
const threeForks = new Set(['saebol-1', 'alfadalur'])

// Today's layouts keep their own values where they miss a new rule. Every
// entry is the measured value of the v4 card, rounded outward.
const v4Shared: Partial<CourseLimits> = {
  lengthRatio: [1, 1], forks: 2, pieces: [2, 3], kinds: 1, firstRow: 85,
}

// Shader programs the wrapped kinds already drew before set-pieces: the
// ramp deck, the loop ring and the ford's water (decision 2.4, rule 17).
const todayPrograms: Partial<Record<KindId, number>> = {air: 1, orbit: 1, ford: 2}

export function newPrograms() {
  return (Object.keys(pieceKinds) as KindId[])
    .reduce((sum, id) => sum + Math.max(0, pieceKinds[id].budget.programs - (todayPrograms[id] ?? 0)), 0)
}
export const grandfathered: Readonly<Record<string, Partial<CourseLimits>>> = {
  // Forks open closer to a landing than 70 m, or nearer a building.
  // Network version 9 put a great place on three of the story's tracks: on
  // Brekka's lap it is the fourth piece, and a fifth of the lap rides its own rails.
  brekka: {forkAfter: 42, pieces: [2, 4], carryShare: .195},
  astun: {pacing: 1590, buildings: 84},
  saebol: {forkBuildings: 84, pacing: 2220},
  hraun: {forkBuildings: 46, bridge: 133},
  vonarland: {forkAfter: 36, forkBuildings: 79, pacing: 1880},
  'saebol-1': {pacing: 2120, buildings: 84},
  alfadalur: {pacing: 1350},
  'saebol-3': {forkAfter: 38, forkBuildings: 43, pacing: 1800},
  villingadalur: {pacing: 1930},
  hals: {forkRadius: 109, forkBuildings: 46, pacing: 2120},
  // The fork island ends 26 m before airport.jump-1.
  airport: {pacing: 1350, marker: 25},
}

export type Generation = 4 | 5

export function limitsFor(id: string, generation: Generation): CourseLimits {
  const base = {...courseLimits, forks: threeForks.has(id) ? 3 : courseLimits.forks}
  return generation === 4 ? {...base, ...v4Shared, ...grandfathered[id]} : base
}

// A rule's number in decision 2.4, or 'kinds' for each kind's own checks
// and 'lap2' for the display-only lap two of 2.5.
export type RuleId = 'kinds' | 'lap2' | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19
export interface RuleCheck {
  readonly rule: RuleId
  readonly title: string
  readonly errors: string[]
  // Pieces of an unbuilt kind or profile, while a track lane runs ahead.
  readonly pending: string[]
}
export interface CourseReport {
  readonly id: string
  readonly list: 'A' | 'all'
  readonly length: number
  readonly rules: readonly RuleCheck[]
  readonly ok: boolean
  readonly pending: readonly string[]
  // The station of each carry piece's approach marker (rule 13), for its art.
  readonly markers: readonly { readonly piece: string, readonly station: number }[]
}

export interface CheckOptions {
  readonly limits?: CourseLimits
  readonly generation?: Generation
  // 'A' drops list-B pieces; the gate runs both.
  readonly list?: 'A' | 'all'
  // Report unbuilt kinds as pending instead of failing (track step a).
  readonly allowPending?: boolean
}

// The track a card describes. The raced card returns the raced track, so
// the simulation reads the same geometry; any other card is built afresh.
const built = new WeakMap<CourseCard, Track>()
export function courseTrack(card: CourseCard): Track {
  const raced = racingTracks.find(t => t.id === card.id)
  if (raced && circuitCards[card.id] === card) return raced
  const known = built.get(card)
  if (known) return known
  const site = tracks.find(t => t.id === card.id)
  if (!site) throw new Error('No valley route for ' + card.id)
  const { width, difficulty, description, plan, grade } = card
  const track = circuit({ ...site, laps: raced?.laps ?? 3, width, difficulty, description }, plan, grade)
  built.set(card, track)
  return track
}

export function v4Length(id: string) {
  const file = courseGenerations[id]
  if (!file) throw new Error('No course card for ' + id)
  return courseTrack(file.v4).length
}

// The 624 bridge over Áin, fixed in Brekka's frame by
// test/family-circuits.test.ts, and the green roof at Brekka.
const brekkaSite = tracks[0]
const bridge624 = {lat: brekkaSite.lat - 241.5 / 111500, lon: brekkaSite.lon + 19.5 / 45400}
const brekkaRoof = {x: -7.4, z: -18.4}

// The terrain box of src/terrain-height.ts:463-464, :485, in each track's
// own frame: 3,584 m east and west, at least 3,584 m north, 6,208 m south.
const terrainSpan = 3584, terrainSouth = 6208

interface Point { x: number, y: number, z: number, k: number, g: number, fx: number, fz: number }
interface Footprint { kind: string, x: number, z: number, width: number, depth: number, c: number, s: number }

function footprints(track: Track): Footprint[] {
  return parcels.map(([kind, lat, lon, bearing, width, depth, , dx = 0, dz = 0]) => {
    const angle = (180 - bearing) * Math.PI / 180
    const c = Math.cos(angle), s = Math.sin(angle)
    const x = (lon - track.lon) * 45400 + c * dx + s * dz
    const z = (track.lat - lat) * 111500 - s * dx + c * dz
    return {kind, x, z, width, depth, c, s}
  })
}

function footprintGap(b: Footprint, x: number, z: number) {
  const dx = x - b.x, dz = z - b.z
  const u = Math.abs(dx * b.c - dz * b.s) - b.width / 2
  const v = Math.abs(dx * b.s + dz * b.c) - b.depth / 2
  return Math.hypot(Math.max(0, u), Math.max(0, v))
}

const r1 = (v: number) => Math.round(v * 10) / 10
// A short list of failing stations, with a count when there are more.
function where(stations: number[]) {
  if (!stations.length) return ''
  const shown = stations.slice(0, 4).map(s => Math.round(s)).join(', ')
  return stations.length > 4 ? shown + ' and ' + (stations.length - 4) + ' more' : shown
}

function carryRange(spec: PieceSpec): [number, number] | undefined {
  const carry = pieceKinds[spec.kind]?.carry
  if (!carry) return
  let first = -1, last = -1
  for (let i = 0; i <= 1000; i++) {
    if (carry(spec, i / 1000) > 0) {
      if (first < 0) first = i
      last = i
    }
  }
  return first < 0 ? undefined : [spec.start + first / 1000 * spec.span, spec.start + last / 1000 * spec.span]
}

export function checkCourse(card: CourseCard, options: CheckOptions = {}): CourseReport {
  const list = options.list ?? 'all'
  const limits = options.limits ?? limitsFor(card.id, options.generation ?? 5)
  const track = courseTrack(card)
  const raced = isRacingTrack(track)
  const L = track.length
  const wrap = (s: number) => ((s % L) + L) % L
  const all = card.pieces.filter(p => list === 'all' || p.list !== 'B')
  const pieces = all.filter(p => p.kind !== 'ford')
  const fords = all.filter(p => p.kind === 'ford')
  const end = (p: PieceSpec) => p.start + p.span
  const carries = new Map(pieces.map(p => [p, carryRange(p)] as const).filter(([, r]) => r)) as Map<PieceSpec, [number, number]>
  const rows: RaceRow[] = cardRows(card.rows, L)
  const forks: ForkSection[] = cardForks(card, L)
  const pads = pieces.flatMap(p => pieceKinds[p.kind]?.pads?.(p).map(row => ({piece: p, row})) ?? [])

  // Per-metre samples, as test/family-circuits.test.ts reads the lap.
  const count = Math.ceil(L), step = L / count
  const points: Point[] = []
  for (let i = 0; i < count; i++) {
    const {position: {x, y, z}, forward, curvature} = track.at(i * step)
    points.push({x, y, z, k: curvature, g: Math.abs(forward.y) / Math.hypot(forward.x, forward.z), fx: forward.x, fz: forward.z})
  }
  const at = (s: number) => points[Math.round(wrap(s) / step) % count]
  const span = (from: number, to: number, every = 1) => {
    const out: {s: number, p: Point}[] = []
    for (let s = from; s <= to + 1e-9; s += every) out.push({s, p: at(s)})
    return out
  }
  const buildings = footprints(track)
  const nearestBuilding = (x: number, z: number) => {
    let best = Infinity, kind = ''
    for (const b of buildings) {
      const gap = footprintGap(b, x, z)
      if (gap < best) { best = gap; kind = b.kind }
    }
    return {gap: best, kind}
  }
  const bridge = {x: (bridge624.lon - track.lon) * 45400, z: (track.lat - bridge624.lat) * 111500}

  const results: RuleCheck[] = []
  const markers: {piece: string, station: number}[] = []
  const rule = (id: RuleId, title: string, body: (fail: (message: string) => void, pend: (message: string) => void) => void) => {
    const errors: string[] = [], pending: string[] = []
    body(m => errors.push(m), m => pending.push(m))
    results.push({rule: id, title, errors, pending})
  }

  rule('kinds', 'Each piece passes its own kind', (fail, pend) => {
    for (const spec of all) for (const message of validatePiece(track, spec)) {
      if (options.allowPending && /not built yet/.test(message)) pend(message)
      else fail(message)
    }
  })

  rule(1, 'Length', fail => {
    const ratio = L / v4Length(card.id)
    const [lo, hi] = limits.lengthRatio
    if (ratio < lo - 1e-9 || ratio > hi + 1e-9) fail(r1(L) + ' m is ' + ratio.toFixed(2) + '× the v4 lap, outside ' + lo + '-' + hi + '×')
  })

  rule(2, 'Shape', fail => {
    const bad: Record<string, number[]> = {radius: [], grade: [], terrain: [], airstrip: [], buildings: [], separation: []}
    const strip = airstripFrame(track)
    let turn = 0, left = 0, right = 0, open = 0, runs = 0
    const openSamples = Math.ceil(limits.openRun / step)
    points.forEach(({x, y, z, k, g}, i) => {
      const s = i * step
      if (Math.abs(k) >= 1 / limits.radius) bad.radius.push(s)
      if (g >= limits.grade) bad.grade.push(s)
      const ground = elevation(track.lat - z / 111500, track.lon + x / 45400)
      if (!(y > 0 && Math.abs(ground - y) < limits.terrain)) bad.terrain.push(s)
      turn += k * step
      if (k < -1 / 175) left++
      if (k > 1 / 175) right++
      open = Math.abs(k) < 1 / 200 && s > limits.gridZone[1] ? open + 1 : 0
      if (open === openSamples) runs++
      if (track.id !== 'airport') {
        const {along, lateral} = strip.project(x, z)
        const gap = Math.hypot(Math.max(0, -along, along - airstrip.length), Math.max(0, Math.abs(lateral) - airstrip.width / 2))
        if (!(gap > track.width / 2 + limits.airstripShoulder)) bad.airstrip.push(s)
      }
      if (!(nearestBuilding(x, z).gap > track.width / 2 + limits.buildingShoulder)) bad.buildings.push(s)
    })
    for (let i = 0; i < count; i += 4) {
      for (let j = i + 52; j < count && count + i - j >= 52; j += 4) {
        const a = points[i], b = points[j]
        if (!((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > (track.width + limits.separation) ** 2)) bad.separation.push(i * step)
      }
    }
    for (const [name, stations] of Object.entries(bad)) if (stations.length) fail(name + ' at ' + where(stations))
    if (Math.abs(Math.abs(turn) - 2 * Math.PI) >= .001) fail('the lap turns ' + turn.toFixed(3) + ' rad, not one full turn')
    if (!(left > limits.turnSamples && right > limits.turnSamples)) fail('turns ' + left + ' m left and ' + right + ' m right')
    const wanted = Math.max(2, Math.round(L / limits.openRunEvery))
    if (runs < wanted) fail(runs + ' open runs of ' + limits.openRun + ' m, want ' + wanted)
  })

  rule(3, 'Start kept', fail => {
    // courseTrack has already found the valley route.
    const site = tracks.find(t => t.id === card.id)!
    const start = track.at(0), previous = site.at(0)
    const shift = Math.hypot(start.position.x - previous.position.x, start.position.z - previous.position.z)
    if (!(shift < limits.startShift)) fail('the grid moved ' + r1(shift) + ' m')
    if (!(start.forward.dot(previous.forward) > .999)) fail('the grid turned')
    for (let d = limits.gridZone[0]; d <= limits.gridZone[1]; ++d) {
      const drift = Math.abs(track.at(d).position.sub(start.position).dot(start.right))
      if (!(drift < limits.gridDrift)) { fail('the grid bends ' + r1(drift) + ' m by ' + d + ' m'); break }
    }
    if (card.id !== 'brekka') return
    const {position, right} = track.at(119)
    const roof = (brekkaRoof.x - position.x) * right.x + (brekkaRoof.z - position.z) * right.z
    if (!(roof > limits.roof[0] && roof < limits.roof[1])) fail('the green roof is ' + r1(roof) + ' m right at 119 m')
    let miss = Infinity
    for (const p of points) miss = Math.min(miss, Math.hypot(p.x - bridge.x, p.z - bridge.z))
    if (!(miss <= limits.bridgeMiss)) fail('the lap misses the 624 bridge by ' + miss.toFixed(2) + ' m')
  })

  rule(4, 'Terrain box', fail => {
    const reach = terrainSpan - limits.terrainMargin
    const out = points.flatMap((p, i) => Math.abs(p.x) > reach || p.z < -reach || p.z > terrainSouth - limits.terrainMargin ? [i * step] : [])
    if (out.length) fail('within ' + limits.terrainMargin + ' m of the terrain edge at ' + where(out))
  })

  rule(5, 'Placement', fail => {
    const late = L - limits.placementEnd
    for (const [p] of carries) {
      if (p.start < limits.placementStart || end(p) > late) fail(p.id + ' ' + r1(p.start) + '-' + r1(end(p)) + ' m leaves ' + limits.placementStart + '-' + r1(late) + ' m')
    }
    for (const {piece, row} of pads) {
      if (row.distance < limits.placementStart || row.distance > late) fail(piece.id + ' pad at ' + r1(row.distance) + ' m')
    }
    const [back, ahead] = limits.gridZone
    for (const p of all) if (p.start < ahead || end(p) > L + back) fail(p.id + ' stands in the grid zone')
    for (const row of rows) {
      if (row.distance < limits.firstRow || row.distance > late + 1e-6) fail('the ' + row.line + ' row at ' + r1(row.distance) + ' m leaves ' + limits.firstRow + '-' + r1(late) + ' m')
    }
    for (const fork of forks) {
      if (fork.start < ahead || fork.end > L + back) fail('the fork at ' + r1(fork.start) + '-' + r1(fork.end) + ' m reaches the grid zone')
    }
  })

  rule(6, 'Base road', fail => {
    for (const p of pieces) {
      const samples = span(p.start, end(p))
      const radius = Math.min(...samples.map(({p: q}) => 1 / Math.max(1e-9, Math.abs(q.k))))
      const grade = Math.max(...samples.map(({p: q}) => q.g))
      if (p.kind === 'bank' && p.profile === 'wall') {
        let run = 0, longest = 0
        for (const {p: q} of samples) {
          run = Math.abs(q.k) >= 1 / limits.wallBend ? run + 1 : 0
          longest = Math.max(longest, run)
        }
        if (longest < limits.wallStretch)
          fail(p.id + ' rides ' + longest + ' m of bend at ' + limits.wallBend + ' m or tighter, want ' + limits.wallStretch + ' m')
      }
      const least = limits.baseRadius[p.kind + '.' + p.profile] ?? limits.baseRadius[p.kind]
      if (least !== undefined && radius < least) fail(p.id + ' sits on a ' + Math.round(radius) + ' m radius, want ' + least + ' m')
      if (p.kind === 'orbit' && grade > limits.orbitGrade) fail(p.id + ' sits on a ' + (grade * 100).toFixed(1) + '% grade')
    }
  })

  rule(7, 'Pads', fail => {
    for (const p of pieces) {
      const kind = pieceKinds[p.kind]
      if (!kind?.pads || !p.lap2) continue
      const second = kind.pads({...p, params: {...p.params, ...p.lap2}})
      if (JSON.stringify(second) !== JSON.stringify(kind.pads(p))) fail(p.id + ' changes its pads on lap two')
    }
    for (const {piece, row} of pads) {
      const tight = span(row.distance, row.distance + limits.padWindow).find(({p}) => Math.abs(p.k) > 1 / limits.padBend)
      if (tight) fail(piece.id + ' pad at ' + r1(row.distance) + ' m lies ' + Math.round(tight.s - row.distance) + ' m before a bend tighter than ' + limits.padBend + ' m')
    }
  })

  const ordered = [...pieces].sort((a, b) => a.start - b.start)
  const after = (i: number) => {
    const next = ordered[(i + 1) % ordered.length]
    return {next, start: i + 1 < ordered.length ? next.start : next.start + L}
  }

  rule(8, 'Spacing', fail => {
    const combos = ordered.filter(p => p.combo)
    if (combos.length > limits.combos) fail(combos.length + ' combos, want ' + limits.combos + ' a lap')
    if (ordered.length < 2) return
    ordered.forEach((p, i) => {
      const {next, start} = after(i)
      if (start < end(p)) return fail(p.id + ' overlaps ' + next.id)
      if (p.combo) return
      const carry = carries.get(p)
      const from = carry ? carry[1] : end(p), want = carry ? limits.carrySpacing : limits.spacing
      if (start - from < want) fail(next.id + ' starts ' + r1(start - from) + ' m after ' + p.id + (carry ? ' lands' : ' ends') + ', want ' + want + ' m')
    })
  })

  rule(9, 'Forks', fail => {
    if (forks.length !== limits.forks) fail(forks.length + ' forks, want ' + limits.forks)
    forks.forEach((fork, i) => {
      const name = 'the fork at ' + r1(fork.start) + ' m'
      if (i && fork.fastSide === forks[i - 1].fastSide) fail(name + ' repeats the fast side')
      const samples = span(fork.start, fork.end)
      const radius = Math.min(...samples.map(({p}) => 1 / Math.max(1e-9, Math.abs(p.k))))
      if (radius < limits.forkRadius) fail(name + ' sits on a ' + Math.round(radius) + ' m radius')
      for (const p of all) {
        if (p.start < fork.end && end(p) > fork.start) { fail(name + ' overlaps ' + p.id); continue }
        const gap = wrap(fork.start - end(p))
        if (gap < limits.forkAfter) fail(name + ' starts ' + r1(gap) + ' m after ' + p.id)
      }
      const near = Math.min(...samples.map(({p}) => nearestBuilding(p.x, p.z).gap))
      if (near < limits.forkBuildings) fail(name + ' passes ' + r1(near) + ' m from a building')
    })
  })

  rule(10, 'Counts', fail => {
    const [lo, hi] = limits.pieces
    if (pieces.length < lo || pieces.length > hi) fail(pieces.length + ' pieces, want ' + lo + '-' + hi)
    const jumps = pieces.filter(p => p.kind === 'air' && (p.profile === 'ramp' || p.profile === 'big'))
    if (jumps.length > limits.jumps) fail(jumps.length + ' ramp or big jumps, want at most ' + limits.jumps)
    const families = new Map<string, number>()
    for (const p of pieces) if (!jumps.includes(p)) families.set(p.family ?? p.profile, (families.get(p.family ?? p.profile) ?? 0) + 1)
    for (const [family, n] of families) if (n > limits.family) fail(n + ' ' + family + ' pieces, want at most ' + limits.family)
    const kinds = new Set(pieces.map(p => p.kind)).size
    if (kinds < limits.kinds) fail(kinds + ' engine kinds, want ' + limits.kinds)
  })

  rule(11, 'Automatic share', fail => {
    const metres = [...carries.keys()].reduce((sum, p) => sum + p.span, 0)
    if (metres / L > limits.carryShare) fail('carry pieces cover ' + (metres / L * 100).toFixed(1) + '% of the lap')
  })

  rule(12, 'Pacing', fail => {
    if (!ordered.length) return fail('no piece on a ' + Math.round(L) + ' m lap')
    ordered.forEach((p, i) => {
      const {next, start} = after(i)
      const gap = ordered.length === 1 ? L - p.span : start - end(p)
      if (gap > limits.pacing) fail(Math.round(gap) + ' m with no piece after ' + p.id + ' before ' + next.id)
    })
  })

  rule(13, 'Readable', fail => {
    // A marker stands on plain road: clear of every piece and ford, of the
    // fork islands, which have their own signs, and of the grid zone.
    const [back, ahead] = limits.gridZone
    const busy = (s: number) => all.some(p => wrap(s - p.start) <= p.span) ||
      forks.some(f => wrap(s - f.start) <= f.end - f.start) || wrap(s) <= ahead || wrap(s) >= L + back
    ordered.forEach((p, i) => {
      if (!carries.has(p)) return
      const before = ordered[(i + ordered.length - 1) % ordered.length]
      if (before !== p && before.combo) return
      for (let s = p.start - limits.marker; s >= p.start - limits.marker - limits.markerWindow; s--) {
        if (!busy(s)) return void markers.push({piece: p.id, station: Math.round(wrap(s))})
      }
      fail(p.id + ' has no clear road for its approach marker ' + limits.marker + '-' + (limits.marker + limits.markerWindow) + ' m before it')
    })
    for (const fork of forks) for (const p of all) {
      const gap = wrap(fork.start - end(p))
      if (gap < limits.forkSigns) fail('the signs of the fork at ' + r1(fork.start) + ' m stand ' + r1(gap) + ' m after ' + p.id + ' ends')
    }
  })

  rule(14, 'Hold the accelerator', (fail, pend) => {
    // Every pose answers on the centre line at every metre of its span, on
    // both laps. Today's kinds find their pieces on the raced card, so a
    // card that is not raced cannot show its poses.
    const frame = makeTrackFrame(), out = makePiecePose()
    let idle = false
    for (const p of pieces) {
      const pose = pieceKinds[p.kind]?.pose
      if (pose) check: for (let s = p.start + .5; s < end(p); s += 1) for (const speed of [12, 28, 45]) for (const lap of [0, 1]) {
        track.at(s, frame)
        let hit: boolean
        try {
          hit = pose(track, p, s, 0, speed, lap, frame, out)
        } catch (error) {
          fail(p.id + ' throws on the assist line at ' + r1(s) + ' m: ' + (error as Error).message)
          break check
        }
        if (!hit && !raced) { idle = true; break check }
        if (!hit) { fail(p.id + ' does not pose on the assist line at ' + r1(s) + ' m on lap ' + (lap + 1)); break check }
        if (![out.lift, out.pitch, out.compression, frame.position.x, frame.position.y, frame.position.z].every(Number.isFinite)) {
          fail(p.id + ' has no finite pose on the assist line at ' + r1(s) + ' m')
          break check
        }
      }
      const props = pieceKinds[p.kind]?.props?.(p) ?? []
      const pops = props.filter(q => q.role === 'pop')
      if ((p.profile === 'pop' || pops.length) && !pops.some(q => q.taped && q.lateral[0] <= 0 && q.lateral[1] >= 0)) {
        if (!popKit.ready && options.allowPending) pend(p.id + ' waits for the pop kit')
        else fail(p.id + ' has no taped pop on the assist line')
      }
    }
    if (idle) {
      const message = card.id + ' is not the raced card, so its poses are unchecked: set SANDUR_COURSES to its generation'
      if (options.allowPending) pend(message)
      else fail(message)
    }
  })

  rule(15, 'Buildings', fail => {
    // The whole span counts, except a stretch the card declares exempt.
    const exemptions = card.exemptions ?? []
    for (const e of exemptions) {
      const p = all.find(q => q.id === e.piece)
      if (!p) fail('the exemption for ' + e.piece + ' names no piece on the lap')
      else if (!(e.start >= p.start && e.end <= end(p) && e.start < e.end)) fail('the exemption for ' + e.piece + ' leaves its span')
      if (!e.reason.trim()) fail('the exemption for ' + e.piece + ' gives no reason')
    }
    for (const p of pieces) {
      let near = {gap: Infinity, kind: ''}
      for (const {s, p: q} of span(p.start, end(p), 2)) {
        if (exemptions.some(e => e.piece === p.id && s >= e.start && s <= e.end)) continue
        const n = nearestBuilding(q.x, q.z)
        if (n.gap < near.gap) near = n
      }
      if (near.gap < limits.buildings) fail(p.id + ' stands ' + r1(near.gap) + ' m from the ' + near.kind + ' footprint')
    }
  })

  rule(16, 'The 624 bridge', fail => {
    for (const p of all) {
      const near = Math.min(...span(p.start, end(p), 2).map(({p: q}) => Math.hypot(q.x - bridge.x, q.z - bridge.z)))
      if (near < limits.bridge) fail(p.id + ' stands ' + r1(near) + ' m from the 624 bridge')
    }
  })

  rule(17, 'Budget', fail => {
    let draws = 0, triangles = 0
    for (const p of all) {
      const kind = pieceKinds[p.kind]
      if (!kind) continue
      if (kind.budget.draws > limits.drawsPerPiece) fail(p.id + ' declares ' + kind.budget.draws + ' draws')
      draws += kind.budget.draws
      triangles += kind.budget.triangles
    }
    if (draws > limits.drawsPerLap) fail(draws + ' draws a lap')
    if (triangles > limits.trianglesPerLap) fail(triangles + ' triangles a lap')
    const programs = newPrograms()
    if (programs > limits.programs) fail('the kinds add ' + programs + ' new shader programs')
    const shapes = pieces.map(p => ({
      reach: (pieceKinds[p.kind]?.visibleWithin ?? defaultVisibleWithin) ** 2,
      points: span(p.start, end(p), 5).map(({p: q}) => q),
    }))
    let most = 0, worst = 0
    for (let s = 0; s < L; s += 10) {
      const {x, z} = at(s)
      const seen = shapes.filter(({reach, points}) => points.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < reach)).length
      if (seen > most) { most = seen; worst = s }
    }
    if (most > limits.inView) fail(most + ' pieces in view at ' + worst + ' m')
  })

  rule(18, 'References', fail => {
    for (const [name, station] of Object.entries(card.anchors)) {
      if (!(station >= 0 && station < L)) fail('anchor ' + name + ' at ' + station + ' m is off the lap')
    }
    // The card's own references: feature anchors and links, badge and
    // silk jumps, piece ids, row and fork order.
    for (const problem of courseProblems(card)) fail(problem)
    // A list-A lap must still hold every piece the card refers to.
    const named = [['badge', card.badge.piece], ['silk', card.silk], ...Object.entries(card.links ?? {})]
    for (const [role, id] of named) {
      if (card.pieces.some(p => p.id === id) && !all.some(p => p.id === id)) fail(role + ' piece ' + id + ' is not on the list-A lap')
    }
    if (card.badge.piece === card.silk) fail('badge and silk share ' + card.silk)
    for (const zone of card.quiet) {
      if (!zone.name || !(zone.start >= 0 && zone.start <= zone.end && zone.end < L) || !Number.isFinite(zone.lateral))
        fail('quiet zone ' + zone.name + ' ' + zone.start + '-' + zone.end + ' m')
    }
  })

  rule(19, 'Tape lint', fail => {
    for (const p of pieces) for (const prop of pieceKinds[p.kind]?.props?.(p) ?? []) {
      const name = p.id + ' ' + prop.name
      if (prop.role === 'pop') {
        if (!prop.taped || !prop.cracked) fail(name + ' pops without the tape and crack mark')
        if (!(prop.face >= 1)) fail(name + ' wears its tape on a ' + prop.face + ' m face')
        if (prop.postShaped) fail(name + ' pops but is post-shaped')
      } else if (prop.taped || prop.cracked) fail(name + ' is solid but wears the tape')
    }
  })

  rule('lap2', 'Lap two is display only', fail => {
    for (const p of pieces) {
      const carry = pieceKinds[p.kind]?.carry
      if (!carry || !p.lap2) continue
      const second = {...p, params: {...p.params, ...p.lap2}}
      for (let i = 0; i <= 200; i++) if (carry(second, i / 200) !== carry(p, i / 200)) {
        fail(p.id + ' changes its carry on lap two')
        break
      }
    }
  })

  const pending = results.flatMap(r => r.pending)
  return {id: card.id, list, length: L, rules: results, ok: results.every(r => !r.errors.length), pending, markers}
}

export function formatCourseReport(report: CourseReport) {
  const lines = [report.id + ' (' + (report.list === 'A' ? 'list A' : 'full list') + ', ' + Math.round(report.length) + ' m): ' + (report.ok ? 'pass' : 'FAIL')]
  for (const r of report.rules) {
    const mark = r.errors.length ? 'FAIL' : r.pending.length ? 'pending' : 'ok'
    lines.push('  ' + String(r.rule).padStart(5) + ' ' + r.title + ': ' + mark)
    for (const e of r.errors) lines.push('        ' + e)
    for (const e of r.pending) lines.push('        pending: ' + e)
  }
  return lines.join('\n')
}
