import * as T from 'three'
import { toySkins } from './toy-skins'

// The toys of the heath, drawn in art/blender/toys and written to public/toys:
// three copies of each, with the open sky baked into every corner. The file is
// NFT1, the length of a JSON header, the header, then plain buffers on
// four-byte borders. Without it the heath has no toys to look at.

const kinds = { uint8: Uint8Array, int8: Int8Array, uint16: Uint16Array, int16: Int16Array }
interface Slice { at: number, n: number, type: keyof typeof kinds }
interface Entry { low: number[], size: number[], position: Slice, normal: Slice, uv: Slice, tint: Slice, make: Slice, index: Slice }
interface Header { span: number, surfaces: string[], models: Record<string, { home: number[], copies: Entry[] }> }
/** Metres that a texture place covers. */
export const toySpan = 16

export interface ToyModel {
  /** Where a piece hangs in the thing it comes from: x, y, z, then degrees about z and about x. */
  readonly home: readonly number[]
  /** From close to far, one to three. */
  readonly copies: readonly T.BufferGeometry[]
  /** Half its size and the middle of its box. */
  readonly half: T.Vector3
  readonly middle: T.Vector3
}

const shelf = new Map<string, ToyModel>()
export const toyModel = (name: string) => shelf.get(name)
export const hasToys = () => shelf.size > 0

function geometry(bytes: ArrayBuffer, from: number, e: Entry) {
  const read = ({ at, n, type }: Slice) => new kinds[type](bytes, from + at, n)
  const q = read(e.position), n = q.length / 4, position = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) position[3 * i + k] = e.low[k] + q[4 * i + k] / 65535 * e.size[k]
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(position, 3))
  g.setAttribute('normal', new T.BufferAttribute(read(e.normal), 4, true))
  g.setAttribute('uv', new T.BufferAttribute(read(e.uv), 2, true))
  g.setAttribute('tint', new T.BufferAttribute(read(e.tint), 4, true))
  g.setAttribute('make', new T.BufferAttribute(read(e.make), 4, true))
  g.setIndex(new T.BufferAttribute(read(e.index), 1))
  g.computeBoundingSphere()
  g.computeBoundingBox()
  return g
}

/** Hands in a file, as a test does that has no web to fetch from. */
export function deliverToys(bytes: ArrayBuffer) {
  const v = new DataView(bytes)
  if (v.getUint32(0, false) !== 0x4e465431) throw Error('Not a file of toys')
  const n = v.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, n))) as Header
  if (head.span !== toySpan) throw Error('The toys have another span')
  for (const [name, { home, copies }] of Object.entries(head.models)) {
    const made = copies.map(e => geometry(bytes, 8 + n, e)), box = made[0].boundingBox!
    shelf.set(name, { home, copies: made, half: box.getSize(new T.Vector3()).multiplyScalar(.5), middle: box.getCenter(new T.Vector3()) })
  }
}
export function clearToys() { shelf.clear() }

export const toyFiles = ['heath.toys', 'skins.webp'] as const
async function fetched(from: string, name: string): Promise<ArrayBuffer> {
  // The offline page carries them inside itself (scripts/portable.mjs).
  const inside = document.getElementById('toy-' + name)?.textContent?.trim()
  if (inside) return Uint8Array.from(atob(inside), c => c.charCodeAt(0)).buffer
  const answer = await fetch(from + name)
  if (!answer.ok) throw Error(name + ' ' + answer.status)
  return answer.arrayBuffer()
}
/** Reads both files. Never throws. */
export async function loadToys(from = (import.meta.env?.BASE_URL ?? './') + 'toys/') {
  if (shelf.size) return
  try {
    const [models, skins] = await Promise.all(toyFiles.map(name => fetched(from, name)))
    await toySkins.read(skins)
    deliverToys(models)
  } catch (reason) { clearToys(); console.warn('No toys in the heath', reason) }
}
