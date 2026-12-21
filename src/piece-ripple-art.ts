import { fastNormals } from './fast-normals'
import * as T from 'three'
import { coral, ink, sea, snow } from './race-festival-kit'
import { Parts } from './story-machinery-parts'
import { makeTrackFrame } from './tracks'
import { bridgeFoot, type RippleBridge, type RippleLayout, type RippleProfile, type SurfacePoint } from './piece-ripple'
import type { ArtContext, PieceArt, PieceSpec } from './set-piece'
import type { SceneState } from './replay'
import type { Track } from './types'

// The ripple kind's base meshes in plain festival timber and canvas. Every
// driving surface is built from the kind's own surface function, so the
// wheels meet the drawn timber wherever the pose puts them. Parts that move
// (a hump that puffs up, a plank that falls, a seesaw arm, a bellows pleat,
// a raft plank, a plank of light) take their driven shape whenever a car is
// on them or about to be, and their idle shape only where no car is near.
// Each piece is one timber draw and one bulb draw; a lap-two variant swaps
// both.

export interface RippleReader {
  layout(spec: PieceSpec, lap: number): RippleLayout
  surface(spec: PieceSpec, lap: number, s: number, out?: SurfacePoint): SurfacePoint
}

// Per piece at its heaviest, as test/piece-ripple.test.ts measures them at
// the largest sizes the rules allow. Both draws use the plain vertex-colour
// standard program the air kind already counts.
export const rippleBudgets: Readonly<Record<RippleProfile, { readonly draws: number, readonly triangles: number, readonly programs: number }>> = {
  humps: {draws: 2, triangles: 3700, programs: 0},
  deck: {draws: 2, triangles: 12700, programs: 0},
}

// The Bridge of Light's outline: the bulbs' own warm white.
const outline = 0xfff1c8
const timber = 0xa8673a, plank = 0xc58a52, dark = 0x6e3f24, rubber = 0x2b3038, straw = 0xe2bf66, stone = 0x8d9096
// Posts run this far below the road so a dip in the verge never shows a foot.
const footing = -8
// Metres per cut along the road in a surface that follows the lift; a
// level box is cut every four metres so it still follows the bend.
const step = 1

type Rise = (s: number) => number
type Move = (x: number, y: number, s: number) => readonly [number, number, number]

// How near a car brings a moving part to its driven shape: fully from
// `lead` metres before it to `trail` metres past it, relaxing over `soft`
// metres beyond. Every lead and trail covers a car's wheelbase.
interface Reach { readonly lead: number, readonly trail: number, readonly soft: number }
export const reaches = {
  // A hump or raft plank dishes under the wheels and springs back.
  dish: {lead: 3, trail: 3, soft: 8},
  // The seesaw's far arm tips before the car reaches the pivot.
  tip: {lead: 18, trail: 3, soft: 10},
  // The bellows stand open before a coming car is 60 m from the near bank,
  // stay open while any car is on them, and close behind the last one.
  bellows: {lead: 60, trail: 8, soft: 40},
  // Planks of light appear three car lengths ahead and fade behind.
  light: {lead: 13, trail: 4, soft: 8},
  // Planks fall two car lengths behind the last car, and the whole deck
  // stands again before the next car is within sight of its near end.
  tumble: {lead: 420, trail: 10, soft: 30},
} as const satisfies Record<string, Reach>
interface Segment {
  readonly s0: number
  readonly s1: number
  // Where a coming car's distance is measured to, when not the segment.
  readonly from: number
  readonly reach: Reach
  readonly idle: Move
  // Share of the way from idle to driven for a nearness f.
  readonly ease: (f: number) => number
}
// Share of its length a folded bellows keeps on the near bank.
const fold = .09
const smooth = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
const falling = (f: number) => 1 - (1 - f) ** 2

// Parts that remember which moving segment each shape belongs to.
class Kit extends Parts {
  readonly runs: { count: number, segment: number }[] = []
  segment = -1
  override add(hex: number, g: T.BufferGeometry) {
    super.add(hex, g)
    this.runs.push({count: g.attributes.position.count, segment: this.segment})
  }
}

// A box along the road from s0 to s1 metres, x0 to x1 across, y0 to y1 up,
// cut along the road so its top follows the rise. With a base its bottom
// stays at that height; without one the whole box follows.
function slab(p: Kit, hex: number, s0: number, s1: number, x0: number, x1: number, y0: number, y1: number, rise?: Rise, base?: number) {
  const steps = Math.max(1, Math.ceil((s1 - s0) / (rise ? step : 4)))
  const g = new T.BoxGeometry(x1 - x0, y1 - y0, s1 - s0, 1, 1, steps).translate((x0 + x1) / 2, (y0 + y1) / 2, -(s0 + s1) / 2)
  if (rise) {
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const top = pos.getY(i) > (y0 + y1) / 2
      pos.setY(i, base !== undefined && !top ? base : pos.getY(i) + rise(-pos.getZ(i)))
    }
  }
  p.add(hex, g)
}
function post(p: Kit, hex: number, x: number, s: number, bottom: number, top: number, width = .36) {
  p.box(hex, [width, top - bottom, width], [x, (top + bottom) / 2, -s])
}
function bulb(p: Kit, glow: Kit, x: number, y: number, s: number) {
  glow.box(0xfff1c8, [.34, .34, .34], [x, y, -s])
  p.box(ink, [.1, .4, .1], [x, y - .35, -s])
}

// Tall flag posts on both verges where the piece begins, so it reads
// from 90 m before the car reaches it.
function markers(p: Kit, glow: Kit, half: number, s: number) {
  for (const side of [-1, 1]) {
    const x = side * (half + 1.4)
    post(p, dark, x, s, footing, 5, .45)
    // The flag faces the coming car, hung outboard of the post.
    for (let i = 0; i < 3; i++) p.box(i % 2 ? snow : coral, [1.8, .7, .12], [x + side * 1.12, 4.4 - i * .7, -s])
    bulb(p, glow, x, 5.35, s)
  }
}

// Rails on both edges of a deck from a to b: posts every four metres and a
// top rail, all following the deck. Bulbs on every other post.
function rails(p: Kit, glow: Kit, half: number, a: number, b: number, rise: Rise, hex = timber, bulbs = true) {
  for (const side of [-1, 1]) {
    const x = side * (half + .2)
    let n = 0
    for (let s = a + 1; s < b - .5; s += 4, n++) {
      post(p, dark, x, s, rise(s) - .35, rise(s) + 1.1, .22)
      if (bulbs && n % 2) bulb(p, glow, x, rise(s) + 1.5, s)
    }
    slab(p, hex, a + .5, b - .5, x - .12, x + .12, .95, 1.15, rise)
  }
}

// Timber trestles under a deck where it stands high enough to need them.
function trestles(p: Kit, half: number, a: number, b: number, rise: Rise, every: number) {
  for (let s = a + every / 2; s < b; s += every) {
    const top = rise(s) - .32
    if (top < .5) continue
    for (const x of [-half + .4, 0, half - .4]) post(p, dark, x, s, footing, top)
    p.box(timber, [2 * half - .4, .3, .45], [0, top - .15, -s])
  }
}

interface Build {
  readonly track: Track
  readonly spec: PieceSpec
  readonly lap: number
  readonly read: RippleReader
  readonly half: number
  readonly p: Kit
  readonly glow: Kit
  readonly segments: Segment[]
  readonly rise: Rise
}
function segment(b: Build, s0: number, s1: number, reach: Reach, idle: Move, ease = smooth, from = s0) {
  b.segments.push({s0, s1, from, reach, idle, ease})
  b.p.segment = b.glow.segment = b.segments.length - 1
}
function still(b: Build) { b.p.segment = b.glow.segment = -1 }

function humps(b: Build) {
  const {p, glow, half, rise} = b, {humps, hump} = b.read.layout(b.spec, b.lap)
  const from = humps[0][0] - 2, to = humps[humps.length - 1][1] + 2
  // Low straw bolsters along both verges, so the humps read from the side.
  for (const side of [-1, 1]) {
    const [x0, x1] = side < 0 ? [-half - 1.4, -half - .1] : [half + .1, half + 1.4]
    slab(p, straw, from, to, x0, x1, footing, .9)
    for (let s = from + 5; s < to; s += 10) bulb(p, glow, side * (half + .75), 1.35, s)
  }
  humps.forEach(([a, c], i) => {
    // At rest a hump stands a quarter taller; under a car it is the surface.
    segment(b, a, c, reaches.dish, (x, y, s) => [x, y * 1.25, s])
    slab(p, i % 2 ? sea : coral, a, c, -half, half, -.3, 0, rise, -.3)
    const mid = (a + c) / 2
    slab(p, snow, mid - 1.2, mid + 1.2, -half, half, 0, .03, rise)
    still(b)
  })
}

function bridgeRise(bridge: RippleBridge, s: number) {
  const {a, b, ramp} = bridge
  return s > a + ramp && s < b - ramp ? Math.sin(Math.PI * (s - a - ramp) / (b - a - 2 * ramp)) ** 2 : 0
}

function deck(b: Build) {
  const {p, glow, half, rise, spec} = b, {bridges, style} = b.read.layout(spec, b.lap)
  for (const bridge of bridges) {
    // Driving surfaces run from foot to foot of the smoothed surface.
    const {shape, pivot, kicker} = bridge, foot = bridgeFoot(bridge), a = bridge.a - foot, end = bridge.b + foot
    if (style === 'light') {
      // Only an outline glows until a car is near: both deck edges and both
      // rails, bank to bank, thick and bright enough to read from 90 m.
      // Planks of light grow under each car.
      for (const side of [-1, 1]) {
        slab(glow, outline, a, end, side > 0 ? half - .35 : -half, side > 0 ? half : -half + .35, -.1, .25, rise)
        slab(glow, outline, a, end, side * (half + .2) - .17, side * (half + .2) + .17, .9, 1.25, rise)
        for (let s = a + 1; s < end; s += 7) post(glow, outline, side * (half + .2), s, rise(s), rise(s) + 1, .16)
        for (const s of [a, end]) {
          post(p, dark, side * (half + .9), s, footing, 1.8, .4)
          bulb(p, glow, side * (half + .9), 2.15, s)
        }
      }
      let i = 0
      for (let s = a; s < end - .2; s += 1.6, i++) {
        const s1 = Math.min(end, s + 1.6), cs = (s + s1) / 2, cy = rise(cs) - .15
        segment(b, s, s1, reaches.light, () => [0, cy, cs])
        slab(glow, i % 2 ? 0xbff6f8 : 0xe8fdff, s, s1, -half, half, -.3, 0, rise)
        still(b)
      }
      continue
    }
    if (shape === 'arch') {
      for (let s = a; s < end; s += 3) slab(p, (s - a) % 6 < 3 ? plank : timber, s, Math.min(end, s + 3), -half, half, -.35, 0, rise)
      rails(p, glow, half, a, end, rise)
      trestles(p, half, a, end, rise, 6)
      continue
    }
    if (shape === 'tent') {
      // The near arm rises to the pivot. The far arm lies down to the far
      // bank under a car and springs up in line with the near arm between
      // cars, the seesaw's other end in the air.
      const p0 = pivot!, top = rise(p0), up = (s: number) => 2 * top - rise(2 * p0 - s)
      slab(p, plank, a, p0, -half, half, -.35, 0, rise)
      for (const side of [-1, 1]) slab(p, ink, a, p0, side * half * .34 - .1, side * half * .34 + .1, 0, .02, rise)
      rails(p, glow, half, a, p0, rise)
      p.box(dark, [2 * half + .8, top - .35 - footing, 1.4], [0, (top - .35 + footing) / 2, -p0])
      p.add(coral, new T.CylinderGeometry(.5, .5, 2 * half + 1.2, 16).rotateZ(Math.PI / 2).translate(0, top - .9, -p0))
      segment(b, p0, end, reaches.tip, (x, y, s) => [x, y + up(s) - rise(s), s])
      slab(p, plank, p0, end, -half, half, -.35, 0, rise)
      for (const side of [-1, 1]) slab(p, ink, p0, end, side * half * .34 - .1, side * half * .34 + .1, 0, .02, rise)
      rails(p, glow, half, p0, end, rise)
      still(b)
      // The far bank's landing pad.
      slab(p, straw, end - 1, Math.min(spec.span, end + 3), -half, half, -.3, .02)
      continue
    }
    if (style === 'raft') {
      const dip = bridge.dip ?? 0
      for (let s = a; s < end - .2; s += 1.5) {
        const s1 = Math.min(end, s + 1.5)
        segment(b, s, s1, reaches.dish, (x, y, z) => [x, y + dip * bridgeRise(bridge, z), z])
        slab(p, (s - a) % 3 < 1.5 ? plank : timber, s, s1, -half, half, -.3, 0, rise)
        still(b)
      }
      for (let s = a + bridge.ramp + 1.5; s < end - bridge.ramp - 1; s += 3)
        p.add(rubber, new T.CylinderGeometry(.35, .35, 2 * half - .6, 12).rotateZ(Math.PI / 2).translate(0, -.42, -s))
      for (const side of [-1, 1]) {
        slab(p, rubber, a + 1, end - 1, side > 0 ? half : -half - .5, side > 0 ? half + .5 : -half, bridge.height - .3, bridge.height + .5)
        for (let s = a + 4; s < end - 2; s += 8) bulb(p, glow, side * (half + .25), bridge.height + .9, s)
      }
      continue
    }
    if (style === 'accordion') {
      // Bellows pleats, red and cream. Between cars they stand folded up on
      // the near bank, a tall striped stack a child sees from 90 m; a coming
      // car stretches the whole bridge across as one before it is 60 m from
      // the bank, and it squeezes shut behind the last car.
      for (const side of [-1, 1]) for (const s of [a, end]) {
        post(p, dark, side * (half + .6), s, footing, rise(s) + 3, .6)
        bulb(p, glow, side * (half + .6), rise(s) + 3.4, s)
      }
      // Folded, the pleats stand taller and zigzag, red over cream.
      segment(b, a, end, reaches.bellows, (x, y, z) => {
        const folded = a + (z - a) * fold, zig = Math.floor((z - a) / 2.5) % 2 ? 1.6 : .4
        return [x, (y - rise(z)) * 1.8 + zig + rise(folded), folded]
      })
      let i = 0
      for (let s = a; s < end - .2; s += 2.5, i++) {
        const s1 = Math.min(end, s + 2.5), hex = i % 2 ? snow : coral
        slab(p, hex, s, s1, -half, half, -.3, 0, rise)
        for (const side of [-1, 1]) slab(p, i % 2 ? coral : snow, s, s1, side * (half + .05) - .12, side * (half + .05) + .12, -.9, 1.3, rise)
      }
      still(b)
      continue
    }
    // The tumbledown bridge: stone piers, rope rails on posts, and planks
    // that fall into the gorge once the last car is past.
    for (let s = a; s <= end; s += Math.max(8, (end - a) / Math.round((end - a) / 16))) {
      const top = rise(s) - .32
      p.box(stone, [2 * half + 1, Math.max(.4, top - footing), 1.6], [0, (Math.max(top, footing + .4) + footing) / 2, -s])
      for (const side of [-1, 1]) {
        post(p, dark, side * (half + .2), s, top, rise(s) + 1.3, .26)
        bulb(p, glow, side * (half + .2), rise(s) + 1.7, s)
      }
    }
    for (const side of [-1, 1]) slab(p, ink, a, end, side * (half + .2) - .05, side * (half + .2) + .05, 1.05, 1.15, rise)
    // Lap two: the planks of the gap and of the kicker's ramps are gone;
    // the kicker starts and ends on a plank joint.
    const kick = kicker && [a + Math.floor((kicker.a - a) / 1.6) * 1.6, Math.min(end, a + Math.ceil((kicker.b - a) / 1.6) * 1.6)]
    let i = 0
    for (let s = a; s < end - .2; s += 1.6, i++) {
      const s1 = Math.min(end, s + 1.6), cs = (s + s1) / 2
      if (kick && s1 > kick[0] + .01 && s < kick[1] - .01) continue
      const turn = (i % 2 ? 1 : -1) * (.4 + .3 * (i % 3)), cy = rise(cs) - .15, c = Math.cos(turn), sn = Math.sin(turn)
      segment(b, s, s1, reaches.tumble, (x, y, z) => [x * c - (y - cy) * sn, cy + x * sn + (y - cy) * c - 26, z + (i % 2 ? 1.5 : -1.5)], falling, a)
      slab(p, (i % 2) ? plank : timber, s, s1, -half, half, -.3, 0, rise)
      still(b)
    }
    if (kick) {
      // Lap two: the middle planks are gone and an arched kicker spans the
      // gap over the white water, on the same surface the car rides.
      slab(p, coral, kick[0], kick[1], -half, half, -.3, 0, rise)
      for (let s = kick[0] + 1; s < kick[1] - 1; s += 3) slab(p, snow, s, s + 1, -half + .5, half - .5, 0, .03, rise)
    }
  }
}

function variant(track: Track, spec: PieceSpec, lap: number, read: RippleReader, half: number) {
  const p = new Kit(), glow = new Kit(), segments: Segment[] = []
  const rise: Rise = s => read.surface(spec, lap, s).lift
  const b: Build = {track, spec, lap, read, half, p, glow, segments, rise}
  markers(p, glow, half, 0)
  if (spec.profile === 'humps') humps(b)
  else deck(b)
  return {p, glow, segments}
}

// Road-space metres (x right, y up, -z along) onto the lap, in place.
function bend(array: Float32Array, track: Track, start: number) {
  const frame = makeTrackFrame()
  for (let i = 0; i < array.length; i += 3) {
    const x = array[i], {position, right} = track.at(start - array[i + 2], frame)
    array[i] = position.x + x * right.x
    array[i + 1] = position.y + array[i + 1]
    array[i + 2] = position.z + x * right.z
  }
}

interface Moving {
  readonly mesh: T.Mesh
  readonly driven: Float32Array
  readonly idle: Float32Array
  // Vertex ranges of each segment.
  readonly ranges: readonly (readonly [number, number])[][]
}

// Finish a kit into one mesh on the lap, with both shapes of every moving
// vertex kept for the per-frame blend.
function finish(kit: Kit, group: T.Group, name: string, material: T.Material, segments: readonly Segment[], track: Track, start: number): Moving {
  const runs = kit.runs.splice(0)
  const mesh = kit.finish(group, name, material)
  const position = mesh.geometry.attributes.position as T.BufferAttribute
  const road = position.array as Float32Array
  const idle = new Float32Array(road)
  const ranges: [number, number][][] = segments.map(() => [])
  let at = 0
  for (const {count, segment} of runs) {
    if (segment >= 0) {
      ranges[segment].push([at, at + count])
      const move = segments[segment].idle
      for (let v = at; v < at + count; v++) {
        const [x, y, s] = move(road[3 * v], road[3 * v + 1], -road[3 * v + 2])
        idle[3 * v] = x
        idle[3 * v + 1] = y
        idle[3 * v + 2] = -s
      }
    }
    at += count
  }
  bend(road, track, start)
  bend(idle, track, start)
  fastNormals(mesh.geometry)
  const box = new T.Box3().setFromArray(road).union(new T.Box3().setFromArray(idle))
  mesh.geometry.boundingBox = box
  mesh.geometry.boundingSphere = box.getBoundingSphere(new T.Sphere())
  return {mesh, driven: new Float32Array(road), idle, ranges}
}

export function makeRippleArt(track: Track, specs: readonly PieceSpec[], ctx: ArtContext, read: RippleReader): PieceArt {
  const root = new T.Group()
  root.name = 'Festival ripple pieces'
  const wood = new T.MeshStandardMaterial({vertexColors: true, roughness: .74, metalness: .04})
  wood.name = 'Festival timber and canvas'
  const lamps = new T.MeshStandardMaterial({vertexColors: true, roughness: .5, metalness: 0, emissive: 0xffcf8a,
    emissiveIntensity: ctx.light === 'day' ? .7 : 1.6})
  lamps.name = 'Festival bulbs'
  const half = track.width / 2 + 1.53
  const L = track.length
  interface Variant { readonly meshes: readonly Moving[], readonly segments: readonly Segment[], readonly factors: Float32Array }
  const pieces: { readonly spec: PieceSpec, readonly variants: readonly Variant[] }[] = []
  for (const spec of specs) {
    const group = new T.Group()
    group.name = 'Ripple piece · ' + spec.id
    // The director hides the piece beyond its distance by this tag.
    group.userData.piece = spec.id
    const laps = spec.lap2 ? [0, 1] : [0]
    const variants = laps.map(lap => {
      const {p, glow, segments} = variant(track, spec, lap, read, half)
      const label = spec.profile + (lap ? ' · lap two' : '')
      const meshes = [finish(p, group, label + ' · timber and canvas', wood, segments, track, spec.start),
        finish(glow, group, label + ' · bulbs', lamps, segments, track, spec.start)]
      for (const {mesh} of meshes) mesh.visible = !lap
      return {meshes, segments, factors: new Float32Array(segments.length).fill(1)}
    })
    root.add(group)
    pieces.push({spec, variants})
  }
  const wrap = (d: number) => ((d % L) + L) % L
  // Nearness of the racers to a segment: 1 when one is on it or within its
  // reach, falling to 0 over the soft metres beyond.
  const nearness = (spec: PieceSpec, seg: Segment, stations: readonly number[]) => {
    let f = 0
    for (const station of stations) {
      const x = wrap(station - spec.start)
      if (x >= seg.s0 && x <= seg.s1) return 1
      const ahead = Math.min(wrap(spec.start + seg.s0 - station), wrap(spec.start + seg.from - station)), behind = wrap(station - spec.start - seg.s1)
      const {lead, trail, soft} = seg.reach
      f = Math.max(f, 1 - smooth((ahead - lead) / soft), 1 - smooth((behind - trail) / soft))
      if (f >= 1) return 1
    }
    return f
  }
  const apply = (v: Variant, i: number, f: number) => {
    if (Math.abs(v.factors[i] - f) < 1e-4) return
    v.factors[i] = f
    const t = v.segments[i].ease(f)
    for (const {mesh, driven, idle, ranges} of v.meshes) {
      if (!ranges[i].length) continue
      const array = mesh.geometry.attributes.position.array as Float32Array
      for (const [from, to] of ranges[i]) for (let k = 3 * from; k < 3 * to; k++) array[k] = idle[k] + (driven[k] - idle[k]) * t
      mesh.geometry.attributes.position.needsUpdate = true
    }
  }
  const show = (lapTwo: boolean) => {
    for (const {variants} of pieces) variants.forEach((v, lap) => {
      const visible = lap === (lapTwo && variants.length > 1 ? 1 : 0)
      for (const {mesh} of v.meshes) mesh.visible = visible
    })
  }
  return {
    root,
    // The lap of the driver whose view is drawn picks the variant; every
    // racer's station shapes the moving parts, and so does the ghost's
    // while it is drawn, since it is posed on the same surface.
    update(_dt, scene: SceneState, motion, ghost = NaN) {
      const lapTwo = scene.player.distance >= L
      show(lapTwo)
      const stations = (scene.racers ?? [scene.player]).map(r => r.distance)
      if (Number.isFinite(ghost)) stations.push(ghost)
      for (const {spec, variants} of pieces) {
        const v = variants[lapTwo && variants.length > 1 ? 1 : 0]
        v.segments.forEach((seg, i) => apply(v, i, motion ? nearness(spec, seg, stations) : 1))
      }
    },
    reset() {
      show(false)
      for (const {variants} of pieces) for (const v of variants) v.segments.forEach((_, i) => apply(v, i, 1))
    },
  }
}
