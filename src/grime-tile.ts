import * as T from 'three'
import { activeGraphics } from './graphics'
import { drain, type Steps } from './steps'

// What dirt is made of, as one tile of 90 cm that repeats without a seam:
// clouds of powder in red, what the wind drew out along u in green, splashes in
// blue and single crumbs in alpha. A splash holds its own rank as its height, so
// a load that rises lets the strongest through first and then makes them grow.

type Field = Float32Array

// Smooth noise with fx by fy cells to the tile, from 0 to 1.
function octave(n: number, fx: number, fy: number, random: () => number) {
  const cells = Float32Array.from({ length: fx * fy }, random)
  const weights = (f: number) => Array.from({ length: n }, (_, i) => {
    const at = i * f / n, a = Math.floor(at), t = at - a
    return [a % f, (a + 1) % f, t * t * t * (t * (6 * t - 15) + 10)]
  })
  const across = weights(fx), up = weights(fy), rows = new Float32Array(n * fy), out: Field = new Float32Array(n * n)
  for (let j = 0; j < fy; j++) for (let i = 0; i < n; i++) {
    const [a, b, t] = across[i]
    rows[j * n + i] = cells[j * fx + a] * (1 - t) + cells[j * fx + b] * t
  }
  for (let j = 0; j < n; j++) {
    const [a, b, t] = up[j]
    for (let i = 0; i < n; i++) out[j * n + i] = rows[a * n + i] * (1 - t) + rows[b * n + i] * t
  }
  return out
}

/** Several octaves as one field with a mean of .5 that uses the whole range. */
function* layered(n: number, fx: number, fy: number, count: number, fade: number, random: () => number): Steps<Field> {
  const sum: Field = new Float32Array(n * n)
  let weight = 1
  for (let k = 0; k < count && fx << k <= n && fy << k <= n; k++, weight *= fade) {
    const layer = octave(n, fx << k, fy << k, random)
    for (let i = 0; i < sum.length; i++) sum[i] += weight * layer[i]
    yield
  }
  let mean = 0, spread = 0
  for (const v of sum) mean += v / sum.length
  for (const v of sum) spread += (v - mean) ** 2 / sum.length
  const scale = .2 / Math.sqrt(spread)
  for (let i = 0; i < sum.length; i++) sum[i] = Math.min(1, Math.max(0, .5 + (sum[i] - mean) * scale))
  yield
  return sum
}

/** The four fields of a tile of n by n, each from 0 to 255. */
export const grimePixels = (n: number) => drain(pixelSteps(n))
function* pixelSteps(n: number): Steps<Uint8Array<ArrayBuffer>> {
  let seed = 90125
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const cloud = yield* layered(n, 3, 3, 6, .62, random), drawn = yield* layered(n, 2, 18, 4, .66, random), crumb = yield* layered(n, n / 4, n / 4, 3, .9, random)
  const splash: Field = new Float32Array(n * n), unit = n / 512
  const torn = yield* layered(n, n / 16, n / 16, 2, .7, random)
  for (let k = 0; k < 1500; k++) {
    if (k % 250 === 249) yield
    const big = random() ** 6, r = unit * (1 + 11 * big), long = 1 + random() * (.5 + 1.5 * big), rank = .22 + .78 * random()
    const x = Math.floor(random() * n), y = Math.floor(random() * n), lean = (random() - .4) * .4, reach = Math.ceil(r * long + 1)
    // Splashes come in showers, not evenly.
    if (cloud[y * n + x] < .2 + .5 * random()) continue
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
      // Longer along the wind, with a torn edge.
      const u = (i + j * lean) / (r * long), v = (j - i * lean) / r, d = u * u + v * v
      if (d > 1.3) continue
      const at = ((y + j) & (n - 1)) * n + ((x + i) & (n - 1)), h = 1 - d * (.72 + .8 * (1 - torn[at]))
      if (h > 0) splash[at] = Math.max(splash[at], rank * Math.sqrt(h) * (.8 + .2 * h))
    }
  }
  const pixels = new Uint8Array(4 * n * n)
  for (let i = 0; i < n * n; i++) {
    pixels[4 * i] = 255 * cloud[i]
    pixels[4 * i + 1] = 255 * drawn[i]
    pixels[4 * i + 2] = 255 * splash[i]
    pixels[4 * i + 3] = 255 * crumb[i]
  }
  return pixels
}

const across = () => activeGraphics().shader === 'high' ? 512 : 256
let shared: T.DataTexture | undefined
/** One texture for every car. A stage frees it with its scene, and the next one asks again. */
export function grimeTile() {
  if (shared) return shared
  const n = across(), tile = new T.DataTexture(kept(n), n, n)
  tile.name = 'Road dirt'
  tile.wrapS = tile.wrapT = T.RepeatWrapping
  tile.generateMipmaps = true
  tile.minFilter = T.LinearMipmapLinearFilter
  tile.magFilter = T.LinearFilter
  tile.anisotropy = 4
  tile.needsUpdate = true
  tile.addEventListener('dispose', () => { if (shared === tile) shared = undefined })
  return shared = tile
}
const drawn = new Map<number, Uint8Array<ArrayBuffer>>()
function kept(n: number) {
  let pixels = drawn.get(n)
  if (!pixels) drawn.set(n, pixels = grimePixels(n))
  return pixels
}
/** The pixels in slices, for a menu that is on the screen. */
export function* grimeSteps(): Steps<void> {
  const n = across()
  if (!drawn.has(n)) drawn.set(n, yield* pixelSteps(n))
}
