import type { EarthField } from './earth-field'
import { scarDepth, slideDepth, laySlide, roadAcross, slideMiddle } from './roadworks-slide'

// How the site lies when each machine begins. The players change it as they
// like while they work; behind the dust between two machines it is laid out the
// way the next one needs it, so nothing that was done before can stand in the way.

const { sin, abs, min, max, hypot } = Math
const clamp01 = (x: number) => max(0, min(1, x))
const ramp = (x: number, a: number, b: number) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const hash = (x: number, y: number) => { const s = sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b
}
/** Half the road, metres. */
export const halfRoad = 3.6
/** As far out from its middle the drum rolls it; outside of that its shoulders begin. */
export const rolled = 2.85
/** The stretch that is made anew. */
export const stretch = { from: 4.5, to: 44.5 } as const
/** The trench runs across the road here. */
export const trench = { u: slideMiddle, half: .98, deep: .94, low: 9.0, high: 18.6 } as const
/** Its floor: how far below the middle of the road, falling to the left. */
export const trenchFloor = (v: number) => -trench.deep + .02 * (v - roadAcross)
/** Below the road the brook has its old bed down to the meadow, winding a little: where its middle is, so far across. */
export const brookAt = (v: number) => trench.u + .95 * sin((8.8 - v) * .55) * ramp(8.8 - v, .6, 4)
const brookEnds = .7
/** A bar of stones across that bed holds a pool below the pipe: so high. */
const sill = .5
/** The pond above the road, and the bank that still holds it. */
export const pond = { u: slideMiddle, v: 22.4, long: 4.3, wide: 2.9, deep: .78, bank: 19.3 } as const
/** How thick the new gravel is when it is rolled. */
export const layer = .12
export const roadHump = (u: number, v: number) => .12 * ramp(u, 17.5, 23.4) * (1 - ramp(u, 24.6, 32)) * (1 - ramp(abs(v - roadAcross), 3.0, 5.2))
/** How much of its thickness the new gravel has at a place: it meets the old road without a step, and its shoulders run down to the verge. */
export const crown = (u: number, v: number) => ramp(u - tongue(v, 1), stretch.from - .3, stretch.from + 4.4) * (1 - ramp(u + tongue(v, 8), stretch.to - 4.4, stretch.to + .3)) * (1 - ramp(abs(v - roadAcross), rolled, halfRoad + .5))
/** Its ends run out in tongues, so many metres short of the straight line. */
const tongue = (v: number, end: number) => 1.5 * noise(v * .62, end) + .5 * noise(v * 2.1, end + 3)
/** Heaps of gravel for the dozer: where, how wide, how high. */
export const heaps = [[15.6, 12.2, 1.9, .95], [18.2, 16.0, 2.0, 1.0], [21.4, 13.2, 2.1, 1.05], [24.2, 16.2, 1.9, .90], [26.6, 12.4, 2.0, 1.0], [29.6, 15.2, 2.1, 1.0], [32.2, 12.6, 1.7, .80]] as const

export type Stage = 0 | 1 | 2 | 3 | 4 | 5 | 6
/** 0 the slide; 1 cleared, with a trench and a pond; 2 the same, for the pipe; 3 stone over it; 4 heaps of gravel; 5 spread; 6 rolled. */
export function layRoad(field: EarthField, stage: Stage) {
  field.reset()
  if (!stage) { laySlide(field); return }
  const { natural, nx, cell, state } = field, road = natural[Math.round(roadAcross / cell) * nx + Math.round(slideMiddle / cell)]
  field.shape((u, v, k, out) => {
    const n = noise(u * 1.1, v * 1.1) * .6 + noise(u * 3.1, v * 3.1) * .4, own = natural[k], across = abs(v - roadAcross)
    let gone = scarDepth(u, v), loose = 0, gravel = 0, stone = .16 + .2 * n, clay = 0, wet = .35
    // What the machines pushed aside lies along both edges.
    const rest = slideDepth(u, v), left = rest * .42 * (1 - ramp(v, 8.6, 10.2)) * ramp(v, 3, 6.5), right = rest * .55 * ramp(v, 18.4, 20.8)
    loose = max(left, right) * (.7 + .6 * n)
    const inRoad = across < halfRoad + 1.1 && u > stretch.from - 1.5 && u < stretch.to + 1.5, torn = stage < 4 ? 1.8 * (noise(v * .55, 3 + (u > slideMiddle ? 9 : 0)) - .5) + .8 * (noise(v * 1.7, u * .9) - .5) : .5 * (noise(v * 1.3, u * .7) - .5), fresh = stage < 4 ? 2.6 : 0, edge = ramp(u + torn, stretch.from - 1.5 + fresh, stretch.from + .9 + 1.3 * fresh) * (1 - ramp(u + torn, stretch.to - .9 - 1.3 * fresh, stretch.to + 1.5 - fresh)) * (1 - ramp(across + .5 * (n - .5), halfRoad - .5, halfRoad + .4))
    // The slide has scoured the old road, deep in the middle and in streaks towards both ends.
    if (inRoad) { const deep = clamp01(edge * 1.5 - .55 * noise(u * .5, v * 2.1)); gone = max(gone, (.05 + .09 * n) * deep); loose = max(loose, .045 * deep * max(0, n - .32)); gravel = .55 * (1 - ramp(edge, .2, .9)) * (1 - ramp(across + .8 * (n - .5) + .5 * (noise(u * .8, 7) - .5), halfRoad - .2, halfRoad + .8)) }
    // The pond, dug into the foot of the hill by the brook itself.
    const p = hypot((u - pond.u) / (pond.long + .7 * (n - .5)), (v - pond.v) / (pond.wide + .5 * (n - .5)))
    if (p < 1.18) { const bowl = road - pond.deep + (max(0, p - .55) / .63) ** 2 * 1.35; if (own - gone + loose > bowl) { gone = max(gone, own - bowl); loose = .03; clay = .5; wet = .9 } }
    // The bank between the pond and the road.
    const b = ramp(v, 17.9, 19.0) * (1 - ramp(v, 19.4, 20.5)) * (1 - ramp(max(pond.u - u, u - pond.u - 5), 3.6, 5.4)), top = road + .30 + .10 * n
    if (b > .02 && (stage === 1 || stage === 2)) { const y = own - gone + loose, want = y + (top - y) * b; if (want > y) loose += want - y }
    // The trench.
    const du = abs(u - trench.u) + .10 * (n - .5), high = stage > 2 ? 20.4 : trench.high
    if (v > trench.low - 1.5 && v < high && du < 1.55) {
      const wall = ramp(du, trench.half, 1.5), floor = road + trenchFloor(v), y = own - gone + loose, cut = floor + (y - floor) * wall
      if (y > cut && (stage < 3 || v > 18.0 || v < 9.4)) { if (cut > own) { gone = 0; loose = cut - own } else { gone = own - cut + .15; loose = .15 } wet = .7; clay = wall < .5 ? .35 : .1 }
    }
    if (v < 9.7 && v > brookEnds) {
      const wide = ramp(9.7 - v, 0, 6), side = abs(u - brookAt(v)) + .35 * (n - .5), wall = ramp(side, .55 + .25 * wide, 1.5 + 1.0 * wide), floor = road + trenchFloor(v) - .03 * (9 - v) + .10 * (n - .5) + sill * Math.exp(-(((v - 4.7) / .6) ** 2)), y = own - gone + loose, want = y + (floor + (y - floor) * wall - y) * ramp(v, brookEnds, 2.6)
      if (y > want + .004) { if (want > own) { gone = 0; loose = want - own } else { gone = own - want + .15; loose = .15 } wet = max(wet, .8 * (1 - wall)); stone = max(stone, .75 * (1 - wall)); clay = 0 }
    }
    if (stage >= 3 && v > 9.2 && v < 18.4 && du < 1.7) { const over = .12 * (1 - ramp(du, .7, 1.7)); gone = max(gone, .5); loose = gone + over * (.7 + .6 * n); stone = .92; wet = .25; clay = 0 }
    if (stage >= 4 && inRoad) {
      let high = 0
      // The peacock's tail has left a thin coat and most of the hump; what is missing stands there in heaps.
      if (stage === 4) { high = (.045 + .05 * n + .88 * roadHump(u, v)) * edge; for (const [a, c, r, h] of heaps) { const d = hypot(u - a, v - c) / (r * (.92 + .16 * n)); high = max(high, high * .5 + h * max(0, 1 - d) ** .82 * (.94 + .12 * n)) } }
      else high = roadHump(u, v) * edge + (layer + (stage === 5 ? .10 * (n - .45) + .03 * sin(u * 5.1 + sin(v * 1.3)) : 0)) * crown(u, v)
      if (high > .015) { gravel = 1; loose = max(0, high + gone); stone = 0; wet = stage === 6 ? .55 : .2 }
    }
    if (loose < .012 && gone < .015) return false
    out.gone = gone
    out.loose = loose
    const soil = max(0, 1 - gravel - stone * (1 - gravel) - clay * (1 - gravel))
    out.mix[0] = gravel; out.mix[1] = soil * (1 - gravel); out.mix[2] = clay * (1 - gravel); out.mix[3] = stone * (1 - gravel)
    out.wet = wet
    return true
  })
  // Where a heap ends and a pit begins the ground is as high as it always was, but nobody would find grass there.
  const { h, loose } = field, reach = 3
  for (let j = reach; j < field.nz - reach; j++) for (let i = reach; i < nx - reach; i++) {
    const k = j * nx + i
    if (!state[4 * k + 1] || abs(h[k] - natural[k]) > .06 || loose[k] > .16) continue
    let high = false, low = false
    for (const n of [k - reach, k + reach, k - reach * nx, k + reach * nx, k - 1, k + 1, k - nx, k + nx]) { const d = h[n] - natural[n]; if (d > .05) high = true; else if (d < -.05) low = true }
    if (high && low) loose[k] = .17
  }
  // Driven ground is hard already, and what is rolled is as hard as it gets.
  for (let j = 0; j < field.nz; j++) for (let i = 0; i < nx; i++) {
    const u = i * cell, v = j * cell
    if (abs(v - roadAcross) > halfRoad + .9 || u < stretch.from - 1.5 || u > stretch.to + 1.5) continue
    const s = 4 * (j * nx + i)
    if (!state[s + 1]) continue
    state[s] = stage === 6 ? 255 : stage < 4 && abs(u - trench.u) > 1.7 ? 150 : 0
    state[s + 2] = stage === 6 ? 0 : 120
  }
}
/** The surface the finished road should have at a place of the field. */
export const roadTarget = (field: EarthField, u: number, v: number) => {
  const { nx, nz, cell, natural } = field, i = max(0, min(nx - 1, Math.round(u / cell))), j = max(0, min(nz - 1, Math.round(v / cell)))
  return natural[j * nx + i] + layer * crown(u, v) + roadHump(u, v)
}
