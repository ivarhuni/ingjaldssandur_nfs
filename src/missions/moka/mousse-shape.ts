import * as T from 'three'

// What every soft body here is made of: folds that swell and meet, stalks that stick out, and springs.

export const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
export const mix = (a: number, b: number, u: number) => a + (b - a) * u
export const soft = (a: number, b: number, v: number) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u) }
/** The same throws every time. */
export function dice(seed: number) { let s = (seed * 7919 + 17) | 0; const roll = () => ((s = Math.imul(s, 1664525) + 1013904223 | 0) >>> 0) / 4294967296; roll(); roll(); return roll }

/** Round cushions over a shape that press against each other: how far each place stands out, and how deep it lies in a crease. */
export function folds(at: ArrayLike<number>, count: number, wide: number, flat: number, roll: () => number, out: Float32Array, crease: Float32Array) {
  const middles: number[] = [], near = (wide * .82) ** 2
  for (let tries = 0; tries < count * 3; tries++) {
    const i = Math.floor(roll() * count) * 3, x = at[i] + (roll() - .5) * wide * .3, y = (at[i + 1] + (roll() - .5) * wide * .3) * flat, z = at[i + 2] + (roll() - .5) * wide * .3
    let free = true
    for (let k = 0; k < middles.length && free; k += 4) free = (middles[k] - x) ** 2 + (middles[k + 1] - y) ** 2 + (middles[k + 2] - z) ** 2 > near
    if (free) middles.push(x, y, z, .82 + .36 * roll())
  }
  for (let i = 0; i < count; i++) {
    const x = at[3 * i], y = at[3 * i + 1] * flat, z = at[3 * i + 2]
    let sum = 0, first = -9, second = -9
    for (let k = 0; k < middles.length; k += 4) {
      const v = middles[k + 3] - ((middles[k] - x) ** 2 + (middles[k + 1] - y) ** 2 + (middles[k + 2] - z) ** 2) / (wide * wide)
      if (v < -1.5) continue
      sum += Math.exp(9 * v)
      if (v > first) { second = first; first = v } else if (v > second) second = v
    }
    out[i] = Math.log(sum + 1e-9) / 9 - .62
    crease[i] = 1 - soft(.02, .42, first - second)
  }
}

/** Stalks of hay: thin, a little bent, half buried. Each belongs to one corner of the body and goes where that goes. */
export interface Stalks { readonly count: number, readonly root: Uint32Array, readonly off: Float32Array, readonly tip: Float32Array }
export const stalkCorners = 9
export function stalks(many: number, count: number, from: (i: number) => boolean, long: readonly [number, number], thick: number, normal: ArrayLike<number>, roll: () => number, index: number[], first: number): Stalks {
  const root = new Uint32Array(many), off = new Float32Array(many * stalkCorners * 3), tip = new Float32Array(many * stalkCorners)
  const n = new T.Vector3(), way = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3(), p = new T.Vector3()
  for (let s = 0; s < many; s++) {
    let i = 0
    for (let tries = 0; tries < 60; tries++) { i = Math.floor(roll() * count); if (from(i)) break }
    root[s] = i
    n.set(normal[3 * i], normal[3 * i + 1], normal[3 * i + 2])
    way.set(roll() - .5, roll() - .5, roll() - .5); way.addScaledVector(n, -way.dot(n)).normalize()
    // Most lie on it, one in five stands.
    const stands = roll() < .2 ? .8 + .5 * roll() : .10 + .22 * roll()
    way.addScaledVector(n, stands).normalize()
    side.crossVectors(way, n).normalize(); up.crossVectors(side, way)
    const length = mix(long[0], long[1], roll() ** 1.4), bend = (roll() - .5) * .7 * length, t = thick * (.8 + .4 * roll())
    for (let ring = 0; ring < 3; ring++) for (let c = 0; c < 3; c++) {
      const u = ring / 2, a = c * 2.0944, r = t * (ring === 2 ? .55 : 1), k = s * stalkCorners + ring * 3 + c
      p.copy(way).multiplyScalar(length * (u * 1.18 - .18)).addScaledVector(side, Math.cos(a) * r + bend * u * u).addScaledVector(up, Math.sin(a) * r)
      p.toArray(off, 3 * k)
      tip[k] = u * u
      if (ring < 2) { const at = first + k, b = first + s * stalkCorners + ring * 3 + (c + 1) % 3; index.push(at, b, at + 3, b, b + 3, at + 3) }
    }
    const e = first + s * stalkCorners + 6
    index.push(e, e + 1, e + 2)
  }
  return { count: many, root, off, tip }
}

/** A weight on a spring: rate in swings a second, still after so many seconds. */
export class Spring {
  at = 0
  go = 0
  constructor(public rate: number, public still = .9) {}
  step(dt: number, pull = 0) {
    const w = 2 * Math.PI * this.rate, d = 2 * 3.6 / this.still
    this.go += (pull - w * w * this.at - d * this.go) * dt
    this.at += this.go * dt
  }
  get quiet() { return Math.abs(this.at) < 4e-4 && Math.abs(this.go) < 4e-3 }
  rest() { this.at = this.go = 0 }
}
