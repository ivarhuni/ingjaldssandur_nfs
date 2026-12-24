import { fastNormals } from './fast-normals'
import * as T from 'three'
import { jumpsAhead, makeJumpArt, type JumpDeck, type JumpLook } from './race-jump-art'
import { coral, gold, ink, sea, snow } from './race-festival-kit'
import { minJumpSpeed } from './race-jumps'
import { BeltReactions, Carriers, Riders, ShapeReactions, chuteTemplate, mittenTemplate, riderCapacity, riderMatrix,
  riderFrame, ropeAttach, ropeHeight, ropePoints, ropePrism, slingTemplate, smooth, wingTemplate,
  type AirPoser, type BeltMark, type CarrierBlock, type Rider, type ShapeMark } from './piece-air-reactions'
import type { Steps } from './steps'
import { Parts } from './story-machinery-parts'
import { terrainFor } from './terrain-height'
import { makeTrackFrame } from './tracks'
import type { AirProfile } from './piece-air'
import type { ArtContext, PieceArt, PieceSpec } from './set-piece'
import type { Track } from './types'

// The air kind's base meshes: plain festival timber, canvas and bulbs,
// bold enough to read from 90 m. Track costumes dress them in their own
// files. Each piece is one structure draw and one bulb draw; a big jump
// adds its ramp deck, a glide or a swing its carriers (one block a car,
// src/piece-air-reactions.ts), and a lap-two variant replaces the
// structure. Pads, balloons, flags and cleats move inside the structure.

// A height the art stands on at a span fraction: a plate's lip, a pad, a
// balloon top or a crane's apex.
export interface AirMark { readonly u: number, readonly y: number }
export interface AirReader {
  lift(track: Pick<Track, 'width'>, spec: PieceSpec, lap: number, u: number, lateral?: number): number
  marks(spec: PieceSpec, lap: number): readonly AirMark[]
  bigSize(spec: PieceSpec): number
  // The deck's side and where its ramp lane begins.
  lane(spec: PieceSpec): { readonly side: -1 | 1, readonly lane: number }
  // The kind's pure pose, which places a carrier where the stage places its car.
  pose: AirPoser
  // The glide's canopy and the swing's carrier.
  carrier(spec: PieceSpec): 'wing' | 'chute' | 'sling' | 'mitten'
  // The silk game's piece and lane split, where a full race has one;
  // flightPrizes' own by default.
  silk?(track: Track): { readonly start: number, readonly split: number } | undefined
}

// Per piece at its heaviest, as test/piece-air.test.ts measures them. A
// lap-two variant swaps one structure for another, so it adds no draw.
// Carriers count every block, parked ones included: the draw submits them.
// Programs count the ramp's own deck shader and the plain vertex-colour
// standard program that the timber, canvas and bulbs share.
export const airBudgets: Readonly<Record<AirProfile, { readonly draws: number, readonly triangles: number, readonly programs: number }>> = {
  ramp: {draws: 1, triangles: 4100, programs: 1},
  big: {draws: 3, triangles: 6500, programs: 2},
  glide: {draws: 3, triangles: 6500, programs: 1},
  hops: {draws: 2, triangles: 6000, programs: 1},
  swing: {draws: 3, triangles: 6500, programs: 1},
  lift: {draws: 2, triangles: 14000, programs: 1},
  float: {draws: 2, triangles: 7000, programs: 1},
  deck: {draws: 2, triangles: 4500, programs: 1},
  // The great leap builds itself in src/yard-cod.ts, by the measure in
  // src/trick-art.ts.
  cod: {draws: 0, triangles: 0, programs: 0},
}

const timber = 0xa8673a, plank = 0xc58a52, dark = 0x6e3f24, rubber = 0x2b3038, straw = 0xe2bf66

// Parts that count the vertices they add, so a builder can mark the range
// of a part that reacts to the cars.
class Kit extends Parts {
  vertices = 0
  override add(hex: number, g: T.BufferGeometry) {
    super.add(hex, g)
    this.vertices += g.attributes.position.count
  }
  override finish(parent: T.Group, name: string, material?: T.Material) {
    this.vertices = 0
    return super.finish(parent, name, material)
  }
}

// What a builder marks for the reactions: shapes in the structure and the
// lift's cleats.
// A builder also reads the silk game's lane split when its piece is the
// one the silk game rides.
interface Marks { shapes: ShapeMark[], belt?: BeltMark, readonly silk?: { readonly split: number } }
const noMarks = (silk?: { readonly split: number }): Marks => ({shapes: [], silk})
// Posts run this far below the road so a dip in the verge never shows a foot.
const footing = -8

type Rise = (s: number) => number
const flat: Rise = () => 0

// A box along the road from s0 to s1 metres, x0 to x1 across, y0 to y1 up,
// cut every four metres so it follows the road and the rise once bent.
function strip(p: Parts, hex: number, s0: number, s1: number, x0: number, x1: number, y0: number, y1: number, rise: Rise = flat, every = 4) {
  const steps = Math.max(1, Math.ceil((s1 - s0) / every))
  const g = new T.BoxGeometry(x1 - x0, y1 - y0, s1 - s0, 1, 1, steps)
    .translate((x0 + x1) / 2, (y0 + y1) / 2, -(s0 + s1) / 2)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + rise(-pos.getZ(i)))
  p.add(hex, g)
}

function post(p: Parts, hex: number, x: number, s: number, top: number, width = .4) {
  p.box(hex, [width, top - footing, width], [x, (top + footing) / 2, -s])
}

// A bulb on a short ink bracket, so it always hangs from the structure
// drawn on the same lap.
function bulb(p: Parts, glow: Parts, x: number, y: number, s: number, bracket = true) {
  glow.box(0xfff1c8, [.34, .34, .34], [x, y, -s])
  if (bracket) p.box(ink, [.1, .4, .1], [x, y - .35, -s])
}

// Two masts and a striped canvas banner over the whole road: the one big
// shape that announces an air piece before the car reaches it.
function gate(p: Parts, glow: Parts, half: number, s: number, bottom = 6) {
  const top = bottom + 2.3, reach = half + 1.4
  for (const side of [-1, 1]) {
    post(p, dark, side * reach, s, top + .9, .55)
    p.box(coral, [.8, .5, .8], [side * reach, top + 1.15, -s])
  }
  const panels = 8, width = 2 * reach / panels
  for (let i = 0; i < panels; i++)
    p.box(i % 2 ? snow : coral, [width, top - bottom, .16], [-reach + (i + .5) * width, (top + bottom) / 2, -s])
  p.box(ink, [2 * reach + .5, .3, .3], [0, top + .1, -s])
  for (let i = 0; i <= 10; i++) bulb(p, glow, -reach + 2 * reach * i / 10, bottom - .3, s, false)
}

// A flat canvas mat on the road where a car sets down, with chevrons
// pointing on and straw berms along both edges.
function mat(p: Parts, half: number, s0: number, s1: number, berms = true) {
  strip(p, snow, s0, s1, -half, half, .02, .07)
  for (let s = s0 + 2; s + 1.2 < s1; s += 5)
    for (const side of [-1, 1]) p.box(coral, [half * .62, .03, .9], [side * half * .36, .085, -s - Math.abs(side) * .6], 0)
  if (berms) for (const side of [-1, 1]) strip(p, straw, s0, s1, side * (half + .2), side * (half + 1.8), 0, .75)
}

// Timber trestles under a raised deck from x0 to x1, each a row of posts
// and a beam, never wider than the deck they carry.
export function trestleStations(s0: number, s1: number, every: number) {
  const stations: number[] = []
  for (let s = s0 + every / 2; s < s1; s += every) stations.push(s)
  return stations
}
function trestles(p: Parts, x0: number, x1: number, s0: number, s1: number, rise: Rise, every: number, under = .35) {
  for (const s of trestleStations(s0, s1, every)) {
    const top = rise(s) - under
    if (top < .4) continue
    for (const x of [x0 + .4, (x0 + x1) / 2, x1 - .4]) post(p, dark, x, s, top, .36)
    p.box(timber, [x1 - x0 - .4, .3, .45], [(x0 + x1) / 2, top - .15, -s])
  }
}

// The silk game's lane dyes (src/race-silk.ts): red on the left, amber in
// the middle, cyan on the right.
export const laneDyes = [0xfa234f, 0xffb211, 0x04c7d6]

// A raised driving deck following a rise curve: planks, painted bands,
// edge rails and the trestles under it. On the silk game's piece each band
// is painted in its lanes' dyes, split where the lanes split.
function silkLanes(x0: number, x1: number, silk: { readonly split: number }) {
  return silk.split > 0
    ? [[x0 + .5, -silk.split - .15, laneDyes[0]], [-silk.split + .15, silk.split - .15, laneDyes[1]], [silk.split + .15, x1 - .5, laneDyes[2]]]
    : [[x0 + .5, -.15, laneDyes[0]], [.15, x1 - .5, laneDyes[2]]]
}

function raisedDeck(p: Parts, glow: Parts, s0: number, s1: number, x0: number, x1: number, rise: Rise, band = coral,
                    silk?: { readonly split: number }) {
  strip(p, plank, s0, s1, x0, x1, -.32, 0, rise)
  const lanes = silk && silkLanes(x0, x1, silk)
  for (let s = s0 + 1; s + 1.5 < s1; s += 4) {
    if (lanes) for (const [a, b, dye] of lanes) strip(p, dye, s, s + 1.5, a, b, 0, .025, rise)
    else strip(p, band, s, s + 1.5, x0 + .5, x1 - .5, 0, .025, rise)
  }
  for (const x of [x0, x1 - .3]) strip(p, ink, s0, s1, x, x + .3, 0, .55, rise)
  for (let s = s0 + 3; s < s1; s += 6) for (const x of [x0 + .15, x1 - .15]) bulb(p, glow, x, rise(s) + .95, s)
}

// The glide's stretch left bare, in metres into the piece: no hoop or mast
// stands between `clearFrom` and `clearTo` (a flight past buildings), and
// `masts` moves the lip masts back along the plate, by default at its lip.
export function glideClear(spec: PieceSpec) {
  const value = (key: string) => typeof spec.params?.[key] === 'number' ? spec.params[key] as number : undefined
  return {from: value('clearFrom'), to: value('clearTo'), masts: value('masts')}
}

function glide(p: Parts, glow: Parts, track: Track, spec: PieceSpec, lap: number, read: AirReader, half: number, marks: Marks) {
  const S = spec.span, [, lip, , touch] = read.marks(spec, lap)
  const rise: Rise = s => read.lift(track, spec, lap, s / S)
  const plate = lip.u * S, clear = glideClear(spec)
  const bare = (s: number) => clear.from !== undefined && clear.to !== undefined && s > clear.from - 1.5 && s < clear.to + 1.5
  gate(p, glow, half, 0)
  raisedDeck(p, glow, 0, plate, -half, half, rise, coral, marks.silk)
  trestles(p, -half, half, 0, plate, rise, 6)
  // Tall masts with wing-shaped canvas at the lip, high above the flight.
  const top = lip.y + 8, masts = Math.min(plate, clear.masts ?? plate)
  if (!bare(masts)) {
    for (const side of [-1, 1]) {
      post(p, dark, side * (half + 1.6), masts, top + 1, .6)
      for (let i = 0; i < 4; i++)
        p.box(i % 2 ? snow : sea, [4.2 - i * .7, .9, .14], [side * (half + 1.6 + (2.1 - i * .35) * side), top - .5 - i * .9, -masts])
    }
    p.box(coral, [2 * half + 4, .45, .45], [0, top, -masts])
    for (let i = 0; i <= 8; i++) bulb(p, glow, -half - 1.6 + (2 * half + 3.2) * i / 8, top - .4, masts)
  }
  mat(p, half + 1, (touch.u - .06) * S, S)
  // Three hoops on masts across the flight line, wide enough for a car at
  // either edge of the road. They follow this lap's curve, gilded on the
  // lap-two thermal. None stands in the bare stretch.
  const wide = half + 1
  for (const t of [.25, .5, .75]) {
    const s = (lip.u + t * (touch.u - lip.u)) * S, centre = rise(s) + .8, tall = Math.min(5, centre - .3)
    if (bare(s)) continue
    const ring = Array.from({length: 16}, (_, i) => new T.Vector3(wide * Math.cos(i * Math.PI / 8), centre + tall * Math.sin(i * Math.PI / 8), -s))
    p.add(lap && spec.lap2 ? gold : coral, new T.TubeGeometry(new T.CatmullRomCurve3(ring, true), 24, .34, 4, true))
    for (const side of [-1, 1]) post(p, dark, side * (wide + .3), s, centre, .4)
  }
}

function pennants(p: Parts, half: number, s: number) {
  for (const side of [-1, 1]) {
    const x = side * (half + 1.3)
    const g = new T.ExtrudeGeometry(new T.Shape([new T.Vector2(0, 0), new T.Vector2(side * 2.4, -.6), new T.Vector2(0, -1.2)]), {depth: .1, bevelEnabled: false})
    p.add(side < 0 ? sea : coral, g.translate(x, 5.4, -s - .05))
  }
}

function hops(p: Kit, glow: Parts, _track: Track, spec: PieceSpec, lap: number, read: AirReader, half: number, marks: Marks) {
  const S = spec.span, stations = read.marks(spec, lap)
  gate(p, glow, half, 0)
  const [launch, ...rest] = stations, landing = rest.pop()!
  mat(p, half, launch.u * S - 8, launch.u * S + 2, false)
  for (const mark of rest) {
    const from = p.vertices
    padOnly(p, half, mark.u * S)
    marks.shapes.push({kind: 'pad', from, to: p.vertices, at: mark.u * S})
    for (const side of [-1, 1]) post(p, dark, side * (half + 1.3), mark.u * S, 5.6, .3)
    pennants(p, half, mark.u * S)
  }
  mat(p, half, landing.u * S - 4, S)
}

// The pad's rings and rim, which spring up behind a car that touches them.
function padOnly(p: Parts, half: number, s: number) {
  const r = Math.min(half, 9.5)
  p.add(coral, new T.CylinderGeometry(r, r, .05, 32).translate(0, .045, -s))
  p.add(snow, new T.CylinderGeometry(r * .62, r * .62, .05, 32).translate(0, .06, -s))
  p.add(coral, new T.CylinderGeometry(r * .26, r * .26, .05, 24).translate(0, .075, -s))
  p.add(timber, new T.TorusGeometry(r, .16, 5, 32).rotateX(Math.PI / 2).translate(0, .1, -s))
}

// The swing's rails: the rope heads of every carried car ride a rail on
// each verge, just outside the crane towers, this many metres above the
// car's arc. No standing part of the swing spans the road over the cars,
// where the chase lens dips through the arc on the way down (src/stage.ts).
export const railHeight = 3.6
// Each crane's rail stands this far outside its towers' line. On lap two's
// pair the second crane's rail runs further out, and the two overlap
// `handOver` metres either side of the junction, where the second crane
// takes the car over.
const railOut = [1.1, 2.4], handOver = 11
// Where an empty mitten waits beside a crane tower: metres above the apex
// and in from the towers' line.
const swingIdle = 1.2, idleIn = 3.2

// Each crane's rail on a lap, as span fractions and metres outside the
// towers' line (half + 2.2 from the centre line).
export function swingRails(spec: PieceSpec, lap: number, read: Pick<AirReader, 'marks'>) {
  const marks = read.marks(spec, lap), first = marks[0].u - .05, last = marks[marks.length - 1].u + .015
  if (marks.length < 4) return [{from: first, to: last, out: railOut[0]}]
  const mid = (marks[0].u + marks[marks.length - 1].u) / 2, d = handOver / spec.span
  return [{from: first, to: mid + d, out: railOut[0]}, {from: mid - d, to: last, out: railOut[1]}]
}

function swing(p: Parts, glow: Parts, track: Track, spec: PieceSpec, lap: number, read: AirReader, half: number) {
  const S = spec.span, marks = read.marks(spec, lap)
  const caught = marks[0], released = marks[marks.length - 1]
  const rail: Rise = s => read.lift(track, spec, lap, s / S) + railHeight
  const reach = half + 2.2, rails = swingRails(spec, lap, read)
  gate(p, glow, half, 0)
  mat(p, half, caught.u * S - 6, caught.u * S + 2, false)
  mat(p, half, released.u * S - 2, S)
  marks.slice(1, -1).forEach((apex, c) => {
    const s = apex.u * S, top = rail(s) + 2.2, out = rails[Math.min(c, rails.length - 1)].out
    for (const side of [-1, 1]) {
      // A square timber tower with cross braces on each verge, its rail
      // hung on a bracket from its outer posts.
      for (const dx of [-.8, .8]) for (const ds of [-.8, .8]) post(p, dark, side * reach + dx, s + ds, top, .34)
      for (let y = 1; y < top - 1; y += 3) for (const ds of [-.8, .8])
        p.bar(timber, .1, [side * reach - .8, y, -s - ds], [side * reach + .8, y + 2.6, -s - ds], 4)
      p.box(coral, [2.2, .7, 2.2], [side * reach, top + .35, -s])
      p.box(snow, [2.24, .2, 2.24], [side * reach, top + .1, -s])
      p.box(ink, [out + .3, .25, .4], [side * (reach + out / 2), rail(s) + .3, -s])
      bulb(p, glow, side * reach, top + 1, s, false)
    }
  })
  for (const {from, to, out} of rails) for (const side of [-1, 1]) {
    const x = side * (reach + out), s0 = Math.max(0, from * S), s1 = Math.min(S, to * S)
    strip(p, out === railOut[0] ? coral : sea, s0, s1, x - .17, x + .17, -.17, .17, rail, 6)
    // Timber legs carry the rail between the cranes, bulbs hang under it.
    for (let s = s0 + 4; s < s1 - 2; s += 28) post(p, dark, x, s, rail(s) - .17, .3)
    for (let s = s0 + 18; s < s1; s += 28) bulb(p, glow, x, rail(s) - .3, s, false)
  }
}

export const cleatPitch = 4
function lift(p: Kit, glow: Parts, track: Track, spec: PieceSpec, lap: number, read: AirReader, half: number, marks: Marks) {
  const S = spec.span, [, crest, foot] = read.marks(spec, lap)
  const rise: Rise = s => read.lift(track, spec, lap, Math.min(foot.u, s / S))
  const end = foot.u * S, inner = half - .4
  gate(p, glow, half, 0)
  // A dark belt with painted cleats between timber side rails. The cleats
  // run up the belt (BeltReactions).
  strip(p, rubber, 0, end, -inner, inner, -.32, 0, rise)
  const from = p.vertices, first = 1.5
  let cleats = 0
  for (let s = first; s < end - 1; s += cleatPitch, cleats++) strip(p, coral, s, s + .6, -inner + .3, inner - .3, 0, .05, rise)
  const box = new T.BoxGeometry(2 * inner - .6, .05, .6).translate(0, .025, -.3).attributes.position.array as Float32Array
  for (let i = 2; i < box.length; i += 3) box[i] = -box[i]
  marks.belt = {from, cleats, first, pitch: cleatPitch, box}
  for (const side of [-1, 1]) {
    const [a, b] = side < 0 ? [-half - .2, -inner] : [inner, half + .2]
    strip(p, timber, 0, end, a, b, -.3, 1.1, rise)
    strip(p, coral, 0, end, a, b, 1.1, 1.26, rise)
    // A shelf outside the rail carries round bales up beside the cars.
    const [c, d] = side < 0 ? [-half - 2.6, -half - .2] : [half + .2, half + 2.6]
    strip(p, plank, 0, end, c, d, -.3, 0, rise)
    for (let s = 6; s < crest.u * S; s += 12)
      p.add((s / 12) % 2 < 1 ? snow : straw, new T.CylinderGeometry(.95, .95, 1.5, 10).rotateZ(Math.PI / 2).translate(side * (half + 1.4), rise(s) + .95, -s))
    for (let s = 5; s < end; s += 10) bulb(p, glow, side * (half + .05), rise(s) + 1.7, s)
  }
  trestles(p, -half - 2.2, half + 2.2, 0, end, rise, 12)
  p.add(coral, new T.CylinderGeometry(1, 1, 2 * half + .8, 16).rotateZ(Math.PI / 2).translate(0, crest.y - 1.05, -crest.u * S))
  mat(p, half, end - 2, S)
}

// A hot-air balloon's envelope as wide as the road with a flat crown, so
// a car posed on its top stands on it at every lateral the road allows.
// Plan semi-axes `across` and `along` (metres); the crown is flat out to
// 80% of them, rounds over a shoulder and tapers to the throat at `base`.
const envelopeAlong = 5.5, crownFlat = .8, crownDome = .04
function envelope(p: Parts, s: number, top: number, base: number, across: number) {
  const shoulder = .3 * (top - base), throat = .1
  const ring: [number, number][] = []
  for (const r of [0, .2, .4, .55, .68]) ring.push([r * crownFlat / .8, top - crownDome * (r / crownFlat) ** 2])
  for (const a of [0, Math.PI / 6, Math.PI / 3, Math.PI / 2])
    ring.push([crownFlat + (1 - crownFlat) * Math.sin(a), top - crownDome - (shoulder - crownDome) * (1 - Math.cos(a))])
  const waist = top - shoulder
  for (const f of [.3, .6, .85, 1]) ring.push([throat + (1 - throat) * Math.cos(f * Math.PI / 2), waist - (waist - base) * f])
  const gores = 10, columns = 3
  for (let i = 0; i < gores; i++) {
    const position: number[] = [], index: number[] = []
    for (const [r, y] of ring) for (let j = 0; j <= columns; j++) {
      const a = (i + j / columns) * 2 * Math.PI / gores
      position.push(r * across * Math.cos(a), y, -s + r * envelopeAlong * Math.sin(a))
    }
    for (let k = 0; k + 1 < ring.length; k++) for (let j = 0; j < columns; j++) {
      const q = k * (columns + 1) + j, n = q + columns + 1
      if (k) index.push(q, q + 1, n)
      index.push(q + 1, n + 1, n)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    // The merged structure carries the attributes every primitive has.
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(position.length / 3 * 2), 2))
    g.setIndex(index)
    fastNormals(g)
    p.add(i % 2 ? snow : coral, g)
  }
  return {throat: throat * across, throatAlong: throat * envelopeAlong}
}

function float(p: Kit, glow: Parts, _track: Track, spec: PieceSpec, lap: number, read: AirReader, half: number, marks: Marks) {
  const S = spec.span, [launch, ...rest] = read.marks(spec, lap), landing = rest.pop()!
  gate(p, glow, half, 0)
  // A springboard plate before the first balloon, striped in the lanes'
  // dyes on the silk game's piece.
  strip(p, plank, launch.u * S - 8, launch.u * S + 1, -half, half, -.1, .06)
  const lanes = marks.silk && silkLanes(-half, half, marks.silk)
  for (let s = launch.u * S - 7; s < launch.u * S; s += 2.2) {
    if (lanes) for (const [a, b, dye] of lanes) strip(p, dye, s, s + .9, a, b, .06, .09)
    else strip(p, coral, s, s + .9, -half + .5, half - .5, .06, .09)
  }
  for (const {u, y} of rest) {
    const s = u * S, base = 2.5, from = p.vertices
    const {throat, throatAlong} = envelope(p, s, y, base, half + 1.2)
    marks.shapes.push({kind: 'balloon', from, to: p.vertices, at: s})
    p.box(timber, [1.9, 1.2, 1.9], [0, .6, -s], .1)
    p.oval(gold, [.45, .6, .45], [0, base - .15, -s])
    for (const dx of [-1, 1]) for (const ds of [-1, 1])
      p.bar(ink, .05, [dx * .85, 1.2, -s - ds * .85], [dx * throat * .7, base, -s - ds * throatAlong * .7], 3)
    for (const side of [-1, 1]) p.bar(ink, .04, [side * .9, .9, -s], [side * (half + 2), 0, -s], 3)
  }
  mat(p, half, landing.u * S - 4, S)
}

function deck(p: Parts, glow: Parts, track: Track, spec: PieceSpec, lap: number, read: AirReader, half: number) {
  const S = spec.span, marks = read.marks(spec, lap), {side, lane} = read.lane(spec)
  const [, tailEnd, kick, launch, land] = marks
  const rise: Rise = s => read.lift(track, spec, lap, Math.min(launch.u, s / S))
  // The ramp lane from its edge to the outer shoulder; nothing crosses the
  // ground lane beyond the edge.
  const [x0, x1] = side > 0 ? [lane, half] : [-half, -lane]
  gate(p, glow, half, 0)
  raisedDeck(p, glow, 0, tailEnd.u * S, x0, x1, rise)
  // Flat wagons in a row, each with its own wheels, chassis and side boards.
  const wagons = 3, from = tailEnd.u * S, to = kick.u * S, each = (to - from) / wagons
  strip(p, plank, from, to, x0, x1, -.32, 0, rise)
  for (let i = 0; i < wagons; i++) {
    const a = from + i * each, b = a + each, height = kick.y
    strip(p, i % 2 ? sea : coral, a + .3, b - .3, x0, x1, -.9, -.32, () => height)
    for (const x of [x0, x1]) strip(p, ink, a + .3, b - .3, x - .15, x + .15, 0, .4, () => height)
    strip(p, dark, a + 1, b - 1, x0 + 1, x1 - 1, .5 - height, -.9, () => height)
    for (const s of [a + 2.2, b - 2.2]) for (const x of [x0 + .6, x1 - .6])
      p.add(rubber, new T.CylinderGeometry(.55, .55, .4, 14).rotateZ(Math.PI / 2).translate(x, .55, -s))
  }
  strip(p, plank, to, launch.u * S, x0, x1, -.32, 0, rise)
  strip(p, coral, launch.u * S - 1.2, launch.u * S, x0, x1, 0, .04, rise)
  trestles(p, x0, x1, to, launch.u * S, rise, 3)
  for (let i = 0; i <= 6; i++) bulb(p, glow, x0 + (x1 - x0) * i / 6, launch.y + .55, launch.u * S - .4)
  mat(p, half, land.u * S - 4, S)
}

function big(p: Kit, glow: Parts, _track: Track, spec: PieceSpec, lap: number, read: AirReader, half: number, marks: Marks) {
  const S = spec.span, [, lip, touch] = read.marks(spec, lap)
  gate(p, glow, half, 0)
  // Tall striped flags each side of the lip, clear of any arc. They stream
  // in the wind of each car leaving the lip.
  for (const side of [-1, 1]) {
    const x = side * (half + 2.2), top = lip.y + 9
    post(p, dark, x, lip.u * S, top, .55)
    const from = p.vertices
    for (let i = 0; i < 5; i++) p.box(i % 2 ? snow : coral, [.14, 1.3, 2.6], [x, top - 1 - i * 1.3, -lip.u * S - 1.4])
    marks.shapes.push({kind: 'flag', from, to: p.vertices, at: lip.u * S, x})
    bulb(p, glow, x, top + .5, lip.u * S)
  }
  // The shaped landing: a wide mat with straw berms, twice the road.
  mat(p, half + 3, (touch.u - .08) * S, S)
}

type Builder = (p: Kit, glow: Parts, track: Track, spec: PieceSpec, lap: number, read: AirReader, half: number, marks: Marks) => void
const builders: Partial<Record<string, Builder>> = {big, glide, hops, swing, lift, float, deck}
// Profiles whose lap-two settings move a structure, so lap two draws a variant.
const lapTwoArt = new Set(['glide', 'hops', 'swing', 'float'])

// Bend road-space metres (x right, y up, -z along) onto the lap.
function bend(mesh: T.Mesh, track: Track, start: number) {
  const pos = mesh.geometry.attributes.position, frame = makeTrackFrame()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), {position, right} = track.at(start - pos.getZ(i), frame)
    pos.setXYZ(i, position.x + x * right.x, position.y + pos.getY(i), position.z + x * right.z)
  }
  fastNormals(mesh.geometry)
  mesh.geometry.computeBoundingSphere()
}

const laneColours = laneDyes.map(hex => new T.Color(hex))
const laneOf = (lateral: number, split: number) => lateral <= -split ? -1 : lateral >= split ? 1 : 0

// One piece's reactions, updated per view.
interface Reacting {
  update(riders: Riders, lapTwo: boolean, motion: boolean, time: number, flight: number | undefined): void
  reset(): void
}

const along = new Float64Array(riderCapacity), sides = new Float64Array(riderCapacity)
function fillAlong(track: Track, spec: PieceSpec, riders: Riders) {
  const L = track.length
  for (let i = 0; i < riders.count; i++) {
    const x = ((riders.list[i].distance % L) + L) % L - spec.start
    along[i] = x > -40 && x < spec.span + 40 ? x : NaN
    sides[i] = riders.list[i].lateral
  }
}

// Shapes of each lap's structure that answer the cars; the drawn lap's move.
function shapesOf(track: Track, spec: PieceSpec, laps: readonly { readonly mesh: T.Mesh, readonly marks: Marks }[]): Reacting | undefined {
  const reactions = laps.map(({mesh, marks}) => new ShapeReactions(mesh, marks.shapes, track, spec.start))
  if (!reactions.some(r => r.count)) return
  return {
    update(riders, lapTwo, motion) {
      fillAlong(track, spec, riders)
      reactions[lapTwo && reactions.length > 1 ? 1 : 0].update(along, sides, riders.count, motion)
    },
    reset() { for (const r of reactions) r.reset() },
  }
}

const turn = new T.Matrix4(), scale = new T.Matrix4(), lean = new T.Matrix4(), riderAt = new T.Matrix4()
const attach = new T.Vector3()

// A wing or a parachute opens over each car on a glide as it climbs the
// plate, carries it down the flight and folds after the touchdown. On the
// silk game's glide the canopy takes the colour of the car's lane.
function glideCarriers(track: Track, spec: PieceSpec, read: AirReader, group: T.Group, material: T.Material,
                       park: T.Vector3, reach: T.Sphere, silk: { readonly split: number } | undefined): Reacting {
  const chute = read.carrier(spec) === 'chute'
  const carriers = new Carriers(group, 'glide · ' + (chute ? 'parachutes' : 'wings'), material,
    chute ? chuteTemplate() : wingTemplate(), riderCapacity, [], park, reach)
  const block: CarrierBlock = {matrix: new T.Matrix4(), ropes: ropePoints(0)}
  const L = track.length
  return {
    update(riders, _lapTwo, motion, _time, flight) {
      for (let i = 0; i < riderCapacity; i++) {
        const r = riders.list[i]
        if (i >= riders.count || !r.drawn) { carriers.hide(i); continue }
        const lap = Math.floor(r.distance / L), marks = read.marks(spec, lap)
        const lip = marks[1].u, touch = marks[marks.length - 1].u
        const u = (((r.distance % L) + L) % L - spec.start) / spec.span
        const open = smooth((u - .45 * lip) / (.55 * lip)) * (1 - smooth((u - touch) / .035))
        if (!(open > .01) || !riderMatrix(track, spec, read.pose, r, riderAt)) { carriers.hide(i); continue }
        const sway = motion ? (chute ? .1 * Math.sin(r.distance * .11) : .05 * Math.sin(r.distance * .31)) : 0
        turn.makeRotationZ(sway).setPosition(0, r.tall ? 1.1 : 0, 0)
        if (chute) {
          const k = .1 + .9 * open
          scale.makeScale(k, k, k)
          lean.makeTranslation(0, 1.35 * (1 - k), 0)
          scale.premultiply(lean)
        } else scale.makeScale(.08 + .92 * open, .4 + .6 * open, .4 + .6 * open)
        block.matrix.multiplyMatrices(riderAt, turn).multiply(scale)
        block.dye = silk ? laneColours[1 + (r.player && flight !== undefined ? flight : laneOf(r.lateral, silk.split))] : undefined
        carriers.write(i, block)
      }
      carriers.flush()
    },
    reset() {
      for (let i = 0; i < carriers.size; i++) carriers.hide(i)
      carriers.flush()
    },
  }
}

// A sling or a mitten under each car on a swing, on two short ropes
// straight up to a trolley arm, which runs over both rope heads out to the
// rail on one verge. A crane holding no car keeps an empty one waiting beside
// its tower. On lap two's pair the arm slides from the first crane's rail
// to the second's over the junction, so no rope end ever jumps.
const armPrism = {radius: .11, colour: ink}
function swingCarriers(track: Track, spec: PieceSpec, read: AirReader, group: T.Group, material: T.Material,
                       park: T.Vector3, reach: T.Sphere, half: number): Reacting {
  const mitten = read.carrier(spec) === 'mitten'
  const at = makeTrackFrame(), towers = half + 2.2
  const rails = [0, 1].map(lap => swingRails(spec, lap, read))
  // Each lap's cranes: an empty carrier's matrix beside the right-hand
  // tower, and the rail point its arm reaches.
  const cranes = [0, 1].map(lap => read.marks(spec, lap).slice(1, -1).map((apex, c) => {
    const {position, right, forward} = track.at(spec.start + apex.u * spec.span, at)
    const upright = new T.Vector3(0, 1, 0), behind = forward.clone().setY(0).normalize().negate()
    const across = new T.Vector3().crossVectors(upright, behind).normalize()
    const lift = read.lift(track, spec, lap, apex.u)
    const centre = position.clone().addScaledVector(right, towers - idleIn).setY(position.y + lift + swingIdle)
    const out = rails[lap][Math.min(c, rails[lap].length - 1)].out
    return {
      idle: new T.Matrix4().makeBasis(across, upright, behind).setPosition(centre),
      rail: position.clone().addScaledVector(right, towers + out).setY(position.y + lift + railHeight),
    }
  }))
  const carriers = new Carriers(group, 'swing · ' + (mitten ? 'mittens' : 'slings'), material,
    mitten ? mittenTemplate() : slingTemplate(), riderCapacity + 2, [ropePrism, ropePrism, armPrism], park, reach)
  const block: CarrierBlock = {matrix: new T.Matrix4(), ropes: ropePoints(3)}
  const held = [false, false]
  const L = track.length
  // A car's arm reaches for the verge on its side away from the viewed
  // driver, whose chase lens rides behind it, so no arm spans the lens's
  // lane; the viewed driver's own arm takes its nearer verge. Each racer
  // keeps that verge, for each viewed driver, while it rides on smoothly.
  const sides = Array.from({length: 2 * riderCapacity}, () => ({key: undefined as unknown, viewer: undefined as unknown, side: 1, seen: -9, distance: 0, lateral: 0}))
  let tick = 0
  const sideOf = (r: Rider, viewer: unknown, from: number) => {
    let free = sides[0]
    for (const entry of sides) {
      if (r.key !== undefined && entry.key === r.key && entry.viewer === viewer && tick - entry.seen <= 3 &&
          Math.abs(entry.distance - r.distance) < 6 && Math.abs(entry.lateral - r.lateral) < 2) {
        entry.seen = tick
        entry.distance = r.distance
        entry.lateral = r.lateral
        return entry.side
      }
      if (entry.seen < free.seen) free = entry
    }
    const away = r.lateral - from
    free.key = r.key
    free.viewer = viewer
    free.side = (r.player || Math.abs(away) < .01 ? r.lateral : away) < 0 ? -1 : 1
    free.seen = tick
    free.distance = r.distance
    free.lateral = r.lateral
    return free.side
  }
  // Ropes straight up from the carrier's two attach points, and the arm
  // from just past the far head, over the nearer one, to the rail point.
  const hang = (m: T.Matrix4, rail: T.Vector3, right: T.Vector3, side: number) => {
    for (let k = 0; k < 2; k++) {
      const a = block.ropes[2 * k].copy(attach.set((2 * k - 1) * ropeAttach, ropeHeight, 0).applyMatrix4(m))
      block.ropes[2 * k + 1].set(a.x, rail.y - .12, a.z)
    }
    const nearer = toward(block.ropes[3], rail, right, side) > toward(block.ropes[1], rail, right, side) ? 1 : 0
    block.ropes[4].copy(block.ropes[3 - 2 * nearer]).addScaledVector(right, -side * .1)
    block.ropes[5].set(rail.x, rail.y - .12, rail.z)
  }
  return {
    update(riders, lapTwo, _motion) {
      tick++
      const shown = cranes[lapTwo && spec.lap2 ? 1 : 0], lines = rails[lapTwo && spec.lap2 ? 1 : 0]
      held[0] = held[1] = false
      let viewer: unknown, from = 0
      for (let i = 0; i < riders.count; i++) if (riders.list[i].player) { viewer = riders.list[i].key; from = riders.list[i].lateral }
      for (let i = 0; i < riderCapacity; i++) {
        const r = riders.list[i]
        if (i >= riders.count || !r.drawn) { carriers.hide(i); continue }
        const u = (((r.distance % L) + L) % L - spec.start) / spec.span
        if (!(u > lines[0].from && u < lines[lines.length - 1].to) || !riderMatrix(track, spec, read.pose, r, block.matrix)) { carriers.hide(i); continue }
        // Lap two's arm slides out to the second rail over the hand-over.
        let out = lines[0].out
        if (lines.length > 1) {
          const w = smooth((u - lines[1].from) / (lines[0].to - lines[1].from))
          out = lines[0].out + (lines[1].out - lines[0].out) * w
          if (w < 1) held[0] = true
          if (w > 0) held[1] = true
        } else held[0] = true
        const side = sideOf(r, viewer, from)
        const {position: p, right} = riderFrame
        rail.copy(p).addScaledVector(right, side * (towers + out))
        rail.y = p.y + railHeight
        hang(block.matrix, rail, right, side)
        block.dye = undefined
        carriers.write(i, block)
      }
      for (let c = 0; c < 2; c++) {
        const crane = shown[c]
        if (!crane || held[c]) { carriers.hide(riderCapacity + c); continue }
        block.matrix.copy(crane.idle)
        across.set(crane.idle.elements[0], 0, crane.idle.elements[2])
        hang(block.matrix, crane.rail, across, 1)
        carriers.write(riderCapacity + c, block)
      }
      carriers.flush()
    },
    reset() {
      for (let i = 0; i < carriers.size; i++) carriers.hide(i)
      carriers.flush()
    },
  }
}
const rail = new T.Vector3(), across = new T.Vector3()
// How far a rope head stands from the rail point towards the rail's side.
const toward = (head: T.Vector3, rail: T.Vector3, right: T.Vector3, side: number) =>
  ((head.x - rail.x) * right.x + (head.z - rail.z) * right.z) * side

// The decks of today's ramps with all that decides how they are built.
function rampsOf(track: Track, specs: readonly PieceSpec[], ctx: ArtContext, read: AirReader): Parameters<typeof jumpsAhead> {
  let land: ReturnType<typeof terrainFor> | undefined
  const look: JumpLook = {light: ctx.light, winter: ctx.winter, silk: !!read.silk, ground: (x, z) => (land ??= terrainFor(track)).height(x, z)}
  return [track, ctx.prizes === 'all', specs.filter(s => s.profile === 'ramp' || s.profile === 'big')
    .map((s): JumpDeck => s.profile === 'big' ? {start: s.start, end: s.start + s.span, size: read.bigSize(s)} : {start: s.start, end: s.start + s.span}), look]
}
export const airAhead = (track: Track, specs: readonly PieceSpec[], ctx: ArtContext, read: AirReader): Steps<void> => jumpsAhead(...rampsOf(track, specs, ctx, read))

export function makeAirArt(track: Track, specs: readonly PieceSpec[], ctx: ArtContext, read: AirReader): PieceArt {
  const root = new T.Group()
  root.name = 'Festival air pieces'
  const ramps = rampsOf(track, specs, ctx, read)
  if (ramps[2].length) root.add(makeJumpArt(...ramps))
  const wood = new T.MeshStandardMaterial({vertexColors: true, roughness: .74, metalness: .04})
  wood.name = 'Festival timber and canvas'
  const lamps = new T.MeshStandardMaterial({vertexColors: true, roughness: .5, metalness: 0, emissive: 0xffcf8a,
    emissiveIntensity: ctx.light === 'day' ? .7 : 1.6})
  lamps.name = 'Festival bulbs'
  const half = track.width / 2 + 1.53
  // The decks keep their own paint; only somebody who asks for a silk lane gets one.
  const silk = ctx.prizes === 'all' ? read.silk?.(track) : undefined
  const variants: { readonly first: readonly T.Mesh[], readonly second: readonly T.Mesh[] }[] = []
  const reacting: Reacting[] = []
  const belts: { readonly belt: BeltReactions, readonly group: T.Group }[] = []
  for (const spec of specs) {
    const builder = builders[spec.profile]
    if (!builder) continue
    const group = new T.Group()
    group.name = 'Air piece · ' + spec.id
    // The director finds the piece's art by this tag and hides it beyond
    // its distance. A ramp's or big jump's deck stays in the shared jump
    // art above, untagged, so today's ramps draw as they always have.
    group.userData.piece = spec.id
    const silkHere = silk && Math.abs(silk.start - spec.start) < 1e-6 ? silk : undefined
    const p = new Kit(), glow = new Parts(), marks = noMarks(silkHere)
    builder(p, glow, track, spec, 0, read, half, marks)
    const first = p.finish(group, spec.profile + ' · timber and canvas', wood)
    const bulbs = glow.finish(group, spec.profile + ' · bulbs', lamps)
    bend(first, track, spec.start)
    bend(bulbs, track, spec.start)
    const laps = [{mesh: first, marks}]
    if (spec.lap2 && lapTwoArt.has(spec.profile)) {
      // Lap two swaps both meshes, so its bulbs hang on its own structure.
      const second = noMarks(silkHere)
      builder(p, glow, track, spec, 1, read, half, second)
      const meshes = [p.finish(group, spec.profile + ' · lap two', wood), glow.finish(group, spec.profile + ' · lap two bulbs', lamps)]
      for (const mesh of meshes) {
        bend(mesh, track, spec.start)
        mesh.visible = false
      }
      variants.push({first: [first, bulbs], second: meshes})
      laps.push({mesh: meshes[0], marks: second})
    }
    const shapes = shapesOf(track, spec, laps)
    if (shapes) reacting.push(shapes)
    if (marks.belt) {
      const foot = read.marks(spec, 0)[2]
      const rise = (s: number) => read.lift(track, spec, 0, Math.min(foot.u, s / spec.span))
      belts.push({belt: new BeltReactions(first, marks.belt, track, spec.start, rise, minJumpSpeed), group})
    }
    if (spec.profile === 'glide' || spec.profile === 'swing') {
      // Parked carriers sit on the road at the piece's start; their
      // bounds cover the whole piece and the tallest canopy over it.
      const park = track.at(spec.start).position.clone()
      const reach = first.geometry.boundingSphere!.clone()
      reach.radius += 14
      reacting.push(spec.profile === 'glide'
        ? glideCarriers(track, spec, read, group, wood, park, reach, silkHere)
        : swingCarriers(track, spec, read, group, wood, park, reach, half))
    }
    root.add(group)
  }
  const show = (lapTwo: boolean) => {
    for (const {first, second} of variants) {
      for (const mesh of first) mesh.visible = !lapTwo
      for (const mesh of second) mesh.visible = lapTwo
    }
  }
  const riders = new Riders()
  return {
    root,
    // The lap of the driver whose view is drawn picks the variant. Every
    // racer and the drawn ghost moves the reactions on its own pose.
    update(_dt, scene, motion, ghost = NaN, ghostLateral = NaN, hidden = 0) {
      const lapTwo = scene.player.distance >= track.length
      show(lapTwo)
      if (!reacting.length && !belts.length) return
      riders.fill(scene, ghost, ghostLateral, hidden)
      const time = typeof scene.time === 'number' ? scene.time : 0
      const flight = scene.flight?.silkLane
      for (const piece of reacting) piece.update(riders, lapTwo, motion, time, flight)
      for (const {belt, group} of belts) belt.update(time, motion, group.visible)
    },
    reset() {
      show(false)
      for (const piece of reacting) piece.reset()
      for (const {belt} of belts) belt.reset()
    },
  }
}
