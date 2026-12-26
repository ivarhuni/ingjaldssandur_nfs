import * as T from 'three'
import { begun, notAhead } from './ahead'
import { sharing } from './paint-ground'
import { advance, type Steps } from './steps'

// A door mirrors a neighbour in some eighty points, with thirty thousand
// triangles. For that picture alone everything large gets two shorter indices
// over the corners it has: those that lie together in a small cube, look the
// same way and wear the same paint become the one nearest to its middle. No
// corner is copied and no surface changed.

export interface Short { fine: T.BufferGeometry, rough: T.BufferGeometry }

/** With fewer triangles than this a thing is short enough. */
export const plenty = 1500
const known = new WeakMap<T.BufferGeometry, Short | 'waits' | 'asked' | 'never'>()

/** The triangles that are left when corners closer together than cell are one. */
export function* shortIndex({ index, attributes }: T.BufferGeometry, cell: number): Steps<number[]> {
  const { position, normal } = attributes, n = position.count, to = new Int32Array(n).fill(-1), near = new Float32Array(n), cells = new Map<number, number>()
  const others = Object.entries(attributes).filter(([name]) => !['position', 'normal', 'tangent'].includes(name)).map(([, a]) => a)
  const used = index ? index.count : n, at = (k: number) => index ? index.getX(k) : k, whole = new Int32Array(n)
  for (let k = 0; k < used; k++) {
    if (k % 1000 === 999) yield
    const i = at(k)
    if (to[i] >= 0) continue
    const x = position.getX(i) / cell, y = position.getY(i) / cell, z = position.getZ(i) / cell, u = Math.floor(x), v = Math.floor(y), w = Math.floor(z)
    let way = 0
    if (normal) {
      const a = normal.getX(i), b = normal.getY(i), c = normal.getZ(i), p = Math.abs(a), q = Math.abs(b), r = Math.abs(c)
      way = p > q && p > r ? (a > 0 ? 1 : 2) : q > r ? (b > 0 ? 3 : 4) : c > 0 ? 5 : 6
    }
    // What it wears: colour, place on a sheet, which wheel it turns with.
    let paint = way
    for (const a of others) for (let c = 0; c < a.itemSize; c++) paint = Math.imul(paint ^ Math.round(a.getComponent(i, c) * 4), 0x9e3779b1) >>> 0
    const key = ((((u & 1023) * 1024 + (v & 1023)) * 1024 + (w & 1023)) * 4194304) + (paint >>> 10), off = (x - u - .5) ** 2 + (y - v - .5) ** 2 + (z - w - .5) ** 2
    let seat = cells.get(key)
    if (seat === undefined) { cells.set(key, seat = cells.size); whole[seat] = i; near[seat] = off }
    else if (off < near[seat]) { whole[seat] = i; near[seat] = off }
    to[i] = seat
  }
  yield
  const left: number[] = []
  for (let k = 0; k + 2 < used; k += 3) {
    if (k % 24000 === 23997) yield
    const a = to[at(k)], b = to[at(k + 1)], c = to[at(k + 2)]
    if (a !== b && b !== c && c !== a) left.push(whole[a], whole[b], whole[c])
  }
  return left
}

const count = (g: T.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3
/** Two short shapes of it. Fine is for a thing that fills a side of the picture, rough for one that is sixty points wide. */
export function* shortSteps(of: T.BufferGeometry): Steps<void> {
  if (known.has(of) && known.get(of) !== 'waits' && known.get(of) !== 'asked') return
  if (!of.boundingSphere) of.computeBoundingSphere()
  const { center, radius } = of.boundingSphere!
  known.set(of, 'never')
  if (of.groups.length || of.drawRange.count !== Infinity || (of.attributes.position as T.BufferAttribute).usage !== T.StaticDrawUsage || !(radius > 0) || !Number.isFinite(radius) || of.morphAttributes.position) return
  const make = function* (cell: number) {
    const short = sharing(of, yield* shortIndex(of, cell))
    short.name = of.name
    short.boundingSphere = new T.Sphere(center.clone(), radius)
    return short
  }
  yield
  const short = { fine: yield* make(radius / 18), rough: yield* make(radius / 8) }
  known.set(of, short)
  of.addEventListener('dispose', () => { short.fine.dispose(); short.rough.dispose() })
}

const queue: T.BufferGeometry[] = []
/** So many at the head of the queue were asked for by a picture. */
let asked = 0
let job: { of: T.BufferGeometry, steps: Steps<void> } | undefined
/** Whoever is dropped leaves the queue: its corners are not kept, nor worked on, for nobody. */
function forget({ target: of }: { target: T.BufferGeometry }) {
  of.removeEventListener('dispose', forget)
  const at = queue.indexOf(of)
  if (at >= 0) {
    queue.splice(at, 1)
    if (at < asked) asked--
  } else if (job?.of === of) {
    job.steps.return()
    job = undefined
  }
  known.delete(of)
}
/** The short shapes of it. The first who asks for them has them made, and gets nothing yet.
 * ahead: nobody looks at it yet, so it waits behind everything a picture has asked for. */
export function shortOf(of: T.BufferGeometry, ahead = false): Short | undefined {
  const short = known.get(of)
  if (typeof short === 'object') return short
  if (short === 'asked' || short === 'never' || ahead && short) return
  if (short) queue.splice(queue.indexOf(of), 1)
  known.set(of, ahead ? 'waits' : 'asked')
  of.addEventListener('dispose', forget)
  if (ahead) queue.push(of)
  else queue.splice(asked++, 0, of)
}
/** Goes on with what was asked for. */
export function shorten(budgetMs: number) {
  if (!job && !queue.length) return
  if (!job) {
    const of = queue.shift()!
    job = { of, steps: begun('short shapes', shortSteps(of)) }
    asked = Math.max(0, asked - 1)
  }
  // Also asked for in the middle of a race. What cannot be made shorter is shown as it is.
  const { of, steps } = job
  let done = true
  try { ({ done = false } = advance(steps, budgetMs)) } catch (error) { notAhead('a short shape for the paint', error) }
  if (!done) return
  job = undefined
  of.removeEventListener('dispose', forget)
}
export const triangles = count
