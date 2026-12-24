import type { SitePlan } from './earth-site'
import type { EarthField } from './earth-field'

// The night's landslide on Road 624, where it is cut into the hillside below
// Hraun: the scar up on the slope, and what came out of it across the road.

/** Across the road the site runs from fourteen metres below its middle to twenty six above. */
export const slideSite: SitePlan = { station: 5130, lateral: 6, long: 48, wide: 40 }
/** The middle of the road, metres across the field. */
export const roadAcross = slideSite.wide / 2 - slideSite.lateral!
export const slideMiddle = slideSite.long / 2

const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  const h = (p: number, q: number) => { const s = Math.sin(p * 127.1 + q * 311.7) * 43758.5453; return s - Math.floor(s) }
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b
}
const rough = (x: number, y: number) => noise(x * .35, y * .35) * .5 + noise(x * .9, y * .9) * .3 + noise(x * 2.3, y * 2.3) * .2
const ramp = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** How thick it lies, in metres. */
export function slideDepth(u: number, v: number) {
  const mid = slideMiddle + 1.6 * Math.sin(v * .16), wide = 7.6 + 1.6 * ramp(v, 18, 8) + 1.3 * (noise(v * .5, 3) - .5) * 2, d = Math.abs(u - mid) / wide
  if (d >= 1 || v < 2.5 || v > 28) return 0
  const over = Math.pow(1 - d * d, .85) * ramp(v, 2.8 + 2.2 * noise(u * .6, 9), 10) * (1 - ramp(v, 20, 28))
  return Math.max(0, over * (2.35 + 1.5 * (rough(u, v) - .5)))
}
/** How much is missing up in the scar. */
export function scarDepth(u: number, v: number) {
  if (v < 21) return 0
  // From its foot to the crown, where the turf tore in a wide bow.
  const up = (v - 21) / (14.6 + 2.6 * noise(u * .42, 7) + .8 * noise(u * 1.9, 17))
  if (up >= 1) return 0
  const mid = slideMiddle + 1.6 * Math.sin(v * .16) + 1.4 * (noise(v * .30, 12) - .5), half = (6.6 + 2.6 * (noise(v * .7, 5) - .5) + 1.0 * (noise(v * 2.4, 15) - .5)) * Math.pow(1 - up ** 3.4, .5), d = Math.abs(u - mid) / Math.max(.1, half)
  if (d >= 1) return 0
  const bend = u + 1.6 * noise(v * .22, 33), rill = .30 * Math.pow(1 - Math.abs(2 * noise(bend * .62, v * .05 + 3) - 1), 3) + .16 * Math.pow(1 - Math.abs(2 * noise(bend * 1.7, v * .09 + 8) - 1), 3)
  // Steep where it broke off, and a step or two where clods hung on.
  const step = .16 * Math.max(0, noise(u * .9, v * .55 + 21) - .55) * 2.2, fine = .10 * (noise(u * 2.6, v * 2.6 + 5) - .5) + .06 * (noise(u * 6.1, v * 6.1 + 9) - .5)
  return Math.max(0, Math.pow(1 - d * d, .42) * ramp(v, 21, 26) * Math.min(1, (1 - up) * 5) ** .5 * (1.30 + .9 * (rough(u + 40, v) - .5) + rill - step) + fine)
}
export function laySlide(field: EarthField) {
  field.shape((u, v, _k, out) => {
    const loose = slideDepth(u, v), gone = scarDepth(u, v)
    if (loose < .012 && gone < .02) return false
    out.gone = gone
    // On the bare floor lie crumbs and, in its hollows, what came after.
    out.loose = loose + (.05 + .22 * Math.max(0, noise(u * .8, v * .8 + 13) - .58)) * ramp(gone, .02, .5) * (.3 + 1.1 * noise(u * 2.9, v * 2.9))
    const n = rough(u * 1.7 + 11, v * 1.7), clay = n > .66 ? Math.min(.55, (n - .66) * 4) : 0, stone = .10 + .28 * rough(u * 2.9, v * 2.9 + 30)
    out.mix[0] = .04; out.mix[2] = clay * (1 - stone); out.mix[3] = stone; out.mix[1] = Math.max(0, 1 - .04 - out.mix[2] - stone)
    out.wet = .22 + .5 * Math.max(0, noise(u * .25, v * .25) - .45)
    return true
  })
}
