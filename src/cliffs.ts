import { rng } from './sound-kernel'

// The mountains answer. A blast or a horn goes out, meets the steep faces that
// can be seen from where you stand, and comes back from each of them: late by
// the way there and home, duller the further it went, and from its own side.
// The nearest great face gives one clear return after one and a quarter to two
// and a half seconds. What lies behind it rolls in after.

export interface Face {
  // Metres to the wall, and the way to it: x east, z south.
  readonly far: number
  readonly x: number
  readonly z: number
  // How much of a wall it is, 0 to 1.
  readonly size: number
}
type Height = (x: number, z: number) => number

export const nearest = 240, furthest = 500
export const returns = 3
const ways = 24, step = 40
const speedOfSound = 343

/** The best wall in one direction, or none: steep, high and in plain sight. */
export function wallTowards(height: Height, x: number, y: number, z: number, dx: number, dz: number): Face | undefined {
  let best: Face | undefined, sight = -Infinity, low = height(x + dx * (nearest - step), z + dz * (nearest - step))
  for (let d = nearest; d <= furthest; d += step) {
    const top = height(x + dx * d, z + dz * d), up = (top - y) / d, steep = (top - low) / step
    // Only what rises above everything nearer gets any of the sound.
    if (up > sight && steep > .1) {
      const size = Math.min(1, (steep - .1) / .6) * Math.min(1, Math.max(0, up) / .3)
      // A nearer wall is worth more than a higher one behind it.
      if (size * nearest / d > (best ? best.size * nearest / best.far : .02)) best = {far: d - step / 2, x: dx, z: dz, size}
    }
    sight = Math.max(sight, up)
    low = top
  }
  return best
}

/** Up to three walls that lie apart in direction and in time, the first back first. */
export function chosen(found: readonly (Face | undefined)[]): Face[] {
  const out: Face[] = []
  for (const face of found.filter(f => f !== undefined).sort((a, b) => b.size - a.size)) {
    if (out.length >= returns) break
    if (out.every(o => o.x * face.x + o.z * face.z < .72 && Math.abs(o.far - face.far) > 40)) out.push(face)
  }
  return out.sort((a, b) => a.far - b.far)
}

/** Looks round a little at a time: two directions a call, the whole circle in twelve. */
export class CliffScan {
  private readonly found: (Face | undefined)[] = Array(ways).fill(undefined)
  private turn = 0
  faces: readonly Face[] = []
  look(height: Height, x: number, y: number, z: number) {
    for (let i = 0; i < 2; i++) {
      const a = this.turn * 2 * Math.PI / ways
      this.found[this.turn] = wallTowards(height, x, y, z, Math.cos(a), Math.sin(a))
      this.turn = (this.turn + 1) % ways
    }
    if (!this.turn) this.faces = chosen(this.found)
  }
  reset() { this.found.fill(undefined); this.turn = 0; this.faces = [] }
}

export interface Return { readonly seconds: number; readonly hz: number; readonly gain: number; readonly pan: number }
/** What comes back, for an ear that has rightX, rightZ on its right side. On
 *  open ground the fell across the fjord still answers, once and from far away. */
export function returnsOf(faces: readonly Face[], rightX: number, rightZ: number): Return[] {
  const all = faces.length ? faces : [{far: 300, x: 0, z: -1, size: .4}]
  return all.map(({far, x, z, size}, i) => ({
    seconds: 2 * far / speedOfSound,
    // The air has eaten the top, more for every metre.
    hz: Math.max(420, 1500 * Math.exp(-(far - nearest) / 330)),
    gain: (i ? .5 : .8) * Math.sqrt(Math.max(.35, size)) * Math.sqrt(300 / far),
    pan: Math.max(-.85, Math.min(.85, .9 * (x * rightX + z * rightZ))),
  }))
}

// A face is hundreds of ledges, not a mirror: every return is spread over a
// third of a second, the two ears apart. Drawn once, no louder than a click.
export function ledges(rate: number, seconds = .42): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const n = Math.round(seconds * rate), random = rng(624)
  const ears: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [new Float32Array(n), new Float32Array(n)]
  for (let i = 0; i < 70; i++) {
    const late = i ? random() ** 1.7 * (seconds - .03) : 0, size = (i ? .55 : 1) * Math.exp(-late * 9) * (random() < .5 && i ? -1 : 1)
    const side = i ? random() * 2 - 1 : 0, at = Math.round(late * rate), round = Math.round(rate * (.0002 + .004 * late))
    for (let ear = 0; ear < 2; ear++) for (let k = 0; k <= round; k++) if (at + k < n)
      ears[ear][at + k] += size * (1 + (ear ? side : -side) * .8) / (round + 1)
  }
  const energy = ears.reduce((sum, e) => sum + e.reduce((a, v) => a + v * v, 0), 0)
  for (const e of ears) for (let i = 0; i < n; i++) e[i] /= Math.sqrt(energy / 2)
  return ears
}
