import type { EarthField } from '../../earth-field'
import type { EarthSite, SitePlan } from '../../earth-site'
import type { HaulWay } from '../../roadworks-haul'

// The bank below Hraun, beside Road 624: here the digger digs, sixty metres
// further along the road the lorry has its heap. All in metres along the road
// and to its right.

export const pit = 5140, loads = 3
/** Deep brown earth all the way down: what the bucket brings up is what the bank is made of. */
export const site: SitePlan = { station: pit + 26, lateral: 12.75, long: 80, wide: 24.5, layers: { soil: .22, clay: 3.4, rock: 4.2 } }
/** Where the digger stands. */
export const stand = { station: pit, lateral: 8.7 }
export const way: HaulWay = { from: pit + 4.9, to: pit + 60, beside: 4.5, lane: 2.7, turn: 3.6, shorter: .7 }
/** The middle of the heap. */
export const heapAt = { station: pit + 62.6, lateral: 9.2 }
/** Cubic metres of one load. */
const load = 3.7

const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  const h = (p: number, q: number) => { const s = Math.sin(p * 127.1 + q * 311.7) * 43758.5453; return s - Math.floor(s) }
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b
}
const ramp = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Metres along and across, from the digger. */
export const bankHigh = (a: number, b: number) => {
  const edge = .9 * (noise(a * .45, 3) - .5) + .35 * (noise(a * 1.6, 8) - .5), wide = 1 - ramp(Math.abs(a - .4) + 1.2 * (noise(b * .5, 21) - .5), 5.2, 9.5)
  const up = ramp(b, 3.6 + edge, 7.2 + edge) * (1 - ramp(b, 9.5, 14.8)), rough = .22 * (noise(a * .8, b * .8 + 9) - .5) + .10 * (noise(a * 2.3, b * 2.3) - .5)
  return Math.max(0, wide * up * (2.5 + rough * 2))
}
/** How much is gone after so many loads: a notch in the bank that goes down below the road. */
const notch = (a: number, b: number, done: number) => {
  const d = Math.hypot((a - .7) / 2.6, (b - 6.2) / 2.7)
  return d >= 1 ? 0 : done * .82 * (1 - d * d) ** .8
}
/** The deepest the digger goes: metres under the ground it stands on. */
export const deepest = (a: number, b: number) => { const d = Math.hypot((a - .6) / 4.2, (b - 6.2) / 4.4); return d >= 1 ? -9 : 1.7 * (1 - d * d) }

/** Where a place on the site is, from the digger. */
export function from(site: EarthSite, x: number, z: number, at: { u: number, v: number }) { const f = site.field; return [f.along(x, z) - at.u, f.across(x, z) - at.v] as const }

/** The ground as it lies after so many loads. */
export function lay(field: EarthField, at: { u: number, v: number }, heap: { u: number, v: number }, done: number, before: boolean) {
  field.reset()
  const cone = (u: number, v: number, volume: number) => { if (!volume) return 0; const steep = .66, r = Math.cbrt(3 * volume / (Math.PI * steep)), d = Math.hypot(u, v) * (1 + .12 * (noise(u * .9 + 5, v * .9) - .5)); return Math.max(0, (r - d) * steep) }
  field.shape((u, v, _k, out) => {
    const a = u - at.u, b = v - at.v, bank = bankHigh(a, b), out_ = notch(a, b, done), pile = Math.max(cone(u - heap.u + .5 * done, v - heap.v, done * load), before ? cone(u - heap.u - 6.5, v - heap.v - .6, loads * load) : 0)
    if (bank < .015 && out_ < .015 && pile < .015) return false
    out.loose = Math.max(0, bank - out_) + pile
    out.gone = Math.max(0, out_ - bank)
    const n = noise(u * .6 + 11, v * .6), clay = n > .62 ? Math.min(.5, (n - .62) * 3) : 0, stone = .10 + .24 * noise(u * 1.4, v * 1.4 + 30)
    out.mix[0] = .04; out.mix[2] = clay * (1 - stone); out.mix[3] = stone; out.mix[1] = Math.max(0, .96 - out.mix[2] - stone)
    out.wet = .24 + .4 * Math.max(0, noise(u * .3, v * .3) - .4)
    return true
  })
}
