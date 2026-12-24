import * as T from 'three'
import { toyModel } from './toy-models'
import { toySurface } from './toy-surface'
import type { SkyLight } from './sky'

// Every hard thing of the heath in one draw, everything of cloth in a second.
// A slot shows one copy of one model at one place; what bends or glows is told
// to the paint (toy-surface.ts) through a small table, two texels to a slot.

const wide = 128
export class ToyBatch {
  readonly mesh: T.BatchedMesh
  private readonly ids = new Map<string, number[]>()
  private readonly table: T.DataTexture
  private readonly data: Float32Array
  private readonly shown: Uint8Array
  private readonly shape: Int32Array
  private used = 0
  private stale = false

  constructor(names: readonly string[], readonly capacity: number, light: SkyLight, winter: boolean, soft: boolean) {
    let corners = 0, index = 0
    for (const name of names) for (const g of toyModel(name)!.copies) { corners += g.getAttribute('position').count; index += g.index!.count }
    const rows = Math.ceil(capacity / 64)
    this.data = new Float32Array(wide * rows * 4)
    for (let i = 0; i < capacity; i++) this.data.fill(1, 8 * i, 8 * i + 4)
    this.table = new T.DataTexture(this.data, wide, rows, T.RGBAFormat, T.FloatType)
    this.table.name = soft ? 'Toys · cloth, how it moves' : 'Toys · how they move'
    this.table.needsUpdate = true
    const paint = toySurface(light, winter, { value: this.table }, soft)
    const mesh = this.mesh = new T.BatchedMesh(capacity, corners, index, paint)
    mesh.name = soft ? 'Heath · cloth' : 'Heath · toys'
    mesh.sortObjects = false
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    for (const name of names) this.ids.set(name, toyModel(name)!.copies.map(g => mesh.addGeometry(g)))
    this.shown = new Uint8Array(capacity)
    this.shape = new Int32Array(capacity).fill(-1)
    paint.addEventListener('dispose', () => this.table.dispose())
  }

  has(name: string) { return this.ids.has(name) }

  /** A slot of one's own, hidden. */
  take(name: string) {
    const ids = this.ids.get(name)
    if (!ids) throw Error('No toy ' + name)
    if (this.used >= this.capacity) return -1
    const slot = this.mesh.addInstance(ids[ids.length - 1])
    this.shape[slot] = ids[ids.length - 1]
    this.mesh.setVisibleAt(slot, false)
    this.used++
    return slot
  }
  set(slot: number, matrix: T.Matrix4) { this.mesh.setMatrixAt(slot, matrix) }
  show(slot: number, on: boolean) {
    if (this.shown[slot] === +on) return
    this.shown[slot] = +on
    this.mesh.setVisibleAt(slot, on)
  }
  /** level 0 is the close copy. A model with fewer copies shows its plainest. */
  model(slot: number, name: string, level: number) {
    const ids = this.ids.get(name)!, id = ids[Math.min(level, ids.length - 1)]
    if (this.shape[slot] === id) return
    this.shape[slot] = id
    this.mesh.setGeometryIdAt(slot, id)
  }
  /** Its own colour over what is painted, and how much snow lies on it. */
  own(slot: number, r: number, g: number, b: number, a = 1) {
    this.data[8 * slot] = r; this.data[8 * slot + 1] = g; this.data[8 * slot + 2] = b; this.data[8 * slot + 3] = a
    this.stale = true
  }
  act(slot: number, x: number, y: number, z = 0, w = 0) {
    const k = 8 * slot + 4, { data } = this
    if (data[k] === x && data[k + 1] === y && data[k + 2] === z && data[k + 3] === w) return
    data[k] = x; data[k + 1] = y; data[k + 2] = z; data[k + 3] = w
    this.stale = true
  }
  flush() {
    if (!this.stale) return
    this.stale = false
    this.table.needsUpdate = true
  }
}
