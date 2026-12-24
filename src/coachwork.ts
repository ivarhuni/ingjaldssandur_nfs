import { BufferAttribute, BufferGeometry, Float32BufferAttribute } from 'three'

// The bodies drawn in art/blender/fleet and written to public/cars: three
// copies of a car, each a list of panels sorted by finish, with the light that
// reaches every corner baked in. Parts of a kit or a wing carry its name, so
// one file holds every tune. A file is NFC1, the length of a JSON header, the
// header, then plain buffers on four-byte borders. Without its file a car is
// built the old way, so none is ever missing.

const kinds = { uint8: Uint8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array, float32: Float32Array }
interface Slice { at: number, n: number, type: keyof typeof kinds }
interface Entry {
  finish: Finish, whole: boolean, sheet?: 'side' | 'top' | 'pane' | 'screen'
  /** Only with this kit or wing, or with a minus in front only without it. */
  kit?: string
  index: Slice, position: Slice & { low: number[], size: number[] }, normal: Slice, light: Slice, uv?: Slice & { /** What one step of a whole number stands for. */ unit?: number }
}
interface Header { copies: Entry[][], measure: Measure, house: Record<string, Slice & { shape: number[], arms?: number }> }

export const finishes = ['paint', 'wrap', 'glass', 'trim', 'black', 'gloss', 'chrome', 'steel', 'accent', 'lens', 'red', 'orange',
  'light', 'tail', 'stop', 'amber', 'decal'] as const
export type Finish = typeof finishes[number]
type Triple = [number, number, number]
/** Metres, in the frame of the body: y up, z towards the tail. */
export interface Measure {
  length: number, width: number, height: number, front: number, rear: number, r: number
  belt: number, gutter: number, cowl: number, deck: number, roofF: number, roofR: number, pillar: number
  /** Three boxes: nothing wipes the rear screen and no light comes in through a tailgate. */
  saloon?: boolean
  /** Paint and lamps by the year of the car: solid enamel without flakes, and bulbs instead of diodes. */
  enamel?: boolean, halogen?: boolean
  /** Width, place at the belt and how far the head leans aft, for every post. */
  posts: Triple[]
  headlamp: Triple, taillamp: Triple, pipes: Triple[], pipe: number, plates: [Triple, Triple]
  /** The pipes of the turbo, and half span, height, place and foot of the wings that show in the rear window. */
  pair: Triple[], wings: Record<'blade' | 'gt', [number, number, number, Triple]>
}
/** One finish of a whole car, both sides joined. */
export interface Sheet { position: Float32Array, normal: Float32Array, uv: Float32Array, bake: Float32Array, index: Uint32Array }

/** A table of points over the unit square, read along smooth curves. */
export class Net {
  constructor(private readonly data: Float32Array, readonly nu: number, readonly nv: number, readonly size: number) {}

  /** A table of one half that starts on the centre plane, with its mirror image. */
  static whole(data: Float32Array, nu: number, nv: number, size: number) {
    const wide = 2 * nu - 1, out = new Float32Array(wide * nv * size)
    for (let i = 0; i < wide; i++) for (let j = 0; j < nv; j++) for (let k = 0; k < size; k++) {
      out[(i * nv + j) * size + k] = data[(Math.abs(i - nu + 1) * nv + j) * size + k] * (k === 0 && i < nu - 1 ? -1 : 1)
    }
    return new Net(out, wide, nv, size)
  }

  at(u: number, v: number): number[] {
    const { data, nu, nv, size } = this
    const [i, a] = station(u, nu), [j, b] = station(v, nv), out = new Array<number>(size).fill(0)
    for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) {
      const w = a[p] * b[q]
      if (w === 0) continue
      for (let k = 0; k < size; k++) out[k] += w * data[((i + p) * nv + j + q) * size + k]
    }
    return out
  }
}
// The four samples about a place and their shares (Catmull and Rom, straight on past either end).
function station(t: number, n: number): [number, number[]] {
  const at = Math.min(1, Math.max(0, t)) * (n - 1), i = Math.min(n - 2, Math.floor(at)), f = at - i
  const w = [-.5 * f + f * f - .5 * f ** 3, 1 - 2.5 * f * f + 1.5 * f ** 3, .5 * f + 2 * f * f - 1.5 * f ** 3, -.5 * f * f + .5 * f ** 3]
  if (i === 0) return [0, [w[1] + 2 * w[0], w[2] - w[0], w[3], 0]]
  if (i === n - 2) return [n - 4, [0, w[0], w[1] - w[3], w[2] + 2 * w[3]]]
  return [i - 1, w]
}

export class Coach {
  readonly measure: Measure
  private readonly head: Header
  private readonly from: number
  private readonly joined = new Map<string, Sheet | undefined>()

  constructor(private readonly bytes: ArrayBuffer) {
    const v = new DataView(bytes)
    if (v.getUint32(0, false) !== 0x4e464331) throw Error('Not a file of a car')
    const n = v.getUint32(4, true)
    this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, n))) as Header
    this.from = 8 + n
    this.measure = this.head.measure
  }

  private read({ at, n, type }: Slice) { return new kinds[type](this.bytes, this.from + at, n) }

  net(name: string, mirrored = false) {
    const slice = this.head.house[name], [nu, nv, size] = slice.shape, data = this.read(slice) as Float32Array
    return mirrored ? Net.whole(data, nu, nv, size) : new Net(data, nu, nv, size)
  }

  /** A table as it was written. */
  table(name: string) {
    const slice = this.head.house[name]
    return { data: this.read(slice) as Float32Array, shape: slice.shape, arms: slice.arms ?? 1 }
  }

  /** The parts that carry one of these names, finish by finish. */
  parts(names: readonly string[], level: 0 | 1 | 2 = 0) {
    const found = new Map<string, Entry[]>()
    for (const e of this.head.copies[level]) if (names.includes(e.kit ?? '')) found.set(e.finish, [...found.get(e.finish) ?? [], e])
    return [...found].map(([finish, entries]) => ({ finish, sheet: this.join(entries)! }))
  }

  /** Everything of one finish on a car with these kits: 0 is the close copy, 1 a middle one, 2 the plain one for a distance. */
  sheet(level: 0 | 1 | 2, finish: Finish, kits: readonly string[] = []) {
    const all = this.head.copies[level].filter(e => e.finish === finish)
    const own = all.filter(({ kit }) => !kit || (kit[0] === '-' ? !kits.includes(kit.slice(1)) : kits.includes(kit)))
    // Cars that differ elsewhere still share this one.
    const key = level + finish + all.map(e => own.includes(e) ? '1' : '0').join('')
    if (!this.joined.has(key)) this.joined.set(key, this.join(own))
    return this.joined.get(key)
  }

  private join(entries: Entry[]): Sheet | undefined {
    if (!entries.length) return
    const points = entries.reduce((n, e) => n + e.position.n / 3 * (e.whole ? 1 : 2), 0)
    const corners = entries.reduce((n, e) => n + e.index.n * (e.whole ? 1 : 2), 0)
    const sheet: Sheet = { position: new Float32Array(points * 3), normal: new Float32Array(points * 3), uv: new Float32Array(points * 2),
      bake: new Float32Array(points), index: new Uint32Array(corners) }
    let first = 0, corner = 0
    for (const e of entries) {
      const q = this.read(e.position), o = this.read(e.normal), light = this.read(e.light), index = this.read(e.index)
      const uv = e.uv && this.read(e.uv), unit = e.uv?.unit ?? 1, n = e.position.n / 3, { low, size } = e.position
      for (const s of e.whole ? [1] : [1, -1]) {
        for (let i = 0; i < n; i++) {
          const at = first + i
          for (let k = 0; k < 3; k++) sheet.position[3 * at + k] = (low[k] + q[3 * i + k] / 65535 * size[k]) * (k ? 1 : s)
          let x = o[2 * i] / 32767, y = o[2 * i + 1] / 32767
          const z = 1 - Math.abs(x) - Math.abs(y)
          if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]
          const long = Math.hypot(x, y, z)
          sheet.normal[3 * at] = s * x / long
          sheet.normal[3 * at + 1] = y / long
          sheet.normal[3 * at + 2] = z / long
          sheet.bake[at] = light[i] / 255
          if (!uv) continue
          // The left side has a sheet of its own above the right one. The top
          // and the screens run across the car (src/body-livery.ts).
          const u = uv[2 * i] * unit, v = uv[2 * i + 1] * unit
          sheet.uv[2 * at] = s > 0 ? u : e.sheet === 'top' ? 3584 / 2048 - u : e.sheet === 'screen' ? 3 - u : u
          sheet.uv[2 * at + 1] = s < 0 && e.sheet === 'side' ? v + 384 / 1024 : v
        }
        for (let i = 0; i < index.length; i += 3) {
          sheet.index[corner++] = first + index[i]
          sheet.index[corner++] = first + index[s > 0 ? i + 1 : i + 2]
          sheet.index[corner++] = first + index[s > 0 ? i + 2 : i + 1]
        }
        first += n
      }
    }
    return sheet
  }
}

/** What stands in for a close panel in the shadow map and at a distance. */
export const plainCopies = new WeakMap<BufferGeometry, { far?: Sheet, rise: number, shade: BufferGeometry, /** A colour of its own for every corner of far. */ tint?: Float32Array }>()

/** Hand-made parts and modelled ones of the same finish as one geometry, lifted by rise. */
export function joinSheets(made: BufferGeometry | undefined, sheet: Sheet | undefined, rise: number) {
  const n = made?.attributes.position.count ?? 0, m = sheet?.bake.length ?? 0
  const position = new Float32Array(3 * (n + m)), normal = new Float32Array(3 * (n + m)), uv = new Float32Array(2 * (n + m)), bake = new Float32Array(n + m).fill(1)
  const corners = made?.index?.array ?? []
  const index = new Uint32Array(corners.length + (sheet?.index.length ?? 0))
  if (made) {
    position.set(made.attributes.position.array)
    normal.set(made.attributes.normal.array)
    uv.set(made.attributes.uv.array)
    index.set(corners)
  }
  if (sheet) {
    position.set(sheet.position, 3 * n)
    if (rise) for (let i = n; i < n + m; i++) position[3 * i + 1] += rise
    normal.set(sheet.normal, 3 * n)
    uv.set(sheet.uv, 2 * n)
    bake.set(sheet.bake, n)
    for (let i = 0, k = corners.length; i < sheet.index.length; i++) index[k + i] = n + sheet.index[i]
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setAttribute('bake', new Float32BufferAttribute(bake, 1))
  return geometry.setIndex(new BufferAttribute(index, 1))
}

/** The cars that have a file, and the one with everybody's wheels (forged-wheel.ts). */
export const coaches = ['cx30', 'corolla', 'cx3', 'volvo', 'lancer', 'legacy01', 'legacy03', 'wheels', 'farm', 'massey', 'massey-rally', 'massey-rod', 'massey-super', 'massey-max', 'motorbike'] as const
const shelf = new Map<string, Coach>()
/** The body of a car, once its file is here. */
export const coachOf = (id: string) => shelf.get(id)
/** Hands in a file, as a test does that has no web to fetch from. Nothing takes it away again. */
export function deliver(id: string, bytes?: ArrayBuffer) {
  if (bytes) shelf.set(id, new Coach(bytes))
  else shelf.delete(id)
}

export async function fetched(from: string, id: string): Promise<ArrayBuffer> {
  // The offline page carries them inside itself (scripts/portable.mjs).
  const inside = document.getElementById('car-' + id)?.textContent?.trim()
  if (inside) {
    const native = (Uint8Array as typeof Uint8Array & { fromBase64?(data: string): Uint8Array<ArrayBuffer> }).fromBase64
    return (native ? native(inside) : Uint8Array.from(atob(inside), c => c.charCodeAt(0))).buffer
  }
  const answer = await fetch(from + id + '.car')
  if (!answer.ok) throw Error(id + '.car ' + answer.status)
  return answer.arrayBuffer()
}
/** Reads every file. Never throws: a car whose file cannot be had is built the old way. */
export async function loadCoaches(from: string) {
  await Promise.all(coaches.map(async id => {
    try { if (!shelf.has(id)) deliver(id, await fetched(from, id)) }
    catch (reason) { console.warn('No body for ' + id, reason) }
  }))
}
