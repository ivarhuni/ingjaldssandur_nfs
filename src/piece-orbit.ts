import { MathUtils, Vector3, type BufferGeometry, type Material, type Mesh } from 'three'
import { loopsAhead, makeRaceLoops, steelRings } from './race-loop-art'
import { loopCarry, loopHalfWidth, loopStations } from './race-loops'
import { makeOrbitArt, type OrbitGeometry } from './piece-orbit-art'
import { makeTrickArt, tricksAhead } from './trick-art'
import { poseHelix, rideDeck } from './trick-deck'
import type { PieceKind, PiecePose, PieceSpec } from './set-piece'
import type { Track, TrackFrame } from './types'

// Two profiles. `loop` is today's vertical ring, `count` of them back to
// back in equal shares of the span. `roll` launches every car off a timber
// kicker into a flight through a tunnel of arches, turning it `turns` times
// about its own centre, onto a landing ramp. Both carry every car at the
// ring's speed floor, and only the car rolls: the camera keeps a level
// horizon, so nobody feels upside down.
const turn = 2 * Math.PI
type Loop = {start: number, end: number}
type Setting = number | string | boolean

// Today's rings measure 186-200 m, so each ring keeps a radius of 18-22 m.
const ringSpan = {min: 160, max: 220}
// A rolling car turns about its own centre, this far above the wheels, so
// it keeps its lane and never swings into a neighbour.
const heart = .7
// Kickers rise to 1.6 m over a fifth of a flight unit, at most 28 m, and
// leave at a slope of .14, which the flight's parabola continues. Each turn
// takes at least 30 m of flight; no flight is longer than 130 m.
const kick = 1.6, rampShare = .2, rampMax = 28, launch = .14, perTurn = 30, flightMax = 130
// A roll whose span gives each turn 120 m flies one unit per turn, with the
// gravel between; a shorter one makes all its turns in one flight.
const unitMin = 120

function setting(spec: PieceSpec, key: string, lap: number): Setting | undefined {
  return lap >= 1 && spec.lap2 && Object.hasOwn(spec.lap2, key) ? spec.lap2[key] : spec.params?.[key]
}
const loopCount = (spec: PieceSpec, lap: number) => Number(setting(spec, 'count', lap) ?? 1)
const rollTurns = (spec: PieceSpec, lap: number) => Number(setting(spec, 'turns', lap) ?? 1)

// Port of the ring in src/race-loops.ts, for any one ring of a piece. The
// arithmetic is the same, so a single ring poses bit for bit as today.
function radius(span: number) {
  return MathUtils.clamp(span * .106, 18, 22)
}

function travel(progress: number, span: number, r: number) {
  const fade = .12
  const x = Math.min(progress, span - progress) / span
  const t = x / fade
  const extra = (t < 1 ? fade * t*t*t * (1 - .5*t) : x - fade/2) / (1 - fade)
  return progress + turn * r * (progress < span/2 ? extra : 1 - extra)
}

function deck(track: Track, loop: Loop, d: number, frame: TrackFrame) {
  const span = loop.end - loop.start, r = radius(span)
  const s = travel(d - loop.start, span, r)
  const angle = MathUtils.clamp((s - span/2) / r, 0, turn)
  const sin = Math.sin(angle), cos = Math.cos(angle)
  const road = s - r * (angle - sin)
  const gap = loopHalfWidth(track) + 3
  const height = track.id === 'airport' ? 8.4 : 7.4
  let offset: number, across: number, rise: number, slope: number
  if (angle > 0 && angle < turn) {
    const t = angle / turn
    offset = gap * (2 * t*t * (3 - 2*t) - 1)
    across = gap * 12 * t * (1 - t) / (turn*r)
    rise = height + r * (1 - cos)
    slope = sin
  } else {
    const side = angle ? 1 : -1
    const t = (side > 0 ? span - road : road) / (span/2)
    const h = Math.min(1, t / .8)
    offset = side * gap * t*t * (3 - 2*t)
    across = -gap * 6 * t * (1 - t) / (span/2)
    rise = height * h*h * (3 - 2*h)
    slope = -side * height * 6 * h * (1 - h) / (.4*span)
  }
  const {position, forward, right, curvature} = track.at(loop.start + road, frame)
  position.addScaledVector(right, offset)
  position.y += rise
  const grade = forward.y
  forward.multiplyScalar(cos * (1 - curvature * offset / Math.sqrt(1 - grade*grade)))
    .addScaledVector(right, across)
  forward.y = grade * cos + slope
  forward.normalize()
  right.addScaledVector(forward, -right.dot(forward)).normalize()
}

// The ring of a piece that holds station d on this lap.
function ringAt(spec: PieceSpec, d: number, lap: number): Loop {
  const n = loopCount(spec, lap)
  if (n === 1) return {start: spec.start, end: spec.start + spec.span}
  const each = spec.span / n, i = MathUtils.clamp(Math.floor((d - spec.start) / each), 0, n - 1)
  return {start: spec.start + i * each, end: i === n - 1 ? spec.start + spec.span : spec.start + (i + 1) * each}
}

const view = {position: new Vector3(), right: new Vector3(), forward: new Vector3(), curvature: 0}

/** The display frame on a ring at a station, for a car in this lane. */
export function poseLoop(track: Track, spec: PieceSpec, d: number, lap: number, frame: TrackFrame, lane: number) {
  const loop = ringAt(spec, d, lap)
  if (d <= loop.start+1e-9 || d >= loop.end-1e-9) return
  deck(track, loop, d, frame)
  if (lane) {
    const {forward, right} = frame
    deck(track, loop, Math.min(loop.end, d+.1), view)
    forward.copy(view.position).addScaledVector(view.right, lane)
    deck(track, loop, Math.max(loop.start, d-.1), view)
    forward.sub(view.position).addScaledVector(view.right, -lane)
    forward.addScaledVector(right, -right.dot(forward)).normalize()
  }
}

// A roll's flights. Each unit is one kicker, one flight and one landing.
export interface RollShape {
  readonly units: readonly Loop[]
  readonly turns: number     // per flight
  readonly ramp: number      // metres of each kicker and landing ramp
  readonly kick: number      // height of a kicker's lip
  readonly apex: number      // rise of the flight above the lips
  readonly half: number      // half width of the ramps
  readonly heart: number     // the car's centre above its wheels
}

function rollUnits(spec: PieceSpec, lap: number) {
  const total = rollTurns(spec, lap), split = spec.span / total >= unitMin ? total : 1
  const each = spec.span / split, ramp = Math.min(rampMax, each * rampShare)
  const units = Array.from({length: split}, (_, i) =>
    ({start: spec.start + i * each, end: i === split - 1 ? spec.start + spec.span : spec.start + (i + 1) * each}))
  return {units, turns: total / split, ramp, flight: each - 2 * ramp}
}

export function rollShape(track: Track, spec: PieceSpec, lap: number): RollShape {
  const {units, turns, ramp, flight} = rollUnits(spec, lap)
  return {units, turns, ramp, kick, apex: launch * flight / 4, half: loopHalfWidth(track), heart}
}

// The share of the turns made at a fraction q of the flight: a steady rate
// that eases in and out, so the spin has no kink at either end.
function twist(q: number) {
  const v = MathUtils.clamp(q, 0, 1), ease = .2, k = 2 * ease * (1 - ease)
  return v < ease ? v*v / k : v > 1 - ease ? 1 - (1-v)*(1-v) / k : (v - ease/2) / (1 - ease)
}

export interface RollState { height: number, angle: number, airborne: boolean }

// Height of the wheels above the base road and the roll angle at station
// d. A kicker climbs as a power of its length so it leaves at the launch
// slope; the flight is the parabola that slope starts.
export function rollState(shape: RollShape, d: number, out: RollState): RollState {
  const unit = shape.units.find(u => d <= u.end) ?? shape.units[shape.units.length - 1]
  const along = d - unit.start, span = unit.end - unit.start, flight = span - 2 * shape.ramp
  const power = Math.max(1.5, launch * shape.ramp / shape.kick)
  out.airborne = along > shape.ramp && along < span - shape.ramp
  if (!out.airborne) {
    const t = MathUtils.clamp(Math.min(along, span - along) / shape.ramp, 0, 1)
    out.height = shape.kick * Math.pow(t, power)
    out.angle = 0
  } else {
    const v = (along - shape.ramp) / flight
    out.height = shape.kick + 4 * shape.apex * v * (1 - v)
    out.angle = turn * shape.turns * twist(v)
  }
  return out
}

const road = {position: new Vector3(), right: new Vector3(), forward: new Vector3(), curvature: 0}
const up = new Vector3(), lean = new Vector3(), state: RollState = {height: 0, angle: 0, airborne: false}

// The wheel point of a car in this lane at station d, and its rolled right.
function rollPoint(track: Track, shape: RollShape, d: number, lane: number, point: Vector3, right: Vector3) {
  rollState(shape, d, state)
  const cos = Math.cos(state.angle), sin = Math.sin(state.angle)
  track.at(d, road)
  up.crossVectors(road.right, road.forward).normalize()
  lean.copy(up).multiplyScalar(cos).addScaledVector(road.right, sin)
  point.copy(road.position).addScaledVector(road.right, lane).addScaledVector(up, state.height + shape.heart)
    .addScaledVector(lean, -shape.heart)
  right.copy(road.right).multiplyScalar(cos).addScaledVector(up, -sin)
}

const ahead = new Vector3(), behind = new Vector3(), across = new Vector3()

// Each car turns about its own centre over its own lane. The caller adds
// the lane along the rolled right, so the origin sits that far back across.
function poseRoll(track: Track, spec: PieceSpec, d: number, lap: number, frame: TrackFrame, out: PiecePose, lane: number) {
  const end = spec.start + spec.span
  if (d <= spec.start+1e-9 || d >= end-1e-9) return
  const shape = rollShape(track, spec, lap), {position, forward, right} = frame
  rollPoint(track, shape, Math.min(end, d+.1), lane, ahead, across)
  rollPoint(track, shape, Math.max(spec.start, d-.1), lane, behind, across)
  rollPoint(track, shape, d, lane, position, right)
  out.airborne = state.airborne
  position.addScaledVector(right, -lane)
  forward.subVectors(ahead, behind)
  forward.addScaledVector(right, -right.dot(forward)).normalize()
  frame.curvature = road.curvature
}

const vantage = new Vector3(), focus = new Vector3()

// Port of aimRaceLoop in src/race-loops.ts for one ring: blend from the
// caller's chase into the trackside shot, inside the ring's projected
// radius, so the deck never passes between the lens and the car.
function aimRing(track: Track, loop: Loop, d: number, here: Vector3, eye: Vector3, target: Vector3) {
  const span = loop.end - loop.start, r = radius(span)
  const s = travel(d - loop.start, span, r)
  const angle = MathUtils.clamp((s - span/2) / r, 0, turn)
  const sin = Math.sin(angle), cos = Math.cos(angle)
  const {forward, right} = track.at(loop.start + span/2, view)
  const weight = MathUtils.smoothstep(Math.min(d-loop.start, loop.end-d), 0, span*.31)
  const pass = MathUtils.smoothstep(s, span/2 + turn*r*.63, span/2 + turn*r + .086*span)
  const land = MathUtils.smoothstep(s, span/2 + turn*r*.56, span/2 + turn*r + .25*span)
  vantage.copy(here).addScaledVector(right, -15.5+12.45*pass)
    .addScaledVector(forward, MathUtils.lerp(-5.3*sin-2.45*cos, -7.6, land))
  vantage.y += MathUtils.lerp(5.3*cos-2.45*sin, 4.6, land)
  focus.copy(here).addScaledVector(forward, MathUtils.lerp(.85*cos-1.55*sin, 5.2, land))
  focus.y += MathUtils.lerp(.85*sin+1.55*cos, .82, land)
  eye.lerp(vantage, weight)
  target.lerp(focus, weight)
}

// The chase eye stays upright and slides 3 m further back over the flight;
// the arches stand outside every lane, so nothing comes between. The
// caller hangs eye and target off the wheel point, which turns about the
// car's centre; undo that turn so they follow the flight path and the
// world stays still while the car rolls.
function aimRoll(track: Track, spec: PieceSpec, d: number, lap: number, eye: Vector3, target: Vector3) {
  const shape = rollShape(track, spec, lap)
  const unit = shape.units.find(u => d <= u.end) ?? shape.units[shape.units.length - 1]
  const weight = MathUtils.smoothstep(Math.min(d - unit.start, unit.end - d), 0, shape.ramp)
  rollState(shape, d, state)
  track.at(d, road)
  up.crossVectors(road.right, road.forward).normalize()
  const cos = Math.cos(state.angle), sin = Math.sin(state.angle)
  lean.copy(up).multiplyScalar(shape.heart * (cos - 1)).addScaledVector(road.right, shape.heart * sin)
  eye.add(lean).addScaledVector(road.forward, -3 * weight)
  target.add(lean)
}

// The level-horizon shot of an orbit piece for a car at this station,
// whose display position is `here`, blended from the caller's chase eye
// and target. The caller looks with world up. False, and nothing moved,
// outside the span.
export function aimOrbit(track: Track, spec: PieceSpec, station: number, lap: number,
                         here: Vector3, eye: Vector3, target: Vector3, above?: Vector3, lateral = 0, rise = 0): boolean {
  if (!(station >= spec.start - 1e-9 && station <= spec.start + spec.span + 1e-9)) return false
  if (isPlace(spec)) {
    rideDeck(track, spec, station, lateral, (d, lane, frame) => posePlace(track, spec, d, lane, frame), eye, target, above ?? tilted, rise)
    return true
  }
  if (spec.profile === 'roll') aimRoll(track, spec, station, lap, eye, target)
  else aimRing(track, ringAt(spec, station, lap), station, here, eye, target)
  return true
}

// The great places (src/race-tricks.ts): the double helix, and the whale whose
// spine is a ring. The lens rides both roads with the car.
const tilted = new Vector3()
const isPlace = (spec: PieceSpec) => spec.profile === 'helix' || spec.profile === 'whale'
export function posePlace(track: Track, spec: PieceSpec, d: number, lane: number, frame: TrackFrame) {
  if (spec.profile === 'helix') poseHelix(track, spec, d, lane, frame)
  else poseLoop(track, spec, d, 0, frame, lane)
}

// Each ring of a loop piece and each roll must leave room to pose.
function checkSettings(spec: PieceSpec): string[] {
  const errors: string[] = []
  if (isPlace(spec)) return spec.span >= 170 && spec.span <= 230 ? errors : [`${spec.id}: a great place needs 170-230 m, not ${spec.span} m`]
  const allowed = spec.profile === 'loop' ? 'count' : 'turns'
  for (const [where, values] of [['params', spec.params], ['lap2', spec.lap2]] as const) {
    for (const [key, value] of Object.entries(values ?? {})) {
      if (key !== allowed) errors.push(`${spec.id}: ${where}.${key} is not a ${spec.profile} setting`)
      else if (value !== 1 && value !== 2) errors.push(`${spec.id}: ${where}.${key} must be 1 or 2`)
    }
  }
  if (errors.length) return errors
  for (const lap of [0, 1]) {
    if (spec.profile === 'loop') {
      const each = spec.span / loopCount(spec, lap)
      if (each < ringSpan.min || each > ringSpan.max)
        errors.push(`${spec.id}: each ring needs ${ringSpan.min}-${ringSpan.max} m, not ${each.toFixed(1)} m`)
    } else {
      const {turns, flight} = rollUnits(spec, lap)
      if (flight < perTurn * turns) errors.push(`${spec.id}: ${turns} turns need ${perTurn * turns} m of flight, not ${flight.toFixed(0)} m`)
      if (flight > flightMax) errors.push(`${spec.id}: a flight of ${flight.toFixed(0)} m is longer than ${flightMax} m`)
    }
  }
  return [...new Set(errors)]
}

// A piece's units on a lap: its rings, or a roll's flights, each with the
// gravel or the flat join between. Cues and the rush belong to a unit,
// never to the ground between two.
export function orbitUnits(spec: PieceSpec, lap: number): readonly Loop[] {
  if (spec.profile === 'roll') return rollUnits(spec, lap).units
  if (isPlace(spec)) return [{start: spec.start, end: spec.start + spec.span}]
  const n = loopCount(spec, lap)
  return Array.from({length: n}, (_, i) => ringAt(spec, spec.start + (i + .5) * spec.span / n, lap))
}

// Cue stations as span fractions for each profile and lap, unit by unit:
// on a ring the `rush` at its entry and a `key` at each steel inlay row
// (.4, .5 and .6 of the ring); on a roll's flight `launch` at the
// kicker's lip and `landing` where the wheels meet the landing ramp.
export function orbitCues(spec: PieceSpec, lap: number): readonly { readonly name: string, readonly at: number }[] {
  const at = (station: number) => (station - spec.start) / spec.span
  return orbitUnits(spec, lap).flatMap(unit => {
    if (spec.profile === 'loop') return [{name: 'rush', at: at(unit.start)}, ...loopStations(unit).map(s => ({name: 'key', at: at(s)}))]
    if (isPlace(spec)) return [{name: 'rush', at: at(unit.start)}]
    const ramp = rollUnits(spec, lap).ramp
    return [{name: 'launch', at: at(unit.start + ramp)}, {name: 'landing', at: at(unit.end - ramp)}]
  })
}

// The art reads lap one. A valid lap-two setting keeps every ring, kicker
// and arch: a second ring needs twice the span, and a roll that would split
// into one flight per turn on one lap has a flight over the cap on the other.
const geometry: OrbitGeometry = {
  rings: orbitUnits,
  centre(track, spec, d, lap, frame) {
    track.at(d, frame)
    poseLoop(track, spec, d, lap, frame, 0)
  },
  half: loopHalfWidth,
  roll: rollShape,
  state: rollState,
}

// A ring the steel deck of src/race-loop-art.ts already draws: one plain
// ring on every lap, on a span the raced card lists as a loop.
const plainRing = (spec: PieceSpec) => spec.profile === 'loop' && loopCount(spec, 0) === 1 && loopCount(spec, 1) === 1

export const orbitKind: PieceKind = {
  id: 'orbit',
  profiles: ['loop', 'roll', 'helix', 'whale'],
  // The profiles no raced card uses yet, each on a free straight of a
  // raced circuit, clear of the 624 bridge: Brekka's corkscrew with its double roll on lap two, the
  // two-turn screw on the widest deck, and the double loop.
  samples: [
    {track: 'brekka', spec: {id: 'brekka.sample-roll', kind: 'orbit', profile: 'roll', start: 2640, span: 140, lap2: {turns: 2}}},
    {track: 'airport', spec: {id: 'airport.sample-screw', kind: 'orbit', profile: 'roll', start: 2140, span: 280, params: {turns: 2}}},
    {track: 'villingadalur', spec: {id: 'villingadalur.sample-double-loop', kind: 'orbit', profile: 'loop', start: 1240, span: 380, params: {count: 2}}},
  ],
  // The base road under a piece (rule 6) is the course rules' check.
  validate: (_track, spec) => checkSettings(spec),
  pose(track, spec, station, lateral, _speed, lap, frame, out) {
    if (!(station >= spec.start - 1e-9 && station <= spec.start + spec.span + 1e-9)) return false
    out.lift = out.pitch = out.compression = 0
    out.airborne = false
    if (isPlace(spec)) posePlace(track, spec, station, lateral, frame)
    else if (spec.profile === 'roll') poseRoll(track, spec, station, lap, frame, out, lateral)
    else poseLoop(track, spec, station, lap, frame, lateral)
    return true
  },
  // The race tests ring membership in lap metres with 1e-9 m of slack at
  // each join (src/race-loops.ts), since a station a whole lap on can move
  // a few ulps. Carry the same slack, so u just outside [0, 1] at a join
  // still carries. Within an ulp of the slack's own edge u * span can round
  // across it, so a caller that must match the race bit for bit decides
  // membership on the station, as inRaceLoop does, and reads the floor here.
  // A roll carries at the ring's floor too, on every lap.
  carry(spec, u) {
    const along = u * spec.span
    return along >= -1e-9 && along <= spec.span + 1e-9 ? loopCarry : 0
  },
  // The level-horizon shot of every orbit piece, which aimOrbit places: the
  // side view for a ring, and for a roll an upright chase eye carried round
  // with the deck. The director looks with world up.
  camera: 'side',
  // One ring's cues, as span fractions. A piece's own are orbitCues.
  cues: [{name: 'rush', at: 0}, ...loopStations({start: 0, end: 1}).map(at => ({name: 'key', at}))],
  flags: {pointer: true, quietHints: true, bumper: 'chase', offSurface: true, reaction: 'wobble'},
  *ahead(track, specs) {
    if (specs.some(plainRing)) yield* loopsAhead(track)
    yield* tricksAhead(track, specs.filter(isPlace))
  },
  // Plain rings that today's steel art already draws keep it; every other
  // piece gets the timber and canvas base mesh.
  build(track, specs, ctx) {
    const places = specs.filter(isPlace)
    const steel = specs.some(plainRing) ? makeRaceLoops(track, ctx) : undefined
    const drawn = new Set<PieceSpec>(places)
    if (steel) {
      const rings = steelRings(track)
      const meshes = [...steel.children]
      if (meshes.length !== rings.length) throw new Error(`${track.id}: ${meshes.length} steel rings for ${rings.length} loops`)
      rings.forEach((ring, i) => {
        const spec = specs.find(s => plainRing(s) && s.start === ring.start && s.start + s.span === ring.end)
        if (spec) {
          drawn.add(spec)
          return
        }
        const mesh = meshes[i] as Mesh<BufferGeometry, Material>
        steel.remove(mesh)
        mesh.geometry.dispose()
        mesh.material.dispose()
      })
    }
    const root = makeOrbitArt(track, specs.filter(s => !drawn.has(s)), ctx, geometry)
    if (steel) root.add(steel)
    const great = places.length ? makeTrickArt(track, places, ctx) : undefined
    if (great) root.add(great.root)
    return {
      root,
      update: (dt, scene, motion) => { steel?.update(scene, motion); great?.update(dt, scene, motion) },
      reset: () => { steel?.reset(); great?.reset() },
    }
  },
  // Per piece, the larger of today's steel ring and the timber base mesh;
  // test/piece-orbit.test.ts measures both. The kind holds two programs:
  // the steel ring's and the timber one's.
  budget: {draws: 1, triangles: 21100, programs: 2},
}
