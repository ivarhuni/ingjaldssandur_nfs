import type { ArtContext, PieceArt, PieceProp, PieceSample, PieceSpec } from './set-piece'
import { outlineSeconds, stoppingDistance } from './arena-breakables'
import { makePopArt } from './piece-pop-art'
import type { Track } from './types'

// The pop kit: festival paper, hay, cardboard and cloth that a car bursts
// through at full speed. Every pop wears the striped tape and crack mark of
// src/arena-signal.ts, and the promise runs one way: striped tape always
// pops (decision section 4 in .studio/t3/tracks/decision.md). A pop costs no
// speed and never moves a car; the simulation never reads this module.
// Burst units come back when the lane is clear, behind a flat white outline
// and never under a car or in its stopping lane (Karmageddon guard G1).
//
// The dress kind's `pop` profile draws its pieces through this kit. The
// style says what stands across the road:
// - doors: a festival barn or tent; taped door pairs at both ends burst
//   outward, with taped bales along the walls inside (params.bales);
// - tier: a giant cake whose taped bottom tier rings the road; the upper
//   tiers hang from a frame and never fall;
// - screens: one to three taped paper screens across the road;
// - pins: taped cardboard pins standing across the road like skittles,
//   with a timber stand beside it.
// Every row that stands across the road closes it from edge to edge in
// lane-sized panels, so whatever line a car drives it bursts its own panel
// and leaves the rest of the row standing for the cars behind it. A row is
// the unit of play: it restocks on its own, and a rival drives through a
// unit with a wobble instead of a burst when a human-driven car will reach
// that row before a restock could finish.
// Costumes dress the plain timber and canvas in a track's own art file.

export const popStyles = ['doors', 'tier', 'screens', 'pins'] as const
export type PopStyle = typeof popStyles[number]
export type PopUnitKind = 'leaf' | 'bale' | 'tier' | 'pin'

type Setting = number | string | boolean
type Settings = Readonly<Record<string, Setting>>

// What a burst unit is, in the road frame at its own station: metres into
// the span, metres right of the centreline, and its size across the road,
// up and along it. `turn` turns the unit about the vertical from facing
// along the road. `reach` is the half-width across the road a car's body
// must meet to burst it.
export interface PopUnit {
  readonly name: string
  readonly kind: PopUnitKind
  readonly at: number
  readonly lateral: number
  readonly width: number
  readonly height: number
  readonly depth: number
  readonly base: number
  readonly turn: number
  readonly reach: number
  readonly shards: number
  // The row the unit belongs to: a row restocks as one.
  readonly row: number
}

export interface PopLayout {
  readonly style: PopStyle
  readonly half: number
  readonly units: readonly PopUnit[]
  // Per row: whether it stands across the road, so that every car meets
  // one of its units. Bales along the walls are rows that do not.
  readonly across: readonly boolean[]
  // doors: where the structure starts and ends, metres into the span.
  readonly entry: number
  readonly exit: number
  // tier: the drum's radius and centre; screens: each screen's place.
  readonly radius: number
  readonly centre: number
  readonly screens: readonly number[]
  // pins: the side of the road the stand is on.
  readonly side: number
}

// A car's outer edge stops this far beyond the road edge (src/race.ts
// Driver.limit plus the wheels), so a leaf reaches past it and every
// timber post stands clear of it, as the marker posts do.
export const edgeReach = 1.3
export const postClear = 1.9
// Half the width of a car's body: it bursts what it meets across the road.
export const bodyHalf = 1
// A car's nose bursts a unit this far ahead of the car's centre, past the
// longest car's half length (src/race.ts Chassis), so the burst happens in
// front of the bonnet and every shard starts ahead of the car.
export const noseAhead = 2.6
// The widest panel of a row across the road: about a lane, so a car takes
// its own panel and not the row.
export const panelMost = 3.2
// Leaves and screens: height and thickness.
const leafHeight = 6, screenHeight = 5.2, leafDepth = .35
const bale = {width: 1.4, height: 1.2, depth: 1.4}
export const pin = {width: 1.1, height: 1.7, depth: 1.1}
// The cake's taped bottom tier is as tall as the frame's middle tier hangs,
// so the three tiers stack.
export const tierHeight = 5.6
const tierDepth = .55
// Shards a panel, tier segment, bale and pin burst into.
const panelShards = 16, baleShards = 6, pinShards = 4
// The farthest a car's centre gets past the road edge, and the most a pin
// rack's neighbours may stand apart across the road so that no line
// between them misses both.
const carSlack = edgeReach - bodyHalf, pinGapMost = 2 * (pin.width / 2 + bodyHalf)
// Pins: metres along the road between the rack's rows.
const pinRowGap = 1.6
// Doors: the structure's longest and shortest; bales and pins allowed.
const longest = 48, shortest = 16, maxBales = 8
// The narrowest raced road (Háls, Villingadalur, Sæból 3). The props are
// declared at this width; every leaf and tier reaches the road edges at any
// width, so a wider road only widens them.
export const declaredWidth = 16.5
// The cake stands on a nearly straight road, so its ring meets the road
// where the plan says.
export const tierRadius = 150

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
function read(settings: Settings | undefined, key: string, fallback: number) {
  const value = settings?.[key]
  return typeof value === 'number' ? value : fallback
}

export function popStyle(spec: PieceSpec): PopStyle {
  const value = spec.params?.style
  return (popStyles as readonly Setting[]).includes(value as Setting) ? value as PopStyle : 'doors'
}

// A row of lane-sized panels across the road, reaching past both edges.
function panels(name: string, at: number, half: number, height: number, row: number): PopUnit[] {
  const total = 2 * (half + edgeReach), count = Math.ceil(total / panelMost - 1e-9), width = total / count
  return Array.from({length: count}, (_, k) => ({
    name: name + '-' + (k + 1), kind: 'leaf' as const, at, lateral: -total / 2 + (k + .5) * width, width, height,
    depth: leafDepth, base: .05, turn: 0, reach: width / 2, shards: panelShards, row,
  }))
}

// The pins' lateral pitch on a road of this half width: the rack's outer
// pins meet a car at the farthest it gets past either edge.
function pinPitch(count: number, half: number) {
  const pairs = Math.floor((count - 1) / 2)
  return (half + carSlack - pinGapMost / 2) / pairs
}

// The units and frame of one pop piece on a road of the given width.
export function popLayout(spec: PieceSpec, width: number): PopLayout {
  const style = popStyle(spec), half = width / 2, span = spec.span, p = spec.params
  const units: PopUnit[] = [], across: boolean[] = []
  let entry = 0, exit = span, radius = 0, centre = span / 2
  const screens: number[] = [], side = 1
  if (style === 'doors') {
    const length = clamp(read(p, 'length', Math.min(span - 8, longest)), shortest, span - 4)
    entry = (span - length) / 2
    exit = entry + length
    units.push(...panels('entry-doors', entry + 1, half, leafHeight, 0), ...panels('exit-doors', exit - 1, half, leafHeight, 1))
    across.push(true, true)
    const count = Math.round(clamp(read(p, 'bales', 0), 0, maxBales))
    for (let i = 0; i < count; i++) {
      // Along both walls inside, alternating sides, clear of the doors.
      // Each bale is a row of its own that a car bursts only by clipping it.
      const at = entry + 6 + (length - 12) * (count > 1 ? i / (count - 1) : .5)
      const lateral = (i % 2 ? 1 : -1) * (half - 1.1)
      units.push({name: 'bale-' + (i + 1), kind: 'bale', at, lateral, ...bale, base: 0, turn: 0, reach: bale.width / 2,
        shards: baleShards, row: across.length})
      across.push(false)
    }
  } else if (style === 'tier') {
    radius = half + 2.4
    // An even ring of segments no wider than a panel: the front half is one
    // row, the back half the other.
    const segments = 2 * Math.ceil(Math.PI / Math.asin(panelMost / 2 / radius) / 2)
    const chord = 2 * radius * Math.sin(Math.PI / segments)
    for (let i = 0; i < segments; i++) {
      // The ring's segments, each a taped face tangent to the drum.
      const angle = 2 * Math.PI * (i + .5) / segments
      const along = -radius * Math.cos(angle), lateral = radius * Math.sin(angle)
      const reach = chord / 2 * Math.abs(Math.cos(angle)) + tierDepth / 2 * Math.abs(Math.sin(angle))
      // A segment beyond a car's reach never bursts and throws nothing.
      const reached = Math.abs(lateral) - reach - bodyHalf <= half + carSlack
      units.push({name: 'tier-' + (i + 1), kind: 'tier', at: centre + along, lateral, width: chord + .05, height: tierHeight,
        depth: tierDepth, base: 0, turn: angle, reach, shards: reached ? panelShards : 0, row: along < 0 ? 0 : 1})
    }
    across.push(true, true)
  } else if (style === 'screens') {
    const count = Math.round(clamp(read(p, 'count', 3), 1, 3))
    for (let i = 0; i < count; i++) {
      const at = span * (i + .5) / count
      screens.push(at)
      units.push(...panels('screen-' + (i + 1), at, half, screenHeight, i))
      across.push(true)
    }
  } else {
    // A skittle arrowhead across the whole road, one row: the head pin on
    // the centreline, then pairs ever wider and farther along, and with an
    // even count a last pin behind on the centreline. Neighbours stand
    // close enough across the road that every line meets a pin.
    const count = Math.round(clamp(read(p, 'count', 10), 4, 10)), pairs = Math.floor((count - 1) / 2)
    const pitch = pinPitch(count, half), head = centre - 2.4
    const place = (lateral: number, rank: number) => units.push({name: 'pin-' + (units.length + 1), kind: 'pin',
      at: head + pinRowGap * rank, lateral, ...pin, base: 0, turn: 0, reach: pin.width / 2, shards: pinShards, row: 0})
    place(0, 0)
    for (let k = 1; k <= pairs; k++) for (const sign of [-1, 1]) place(sign * k * pitch, k)
    if (count % 2 === 0) place(0, pairs + 1)
    across.push(true)
  }
  return {style, half, units, across, entry, exit, radius, centre, screens, side}
}

export function validatePop(track: Track, spec: PieceSpec): string[] {
  const errors: string[] = [], style = popStyle(spec), half = track.width / 2, p = spec.params
  const fail = (message: string) => errors.push(spec.id + ': ' + message)
  if (p?.style !== undefined && !(popStyles as readonly Setting[]).includes(p.style)) fail('unknown pop style ' + p.style)
  for (const [key, value] of Object.entries({...p, ...spec.lap2})) {
    if (typeof value === 'number' && !Number.isFinite(value)) fail(key + ' is ' + value)
  }
  if (spec.lap2 && Object.keys(spec.lap2).length) fail('a pop has no lap-two settings; its costume dresses lap two')
  if (!(spec.span >= 30 && spec.span <= 200)) fail('a pop spans 30-200 m, not ' + spec.span)
  const whole = (key: string, lo: number, hi: number) => {
    const value = p?.[key]
    if (value !== undefined && !(typeof value === 'number' && Number.isInteger(value) && value >= lo && value <= hi))
      fail(key + ' must be a whole number ' + lo + '-' + hi)
  }
  if (style === 'doors') {
    const length = p?.length
    if (length !== undefined && !(typeof length === 'number' && length >= shortest && length <= spec.span - 4))
      fail('length must be ' + shortest + '-' + (spec.span - 4) + ' m')
    whole('bales', 0, maxBales)
  }
  if (style === 'tier') {
    const radius = half + 2.4
    if (spec.span < 2 * radius + 8) fail('a cake ' + (2 * radius).toFixed(1) + ' m across needs a ' + Math.ceil(2 * radius + 8) + ' m span')
    let sharpest = 0
    for (let s = spec.start; s <= spec.start + spec.span; s += 2) sharpest = Math.max(sharpest, Math.abs(track.at(s).curvature))
    if (sharpest > 1 / tierRadius) fail('a cake needs a radius of ' + tierRadius + ' m or more, not ' + Math.round(1 / sharpest) + ' m')
  }
  if (style === 'screens') {
    whole('count', 1, 3)
    const count = read(p, 'count', 3)
    if (spec.span / count < 25) fail('screens stand at least 25 m apart')
  }
  if (style === 'pins') {
    whole('count', 4, 10)
    if (p?.lateral !== undefined) fail('the pins stand across the whole road, so lateral is not a setting')
    // The rack covers every line a car can drive, the held accelerator's
    // included, so no neighbouring pins leave a gap a car slips through.
    const count = Math.round(clamp(read(p, 'count', 10), 4, 10))
    if (pinPitch(count, half) > pinGapMost) {
      const least = 2 * Math.ceil((half + carSlack - pinGapMost / 2) / pinGapMost) + 1
      fail(count + ' pins leave a gap across a ' + track.width + ' m road: it needs ' + least + ' or more')
    }
  }
  return errors
}

// Every prop the piece places, for the tape lint and the assist-line
// check. The units pop; the frame, the canvas, the cake's upper tiers and
// the pins' stand are solid, unmarked and never break.
export function popProps(spec: PieceSpec): PieceProp[] {
  const layout = popLayout(spec, declaredWidth), half = layout.half
  const props: PieceProp[] = layout.units.map(u => ({
    name: u.name, role: 'pop', taped: true, cracked: true, face: Math.max(u.width, u.height),
    postShaped: u.height > 3 * u.width && u.width < .5, lateral: [u.lateral - u.reach, u.lateral + u.reach],
  }))
  const outer = layout.style === 'tier' ? layout.radius + 1.6 : half + postClear + .3
  props.push({name: 'frame', role: 'solid', taped: false, cracked: false, face: 0, postShaped: false, lateral: [-outer, outer]})
  if (layout.style === 'pins') {
    const near = half + 2.2, far = half + 6.2
    props.push({name: 'stand', role: 'solid', taped: false, cracked: false, face: 0, postShaped: false,
      lateral: layout.side > 0 ? [near, far] : [-far, -near]})
  }
  return props
}

// Moments at fractions of the span: each row of units a car bursts through.
// The pop's sound comes from its one impacts.emit, when a unit actually
// breaks; these cues place risers and tails for the sound lane.
export function popCues(spec: PieceSpec): { readonly name: string, readonly at: number }[] {
  const layout = popLayout(spec, declaredWidth), span = spec.span
  if (layout.style === 'doors') return [{name: 'burst', at: (layout.entry + 1) / span}, {name: 'burst', at: (layout.exit - 1) / span}]
  if (layout.style === 'tier') return [{name: 'burst', at: (layout.centre - layout.radius) / span}, {name: 'burst', at: (layout.centre + layout.radius) / span}]
  if (layout.style === 'screens') return layout.screens.map(at => ({name: 'burst', at: at / span}))
  return [{name: 'skittles', at: (layout.centre - 2.4) / span}]
}

// ---- The field: what stands, what has burst and what comes back --------

// A racer as the field reads it.
export interface PopRacer {
  readonly distance: number
  readonly lateral: number
  readonly speed: number
}

// A row of units that restock together, at its lap stations.
export interface PopSite {
  readonly start: number
  readonly end: number
  // Whether the row stands across the road (PopLayout.across).
  readonly across: boolean
  // Lap stations, metres right of the centreline, burst reach, and the
  // unit's index in its layout.
  readonly units: readonly { readonly station: number, readonly lateral: number, readonly reach: number, readonly index: number }[]
}

// Seconds a row rests after its last burst before its outline shows, so
// the shards are clear first; metres a car must be past the far end.
export const restSeconds = 1
export const clearBehind = 8
// A step longer than this is a reset or a seek, which bursts nothing.
const longestStep = 80
// Seconds: a human-driven car farther from a row than this makes no rival
// yield there, as any restock finishes long before it arrives. A human is
// judged at this pace at least (m/s, about the fastest car's top), as a car
// still accelerating arrives sooner than its speed says; the restock gets
// this margin on top.
const yieldHorizon = 12, yieldPace = 65, yieldMargin = .5
const wrap = (x: number, L: number) => ((x % L) + L) % L

// Bursts, wobbles and restocks found in one step, in preallocated arrays.
export class PopEvents {
  count = 0
  readonly unit: Int32Array
  readonly racer: Int32Array
  readonly speed: Float32Array
  // Units a rival drove through without bursting them.
  wobbles = 0
  readonly wobbleUnit: Int32Array
  readonly wobbleRacer: Int32Array
  restocked = 0
  readonly sites: Int32Array
  constructor(units: number, sites: number) {
    this.unit = new Int32Array(units)
    this.racer = new Int32Array(units)
    this.speed = new Float32Array(units)
    this.wobbleUnit = new Int32Array(units)
    this.wobbleRacer = new Int32Array(units)
    this.sites = new Int32Array(sites)
  }
}

// Pure presentation state over the racers' distances: no wall clock and no
// randomness, so two views fed the same racers and the same human-driven
// seats agree.
export class PopField {
  readonly standing: Uint8Array
  // Per row: seconds since its last burst, and seconds into its outline
  // (negative while none shows).
  readonly rest: Float64Array
  readonly outline: Float64Array
  readonly events: PopEvents
  private readonly first: Int32Array
  private previous = new Float64Array(16).fill(NaN)

  constructor(private readonly length: number, readonly sites: readonly PopSite[]) {
    let units = 0
    this.first = new Int32Array(sites.length + 1)
    sites.forEach((site, i) => { this.first[i] = units; units += site.units.length })
    this.first[sites.length] = units
    this.standing = new Uint8Array(units).fill(1)
    this.rest = new Float64Array(sites.length)
    this.outline = new Float64Array(sites.length).fill(-1)
    this.events = new PopEvents(units, sites.length)
  }

  // The index of a row's first unit in `standing`.
  unitIndex(site: number, unit = 0) { return this.first[site] + unit }

  reset() {
    this.standing.fill(1)
    this.rest.fill(0)
    this.outline.fill(-1)
    this.previous.fill(NaN)
    this.events.count = this.events.wobbles = this.events.restocked = 0
  }

  // Bursts every unit a racer's nose met since the last step, then moves
  // each row's restock on. A step with no time passing does nothing.
  // `humans` flags the human-driven racers by index; without it racer 0,
  // the player, is the one.
  step(racers: readonly PopRacer[], dt: number, humans?: ArrayLike<number>) {
    const events = this.events
    events.count = events.wobbles = events.restocked = 0
    if (!(dt > 0)) return events
    if (this.previous.length < racers.length) {
      const grown = new Float64Array(racers.length).fill(NaN)
      grown.set(this.previous)
      this.previous = grown
    }
    const L = this.length
    for (let r = 0; r < racers.length; r++) {
      const {lateral, speed} = racers[r], nose = racers[r].distance + noseAhead, before = this.previous[r]
      this.previous[r] = nose
      if (!(nose > before) || nose - before > longestStep) continue
      const human = isHuman(humans, r), base = Math.floor(nose / L) * L
      for (let s = 0; s < this.sites.length; s++) {
        const units = this.sites[s].units
        let yields = -1
        for (let u = 0; u < units.length; u++) {
          const i = this.first[s] + u
          if (!this.standing[i]) continue
          const unit = units[u]
          if (Math.abs(lateral - unit.lateral) > unit.reach + bodyHalf) continue
          const key = base + unit.station, last = key - L
          if (!((before < key && key <= nose) || (before < last && last <= nose))) continue
          if (!human && yields < 0) yields = this.yields(s, r, racers, humans) ? 1 : 0
          if (yields > 0) {
            if (events.wobbles < events.wobbleUnit.length) {
              events.wobbleUnit[events.wobbles] = i
              events.wobbleRacer[events.wobbles++] = r
            }
            continue
          }
          this.standing[i] = 0
          this.rest[s] = 0
          this.outline[s] = -1
          const k = events.count++
          events.unit[k] = i
          events.racer[k] = r
          events.speed[k] = speed
        }
      }
    }
    for (let s = 0; s < this.sites.length; s++) this.restock(s, racers, dt)
    return events
  }

  // Whether a rival bursting row s now would leave a human-driven car an
  // empty row: the restock (rest, then a clear row, then the outline)
  // could not finish before that car's stopping lane reaches the row. The
  // cars still between it and the row's far end must clear first.
  yields(s: number, bursting: number, racers: readonly PopRacer[], humans?: ArrayLike<number>) {
    const {start, end} = this.sites[s], L = this.length, span = end - start
    for (let h = 0; h < racers.length; h++) {
      if (h === bursting || !isHuman(humans, h)) continue
      const human = racers[h], pace = Math.max(yieldPace, human.speed)
      const ahead = wrap(start - human.distance, L)
      const lock = (ahead - stoppingDistance(pace) - clearBehind) / pace
      if (lock > yieldHorizon) continue
      if (lock <= restSeconds + outlineSeconds + yieldMargin) return true
      let clear = 0
      for (let c = 0; c < racers.length; c++) {
        if (c === h) continue
        const toClear = wrap(end + clearBehind - racers[c].distance, L)
        if (toClear >= ahead + span + clearBehind) continue
        clear = Math.max(clear, toClear / Math.max(.5, racers[c].speed))
      }
      if (Math.max(restSeconds, clear) + outlineSeconds + yieldMargin >= lock) return true
    }
    return false
  }

  // Guard G1: the outline shows only once no car is on the row or in its
  // stopping lane, and an occupied row waits with its outline up.
  private restock(s: number, racers: readonly PopRacer[], dt: number) {
    const from = this.first[s], to = this.first[s + 1]
    let whole = true
    for (let i = from; i < to; i++) if (!this.standing[i]) { whole = false; break }
    if (whole) return
    if (this.rest[s] < restSeconds) { this.rest[s] += dt; return }
    if (!this.clear(s, racers)) return
    this.outline[s] = Math.max(0, this.outline[s]) + dt
    if (this.outline[s] < outlineSeconds) return
    this.standing.fill(1, from, to)
    this.outline[s] = -1
    this.events.sites[this.events.restocked++] = s
  }

  clear(s: number, racers: readonly PopRacer[]) {
    const {start, end} = this.sites[s], L = this.length
    for (let r = 0; r < racers.length; r++) {
      const {distance, speed} = racers[r]
      const station = wrap(distance, L)
      const ahead = wrap(start - station, L)
      const behind = wrap(station - end, L)
      if (behind <= clearBehind || ahead <= stoppingDistance(Math.max(0, speed)) + clearBehind) return false
      if (station >= start && station <= end) return false
    }
    return true
  }
}

function isHuman(humans: ArrayLike<number> | undefined, r: number) {
  return humans ? !!humans[r] : r === 0
}

// The rows of one piece: each row's lap stations on a road of this width,
// from a little before its first unit to a little past its last.
export function popSites(spec: PieceSpec, layout: PopLayout): PopSite[] {
  return layout.across.map((across, row) => {
    const units = layout.units.flatMap((u, index) => u.row === row
      ? [{station: spec.start + u.at, lateral: u.lateral, reach: u.reach, index}] : [])
    let start = Infinity, end = -Infinity
    for (const {station, index} of units) {
      const u = layout.units[index]
      const extent = Math.abs(u.depth / 2 * Math.cos(u.turn)) + Math.abs(u.width / 2 * Math.sin(u.turn))
      start = Math.min(start, station - extent - noseAhead)
      end = Math.max(end, station + extent)
    }
    return {start, end, across, units}
  })
}

// Per piece at its heaviest, as test/piece-pop.test.ts measures them at the
// largest sizes the rules allow. Each piece is one draw: the timber, the
// taped units, their shards and the restock outline share one buffer in the
// tape's signal program (src/arena-props.ts), new on the circuits.
export const popBudget = {draws: 1, triangles: 9000, programs: 1} as const

const samples: readonly PieceSample[] = [
  {track: 'brekka', spec: {id: 'brekka.sample-pop-doors', kind: 'dress', profile: 'pop', start: 2700, span: 80, params: {bales: 6}}},
  {track: 'vonarland', spec: {id: 'vonarland.sample-pop-tier', kind: 'dress', profile: 'pop', start: 2300, span: 60, params: {style: 'tier'}}},
  {track: 'saebol', spec: {id: 'saebol.sample-pop-screens', kind: 'dress', profile: 'pop', start: 1500, span: 120, params: {style: 'screens', count: 3}}},
  {track: 'hraun', spec: {id: 'hraun.sample-pop-pins', kind: 'dress', profile: 'pop', start: 1500, span: 60, params: {style: 'pins'}}},
]

export interface PopKit {
  readonly ready: boolean
  readonly samples: readonly PieceSample[]
  validate(track: Track, spec: PieceSpec): string[]
  props(spec: PieceSpec): PieceProp[]
  cues(spec: PieceSpec): { readonly name: string, readonly at: number }[]
  build(track: Track, specs: readonly PieceSpec[], ctx: ArtContext): PieceArt
  readonly budget: { readonly draws: number, readonly triangles: number, readonly programs: number }
}

export const popKit: PopKit = {
  ready: true,
  samples,
  validate: validatePop,
  props: popProps,
  cues: popCues,
  build: (track, specs, ctx) => makePopArt(track, specs, ctx),
  budget: popBudget,
}
