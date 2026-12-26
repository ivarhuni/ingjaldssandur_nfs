import type { Steps } from '../steps'
import type { Banks } from './level'
import { plainSheet } from './plain'
import { bedSteps } from './streams'

// Where there is water in the rivers: where the sheet of it is drawn that this land is seen with, the rich one of High or the plain one. Its triangles lie
// here in small squares, and where two streams overlap the higher water counts. Nothing is reckoned a second time, so wet and drawn cannot come apart at a mouth, a source or a bend.

const cell = 4, wide = 8, tile = cell * wide

export class DrawnWater {
  /** How high the sheet stood at the last place asked, whatever its colour: a river lays gravel over its water too. */
  sheet = -Infinity
  constructor(private readonly places: Float32Array, private readonly deep: Float32Array, private readonly corners: Uint32Array,
    private readonly x0: number, private readonly z0: number, private readonly cols: number, private readonly rows: number,
    private readonly tiles: Int32Array, private readonly starts: Uint32Array, private readonly held: Uint32Array) {}

  /** How high the drawn water stands here, -Infinity where none is drawn. Gravel that a river lays over its water is none. */
  at(x: number, z: number) {
    this.sheet = -Infinity
    const a = Math.floor(x / cell) - this.x0, b = Math.floor(z / cell) - this.z0
    if (a < 0 || b < 0 || a >= this.cols * wide || b >= this.rows * wide) return -Infinity
    const t = this.tiles[(a >> 3) * this.rows + (b >> 3)]
    if (t < 0) return -Infinity
    const { places, deep, corners, starts, held } = this, n = t * wide * wide + (a & 7) * wide + (b & 7)
    let top = -Infinity
    for (let k = starts[n], end = starts[n + 1]; k < end; k++) {
      const f = held[k], i = corners[f], j = corners[f + 1], l = corners[f + 2]
      const cx = places[3 * l], cz = places[3 * l + 2], ax = places[3 * i] - cx, az = places[3 * i + 2] - cz, bx = places[3 * j] - cx, bz = places[3 * j + 2] - cz
      const px = x - cx, pz = z - cz, d = ax * bz - az * bx
      if (!d) continue
      const u = (px * bz - pz * bx) / d, v = (ax * pz - az * px) / d, w = 1 - u - v
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue
      const y = u * places[3 * i + 1] + v * places[3 * j + 1] + w * places[3 * l + 1]
      if (y > this.sheet) this.sheet = y
      if (y > top && u * deep[i] + v * deep[j] + w * deep[l] > 0) top = y
    }
    return top
  }
}

/** The sheet a land is seen with, a slice at a time: rich, the one of High (streams.ts), or the plain one. */
export function* drawnSteps(land: Banks, rich: boolean): Steps<DrawnWater> {
  let places: Float32Array, deep: Float32Array, corners: Uint32Array
  if (rich) {
    const { places: p, lies, indices } = yield* bedSteps(land)
    places = p; corners = indices; deep = new Float32Array(p.length / 3)
    for (let i = 0; i < deep.length; i++) deep[i] = lies[4 * i + 2]
  } else {
    const { positions, indices } = plainSheet(land)
    places = Float32Array.from(positions); corners = Uint32Array.from(indices); deep = new Float32Array(places.length / 3).fill(1)
  }
  yield
  let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity
  for (let i = 0; i < places.length; i += 3) { west = Math.min(west, places[i]); east = Math.max(east, places[i]); north = Math.min(north, places[i + 2]); south = Math.max(south, places[i + 2]) }
  const x0 = Math.floor(west / tile) * wide, z0 = Math.floor(north / tile) * wide, cols = Math.floor(east / tile) - x0 / wide + 1, rows = Math.floor(south / tile) - z0 / wide + 1
  const tiles = new Int32Array(cols * rows).fill(-1)
  // Which triangles lie over which square, a handful at a time, then sorted by square.
  const square: number[] = [], over: number[] = []
  let used = 0
  for (let f = 0; f < corners.length; f += 3) {
    if (f % 6144 === 0) yield
    const i = 3 * corners[f], j = 3 * corners[f + 1], l = 3 * corners[f + 2]
    const a0 = Math.floor(Math.min(places[i], places[j], places[l]) / cell) - x0, a1 = Math.floor(Math.max(places[i], places[j], places[l]) / cell) - x0
    const b0 = Math.floor(Math.min(places[i + 2], places[j + 2], places[l + 2]) / cell) - z0, b1 = Math.floor(Math.max(places[i + 2], places[j + 2], places[l + 2]) / cell) - z0
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) {
      const t = (a >> 3) * rows + (b >> 3)
      if (tiles[t] < 0) tiles[t] = used++
      square.push(tiles[t] * wide * wide + (a & 7) * wide + (b & 7)); over.push(f)
    }
  }
  yield
  const starts = new Uint32Array(used * wide * wide + 1), held = new Uint32Array(over.length)
  for (let k = 0; k < square.length; k++) starts[square[k]]++
  for (let i = 0, sum = 0; i < starts.length; i++) starts[i] = sum += starts[i]
  for (let k = 0; k < square.length; k++) held[--starts[square[k]]] = over[k]
  return new DrawnWater(places, deep, corners, x0, z0, cols, rows, tiles, starts, held)
}
