import * as T from 'three'
import { givingPaint, givingTexels, rest, type Family, type GivingPaint } from './crash-give'
import type { SkyLight } from './sky'

// The doubles. Scenery is melted together so that a yard costs one draw, and a
// melted wheelbarrow cannot fly. When a car hits one, its corners in the melt are
// folded away and its double takes over: whole, or in the parts it was made of.
// All doubles of one kind of paint are one draw and nothing when nobody is hit.

export interface Shape { name: string, geometry: T.BufferGeometry }
const nowhere = new T.Matrix4().makeScale(0, 0, 0)

export class CrashBatch {
  readonly mesh: T.BatchedMesh
  private readonly ids = new Map<string, number>()
  private readonly paint: GivingPaint
  private readonly idle: number[] = []
  private stale = false
  private out = 0

  constructor(family: Family, shapes: readonly Shape[], readonly capacity: number, light: SkyLight, winter: boolean, clock: T.IUniform<number>) {
    let corners = 0, index = 0
    for (const { geometry } of shapes) { corners += geometry.getAttribute('position').count; index += geometry.index!.count }
    this.paint = givingPaint(family, light, winter, clock, capacity)
    const mesh = this.mesh = new T.BatchedMesh(capacity, corners, index, this.paint.material)
    mesh.name = 'Crash · doubles, ' + family
    mesh.sortObjects = mesh.frustumCulled = mesh.perObjectFrustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    for (const { name, geometry } of shapes) this.ids.set(name, mesh.addGeometry(geometry))
    const first = this.ids.values().next().value!
    for (let i = 0; i < capacity; i++) {
      const slot = mesh.addInstance(first)
      mesh.setMatrixAt(slot, nowhere)
      // One stays in the picture, too small to see, so the program is linked behind the loading card.
      mesh.setVisibleAt(slot, slot === 0)
      if (slot) this.idle.push(slot)
    }
    this.idle.reverse()
  }
  has(name: string) { return this.ids.has(name) }
  /** Only for things that always stand there: does it throw a shadow just now? */ shade?: boolean
  /** Drawn or not, while its owner keeps the slot. */
  show(slot: number, on: boolean) { if (slot > 0) this.mesh.setVisibleAt(slot, on) }
  get free() { return this.idle.length }
  /** A double of one's own, or -1 when all are playing. */
  take(name: string) {
    const id = this.ids.get(name), slot = id === undefined ? undefined : this.idle.pop()
    if (slot === undefined) return -1
    this.mesh.setGeometryIdAt(slot, id!)
    this.mesh.setMatrixAt(slot, nowhere)
    this.mesh.setVisibleAt(slot, true)
    this.settle(slot)
    this.out++
    return slot
  }
  give(slot: number) {
    if (slot < 1) return
    this.mesh.setVisibleAt(slot, false)
    this.idle.push(slot)
    this.out--
  }
  set(slot: number, matrix: T.Matrix4) { if (slot > 0) this.mesh.setMatrixAt(slot, matrix) }
  private at(slot: number) { return slot * givingTexels * 4 }
  settle(slot: number) { if (slot > 0) { rest(this.paint.data, this.at(slot)); this.stale = true } }
  /** Row 0 to 4 of crash-give.ts. */
  tell(slot: number, row: number, a: number, b: number, c: number, d: number) {
    if (slot < 1) return
    const { data } = this.paint, i = this.at(slot) + 4 * row
    data[i] = a; data[i + 1] = b; data[i + 2] = c; data[i + 3] = d
    this.stale = true
  }
  flush() {
    this.mesh.castShadow = this.shade ?? this.out > 0
    if (!this.stale) return
    this.stale = false
    this.paint.table.needsUpdate = true
  }
  dispose() { this.mesh.dispose(); this.mesh.geometry.dispose(); this.paint.material.dispose() }
}

/** Whatever draws an actor: a batch of doubles, or the very mesh that it is one of (crash-world.ts). */
export interface Boards {
  /** It has no paint that gives: it only moves, turns and stretches. */ readonly rigid?: boolean
  set(slot: number, matrix: T.Matrix4): void
  tell(slot: number, row: number, a: number, b: number, c: number, d: number): void
}
const lean = new T.Quaternion(), aside = new T.Vector3()
const up = new T.Vector3(0, 1, 0), m = new T.Matrix4(), scale = new T.Matrix4(), offset = new T.Matrix4()
/** One thing on the stage: where its foot is, how it is turned, stretched and bent. Everything is relative to how it stood. */
export class Actor {
  x: number; y: number; z: number
  readonly turn = new T.Quaternion()
  sx = 1; sy = 1; sz = 1
  /** Height above its foot that it turns about. */
  about = 0
  bendX = 0; bendZ = 0
  flat = 1; spread = 1; peel = 0; curl = 0
  twist = 0; swell = 0; bright = 1
  visible = true
  /** Paint over its own paint. */ colour: readonly [number, number, number] = [1, 1, 1]
  /** A place pushed in, and how far: x y z in the model's own metres, and its reach. */
  readonly dent = [0, 0, 0, 0]
  readonly push = [0, 0, 0]
  /** What moves with it but is made of other stuff: the net of a goal, the cloth of a trampoline. */ mate?: Actor
  private readonly cos: number
  private readonly sin: number
  /** Metres to its top, for boards that cannot bend it. */
  tall = 1
  wide = .5
  private wx = 0
  private wz = 0
  constructor(readonly batch: Boards, readonly slots: readonly number[], readonly home: T.Matrix4, readonly fx: number, readonly fy: number, readonly fz: number, readonly tone = 1) {
    this.x = fx; this.y = fy; this.z = fz
    // How the model is turned about the vertical, to bring a push in the valley into the model.
    const e = home.elements, l = Math.hypot(e[0], e[2]) || 1
    this.cos = e[0] / l; this.sin = -e[2] / l
  }
  /** Curves it over in a direction of the valley, radians a metre up. */
  bend(wx: number, wz: number) { this.wx = wx; this.wz = wz; this.bendX = wx * this.cos - wz * this.sin; this.bendZ = wx * this.sin + wz * this.cos }
  /** Stretched to s times its height, thinner for it. */
  stretch(s: number) { this.sy = Math.max(.02, s); this.sx = this.sz = 1 / Math.sqrt(this.sy) }
  size(s: number) { this.sx = this.sy = this.sz = s }
  spin(axis: T.Vector3, angle: number) { this.turn.setFromAxisAngle(axis, angle) }
  yaw(angle: number) { this.turn.setFromAxisAngle(up, angle) }
  still() {
    this.x = this.fx; this.y = this.fy; this.z = this.fz
    this.turn.identity()
    this.sx = this.sy = this.sz = this.flat = this.spread = this.bright = 1
    this.about = this.wx = this.wz = this.bendX = this.bendZ = this.peel = this.curl = this.twist = this.swell = 0
  }
  /** Where it is now, as a matrix that goes before the one it stood with. */
  moved(out: T.Matrix4) {
    out.makeRotationFromQuaternion(this.turn)
    if (this.batch.rigid) {
      const far = Math.hypot(this.wx, this.wz)
      if (far > 1e-4) out.premultiply(scale.makeRotationFromQuaternion(lean.setFromAxisAngle(aside.set(this.wz / far, 0, -this.wx / far), Math.min(1.5, far * this.tall))))
      out.multiply(scale.makeScale(this.sx * this.spread * (1 + this.swell), this.sy * this.flat * (1 + this.swell), this.sz * this.spread * (1 + this.swell)))
    } else out.multiply(scale.makeScale(this.sx, this.sy, this.sz))
    out.multiply(offset.makeTranslation(-this.fx, -this.fy - this.about, -this.fz))
    const e = out.elements
    e[12] += this.x; e[13] += this.y + this.about * this.sy; e[14] += this.z
    return out
  }
  draw() {
    this.moved(m).multiply(this.home)
    if (!this.visible) m.copy(nowhere)
    const { mate, dent, push } = this
    for (const slot of this.slots) {
      this.batch.set(slot, m)
      this.batch.tell(slot, 0, this.bendX, this.bendZ, this.tall, this.wide)
      this.batch.tell(slot, 1, this.flat, this.spread, this.peel, this.curl)
      this.batch.tell(slot, 2, dent[0], dent[1], dent[2], dent[3])
      this.batch.tell(slot, 3, push[0], push[1], push[2], this.twist)
      const t = this.tone * this.bright
      this.batch.tell(slot, 4, t * this.colour[0], t * this.colour[1], t * this.colour[2], this.swell)
    }
    if (!mate) return
    mate.x = this.x; mate.y = this.y; mate.z = this.z; mate.about = this.about; mate.visible = this.visible
    mate.sx = this.sx; mate.sy = this.sy; mate.sz = this.sz
    mate.turn.copy(this.turn)
    mate.draw()
  }
}
