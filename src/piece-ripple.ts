import { makeRippleArt, type RippleReader } from './piece-ripple-art'
import type { PieceKind, PieceSample, PieceSpec } from './set-piece'
import type { Track, TrackFrame } from './types'

// The ripple kind: surfaces the car drives over, never leaves. Humps are a
// rhythm of soft mounds across the whole road; a deck is one to three
// festival bridges whose style says how the timber moves around the cars
// (it stays put, falls away behind the last car, tips like a seesaw, opens
// like bellows, dips like a raft or lights up under the wheels). The lift
// is one smooth surface over the span, the same at every lateral the race
// allows, so the wheels stay on the drawn timber or canvas and the car
// never leaves it: no airtime, no speed floor.
export const rippleProfiles = ['humps', 'deck'] as const
export type RippleProfile = typeof rippleProfiles[number]
export const deckStyles = ['arch', 'tumble', 'seesaw', 'accordion', 'raft', 'light'] as const
export type DeckStyle = typeof deckStyles[number]

type Setting = number | string | boolean
type Settings = Readonly<Record<string, Setting>>
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

function read(settings: Settings | undefined, key: string, fallback: number) {
  const value = settings?.[key]
  return typeof value === 'number' ? value : fallback
}
export function deckStyle(spec: PieceSpec): DeckStyle {
  const value = spec.params?.style
  return (deckStyles as readonly Setting[]).includes(value as Setting) ? value as DeckStyle : 'arch'
}

// One bridge of a deck in metres into the span. `arch` is a smooth hump,
// `tent` a seesaw (up to the pivot, down to the far bank), `plateau` a
// level deck with ramps and `raft` a level deck that dips in its middle.
export type BridgeShape = 'arch' | 'tent' | 'plateau' | 'raft'
export interface RippleBridge {
  readonly a: number
  readonly b: number
  readonly shape: BridgeShape
  readonly height: number
  readonly ramp: number
  // The seesaw's pivot; the raft's dip; a lap-two kicker or lip.
  readonly pivot?: number
  readonly dip?: number
  readonly kicker?: { readonly a: number, readonly b: number, readonly height: number }
}
export interface RippleLayout {
  readonly style: DeckStyle | 'humps'
  // Each hump from foot to foot, back to back, in metres into the span.
  readonly humps: readonly (readonly [number, number])[]
  readonly hump: number
  readonly bridges: readonly RippleBridge[]
  // Tumble on lap two: the stretch whose planks are already gone.
  readonly gap?: readonly [number, number]
}

// A surface feature. A bump is h sin² over [a, b]; a line is a polyline of
// knots that starts and ends at zero, smoothed by a moving average of
// width w so its slope never steps. Both are exactly zero outside.
type Feature =
  | { readonly kind: 'bump', readonly a: number, readonly b: number, readonly h: number }
  | { readonly kind: 'line', readonly s: readonly number[], readonly y: readonly number[], readonly w: number, readonly area: readonly number[] }

function line(knots: readonly (readonly [number, number])[], w: number): Feature {
  const s = knots.map(k => k[0]), y = knots.map(k => k[1]), area = [0]
  for (let i = 1; i < s.length; i++) area.push(area[i - 1] + (y[i - 1] + y[i]) / 2 * (s[i] - s[i - 1]))
  return {kind: 'line', s, y, w, area}
}
function linear(f: Extract<Feature, {kind: 'line'}>, x: number) {
  const {s, y} = f
  if (x <= s[0] || x >= s[s.length - 1]) return 0
  let i = 0
  while (x > s[i + 1]) i++
  return y[i] + (y[i + 1] - y[i]) * (x - s[i]) / (s[i + 1] - s[i])
}
function integral(f: Extract<Feature, {kind: 'line'}>, x: number) {
  const {s, y, area} = f
  if (x <= s[0]) return 0
  if (x >= s[s.length - 1]) return area[area.length - 1]
  let i = 0
  while (x > s[i + 1]) i++
  const t = x - s[i], rate = (y[i + 1] - y[i]) / (s[i + 1] - s[i])
  return area[i] + y[i] * t + rate * t * t / 2
}
function slopeOf(f: Extract<Feature, {kind: 'line'}>, x: number) {
  const {s, y} = f
  if (x < s[0] || x >= s[s.length - 1]) return 0
  let i = 0
  while (x >= s[i + 1]) i++
  return (y[i + 1] - y[i]) / (s[i + 1] - s[i])
}

export interface SurfacePoint { lift: number, slope: number, curve: number }
function sample(features: readonly Feature[], x: number, out: SurfacePoint) {
  out.lift = out.slope = out.curve = 0
  for (const f of features) {
    if (f.kind === 'bump') {
      if (x <= f.a || x >= f.b) continue
      const L = f.b - f.a, t = (x - f.a) / L, k = Math.PI / L
      out.lift += f.h * Math.sin(Math.PI * t) ** 2
      out.slope += f.h * k * Math.sin(2 * Math.PI * t)
      out.curve += 2 * f.h * k * k * Math.cos(2 * Math.PI * t)
    } else {
      const h = f.w / 2
      out.lift += (integral(f, x + h) - integral(f, x - h)) / f.w
      out.slope += (linear(f, x + h) - linear(f, x - h)) / f.w
      out.curve += (slopeOf(f, x + h) - slopeOf(f, x - h)) / f.w
    }
  }
  return out
}

// Humps sit back to back between a short run-in and run-out.
function humpLayout(spec: PieceSpec, settings: Settings | undefined) {
  const edge = clamp(.08 * spec.span, 6, 14), room = spec.span - 2 * edge
  const count = Math.round(read(settings, 'count', clamp(Math.round(room / 30), 2, 8)))
  const height = read(settings, 'height', .8), length = room / count
  const humps = Array.from({length: count}, (_, i) => [edge + i * length, edge + (i + 1) * length] as const)
  return {humps, height}
}

const defaultHeight: Record<DeckStyle, number> = {arch: 1.6, tumble: 1, seesaw: 2.2, accordion: 1, raft: .6, light: .8}
const raftDip = .35
// Where each bridge of a deck stands: `at1`..`at3` are their centres in
// metres into the span, spread evenly unless named.
export function bridgeSpans(spec: PieceSpec) {
  const count = Math.round(read(spec.params, 'count', 1))
  const length = read(spec.params, 'length', spec.span / count - 6)
  return Array.from({length: count}, (_, i) => {
    const at = read(spec.params, 'at' + (i + 1), spec.span * (i + .5) / count)
    return [at - length / 2, at + length / 2] as const
  })
}

function deckLayout(spec: PieceSpec, lap: number): RippleLayout {
  const style = deckStyle(spec), lap2 = lap ? spec.lap2 : undefined
  const height = read(spec.params, 'height', defaultHeight[style])
  const seesawAt = Math.round(read(lap2, 'seesaw', 0))
  let gap: readonly [number, number] | undefined
  const bridges = bridgeSpans(spec).map(([a, b], i): RippleBridge => {
    const ramp = clamp(.12 * (b - a), 4, 10)
    if (style === 'arch' && seesawAt !== i + 1) return {a, b, shape: 'arch', height, ramp}
    if (style === 'seesaw' || style === 'arch') {
      const hop = read(lap2, 'hop', 0)
      return {a, b, shape: 'tent', height, ramp, pivot: (a + b) / 2, kicker: hop ? {a: b - 24, b, height: hop} : undefined}
    }
    if (style === 'raft') return {a, b, shape: 'raft', height, ramp, dip: raftDip}
    const missing = style === 'tumble' ? read(lap2, 'gap', 0) : 0
    if (!missing) return {a, b, shape: 'plateau', height, ramp}
    const mid = (a + b) / 2
    gap = [mid - missing / 2, mid + missing / 2]
    return {a, b, shape: 'plateau', height, ramp, kicker: {a: mid - missing / 2 - 6, b: mid + missing / 2 + 6, height: .3 + .08 * missing}}
  })
  return {style, humps: [], hump: 0, bridges, gap}
}

export function rippleLayout(spec: PieceSpec, lap: number): RippleLayout {
  if (spec.profile !== 'humps') return deckLayout(spec, lap)
  const settings = lap && spec.lap2 ? {...spec.params, ...spec.lap2} : spec.params
  const {humps, height} = humpLayout(spec, settings)
  return {style: 'humps', humps, hump: height, bridges: []}
}

// Smoothing width of a seesaw's crest and of every ramp's corners.
const corner = 4
// How far before a and after b a bridge's smoothed surface leaves the road.
export const bridgeFoot = (bridge: RippleBridge) =>
  bridge.shape === 'arch' ? 0 : bridge.shape === 'tent' ? corner / 2 : Math.min(corner, bridge.ramp) / 2
function featuresOf(layout: RippleLayout): Feature[] {
  const features: Feature[] = layout.humps.map(([a, b]) => ({kind: 'bump', a, b, h: layout.hump}))
  for (const {a, b, shape, height, ramp, pivot, dip, kicker} of layout.bridges) {
    if (shape === 'arch') features.push({kind: 'bump', a, b, h: height})
    else if (shape === 'tent') features.push(line([[a, 0], [pivot!, height], [b, 0]], corner))
    else features.push(line([[a, 0], [a + ramp, height], [b - ramp, height], [b, 0]], 2 * bridgeFoot({a, b, shape, height, ramp})))
    if (shape === 'raft') features.push({kind: 'bump', a: a + ramp, b: b - ramp, h: -dip!})
    if (kicker) features.push({kind: 'bump', a: kicker.a, b: kicker.b, h: kicker.height})
  }
  return features
}

interface Shape { readonly layout: RippleLayout, readonly features: readonly Feature[] }
const shapes = new WeakMap<PieceSpec, [Shape, Shape | undefined]>()
function shapeOf(spec: PieceSpec, lap: number): Shape {
  let known = shapes.get(spec)
  if (!known) {
    const make = (l: number) => { const layout = rippleLayout(spec, l); return {layout, features: featuresOf(layout)} }
    shapes.set(spec, known = [make(0), spec.lap2 ? make(1) : undefined])
  }
  return lap >= 1 && known[1] ? known[1] : known[0]
}

// The drawn surface's height, slope and curvature `s` metres into the
// span on a lap. The art builds every driving surface from it.
export function rippleSurface(spec: PieceSpec, lap: number, s: number, out: SurfacePoint = {lift: 0, slope: 0, curve: 0}) {
  return sample(shapeOf(spec, lap).features, s, out)
}
export const rippleLift = (spec: PieceSpec, lap: number, s: number) => rippleSurface(spec, lap, s).lift

// The chassis climbs the surface's slope on a curved, graded road, as the
// air kind's does: an inside wheel covers the rise in less travel.
function incline(slope: number, lift: number, frame: TrackFrame, lateral: number) {
  const grade = frame.forward.y
  const run = Math.sqrt(1 - grade * grade)
  const bend = lateral * frame.curvature * Math.min(1, lift / .1)
  return Math.atan2(grade + slope, run - bend) - Math.atan2(grade, run)
}

// The suspension squashes in every hollow, harder the faster the car goes:
// the vertical acceleration over 30 m/s².
export const squashScale = 30

// The highest point of the surface between two stations, to a centimetre.
function crest(spec: PieceSpec, lap: number, a: number, b: number) {
  let best = a, top = -Infinity
  for (let s = a; s <= b; s += .01) {
    const lift = rippleLift(spec, lap, s)
    if (lift > top) { top = lift; best = s }
  }
  return best
}

// Cue stations as span fractions: a `hump` at each crest; on a deck
// `board` where the wheels meet the timber, `tip` at a seesaw's pivot,
// `dip` in a raft's middle, `kick` on a lap-two kicker or lip, and
// `ashore` where the car is back on the road.
export function rippleCues(spec: PieceSpec, lap: number): readonly { readonly name: string, readonly at: number }[] {
  const {humps, bridges} = shapeOf(spec, lap).layout, S = spec.span
  if (spec.profile === 'humps') return humps.map(([a, b]) => ({name: 'hump', at: (a + b) / 2 / S}))
  return bridges.flatMap(bridge => {
    const {a, b, shape, pivot, kicker} = bridge, foot = bridgeFoot(bridge)
    return [
    {name: 'board', at: (a - foot) / S},
    ...shape === 'tent' ? [{name: 'tip', at: pivot! / S}] : [],
    ...shape === 'raft' ? [{name: 'dip', at: (a + b) / 2 / S}] : [],
    ...kicker ? [{name: 'kick', at: crest(spec, lap, kicker.a, kicker.b) / S}] : [],
    {name: 'ashore', at: (b + foot) / S},
    ]
  }).sort((x, y) => x.at - y.at)
}

type Range = readonly [number, number, 'int'?]
const count = (a: number, b: number): Range => [a, b, 'int']
interface Rule { readonly span: Range, readonly params: Readonly<Record<string, Range>>, readonly lap2: Readonly<Record<string, Range>> }
export const rippleRules: Readonly<Record<RippleProfile, Rule>> = {
  humps: {span: [100, 220], params: {count: count(2, 8), height: [.3, 1.4]}, lap2: {count: count(2, 8), height: [.3, 1.6]}},
  deck: {span: [50, 240], params: {count: count(1, 3), length: [16, 200], height: [.3, 3], at1: [0, 240], at2: [0, 240], at3: [0, 240]},
    lap2: {gap: [6, 16], hop: [.3, 1], seesaw: count(1, 3)}},
}
// Lap-two settings each deck style takes.
const lapTwoKeys: Readonly<Record<DeckStyle, readonly string[]>> = {
  arch: ['seesaw'], tumble: ['gap'], seesaw: ['hop'], accordion: [], raft: [], light: [],
}
// Every hump is at least this long, and no surface is steeper than this
// slope (about 12 degrees), so the ride stays a soft roll.
export const shortestHump = 16
export const steepest = .21
// And no crest or hollow bends sharper than this, per metre: 150 degrees a
// second of pitch at 45 m/s, so the lift stays a small ripple.
export const sharpest = .058

function settingsProblems(id: string, label: string, settings: Settings | undefined, allowed: Readonly<Record<string, Range>>) {
  const problems: string[] = []
  for (const [key, value] of Object.entries(settings ?? {})) {
    if (label === 'setting' && key === 'style') {
      if (!(deckStyles as readonly Setting[]).includes(value)) problems.push(`${id}: style ${String(value)} is not one of ${deckStyles.join(', ')}`)
      continue
    }
    const range = allowed[key]
    if (!range) { problems.push(`${id}: ${label} ${key} is not a ripple setting here`); continue }
    const [min, max, int] = range
    if (typeof value !== 'number' || !(value >= min && value <= max) || (int && !Number.isInteger(value)))
      problems.push(`${id}: ${label} ${key} ${String(value)} lies outside ${min}-${max}`)
  }
  return problems
}

function validate(spec: PieceSpec) {
  const rule = (rippleRules as Record<string, Rule | undefined>)[spec.profile]
  if (!rule) return [`${spec.id}: no ripple profile ${spec.profile}`]
  const problems = [
    ...settingsProblems(spec.id, 'setting', spec.params, rule.params),
    ...settingsProblems(spec.id, 'lap-two setting', spec.lap2, rule.lap2),
  ]
  const [min, max] = rule.span
  if (!(spec.span >= min && spec.span <= max)) problems.push(`${spec.id}: a ${spec.profile} spans ${min}-${max} m, not ${spec.span}`)
  if (spec.profile === 'humps' && 'style' in (spec.params ?? {})) problems.push(`${spec.id}: humps take no style`)
  if (spec.profile === 'deck') {
    const style = deckStyle(spec), bridges = bridgeSpans(spec)
    for (const key of Object.keys(spec.lap2 ?? {})) if (!lapTwoKeys[style].includes(key))
      problems.push(`${spec.id}: a ${style} deck takes no lap-two ${key}`)
    for (const key of ['at1', 'at2', 'at3']) if (key in (spec.params ?? {}) && Number(key[2]) > bridges.length)
      problems.push(`${spec.id}: ${key} names a bridge past its count`)
    bridges.forEach(([a, b], i) => {
      if (a < 3 || b > spec.span - 3) problems.push(`${spec.id}: bridge ${i + 1} leaves the span`)
      if (i && a < bridges[i - 1][1]) problems.push(`${spec.id}: bridge ${i + 1} overlaps bridge ${i}`)
    })
    const seesaw = read(spec.lap2, 'seesaw', 0)
    if (seesaw > bridges.length) problems.push(`${spec.id}: lap-two seesaw names bridge ${seesaw} of ${bridges.length}`)
    const gap = read(spec.lap2, 'gap', 0)
    if (gap) for (const [a, b] of bridges) {
      const ramp = clamp(.12 * (b - a), 4, 10)
      if (gap + 12 > b - a - 2 * ramp) problems.push(`${spec.id}: a ${gap} m gap and its kicker overrun the deck`)
    }
  }
  if (problems.length) return [...new Set(problems)]
  for (const lap of spec.lap2 ? [0, 1] : [0]) {
    const {humps} = shapeOf(spec, lap).layout
    if (humps.length && humps[0][1] - humps[0][0] < shortestHump) problems.push(`${spec.id}: lap ${lap + 1} has humps under ${shortestHump} m`)
    const point = {lift: 0, slope: 0, curve: 0}
    let worst = 0, sharp = 0
    for (let s = 0; s <= spec.span; s += .25) {
      rippleSurface(spec, lap, s, point)
      worst = Math.max(worst, Math.abs(point.slope))
      sharp = Math.max(sharp, Math.abs(point.curve))
    }
    if (worst > steepest) problems.push(`${spec.id}: lap ${lap + 1} climbs a slope of ${worst.toFixed(2)}, want ${steepest} at most`)
    if (sharp > sharpest) problems.push(`${spec.id}: lap ${lap + 1} bends ${sharp.toFixed(3)} a metre, want ${sharpest} at most`)
  }
  return problems
}

const reader: RippleReader = {layout: rippleLayout, surface: rippleSurface}

// One per profile and deck style, each on a raced lap in a stretch clear of
// its pieces on a radius of 160 m or more. Pose fixtures only: E3 does not
// check them against its fork and spacing rules.
const samples: PieceSample[] = [
  {track: 'brekka', spec: {id: 'brekka.sample-tussocks', kind: 'ripple', profile: 'humps', start: 1580, span: 160, params: {count: 6, height: .7}, lap2: {height: 1}}},
  {track: 'villingadalur', spec: {id: 'villingadalur.sample-rollers', kind: 'ripple', profile: 'humps', start: 1220, span: 200, params: {count: 3, height: 1.4}}},
  {track: 'saebol', spec: {id: 'saebol.sample-driftwood', kind: 'ripple', profile: 'deck', start: 1380, span: 210,
    params: {style: 'arch', count: 3, length: 44, at1: 26, at2: 112, at3: 184}, lap2: {seesaw: 2}}},
  {track: 'hraun', spec: {id: 'hraun.sample-tumbledown', kind: 'ripple', profile: 'deck', start: 2000, span: 80, params: {style: 'tumble'}, lap2: {gap: 12}}},
  {track: 'saebol-3', spec: {id: 'saebol-3.sample-seesaw', kind: 'ripple', profile: 'deck', start: 2340, span: 70, params: {style: 'seesaw'}, lap2: {hop: .8}}},
  {track: 'vonarland', spec: {id: 'vonarland.sample-accordion', kind: 'ripple', profile: 'deck', start: 2210, span: 110, params: {style: 'accordion'}}},
  {track: 'alfadalur', spec: {id: 'alfadalur.sample-rafts', kind: 'ripple', profile: 'deck', start: 1550, span: 190,
    params: {style: 'raft', count: 3, length: 46, at1: 30, at2: 100, at3: 162}}},
  {track: 'airport', spec: {id: 'airport.sample-light', kind: 'ripple', profile: 'deck', start: 2110, span: 70, params: {style: 'light'}}},
]

const point: SurfacePoint = {lift: 0, slope: 0, curve: 0}

export const rippleKind: PieceKind = {
  id: 'ripple',
  profiles: rippleProfiles,
  samples,
  validate: (_track, spec) => validate(spec),
  pose(_track, spec, station, lateral, speed, lap, frame, out) {
    if (!(station >= spec.start - 1e-9 && station < spec.start + spec.span - 1e-9)) return false
    if (!(rippleProfiles as readonly string[]).includes(spec.profile)) return false
    sample(shapeOf(spec, lap).features, station - spec.start, point)
    out.lift = point.lift
    out.airborne = false
    out.compression = clamp(Math.max(0, point.curve) * speed * speed / squashScale, 0, 1)
    out.pitch = incline(point.slope, point.lift, frame, lateral)
    frame.position.y += out.lift
    frame.forward.applyAxisAngle(frame.right, out.pitch)
    return true
  },
  // No camera rule: the chase camera rides every ripple piece.
  cues: [{name: 'board', at: 0}, {name: 'ashore', at: 1}],
  cuesFor: rippleCues,
  flags: {bumper: 'allow', offSurface: true},
  build: (track, specs, ctx) => makeRippleArt(track, specs, ctx, reader),
  // The heaviest row of rippleBudgets (src/piece-ripple-art.ts), which
  // test/piece-ripple.test.ts measures at the largest sizes the rules allow.
  // The plain vertex-colour program is the air kind's, so none is new.
  budget: {draws: 2, triangles: 12700, programs: 0},
}
