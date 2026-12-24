import * as T from 'three'
import { landAt } from './terrain-height'
import type { Track } from './types'

// How high the ground is round one lens, for whatever the graphics card moves by
// itself: dust that lies on the slope, stones that bounce on it, light on it. A
// square of heights that rolls along with the car. A place keeps its cell for as
// long as it is inside, so only the rows that come into it are worked out, and
// nothing that rests on it ever swims.

export const groundCells = 256, groundCell = .7
/** Metres across. */
export const groundSize = groundCells * groundCell
/** Rows a frame may work out after a cut to another place. The near ones come at once, all of them within three frames. */
const patience = 48
/** The height of a place nobody has worked out yet. Nothing is drawn there. */
const unknown = -1e4

/** Earth that a mission has heaped over the land: the height there, or the land's own. */
export const heaped: { over?: (x: number, z: number, land: (x: number, z: number) => number) => number } = {}

/** Road, shoulder and land as they are drawn. */
export function groundUnder(track: Track) {
  const plain = landUnder(track)
  return (x: number, z: number) => heaped.over ? heaped.over(x, z, plain) : plain(x, z)
}
function landUnder(track: Track) {
  const land = landAt(track)
  return (x: number, z: number) => {
    const road = land.road(x, z), edge = road.distance - (road.width - 2)
    if (!(edge < 2)) return land.height(x, z)
    if (edge <= 0) return road.y
    // The two bevels of the gravel, then the land that buries its lip.
    const shoulder = road.y - (edge < .9 ? edge / 15 : .06 + (edge - .9) * .2)
    const lip = Math.max(0, (edge - 1.5) * 2)
    return shoulder + (land.height(x, z) - shoulder) * lip * lip * (3 - 2 * lip)
  }
}

export class GroundMap {
  readonly texture: T.DataTexture
  /** Lower corner of the square, in cells. */
  readonly corner = { x: 0, z: 0 }
  private readonly heights = new Float32Array(groundCells * groundCells)
  private readonly under: (x: number, z: number) => number
  private known = false
  /** Rows of a fresh square that still wait, nearest the lens first. */
  private readonly waiting: number[] = []

  constructor(track: Track, linear = true) {
    this.under = groundUnder(track)
    const filter = linear ? T.LinearFilter : T.NearestFilter
    this.texture = new T.DataTexture(this.heights, groundCells, groundCells, T.RedFormat, T.FloatType, undefined, T.RepeatWrapping, T.RepeatWrapping, filter, filter)
    this.texture.name = 'Ground heights'
  }

  private cell(i: number, j: number) {
    const n = groundCells - 1
    this.heights[(j & n) * groundCells + (i & n)] = this.under((i + .5) * groundCell, (j + .5) * groundCell)
  }

  /** Middle of the square, in metres. True when it moved. */
  follow(x: number, z: number, now = false) {
    const i = Math.round(x / groundCell) - groundCells / 2, j = Math.round(z / groundCell) - groundCells / 2, { corner, waiting } = this
    const dx = i - corner.x, dz = j - corner.z
    let changed = false
    if (!this.known || Math.abs(dx) >= groundCells / 2 || Math.abs(dz) >= groundCells / 2) {
      // A cut to somewhere else.
      corner.x = i
      corner.z = j
      this.known = true
      waiting.length = 0
      for (let k = 0; k < groundCells / 2; k++) waiting.push(j + groundCells / 2 + k, j + groundCells / 2 - 1 - k)
      waiting.reverse()
      this.heights.fill(unknown)
      for (let k = now ? groundCells : 160; k > 0; k--) this.row(waiting.pop()!)
      changed = true
    } else if (dx || dz) {
      // The columns that come in, on the rows that stay, and then the rows.
      const from = dx > 0 ? corner.x + groundCells : i, wide = Math.abs(dx)
      corner.x = i
      corner.z = j
      for (let b = Math.max(j, j - dz); b < Math.min(j, j - dz) + groundCells; b++) for (let a = 0; a < wide; a++) this.cell(from + a, b)
      const start = dz > 0 ? j + groundCells - dz : j
      for (let b = 0; b < Math.abs(dz); b++) this.row(start + b)
      changed = true
    }
    for (let n = Math.min(patience, waiting.length); n > 0; n--) {
      const b = waiting.pop()!
      if (b >= corner.z && b < corner.z + groundCells) this.row(b)
      changed = true
    }
    if (changed) this.texture.needsUpdate = true
    return changed
  }
  private row(j: number) { for (let a = 0; a < groundCells; a++) this.cell(this.corner.x + a, j) }

  /** The height the card reads here. */
  at(x: number, z: number) {
    const u = x / groundCell - .5, v = z / groundCell - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, n = groundCells - 1, { heights: h } = this
    const p = (j & n) * groundCells, q = (j + 1 & n) * groundCells, l = i & n, r = i + 1 & n
    return (h[p + l] * (1 - a) + h[p + r] * a) * (1 - b) + (h[q + l] * (1 - a) + h[q + r] * a) * b
  }

  dispose() { this.texture.dispose() }
}
