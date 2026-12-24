// What tells an engine from an organ. A real one under full load gets louder and
// harsher as it climbs, no two of its firings are the same, the space between
// its orders fills with torn gas above a few kilohertz, and it stands in both ears.
import { momentarySeries } from './metrics'
import { band, db, meanSquare, psd } from './signal'
import type { EngineUnit } from './cycles'

export interface Character {
  // Full throttle at a third, two thirds and all of the rev range: LUFS and Hz.
  loud: number[]; centroid: number[]
  climb: number        // LU gained from a third to all of the revs
  opens: number        // the centroid at the top against a third
  halves: number       // dB, the strongest half order against the strongest order, at 4500
  tornHigh: number     // dB, between the orders against on them, 2.5 to 6 kHz: an organ is far below 0
  width: number        // dB, side against mid, at 4500
  beat: number         // how deep the level moves inside one engine cycle, 0 to 1
}

export function character(create: (rate: number) => EngineUnit, crank: (rpm: number) => number, twoStroke: boolean, cylinders: number, rate = 48000): Character {
  const at = (rpm: number, pedal = 1) => {
    const n = rate * 4, left = new Float32Array(n), right = new Float32Array(n), unit = create(rate)
    for (let i = 0; i < n; i += 128) unit.render(left.subarray(i, i + 128), right.subarray(i, i + 128), rpm, pedal, 0, 0)
    return {left: left.subarray(rate), right: right.subarray(rate)}
  }
  const loud: number[] = [], centroid: number[] = []
  for (const u of [1 / 3, 2 / 3, .97]) {
    const {left, right} = at(900 + 6300 * u), power = psd(left), series = momentarySeries([left, right], rate)
    let whole = 0, sum = 0
    for (let k = 1; k < power.length; k++) { whole += power[k]; sum += power[k] * k * rate / (2 * power.length) }
    loud.push(db(series.reduce((a, b) => a + 10 ** (b / 10), 0) / series.length)); centroid.push(sum / whole)
  }
  const {left, right} = at(4500), power = psd(left), bin = rate / (2 * power.length), cycle = crank(4500) / (twoStroke ? 60 : 120)
  const line = (m: number) => band(power, rate, m * cycle - Math.max(1.6 * bin, cycle * .18), m * cycle + Math.max(1.6 * bin, cycle * .18))
  let whole = 0, half = 0
  for (let m = 1; m <= cylinders * 6; m++) if (m % cylinders) half = Math.max(half, line(m)); else whole = Math.max(whole, line(m))
  let on = 0, off = 0, wide = 0, gap = 0
  for (let k = Math.ceil(2500 / bin); k < 6000 / bin; k++) {
    const near = Math.abs(k * bin / (cycle * cylinders) - Math.round(k * bin / (cycle * cylinders))) < .12
    if (near) { on += power[k]; wide++ } else { off += power[k]; gap++ }
  }
  const mid = left.map((v, i) => (v + right[i]) / 2), side = left.map((v, i) => (v - right[i]) / 2)
  // The level in 48 steps of the cycle, averaged over them all.
  const steps = new Float64Array(48), period = rate / cycle
  for (let i = 0; i < left.length; i++) steps[Math.floor(i / period % 1 * 48)] += left[i] ** 2
  let low = Infinity, high = 0
  for (const s of steps) { low = Math.min(low, s); high = Math.max(high, s) }
  return {loud, centroid, climb: loud[2] - loud[0], opens: centroid[2] / centroid[0], halves: db(half / whole),
    tornHigh: db(off / gap) - db(on / wide), width: db(meanSquare(side)) - db(meanSquare(mid)), beat: 1 - Math.sqrt(low / high)}
}
