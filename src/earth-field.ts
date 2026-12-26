// A piece of ground that can really be dug: heights a decimetre apart, in
// layers, with loose matter on top. Nothing here knows about pictures.
//
// Matter is never made and never lost. What a bucket cuts out comes back as a
// Scoop, and whoever carries it puts the same litres down somewhere else.
// Loose earth lies at its angle of repose and runs when it is steeper. Firm
// earth stands almost upright until it crumbles. Only the squares where
// something moves are worked, and nothing is allocated while the game runs.

/** So many cubic metres of matter: what it is made of (shares that add up to 1) and how wet it is. */
export interface Scoop { volume: number, mix: Float32Array, wet: number }
export const scoop = (volume = 0, gravel = 0, soil = 1, clay = 0, stone = 0, wet = .25): Scoop => ({ volume, mix: Float32Array.of(gravel, soil, clay, stone), wet })

export interface Layers { readonly soil: number, readonly clay: number, readonly rock: number }
/** Metres below the old surface at which each layer begins. The same numbers draw the walls of a pit (earth-ground.ts). */
export const strata: Layers = { soil: .22, clay: 1.25, rock: 2.1 }
export const tileCells = 16

export interface EarthPlan {
  /** Metres along, across, and between two heights. */
  long: number, wide: number, cell: number
  /** The corner where both are 0, and the unit vector of along. Across is to its right. */
  x: number, z: number, fx: number, fz: number
  /** The valley's own surface. */
  ground(x: number, z: number): number
  /** 1 where there is a gravel road on top, 0 where there is turf. */
  road?(x: number, z: number): number
  /** How deep one can dig at all. */
  deep?: number
  /** Where its layers begin, when they are not the valley's own (strata). */
  layers?: Layers
  /** What was laid out here has lain for long: so much steeper its cut stands, as a rise per metre. */
  stands?: number
}

const clamp = (v: number, lo = 0, hi = 1) => v < lo ? lo : v > hi ? hi : v

export class EarthField {
  readonly nx: number
  readonly nz: number
  readonly cell: number
  readonly area: number
  /** The surface of the valley before anybody touched it. */
  readonly natural: Float32Array
  /** The surface now. */
  readonly h: Float32Array
  /** The surface as it was laid out, before the first bucket: the walls of a pit are read from there. turn counts how often. */
  readonly laid: Float32Array; laidTurn = 0
  /** How much of it is loose, in metres. Below that it is firm. */
  readonly loose: Float32Array
  readonly wet: Float32Array
  /** What the loose part is made of, four shares of 255. */
  readonly kind: Uint8Array
  /** Driven and rolled hard, touched at all, freshly turned, road: 0 to 255 each. */
  readonly state: Uint8Array
  /** Squares where something may still run. */
  readonly active: Uint8Array
  readonly tilesX: number
  readonly tilesZ: number
  /** What changed since the picture last looked: columns and rows, inclusive. */
  readonly dirty = { x0: 1e9, z0: 1e9, x1: -1, z1: -1 }
  /** Squares that were touched, for whoever draws only those. */
  readonly seen: Uint8Array
  seenCount = 0
  readonly deep: number
  readonly layers: Layers
  readonly bounds = { minX: 0, minZ: 0, maxX: 0, maxZ: 0 }
  private pass = 0
  private sweep = 0
  private readonly cut_ = scoop()

  constructor(readonly plan: EarthPlan) {
    const cell = this.cell = plan.cell, nx = this.nx = Math.round(plan.long / cell) + 1, nz = this.nz = Math.round(plan.wide / cell) + 1, n = nx * nz
    this.area = cell * cell
    this.deep = plan.deep ?? 2.6
    this.layers = plan.layers ?? strata
    this.natural = new Float32Array(n)
    this.h = new Float32Array(n)
    this.laid = new Float32Array(n)
    this.loose = new Float32Array(n)
    this.wet = new Float32Array(n)
    this.kind = new Uint8Array(n * 4)
    this.state = new Uint8Array(n * 4)
    this.tilesX = Math.ceil(nx / tileCells)
    this.tilesZ = Math.ceil(nz / tileCells)
    this.active = new Uint8Array(this.tilesX * this.tilesZ)
    this.seen = new Uint8Array(this.tilesX * this.tilesZ)
    // The valley is asked every second metre step of .2 and filled in between: it is smooth there.
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = this.worldX(i * cell, j * cell), z = this.worldZ(i * cell, j * cell)
      this.natural[k] = this.h[k] = plan.ground(x, z)
      const road = plan.road?.(x, z) ?? 0
      this.state[4 * k + 3] = 255 * clamp(road)
      this.kind[4 * k + (road > .5 ? 0 : 1)] = 255
      this.wet[k] = .2
    }
    this.laid.set(this.natural)
    const b = this.bounds
    b.minX = b.minZ = Infinity
    b.maxX = b.maxZ = -Infinity
    for (const [u, v] of [[0, 0], [plan.long, 0], [0, plan.wide], [plan.long, plan.wide]]) {
      const x = this.worldX(u, v), z = this.worldZ(u, v)
      b.minX = Math.min(b.minX, x); b.maxX = Math.max(b.maxX, x); b.minZ = Math.min(b.minZ, z); b.maxZ = Math.max(b.maxZ, z)
    }
  }

  worldX(u: number, v: number) { return this.plan.x + u * this.plan.fx - v * this.plan.fz }
  worldZ(u: number, v: number) { return this.plan.z + u * this.plan.fz + v * this.plan.fx }
  /** Metres along and across from the corner. */
  along(x: number, z: number) { return (x - this.plan.x) * this.plan.fx + (z - this.plan.z) * this.plan.fz }
  across(x: number, z: number) { return -(x - this.plan.x) * this.plan.fz + (z - this.plan.z) * this.plan.fx }
  inside(x: number, z: number, margin = 0) {
    const u = this.along(x, z), v = this.across(x, z)
    return u >= margin && v >= margin && u <= this.plan.long - margin && v <= this.plan.wide - margin
  }
  private sample(a: Float32Array, u: number, v: number) {
    const { nx, nz, cell } = this
    const x = clamp(u / cell, 0, nx - 1.001), z = clamp(v / cell, 0, nz - 1.001), i = x | 0, j = z | 0, s = x - i, t = z - j, k = j * nx + i
    return (a[k] * (1 - s) + a[k + 1] * s) * (1 - t) + (a[k + nx] * (1 - s) + a[k + nx + 1] * s) * t
  }
  /** Height of the surface, in the field and outside of it. */
  height(x: number, z: number) {
    const u = this.along(x, z), v = this.across(x, z)
    return u < 0 || v < 0 || u > this.plan.long || v > this.plan.wide ? this.plan.ground(x, z) : this.sample(this.h, u, v)
  }
  old(x: number, z: number) {
    const u = this.along(x, z), v = this.across(x, z)
    return u < 0 || v < 0 || u > this.plan.long || v > this.plan.wide ? this.plan.ground(x, z) : this.sample(this.natural, u, v)
  }
  index(x: number, z: number) {
    const i = Math.round(this.along(x, z) / this.cell), j = Math.round(this.across(x, z) / this.cell)
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i
  }
  wetness(x: number, z: number) { const k = this.index(x, z); return k < 0 ? 0 : this.wet[k] }

  /** Something changed at this column and row. */
  touch(i: number, j: number, wake = true) {
    const { nx, nz, dirty, state } = this
    if (i < dirty.x0) dirty.x0 = i
    if (i > dirty.x1) dirty.x1 = i
    if (j < dirty.z0) dirty.z0 = j
    if (j > dirty.z1) dirty.z1 = j
    const t = (j >> 4) * this.tilesX + (i >> 4)
    if (wake) this.active[t] = 40
    if (state[4 * (j * nx + i) + 1] === 255) return
    // The wall of a cut belongs to the cells beside it too.
    for (let b = Math.max(0, j - 1); b <= Math.min(nz - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) {
      const k = 4 * (b * nx + a) + 1
      if (state[k] < 160) state[k] = 160
      const s = (b >> 4) * this.tilesX + (a >> 4)
      if (!this.seen[s]) { this.seen[s] = 1; this.seenCount++ }
      if (a < dirty.x0) dirty.x0 = a
      if (a > dirty.x1) dirty.x1 = a
      if (b < dirty.z0) dirty.z0 = b
      if (b > dirty.z1) dirty.z1 = b
    }
    state[4 * (j * nx + i) + 1] = 255
  }

  /** What the firm ground is made of so far below the old surface. */
  private stratum(k: number, depth: number, into: Float32Array) {
    const road = this.state[4 * k + 3] / 255, { layers } = this
    into.fill(0)
    if (depth < layers.soil) { into[0] = road; into[1] = 1 - road }
    else if (depth < layers.clay) into[1] = 1
    else if (depth < layers.rock) into[2] = 1
    else { into[2] = .45; into[3] = .55 }
  }
  private readonly slab = new Float32Array(4)

  /** Takes so many metres off the top of a cell and adds it to what is being gathered. */
  private lift(k: number, metres: number, into: Scoop) {
    const { kind, loose, h, area, slab, natural } = this
    const top = Math.min(loose[k], metres)
    if (top > 0) {
      for (let c = 0; c < 4; c++) slab[c] = kind[4 * k + c] / 255
      // Deep in what was laid out the matter is that of its layer, as the walls show it.
      const under = this.laid[k] - h[k]
      if (under > this.layers.clay && natural[k] < h[k]) { const t = .6 * clamp((under - this.layers.clay) / .2); for (let c = 0; c < 4; c++) slab[c] += ((c === 2 ? 1 : 0) - slab[c]) * t }
      this.gather(into, top * area, k)
      loose[k] -= top
      h[k] -= top
    }
    const firm = metres - top
    if (firm > 0) {
      this.stratum(k, natural[k] - h[k] + firm * .5, slab)
      this.gather(into, firm * area, k)
      h[k] -= firm
    }
  }
  /** Water takes so many metres off a cell: loose earth at once, firm ground hardly. */
  scour(k: number, metres: number, into: Scoop) {
    const soft = Math.min(this.loose[k], metres), take = soft + (metres - soft) * .10
    if (take < 1e-5 || this.natural[k] - this.h[k] > this.deep) return
    this.lift(k, take, into)
    this.touch(k % this.nx, k / this.nx | 0)
  }
  private gather(into: Scoop, volume: number, k: number) {
    const all = into.volume + volume, s = volume / all
    for (let c = 0; c < 4; c++) into.mix[c] += (this.slab[c] - into.mix[c]) * s
    into.wet += (this.wet[k] - into.wet) * s
    into.volume = all
  }
  /** Moves the four shares of a cell towards a mix. Whole bytes, rounded so that they still add up and none wins or loses in the long run. */
  private dye(k: number, mix: ArrayLike<number>, scale: number, share: number) {
    const { kind } = this, chance = this.toss()
    let sum = 0, laid = 0
    for (let c = 0; c < 4; c++) {
      const was = kind[4 * k + c]
      sum += was + (mix[c] * scale - was) * share
      const now = Math.min(255, Math.floor(sum + chance + 1e-3))
      kind[4 * k + c] = now - laid
      laid = now
    }
  }
  /** The top of a cell is all of one matter now. */
  cover(k: number, mix: ArrayLike<number>) { this.dye(k, mix, 255, .3); this.touch(k % this.nx, k / this.nx | 0, false) }
  /** Lays metres of matter on a cell. */
  private lay(k: number, metres: number, mix: ArrayLike<number>, wet: number, scale = 1) {
    const { state } = this, share = metres / (metres + Math.min(this.loose[k], .06) + .004)
    this.dye(k, mix, scale, share)
    this.wet[k] += (wet - this.wet[k]) * share
    this.loose[k] += metres
    this.h[k] += metres
    state[4 * k] = Math.max(0, state[4 * k] - 900 * metres)
    state[4 * k + 2] = Math.max(state[4 * k + 2], Math.min(255, 5200 * metres))
  }

  /**
   * An edge so wide is drawn from one place to another, its height given at both. All that stands higher over its
   * way goes into the scoop, at most `bite` metres of each spot and no more than `room` cubic metres.
   */
  cut(x0: number, z0: number, y0: number, x1: number, z1: number, y1: number, width: number, room = Infinity, bite = 1.2, into = this.cut_) {
    if (into === this.cut_) { into.volume = 0; into.mix.fill(0); into.wet = 0 }
    const { cell, nx, nz, h, natural, state } = this
    let u0 = this.along(x0, z0), v0 = this.across(x0, z0)
    const u1 = this.along(x1, z1), v1 = this.across(x1, z1)
    let du = u1 - u0, dv = v1 - v0, len = Math.hypot(du, dv)
    if (len < 1e-4) { du = 1; dv = 0; len = 1e-4 } else { du /= len; dv /= len }
    // At least one cell long, so that a slow edge misses nothing.
    const pad = cell * .6, half = width / 2
    u0 -= du * pad; v0 -= dv * pad
    const reach = len + 2 * pad, start = into.volume
    const r = half + pad, i0 = Math.max(1, Math.floor((Math.min(u0, u0 + du * reach) - r) / cell)), i1 = Math.min(nx - 2, Math.ceil((Math.max(u0, u0 + du * reach) + r) / cell))
    const j0 = Math.max(1, Math.floor((Math.min(v0, v0 + dv * reach) - r) / cell)), j1 = Math.min(nz - 2, Math.ceil((Math.max(v0, v0 + dv * reach) + r) / cell))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const a = i * cell - u0, b = j * cell - v0, s = a * du + b * dv, t = b * du - a * dv
      if (s < 0 || s > reach || t < -half || t > half) continue
      const k = j * nx + i, y = Math.max(natural[k] - this.deep, y0 + (y1 - y0) * clamp((s - pad) / len))
      let off = Math.min(bite, h[k] - y)
      if (off < .002) continue
      off = Math.min(off, (room - (into.volume - start)) / this.area)
      if (off <= 0) return into
      this.lift(k, off, into)
      state[4 * k + 2] = 255
      state[4 * k] = 0
      this.touch(i, j)
    }
    return into
  }

  /** Puts matter down round a place, thickest in the middle. Returns the cubic metres that fell inside the field. */
  drop(x: number, z: number, volume: number, mix: ArrayLike<number>, wet: number, radius = .22) {
    const { cell, nx, nz } = this, u = this.along(x, z) / cell, v = this.across(x, z) / cell, r = Math.max(1.05, radius / cell)
    const i0 = Math.max(1, Math.ceil(u - r)), i1 = Math.min(nx - 2, Math.floor(u + r)), j0 = Math.max(1, Math.ceil(v - r)), j1 = Math.min(nz - 2, Math.floor(v + r))
    let sum = 0
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) sum += Math.max(0, 1 - ((i - u) ** 2 + (j - v) ** 2) / (r * r))
    if (!(sum > 0)) return 0
    const each = volume / (sum * this.area)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const w = 1 - ((i - u) ** 2 + (j - v) ** 2) / (r * r)
      if (w <= 0) continue
      this.lay(j * nx + i, each * w, mix, wet, 255)
      this.touch(i, j)
    }
    return volume
  }

  /**
   * A blade so wide at a place, moving along (dx, dz) by `step` metres this frame, its edge at height y. What stands in its
   * way is rolled up in front of it. slant -1 to 1 lets it run off to one side, like a grader's.
   */
  push(x: number, z: number, y: number, dx: number, dz: number, width: number, step: number, slant = 0) {
    const { cell, nx, nz, h, natural, plan } = this
    const du = dx * plan.fx + dz * plan.fz, dv = -dx * plan.fz + dz * plan.fx, u = this.along(x, z), v = this.across(x, z), half = width / 2, thick = Math.max(step, 0) + cell * 1.5
    const i0 = Math.max(1, Math.floor((u - half - thick) / cell)), i1 = Math.min(nx - 2, Math.ceil((u + half + thick) / cell))
    const j0 = Math.max(1, Math.floor((v - half - thick) / cell)), j1 = Math.min(nz - 2, Math.ceil((v + half + thick) / cell))
    let moved = 0
    this.hurry = 8
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const a = i * cell - u, b = j * cell - v, s = a * du + b * dv, t = b * du - a * dv
      if (s < -thick || s > cell * .5 || t < -half || t > half) continue
      const k = j * nx + i, off = Math.min(1.3, h[k] - Math.max(natural[k] - this.deep, y))
      if (off < .003) continue
      const hand = this.hand
      hand.volume = 0
      this.lift(k, off, hand)
      // Out in front, thrown a little further where the bank is already high.
      const far = cell * 1.6 + .12 + .85 * this.toss() * this.toss() + .25 * this.toss(), side = t + slant * (.10 + .22 * this.toss()) + (this.toss() - .5) * .16
      const pu = u + du * far - dv * side, pv = v + dv * far + du * side
      const pi = clamp(Math.round(pu / cell), 1, nx - 2), pj = clamp(Math.round(pv / cell), 1, nz - 2)
      this.lay(pj * nx + pi, hand.volume / this.area, hand.mix, hand.wet, 255)
      this.touch(pi, pj)
      this.state[4 * k + 2] = Math.max(this.state[4 * k + 2], 120)
      this.touch(i, j)
      moved += hand.volume
    }
    return moved
  }
  /** Frames in which it runs twice as fast, so that a bank before a blade has no needles. */
  hurry = 0
  private readonly hand = scoop()
  private seed = 1
  private toss() { this.seed = Math.imul(this.seed, 1664525) + 1013904223 | 0; return (this.seed >>> 8) / 0xffffff }

  /**
   * Weight on the ground: a drum, a track or a foot, so long along (dx, dz) and so wide. Bumps are pressed into the
   * hollows beside them, and what lies there grows hard, up to `most` of 255: only a roller makes a road of it.
   * y is the height its underside stands at, if it has one.
   */
  press(x: number, z: number, dx: number, dz: number, long: number, width: number, force: number, most = 255, y?: number) {
    const { cell, nx, nz, h, loose, state, plan, wet } = this
    const du = dx * plan.fx + dz * plan.fz, dv = -dx * plan.fz + dz * plan.fx, u = this.along(x, z), v = this.across(x, z), a = long / 2, b = width / 2, r = Math.hypot(a, b)
    const i0 = Math.max(1, Math.floor((u - r) / cell)), i1 = Math.min(nx - 2, Math.ceil((u + r) / cell)), j0 = Math.max(1, Math.floor((v - r) / cell)), j1 = Math.min(nz - 2, Math.ceil((v + r) / cell))
    let sum = 0, count = 0, change = 0
    for (let pass = 0; pass < 2; pass++) {
      const mean = pass ? sum / Math.max(1, count) : 0
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const p = i * cell - u, q = j * cell - v
        if (Math.abs(p * du + q * dv) > a || Math.abs(q * du - p * dv) > b) continue
        const k = j * nx + i
        if (!pass) { sum += h[k]; count++; continue }
        // Level it: only what is loose can move, so the sum stays the same for a loose bed.
        let shift = (Math.min(mean, y ?? mean) - h[k]) * force
        if (shift < 0) shift = Math.max(shift, -loose[k])
        else shift = y === undefined ? shift : 0
        if (Math.abs(shift) > .0004) { h[k] += shift; loose[k] = Math.max(0, loose[k] + shift); change += shift }
        const hard = state[4 * k] + 26 * force * 8
        if (loose[k] > .004 || state[4 * k + 1]) {
          if (state[4 * k] < most) state[4 * k] = Math.min(most, hard)
          state[4 * k + 2] = Math.max(0, state[4 * k + 2] - 3)
          if (state[4 * k + 1]) this.touch(i, j, false)
        }
        void wet
      }
    }
    // What was pressed away comes up at the sides.
    if (change < -1e-5 && y !== undefined) {
      const side = this.toss() < .5 ? 1 : -1, pu = u - dv * side * (b + cell), pv = v + du * side * (b + cell), k = Math.round(clamp(pv / cell, 1, nz - 2)) * nx + Math.round(clamp(pu / cell, 1, nx - 2))
      for (let c = 0; c < 4; c++) this.slab[c] = this.kind[4 * k + c]
      this.lay(k, -change, this.slab, this.wet[k])
      this.touch(k % nx, k / nx | 0)
    } else if (Math.abs(change) > 1e-7 && count) {
      // Rounding and firm bumps: give the difference back evenly.
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const p = i * cell - u, q = j * cell - v
        if (Math.abs(p * du + q * dv) > a || Math.abs(q * du - p * dv) > b) continue
        const k = j * nx + i, back = Math.max(-loose[k], -change / count)
        h[k] += back; loose[k] += back
      }
    }
  }

  /** How steep the top of a cell may stand, as a rise per metre. */
  private hold(k: number) {
    const wet = this.wet[k], pack = this.state[4 * k] / 255, { stands = 0 } = this.plan
    return (stands && this.laid[k] > this.natural[k] + .3 && this.h[k] <= this.laid[k] + .03 ? stands : 0) + .70 + .9 * pack + (wet > .2 && wet < .7 ? .16 : 0) - (wet > .86 ? .48 * Math.min(1, (wet - .86) * 9) : 0)
  }

  /** Let what is too steep run. Returns how many squares are still moving. */
  settle(rounds = 2) {
    const { nx, nz, tilesX, tilesZ, active, h, loose, cell } = this
    let busy = 0
    for (let round = 0; round < rounds; round++) {
      const flip = this.pass++ & 3
      busy = 0
      for (let t = 0; t < active.length; t++) {
        if (!active[t]) continue
        busy++
        if (!round) active[t]--
        const ti = t % tilesX, tj = t / tilesX | 0
        const i0 = Math.max(1, ti << 4), i1 = Math.min(nx - 2, (ti << 4) + 15), j0 = Math.max(1, tj << 4), j1 = Math.min(nz - 2, (tj << 4) + 15)
        for (let b = j0; b <= j1; b++) {
          const j = flip & 1 ? j1 + j0 - b : b
          for (let a = i0; a <= i1; a++) {
            const i = flip & 2 ? i1 + i0 - a : a, k = j * nx + i, own = h[k]
            // The lowest of the eight round it gets some.
            let low = -1, drop = 0, li = 0, lj = 0
            for (let d = 0; d < 8; d++) {
              const p = i + ringI[d], q = j + ringJ[d], n = q * nx + p, fall = (own - h[n]) * ringK[d]
              if (fall > drop) { drop = fall; low = n; li = p; lj = q }
            }
            if (low < 0) continue
            const slope = drop / cell, can = this.hold(k)
            if (loose[k] > .0008 && slope > can) {
              const step = Math.min(loose[k], (slope - can) * cell * .34, Math.max(.10, drop * .3))
              if (step < .0004) continue
              this.run(k, low, step)
              this.touch(i, j); this.touch(li, lj)
            } else if (loose[k] <= .0008 && slope > 3.4 && this.toss() < .02 * (slope - 2.6)) {
              // A wall of firm earth gives a crumb.
              const crumb = Math.min(.05, drop * .12)
              if (natural(this, k) - h[k] > this.layers.rock) continue
              this.stratum(k, natural(this, k) - h[k], this.slab)
              for (let c = 0; c < 4; c++) this.slab[c] *= 255
              h[k] -= crumb
              this.lay(low, crumb, this.slab, this.wet[k])
              this.touch(i, j); this.touch(li, lj)
            }
          }
        }
      }
      if (!busy) break
    }
    void tilesZ
    return busy
  }
  private run(k: number, to: number, step: number) {
    const { kind, slab } = this
    for (let c = 0; c < 4; c++) slab[c] = kind[4 * k + c]
    this.h[k] -= step
    this.loose[k] -= step
    this.state[4 * k + 2] = Math.max(this.state[4 * k + 2], Math.min(200, 2600 * step))
    this.lay(to, step, slab, this.wet[k])
  }

  /** Earth dries and pales again: a few rows each frame. */
  weather(dt: number) {
    const { nx, nz, state, wet } = this, rows = 6, loss = Math.max(1, Math.round(255 * dt * nz / rows / 75)), dry = dt * nz / rows / 240
    for (let r = 0; r < rows; r++) {
      const j = this.sweep = (this.sweep + 1) % nz
      let some = false
      for (let k = j * nx, end = k + nx; k < end; k++) {
        const f = 4 * k + 2
        if (state[f]) { state[f] = Math.max(0, state[f] - loss); some = true }
        if (wet[k] > .22 && state[4 * k + 1]) { wet[k] = Math.max(.22, wet[k] - dry); some = true }
      }
      if (some) this.row(j)
    }
  }
  private row(j: number) {
    const d = this.dirtyRows
    if (d.length < 64 && !d.includes(j)) d.push(j)
  }
  /** Whole rows that only changed their colour. */
  readonly dirtyRows: number[] = []

  /** Cubic metres above (or, less than nothing, below) the old surface. */
  balance() {
    let sum = 0
    for (let k = 0; k < this.h.length; k++) sum += this.h[k] - this.natural[k]
    return sum * this.area
  }
  /** As if nobody had ever dug here: the turf is whole again, and the picture of what was touched is made anew. */
  reset() {
    const { nx, nz, h, natural, loose, wet, state, dirty } = this
    h.set(natural); this.laid.set(natural); this.laidTurn++; loose.fill(0); wet.fill(.2)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const s = 4 * (j * nx + i)
      if (!state[s + 1]) continue
      state[s] = state[s + 1] = state[s + 2] = 0
      dirty.x0 = Math.min(dirty.x0, i); dirty.x1 = Math.max(dirty.x1, i); dirty.z0 = Math.min(dirty.z0, j); dirty.z1 = Math.max(dirty.z1, j)
    }
    this.active.fill(0)
  }
  /** Lays the whole field out anew: metres of loose matter over the firm, and how far the firm itself is cut away. */
  shape(form: (u: number, v: number, k: number, out: { gone: number, loose: number, mix: Float32Array, wet: number, /** Metres that stood on it before and are dug away already. */ was: number }) => boolean) {
    const out = { gone: 0, loose: 0, mix: new Float32Array(4), wet: .3, was: 0 }, { nx, nz, cell } = this
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i
      if (!form(i * cell, j * cell, k, out)) continue
      const { gone, loose, mix, wet } = out
      this.loose[k] = loose
      this.h[k] = this.natural[k] - gone + loose
      this.laid[k] = this.h[k] + out.was
      this.wet[k] = wet
      this.dye(k, mix, 255, 1)
      this.state[4 * k + 2] = 200
      this.touch(i, j)
    }
    this.laidTurn++
  }
}
const natural = (f: EarthField, k: number) => f.natural[k]
const ringI = [1, -1, 0, 0, 1, 1, -1, -1], ringJ = [0, 0, 1, -1, 1, -1, 1, -1], ringK = [1, 1, 1, 1, Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2]
