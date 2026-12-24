import * as T from 'three'
import { drain, type Steps } from '../steps'

// One tile for everything white and bright on water. r: foam as a field to cut:
// near 1 the walls between bubbles, near 0 the middle of the clear windows, so
// a falling threshold spreads threads, then nets, then a closed sheet. g: light
// that waves gather on the bed. b: bubbles. a: slow patches.
const size = 256
let kept: Uint8Array<ArrayBuffer> | undefined

function* paint(): Steps<Uint8Array<ArrayBuffer>> {
  const pixels = new Uint8Array(size * size * 4), { smoothstep } = T.MathUtils
  let seed = 9176
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const cells = (n: number) => ({ n, at: Float32Array.from({ length: n * n * 2 }, random) })
  /** Nearest and second nearest of n by n scattered points, in cells. */
  function walls({ n, at }: ReturnType<typeof cells>, u: number, v: number) {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y)
    let first = 9, second = 9
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      const k = 2 * (((a % n) + n) % n + (((b % n) + n) % n) * n), dx = x - a - .1 - .8 * at[k], dy = y - b - .1 - .8 * at[k + 1], d = dx * dx + dy * dy
      if (d < first) { second = first; first = d } else if (d < second) second = d
    }
    return Math.sqrt(second) - Math.sqrt(first)
  }
  const waves = Array.from({ length: 14 }, (_, i) => {
    const f = 1 + (i >> 1), a = random() * Math.PI * 2
    return { x: Math.round(f * Math.cos(a)), y: Math.round(f * Math.sin(a)), at: random() * Math.PI * 2, tall: 1 / f }
  })
  const [wide, mid, small, fine, sun, sunny] = [cells(9), cells(19), cells(41), cells(83), cells(11), cells(17)]
  for (let j = 0; j < size; j++) {
    if (j % 12 === 0) yield
    for (let i = 0; i < size; i++) {
      const u = i / size, v = j / size
      let bx = 0, by = 0, slow = 0
      for (const w of waves) { const p = 2 * Math.PI * (w.x * u + w.y * v) + w.at; bx += w.tall * Math.sin(p); by += w.tall * Math.cos(1.7 + p); slow += w.tall * Math.sin(p + 2.4) }
      const x = u + .016 * bx, y = v + .016 * by
      const a = walls(wide, x, y), b = walls(mid, x + .004 * by, y), c = walls(small, x, y + .003 * bx), d = walls(fine, u, v)
      const net = Math.max(1 - smoothstep(a, 0, .62), .86 * (1 - smoothstep(b, 0, .60)), .66 * (1 - smoothstep(c, 0, .6)))
      const field = .74 * net + .16 * (1 - smoothstep(c, 0, .8)) + .10 * (1 - smoothstep(d, 0, .8))
      const p = walls(sun, x, y), q = walls(sunny, x + .013 * by, y - .011 * bx)
      const light = Math.exp(-p * p * 46) + .62 * Math.exp(-q * q * 40)
      const o = 4 * (i + j * size)
      pixels[o] = 255 * T.MathUtils.clamp(field, 0, 1)
      pixels[o + 1] = 255 * T.MathUtils.clamp(light * .62, 0, 1)
      pixels[o + 2] = 255 * T.MathUtils.clamp(.55 * d + .5 * c, 0, 1)
      pixels[o + 3] = 255 * T.MathUtils.clamp(.5 + .17 * slow, 0, 1)
    }
  }
  return pixels
}
export function* laceSteps(): Steps<void> { kept ??= yield* paint() }
export function laceMap() {
  const map = new T.DataTexture(kept ??= drain(paint()), size, size)
  map.name = 'Water · foam and light'
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
