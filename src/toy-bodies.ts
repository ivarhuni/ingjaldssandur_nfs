// Planks, bales, churns and balls that have been hit: small rigid bodies that
// spin, bounce, roll downhill and come to rest. The picture's own affair: the
// race never reads them. Nothing is allocated while they move.

export const Shape = { Box: 0, Drum: 1, Ball: 2 } as const
export type ShapeKind = typeof Shape[keyof typeof Shape]

/** Arcade gravity, the same that pulls the cars in the heath (rough-body.ts). */
const pull = 13.5
const per = 32
// The columns of a body.
const P = 0, Q = 3, V = 7, W = 10, HALF = 13, SHAPE = 16, BOUNCE = 17, GRIP = 18, DRAG = 19, REST = 20, AGE = 21, HIT = 22, WEIGHT = 23, REACH = 24, ROLL = 25, TOUCH = 26, SOFT = 27
export const State = { Free: 0, Live: 1, Asleep: 2, Held: 3 } as const

/** A machine that shoves: its middle on the ground, the way it points, its speed, half its width and length, its height. */
export interface Shover { x: number, y: number, z: number, fx: number, fz: number, vx: number, vz: number, wide: number, long: number, high: number }

export interface BodyWish {
  shape: ShapeKind
  /** Half its size along its own axes. A drum lies along z with radius x, a ball has radius x. */
  hx: number, hy: number, hz: number
  bounce: number, grip: number, drag: number
  /** How much a shove moves it, 1 for wood. */
  weight?: number
  /** What the grass takes from a roll, per second. */
  roll?: number
}

/** Heights of the ground, asked for once a cell and then remembered. */
export function rememberedGround(height: (x: number, z: number) => number, cell = .8) {
  const size = 1 << 14, keys = new Float64Array(size).fill(NaN), values = new Float32Array(size)
  const at = (i: number, j: number) => {
    const key = i * 1048576 + j, slot = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & size - 1
    if (keys[slot] !== key) { keys[slot] = key; values[slot] = height(i * cell, j * cell) }
    return values[slot]
  }
  return (x: number, z: number) => {
    const u = x / cell, v = z / cell, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
  }
}

export class ToyBodies {
  readonly data: Float64Array
  readonly state: Uint8Array
  private next = 0
  private nx = 0
  private ny = 1
  private nz = 0
  /** Shovers of this frame. */
  readonly cars: Shover[] = []
  carCount = 0

  constructor(readonly capacity: number, private readonly ground: (x: number, z: number) => number) {
    this.data = new Float64Array(capacity * per)
    this.state = new Uint8Array(capacity)
  }

  reset() { this.state.fill(State.Free); this.next = 0; this.carCount = 0 }

  /** A new body, held still until it is let go. Takes the place of the one that has lain about longest. */
  add(w: BodyWish) {
    let slot = -1
    for (let k = 0; k < this.capacity; k++) { const i = (this.next + k) % this.capacity; if (this.state[i] === State.Free) { slot = i; break } }
    if (slot < 0) for (let k = 0; k < this.capacity; k++) { const i = (this.next + k) % this.capacity; if (this.state[i] === State.Asleep) { slot = i; break } }
    if (slot < 0) slot = this.next
    this.next = (slot + 1) % this.capacity
    const d = this.data, o = slot * per
    d.fill(0, o, o + per)
    d[o + Q + 3] = 1
    d[o + HALF] = w.hx; d[o + HALF + 1] = w.hy; d[o + HALF + 2] = w.hz
    d[o + SHAPE] = w.shape; d[o + BOUNCE] = w.bounce; d[o + GRIP] = w.grip; d[o + DRAG] = w.drag; d[o + WEIGHT] = w.weight ?? 1; d[o + ROLL] = w.roll ?? .5
    d[o + REACH] = w.shape === Shape.Ball ? w.hx : w.shape === Shape.Drum ? Math.hypot(w.hx, w.hz) : Math.hypot(w.hx, w.hy, w.hz)
    this.state[slot] = State.Held
    return slot
  }
  free(i: number) { this.state[i] = State.Free }
  place(i: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number) {
    const d = this.data, o = i * per
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + Q] = qx; d[o + Q + 1] = qy; d[o + Q + 2] = qz; d[o + Q + 3] = qw
  }
  /** Lets it go with this speed and spin, metres and radians a second. */
  go(i: number, vx: number, vy: number, vz: number, wx: number, wy: number, wz: number) {
    const d = this.data, o = i * per
    d[o + V] = vx; d[o + V + 1] = vy; d[o + V + 2] = vz; d[o + W] = wx; d[o + W + 1] = wy; d[o + W + 2] = wz
    d[o + REST] = 0
    this.state[i] = State.Live
  }
  x(i: number) { return this.data[i * per] }
  y(i: number) { return this.data[i * per + 1] }
  z(i: number) { return this.data[i * per + 2] }
  speed(i: number) { const o = i * per + V, d = this.data; return Math.hypot(d[o], d[o + 1], d[o + 2]) }
  velocity(i: number, k: 0 | 1 | 2) { return this.data[i * per + V + k] }
  /** Hardest knock since it was last asked, m/s. */
  knock(i: number) { const o = i * per + HIT, was = this.data[o]; this.data[o] = 0; return was }
  onGround(i: number) { return this.data[i * per + TOUCH] > 0 }
  matrix(i: number, m: { elements: number[] }, scale = 1) {
    const d = this.data, o = i * per, x = d[o + Q], y = d[o + Q + 1], z = d[o + Q + 2], w = d[o + Q + 3], e = m.elements
    e[0] = (1 - 2 * (y * y + z * z)) * scale; e[1] = 2 * (x * y + z * w) * scale; e[2] = 2 * (x * z - y * w) * scale; e[3] = 0
    e[4] = 2 * (x * y - z * w) * scale; e[5] = (1 - 2 * (x * x + z * z)) * scale; e[6] = 2 * (y * z + x * w) * scale; e[7] = 0
    e[8] = 2 * (x * z + y * w) * scale; e[9] = 2 * (y * z - x * w) * scale; e[10] = (1 - 2 * (x * x + y * y)) * scale; e[11] = 0
    e[12] = d[o]; e[13] = d[o + 1]; e[14] = d[o + 2]; e[15] = 1
    return m
  }

  step(dt: number) {
    if (!(dt > 0)) return
    const n = Math.min(12, Math.max(1, Math.ceil(dt * 100))), h = Math.min(dt, .12) / n
    for (let k = 0; k < n; k++) {
      this.together()
      for (let i = 0; i < this.capacity; i++) {
        if (this.state[i] === State.Live) this.one(i, h)
        else if (this.state[i] === State.Asleep && this.carCount) this.shoved(i, 0)
      }
    }
  }

  private one(i: number, h: number) {
    const d = this.data, o = i * per
    d[o + AGE] += h
    const slow = Math.exp(-d[o + DRAG] * h)
    d[o + V] *= slow; d[o + V + 1] = d[o + V + 1] * slow - pull * h; d[o + V + 2] *= slow
    d[o] += d[o + V] * h; d[o + 1] += d[o + V + 1] * h; d[o + 2] += d[o + V + 2] * h
    // Turn.
    const wx = d[o + W], wy = d[o + W + 1], wz = d[o + W + 2]
    const qx = d[o + Q], qy = d[o + Q + 1], qz = d[o + Q + 2], qw = d[o + Q + 3], a = .5 * h
    let ax = qx + a * (wx * qw + wy * qz - wz * qy), ay = qy + a * (wy * qw + wz * qx - wx * qz), az = qz + a * (wz * qw + wx * qy - wy * qx), aw = qw - a * (wx * qx + wy * qy + wz * qz)
    const l = 1 / Math.sqrt(ax * ax + ay * ay + az * az + aw * aw)
    ax *= l; ay *= l; az *= l; aw *= l
    d[o + Q] = ax; d[o + Q + 1] = ay; d[o + Q + 2] = az; d[o + Q + 3] = aw
    if (this.carCount) this.shoved(i, h)
    this.land(i, h)
  }

  // The ground under it is one plane, as steep as the hill is there.
  private land(i: number, h: number) {
    const d = this.data, o = i * per, x = d[o], z = d[o + 2], g = this.ground(x, z), reach = d[o + REACH]
    d[o + TOUCH] = 0
    if (d[o + 1] - g > reach * 1.7 + .1) return
    const sx = (this.ground(x + .7, z) - g) / .7, sz = (this.ground(x, z + .7) - g) / .7, l = 1 / Math.sqrt(1 + sx * sx + sz * sz)
    const nx = this.nx = -sx * l, ny = this.ny = l, nz = this.nz = -sz * l, up = (d[o + 1] - g) * ny
    if (up > reach) return
    const x_ = d[o + Q], y_ = d[o + Q + 1], z_ = d[o + Q + 2], w_ = d[o + Q + 3], hx = d[o + HALF], hy = d[o + HALF + 1], hz = d[o + HALF + 2]
    // Its own axes in the world.
    const xx = axes[0] = 1 - 2 * (y_ * y_ + z_ * z_), xy = axes[1] = 2 * (x_ * y_ + z_ * w_), xz = axes[2] = 2 * (x_ * z_ - y_ * w_)
    const yx = axes[3] = 2 * (x_ * y_ - z_ * w_), yy = axes[4] = 1 - 2 * (x_ * x_ + z_ * z_), yz = axes[5] = 2 * (y_ * z_ + x_ * w_)
    const zx = axes[6] = 2 * (x_ * z_ + y_ * w_), zy = axes[7] = 2 * (y_ * z_ - x_ * w_), zz = axes[8] = 1 - 2 * (x_ * x_ + y_ * y_)
    let deep = 1
    const shape = d[o + SHAPE]
    if (shape === Shape.Box) {
      axes[9] = 3 / (hy * hy + hz * hz); axes[10] = 3 / (hx * hx + hz * hz); axes[11] = 3 / (hx * hx + hy * hy)
      for (let c = 0; c < 8; c++) {
        const a = c & 1 ? hx : -hx, b = c & 2 ? hy : -hy, e = c & 4 ? hz : -hz
        deep = Math.min(deep, this.point(o, up, a * xx + b * yx + e * zx, a * xy + b * yy + e * zy, a * xz + b * yz + e * zz))
      }
    } else if (shape === Shape.Drum) {
      const dot = nx * zx + ny * zy + nz * zz
      axes[9] = axes[10] = 1 / (hx * hx / 4 + hz * hz / 3); axes[11] = 2 / (hx * hx)
      let px = -nx + dot * zx, py = -ny + dot * zy, pz = -nz + dot * zz
      const m = Math.sqrt(px * px + py * py + pz * pz)
      if (m < .03) { px = xx; py = xy; pz = xz } else { px /= m; py /= m; pz /= m }
      const tx = zy * pz - zz * py, ty = zz * px - zx * pz, tz = zx * py - zy * px
      for (let e = -1; e < 2; e += 2) for (let k = -1; k < 2; k++) {
        const a = k ? .5 : 1, b = k * .866, q = e * hz
        deep = Math.min(deep, this.point(o, up, q * zx + hx * (a * px + b * tx), q * zy + hx * (a * py + b * ty), q * zz + hx * (a * pz + b * tz)))
      }
    } else {
      axes[9] = axes[10] = axes[11] = 1.6 / (hx * hx)
      deep = Math.min(deep, this.point(o, up, -nx * hx, -ny * hx, -nz * hx))
    }
    // Grass holds on to what lies in it, also between two hops too small to see.
    if (deep < .03) {
      if (deep < 0) {
        const out = Math.min(-deep * .55, .35)
        d[o] += nx * out; d[o + 1] += ny * out; d[o + 2] += nz * out
      }
      d[o + TOUCH] = 1
      const keep = Math.exp(-d[o + ROLL] * h), turn = Math.exp(-(shape === Shape.Box ? 2.4 : .7 * d[o + ROLL]) * h)
      d[o + V] *= keep; d[o + V + 2] *= keep
      d[o + W] *= turn; d[o + W + 1] *= turn * Math.exp(-1.2 * h); d[o + W + 2] *= turn
      const v = d[o + V] ** 2 + d[o + V + 1] ** 2 + d[o + V + 2] ** 2, w = (d[o + W] ** 2 + d[o + W + 1] ** 2 + d[o + W + 2] ** 2) * reach * reach
      // A bale stops on level grass and rolls where the hill is steeper than one in twelve.
      const speed = Math.sqrt(v), hold = shape === Shape.Box ? 1 - Math.min(1, (v + w < 2.4 ? 9 : 0) * h) : Math.max(0, 1 - 1.1 * h / Math.max(speed, .02))
      for (let k = V; k < V + 6; k++) if (k !== V + 1) d[o + k] *= hold
      // The corners of a plank take turns to be held up, so it is calm when its middle is and it lies on a face.
      if (shape === Shape.Box ? v < .16 && w < 3.4 && Math.min(Math.abs(up - hx), Math.abs(up - hy), Math.abs(up - hz)) < .03 : v + w < .2) { if ((d[o + REST] += h) > .4) { this.state[i] = State.Asleep; d.fill(0, o + V, o + V + 6) } }
      else d[o + REST] = Math.max(0, d[o + REST] - 2 * h)
    }
  }

  // One corner against the plane: a knock, a scrape. Returns how deep it was.
  private point(o: number, up: number, rx: number, ry: number, rz: number) {
    const d = this.data, { nx, ny, nz } = this, deep = up + rx * nx + ry * ny + rz * nz
    if (deep >= 0) return deep
    const wx = d[o + W], wy = d[o + W + 1], wz = d[o + W + 2]
    let vx = d[o + V] + wy * rz - wz * ry, vy = d[o + V + 1] + wz * rx - wx * rz, vz = d[o + V + 2] + wx * ry - wy * rx
    const vn = vx * nx + vy * ny + vz * nz
    if (vn >= 0) return deep
    const e = vn < -1.1 ? d[o + BOUNCE] : 0, j = -(1 + e) * vn / soften(rx, ry, rz, nx, ny, nz)
    d[o + V] += j * nx; d[o + V + 1] += j * ny; d[o + V + 2] += j * nz
    d[o + W] += j * gx; d[o + W + 1] += j * gy; d[o + W + 2] += j * gz
    if (-vn > d[o + HIT]) d[o + HIT] = -vn
    vx -= vn * nx; vy -= vn * ny; vz -= vn * nz
    const slip = Math.sqrt(vx * vx + vy * vy + vz * vz)
    if (slip > 1e-3) {
      const a = -vx / slip, b = -vy / slip, c = -vz / slip, f = Math.min(slip / soften(rx, ry, rz, a, b, c), d[o + GRIP] * j)
      d[o + V] += f * a; d[o + V + 1] += f * b; d[o + V + 2] += f * c
      d[o + W] += f * gx; d[o + W + 1] += f * gy; d[o + W + 2] += f * gz
    }
    return deep
  }

  // Out of the way of a car: off its nose, its flanks or up over its bonnet and roof.
  private shoved(i: number, h: number) {
    const d = this.data, o = i * per, r = d[o + SHAPE] === Shape.Box ? .12 : d[o + HALF] * .92
    for (let k = 0; k < this.carCount; k++) {
      const c = this.cars[k], dx = d[o] - c.x, dz = d[o + 2] - c.z
      if (dx * dx + dz * dz > 25) continue
      const u = dx * c.fx + dz * c.fz, v = -dx * c.fz + dz * c.fx
      const front = c.long + r - Math.abs(u), side = c.wide + r - Math.abs(v)
      if (front <= 0 || side <= 0) continue
      // Bonnet, screen and roof.
      const t = Math.min(1, Math.max(0, (c.long * .62 - u) / (c.long * .5))), top = c.y + c.high * (.62 + .38 * t) + r * .7, over = top - d[o + 1]
      if (over <= 0 || d[o + 1] < c.y - r) continue
      const g = d[o + WEIGHT]
      if (this.state[i] === State.Asleep) { this.state[i] = State.Live; d[o + REST] = 0 }
      const vx = d[o + V] - c.vx, vz = d[o + V + 2] - c.vz, vu = vx * c.fx + vz * c.fz, vv = -vx * c.fz + vz * c.fx
      if (over < Math.min(front, side) + .35 && over < .8) {
        d[o + 1] += over * .6
        if (d[o + V + 1] < 1) d[o + V + 1] = 1.2 + Math.abs(vu) * .06
        d[o + W] += (c.fz) * vu * .02; d[o + W + 2] -= (c.fx) * vu * .02
        const rub = 1 - Math.exp(-3 * Math.max(h, .005))
        d[o + V] -= vx * rub; d[o + V + 2] -= vz * rub
      } else if (side < front) {
        const s = v < 0 ? -1 : 1, out = Math.min(side, .3)
        d[o] += -c.fz * s * out; d[o + 2] += c.fx * s * out
        if (s * vv < 2) { const add = (s * (3 + 3 * g) - vv); d[o + V] += -c.fz * add; d[o + V + 2] += c.fx * add; d[o + V + 1] += 1.2 * g }
        if (d[o + HIT] < 3) d[o + HIT] = 3
      } else if (u > 0 && vu < 0) {
        const add = -vu * (1 + .22 * g), s = v < 0 ? -1 : 1
        d[o + V] += c.fx * add; d[o + V + 2] += c.fz * add
        // Out to its own side, so that nothing comes back over the roof into the lens.
        const out = -vu * (.18 + .24 * Math.min(1, Math.abs(v) / c.wide))
        d[o + V] += -c.fz * s * out; d[o + V + 2] += c.fx * s * out
        d[o + V + 1] += Math.min(7, 1 - vu * .16) * g
        d[o] += c.fx * Math.min(front, .4); d[o + 2] += c.fz * Math.min(front, .4)
        if (d[o + HIT] < -vu) d[o + HIT] = -vu
      }
    }
  }

  // Round things knock each other about. A plank does not mind another plank.
  private together() {
    const d = this.data
    for (let i = 0; i < this.capacity; i++) {
      if (this.state[i] !== State.Live) continue
      const a = i * per
      if (d[a + SHAPE] === Shape.Box) continue
      for (let j = 0; j < this.capacity; j++) {
        if (j === i || (this.state[j] !== State.Live && this.state[j] !== State.Asleep && this.state[j] !== State.Held) || (this.state[j] === State.Live && j < i)) continue
        const b = j * per
        if (d[b + SHAPE] === Shape.Box) continue
        const x = d[b] - d[a], y = d[b + 1] - d[a + 1], z = d[b + 2] - d[a + 2], r = (d[a + HALF] + d[b + HALF]) * .97, q = x * x + y * y + z * z
        if (q >= r * r || q < 1e-6) continue
        const l = Math.sqrt(q), nx = x / l, ny = y / l, nz = z / l, over = (r - l) * .5, held = this.state[j] === State.Held
        if (this.state[j] === State.Asleep) { this.state[j] = State.Live; d[b + REST] = 0 }
        const mine = held ? 1.6 : .8
        d[a] -= nx * over * mine; d[a + 1] -= ny * over * mine; d[a + 2] -= nz * over * mine
        if (!held) { d[b] += nx * over * .8; d[b + 1] += ny * over * .8; d[b + 2] += nz * over * .8 }
        const vn = (d[b + V] - d[a + V]) * nx + (d[b + V + 1] - d[a + V + 1]) * ny + (d[b + V + 2] - d[a + V + 2]) * nz
        if (vn >= 0) continue
        const ma = 1 / d[a + WEIGHT], mb = 1 / d[b + WEIGHT], p = -(1 + .5 * (d[a + BOUNCE] + d[b + BOUNCE])) * vn / (1 / ma + (held ? 0 : 1 / mb))
        d[a + V] -= p * nx / ma; d[a + V + 1] -= p * ny / ma; d[a + V + 2] -= p * nz / ma
        if (!held) { d[b + V] += p * nx / mb; d[b + V + 1] += p * ny / mb; d[b + V + 2] += p * nz / mb }
        if (d[a + HIT] < -vn) d[a + HIT] = -vn
        if (d[b + HIT] < -vn) d[b + HIT] = -vn
      }
    }
  }
}

// The axes of the body in hand and what turns it, and the spin that a push of one gives it.
const axes = new Float64Array(12)
let gx = 0, gy = 0, gz = 0
/** How much a push along (a, b, c) at r moves the body there: 1 + ((I^-1 (r x n)) x r) . n */
function soften(rx: number, ry: number, rz: number, a: number, b: number, c: number) {
  const tx = ry * c - rz * b, ty = rz * a - rx * c, tz = rx * b - ry * a
  const u = (tx * axes[0] + ty * axes[1] + tz * axes[2]) * axes[9], v = (tx * axes[3] + ty * axes[4] + tz * axes[5]) * axes[10], w = (tx * axes[6] + ty * axes[7] + tz * axes[8]) * axes[11]
  gx = u * axes[0] + v * axes[3] + w * axes[6]; gy = u * axes[1] + v * axes[4] + w * axes[7]; gz = u * axes[2] + v * axes[5] + w * axes[8]
  return 1 + tx * gx + ty * gy + tz * gz
}
