import * as T from 'three'
import { drain, type Steps } from './steps'

// How tufts and tussocks lie on the ground: a tile that repeats every
// twenty-four metres. Its four channels are
//   red    how high a tussock stands here, 0 to 1
//   green  \  which way the leaves of the nearest tuft lean, away from its
//   blue   /  middle, -1 to 1 stored as 0 to 1
//   alpha  a number that every blade of one tuft shares
// One lookup takes the place of the nine a blade would need to find its tuft.

/** Metres of valley across the tile, and its texels. */
export const layAcross = 24, layTexels = 512

function random(seed: number) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0
    return ((seed ^ seed >>> 15) >>> 0) / 4294967296
  }
}

/** Points one to a cell of a square grid that wraps round. */
function scatter(cells: number, seed: number) {
  const next = random(seed)
  for (let i = 0; i < 8; i++) next()
  return Array.from({ length: cells * cells }, (_, n) => ({ x: n % cells + .12 + .76 * next(), y: Math.floor(n / cells) + .12 + .76 * next(), size: next(), id: next() }))
}

let print: Uint8Array<ArrayBuffer> | undefined
export const layPrint = () => print ?? drain(laySteps())
/** The same a few rows at a time, for a menu that is on the screen. */
export function* laySteps(): Steps<Uint8Array<ArrayBuffer>> {
  if (print) return print
  const n = layTexels, data = new Uint8Array(4 * n * n)
  // Tussocks a good metre apart, tufts a hand's breadth or two.
  const big = 21, small = 58, mounds = scatter(big, 9127), tufts = scatter(small, 4409)
  const near = (cells: number, list: typeof mounds, u: number, v: number, each: (dx: number, dy: number, one: typeof mounds[number]) => void) => {
    const i = Math.floor(u), j = Math.floor(v)
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      const one = list[(a + cells) % cells + (b + cells) % cells * cells]
      each(u - (one.x + a - (a + cells) % cells), v - (one.y + b - (b + cells) % cells), one)
    }
  }
  for (let y = 0; y < n; y++) {
    if (y % 4 === 3) yield
    for (let x = 0; x < n; x++) {
    let rise = 0, rx = 0, ry = 0
    near(big, mounds, (x + .5) / n * big, (y + .5) / n * big, (dx, dy, { size }) => {
      const r = .50 + .26 * size, d = Math.hypot(dx, dy) / r
      if (d >= 1) return
      // Steep at the foot and rounded on top, as frost heaves them.
      const h = (.55 + .45 * size) * (1 - d ** 2.6) ** .8
      if (h > rise) [rise, rx, ry] = [h, dx / r * d, dy / r * d]
    })
    let best = 9, tx = 0, ty = 0, id = 0
    near(small, tufts, (x + .5) / n * small, (y + .5) / n * small, (dx, dy, one) => {
      const d = Math.hypot(dx, dy) - .16 * one.size
      if (d < best) [best, tx, ty, id] = [d, dx, dy, one.id]
    })
    const k = 4 * (x + y * n), byte = (v: number) => Math.round(Math.min(1, Math.max(-1, v)) * 127 + 128)
    data[k] = Math.round(rise * 255)
    data[k + 1] = byte(.72 * tx + .75 * rx)
    data[k + 2] = byte(.72 * ty + .75 * ry)
    data[k + 3] = Math.floor(id * 256)
    }
  }
  return print = data
}

export function layTexture() {
  const map = new T.DataTexture(layPrint(), layTexels, layTexels)
  map.name = 'Meadow · tufts and tussocks'
  map.wrapS = map.wrapT = T.RepeatWrapping
  // A tuft's number may not blend with its neighbour's.
  map.magFilter = map.minFilter = T.NearestFilter
  map.needsUpdate = true
  return map
}
