import * as T from 'three'
import { hasTallCab } from './cars'
import { coral, ink, sea, snow } from './race-festival-kit'
import { Parts } from './story-machinery-parts'
import { makeTrackFrame } from './tracks'
import type { PiecePose, PieceSpec } from './set-piece'
import type { SceneState } from './replay'
import type { Car, Track, TrackFrame } from './types'

// What moves on an air piece for the cars driving it: the carrier each car
// rides (a wing or a parachute on a glide, a sling or a mitten on a swing),
// the pad or balloon a car is touching, the flags it streams past and the
// belt it rides. Display only: everything here reads car stations, laterals
// and race time, and nothing here is read back by the race.
//
// Carriers are one more mesh a piece, in the kind's timber material: one
// block of vertices for each car that can be on the piece, rewritten in
// place each frame (no instancing, so no new shader program). Contact
// reactions move vertex ranges of the structure mesh in place, so they add
// no draw. With Motion off every carrier stays where it carries its car,
// and nothing sways, squashes, waves or runs.

// Every racer of a local grid and the ghost.
export const riderCapacity = 13
const wool = 0xd8262f, rope = 0x3a2a1e

export interface Rider {
  distance: number
  lateral: number
  speed: number
  yaw: number
  tall: boolean
  player: boolean
  // The racer this rider stands for, the same object frame to frame.
  key: unknown
  // Whether the view draws this car. A car the view hides (the player in
  // bumper view, a LAN peer right behind the lens) still presses the pads
  // and balloons, but carries nothing drawn.
  drawn: boolean
}

const ghostKey = {}
const finite = (x: number | undefined, fallback: number) => typeof x === 'number' && Number.isFinite(x) ? x : fallback
const smooth = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)

// The cars on the course for one view, refilled each update in place. A
// racer who finished more than three seconds ago is hidden by the stage,
// so it carries nothing either. `hidden` has bit i set for each racer
// (by its index in scene.racers) the view does not draw.
export class Riders {
  readonly list: Rider[] = Array.from({length: riderCapacity}, () => ({distance: NaN, lateral: 0, speed: 0, yaw: 0, tall: false, player: false, drawn: true, key: undefined as unknown}))
  count = 0

  fill(scene: SceneState, ghost: number, ghostLateral: number, hidden = 0) {
    this.count = 0
    const racers = scene.racers
    if (racers) for (let i = 0; i < racers.length; i++) this.add(racers[i], scene, i < 31 ? !(hidden & (1 << i)) : true)
    else if (scene.player) this.add(scene.player, scene, !(hidden & 1))
    if (Number.isFinite(ghost) && this.count < riderCapacity) {
      const r = this.list[this.count++]
      r.distance = ghost
      r.lateral = finite(ghostLateral, 0)
      r.speed = 30
      r.yaw = 0
      r.tall = r.player = false
      r.drawn = true
      r.key = ghostKey
    }
  }

  private add(racer: SceneState['player'], scene: SceneState, drawn: boolean) {
    if (this.count >= riderCapacity || !racer || !Number.isFinite(racer.distance)) return
    const done = racer.finished
    if (typeof done === 'number' && typeof scene.time === 'number' && scene.time - done > 3) return
    const r = this.list[this.count++]
    r.distance = racer.distance
    r.lateral = finite(racer.lateral, 0)
    r.speed = finite(racer.speed, 0)
    r.yaw = finite(racer.yaw, 0)
    const car = (racer as { car?: Car }).car
    r.tall = !!car && hasTallCab(car)
    r.player = racer === scene.player
    r.drawn = drawn
    r.key = racer
  }
}

// Poses a car on its piece as the stage does, from the kind's pure pose.
export type AirPoser = (track: Track, spec: PieceSpec, station: number, lateral: number, speed: number, lap: number,
  frame: TrackFrame, out: PiecePose) => boolean

const pose: PiecePose = {lift: 0, pitch: 0, airborne: false, compression: 0}
const frame = makeTrackFrame()
// The posed road frame of the last riderMatrix call that returned true:
// the car's station raised by the kind's lift. Read it before the next call.
export const riderFrame: Readonly<TrackFrame> = frame
const up = new T.Vector3(), back = new T.Vector3(), basis = new T.Matrix4(), turn = new T.Matrix4()

// The car's world matrix on the piece, as src/stage.ts places the car root:
// the posed frame, the lateral offset along its right vector, yaw last.
// Returns false outside the piece.
export function riderMatrix(track: Track, spec: PieceSpec, poser: AirPoser, r: Rider, out: T.Matrix4) {
  const L = track.length, d = ((r.distance % L) + L) % L
  track.at(d, frame)
  if (!poser(track, spec, d, r.lateral, r.speed, Math.floor(r.distance / L), frame, pose)) return false
  up.crossVectors(frame.right, frame.forward).normalize()
  back.copy(frame.forward).negate()
  basis.makeBasis(frame.right, up, back)
  basis.setPosition(frame.position.x + frame.right.x * r.lateral + up.x * .013,
    frame.position.y + frame.right.y * r.lateral + up.y * .013,
    frame.position.z + frame.right.z * r.lateral + up.z * .013)
  out.multiplyMatrices(basis, turn.makeRotationY(-r.yaw))
  return true
}

// Car-space geometry (x right, y up, z towards the tail) copied into each
// car's block. Vertices of the dyed part take a lane colour on a silk piece.
interface Template {
  readonly position: Float32Array
  readonly normal: Float32Array
  readonly color: Float32Array
  readonly index: ArrayLike<number>
  readonly dyed: number
  readonly count: number
}

function template(dyed: (p: Parts) => void, rest: (p: Parts) => void): Template {
  const holder = new T.Group(), material = new T.MeshBasicMaterial()
  const parts = [dyed, rest].map(build => {
    const p = new Parts()
    build(p)
    return p.finish(holder, '', material).geometry
  })
  const count = parts.reduce((n, g) => n + g.attributes.position.count, 0)
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), color = new Float32Array(count * 3)
  const index: number[] = []
  let at = 0
  for (const g of parts) {
    position.set(g.attributes.position.array as Float32Array, at * 3)
    normal.set(g.attributes.normal.array as Float32Array, at * 3)
    color.set(g.attributes.color.array as Float32Array, at * 3)
    for (const i of g.index!.array) index.push(i + at)
    at += g.attributes.position.count
    g.dispose()
  }
  material.dispose()
  return {position, normal, color, index, dyed: parts[0].attributes.position.count, count}
}

// A canvas wing on struts over the roof, striped across, with a spar on its
// leading edge. Unfolds from the centre.
export const wingTemplate = () => template(p => {
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++)
    p.box(i % 2 ? snow : sea, [1.45, .07, 1.9], [side * (.45 + (i + .5) * 1.45), 2.38 + i * .06, .15])
}, p => {
  p.bar(ink, .07, [-4.9, 2.47, -.85], [4.9, 2.47, -.85], 6)
  for (const side of [-1, 1]) {
    p.box(coral, [.12, .8, 1.7], [side * 4.85, 2.75, .2])
    for (const z of [-.6, .8]) p.bar(ink, .05, [side * .55, 1.35, z], [side * 1.1, 2.36, z * .7], 4)
  }
})

// A striped round canopy high above the car on four lines.
export const chuteTemplate = () => template(p => {
  const gores = 8
  for (let i = 0; i < gores; i++)
    p.add(i % 2 ? snow : coral, new T.SphereGeometry(3.6, 2, 4, i * 2 * Math.PI / gores, 2 * Math.PI / gores, 0, 1.2)
      .scale(1, .62, 1).translate(0, 6.2, 0))
}, p => {
  for (const x of [-1, 1]) for (const z of [-1, 1])
    p.bar(ink, .035, [x * .7, 1.35, z * 1.1], [x * 2.4, 6.5, z * 2.4], 3)
})

// A canvas sling under the chassis, its side boards up to the doors.
export const slingTemplate = () => template(p => {
  p.box(coral, [2.7, .16, 4.9], [0, -.2, 0])
  for (let z = -2; z <= 2; z += 2) p.box(snow, [2.72, .17, .5], [0, -.2, z])
}, p => {
  for (const side of [-1, 1]) {
    p.box(ink, [.12, .7, 4.9], [side * 1.38, .1, 0])
    p.box(coral, [.16, .16, .16], [side * 1.38, .5, 0])
  }
})

// A knitted mitten cupping the car: the palm under it, the back of the hand
// on the left, the thumb on the right and a white cuff at the tail.
export const mittenTemplate = () => template(p => {
  const oval = (size: [number, number, number], at: [number, number, number]) =>
    p.add(wool, new T.SphereGeometry(1, 8, 5).scale(...size).translate(...at))
  oval([1.75, .45, 2.9], [0, -.25, 0])
  oval([.38, 1.05, 2.6], [-1.55, .35, 0])
  oval([.34, .8, .95], [1.55, .3, -.7])
}, p => {
  p.box(snow, [3.4, .6, .5], [0, -.05, 2.75])
  for (const side of [-1, 1]) p.box(ink, [.16, .16, .16], [side * 1.38, .5, 0])
})
// Where the two ropes meet a sling or mitten, in car space.
const ropeAttach = 1.38, ropeHeight = .55

// A carrier's prisms: thin square tubes between two world points, a rope
// or a trolley arm, each with its radius and colour.
export interface Prism { readonly radius: number, readonly colour: number }
export const ropePrism: Prism = {radius: .045, colour: rope}
const ropeVertices = 16
const ropeFaces: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]]
// Each face's four corners across the prism (side, across), precomputed so
// a rewrite builds no arrays: the face's normal and its two edges.
const ropeCorners = new Float32Array(32)
for (let f = 0; f < 4; f++) {
  const [nx, nz] = ropeFaces[f], [px, pz] = ropeFaces[(f + 1) % 4]
  for (let k = 0; k < 4; k++) {
    ropeCorners[8 * f + 2 * k] = k & 1 ? nx + px : nx - px
    ropeCorners[8 * f + 2 * k + 1] = k & 1 ? nz + pz : nz - pz
  }
}

export interface CarrierBlock {
  // Car-space to world; the template is scaled and turned by it.
  readonly matrix: T.Matrix4
  // World points each prism runs between, two a prism in order: for a
  // swing the left rope (attach, head), the right rope, then the trolley
  // arm along the rail's head. Ignored without prisms.
  readonly ropes: readonly T.Vector3[]
  dye?: T.Color
}

// One mesh of carrier blocks. Each update writes the active blocks and
// parks the rest on a point of the piece, where their triangles have no area.
export class Carriers {
  readonly mesh: T.Mesh
  private readonly perBlock: number
  private readonly parked: boolean[]
  private readonly dyed: boolean[]
  private readonly position: Float32Array
  private readonly normal: Float32Array
  private readonly color: Float32Array

  constructor(group: T.Group, name: string, material: T.Material, private readonly shape: Template,
              private readonly blocks: number, private readonly prisms: readonly Prism[], private readonly park: T.Vector3, reach: T.Sphere) {
    this.perBlock = shape.count + prisms.length * ropeVertices
    const vertices = this.perBlock * blocks
    this.position = new Float32Array(vertices * 3)
    this.normal = new Float32Array(vertices * 3)
    this.color = new Float32Array(vertices * 3)
    const index: number[] = []
    const tints = prisms.map(p => new T.Color(p.colour))
    for (let b = 0; b < blocks; b++) {
      const base = b * this.perBlock
      for (let i = 0; i < shape.index.length; i++) index.push(base + shape.index[i])
      for (let r = 0; r < prisms.length; r++) {
        const first = base + shape.count + r * ropeVertices
        for (let f = 0; f < 4; f++) {
          const q = first + f * 4
          index.push(q, q + 2, q + 1, q + 2, q + 3, q + 1)
        }
        for (let v = first; v < first + ropeVertices; v++) this.color.set([tints[r].r, tints[r].g, tints[r].b], v * 3)
      }
      this.color.set(shape.color, base * 3)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(this.position, 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('normal', new T.BufferAttribute(this.normal, 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('color', new T.BufferAttribute(this.color, 3).setUsage(T.DynamicDrawUsage))
    g.setIndex(index)
    g.boundingSphere = reach.clone()
    g.boundingBox = new T.Box3().setFromCenterAndSize(reach.center, new T.Vector3(1, 1, 1).multiplyScalar(2 * reach.radius))
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = name
    group.add(this.mesh)
    this.parked = new Array(blocks).fill(false)
    this.dyed = new Array(blocks).fill(false)
    for (let b = 0; b < blocks; b++) this.hide(b)
    this.flush()
  }

  get size() { return this.blocks }

  hide(b: number) {
    if (this.parked[b]) return
    this.parked[b] = true
    const {x, y, z} = this.park
    for (let v = b * this.perBlock * 3, end = v + this.perBlock * 3; v < end; v += 3) {
      this.position[v] = x
      this.position[v + 1] = y
      this.position[v + 2] = z
    }
    this.touched = true
  }

  write(b: number, block: CarrierBlock) {
    this.parked[b] = false
    const e = block.matrix.elements, s = this.shape, base = b * this.perBlock
    for (let v = 0; v < s.count; v++) {
      const i = v * 3, o = (base + v) * 3
      const x = s.position[i], y = s.position[i + 1], z = s.position[i + 2]
      this.position[o] = e[0] * x + e[4] * y + e[8] * z + e[12]
      this.position[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
      this.position[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
      const nx = s.normal[i], ny = s.normal[i + 1], nz = s.normal[i + 2]
      const wx = e[0] * nx + e[4] * ny + e[8] * nz, wy = e[1] * nx + e[5] * ny + e[9] * nz, wz = e[2] * nx + e[6] * ny + e[10] * nz
      // Math.hypot with three arguments allocates in V8; the square root does not.
      const l = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1
      this.normal[o] = wx / l
      this.normal[o + 1] = wy / l
      this.normal[o + 2] = wz / l
    }
    const dye = block.dye
    if (dye || this.dyed[b]) {
      for (let v = 0; v < s.dyed; v++) {
        const o = (base + v) * 3, light = .91 + .09 * s.normal[v * 3 + 1]
        if (dye) {
          this.color[o] = dye.r * light
          this.color[o + 1] = dye.g * light
          this.color[o + 2] = dye.b * light
        } else {
          this.color[o] = s.color[v * 3]
          this.color[o + 1] = s.color[v * 3 + 1]
          this.color[o + 2] = s.color[v * 3 + 2]
        }
      }
      this.dyed[b] = !!dye
      this.painted = true
    }
    for (let r = 0; r < this.prisms.length; r++)
      this.rope(base + s.count + r * ropeVertices, block.ropes[2 * r], block.ropes[2 * r + 1], this.prisms[r].radius)
    this.touched = true
  }

  private touched = false
  private painted = false

  // Sends this update's writes to the GPU.
  flush() {
    const g = this.mesh.geometry
    if (this.touched) {
      g.attributes.position.needsUpdate = true
      g.attributes.normal.needsUpdate = true
    }
    if (this.painted) g.attributes.color.needsUpdate = true
    this.touched = this.painted = false
  }

  private rope(first: number, a: T.Vector3, b: T.Vector3, r: number) {
    dir.subVectors(b, a)
    side.set(dir.z, 0, -dir.x)
    if (side.lengthSq() < 1e-8) side.set(1, 0, 0)
    side.normalize()
    across.crossVectors(side, dir).normalize()
    for (let f = 0; f < 4; f++) {
      const [nx, nz] = ropeFaces[f]
      for (let k = 0; k < 4; k++) {
        const cs = ropeCorners[8 * f + 2 * k], ca = ropeCorners[8 * f + 2 * k + 1]
        const end = k < 2 ? a : b
        const o = (first + f * 4 + k) * 3
        this.position[o] = end.x + r * (side.x * cs + across.x * ca)
        this.position[o + 1] = end.y + r * (side.y * cs + across.y * ca)
        this.position[o + 2] = end.z + r * (side.z * cs + across.z * ca)
        this.normal[o] = side.x * nx + across.x * nz
        this.normal[o + 1] = side.y * nx + across.y * nz
        this.normal[o + 2] = side.z * nx + across.z * nz
      }
    }
  }
}
const dir = new T.Vector3(), side = new T.Vector3(), across = new T.Vector3()

export function ropePoints(prisms: number): T.Vector3[] {
  return Array.from({length: 2 * prisms}, () => new T.Vector3())
}
export { ropeAttach, ropeHeight, smooth }

// A part of the structure that answers a car touching or passing it: a hop
// pad that springs back up, a balloon that squashes, a flag that streams.
// Vertex ranges of one structure mesh; 'at' is metres into the piece.
export interface ShapeMark {
  readonly kind: 'pad' | 'balloon' | 'flag'
  readonly from: number
  readonly to: number
  readonly at: number
  // A flag's metres right of the centre line, where its post stands.
  readonly x?: number
}

interface Shape extends ShapeMark {
  cx: number, cz: number, base: number, top: number
  // A flag's post and the road's right and forward vectors there.
  px: number, pz: number, rx: number, rz: number, fx: number, fz: number
  a: number, b: number
}

// Metres past a pad, balloon or lip: how far each reaction reaches. A pad
// or balloon holds its built shape while any car is within `contact`
// metres of it, so the car on it always stands on it.
const padReach = 16, balloonReach = 9, balloonBob = 12, contact = 3
// How deep a balloon's crown dimples behind the car it springs on, and
// how far round the car's contact the dimple reaches.
const dimpleDepth = .9, dimpleRadius = 3.6

// Moves marked vertex ranges of a structure mesh from their built shape,
// writing only the ranges that changed this frame.
export class ShapeReactions {
  private readonly idle: Float32Array
  private readonly shapes: Shape[]

  constructor(private readonly mesh: T.Mesh, marks: readonly ShapeMark[], track: Track, start: number) {
    const array = mesh.geometry.attributes.position.array as Float32Array
    this.idle = new Float32Array(array)
    const at = makeTrackFrame()
    this.shapes = marks.map(mark => {
      let cx = 0, cz = 0, base = Infinity, top = -Infinity
      for (let v = mark.from; v < mark.to; v++) {
        cx += array[3 * v]
        cz += array[3 * v + 2]
        base = Math.min(base, array[3 * v + 1])
        top = Math.max(top, array[3 * v + 1])
      }
      const n = Math.max(1, mark.to - mark.from)
      const {position, right, forward} = track.at(start + mark.at, at)
      const x = mark.x ?? 0
      return {...mark, cx: cx / n, cz: cz / n, base, top, px: position.x + right.x * x, pz: position.z + right.z * x,
        rx: right.x, rz: right.z, fx: forward.x, fz: forward.z, a: 0, b: 0}
    })
  }

  get count() { return this.shapes.length }

  // 'along' holds each rider's metres into the piece (NaN when off it) and
  // 'lateral' its offset from the centre line.
  update(along: Float64Array, lateral: Float64Array, count: number, motion: boolean) {
    for (const shape of this.shapes) {
      let a = 0, b = 0, hold = 1
      if (motion) for (let i = 0; i < count; i++) {
        const x = along[i] - shape.at
        if (!Number.isFinite(x)) continue
        if (shape.kind === 'pad') {
          // The pad springs up behind the car once it has left.
          if (x > 0 && x < padReach) a = Math.max(a, 1.1 * Math.sin(Math.PI * x / padReach) * (1 - x / padReach))
          if (Math.abs(x) < contact) b = Math.max(b, .2 * (1 - Math.abs(x) / contact))
          hold = Math.min(hold, smooth(Math.abs(x) / contact))
        } else if (shape.kind === 'balloon') {
          // The crown dimples where the car sprang off it, then bobs up once.
          const q = x > 0 && x < balloonReach ? dimpleDepth * Math.sin(Math.PI * x / balloonReach)
            : x >= balloonReach && x < balloonReach + balloonBob ? -.2 * Math.sin(Math.PI * (x - balloonReach) / balloonBob) : 0
          if (Math.abs(q) > Math.abs(a)) { a = q; b = lateral[i] }
          hold = Math.min(hold, smooth(Math.abs(x) / contact))
        } else if (x > -15 && x < 40) {
          // The flag streams in the wind of a car leaving the lip.
          const amp = .65 * Math.sin(Math.PI * (x + 15) / 55)
          if (amp > a) { a = amp; b = x }
        }
      }
      // Contact wins: a car arriving finds the pad or crown as built.
      if (shape.kind !== 'flag') a *= hold
      if (shape.kind === 'balloon' && Math.abs(a) < 1e-4) a = b = 0
      if (Math.abs(a - shape.a) < 1e-4 && Math.abs(b - shape.b) < 1e-3) continue
      shape.a = a
      shape.b = b
      this.write(shape)
    }
  }

  reset() {
    for (const shape of this.shapes) if (shape.a || shape.b) {
      shape.a = shape.b = 0
      this.write(shape)
    }
  }

  private write(s: Shape) {
    const attribute = this.mesh.geometry.attributes.position as T.BufferAttribute
    const array = attribute.array as Float32Array, idle = this.idle
    // A balloon's dimple centres where its car touched the crown.
    const dx = s.px + s.rx * s.b, dz = s.pz + s.rz * s.b, height = Math.max(1e-3, s.top - s.base)
    for (let v = s.from; v < s.to; v++) {
      const i = 3 * v, x = idle[i], y = idle[i + 1], z = idle[i + 2]
      if (s.kind === 'pad') {
        array[i] = s.cx + (x - s.cx) * (1 + s.b)
        array[i + 1] = y + s.a
        array[i + 2] = s.cz + (z - s.cz) * (1 + s.b)
      } else if (s.kind === 'balloon') {
        const h = (y - s.base) / height, d = ((x - dx) * (x - dx) + (z - dz) * (z - dz)) / (dimpleRadius * dimpleRadius)
        const fall = d < 1 ? (1 - d) * (1 - d) : 0
        array[i] = x
        array[i + 1] = y - s.a * h * h * h * fall
        array[i + 2] = z
      } else {
        const ahead = Math.max(0, (x - s.px) * s.fx + (z - s.pz) * s.fz) / 2.7
        const push = Math.sign(s.x ?? 1) * s.a * ahead * ahead * Math.sin(ahead * 5.9 - s.b * .9)
        array[i] = x + s.rx * push
        array[i + 1] = y
        array[i + 2] = z + s.rz * push
      }
    }
    attribute.addUpdateRange(3 * s.from, 3 * (s.to - s.from))
    attribute.needsUpdate = true
  }
}

// The lift's cleats, one box each, run up the belt at the carry speed. The
// cleats are one contiguous vertex range of the structure mesh, built as
// copies of one road-space box.
export interface BeltMark {
  readonly from: number
  readonly cleats: number
  readonly first: number
  readonly pitch: number
  // Road-space box of one cleat: x across, y up, s along from its front.
  readonly box: Float32Array
}

export class BeltReactions {
  private offset = 0
  // The cleats as built, which a still belt shows exactly.
  private readonly idle: Float32Array
  // The belt's path sampled every `step` metres from its foot: the raised
  // road point (x, y, z) and the road's right vector (x, z), so a moving
  // cleat is placed without a track lookup each frame.
  private readonly path: Float32Array
  private static readonly step = .25

  constructor(private readonly mesh: T.Mesh, private readonly mark: BeltMark, track: Track,
              start: number, rise: (s: number) => number, private readonly speed: number) {
    const from = 3 * mark.from, count = mark.cleats * mark.box.length
    this.idle = (mesh.geometry.attributes.position.array as Float32Array).slice(from, from + count)
    const at = makeTrackFrame(), end = mark.first + mark.cleats * mark.pitch + 1
    const samples = Math.ceil(end / BeltReactions.step) + 2
    this.path = new Float32Array(samples * 5)
    for (let k = 0; k < samples; k++) {
      const s = k * BeltReactions.step, {position, right} = track.at(start + s, at)
      this.path.set([position.x, position.y + rise(s), position.z, right.x, right.z], 5 * k)
    }
  }

  update(time: number, motion: boolean, visible: boolean) {
    if (!visible) return
    const offset = motion && Number.isFinite(time) ? (time * this.speed) % this.mark.pitch : 0
    if (Math.abs(offset - this.offset) < 1e-4) return
    this.offset = offset
    this.write()
  }

  reset() {
    if (!this.offset) return
    this.offset = 0
    this.write()
  }

  // The raised road point and right vector at s metres up the belt.
  private sample(s: number, out: Float32Array) {
    const u = s / BeltReactions.step, k = Math.min(Math.floor(u), this.path.length / 5 - 2), t = u - k, p = this.path
    for (let c = 0; c < 5; c++) out[c] = p[5 * k + c] + (p[5 * k + 5 + c] - p[5 * k + c]) * t
  }

  private write() {
    const {from, cleats, first, pitch, box} = this.mark
    const attribute = this.mesh.geometry.attributes.position as T.BufferAttribute
    const array = attribute.array as Float32Array
    const perCleat = box.length / 3, run = cleats * pitch
    if (!this.offset) array.set(this.idle, 3 * from)
    else for (let k = 0; k < cleats; k++) {
      // Each cleat moves on by the offset and wraps from the top of the
      // belt to its foot, so the row never thins.
      let s = first + k * pitch + this.offset
      if (s >= first + run) s -= run
      this.sample(s, front)
      this.sample(s + .6, tail)
      for (let v = 0; v < perCleat; v++) {
        const x = box[3 * v], y = box[3 * v + 1], t = Math.min(1, Math.max(0, box[3 * v + 2] / .6))
        const o = 3 * (from + k * perCleat + v)
        array[o] = front[0] + (tail[0] - front[0]) * t + x * front[3]
        array[o + 1] = front[1] + (tail[1] - front[1]) * t + y
        array[o + 2] = front[2] + (tail[2] - front[2]) * t + x * front[4]
      }
    }
    attribute.addUpdateRange(3 * from, 3 * cleats * perCleat)
    attribute.needsUpdate = true
  }
}
const front = new Float32Array(5), tail = new Float32Array(5)
