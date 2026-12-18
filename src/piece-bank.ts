import { runwayFraction } from './airstrip'
import { bankBudgets, makeBankArt } from './piece-bank-art'
import type { PieceKind, PieceSpec } from './set-piece'
import { makeTrackFrame } from './tracks'
import type { Track, TrackFrame } from './types'

// The bank kind: a timber wall on the outside of a real bend, a half-pipe
// trough with an idle sway, and low berms that lean into each bend of a
// slalom. Each is a display surface over the unchanged base road: the car
// keeps its lateral offset, and the pose lifts and rolls it onto the drawn
// surface from that lateral, the road's curvature and the station alone.

export type BankProfile = 'wall' | 'pipe' | 'berm'
export const bankProfiles: readonly BankProfile[] = ['wall', 'pipe', 'berm']

// The race lets a chassis reach the road edge plus this shoulder, less its
// own half width (Chassis.limit in src/race.ts), so no wheel ever runs
// further out than half the width plus the shoulder.
export const bankShoulder = 1.19

type Setting = { readonly min: number, readonly max: number, readonly integer?: boolean }
// The settings each profile takes. Every profile's ramp, in metres, is at
// least half its angle in degrees, so no lean grows faster than 2° a metre
// before easing (3° after): 135 °/s at 45 m/s.
export const bankSettings: Readonly<Record<BankProfile, Readonly<Record<string, Setting>>>> = {
  // side: the outside of the bend, -1 left or 1 right; read from the bend
  // when absent. angle: the steepest lean in degrees at the outer wheels.
  // knee: where the arc starts, as a share of the road's width towards the
  // wall from the centre line; below zero it starts on the inside half.
  wall: {side: {min: -1, max: 1, integer: true}, angle: {min: 35, max: 60}, ramp: {min: 10, max: 60}, knee: {min: -.35, max: .1}},
  // sway: metres the trough weaves either side of the road's centre line;
  // waves: whole swings over the span, at least 90 m each.
  pipe: {angle: {min: 40, max: 65}, sway: {min: 0, max: 5}, waves: {min: 1, max: 6, integer: true}, ramp: {min: 10, max: 60}},
  berm: {angle: {min: 10, max: 30}, ramp: {min: 10, max: 60}},
}
const settings = bankSettings
export const bankSpans: Readonly<Record<BankProfile, readonly [number, number]>> = {wall: [40, 420], pipe: [120, 520], berm: [40, 540]}
const spans = bankSpans

// Curvature, in 1/m, at which a wall stands at its full height, and below
// which it lies flat. A berm leans fully at the second or at 0.8 of the
// tightest curvature under its span, whichever is gentler, and needs a bend
// of 800 m radius or tighter.
const wallBend: readonly [number, number] = [1 / 1000, 1 / 250]
const bermBend = 1 / 250, bermLeast = 1 / 800
// Metres a pipe needs for each swing, and a wall at its full height.
const perWave = 90, wallHeld = 20
// Metres of road over which the pose reads the slope along the road, and
// between the samples of a layout's rise.
const along = .5, step = .5

const smoothstep = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const degrees = Math.PI / 180

// What a piece's shape needs, read once per circuit and spec.
export interface BankLayout {
  readonly profile: BankProfile
  readonly start: number
  readonly span: number
  readonly ramp: number
  // Radians at the outer wheels with the piece fully raised.
  readonly angle: number
  // The wall's outside: -1 left, 1 right. 0 for the pipe and berm.
  readonly side: number
  readonly sway: number
  readonly waves: number
  // Metres across, measured from the trough or centre line towards the
  // bank: flat inside the knee, a circular arc to full, then straight to
  // the drawn edge.
  readonly knee: number
  readonly full: number
  readonly extent: number
  // The wall's and berm's rise at each step along the span, 0 to 1 before
  // easing: under the curvature gate, never climbing or falling faster
  // than 1/ramp a metre. The berm keeps one for each side.
  readonly rise: readonly Float64Array[]
  // The berm's curvature of full lean, in 1/m; its tightest under the span.
  readonly bend: number
  readonly tightest: number
}

// The surface across the road at one station.
export interface BankSection {
  // The pipe's trough centre, metres right of the road's centre line.
  readonly centre: number
  // The lean in radians at full reach right and left of the centre.
  readonly right: number
  readonly left: number
}
// A section a caller owns and lets bankSection overwrite.
export type BankSectionScratch = { -readonly [K in keyof BankSection]: BankSection[K] }

const num = (spec: PieceSpec, key: string, fallback: number) => {
  const value = spec.params?.[key]
  return typeof value === 'number' ? value : fallback
}

// The net turn of the road over the span in radians, signed like curvature.
function netTurn(track: Track, spec: PieceSpec) {
  const frame = makeTrackFrame(), steps = Math.max(8, Math.ceil(spec.span / 2))
  let turn = 0
  for (let i = 0; i < steps; i++) turn += track.at(spec.start + (i + .5) * spec.span / steps, frame).curvature * spec.span / steps
  return turn
}

// The default ramp never falls below half the angle in degrees.
const ramp = (spec: PieceSpec, angle: number, fallback: number) => num(spec, 'ramp', Math.max(angle / 2, fallback))

// The largest rise under a gate, 0 at both ends, whose slope is at most
// 1/ramp a metre: a forward and a backward pass over the samples. Two box
// averages a quarter ramp wide then round each peak and valley, so the
// surface never folds along the road under a car's wheelbase; averaging
// keeps the slope limit, and the ends stay on the road.
function limited(gate: Float64Array, ramp: number) {
  let out = Float64Array.from(gate)
  const most = step / ramp, n = out.length - 1
  out[0] = out[n] = 0
  for (let i = 1; i <= n; i++) out[i] = Math.min(out[i], out[i - 1] + most)
  for (let i = n - 1; i >= 0; i--) out[i] = Math.min(out[i], out[i + 1] + most)
  const reach = Math.max(1, Math.round(ramp / 8 / step))
  for (let pass = 0; pass < 2; pass++) {
    const sum = new Float64Array(n + 2)
    for (let i = 0; i <= n; i++) sum[i + 1] = sum[i] + out[i]
    // Outside the span the rise is 0.
    out = out.map((_, i) => (sum[Math.min(n, i + reach) + 1] - sum[Math.max(0, i - reach)]) / (2 * reach + 1))
  }
  for (let i = 0; i <= n; i++) out[i] = Math.min(out[i], i * most, (n - i) * most)
  return out
}

const layouts = new WeakMap<Track, WeakMap<PieceSpec, BankLayout>>()
export function bankLayout(track: Track, spec: PieceSpec): BankLayout {
  let known = layouts.get(track)
  if (!known) layouts.set(track, known = new WeakMap())
  const cached = known.get(spec)
  if (cached) return cached
  const profile = spec.profile as BankProfile, span = spec.span
  const reach = track.width / 2 + bankShoulder
  // The road's curvature at each step along the span.
  const frame = makeTrackFrame(), samples = Math.max(1, Math.ceil(span / step))
  const curvature = Float64Array.from({length: samples + 1}, (_, i) => track.at(spec.start + span * i / samples, frame).curvature)
  const tightest = curvature.reduce((most, k) => Math.max(most, Math.abs(k)), 0)
  const gate = (f: (k: number) => number) => curvature.map(f)
  let layout: BankLayout
  if (profile === 'wall') {
    const outside = -Math.sign(netTurn(track, spec)) || 1, angle = num(spec, 'angle', 50)
    const side = num(spec, 'side', outside), rampLength = ramp(spec, angle, Math.min(40, span * .3))
    // The wall stands as high as the bend is tight on its outside.
    const rise = limited(gate(k => smoothstep(-side * k, wallBend[0], wallBend[1])), rampLength)
    layout = {profile, start: spec.start, span, ramp: rampLength, angle: angle * degrees, side, sway: 0, waves: 0,
      knee: num(spec, 'knee', -.25) * track.width, full: reach, extent: reach + 2.5, rise: [rise], bend: 0, tightest}
  } else if (profile === 'pipe') {
    const sway = num(spec, 'sway', 4), angle = num(spec, 'angle', 62)
    const waves = num(spec, 'waves', Math.max(1, Math.min(Math.floor(span / perWave), Math.round(span / 130))))
    layout = {profile, start: spec.start, span, ramp: ramp(spec, angle, Math.min(45, span * .25)), angle: angle * degrees,
      side: 0, sway, waves, knee: 0, full: reach + sway, extent: reach + sway + 1.2, rise: [], bend: 0, tightest}
  } else {
    const angle = num(spec, 'angle', 22), rampLength = ramp(spec, angle, Math.min(25, span * .2))
    const bend = Math.min(bermBend, .8 * tightest)
    // A berm leans on the outside of whichever way the road bends: the
    // left side on a right-hand bend, each side rising on its own.
    const side = (sign: number) => limited(gate(k => sign * k > 0 ? smoothstep(Math.abs(k), 0, bend) : 0), rampLength)
    layout = {profile, start: spec.start, span, ramp: rampLength, angle: angle * degrees, side: 0, sway: 0, waves: 0,
      knee: 0, full: reach, extent: reach + .9, rise: [side(1), side(-1)], bend, tightest}
  }
  known.set(spec, layout)
  return layout
}

const ease = (t: number) => t * t * (3 - 2 * t)

// A layout's rise at a station, read between its samples and eased.
function riseAt(layout: BankLayout, rise: Float64Array, station: number) {
  const n = rise.length - 1, x = (station - layout.start) / layout.span * n
  if (!(x > 0 && x < n)) return 0
  const i = Math.floor(x)
  return ease(rise[i] + (rise[i + 1] - rise[i]) * (x - i))
}

// The section at a station, written into `out` when one is given, so a
// caller reading it every frame keeps one scratch section.
export function bankSection(layout: BankLayout, station: number, out?: BankSectionScratch): BankSection {
  const into = out ?? {centre: 0, right: 0, left: 0}
  if (layout.profile === 'pipe') {
    const inside = Math.min(station - layout.start, layout.start + layout.span - station)
    const lift = smoothstep(inside, 0, layout.ramp)
    const u = (station - layout.start) / layout.span
    into.centre = layout.sway * lift * Math.sin(2 * Math.PI * layout.waves * u)
    into.right = into.left = layout.angle * lift
    return into
  }
  if (layout.profile === 'wall') {
    const lean = layout.angle * riseAt(layout, layout.rise[0], station)
    into.centre = 0
    into.right = layout.side > 0 ? lean : 0
    into.left = layout.side < 0 ? lean : 0
    return into
  }
  const [left, right] = layout.rise
  into.centre = 0
  into.right = layout.angle * riseAt(layout, right, station)
  into.left = layout.angle * riseAt(layout, left, station)
  return into
}

// Metres of the span where the wall stands at its full height.
function heldAtFull(layout: BankLayout) {
  const rise = layout.rise[0], n = rise.length - 1
  let held = 0
  for (let i = 0; i < n; i++) if (rise[i] >= 1 - 1e-9 && rise[i + 1] >= 1 - 1e-9) held += layout.span / n
  return held
}

export type BankCue = { readonly name: string, readonly at: number }

// The cue stations of one piece as span fractions, for src/set-piece-cues.ts:
// a wall's `wall` at entry and `wall-off` where its exit ramp begins; a
// pipe's `wall` at entry and a `swing-left` or `swing-right` at each
// swing's peak, named for the wall a car on the centre line climbs; a
// berm's `berm-left` or `berm-right` at each peak of its lean. The
// kind's own cues stay for callers that read only those.
export function bankCues(track: Track, spec: PieceSpec): readonly BankCue[] {
  const layout = bankLayout(track, spec)
  if (layout.profile === 'pipe') {
    const swings: BankCue[] = []
    if (layout.sway > 0) for (let k = 0; k < 2 * layout.waves; k++)
      swings.push({name: k % 2 ? 'swing-right' : 'swing-left', at: (2 * k + 1) / (4 * layout.waves)})
    return [{name: 'wall', at: 0}, ...swings]
  }
  if (layout.profile === 'wall') {
    const rise = layout.rise[0], n = rise.length - 1
    let last = -1
    for (let i = 0; i <= n; i++) if (rise[i] >= 1 - 1e-9) last = i
    return [{name: 'wall', at: 0}, {name: 'wall-off', at: last < 0 ? 1 - layout.ramp / layout.span : last / n}]
  }
  const cues: BankCue[] = []
  layout.rise.forEach((rise, index) => {
    const n = rise.length - 1
    for (let i = 1; i < n; i++) {
      if (!(rise[i] > rise[i - 1] && rise[i] > .5)) continue
      // A peak, or a plateau whose far side falls: its middle.
      let j = i
      while (j < n && rise[j + 1] === rise[i]) j++
      if (j < n && rise[j + 1] < rise[i]) cues.push({name: index ? 'berm-right' : 'berm-left', at: (i + j) / 2 / n})
      i = j
    }
  })
  return cues.sort((a, b) => a.at - b.at)
}

export interface BankPoint { across: number, up: number, angle: number }

// The surface `a` metres from the centre towards one bank leaning at
// `lean` radians at full reach: metres across and up, and the slope angle.
export function bankProfile(layout: BankLayout, lean: number, a: number, out: BankPoint): BankPoint {
  const {knee, full} = layout
  if (a <= knee || lean <= 0) {
    out.across = a
    out.up = 0
    out.angle = 0
    return out
  }
  const bend = lean / (full - knee), t = Math.min(a, full) - knee, phi = bend * t
  const half = Math.sin(phi / 2)
  out.across = knee + Math.sin(phi) / bend
  out.up = 2 * half * half / bend
  out.angle = phi
  if (a > full) {
    out.across += (a - full) * Math.cos(phi)
    out.up += (a - full) * Math.sin(phi)
  }
  return out
}

// Where a wheel at `lateral` metres right of the centre line meets the
// drawn surface: metres right and up from the road point, the slope angle,
// and its side (1 rising to the right).
export interface BankContact { right: number, up: number, angle: number, side: number }
const scratch: BankPoint = {across: 0, up: 0, angle: 0}
export function bankContact(layout: BankLayout, section: BankSection, lateral: number, out: BankContact): BankContact {
  if (layout.profile === 'wall') {
    // One wall, whose arc may start on the inside half of the road.
    const side = layout.side
    bankProfile(layout, side > 0 ? section.right : section.left, side * lateral, scratch)
    out.right = side * scratch.across
    out.up = scratch.up
    out.angle = scratch.angle
    out.side = side
    return out
  }
  const offset = lateral - section.centre, side = offset < 0 ? -1 : 1
  bankProfile(layout, side > 0 ? section.right : section.left, Math.abs(offset), scratch)
  out.right = section.centre + side * scratch.across
  out.up = scratch.up
  out.angle = scratch.angle
  out.side = side
  return out
}

const contact: BankContact = {right: 0, up: 0, angle: 0, side: 1}
const near = makeTrackFrame()
const ahead = makeTrackFrame().position, behind = makeTrackFrame().position

// The surface point at a station and lateral, from the base road frame there.
function surfacePoint(layout: BankLayout, frame: TrackFrame, station: number, lateral: number, out: TrackFrame['position']) {
  bankContact(layout, bankSection(layout, station), lateral, contact)
  return out.copy(frame.position).addScaledVector(frame.right, contact.right).setY(frame.position.y + contact.up)
}

// The drawn surface's world point, for the art and the tests.
export function bankSurface(track: Track, spec: PieceSpec, station: number, lateral: number, out: TrackFrame['position']) {
  return surfacePoint(bankLayout(track, spec), track.at(station, near), station, lateral, out)
}

function validate(track: Track, spec: PieceSpec): string[] {
  const profile = spec.profile as BankProfile
  const errors: string[] = []
  const [least, most] = spans[profile]
  if (spec.span < least || spec.span > most) errors.push(`${spec.id}: a ${profile} spans ${least}-${most} m, not ${spec.span}`)
  for (const [key, value] of Object.entries(spec.params ?? {})) {
    const setting = settings[profile][key]
    if (!setting) { errors.push(`${spec.id}: ${key} is not a ${profile} setting`); continue }
    if (typeof value !== 'number' || !(value >= setting.min && value <= setting.max) || (setting.integer && !Number.isInteger(value)))
      errors.push(`${spec.id}: ${key} ${value} lies outside ${setting.min}-${setting.max}${setting.integer ? ' in whole numbers' : ''}`)
  }
  // Every bank setting shapes the surface the wheels ride, so none may
  // differ on lap two; a costume dresses lap two in its own file.
  for (const key of Object.keys(spec.lap2 ?? {})) errors.push(`${spec.id}: lap-two setting ${key} would move the surface; the bank kind takes none`)
  if (errors.length) return errors
  const layout = bankLayout(track, spec)
  if (profile === 'wall') {
    if (layout.side !== -1 && layout.side !== 1) errors.push(`${spec.id}: side ${layout.side} must be -1 or 1`)
    const turn = netTurn(track, spec)
    if (Math.abs(turn) < .1) errors.push(`${spec.id}: the road turns ${turn.toFixed(2)} rad over the wall, too little to ride`)
    else if (layout.side !== -Math.sign(turn)) errors.push(`${spec.id}: the wall stands on the inside of its bend`)
  }
  const angle = layout.angle / degrees
  if (layout.ramp < angle / 2 - 1e-9) errors.push(`${spec.id}: a ramp of ${layout.ramp} m is under half the ${Math.round(angle * 100) / 100}° angle`)
  if (layout.ramp * 2 > spec.span) errors.push(`${spec.id}: ramps of ${layout.ramp} m leave no full height in ${spec.span} m`)
  if (profile === 'pipe' && spec.span / layout.waves < perWave)
    errors.push(`${spec.id}: ${layout.waves} waves in ${spec.span} m leave under ${perWave} m a wave`)
  if (profile === 'wall') {
    const held = heldAtFull(layout)
    if (held < wallHeld) errors.push(`${spec.id}: the wall stands at full height for ${held.toFixed(1)} m, want ${wallHeld} m`)
  }
  if (profile === 'berm' && layout.tightest < bermLeast)
    errors.push(`${spec.id}: the berm finds no bend of ${1 / bermLeast} m radius or tighter`)
  // The drawn surface reaches the ordinary shoulder; the runway is wider.
  for (let s = spec.start; s <= spec.start + spec.span; s += 5) if (runwayFraction(track, s) > 0) {
    errors.push(`${spec.id}: a bank piece cannot stand on the runway`)
    break
  }
  return errors
}

export const bankKind: PieceKind = {
  id: 'bank',
  profiles: bankProfiles,
  // One piece of each profile on a raced circuit, clear of its pieces and
  // forks: a wall round a bend, a pipe on a long sweep, berms through linked bends.
  samples: [
    {track: 'brekka', spec: {id: 'brekka.bank-wall', kind: 'bank', profile: 'wall', start: 770, span: 120}},
    {track: 'saebol-1', spec: {id: 'saebol-1.bank-pipe', kind: 'bank', profile: 'pipe', start: 720, span: 260}},
    {track: 'brekka', spec: {id: 'brekka.bank-berm', kind: 'bank', profile: 'berm', start: 1850, span: 300}},
  ],
  validate,
  pose(track, spec, station, lateral, _speed, _lap, frame, out) {
    if (!(station >= spec.start - 1e-9 && station < spec.start + spec.span - 1e-9)) return false
    const layout = bankLayout(track, spec), grade = frame.forward.y
    surfacePoint(layout, track.at(station + along, near), station + along, lateral, ahead)
    surfacePoint(layout, track.at(station - along, near), station - along, lateral, behind)
    bankContact(layout, bankSection(layout, station), lateral, contact)
    const {position, forward, right} = frame
    // The road frame's right is level, so it carries the surface point.
    position.addScaledVector(right, contact.right).setY(position.y + contact.up)
    forward.copy(ahead).sub(behind).normalize()
    // The car's right runs up the slope under it, square to its heading.
    right.multiplyScalar(Math.cos(contact.angle)).setY(contact.side * Math.sin(contact.angle))
    right.addScaledVector(forward, -right.dot(forward)).normalize()
    // Keep the origin where the usual lane offset lands the car on the surface.
    position.addScaledVector(right, -lateral)
    out.lift = contact.up
    out.pitch = Math.asin(Math.max(-1, Math.min(1, forward.y))) - Math.asin(grade)
    out.airborne = false
    out.compression = 0
    return true
  },
  // No carry: a bank never holds a car to a speed. The chase camera stays.
  cues: [{name: 'wall', at: 0}],
  // offSurface stops the road's gravel spray under a raised car; the
  // kind's own plank dust (src/piece-bank-art.ts) takes its place.
  flags: {bumper: 'chase', offSurface: true},
  // Per-profile stations: bankCues.
  build: (track, specs, ctx) => makeBankArt(track, specs, ctx, {layout: bankLayout, section: bankSection, contact: bankContact}),
  budget: {
    draws: Math.max(...Object.values(bankBudgets).map(b => b.draws)),
    triangles: Math.max(...Object.values(bankBudgets).map(b => b.triangles)),
    programs: Math.max(...Object.values(bankBudgets).map(b => b.programs)),
  },
}
