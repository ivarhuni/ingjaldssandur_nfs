import { bigJumpSize, codSize, jumpArc, jumpLip, makeJumpPose, minJumpSpeed } from './race-jumps'
import { airAhead, makeAirArt, type AirMark, type AirReader } from './piece-air-art'
import type { PieceKind, PieceSample, PieceSpec } from './set-piece'
import { makeTrickArt, tricksAhead } from './trick-art'
import { Group } from 'three'
import type { Track, TrackFrame } from './types'

// Every air profile lifts the display frame along a curve of its own and
// sets the car back down on the base road before the span ends. The ramp
// and the big jump share the ramp's arc (src/race-jumps.ts); the others are
// built here. Each curve is a pure function of the span fraction, the
// lateral offset (deck and the glide's lean) and the lap's settings.
export const airProfiles = ['ramp', 'big', 'cod', 'glide', 'hops', 'swing', 'lift', 'float', 'deck'] as const
export type AirProfile = typeof airProfiles[number]

const touchdown = .9
const rounded = (u: number) => Math.max(0, Math.round(u * 1e11)) / 1e11
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const smooth = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
type Setting = number | string | boolean
type Settings = Readonly<Record<string, Setting>>

// The display sample of a non-ramp profile. `attitude` is the rate of
// climb the chassis shows, which may be calmer than the curve's own.
interface Sample { lift: number, attitude: number, airborne: boolean, compression: number, roll: number }
interface Shape {
  // Span fractions between which the speed floor holds; the same on every lap.
  readonly carry: readonly [number, number]
  readonly marks: readonly AirMark[]
  sample(u: number, span: number, lateral: number, speed: number, half: number, out: Sample): void
}

// Settling into the suspension after a touchdown, as the ramp does.
function settle(t: number, speed: number, scale = 1) {
  const s = 4 * t * (1 - t)
  return s * s * Math.min(1, Math.max(0, speed) / 44) * scale
}

function read(settings: Settings | undefined, key: string, fallback: number) {
  const value = settings?.[key]
  return typeof value === 'number' ? value : fallback
}

// A chain of arcs between contact heights: the hops over pads at road
// level, or balloon tops for the float. Arc lengths follow the square root
// of their height, as a thrown body's would at one speed.
interface Arc { readonly from: number, readonly to: number, readonly y0: number, readonly y1: number, readonly peak: number }
function chain(lead: number, tail: number, contacts: readonly number[], bumps: readonly number[], squash: number): Shape {
  const weights = bumps.map((bump, i) => Math.sqrt(bump + Math.abs(contacts[i + 1] - contacts[i]) / 2))
  const total = weights.reduce((a, b) => a + b, 0), room = 1 - lead - tail
  let at = lead
  const arcs: Arc[] = bumps.map((bump, i) => {
    const from = at
    at = i === bumps.length - 1 ? 1 - tail : at + room * weights[i] / total
    return {from, to: at, y0: contacts[i], y1: contacts[i + 1], peak: bump + Math.abs(contacts[i + 1] - contacts[i]) / 2}
  })
  const marks = arcs.map(({from, y0}) => ({u: from, y: y0}))
  marks.push({u: 1 - tail, y: 0})
  return {
    carry: [lead, 1 - tail], marks,
    sample(u, span, _lateral, speed, _half, out) {
      out.lift = out.attitude = out.compression = out.roll = 0
      out.airborne = false
      if (u <= lead) return
      if (u >= 1 - tail) {
        out.compression = settle((u - 1 + tail) / tail, speed)
        return
      }
      let arc = arcs[0]
      for (const next of arcs) if (u >= next.from) arc = next
      const t = (u - arc.from) / (arc.to - arc.from), length = (arc.to - arc.from) * span
      out.lift = arc.y0 + (arc.y1 - arc.y0) * t + 4 * arc.peak * t * (1 - t)
      // Level the chassis at every contact so the pitch never steps.
      const level = smooth(t / .16) * smooth((1 - t) / .16)
      out.attitude = .5 * level * ((arc.y1 - arc.y0) + 4 * arc.peak * (1 - 2 * t)) / length
      out.airborne = true
      if (arc !== arcs[0] && t < .08) out.compression = squash * (1 - t / .08) ** 2
    },
  }
}

function lerpHeights(count: number, first: number, last: number) {
  return Array.from({length: count}, (_, i) => count > 1 ? first + (last - first) * i / (count - 1) : first)
}

// Five shortening skips by default; rising settings make trampolines.
function hops(settings: Settings | undefined, span: number) {
  const count = read(settings, 'count', 5)
  const heights = lerpHeights(count, read(settings, 'first', 6), read(settings, 'last', 2.5))
  return chain(clamp(25 / span, .05, .15), .1, new Array(count + 1).fill(0), heights, .7)
}

// Balloon tops between a launch pad and the far meadow.
function float(settings: Settings | undefined, span: number) {
  const count = read(settings, 'count', 3)
  const tops = lerpHeights(count, read(settings, 'first', 9), read(settings, 'last', 12))
  const contacts = [0, ...tops, 0]
  return chain(clamp(20 / span, .05, .12), .1, contacts, contacts.slice(1).map(() => 3), .5)
}

// A plate rises to the launch height; the car floats down along the road
// line, rides a gentle swell midway and touches down level. A lap-two
// thermal lifts the swell higher.
export const glideLean = .3
function glide(settings: Settings | undefined, span: number, lap2: Settings | undefined): Shape {
  const height = read(settings, 'height', clamp(.045 * span, 6, 20))
  const swell = .3 * height + read(lap2, 'thermal', 0)
  const rise = clamp(50 / span, .1, .3)
  const marks = [{u: 0, y: 0}, {u: rise, y: height}, {u: (rise + touchdown) / 2, y: height / 2 + swell}, {u: touchdown, y: 0}]
  return {
    carry: [0, touchdown], marks,
    sample(u, span, lateral, speed, half, out) {
      out.lift = out.attitude = out.compression = out.roll = 0
      out.airborne = false
      if (u < rise) {
        const x = u / rise
        out.lift = height * x * x * (3 - 2 * x)
        out.attitude = height * 6 * x * (1 - x) / (rise * span)
      } else if (u < touchdown) {
        const t = (u - rise) / (touchdown - rise), length = (touchdown - rise) * span
        // The swell rises and falls over the middle two-fifths of the flight.
        const w = clamp((t - .3) / .4, 0, 1), bump = Math.sin(Math.PI * w), wings = Math.sin(Math.PI * t)
        out.lift = height * (1 - t * t * (3 - 2 * t)) + swell * bump * bump
        out.attitude = (-height * 6 * t * (1 - t) + swell * Math.PI * Math.sin(2 * Math.PI * w) / .4) / length
        out.airborne = true
        // Lean towards the side of the road the car holds, from lateral
        // position alone, wings level at launch and touchdown.
        out.roll = glideLean * clamp(lateral / half, -1, 1) * wings * wings
      } else {
        out.compression = settle((u - touchdown) / (1 - touchdown), speed, .5)
      }
    },
  }
}

// A crane catches the car and swings it over in one soft arc, or passes it
// between two on lap two. The chassis hangs nearly level.
function swing(settings: Settings | undefined, span: number, lap2: Settings | undefined): Shape {
  const height = read(settings, 'height', clamp(.11 * span, 4, 10))
  const twice = read(lap2, 'count', 1) === 2
  const [from, to] = [.1, .9]
  const arc = (t: number) => twice
    ? .8 * Math.sin(Math.PI * t) ** 2 + .35 * Math.sin(2 * Math.PI * t) ** 2
    : Math.sin(Math.PI * t) ** 2
  const rate = (t: number) => twice
    ? .8 * Math.PI * Math.sin(2 * Math.PI * t) + .35 * 2 * Math.PI * Math.sin(4 * Math.PI * t)
    : Math.PI * Math.sin(2 * Math.PI * t)
  const marks = twice
    ? [{u: from, y: 0}, {u: from + .3 * (to - from), y: height}, {u: from + .7 * (to - from), y: height}, {u: to, y: 0}]
    : [{u: from, y: 0}, {u: (from + to) / 2, y: height}, {u: to, y: 0}]
  return {
    carry: [from, to], marks,
    sample(u, span, _lateral, speed, _half, out) {
      out.lift = out.attitude = out.compression = out.roll = 0
      out.airborne = false
      if (u <= from) return
      if (u >= to) {
        out.compression = settle((u - to) / (1 - to), speed, .6)
        return
      }
      const t = (u - from) / (to - from)
      out.lift = height * arc(t)
      out.attitude = .35 * height * rate(t) / ((to - from) * span)
      out.airborne = true
    },
  }
}

// A belt climbs above the road and lets the car down a short chute at the top.
function lift(settings: Settings | undefined, span: number): Shape {
  const height = read(settings, 'height', clamp(.04 * span, 6, 16))
  const [top, end] = [.82, .96]
  return {
    carry: [0, end], marks: [{u: 0, y: 0}, {u: top, y: height}, {u: end, y: 0}],
    sample(u, span, _lateral, speed, _half, out) {
      out.lift = out.attitude = out.compression = out.roll = 0
      out.airborne = false
      if (u < top) {
        const x = u / top
        out.lift = height * (x - Math.sin(2 * Math.PI * x) / (2 * Math.PI))
        out.attitude = height * (1 - Math.cos(2 * Math.PI * x)) / (top * span)
      } else if (u < end) {
        const x = (u - top) / (end - top)
        out.lift = height * (1 - x * x * (3 - 2 * x))
        out.attitude = -height * 6 * x * (1 - x) / ((end - top) * span)
      } else {
        out.compression = settle((u - end) / (1 - end), speed, .5)
      }
    },
  }
}

// Wagon decks on one side of the road. Only the ramp lane climbs: up the
// tail ramp, along the decks and off a kicker over the lead tractor. The
// ground lane, the outer strip on the other side, stays on the road. A car
// is wholly in one lane or the other, never half-way up a deck edge.
const deckPhases = {tail: .12, kick: .7, launch: .76, land: .94}
// Where the ramp lane begins, in metres from the centreline towards its
// side. Below zero the centre line, the held-accelerator line, rides it.
export const deckLane = -2
export function deckEdge(settings: Settings | undefined) {
  const side = read(settings, 'side', 1) < 0 ? -1 : 1
  return {side, lane: read(settings, 'lane', deckLane)}
}
function deck(settings: Settings | undefined, span: number): Shape {
  const {side, lane: edge} = deckEdge(settings)
  const height = read(settings, 'deck', 1.6), kicker = 1.4
  const {tail, kick, launch, land} = deckPhases
  // The flight leaves the kicker on its tangent.
  const exit = 2 * kicker / ((launch - kick) * span), flight = (land - launch) * span
  const peak = (exit * flight + height + kicker) / 4
  const marks = [{u: 0, y: 0}, {u: tail, y: height}, {u: kick, y: height}, {u: launch, y: height + kicker}, {u: land, y: 0}]
  return {
    carry: [launch, land], marks,
    sample(u, span, lateral, speed, _half, out) {
      out.lift = out.attitude = out.compression = out.roll = 0
      out.airborne = false
      const gate = lateral * side >= edge ? 1 : 0
      if (!gate) return
      let lift = 0, slope = 0
      if (u < tail) {
        const x = u / tail
        lift = height * x * x * (3 - 2 * x)
        slope = height * 6 * x * (1 - x) / (tail * span)
      } else if (u < kick) {
        lift = height
      } else if (u < launch) {
        const x = (u - kick) / (launch - kick)
        lift = height + kicker * x * x
        slope = 2 * kicker * x / ((launch - kick) * span)
      } else if (u < land) {
        const t = (u - launch) / (land - launch), y0 = height + kicker
        lift = y0 * (1 - t) + 4 * peak * t * (1 - t)
        const level = smooth((1 - t) / .2)
        slope = level * (-y0 + 4 * peak * (1 - 2 * t)) / flight
        out.airborne = gate > .5 && u > launch
      } else {
        out.compression = settle((u - land) / (1 - land), speed, gate)
      }
      out.lift = gate * lift
      out.attitude = gate * slope
    },
  }
}

function build(spec: PieceSpec, lap: number): Shape | undefined {
  const lap2 = lap ? spec.lap2 : undefined
  const settings = lap2 ? {...spec.params, ...lap2} : spec.params
  switch (spec.profile) {
    case 'glide': return glide(spec.params, spec.span, lap2)
    case 'hops': return hops(settings, spec.span)
    case 'swing': return swing(spec.params, spec.span, lap2)
    case 'lift': return lift(spec.params, spec.span)
    case 'float': return float(settings, spec.span)
    case 'deck': return deck(spec.params, spec.span)
  }
}

// Shapes are fixed by their spec, so remember both laps' per spec object.
const shapes = new WeakMap<PieceSpec, [Shape | undefined, Shape | undefined]>()
function shapeOf(spec: PieceSpec, lap: number) {
  let known = shapes.get(spec)
  if (!known) shapes.set(spec, known = [build(spec, 0), spec.lap2 ? build(spec, 1) : undefined])
  return lap >= 1 && spec.lap2 ? known[1] : known[0]
}

// A big jump keeps the ramp's arc and scales it to its apex; the arc
// and its size live with the race's jumps (src/race-jumps.ts).
export { bigJumpSize }
// The leap through the great cod (src/race-tricks.ts) rides the same arc.
const arched = (spec: PieceSpec) => spec.profile === 'ramp' || spec.profile === 'big' || spec.profile === 'cod'
const arcSize = (spec: PieceSpec) => spec.profile === 'big' ? bigJumpSize(spec) : spec.profile === 'cod' ? codSize(spec) : 1

// The chassis climbs the curve's slope on a curved, graded road. An inside
// wheel covers the same rise in less horizontal travel.
function incline(slope: number, lift: number, frame: TrackFrame, lateral: number) {
  const grade = frame.forward.y
  const run = Math.sqrt(1 - grade * grade)
  const bend = lateral * frame.curvature * Math.min(1, lift / .1)
  return Math.atan2(grade + slope, run - bend) - Math.atan2(grade, run)
}

const scratch: Sample = {lift: 0, attitude: 0, airborne: false, compression: 0, roll: 0}

// Height and roll of a profile at a span fraction, for the art and tests.
// The deck answers for its ramp lane.
export function airLift(track: Pick<Track, 'width'>, spec: PieceSpec, lap: number, u: number, lateral = 0) {
  if (arched(spec)) {
    const pose = makeJumpPose()
    jumpArc(u * spec.span, spec.span, 0, pose, undefined, 0, arcSize(spec))
    return pose.lift
  }
  const shape = shapeOf(spec, lap)
  if (!shape) return 0
  const side = read(spec.params, 'side', 1) < 0 ? -1 : 1
  shape.sample(rounded(u), spec.span, spec.profile === 'deck' ? side * track.width / 2 : lateral, 0, track.width / 2, scratch)
  return scratch.lift
}

// The heights and stations a profile's art stands on, for each lap.
export function airMarks(spec: PieceSpec, lap: number): readonly AirMark[] {
  if (arched(spec)) return [{u: 0, y: 0}, {u: jumpLip, y: airLift({width: 0}, spec, lap, jumpLip)}, {u: touchdown, y: 0}]
  return shapeOf(spec, lap)?.marks ?? []
}

// Cue stations as span fractions for each profile and lap: `launch` where
// the car leaves the road or the timber, a `bounce` at each pad or balloon
// it meets in the air, and `landing` where it is back on the road. The
// kind's own cues stay the ramp's.
export function airCues(spec: PieceSpec, lap: number): readonly { readonly name: string, readonly at: number }[] {
  const marks = airMarks(spec, lap)
  if (!marks.length) return []
  const [first, ...rest] = marks, last = rest.pop()!
  switch (spec.profile) {
    case 'hops': case 'float':
      return [{name: 'launch', at: first.u}, ...rest.map(m => ({name: 'bounce', at: m.u})), {name: 'landing', at: last.u}]
    case 'ramp': case 'big': case 'cod': case 'glide':
      return [{name: 'launch', at: marks[1].u}, {name: 'landing', at: last.u}]
    case 'deck':
      return [{name: 'launch', at: marks[3].u}, {name: 'landing', at: last.u}]
    default: // swing and lift: caught or carried from the first mark
      return [{name: 'launch', at: first.u}, {name: 'landing', at: last.u}]
  }
}

type Range = readonly [number, number, 'int'?] | readonly string[]
interface Rule { readonly span: readonly [number, number], readonly params: Readonly<Record<string, Range>>, readonly lap2: Readonly<Record<string, Range>> }
const count = (a: number, b: number): Range => [a, b, 'int']
export const airRules: Readonly<Record<AirProfile, Rule>> = {
  ramp: {span: [100, 160], params: {}, lap2: {}},
  // The deck is built once, so a big jump's apex is the same on every lap.
  big: {span: [130, 240], params: {apex: [6, 20]}, lap2: {}},
  // Its mouth and gullet are built for one arc.
  cod: {span: [180, 200], params: {}, lap2: {}},
  // A glide's canopy is a wing, or a parachute ('chute'); a swing's carrier
  // a sling, or a mitten. Both are art only.
  // `clearFrom` to `clearTo` is a stretch of the flight with no hoop or
  // mast, and `masts` the metres at which the lip masts stand on the plate.
  glide: {span: [100, 500], params: {height: [3, 24], canopy: ['wing', 'chute'], clearFrom: [0, 500], clearTo: [0, 500], masts: [0, 150]},
    lap2: {thermal: [0, 8]}},
  hops: {span: [150, 450], params: {count: count(2, 8), first: [1, 14], last: [1, 14]}, lap2: {count: count(2, 8), last: [1, 14]}},
  swing: {span: [60, 160], params: {height: [3, 12], carrier: ['sling', 'mitten']}, lap2: {count: count(1, 2)}},
  lift: {span: [150, 450], params: {height: [3, 18]}, lap2: {}},
  float: {span: [180, 420], params: {count: count(1, 5), first: [4, 16], last: [4, 18]}, lap2: {count: count(1, 5), last: [4, 18]}},
  deck: {span: [150, 320], params: {side: count(-1, 1), lane: [-4, 4], deck: [1, 3]}, lap2: {}},
}

function settingsProblems(id: string, label: string, settings: Settings | undefined, allowed: Readonly<Record<string, Range>>) {
  const problems: string[] = []
  for (const [key, value] of Object.entries(settings ?? {})) {
    const range = allowed[key]
    if (!range) { problems.push(`${id}: ${label} ${key} is not an air setting here`); continue }
    if (typeof range[0] === 'string') {
      if (!(range as readonly string[]).includes(value as string)) problems.push(`${id}: ${label} ${key} ${String(value)} is not one of ${range.join(', ')}`)
      continue
    }
    const [min, max, int] = range as readonly [number, number, 'int'?]
    if (typeof value !== 'number' || !(value >= min && value <= max) || (int && !Number.isInteger(value)))
      problems.push(`${id}: ${label} ${key} ${String(value)} lies outside ${min}-${max}`)
  }
  return problems
}

// Every hop or balloon arc keeps at least this many metres of road.
const shortestArc = 20

function validate(spec: PieceSpec) {
  const rule = (airRules as Record<string, Rule | undefined>)[spec.profile]
  if (!rule) return [`${spec.id}: no air profile ${spec.profile}`]
  const problems = [
    ...settingsProblems(spec.id, 'setting', spec.params, rule.params),
    ...settingsProblems(spec.id, 'lap-two setting', spec.lap2, rule.lap2),
  ]
  const [min, max] = rule.span
  if (!(spec.span >= min && spec.span <= max)) problems.push(`${spec.id}: a ${spec.profile} spans ${min}-${max} m, not ${spec.span}`)
  if (spec.profile === 'deck' && read(spec.params, 'side', 1) === 0) problems.push(`${spec.id}: the ramp lane needs side -1 or 1`)
  if (spec.profile === 'glide') {
    const from = read(spec.params, 'clearFrom', NaN), to = read(spec.params, 'clearTo', NaN)
    if (Number.isNaN(from) !== Number.isNaN(to) || from >= to || to > spec.span)
      problems.push(`${spec.id}: a bare stretch needs clearFrom before clearTo inside the span`)
    const plate = airMarks(spec, 0)[1].u * spec.span
    if (read(spec.params, 'masts', plate) > plate + 1e-9) problems.push(`${spec.id}: the lip masts stand on the plate, at most ${plate.toFixed(1)} m`)
  }
  if (!problems.length && (spec.profile === 'hops' || spec.profile === 'float')) for (const lap of [0, 1]) {
    const marks = airMarks(spec, lap)
    for (let i = 1; i < marks.length; i++) if ((marks[i].u - marks[i - 1].u) * spec.span < shortestArc)
      problems.push(`${spec.id}: lap ${lap + 1} has an arc under ${shortestArc} m`)
  }
  return [...new Set(problems)]
}

// What the art reads of the kind; tests may swap a part of it.
export const airReader: AirReader = {
  lift: airLift, marks: airMarks, bigSize: bigJumpSize,
  lane: spec => {
    const {side, lane} = deckEdge(spec.params)
    return {side: side < 0 ? -1 : 1, lane}
  },
  pose: (track, spec, station, lateral, speed, lap, frame, out) => airKind.pose!(track, spec, station, lateral, speed, lap, frame, out),
  carrier: spec => {
    const value = spec.params?.[spec.profile === 'glide' ? 'canopy' : 'carrier']
    return value === 'chute' || value === 'mitten' ? value : spec.profile === 'glide' ? 'wing' : 'sling'
  },
}

// One per profile no raced card carries yet, each in a gap of a raced lap.
const samples: PieceSample[] = [
  {track: 'brekka', spec: {id: 'brekka.sample-big', kind: 'air', profile: 'big', start: 1450, span: 190, params: {apex: 11}}},
  {track: 'hals', spec: {id: 'hals.sample-glide', kind: 'air', profile: 'glide', start: 1500, span: 460, lap2: {thermal: 4}}},
  {track: 'villingadalur', spec: {id: 'villingadalur.sample-skip', kind: 'air', profile: 'hops', start: 1000, span: 300, lap2: {count: 7}}},
  {track: 'villingadalur', spec: {id: 'villingadalur.sample-trampolines', kind: 'air', profile: 'hops', start: 2000, span: 400, params: {count: 3, first: 4, last: 10}, lap2: {count: 4, last: 12}}},
  {track: 'hraun', spec: {id: 'hraun.sample-swing', kind: 'air', profile: 'swing', start: 560, span: 80, lap2: {count: 2}}},
  {track: 'saebol-3', spec: {id: 'saebol-3.sample-lift', kind: 'air', profile: 'lift', start: 600, span: 370}},
  {track: 'hals', spec: {id: 'hals.sample-float', kind: 'air', profile: 'float', start: 600, span: 290, lap2: {count: 4, last: 15}}},
  {track: 'saebol-3', spec: {id: 'saebol-3.sample-deck', kind: 'air', profile: 'deck', start: 1800, span: 210, params: {side: 1}}},
]

export const airKind: PieceKind = {
  id: 'air',
  profiles: airProfiles,
  samples,
  validate: (_track, spec) => validate(spec),
  pose(track, spec, station, lateral, speed, lap, frame, out) {
    if (!(station >= spec.start - 1e-9 && station < spec.start + spec.span - 1e-9)) return false
    const along = station - spec.start, span = spec.start + spec.span - spec.start
    let roll = 0
    if (arched(spec)) {
      jumpArc(along, span, speed, out, frame, lateral, arcSize(spec))
    } else {
      const shape = shapeOf(spec, lap)
      if (!shape) return false
      shape.sample(rounded(along / span), span, lateral, speed, track.width / 2, scratch)
      out.lift = scratch.lift
      out.airborne = scratch.airborne
      out.compression = scratch.compression
      out.pitch = incline(scratch.attitude, scratch.lift, frame, lateral)
      roll = scratch.roll
    }
    frame.position.y += out.lift
    frame.forward.applyAxisAngle(frame.right, out.pitch)
    // Only the car leans; the chase camera keeps the base road's horizon.
    if (roll) frame.right.applyAxisAngle(frame.forward, roll)
    return true
  },
  carry(spec, u) {
    const v = rounded(u)
    if (arched(spec)) return v > jumpLip && v < touchdown ? minJumpSpeed : 0
    const shape = (airRules as Record<string, Rule | undefined>)[spec.profile] && shapeOf(spec, 0)
    return shape && v > shape.carry[0] && v < shape.carry[1] ? minJumpSpeed : 0
  },
  camera: 'pullback',
  cues: [{name: 'launch', at: jumpLip}, {name: 'landing', at: touchdown}],
  cuesFor: airCues,
  flags: {quietHints: true, bumper: 'allow', offSurface: true, reaction: 'wobble'},
  *ahead(track, specs, ctx) {
    yield* airAhead(track, specs.filter(s => s.profile !== 'cod'), ctx, airReader)
    yield* tricksAhead(track, specs.filter(s => s.profile === 'cod'))
  },
  build(track, specs, ctx) {
    const cods = specs.filter(s => s.profile === 'cod'), art = makeAirArt(track, cods.length ? specs.filter(s => s.profile !== 'cod') : specs, ctx, airReader)
    if (!cods.length) return art
    const great = makeTrickArt(track, cods, ctx), root = new Group().add(art.root, great.root)
    return {
      root,
      update(...frame) { art.update(...frame); great.update(...frame) },
      reset() { art.reset(); great.reset() },
    }
  },
  // The heaviest row of airBudgets (src/piece-air-art.ts), which
  // test/piece-air.test.ts measures profile by profile.
  budget: {draws: 3, triangles: 14000, programs: 2},
}
