import * as T from 'three'
import { farmSheets } from './farm-sheets'
import { readPlots } from './farm-footing'

// The buildings, tools and fences drawn in art/blender/farms and written to
// public/farms: three copies of each with the light of the sky and of its
// lamps baked into every corner. A file is NFF1, the length of a JSON header,
// the header, then plain buffers on four-byte borders. Without a file a farm
// is built the old way (farm-buildings.ts), as it is on Low and in the tests.

const kinds = { uint8: Uint8Array, int8: Int8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array }
interface Slice { at: number, n: number, type: keyof typeof kinds }
interface Entry { low: number[], size: number[], position: Slice, normal: Slice, uv: Slice, tint: Slice, make: Slice, index: Slice }
interface Header { span: number, models: Record<string, Record<string, Entry>[]> }
export type Level = 0 | 1 | 2

class Yard {
  readonly head: Header
  private readonly from: number
  constructor(private readonly bytes: ArrayBuffer) {
    const v = new DataView(bytes)
    if (v.getUint32(0, false) !== 0x4e464631) throw Error('Not a file of a farm')
    const n = v.getUint32(4, true)
    this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, n))) as Header
    this.from = 8 + n
  }
  private read({ at, n, type }: Slice) { return new kinds[type](this.bytes, this.from + at, n) }
  sheet(e: Entry): Sheet {
    const q = this.read(e.position), n = q.length / 4, position = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) position[3 * i + k] = e.low[k] + q[4 * i + k] / 65535 * e.size[k]
    return { position, normal: this.read(e.normal) as Int8Array, uv: this.read(e.uv) as Int16Array, tint: this.read(e.tint) as Uint8Array,
      make: this.read(e.make) as Uint8Array, index: this.read(e.index) as Uint16Array | Uint32Array }
  }
}

/** Corners in metres. tint: colour and open sky. make: what it is made of, rain marks, lamp light, wear (src/farm-surface.ts). */
export interface Sheet {
  position: Float32Array, normal: Int8Array, uv: Int16Array, tint: Uint8Array, make: Uint8Array, index: Uint16Array | Uint32Array
}
/** Metres that a texture place covers. */
export const span = 64

const shelf = new Map<string, { yard: Yard, copies: Record<string, Entry>[] }>()
const sheets = new Map<string, Sheet | undefined>()
const shapes = new Map<string, T.BufferGeometry>()

export const hasFarmModel = (id: string) => shelf.has(id)

/** One copy of a model, or a named group of it ('snow'). */
export function farmSheet(id: string, level: Level, group = ''): Sheet | undefined {
  const key = id + level + group
  if (!sheets.has(key)) {
    const found = shelf.get(id), entry = found?.copies[level]?.[group]
    sheets.set(key, entry && found.yard.sheet(entry))
  }
  return sheets.get(key)
}

export function asGeometry({ position, normal, uv, tint, make, index }: Sheet) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(position, 3))
  g.setAttribute('normal', new T.BufferAttribute(normal, 4, true))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2, true))
  g.setAttribute('tint', new T.BufferAttribute(tint, 4, true))
  g.setAttribute('make', new T.BufferAttribute(make, 4, true))
  g.setIndex(new T.BufferAttribute(index, 1))
  g.computeBoundingSphere()
  return g
}

/** The shape every farm that stands this model shares. */
export function farmShape(id: string, level: Level, group = '') {
  const key = id + level + group
  let g = shapes.get(key)
  if (!g) {
    const sheet = farmSheet(id, level, group)
    if (!sheet) return
    shapes.set(key, g = asGeometry(sheet))
  }
  return g
}

/** Hands in a file, as a test does that has no web to fetch from. */
export function deliverFarms(bytes: ArrayBuffer) {
  const yard = new Yard(bytes)
  if (yard.head.span !== span) throw Error('The farm file has another span')
  for (const [id, copies] of Object.entries(yard.head.models)) {
    shelf.set(id, { yard, copies })
    for (const map of [sheets, shapes] as Map<string, unknown>[]) for (const key of [...map.keys()]) if (key.startsWith(id)) map.delete(key)
  }
}
/** Takes every model away again. */
export function clearFarms() {
  shelf.clear()
  sheets.clear()
  shapes.clear()
}

export const farmFiles = ['brekka.farm', 'houses.farm', 'barns.farm', 'land.farm', 'yard.farm', 'sheets.webp'] as const
async function fetched(from: string, name: string): Promise<ArrayBuffer> {
  // The offline page carries them inside itself (scripts/portable.mjs).
  const inside = document.getElementById('farm-' + name)?.textContent?.trim()
  if (inside) return Uint8Array.from(atob(inside), c => c.charCodeAt(0)).buffer
  const answer = await fetch(from + name)
  if (!answer.ok) throw Error(name + ' ' + answer.status)
  return answer.arrayBuffer()
}
/** Reads every file. Never throws: a farm whose file cannot be had is built the old way. */
export async function loadFarms(from = (import.meta.env?.BASE_URL ?? './') + 'farms/') {
  if (shelf.size) return
  // The ground round four of them. A farm without it keeps its painted shade.
  const plots = fetched(from, 'footings.webp').then(readPlots).catch(reason => { console.warn('No footings', reason) })
  try {
    const all = farmFiles.map(name => fetched(from, name))
    // The materials are for all of them. A file of buildings is missed alone.
    await Promise.all(all.map(async (file, i) => {
      if (farmFiles[i] === 'sheets.webp') return
      const bytes = await file.catch(reason => { console.warn('A farm is built the old way', reason) })
      if (bytes) { await all[farmFiles.indexOf('sheets.webp')]; deliverFarms(bytes) }
    }))
    await farmSheets.read(await all[farmFiles.indexOf('sheets.webp')])
  } catch (reason) { clearFarms(); console.warn('No farm models', reason) }
  await plots
}
