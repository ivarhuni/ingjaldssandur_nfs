import { fastNormals } from './fast-normals'
import * as T from 'three'
import { Parts, type Point } from './story-machinery-parts'
import type { RollShape, RollState } from './piece-orbit'
import type { ArtContext, PieceSpec } from './set-piece'
import { terrainFor } from './terrain-height'
import type { Track, TrackFrame } from './types'

// The orbit kind's base mesh: plain festival timber and canvas, sized to
// read from 90 m. A track's costume dresses it in its own file. Every
// surface a wheel touches is drawn from the pose itself.
const canvas = 0xfff1d6, timber = 0xb8733c, dark = 0x6e3f20

// What the art reads of the kind's geometry.
export interface OrbitGeometry {
  rings(spec: PieceSpec, lap: number): readonly { readonly start: number, readonly end: number }[]
  // A ring's deck centre at station d of a lap, as a car at lateral 0 sees it.
  centre(track: Track, spec: PieceSpec, d: number, lap: number, frame: TrackFrame): void
  half(track: Track): number
  roll(track: Track, spec: PieceSpec, lap: number): RollShape
  state(shape: RollShape, d: number, out: RollState): RollState
}

interface Row {
  readonly forward: T.Vector3
  readonly up: T.Vector3
  at(x: number, y: number): T.Vector3
}

const deckDepth = .4, kerb = .35

// Sample a ring's deck along a span. Thickness tapers to nothing at each
// join, so the deck meets the road as the pose does.
function rows(track: Track, spec: PieceSpec, lap: number, geometry: OrbitGeometry, start: number, end: number) {
  const segments = Math.ceil((end - start) * 1.5)
  return Array.from({length: segments + 1}, (_, i): Row => {
    const d = start + (end - start) * i / segments
    const frame = track.at(d)
    geometry.centre(track, spec, d, lap, frame)
    const {position, right, forward} = frame
    const up = right.clone().cross(forward)
    const taper = T.MathUtils.smoothstep(Math.min(d - start, end - d), 0, 6)
    return {forward, up, at: (x, y) => position.clone().addScaledVector(right, x).addScaledVector(up, y * taper)}
  })
}

// Trace the closed cross-section clockwise as seen on approach, as the
// steel deck does, so faces point out of the deck.
function band(p: Parts, list: readonly Row[], hex: number, x0: number, y0: number, x1: number, y1: number, across = 1) {
  const segments = list.length - 1
  const g = new T.PlaneGeometry(1, 1, across, segments)
  const position = g.getAttribute('position')
  for (let i = 0; i <= segments; i++) for (let k = 0; k <= across; k++) {
    const point = list[i].at(T.MathUtils.lerp(x0, x1, k / across), T.MathUtils.lerp(y0, y1, k / across))
    position.setXYZ(i * (across + 1) + k, point.x, point.y, point.z)
  }
  fastNormals(g)
  p.add(hex, g)
}

function deck(p: Parts, list: readonly Row[], half: number) {
  band(p, list, canvas, half, 0, -half, 0, 6)
  band(p, list, dark, -half, -deckDepth, half, -deckDepth, 2)
  for (const side of [-1, 1]) {
    const x = side * half, lip = x - side * .3
    const edge = (hex: number, x0: number, y0: number, x1: number, y1: number) => {
      if (side > 0) band(p, list, hex, x0, y0, x1, y1)
      else band(p, list, hex, x1, y1, x0, y0)
    }
    edge(timber, x, -deckDepth, x, kerb)
    edge(dark, x, kerb, lip, 0)
  }
}

// A trestle leg from a point to the ground beneath it.
function leg(p: Parts, ground: (x: number, z: number) => number, top: T.Vector3, size = .26) {
  const floor = ground(top.x, top.z) - .3
  if (top.y - floor < .8) return
  p.bar(timber, size, top.toArray() as Point, [top.x, floor, top.z], 6)
  p.box(dark, [size * 4, .5, size * 4], [top.x, floor + .25, top.z])
}

// Legs under a ring's climbing and falling ramps, every 7 m, where the
// deck faces up and stands clear of the ground.
function ramps(p: Parts, list: readonly Row[], ground: (x: number, z: number) => number, half: number) {
  let last = -Infinity, travelled = 0
  list.forEach((row, i) => {
    if (i) travelled += row.at(0, 0).distanceTo(list[i - 1].at(0, 0))
    if (row.up.y < .8 || travelled - last < 7) return
    const centre = row.at(0, -deckDepth)
    if (centre.y - ground(centre.x, centre.z) < 1.5) return
    last = travelled
    for (const side of [-1, 1]) leg(p, ground, row.at(side * (half - .7), -deckDepth))
  })
}

// Two tall posts under each vertical side of every ring.
function posts(p: Parts, list: readonly Row[], ground: (x: number, z: number) => number, half: number) {
  for (const sign of [1, -1]) {
    const wall = list.reduce((a, b) => sign * a.forward.y > sign * b.forward.y ? a : b)
    for (const side of [-1, 1]) leg(p, ground, wall.at(side * (half - .7), -deckDepth - .2), .42)
  }
}

const state: RollState = {height: 0, angle: 0, airborne: false}

// A kicker or landing ramp: a canvas wedge with timber skirts and a timber
// face at its lip. It starts where it rises 8 cm above the gravel.
function wedge(p: Parts, track: Track, shape: RollShape, geometry: OrbitGeometry, from: number, to: number) {
  const step = Math.sign(to - from), list: Row[] = []
  for (let d = from; step * (to - d) > -1e-9; d += step * .8) {
    const at = Math.abs(to - d) < .8 ? to : d
    const height = geometry.state(shape, at, state).height
    if (height < .08) continue
    const {position, right, forward} = track.at(at)
    const up = right.clone().cross(forward)
    // Above the top, y is metres; below it, the share of the way down.
    list.push({forward, up, at: (x, y) => position.clone().addScaledVector(right, x * step)
      .addScaledVector(up, y >= 0 ? height + y : height * (1 + y))})
    if (at === to) break
  }
  if (list.length < 2) return
  const w = shape.half
  band(p, list, canvas, w, 0, -w, 0, 4)
  band(p, list, timber, w, -1, w, 0)
  band(p, list, timber, -w, 0, -w, -1)
  const lip = list[list.length - 1]
  quad(p, dark, [lip.at(-w, 0), lip.at(w, 0), lip.at(-w, -1), lip.at(w, -1)], lip.forward.clone().multiplyScalar(step))
}

// A flat quad from its four corners, turned to face `facing`.
function quad(p: Parts, hex: number, corners: readonly T.Vector3[], facing: T.Vector3) {
  const g = new T.PlaneGeometry(1, 1)
  corners.forEach((c, i) => g.getAttribute('position').setXYZ(i, c.x, c.y, c.z))
  fastNormals(g)
  if (new T.Vector3().fromBufferAttribute(g.getAttribute('normal') as T.BufferAttribute, 0).dot(facing) < 0) {
    const index = g.getIndex()!
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i + 1)
      index.setX(i + 1, index.getX(i + 2))
      index.setX(i + 2, a)
    }
    fastNormals(g)
  }
  p.add(hex, g)
}

const road = {position: new T.Vector3(), right: new T.Vector3(), forward: new T.Vector3(), curvature: 0}
const basis = new T.Matrix4(), up = new T.Vector3(), back = new T.Vector3()

// Arches over each flight, alternating timber and canvas, standing clear
// of every lane at the top of the arc with a car upside down. Their feet
// run on below the road into the ground.
function arches(p: Parts, track: Track, shape: RollShape) {
  const reach = Math.hypot(shape.half + .8, shape.kick + shape.apex + 2 * shape.heart + 1.2), sink = .25
  for (const unit of shape.units) {
    const first = unit.start + shape.ramp, last = unit.end - shape.ramp
    const count = Math.max(3, Math.round((last - first) / 10)) + 1
    for (let i = 0; i < count; i++) {
      const d = first + (last - first) * i / (count - 1)
      track.at(d, road)
      up.crossVectors(road.right, road.forward).normalize()
      const arc = new T.TorusGeometry(reach, .45, 6, 32, Math.PI + 2 * sink).rotateZ(-sink)
      basis.makeBasis(road.right, up, back.copy(road.forward).negate())
      arc.applyMatrix4(basis).translate(road.position.x, road.position.y, road.position.z)
      p.add(i % 2 ? canvas : timber, arc)
    }
  }
}

// One still mesh per piece, all sharing one material, attached before the
// line-up. Lap two changes only the pose (a faster spin), never the
// kickers, arches or rings, so the base mesh never updates in a race.
export function makeOrbitArt(track: Track, specs: readonly PieceSpec[], _ctx: ArtContext,
                             geometry: OrbitGeometry): T.Group {
  const root = new T.Group()
  root.name = 'Orbit pieces'
  const paint = new T.MeshStandardMaterial({vertexColors: true, roughness: .84, metalness: 0})
  paint.name = 'Orbit · timber and canvas'
  const land = terrainFor(track), ground = (x: number, z: number) => land.height(x, z)
  for (const spec of specs) {
    const p = new Parts()
    if (spec.profile === 'roll') {
      const shape = geometry.roll(track, spec, 0)
      for (const {start, end} of shape.units) {
        wedge(p, track, shape, geometry, start, start + shape.ramp)
        wedge(p, track, shape, geometry, end, end - shape.ramp)
      }
      arches(p, track, shape)
    } else {
      const half = geometry.half(track)
      for (const {start, end} of geometry.rings(spec, 0)) {
        const list = rows(track, spec, 0, geometry, start, end)
        deck(p, list, half)
        ramps(p, list, ground, half)
        posts(p, list, ground, half)
      }
    }
    const mesh = p.finish(root, 'Orbit · ' + spec.id, paint)
    mesh.receiveShadow = true
  }
  return root
}
