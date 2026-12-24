// What a car can run into, and where it touches: the car as an oblong with four
// corners and a roof, everything that stands in the valley as an oblong or a
// post, both turned as they really are. Asked 120 times a second, so at 230 km/h
// a car has moved half a metre between two answers and nothing is passed through.
// Pure: no three.js and no DOM.

/** Something that stands. yaw is three's rotation.y: its own x points to (cos, -sin), its own z to (sin, cos). */
export interface Solid {
  x: number, z: number, cos: number, sin: number
  /** Half its size across and along. A post is round and has hx only. */
  hx: number, hz: number, round: boolean
  /** Heights of its foot and its top in the valley. */
  low: number, high: number
  /** From its middle to its farthest corner. */
  reach: number
  /** False while it is somewhere else, up in the sky for instance. */
  on: boolean
  /** Its number among all that stand. */
  id: number
}
export function solid(id: number, x: number, z: number, yaw: number, hx: number, hz: number, low: number, high: number, round = false): Solid {
  return { id, x, z, cos: Math.cos(yaw), sin: Math.sin(yaw), hx, hz: round ? hx : hz, low, high, round, reach: round ? hx : Math.hypot(hx, hz), on: true }
}

/** The car, level: its middle, the way it points, half its breadth and length, and the heights of its floor and roof. */
export interface Hull { x: number, z: number, fx: number, fz: number, wide: number, long: number, low: number, high: number }
/** The way out for the car, how far, and the point where they met. */
export interface Touch { nx: number, nz: number, deep: number, px: number, pz: number }

/** Do they touch? The answer is written into out; the way out points from the thing to the car. */
export function touching(car: Hull, s: Solid, out: Touch) {
  if (car.high < s.low || car.low > s.high) return false
  const dx = s.x - car.x, dz = s.z - car.z
  const all = s.reach + car.wide + car.long
  if (dx * dx + dz * dz > all * all) return false
  // Right of the car, for a car that points along (fx, fz).
  const rx = -car.fz, rz = car.fx
  const u = dx * car.fx + dz * car.fz, v = dx * rx + dz * rz
  if (s.round) {
    const cu = Math.max(-car.long, Math.min(car.long, u)), cv = Math.max(-car.wide, Math.min(car.wide, v)), a = u - cu, b = v - cv, d = Math.hypot(a, b)
    if (d >= s.hx) return false
    if (d > 1e-6) {
      const n = 1 / d
      out.nx = -(a * car.fx + b * rx) * n; out.nz = -(a * car.fz + b * rz) * n
      out.deep = s.hx - d
    } else {
      // Its middle is already under the car: out by the shorter way.
      const front = car.long - Math.abs(u), side = car.wide - Math.abs(v)
      if (front < side) { const k = u < 0 ? 1 : -1; out.nx = car.fx * k; out.nz = car.fz * k; out.deep = front + s.hx }
      else { const k = v < 0 ? 1 : -1; out.nx = rx * k; out.nz = rz * k; out.deep = side + s.hx }
    }
    out.px = s.x + out.nx * s.hx; out.pz = s.z + out.nz * s.hx
    return true
  }
  // Four ways to draw a line between two oblongs. The narrowest overlap is the way out.
  const xx = s.cos, xz = -s.sin, zx = s.sin, zz = s.cos
  let deep = Infinity
  const along = (ax: number, az: number) => {
    const mine = car.long * Math.abs(car.fx * ax + car.fz * az) + car.wide * Math.abs(rx * ax + rz * az)
    const its = s.hx * Math.abs(xx * ax + xz * az) + s.hz * Math.abs(zx * ax + zz * az)
    const d = dx * ax + dz * az, over = mine + its - Math.abs(d)
    if (over <= 0) return false
    if (over < deep) { deep = over; const k = d > 0 ? -1 : 1; out.nx = ax * k; out.nz = az * k }
    return true
  }
  if (!along(xx, xz) || !along(zx, zz) || !along(car.fx, car.fz) || !along(rx, rz)) return false
  out.deep = deep
  // Of the thing, the point nearest to the middle of the car, and never farther along it than the car reaches.
  const a = Math.max(-s.hx, Math.min(s.hx, -(dx * xx + dz * xz))), b = Math.max(-s.hz, Math.min(s.hz, -(dx * zx + dz * zz)))
  out.px = s.x + a * xx + b * zx; out.pz = s.z + a * xz + b * zz
  return true
}

const cell = 16
const key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096
/** Everything that stands, sorted into squares of sixteen metres. */
export class Solids {
  readonly all: Solid[] = []
  private readonly squares = new Map<number, Solid[]>()
  add(s: Solid) {
    this.all.push(s)
    for (let i = Math.floor((s.x - s.reach) / cell); i <= Math.floor((s.x + s.reach) / cell); i++)
      for (let j = Math.floor((s.z - s.reach) / cell); j <= Math.floor((s.z + s.reach) / cell); j++) {
        const list = this.squares.get(key(i, j))
        if (list) list.push(s)
        else this.squares.set(key(i, j), [s])
      }
    return s
  }
  /** Calls back for whatever may be within r metres, some of it perhaps twice. Stops when the answer is true. */
  near(x: number, z: number, r: number, each: (s: Solid) => boolean | void) {
    for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) {
      const list = this.squares.get(key(i, j))
      if (list) for (let k = 0; k < list.length; k++) if (each(list[k])) return true
    }
    return false
  }
  /** Is there nothing within r metres of this place, apart from what the caller does not mind? */
  clear(x: number, z: number, r: number, mind: (s: Solid) => boolean = () => true) {
    return !this.near(x, z, r, s => {
      if (!s.on || !mind(s)) return
      const dx = x - s.x, dz = z - s.z
      if (s.round) return dx * dx + dz * dz < (r + s.hx) ** 2
      const a = Math.max(0, Math.abs(dx * s.cos - dz * s.sin) - s.hx), b = Math.max(0, Math.abs(dx * s.sin + dz * s.cos) - s.hz)
      return a * a + b * b < r * r
    })
  }
}
