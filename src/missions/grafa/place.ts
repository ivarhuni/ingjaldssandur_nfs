import type { EarthField } from '../../earth-field'
import type { EarthSite, SitePlan } from '../../earth-site'
import type { Sod } from './sods'
import type { HaulWay } from '../../roadworks-haul'

// The bank below Hraun, beside Road 624: here the digger digs, sixty metres
// further along the road the lorry has its heap. All in metres along the road
// and to its right.

export const pit = 5140, loads = 3
/** Brown earth, and under it the blue clay that the third load comes down to: what the bucket brings up is what the bank is made of. */
export const site: SitePlan = { station: pit + 26, lateral: 12.75, long: 80, wide: 24.5, layers: { soil: .22, clay: 1.3, rock: 4.2 }, stands: 1.1 }
/** Where the digger stands. */
export const stand = { station: pit, lateral: 8.7 }
export const way: HaulWay = { from: pit + 6.2, to: pit + 60, beside: 4.9, lane: 2.7, turn: 3.6, shorter: .7, fast: 4.8, few: 3 }
/** The middle of the heap. */
export const heapAt = { station: pit + 62.6, lateral: 9.2 }
/** Cubic metres of one load. */
const load = 3.7

const toss = (p: number, q: number) => { const s = Math.sin(p * 127.1 + q * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  return (toss(i, j) * (1 - a) + toss(i + 1, j) * a) * (1 - b) + (toss(i, j + 1) * (1 - a) + toss(i + 1, j + 1) * a) * b
}
const ramp = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Metres along and across, from the digger. */
export const bankHigh = (a: number, b: number) => {
  const edge = .9 * (noise(a * .45, 3) - .5) + .35 * (noise(a * 1.6, 8) - .5), side = Math.max(0, Math.abs(a - 4.7) + 1.2 * (noise(b * .5, 21) - .5) - 3.6) / 3.6, back = Math.max(0, b + 1.5 * (noise(a * .5, 40) - .5) - 9.5) / 5
  // Its corners are round, and it runs out raggedly into the grass.
  // Tipped earth lies as steep as it can and breaks off sharply above: its sides are straight, not a cloth's.
  const wide = slope(1 - Math.hypot(side, back)), up = slope((b - 3.6 - edge) / 3.6), high = wide * up
  if (high <= 0) return 0
  const rough = .22 * (noise(a * .8, b * .8 + 9) - .5) + .10 * (noise(a * 2.3, b * 2.3) - .5), side_ = Math.min(1, high * 4) * Math.min(1, (1 - high) * 3)
  // Rain has run down it, and the last loads lie on it as they broke: lumps of all sizes.
  const rill = Math.max(0, 1 - 5 * Math.abs(noise(a * .95 + b * .12, b * .10 + 60) - .5)) ** 2 * .17 + Math.max(0, 1 - 4 * Math.abs(noise(a * 2.6 + 4, b * .35 + 90) - .5)) * .05
  // Where the bucket goes and the two boulders stand the ground is calm; round it the lumps are twice as high.
  const calm = ramp(Math.hypot((a - .8) / 1.7, b - 6.2), 2.8, 4.2), wild = calm && calm * (.12 * lumps(a * 1.5 + 31, b * 1.5) * Math.min(1, high * 7) + .09 * lumps(a * 3.7 + 19, b * 3.7) * Math.min(1, high * 12))
  return Math.max(0, high * (2.5 + rough * 2) - rill * side_ + .15 * lumps(a * .85, b * .85) * Math.min(1, high * 5) + .07 * lumps(a * 2.1 + 7, b * 2.1) * Math.min(1, high * 9) + wild)
}
const slope = (t: number) => t <= 0 ? 0 : t >= 1.08 ? 1 : t < .08 ? t * t / .16 : t > .92 ? 1 - (1.08 - t) ** 2 / .32 : t - .04 + .04 * t
/** Broken lumps, 0 to 1: a round back each, and a crack between them. */
const lumps = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y)
  let best = 0
  for (let q = j - 1; q <= j + 1; q++) for (let p = i - 1; p <= i + 1; p++) {
    const a = toss(p, q), b = toss(p + 40, q + 7), r = .35 + .5 * toss(p + 9, q + 71), d = Math.hypot(x - p - a, y - q - b) / r
    if (d < 1) best = Math.max(best, Math.sqrt(1 - d * d) * r * 1.2)
  }
  return best
}
/** How much is gone after so many loads: a notch in the bank that goes down below the road. */
const notch = (a: number, b: number, done: number) => {
  const d = Math.hypot((a + .7) / 1.6, (b - 6.2) / 2.3)
  return d >= 1 ? 0 : done * .46 * (1 - d ** 4) ** .6
}
/** The deepest the digger goes: metres under the ground it stands on. */
export const deepest = (a: number, b: number) => { const d = Math.hypot(a / 4.2, (b - 6.2) / 4.4); return d >= 1 ? -9 : 1.7 * (1 - d * d) }

/** Where a place on the site is, from the digger. */
export function from(site: EarthSite, x: number, z: number, at: { u: number, v: number }) { const f = site.field; return [f.along(x, z) - at.u, f.across(x, z) - at.v] as const }

/** Where the boulders of the bank lie together, 0 to 1; metres along and across the field. */
const pocketAt = (u: number, v: number) => ramp(noise(u * .55, v * .55 + 30) + .3 * (noise(u * 2.7, v * 2.7) - .5), .60, .80)

/** The ground as it lies after so many loads. */
export function lay(field: EarthField, at: { u: number, v: number }, heap: { u: number, v: number }, done: number, before: boolean) {
  field.reset()
  const cone = (u: number, v: number, volume: number) => { if (!volume) return 0; const steep = .66, r = Math.cbrt(3 * volume / (Math.PI * steep)), d = Math.hypot(u, v) * (1 + .12 * (noise(u * .9 + 5, v * .9) - .5)); return Math.max(0, (r - d) * steep) }
  field.shape((u, v, _k, out) => {
    const a = u - at.u, b = v - at.v, bank = bankHigh(a, b), out_ = notch(a, b, done), pile = Math.max(cone(u - heap.u + .5 * done, v - heap.v, done * load), before ? cone(u - heap.u - 6.5, v - heap.v - .6, loads * load) : 0)
    if (bank < .015 && out_ < .015 && pile < .015) return false
    out.loose = Math.max(0, bank - out_) + pile
    out.gone = Math.max(0, out_ - bank)
    out.was = out_
    // Brown earth with stones in it: the clay lies below.
    // What is heavy has rolled down: stones and coarse gravel along its foot and in a few pockets.
    const foot = bank > .015 ? 1 - ramp(bank, .10, .75) : 0, pocket = pocketAt(u, v), stone = Math.min(.34, .05 + .13 * noise(u * 1.4, v * 1.4 + 30) + .22 * foot * noise(u * 1.9, v * 1.9 + 77) + .12 * pocket), gravel = .04 + .10 * pocket * noise(u * 2.3, v * 2.3 + 15)
    out.mix[0] = gravel; out.mix[2] = 0; out.mix[3] = stone; out.mix[1] = 1 - gravel - stone
    // Its crown is dry and light. Where water stands in it, down at the foot and on the side of the hill, it is dark; the line between them is ragged.
    const low = 1.25 - bank + .55 * (noise(u * .7, v * .7 + 12) - .5) + .5 * (noise(u * 2.4, v * 2.4 + 50) - .5) + .9 * ramp(b, 8.2, 11), dark = bank > .015 ? ramp(low, .15, .75) : .45
    out.wet = .06 + .16 * noise(u * .3, v * .3) + .62 * dark
    return true
  })
}
/** What rolled to the foot of the bank and stayed, a few lumps on its face, and the torn turf along its edge. The same every time. */
export function strew(site: EarthSite, at: { u: number, v: number }, done: number): Sod[] {
  const { field, fall } = site, sods: Sod[] = [], rich = fall.room > 1000, many = rich ? 1700 : 320, most = rich ? 330 : 70
  let lying = 0
  // Boulders in their pockets, large and small and earth between them: half in the bank, none on top of another.
  const big: [number, number, number][] = []
  for (let n = 0; n < 900 && lying < most * .4; n++) {
    const a = -3.6 + 15 * toss(n, 103), b = 3.4 + 11.5 * toss(n, 107), r = .09 + .27 * toss(n, 109) ** 1.8, u = at.u + a, v = at.v + b
    if (notch(a, b, done) > .02 || bankHigh(a, b) < .3 || pocketAt(u, v) < .25 + .5 * toss(n, 113) || big.some(([p, q, s]) => Math.hypot(p - a, q - b) < (s + r) * 1.15)) continue
    big.push([a, b, r]); lying++
    fall.strew(field.worldX(u, v), field.worldZ(u, v), r, true, [0, .1, 0, .9], .15 + .4 * toss(n, 127))
  }
  for (let n = 0; n < many; n++) {
    const a = -4.2 + 16.4 * toss(n, 3), b = 3 + 12.5 * toss(n, 17), lot = toss(n, 29)
    if (notch(a, b, done) > .02 || a < 3.4 && b < 3.6) continue
    // Inwards from here: does the bank begin close by?
    const h = bankHigh(a, b), l = Math.hypot(4.7 - a, 8.4 - b) || 1, near = bankHigh(a + (4.7 - a) / l * .55, b + (8.4 - b) / l * .55)
    const foot = h < .45 && near > .06, face = h > .45 && lot < .42
    if (!foot && !face) continue
    const u = at.u + a, v = at.v + b, x = field.worldX(u, v), z = field.worldZ(u, v), stone = toss(n, 41) < .42
    if (foot && h < .10 && toss(n, 53) < .34) { sods.push({ x, z, wide: .34 + .36 * toss(n, 61), yaw: toss(n, 67) * 6.28, lean: (toss(n, 71) < .25 ? 1 : .4) * (toss(n, 73) - .5) }); continue }
    if (foot && lot > .62 || lying >= most) continue
    lying++
    fall.strew(x, z, (stone ? .045 : .04) + (foot ? .20 : .13) * toss(n, 83) ** 2.6, stone, stone ? [0, .1, 0, .9] : [0, 1, 0, 0], .2 + .5 * toss(n, 89))
  }
  return sods
}
