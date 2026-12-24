import type { P } from '../../body-mesh'

// The motocross track in the gravel pit, east of Áin where a brook comes off the
// mountain. Everything about its shape is here and nothing about how it looks:
// where the middle runs, how high the earth is heaped, how a bend is banked, and
// the ruts that every wheel digs. s is metres along the middle, lat metres to the
// right of it. The pit lies on the slope, so the lanes stand over one another like
// the rows of a grandstand.

export const origin = { x: 80, z: -1165 }
export const racingHalf = 4.6, shoulder = 7.4
const step = .5, tau = 2 * Math.PI
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** u runs north towards the sea, v uphill towards the mountain. */
type Leg = { line: number } | { arc: number, turn: number }
const legs: Leg[] = [
  { line: 150 }, { arc: 14, turn: 180 }, { line: 125 }, { arc: 13, turn: -180 }, { line: 125 }, { arc: 13, turn: 180 }, { line: 150 },
  { arc: 18, turn: 90 }, { line: 44 }, { arc: 18, turn: 90 },
]
const from = { u: -70, v: -40 }

function middle() {
  const u: number[] = [], v: number[] = [], heading: number[] = []
  let x = from.u, y = from.v, a = 0
  // Straights and arcs first, in quarter metres; the joints are eased below.
  const fine = .25, h: number[] = []
  for (const leg of legs) {
    if ('line' in leg) for (let k = 0; k < Math.round(leg.line / fine); k++) h.push(a)
    else {
      const sweep = leg.turn * Math.PI / 180, n = Math.round(Math.abs(sweep) * leg.arc / fine)
      for (let k = 0; k < n; k++) h.push(a + sweep * (k + .5) / n)
      a += sweep
    }
  }
  // A rider turns in gently: the heading is evened over eleven metres.
  const n = h.length, reach = 22, eased = h.map((_, i) => {
    let sum = 0, weight = 0
    for (let k = -reach; k <= reach; k++) {
      const j = (i + k + n) % n, w = 1 + Math.cos(Math.PI * k / (reach + 1)), wrap = i + k >= n ? a : i + k < 0 ? -a : 0
      sum += w * (h[j] + wrap)
      weight += w
    }
    return sum / weight
  })
  for (let i = 0; i < n; i++) {
    u.push(x); v.push(y); heading.push(eased[i])
    x += Math.cos(eased[i]) * fine
    y += Math.sin(eased[i]) * fine
  }
  // What the easing took off the bends is spread over the whole lap, so that it closes.
  const du = x - from.u, dv = y - from.v
  const at = u.map((_, i) => ({ u: u[i] - du * i / n, v: v[i] - dv * i / n }))
  return { at, heading, length: n * fine, turn: a }
}
const line = middle()

export const lapLength = line.length
const count = Math.round(lapLength / step)
const px = new Float32Array(count), pz = new Float32Array(count), fx = new Float32Array(count), fz = new Float32Array(count), bend = new Float32Array(count)
for (let i = 0; i < count; i++) {
  const a = line.at[2 * i], b = line.at[(2 * i + 2) % line.at.length], c = line.at[(2 * i - 2 + line.at.length) % line.at.length]
  px[i] = origin.x + a.v
  pz[i] = origin.z - a.u
  let dx = b.v - c.v, dz = c.u - b.u
  const l = Math.hypot(dx, dz)
  dx /= l; dz /= l
  fx[i] = dx; fz[i] = dz
}
for (let i = 0; i < count; i++) {
  const j = (i + 1) % count, k = (i - 1 + count) % count
  bend[i] = (fx[k] * fz[j] - fz[k] * fx[j]) / (2 * step)
}
export const wrap = (s: number) => s - Math.floor(s / lapLength) * lapLength
const tabled = (table: Float32Array, s: number) => {
  const t = wrap(s) / step, i = Math.floor(t) % count
  return mix(table[i], table[(i + 1) % count], t - Math.floor(t))
}
/** To the right positive, one over metres. */
export const curveAt = (s: number) => tabled(bend, s)

export interface Spot { x: number, z: number, fx: number, fz: number }
export function spotAt(s: number, lat: number, out: Spot = { x: 0, z: 0, fx: 0, fz: 0 }): Spot {
  const dx = tabled(fx, s), dz = tabled(fz, s), l = Math.hypot(dx, dz)
  out.fx = dx / l; out.fz = dz / l
  out.x = tabled(px, s) - out.fz * lat
  out.z = tabled(pz, s) + out.fx * lat
  return out
}

// ---- heaps of earth along the lap ----
export interface Jump {
  id: 'brook' | 'table' | 'digger' | 'ford' | 'step' | 'leap' | 'drop'
  /** Where the wheels leave, how high the lip stands, how long the face is and how steep it ends. */
  lip: number, high: number, run: number, angle: number
  /** The slope that catches them. */
  land: readonly [from: number, to: number]
  /** Metres a second that bring somebody there who does nothing else. */
  pace: number
  /** Room for a big trick. */
  big: number
}
export const jumps: readonly Jump[] = [
  { id: 'brook', lip: 47, high: 1.7, run: 7.5, angle: 26, land: [64, 71], pace: 14.2, big: .5 },
  { id: 'table', lip: 97, high: 2.2, run: 8.5, angle: 29, land: [113.5, 121], pace: 15.4, big: .7 },
  { id: 'digger', lip: 249, high: 2.5, run: 8.5, angle: 31, land: [266, 275], pace: 14.8, big: .8 },
  { id: 'ford', lip: 402, high: 1.4, run: 8, angle: 25, land: [412.4, 418], pace: 12.5, big: .3 },
  { id: 'step', lip: 548, high: 2.7, run: 9, angle: 31, land: [561, 572], pace: 14, big: .5 },
  { id: 'leap', lip: 591, high: 4.6, run: 7, angle: 19, land: [628.8, 645], pace: 19.5, big: 1 },
  { id: 'drop', lip: 716, high: 1.9, run: 8, angle: 25, land: [736, 747], pace: 15.5, big: .9 },
]
export const tunnel = [457, 478] as const
export const rhythm = [204, 234] as const, whoops = [423, 451] as const

const profile = new Float32Array(Math.round(lapLength / .25))
{
  const put: [number, number][] = []
  const face = (j: Jump, foot: number) => {
    const rise = j.high - foot, p = clamp(Math.tan(j.angle * Math.PI / 180) * j.run / rise - 1, 0, 1)
    for (let k = 0; k <= 16; k++) { const t = k / 16; put.push([j.lip - j.run * (1 - t), foot + rise * ((1 - p) * t + p * t * t)]) }
  }
  const of = (id: Jump['id']) => jumps.find(j => j.id === id)!
  put.push([0, 0])
  face(of('brook'), 0)
  put.push([48.6, .5], [51, -1], [53.5, -1.65], [56.5, -1.65], [59, -.9], [61, .8], [62.6, 1.55], [64, 1.6], [67, 1.02], [70.4, .22], [72.5, 0])
  face(of('table'), 0)
  put.push([97.6, 2.18], [112.4, 2.15], [114, 1.95], [120.2, .28], [122.5, 0], [203.9, 0])
  for (let s = rhythm[0]; s <= rhythm[1]; s += .5) put.push([s, .5 * 1.05 * (1 - Math.cos(tau * (s - rhythm[0]) / 7.5))])
  face(of('digger'), 0)
  put.push([250.4, .9], [252, -.15], [261, -.15], [263.4, 1.3], [264.8, 2.05], [266.4, 2.1], [269.5, 1.35], [273.6, .28], [276, 0], [281, .1], [283.4, .42], [295, .42], [297.5, .1], [300, 0])
  put.push([379, 0], [383, -.5], [387, -.98], [392.6, -1.02])
  face(of('ford'), -.92)
  put.push([403.2, .6], [404.8, 0], [408.8, 0], [410.6, .95], [412.2, 1.1], [417, .22], [419.5, 0], [422.9, 0])
  for (let s = whoops[0]; s <= whoops[1]; s += .25) put.push([s, .5 * .44 * (1 - Math.cos(tau * (s - whoops[0]) / 3.5)) * smooth(whoops[0], whoops[0] + 4, s)])
  put.push([whoops[1] + .3, 0])
  face(of('step'), 0)
  put.push([549.4, 1.3], [551.2, .6], [556.4, .7], [558.6, 2.3], [560, 3.35], [561.4, 3.5], [570, 3.4], [583.9, 3.4])
  face(of('leap'), 3.4)
  put.push([592.4, 2.6], [594.6, .4], [596.5, 0], [615.5, 0], [618, -1], [619.8, -1.6], [622.2, -1.55], [624, -.6], [625.9, 1.5], [627.4, 2.5], [629.2, 2.6], [635, 1.75], [644, .32], [648, 0])
  face(of('drop'), 0)
  put.push([717.2, 1], [718.8, .1], [731.4, .1], [733.4, 1.35], [735, 1.95], [736.8, 1.9], [741, 1.05], [746, .15], [748, 0], [lapLength, 0])
  let k = 0
  const raw = Float32Array.from(profile, (_, i) => {
    const s = i * .25
    while (k < put.length - 2 && put[k + 1][0] < s) k++
    const [a, h] = put[k], [b, g] = put[k + 1]
    return h + (g - h) * clamp((s - a) / Math.max(1e-6, b - a))
  })
  // Earth has no edges sharper than a shovel leaves them.
  for (let i = 0; i < profile.length; i++) profile[i] = (raw[(i - 1 + profile.length) % profile.length] + 2 * raw[i] + raw[(i + 1) % profile.length]) / 4
}
export function heapAt(s: number) {
  const t = wrap(s) / .25, i = Math.floor(t) % profile.length
  return mix(profile[i], profile[(i + 1) % profile.length], t - Math.floor(t))
}

const bank = new Float32Array(count)
for (let i = 0; i < count; i++) {
  let sum = 0
  for (let k = -9; k <= 9; k++) sum += bend[(i + k + count) % count]
  bank[i] = clamp(sum / 19 * 13.5, -1, 1)
}
/** -1 to 1: how much of a wall the bend has, and which way it turns. */
export const bankAt = (s: number) => tabled(bank, s)

/** Heaped earth over the flat of the lane, without the ruts. */
export function earthAt(s: number, lat: number) {
  const b = bankAt(s), out = -lat * Math.sign(b || 1), a = Math.abs(b), w = Math.abs(lat)
  const wall = a * (2.75 * smooth(-1.5, 6.6, out) ** 1.55 - .22 * smooth(0, 4, -out))
  // Jumps narrow a little towards their shoulders; a windrow of loose earth lies along both sides.
  const heap = heapAt(s), side = heap > 0 ? 1 - .85 * smooth(racingHalf + .3, shoulder - .4, w) : 1 - .25 * smooth(racingHalf, shoulder, w)
  const windrow = .24 * Math.exp(-(((w - racingHalf - .35) / .42) ** 2)) * (1 - a) * (.7 + .3 * Math.sin(s * 1.7 + Math.sign(lat) * 2) * Math.sin(s * .53))
  return heap * side + wall + windrow
}

// ---- the land it lies on ----
export type Height = (x: number, z: number) => number
export interface Land { height: Height, brook: Height }
export const reachU = [-128, 118] as const, reachV = [-70, 74] as const
const cell = 2, cols = Math.round((reachU[1] - reachU[0]) / cell) + 1, rows = Math.round((reachV[1] - reachV[0]) / cell) + 1

/** What the diggers piled up: along, up the slope, how wide, how high. */
export const heaps: readonly (readonly [u: number, v: number, wide: number, high: number])[] = [
  [100, -52, 13, 5.5], [106, 46, 11, 4.2], [-112, -20, 15, 6.5], [-108, 56, 10, 3.6], [40, -56, 8, 2.2], [104, 0, 12, 4.8], [-60, 58, 9, 2.6],
]
/** Earth banks for the crowd: from, to, how far up the slope, how high. */
export const banks: readonly (readonly [from: number, to: number, v: number, high: number])[] = [
  [-58, -26, -26, 1.5], [-4, 72, -26, 1.7], [-56, -27, 1, 1.5], [-3, 58, 1, 1.6], [-54, -27, 27, 1.4], [-3, 60, 27, 1.5], [-52, -28, -53.5, .9], [-2, 30, -54.5, 1.0],
]
/** Ruts: a sheet of the lane rolled out flat. One row is a hand's breadth of the lap, one column a finger of its width. */
export const rutRows = 2048, rutColumns = 96
const rutSpan = 2 * 5.2
/** Places across the lane, and how far apart, where the bank of the brook is asked for. */
const across = 17, apart = 2 * shoulder / (across - 1)

export class Pit {
  private readonly base = new Float32Array(cols * rows)
  private readonly level = new Float32Array(count)
  private readonly brookAway = new Float32Array(cols * rows)
  /** Metres that the wheels have dug (negative) and thrown up beside it. */
  readonly ruts = new Float32Array(rutRows * rutColumns)
  /** Rows that changed since somebody last looked. */
  readonly stale: number[] = []
  private readonly marked = new Uint8Array(rutRows)
  /** Earth on top of the lane where the bank of the brook would come up through it. */
  private readonly cover = new Float32Array(count * across)

  constructor(private readonly land: Land) {
    const raw = new Float32Array(cols * rows)
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = origin.x + reachV[0] + j * cell, z = origin.z - reachU[0] - i * cell
      raw[j * cols + i] = land.height(x, z)
      this.brookAway[j * cols + i] = land.brook(x, z)
    }
    // Filled up level: nowhere below the land, and as even as a digger makes it.
    const top = new Float32Array(cols * rows), swap = new Float32Array(cols * rows)
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let h = -Infinity
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) h = Math.max(h, raw[clamp(j + b, 0, rows - 1) * cols + clamp(i + a, 0, cols - 1)])
      top[j * cols + i] = h + 1.2
    }
    for (let pass = 0; pass < 14; pass++) {
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const at = (a: number, b: number) => top[clamp(j + b, 0, rows - 1) * cols + clamp(i + a, 0, cols - 1)]
        swap[j * cols + i] = Math.max(raw[j * cols + i] + 1.1, (4 * at(0, 0) + at(1, 0) + at(-1, 0) + at(0, 1) + at(0, -1)) / 8)
      }
      top.set(swap)
    }
    this.base.set(top)
    for (let i = 0; i < count; i++) this.level[i] = this.filled(px[i], pz[i])
    for (let pass = 0; pass < 40; pass++) {
      const was = this.level.slice()
      for (let i = 0; i < count; i++) this.level[i] = (was[(i - 3 + count) % count] + was[(i + 3) % count] + 2 * was[i]) / 4
    }
    const need = new Float32Array(count * across)
    for (let i = 0; i < count; i++) for (let j = 0; j < across; j++) {
      const s = i * step, lat = (j - (across - 1) / 2) * apart, x = px[i] - fz[i] * lat, z = pz[i] + fx[i] * lat
      if (this.brook(x, z) < 16) need[i * across + j] = Math.max(0, land.height(x, z) + .45 - this.level[i] - earthAt(s, lat))
    }
    // The highest need of a metre round about, and then evened: a bank, not a step.
    for (let i = 0; i < count; i++) for (let j = 0; j < across; j++) {
      let h = 0
      for (let a = -3; a <= 3; a++) for (let b = -1; b <= 1; b++) h = Math.max(h, need[((i + a + count) % count) * across + clamp(j + b, 0, across - 1)])
      this.cover[i * across + j] = h
    }
    for (let pass = 0; pass < 3; pass++) {
      const was = this.cover.slice(), at = (i: number, j: number) => was[((i + count) % count) * across + clamp(j, 0, across - 1)]
      for (let i = 0; i < count; i++) for (let j = 0; j < across; j++) this.cover[i * across + j] = (2 * at(i, j) + at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) / 6
    }
    // A sharp eye sees a rut on the first lap already: the crew has ridden it in.
    for (const [at, deep] of [[-1.35, .055], [.95, .045]]) for (let row = 0; row < rutRows; row++)
      this.press(row, at + .5 * Math.sin(row * .021 + at) + .2 * Math.sin(row * .07), deep * (.7 + .3 * Math.sin(row * .11 + at * 3)), .3)
  }

  private grid(table: Float32Array, x: number, z: number) {
    const u = clamp((origin.z - z - reachU[0]) / cell, 0, cols - 1.001), v = clamp((x - origin.x - reachV[0]) / cell, 0, rows - 1.001)
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * cols + i
    return mix(mix(table[k], table[k + 1], a), mix(table[k + cols], table[k + cols + 1], a), b)
  }
  private filled(x: number, z: number) { return this.grid(this.base, x, z) }
  /** Metres from the middle of the brook. */
  brook(x: number, z: number) { return this.grid(this.brookAway, x, z) }

  /** The flat of the lane, as if nobody had heaped anything on it. */
  floor(s: number) { return tabled(this.level, s) }
  /** Everything the wheels stand on. */
  height(s: number, lat: number) { return this.shape(s, lat) + this.rut(s, lat) }
  /** Without the ruts, for the shape of the mesh. */
  shape(s: number, lat: number) { return this.floor(s) + earthAt(s, lat) + this.covered(s, lat) }
  private covered(s: number, lat: number) {
    const t = wrap(s) / step, v = clamp(lat / apart + (across - 1) / 2, 0, across - 1.001), i = Math.floor(t) % count, j = Math.floor(v), a = v - j, k = i * across + j, l = (i + 1) % count * across + j, c = this.cover
    return mix(mix(c[k], c[k + 1], a), mix(c[l], c[l + 1], a), t - Math.floor(t))
  }

  rut(s: number, lat: number) {
    const v = (lat / rutSpan + .5) * rutColumns - .5
    if (v < 0 || v >= rutColumns - 1) return 0
    const t = wrap(s) / lapLength * rutRows, j = Math.floor(t), i = Math.floor(v), a = v - i, b = t - j, k = (j % rutRows) * rutColumns + i, l = ((j + 1) % rutRows) * rutColumns + i, r = this.ruts
    return mix(mix(r[k], r[k + 1], a), mix(r[l], r[l + 1], a), b)
  }
  private press(row: number, lat: number, deep: number, wide: number) {
    const v = (lat / rutSpan + .5) * rutColumns - .5, reach = Math.ceil(wide * 2.4 / rutSpan * rutColumns), k = row * rutColumns
    if (!this.marked[row]) { this.marked[row] = 1; this.stale.push(row) }
    for (let i = Math.max(1, Math.floor(v - reach)); i <= Math.min(rutColumns - 2, Math.ceil(v + reach)); i++) {
      const d = Math.abs(i - v) / rutColumns * rutSpan / wide
      // A groove with a lip on both sides: what is pressed out has to go somewhere.
      const groove = d < 1 ? -((1 - d * d) ** 1.5) : 0, lip = .42 * Math.exp(-(((d - 1.25) / .34) ** 2))
      const r = this.ruts[k + i], room = groove < 0 ? clamp((r + .17) / .12) : clamp((.12 - r) / .1)
      this.ruts[k + i] = r + deep * (groove + lip) * room
    }
  }
  /** A wheel rolled from one place to the next. */
  roll(s0: number, s1: number, lat: number, deep: number, wide = .2) {
    if (Math.abs(lat) > 5) return
    const rate = rutRows / lapLength
    let a = Math.floor(wrap(s0) * rate), n = Math.min(24, Math.floor(s1 * rate) - Math.floor(s0 * rate))
    for (; n > 0; n--) {
      a = (a + 1) % rutRows
      this.press(a, lat, deep, wide)
    }
  }
  /** Somebody has looked at the rows that changed. */
  seen() { for (const row of this.stale) this.marked[row] = 0; this.stale.length = 0 }

  /** Long banks between the lanes, where people stand. */
  private bankFor(u: number, v: number) {
    let h = 0
    for (const [a, b, m, high] of banks) h = Math.max(h, high * smooth(5.6, 2.2, Math.abs(v - m)) * smooth(a - 6, a, u) * smooth(b + 6, b, u))
    return h
  }
  /** Spoil heaps where nobody rides: 0 to 1 of their height. */
  heap(x: number, z: number) {
    let h = 0
    for (const [u, v, r] of heaps) { const d = Math.hypot(origin.z - z - u, x - origin.x - v) / r; if (d < 1) h = Math.max(h, (1 - d) * (1 - .25 * d)) }
    return h
  }
  /** Metres in from where the digging stopped. Nobody digs along a ruler. */
  hem(x: number, z: number) {
    const u = origin.z - z, v = x - origin.x, a = Math.min(u - reachU[0], reachU[1] - u), b = Math.min(v - reachV[0], reachV[1] - v), r = 26
    const round = a < r && b < r ? r - Math.hypot(r - a, r - b) : Math.min(a, b)
    return round - 5 * (1 + Math.sin(x * .083 + 1.1 * Math.sin(z * .041)) * Math.sin(z * .071 + 1.3 * Math.sin(x * .037))) - 1.6 * (1 + Math.sin(x * .29 + z * .11) * Math.sin(z * .33 - x * .07))
  }
  /** The ground beside the lanes: gravel flats, heaps, and the brook left open. */
  outfield(x: number, z: number) {
    const u = origin.z - z, v = x - origin.x, edge = this.hem(x, z)
    const land = this.land.height(x, z), brook = this.brook(x, z), wet = smooth(4.6, 9.5, brook)
    let y = this.filled(x, z) + .16 * Math.sin(x * .31 + z * .17) * Math.sin(z * .23 - x * .11) + .07 * Math.sin(x * 1.1) * Math.sin(z * .9)
    for (const [u, v, r, h] of heaps) { const d = Math.hypot(origin.z - z - u, x - origin.x - v) / r; if (d < 1) y += h * smooth(0, 1, 1 - d + .08 * Math.sin(x * 1.3 + z * .9) * (1 - d)) }
    y += this.bankFor(u, v)
    // The old bank is blue and wet: the gravel lies over it, down to the water.
    const over = smooth(0, 11, edge), bank = land + mix(-.9, .24, smooth(2.4, 4.4, brook) * over) - 1.4 * smooth(18, 30, brook)
    y = Math.max(mix(land - .9, y, over * wet), bank)
    const near = nearest(x, z)
    if (near.away < shoulder + 5) {
      const inside = near.away < shoulder
      // Under the lane it hides, at its shoulder it meets it.
      const edgeY = this.shape(near.s, clamp(near.lat, -shoulder, shoulder))
      y = inside ? edgeY - .12 - .5 * smooth(shoulder - .2, shoulder - 1.6, near.away) : Math.max(mix(edgeY - .06, y, smooth(shoulder, shoulder + 5, near.away)), bank)
    }
    return y
  }
  /** Lane or field, whatever is on top. */
  ground(x: number, z: number) {
    const u = origin.z - z, v = x - origin.x
    if (u < reachU[0] || u > reachU[1] || v < reachV[0] || v > reachV[1]) return this.land.height(x, z)
    const near = nearest(x, z)
    return near.away < shoulder ? this.height(near.s, near.lat) : Math.max(this.outfield(x, z), this.land.height(x, z))
  }
}

// ---- which part of the lap is nearest ----
const buckets = new Map<number, number[]>(), room = 8
const key = (i: number, j: number) => i * 4096 + j
for (let i = 0; i < count; i += 2) {
  const a = Math.floor(px[i] / room), b = Math.floor(pz[i] / room)
  for (let p = -2; p <= 2; p++) for (let q = -2; q <= 2; q++) {
    const k = key(a + p, b + q)
    let list = buckets.get(k)
    if (!list) buckets.set(k, list = [])
    list.push(i)
  }
}
export interface Near { s: number, lat: number, away: number }
const none: Near = { s: 0, lat: 0, away: Infinity }
export function nearest(x: number, z: number): Near {
  const list = buckets.get(key(Math.floor(x / room), Math.floor(z / room)))
  if (!list) return none
  let best = Infinity, at = 0
  for (const i of list) { const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2; if (d < best) { best = d; at = i } }
  const dx = x - px[at], dz = z - pz[at], along = dx * fx[at] + dz * fz[at], lat = -dx * fz[at] + dz * fx[at]
  return { s: wrap(at * step + along / Math.max(.35, 1 - lat * bend[at])), lat, away: Math.sqrt(best) < 1 ? Math.abs(lat) : Math.max(Math.abs(lat), Math.sqrt(best) - 1) }
}

// ---- how fast a careful rider goes ----
const pace = new Float32Array(count)
{
  for (let i = 0; i < count; i++) pace[i] = Math.min(21.5, Math.sqrt(12.5 / Math.max(.02, Math.abs(bank[i]) / 13.5)))
  const cap = (a: number, b: number, v: number) => { for (let s = a; s <= b; s += step) { const i = Math.round(wrap(s) / step) % count; pace[i] = Math.min(pace[i], v) } }
  for (const j of jumps) cap(j.lip - 5, j.lip, j.pace)
  cap(rhythm[0], rhythm[1], 12)
  cap(whoops[0], whoops[1], 13.5)
  for (let pass = 0; pass < 2; pass++) for (let i = count - 1; i >= 0; i--) pace[i] = Math.min(pace[i], Math.sqrt(pace[(i + 1) % count] ** 2 + 2 * 6.5 * step))
}
export const paceAt = (s: number) => tabled(pace, s)
/** The line that swings wide into a bend and rides its wall. */
export const lineAt = (s: number) => -2.7 * bankAt(s + 4)

export const place = (pit: Pit, s: number, lat: number, up = 0): P => { const p = spotAt(s, lat); return [p.x, pit.height(s, lat) + up, p.z] }
