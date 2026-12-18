import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { signalMaterial, tapeTextures, type TapeTextures } from './arena-props'
import { wobbleSeconds } from './arena-breakables'
import { flyingTapeSeconds, rawWood, rubbleFadeSeconds, tapeFloor } from './arena-signal'
import { impacts, type Impact } from './impact-events'
import { PopField, popLayout, popSites, postClear, tierHeight, type PopLayout, type PopRacer, type PopUnit } from './piece-pop'
import type { ArtContext, PieceArt, PieceSpec } from './set-piece'
import type { SceneState } from './replay'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

// The pop kit's base meshes in plain festival timber and canvas: the barn
// or tent frame round the doors, the frame the cake's upper tiers hang
// from, the screens' posts and the skittles' stand. Track costumes dress
// them in their own files. Each piece is one draw in the tape's signal
// program from src/arena-props.ts, so the tape, its crack mark and its
// unlit floor are the crate town's own: the timber and canvas, the taped
// units, their shards and the restock outlines share one buffer, and an
// outline stands only while its row restocks.

const timber = 0xa8673a, plank = 0xc58a52, dark = 0x6e3f24, canvas = 0xeee3c8, rope = 0x5a4632
const cream = 0xfff3e0, pink = 0xff9ec4, coral = 0xff3c20, flame = 0xffe9c2
// The restock outline is white, never yellow, so anything yellow on the
// road still bursts (Karmageddon guard G1).
const outlineWhite = 0xf4f7fa
// Posts and walls reach this far below the road, so a falling verge never
// shows a foot.
const footing = -3
// Metres per timber cut along the road for the walls, eaves and roof.
const bay = 4
// The doors' eaves and ridge, the screens' bar and the cake's frame.
const eave = 6.4, ridge = 9.4, screenBar = 6.2, cakeFrame = 12.6
// Loudness of one pop by what burst (the decision's crash at 0.3-0.6) and
// the most several units bursting under one car at once may add up to.
const loudness: Readonly<Record<PopUnit['kind'], number>> = {leaf: .6, tier: .6, bale: .4, pin: .35}
const loudest = .6
// Shards: seconds they fly bright, then shrink away, so nothing taped is
// left on the road (rubble loses its tape, A3). A shard that lands starts
// to shrink at once.
const flightSeconds = flyingTapeSeconds - rubbleFadeSeconds
// The largest a shard is across: small enough that one in the lane never
// hides the car in front of the chase camera.
const shardMost = .72
// Shards leave ahead of the car that burst them, faster than it drives, and
// outward from its line, so none stays in its lane or comes back past it.
const throwAhead = 1.12, throwOutward = 7, skid = .92
// A restocked unit springs up over this long; a rival driving through a
// unit it leaves standing wobbles it this long, this far.
const springSeconds = .35
const wobbleTilt = .14

const up = new T.Vector3(0, 1, 0)

// The raw wood of the tape atlas (src/arena-signal.ts) shows in the
// margins of every tape face. Timber, canvas and paint pin their texture
// coordinate to that margin and tint it by vertex colour, so the whole
// piece is one draw in the tape's program. A pinned coordinate has no
// derivative, so every distance samples the full-size texel.
const margin = [.5, .06] as const
const base = new T.Color(rawWood)

// Boxes, prisms and cylinders merged into one buffer: position, normal,
// texture coordinate, colour and the signal the tape program reads (x
// lights a vertex white, y rims it; z is left at 0).
class Shapes {
  readonly list: T.BufferGeometry[] = []
  vertices = 0
  indices = 0

  private push(g: T.BufferGeometry, hex: number | undefined, glow: number, uv?: Float32Array) {
    if (!g.index) g.setIndex(Array.from({length: g.getAttribute('position').count}, (_, i) => i))
    const count = g.getAttribute('position').count, normal = g.getAttribute('normal')
    const colours = new Float32Array(count * 3), signal = new Float32Array(count * 3)
    // The tint divides out the raw wood it multiplies, unclamped, so a
    // colour brighter than the wood (cream, canvas, flame) draws as itself.
    const tint = new T.Color(hex ?? 0xffffff)
    if (hex !== undefined) tint.setRGB(tint.r / base.r, tint.g / base.g, tint.b / base.b)
    for (let i = 0; i < count; i++) {
      const light = hex === undefined ? 1 : .91 + .09 * normal.getY(i)
      colours[i * 3] = tint.r * light
      colours[i * 3 + 1] = tint.g * light
      colours[i * 3 + 2] = tint.b * light
      signal[i * 3] = glow
    }
    g.setAttribute('color', new T.BufferAttribute(colours, 3))
    g.setAttribute('signal', new T.BufferAttribute(signal, 3))
    if (uv) g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    else if (hex !== undefined) {
      const pinned = new Float32Array(count * 2)
      for (let i = 0; i < count; i++) pinned.set(margin, i * 2)
      g.setAttribute('uv', new T.BufferAttribute(pinned, 2))
    }
    const at = this.vertices
    this.vertices += count
    this.indices += g.index!.count
    this.list.push(g)
    return at
  }

  // Timber, canvas or paint, placed by a matrix.
  add(hex: number, g: T.BufferGeometry, m: T.Matrix4, glow = 0) {
    return this.push(g.applyMatrix4(m), hex, glow)
  }

  box(hex: number, x: number, y: number, z: number, m: T.Matrix4, glow = 0) {
    return this.add(hex, new T.BoxGeometry(x, y, z), m, glow)
  }

  cylinder(hex: number, top: number, bottom: number, height: number, segments: number, m: T.Matrix4) {
    return this.add(hex, new T.CylinderGeometry(top, bottom, height, segments), m)
  }

  // A taped box: the whole tape face on each side, or the texture
  // coordinates given. Returns its first vertex.
  tape(m: T.Matrix4, uv?: Float32Array) {
    return this.push(new T.BoxGeometry(1, 1, 1).applyMatrix4(m), undefined, 0, uv)
  }

  merged() {
    const g = mergeGeometries(this.list)
    for (const part of this.list) part.dispose()
    this.list.length = 0
    return g
  }
}

// The road frame at a station, flattened: across the road, up, and the
// way the cars drive. Box axes are (across, up, across × up).
class Basis {
  readonly frame = makeTrackFrame()
  readonly right = new T.Vector3()
  readonly forward = new T.Vector3()
  readonly x = new T.Vector3()
  readonly z = new T.Vector3()
  readonly at = new T.Vector3()

  constructor(private readonly track: Track) {}

  // Fills a matrix that places a box centred `y` metres above the road,
  // `lateral` metres right of the centreline, turned by `turn` from facing
  // along the road.
  place(station: number, lateral: number, y: number, turn: number, m: T.Matrix4, along = 0) {
    this.track.at(station, this.frame)
    this.right.copy(this.frame.right).setY(0).normalize()
    this.forward.copy(this.frame.forward).setY(0).normalize()
    this.x.copy(this.right).multiplyScalar(Math.cos(turn)).addScaledVector(this.forward, Math.sin(turn)).normalize()
    this.z.crossVectors(this.x, up)
    this.at.copy(this.frame.position).addScaledVector(this.right, lateral).addScaledVector(this.forward, along)
    this.at.y += y
    return m.makeBasis(this.x, up, this.z).setPosition(this.at)
  }
}

const m = new T.Matrix4(), n = new T.Matrix4()

// A post from below the road to `top`.
function post(shapes: Shapes, basis: Basis, station: number, lateral: number, top: number, size = .45) {
  shapes.box(timber, size, top - footing, size, basis.place(station, lateral, (top + footing) / 2, 0, m))
}

// A beam across the road at a height.
function lintel(shapes: Shapes, basis: Basis, station: number, half: number, y: number, hex = timber) {
  shapes.box(hex, 2 * half, .5, .5, basis.place(station, 0, y, 0, m))
}

// Along the road from a to b in bays, a box per bay at a lateral and height.
function along(shapes: Shapes, basis: Basis, a: number, b: number, lateral: number, y: number,
               size: (length: number) => [number, number, number], hex: number, tilt = 0) {
  const bays = Math.max(1, Math.ceil((b - a) / bay))
  for (let i = 0; i < bays; i++) {
    const s0 = a + (b - a) * i / bays, s1 = a + (b - a) * (i + 1) / bays, mid = (s0 + s1) / 2
    // Turned a quarter so the box's width runs along the road.
    basis.place(mid, lateral, y, Math.PI / 2, m)
    if (tilt) m.multiply(n.makeRotationX(tilt))
    shapes.box(hex, ...size(s1 - s0 + .05), m)
  }
}

// A gable: the triangle over a lintel, as a thin prism.
function gable(shapes: Shapes, basis: Basis, station: number, half: number) {
  const shape = new T.Shape([new T.Vector2(-half, eave), new T.Vector2(half, eave), new T.Vector2(0, ridge)])
  const g = new T.ExtrudeGeometry(shape, {depth: .3, bevelEnabled: false}).translate(0, 0, -.15)
  // The shape is drawn in the box frame's (across, up) plane.
  basis.place(station, 0, 0, 0, m)
  shapes.add(dark, g, m)
}

function doorsFrame(shapes: Shapes, basis: Basis, spec: PieceSpec, layout: PopLayout) {
  const outer = layout.half + postClear, a = spec.start + layout.entry, b = spec.start + layout.exit
  // Portals at both doors, posts every bay and a half between them.
  const posts = Math.max(2, Math.round((b - a) / (bay * 1.5)) + 1)
  for (let i = 0; i < posts; i++) {
    const s = a + (b - a) * i / (posts - 1)
    for (const side of [-1, 1]) post(shapes, basis, s, side * outer, eave)
  }
  for (const s of [a, b]) {
    lintel(shapes, basis, s, outer + .3, eave)
    gable(shapes, basis, s, outer + .3)
  }
  for (const side of [-1, 1]) {
    // Plank walls to the waist, an eave beam and the canvas roof.
    along(shapes, basis, a, b, side * outer, 1.1, length => [length, 2.2, .12], plank)
    along(shapes, basis, a, b, side * outer, eave, length => [length, .4, .4], timber)
    const slope = Math.hypot(outer + .6, ridge - eave), tilt = Math.atan2(ridge - eave, outer + .6)
    along(shapes, basis, a - .4, b + .4, side * (outer + .6) / 2, (eave + ridge) / 2, length => [length, .14, slope], canvas,
      side * tilt)
  }
  along(shapes, basis, a - .4, b + .4, 0, ridge + .1, length => [length, .35, .35], dark)
}

function tierFrame(shapes: Shapes, basis: Basis, spec: PieceSpec, layout: PopLayout) {
  const s = spec.start + layout.centre, r = layout.radius, outer = r + 1.6
  // Two posts and a beam the upper tiers hang from, clear of the drum.
  for (const side of [-1, 1]) post(shapes, basis, s, side * outer, cakeFrame, .6)
  lintel(shapes, basis, s, outer + .3, cakeFrame)
  // The middle and top tiers stand on the taped bottom tier's rim.
  const middle = tierHeight + 2.8, top = middle + 2.2
  const tiers: [number, number, number, number][] = [[r * .7, tierHeight, middle, cream], [r * .42, middle, top, pink]]
  for (const [radius, low, high, hex] of tiers) {
    shapes.cylinder(hex, radius, radius, high - low, 40, basis.place(s, 0, (low + high) / 2, 0, m))
    // A piped rim of icing round each tier's top.
    shapes.add(coral, new T.TorusGeometry(radius, .22, 6, 40).rotateX(Math.PI / 2), basis.place(s, 0, high, 0, m))
  }
  // Ropes from the beam to the middle tier, which carries the top one.
  for (const side of [-1, 1]) {
    const x = side * r * .55
    shapes.box(rope, .12, cakeFrame - middle, .12, basis.place(s, x, (cakeFrame + middle) / 2, 0, m))
  }
  // Paper candles with paper flames on the top tier.
  for (let i = 0; i < 5; i++) {
    const angle = 2 * Math.PI * i / 5, x = Math.sin(angle) * r * .25, z = Math.cos(angle) * r * .25
    shapes.cylinder(cream, .28, .28, 1.6, 10, basis.place(s, x, top + .8, 0, m, z))
    shapes.cylinder(coral, 0, .32, .8, 8, basis.place(s, x, top + 2, 0, m, z))
    shapes.cylinder(flame, 0, .16, .45, 6, basis.place(s, x, top + 1.9, 0, m, z))
  }
}

function screensFrame(shapes: Shapes, basis: Basis, spec: PieceSpec, layout: PopLayout) {
  const outer = layout.half + postClear
  for (const at of layout.screens) {
    const s = spec.start + at
    for (const side of [-1, 1]) post(shapes, basis, s, side * outer, screenBar)
    lintel(shapes, basis, s, outer + .3, screenBar)
  }
}

function pinsFrame(shapes: Shapes, basis: Basis, spec: PieceSpec, layout: PopLayout) {
  // A low timber stand beside the road, with a flag on a pole.
  const s = spec.start + layout.centre, x = layout.side * (layout.half + 4.2)
  shapes.box(plank, 4, 1.2, 7, basis.place(s, x, .6 + footing / 2, 0, m))
  shapes.box(timber, 4, .6 - footing, 7, basis.place(s, x, (.6 + footing) / 2, 0, m))
  post(shapes, basis, s, x + layout.side * 1.4, 7, .25)
  shapes.box(coral, 1.8, 1.1, .06, basis.place(s, x + layout.side * 2.4, 6.3, 0, m))
}

// The flat outline of a unit's footprint, lit white: four strips, each a
// matrix that places the unit cube. They stand only while a restock shows
// the unit's row.
function outlineStrips(basis: Basis, spec: PieceSpec, u: PopUnit) {
  const w = u.width + .3, d = u.depth + .3, step = new T.Matrix4(), size = new T.Matrix4()
  basis.place(spec.start + u.at, u.lateral, .04, u.turn, n)
  return ([[0, -d / 2, w, .2], [0, d / 2, w, .2], [-w / 2, 0, .2, d], [w / 2, 0, .2, d]] as const).map(([x, z, sx, sz]) =>
    new T.Matrix4().copy(n).multiply(step.makeTranslation(x, 0, z)).multiply(size.makeScale(sx, .05, sz)))
}

const frames = {doors: doorsFrame, tier: tierFrame, screens: screensFrame, pins: pinsFrame} as const

// A stable value in [0, 1) for a shard, so every view throws it the same.
function hash(a: number, b: number, c: number) {
  let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b) ^ Math.imul(c + 13, 0xc2b2ae35)
  h ^= h >>> 15
  h = Math.imul(h, 0x27d4eb2f)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

interface Piece {
  readonly spec: PieceSpec
  readonly mesh: T.Mesh
  // The dirty vertex range not yet handed to an upload, and the update
  // range each attribute carries until the renderer consumes it.
  low: number
  high: number
  readonly ranges: readonly {start: number, count: number}[]
}

export interface PopArt extends PieceArt {
  readonly field: PopField
  // Each piece's one draw, in card order.
  readonly meshes: readonly T.Mesh[]
  // Shards in flight, and pops sent to the impact bus since the last reset.
  flying(): number
  emitted(): number
}

// The unit cube every taped box is written from.
const cube = new T.BoxGeometry(1, 1, 1)
const cubePosition = cube.getAttribute('position').array as Float32Array
const cubeNormal = cube.getAttribute('normal').array as Float32Array
const cubeVertices = cubePosition.length / 3
const dynamic = ['position', 'normal'] as const

// A shard's texture coordinates: its two broad faces show the part of the
// unit's face it was cut from, tape only where the unit had tape there;
// its edges are plain wood.
export function shardCoordinates(ox: number, oy: number, sx: number, sy: number, width: number, height: number) {
  const uv = new Float32Array(cubeVertices * 2)
  for (let v = 0; v < cubeVertices; v++) {
    const nz = cubeNormal[v * 3 + 2]
    if (!nz) { uv.set(margin, v * 2); continue }
    const u = (ox + cubePosition[v * 3] * sx) / width + .5, w = (oy + cubePosition[v * 3 + 1] * sy) / height + .5
    uv[v * 2] = nz > 0 ? u : 1 - u
    uv[v * 2 + 1] = w
  }
  return uv
}

// The pop pieces of one course. `textures` stand in for the canvas tape
// atlas where there is no DOM (tests).
export function makePopArt(track: Track, specs: readonly PieceSpec[], _ctx: ArtContext, textures?: TapeTextures): PopArt {
  const root = new T.Group()
  root.name = 'Pop kit'
  if (!specs.length) {
    const field = new PopField(track.length, [])
    return {root, update() {}, reset() {}, field, meshes: [], flying: () => 0, emitted: () => 0}
  }
  const basis = new Basis(track)
  const layouts = specs.map(spec => popLayout(spec, track.width))
  // Rows in card order, each piece's in its layout's order.
  const rows = specs.flatMap((spec, piece) => popSites(spec, layouts[piece]).map(site => ({site, piece})))
  const field = new PopField(track.length, rows.map(r => r.site))
  // Every unit of the course in field order.
  const units = rows.flatMap(({site, piece}, row) =>
    site.units.map(({index}) => ({unit: layouts[piece].units[index], spec: specs[piece], piece, row})))

  const tex = textures ?? (typeof document === 'undefined' ? undefined : tapeTextures())
  const material = signalMaterial(new T.MeshStandardMaterial({
    vertexColors: true, map: tex?.wood ?? null, emissiveMap: tex?.floor ?? null,
    emissive: tex ? new T.Color(tapeFloor, tapeFloor, tapeFloor) : new T.Color(0), roughness: .8,
  }))

  // Each unit's placement (without its size), resting matrix and centre,
  // the axes its shards fly on and the road's rise ahead of it.
  const rest = units.map(({unit, spec}) => {
    const station = spec.start + unit.at
    const place = basis.place(station, unit.lateral, unit.base + unit.height / 2, unit.turn, new T.Matrix4())
    const centre = new T.Vector3().setFromMatrixPosition(place)
    const x = basis.x.clone(), forward = basis.forward.clone(), right = basis.right.clone()
    const matrix = place.clone().multiply(n.makeScale(unit.width, unit.height, unit.depth))
    const here = basis.frame.position.y
    track.at(station + 40, basis.frame)
    return {place, matrix, centre, x, forward, right, rise: (basis.frame.position.y - here) / 40}
  })

  // Shard state: owner unit, first vertex, size, offset on the face,
  // position, velocity, angles, spin, metres travelled and age (negative
  // when resting).
  const shardTotal = units.reduce((sum, {unit}) => sum + unit.shards, 0)
  const owner = new Int32Array(shardTotal), firstShard = new Int32Array(units.length + 1)
  const size = new Float32Array(shardTotal * 3), offset = new Float32Array(shardTotal * 2)
  const pos = new Float32Array(shardTotal * 3), vel = new Float32Array(shardTotal * 3)
  const angle = new Float32Array(shardTotal * 3), spin = new Float32Array(shardTotal * 3)
  const age = new Float32Array(shardTotal).fill(-1), floor = new Float32Array(shardTotal), travel = new Float32Array(shardTotal)
  const unitVertex = new Int32Array(units.length), shardVertex = new Int32Array(shardTotal), outlineVertex = new Int32Array(units.length)
  const coordinates: Float32Array[] = []
  let k = 0
  units.forEach(({unit}, i) => {
    firstShard[i] = k
    // Small pieces spread over the unit's face in a grid of cells.
    const columns = Math.max(1, Math.round(unit.width / .8)), cells = Math.ceil(unit.shards / columns)
    const cellWidth = unit.width / columns, cellHeight = unit.height / cells
    for (let q = 0; q < unit.shards; q++, k++) {
      owner[k] = i
      const c = q % columns, r = Math.floor(q / columns)
      const sx = Math.min(shardMost, cellWidth * .9) * (.75 + .25 * hash(i, q, 1))
      const sy = Math.min(shardMost, cellHeight * .9) * (.75 + .25 * hash(i, q, 2))
      size[k * 3] = sx
      size[k * 3 + 1] = sy
      size[k * 3 + 2] = unit.kind === 'leaf' || unit.kind === 'tier' ? Math.max(.06, unit.depth * .4) : Math.min(shardMost, unit.depth * .5)
      const ox = ((c + .5) / columns - .5) * unit.width + (hash(i, q, 3) - .5) * (cellWidth - sx)
      const oy = ((r + .5) / cells - .5) * unit.height + (hash(i, q, 4) - .5) * (cellHeight - sy)
      offset[k * 2] = ox
      offset[k * 2 + 1] = oy
      coordinates[k] = shardCoordinates(ox, oy, sx, sy, unit.width, unit.height)
    }
  })
  firstShard[units.length] = k

  // A unit or shard out of sight: its box collapsed onto the unit's centre.
  const hidden = new T.Matrix4()
  const collapsed = (i: number) => hidden.makeScale(0, 0, 0).setPosition(rest[i].centre)
  const strips = units.map(({unit, spec}) => outlineStrips(basis, spec, unit))
  const pieces: Piece[] = specs.map((spec, piece) => {
    const shapes = new Shapes()
    frames[layouts[piece].style](shapes, basis, spec, layouts[piece])
    for (let i = 0; i < units.length; i++) if (units[i].piece === piece) {
      unitVertex[i] = shapes.tape(rest[i].matrix)
      for (let q = firstShard[i]; q < firstShard[i + 1]; q++) shardVertex[q] = shapes.tape(collapsed(i), coordinates[q])
      outlineVertex[i] = shapes.box(outlineWhite, 1, 1, 1, collapsed(i), 1)
      for (let e = 1; e < strips[i].length; e++) shapes.box(outlineWhite, 1, 1, 1, collapsed(i), 1)
    }
    const geometry = shapes.merged()
    for (const name of dynamic) (geometry.getAttribute(name) as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    // Shards fly beyond the piece's own bounds: the sphere has room for
    // them, and the director culls the piece by distance.
    geometry.computeBoundingSphere()
    geometry.boundingSphere!.radius += 40
    const mesh = new T.Mesh(geometry, material)
    mesh.name = 'Pop · ' + spec.id
    mesh.userData.piece = spec.id
    mesh.receiveShadow = true
    root.add(mesh)
    return {spec, mesh, low: Infinity, high: -1, ranges: dynamic.map(() => ({start: 0, count: 0}))}
  })
  coordinates.length = 0

  const spring = new Float32Array(units.length).fill(-1), wobble = new Float32Array(units.length).fill(-1)
  const outlined = new Uint8Array(rows.length)
  // Racers known to be human-driven: the stepping view's player and any
  // other view's player (a split screen's second seat).
  let humans = new Uint8Array(16), stepped: readonly PopRacer[] = []
  const position = new T.Vector3(), scale = new T.Vector3(), quaternion = new T.Quaternion(), euler = new T.Euler()
  const v = new T.Vector3(), normal = new T.Matrix3(), lift = new T.Matrix4(), tilt = new T.Matrix4()
  const event: Partial<Impact> & Pick<Impact, 'kind' | 'intensity'> = {kind: 'crash', intensity: 0, x: 0, y: 0, z: 0, cause: 'fence'}
  let inFlight = 0, emitted = 0, clock = -Infinity, generation = 0, motion = true

  // Writes the unit cube, placed by a matrix, over a box's vertices.
  function writeBox(piece: number, first: number, matrix: T.Matrix4) {
    const p = pieces[piece], geometry = p.mesh.geometry
    const ps = (geometry.getAttribute('position') as T.BufferAttribute).array as Float32Array
    const ns = (geometry.getAttribute('normal') as T.BufferAttribute).array as Float32Array
    normal.setFromMatrix4(matrix)
    for (let i = 0; i < cubeVertices; i++) {
      v.fromArray(cubePosition, i * 3).applyMatrix4(matrix).toArray(ps, (first + i) * 3)
      v.fromArray(cubeNormal, i * 3).applyMatrix3(normal)
      // A collapsed box keeps its last normals.
      if (v.lengthSq() > 1e-12) v.normalize().toArray(ns, (first + i) * 3)
    }
    p.low = Math.min(p.low, first)
    p.high = Math.max(p.high, first + cubeVertices)
  }

  function showUnit(i: number, grow = 1) {
    if (grow >= 1) return writeBox(units[i].piece, unitVertex[i], rest[i].matrix)
    // Springs up from the outline with a small overshoot.
    const s = grow < .7 ? grow / .7 * 1.12 : 1.12 - .12 * (grow - .7) / .3
    writeBox(units[i].piece, unitVertex[i], m.copy(rest[i].matrix).multiply(n.makeScale(1, Math.max(.02, s), 1)))
  }

  // A unit rocks about its foot, along the road, and settles.
  function wobbleUnit(i: number, t: number) {
    const {unit} = units[i], half = unit.height / 2
    const swing = wobbleTilt * Math.sin(t / wobbleSeconds * Math.PI * 3) * (1 - t / wobbleSeconds)
    m.copy(rest[i].place).multiply(lift.makeTranslation(0, -half, 0)).multiply(tilt.makeRotationX(swing))
      .multiply(lift.makeTranslation(0, half, 0)).multiply(n.makeScale(unit.width, unit.height, unit.depth))
    writeBox(units[i].piece, unitVertex[i], m)
  }

  function showOutline(i: number, show: boolean) {
    const list = strips[i]
    for (let e = 0; e < list.length; e++)
      writeBox(units[i].piece, outlineVertex[i] + e * cubeVertices, show ? list[e] : collapsed(i))
  }

  function launch(i: number, racer: PopRacer) {
    const {unit} = units[i], {centre, x, forward, right} = rest[i]
    const ahead = Math.max(0, racer.speed) * throwAhead + 3, seed = 8 * generation, turn = Math.cos(unit.turn)
    for (let q = firstShard[i]; q < firstShard[i + 1]; q++) {
      const ox = offset[q * 2], oy = offset[q * 2 + 1]
      pos[q * 3] = centre.x + x.x * ox
      pos[q * 3 + 1] = centre.y + oy
      pos[q * 3 + 2] = centre.z + x.z * ox
      floor[q] = centre.y - unit.height / 2 - unit.base + size[q * 3 + 1] / 2
      travel[q] = 0
      // Away from the line of the car that burst it, a coin toss on it.
      const across = unit.lateral + ox * turn - racer.lateral
      const away = Math.abs(across) > .05 ? Math.sign(across) : hash(i, q, seed) < .5 ? -1 : 1
      const out = away * throwOutward * (1 + hash(i, q, seed + 1)), on = ahead * (1 + .22 * hash(i, q, seed + 2))
      vel[q * 3] = forward.x * on + right.x * out
      vel[q * 3 + 1] = 2.5 + 4 * hash(i, q, seed + 3)
      vel[q * 3 + 2] = forward.z * on + right.z * out
      angle[q * 3] = angle[q * 3 + 2] = 0
      angle[q * 3 + 1] = Math.atan2(-x.z, x.x)
      // The Motion setting stills the tumble; the throw is the same.
      for (let c = 0; c < 3; c++) spin[q * 3 + c] = motion ? (hash(i, q, seed + 4 + c) - .5) * 16 : 0
      if (age[q] < 0) inFlight++
      age[q] = 0
    }
  }

  function fly(dt: number) {
    if (!inFlight) return
    for (let q = 0; q < shardTotal; q++) {
      if (age[q] < 0) continue
      age[q] += dt
      const i = owner[q], piece = units[i].piece
      if (age[q] >= flightSeconds + rubbleFadeSeconds) {
        age[q] = -1
        inFlight--
        writeBox(piece, shardVertex[q], collapsed(i))
        continue
      }
      // Paper flutters down; hay and cardboard drop.
      const kind = units[i].unit.kind, paper = kind === 'leaf' || kind === 'tier'
      vel[q * 3 + 1] -= (paper ? 9 : 17) * dt
      for (let c = 0; c < 3; c++) {
        pos[q * 3 + c] += vel[q * 3 + c] * dt
        angle[q * 3 + c] += spin[q * 3 + c] * dt
      }
      travel[q] += Math.hypot(vel[q * 3], vel[q * 3 + 2]) * dt
      // The road under a shard rises or falls as it did ahead of its unit.
      const ground = floor[q] + rest[i].rise * travel[q]
      if (pos[q * 3 + 1] < ground) {
        // A landed shard skids on, still faster than the car behind it, and
        // shrinks away at once.
        pos[q * 3 + 1] = ground
        vel[q * 3 + 1] = 0
        if (age[q] < flightSeconds) {
          vel[q * 3] *= skid
          vel[q * 3 + 2] *= skid
          for (let c = 0; c < 3; c++) spin[q * 3 + c] *= .5
          age[q] = flightSeconds
        }
      }
      const shrink = age[q] <= flightSeconds ? 1 : 1 - (age[q] - flightSeconds) / rubbleFadeSeconds
      position.set(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2])
      quaternion.setFromEuler(euler.set(angle[q * 3], angle[q * 3 + 1], angle[q * 3 + 2]))
      scale.set(size[q * 3] * shrink, size[q * 3 + 1] * shrink, size[q * 3 + 2] * shrink)
      writeBox(piece, shardVertex[q], m.compose(position, quaternion, scale))
    }
  }

  // One impacts.emit per pop: the units one car bursts on one piece in one
  // step sound, shake and spray as one event at their middle. Paper, cake
  // and cardboard throw timber dust, never steel sparks; a bale throws straw.
  function emit(from: number, to: number) {
    const {events} = field
    let intensity = 0, x = 0, y = 0, z = 0, bales = true
    for (let e = from; e < to; e++) {
      const i = events.unit[e], kind = units[i].unit.kind, {centre} = rest[i]
      intensity = intensity ? Math.min(loudest, Math.max(intensity, loudness[kind]) + .05) : loudness[kind]
      x += centre.x
      y += centre.y
      z += centre.z
      if (kind !== 'bale') bales = false
    }
    const parts = to - from
    event.intensity = intensity
    event.x = x / parts
    event.y = y / parts
    event.z = z / parts
    event.cause = bales ? 'bale' : 'fence'
    impacts.emit(event)
    emitted++
  }

  // Hands each piece's dirty vertices to the renderer. The renderer uploads
  // an attribute only when it draws the mesh, and then clears its ranges,
  // so a range it has not consumed yet grows to cover the new vertices too.
  function upload() {
    for (let p = 0; p < pieces.length; p++) {
      const piece = pieces[p]
      if (piece.high < 0) continue
      const geometry = piece.mesh.geometry
      for (let d = 0; d < dynamic.length; d++) {
        const attribute = geometry.getAttribute(dynamic[d]) as T.BufferAttribute, range = piece.ranges[d]
        const start = piece.low * 3, end = piece.high * 3
        if (attribute.updateRanges.length && attribute.updateRanges[0] === range) {
          const last = Math.max(range.start + range.count, end)
          range.start = Math.min(range.start, start)
          range.count = last - range.start
        } else {
          range.start = start
          range.count = end - start
          attribute.updateRanges.length = 0
          attribute.updateRanges.push(range)
        }
        attribute.needsUpdate = true
      }
      piece.low = Infinity
      piece.high = -1
    }
  }

  // Marks the human-driven racers: the player of a view that steps the race,
  // and the player of any other view, found in the stepped racers by place.
  function learn(scene: SceneState, stepping: boolean) {
    const racers = scene.racers as readonly PopRacer[], player = scene.player as PopRacer
    if (stepping) stepped = racers
    if (humans.length < stepped.length) {
      const grown = new Uint8Array(stepped.length)
      grown.set(humans)
      humans = grown
    }
    let found = false
    for (let r = 0; r < stepped.length && !found; r++) {
      const other = stepped[r]
      if (other === player || other.distance === player.distance && other.lateral === player.lateral) found = !!(humans[r] = 1)
    }
    // A view's player is its first racer, as every scene and replay lists it.
    if (stepping && !found && stepped.length) humans[0] = 1
  }

  function update(dt: number, scene: SceneState, wantMotion: boolean) {
    motion = wantMotion
    // Only a step that moves the race on can burst or restock anything; a
    // second view in split screen passes no time. A frame whose race time
    // is not new (a replay, a repaint) sends nothing to the impact bus.
    const live = scene.time > clock
    if (live) clock = scene.time
    learn(scene, dt > 0)
    if (!(dt > 0)) return
    const racers = scene.racers as readonly PopRacer[]
    const events = field.step(racers, dt, humans)
    for (let e = 0; e < events.count; e++) {
      const i = events.unit[e]
      spring[i] = wobble[i] = -1
      writeBox(units[i].piece, unitVertex[i], collapsed(i))
      launch(i, racers[events.racer[e]])
    }
    if (live) for (let e = 0; e < events.count;) {
      const piece = units[events.unit[e]].piece, racer = events.racer[e]
      let end = e + 1
      while (end < events.count && units[events.unit[end]].piece === piece && events.racer[end] === racer) end++
      emit(e, end)
      e = end
    }
    if (events.count) generation++
    // A rival leaves the unit standing: it rocks, and makes no sound.
    if (motion) for (let w = 0; w < events.wobbles; w++) {
      const i = events.wobbleUnit[w]
      if (spring[i] < 0) wobble[i] = 0
    }
    for (let r = 0; r < events.restocked; r++) {
      const row = events.sites[r]
      for (let i = 0; i < units.length; i++) if (units[i].row === row) {
        spring[i] = motion ? 0 : -1
        wobble[i] = -1
        showUnit(i, motion ? 0 : 1)
      }
    }
    for (let i = 0; i < units.length; i++) {
      if (spring[i] >= 0) {
        spring[i] += dt
        if (spring[i] >= springSeconds) spring[i] = -1
        showUnit(i, spring[i] < 0 ? 1 : spring[i] / springSeconds)
      } else if (wobble[i] >= 0) {
        wobble[i] += dt
        if (wobble[i] >= wobbleSeconds || !motion) {
          wobble[i] = -1
          if (field.standing[i]) showUnit(i)
        } else wobbleUnit(i, wobble[i])
      }
    }
    // An outline stands while its row restocks.
    for (let row = 0; row < rows.length; row++) {
      const show = field.outline[row] >= 0 ? 1 : 0
      if (show === outlined[row]) continue
      outlined[row] = show
      for (let i = field.unitIndex(row); i < field.unitIndex(row + 1); i++) showOutline(i, !!show)
    }
    fly(dt)
    upload()
  }

  function reset() {
    field.reset()
    for (let i = 0; i < units.length; i++) {
      showUnit(i)
      showOutline(i, false)
    }
    for (let q = 0; q < shardTotal; q++) writeBox(units[owner[q]].piece, shardVertex[q], collapsed(owner[q]))
    age.fill(-1)
    spring.fill(-1)
    wobble.fill(-1)
    outlined.fill(0)
    humans.fill(0)
    stepped = []
    inFlight = emitted = generation = 0
    clock = -Infinity
    upload()
  }
  reset()

  return {root, update, reset, field, meshes: pieces.map(p => p.mesh), flying: () => inFlight, emitted: () => emitted}
}
