import * as T from 'three'
import { ball, newBrush, reaches, touch, type Brush, type Four } from './coat-brush'
import type { Done, Hit, Washable, Work } from './coat'
import { dirts, noDirt, type Dirt } from './coat-look'
import { coatTile } from './coat-tile'
import { gpuJob } from './gpu-jobs'

// A coat for what has no square to be unwrapped into: a calf with a thousand tufts, a
// tractor with four hundred bolts, anything that bends. The thing stands, as it was
// modelled, in a block of soft little cubes, and what lies on it is how full each cube is.
// Its own shader asks the cube at the place the point had at rest, and tears the soft
// edge with fine noise, so four centimetres look like one. Nothing is read back: the
// cubes live here and are sent over when they change.
//
//   const grid = new SoftGrid([{ position, index }], .05)
//   const sheet = new SoftSheet(grid, 1), coat = new SoftCoat(sheet, 0, root, { need: (x, y, z) => [y < 1 ? 1 : .3, 0] })
//   for (const m of materials) wear(m, sheet)      // a lit finish; its geometry gets restPlace()
//   coat.stroke(...), coat.share(), coat.finish() as with a Coat

export interface SoftShape { position: ArrayLike<number>, index?: ArrayLike<number> | null }
interface Block { x: number, y: number, z: number, r: number, first: number, count: number, real: number, left: number }

const near26: [number, number, number][] = []
for (let z = -1; z < 2; z++) for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) if (x || y || z) near26.push([x, y, z])

/** The block of cubes round a shape. One for everybody of the same shape. */
export class SoftGrid {
  readonly low = new T.Vector3()
  readonly wide = new T.Vector3()
  readonly nx: number; readonly ny: number; readonly nz: number
  /** Which cube, its middle, the slope there, and whether it is counted. */
  readonly cube: Uint32Array
  readonly at: Float32Array
  readonly up: Float32Array
  readonly real: Uint8Array
  /** The one below, for what runs down. -1: it drips off. */
  readonly below: Int32Array
  readonly blocks: Block[] = []
  readonly solid: Int32Array
  /** Square metres of a counted cube. */
  readonly each: number

  constructor(shapes: readonly SoftShape[], readonly cell = .05) {
    const box = new T.Box3(), v = new T.Vector3()
    for (const { position: p } of shapes) for (let i = 0; i < p.length; i += 3) box.expandByPoint(v.set(p[i], p[i + 1], p[i + 2]))
    this.low.copy(box.min).addScalar(-1.6 * cell)
    box.getSize(this.wide).addScalar(3.2 * cell)
    const nx = this.nx = Math.ceil(this.wide.x / cell), ny = this.ny = Math.ceil(this.wide.y / cell), nz = this.nz = Math.ceil(this.wide.z / cell), all = nx * ny * nz
    this.wide.set(nx, ny, nz).multiplyScalar(cell)
    const { low } = this, sum = new Float32Array(3 * all), mass = new Float32Array(all)
    // ---- every triangle leaves its slope in the cubes it goes through
    for (const { position: p, index } of shapes) {
      const n = index?.length ?? p.length / 3
      for (let f = 0; f < n; f += 3) {
        const a = 3 * (index?.[f] ?? f), b = 3 * (index?.[f + 1] ?? f + 1), c = 3 * (index?.[f + 2] ?? f + 2)
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], wx = p[c] - p[a], wy = p[c + 1] - p[a + 1], wz = p[c + 2] - p[a + 2]
        const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, area = Math.hypot(x, y, z)
        if (!(area > 1e-10)) continue
        const steps = Math.min(40, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(wx, wy, wz)) / cell * 1.7)), many = (steps + 1) * (steps + 2) / 2, k = 1 / many
        for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
          const s = i / steps, t = j / steps
          const o = Math.floor((p[a] + ux * s + wx * t - low.x) / cell) + nx * (Math.floor((p[a + 1] + uy * s + wy * t - low.y) / cell) + ny * Math.floor((p[a + 2] + uz * s + wz * t - low.z) / cell))
          sum[3 * o] += x * k; sum[3 * o + 1] += y * k; sum[3 * o + 2] += z * k; mass[o] += area * k
        }
      }
    }
    // ---- cubes with skin in them, and one more layer all round
    const solid = this.solid = new Int32Array(all).fill(-1), list: number[] = []
    for (let o = 0; o < all; o++) if (mass[o] > 0) list.push(o)
    const counted = list.length, take = new Uint8Array(all)
    for (const o of list) take[o] = 1
    for (let i = 0; i < counted; i++) {
      const o = list[i], x = o % nx, y = Math.floor(o / nx) % ny, z = Math.floor(o / nx / ny)
      for (const [a, b, c] of near26) {
        const X = x + a, Y = y + b, Z = z + c
        if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue
        const q = X + nx * (Y + ny * Z)
        if (!take[q]) { take[q] = 2; list.push(q) }
        if (take[q] === 2) { sum[3 * q] += sum[3 * o] * .3; sum[3 * q + 1] += sum[3 * o + 1] * .3; sum[3 * q + 2] += sum[3 * o + 2] * .3 }
      }
    }
    // Neighbours stand together, so a brush asks for a handful of blocks.
    const side = 5, key = (o: number) => Math.floor(o % nx / side) + 1000 * (Math.floor(Math.floor(o / nx) % ny / side) + 1000 * Math.floor(Math.floor(o / nx / ny) / side))
    const order = list.map(o => [key(o), o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), n = order.length
    this.cube = new Uint32Array(n); this.at = new Float32Array(3 * n); this.up = new Float32Array(3 * n); this.real = new Uint8Array(n); this.below = new Int32Array(n)
    const { at, up, real, cube, below } = this
    order.forEach(([, o], i) => {
      cube[i] = o; solid[o] = i
      at[3 * i] = low.x + (o % nx + .5) * cell; at[3 * i + 1] = low.y + (Math.floor(o / nx) % ny + .5) * cell; at[3 * i + 2] = low.z + (Math.floor(o / nx / ny) + .5) * cell
      const l = Math.hypot(sum[3 * o], sum[3 * o + 1], sum[3 * o + 2]) || 1
      up[3 * i] = sum[3 * o] / l; up[3 * i + 1] = sum[3 * o + 1] / l; up[3 * i + 2] = sum[3 * o + 2] / l
      if (take[o] === 1) real[i] = 1
    })
    // Only what a hand could reach is counted: from there one gets out into the open.
    for (let i = 0; i < n; i++) if (real[i]) {
      const x = cube[i] % nx, y = Math.floor(cube[i] / nx) % ny, z = Math.floor(cube[i] / nx / ny)
      let free = false
      for (const [a, b, c] of near26) {
        if (free || b < 0 || a * up[3 * i] + b * up[3 * i + 1] + c * up[3 * i + 2] < .3) continue
        let X = x + 2 * a, Y = y + 2 * b, Z = z + 2 * c
        for (free = true; free && X >= 0 && Y >= 0 && Z >= 0 && X < nx && Y < ny && Z < nz; X += a, Y += b, Z += c) if (take[X + nx * (Y + ny * Z)] === 1) free = false
      }
      if (!free) real[i] = 0
    }
    for (let i = 0; i < n; i++) {
      const o = cube[i], y = Math.floor(o / nx) % ny
      below[i] = -1
      if (y > 0) { const x = o % nx, z = Math.floor(o / nx / ny), sx = Math.sign(Math.round(up[3 * i] * .8)), sz = Math.sign(Math.round(up[3 * i + 2] * .8)); for (const [a, c] of [[0, 0], [sx, 0], [0, sz], [sx, sz]]) if (below[i] < 0 && x + a >= 0 && x + a < nx && z + c >= 0 && z + c < nz) below[i] = solid[x + a + nx * (y - 1 + ny * (z + c))] }
    }
    for (let i = 0; i < n;) {
      const from = i, k = order[i][0]
      while (i < n && order[i][0] === k) i++
      const b: Block = { x: 0, y: 0, z: 0, r: 0, first: from, count: i - from, real: 0, left: 0 }
      for (let j = from; j < i; j++) { b.x += at[3 * j] / b.count; b.y += at[3 * j + 1] / b.count; b.z += at[3 * j + 2] / b.count; b.real += real[j] }
      for (let j = from; j < i; j++) b.r = Math.max(b.r, Math.hypot(at[3 * j] - b.x, at[3 * j + 1] - b.y, at[3 * j + 2] - b.z))
      this.blocks.push(b)
    }
    this.each = cell * cell * 1.2
  }
}

/** The block as the graphics card has it, with room for several of the same shape, and the colours of what lies on them. */
export class SoftSheet {
  readonly data: Uint8Array<ArrayBuffer>
  readonly texture: T.Data3DTexture
  readonly uniforms
  private stale = true
  constructor(readonly grid: SoftGrid, readonly rows = 1, dirt: readonly Dirt[] = [dirts.mud, dirts.dust]) {
    const { nx, ny, nz } = grid
    this.data = new Uint8Array(4 * nx * ny * nz * rows)
    const t = this.texture = new T.Data3DTexture(this.data, nx, ny, nz * rows)
    t.format = T.RGBAFormat; t.type = T.UnsignedByteType
    t.minFilter = t.magFilter = T.LinearFilter
    t.generateMipmaps = false; t.unpackAlignment = 4
    const row = (k: number) => dirt[k] ?? noDirt, c = new T.Color(), four = (of: (d: Dirt) => T.Vector4) => ({ value: [0, 1].map(k => of(row(k))) })
    this.uniforms = {
      softMap: { value: t }, coatTile: { value: coatTile.map }, softLow: { value: grid.low }, softWide: { value: grid.wide }, softRows: { value: new T.Vector2(rows, nz) }, softNow: { value: 0 },
      softA: four(d => { c.setHex(d.a); return new T.Vector4(c.r, c.g, c.b, d.cover) }), softB: four(d => { c.setHex(d.b); return new T.Vector4(c.r, c.g, c.b, d.rough) }),
      softC: four(d => new T.Vector4(d.relief, d.scale, d.soft, 0)), softW: four(d => new T.Vector4(...d.torn)),
      /** For each of them: a ring of light round a place, how much it glitters, how strongly what is left glows. */
      softRing: { value: Array.from({ length: Math.max(4, rows) }, () => new T.Vector4(0, 0, 0, -1)) }, softLit: { value: Array.from({ length: Math.max(4, rows) }, () => new T.Vector2()) },
    }
  }
  change() { this.stale = true }
  update(dt: number) {
    this.uniforms.softNow.value += dt
    if (this.stale) { this.texture.needsUpdate = true; this.stale = false }
  }
  dispose() { this.texture.dispose() }
}

export interface SoftOptions {
  /** How thick each of the two kinds lies at the start: at a place at rest, with its slope. */
  need: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => readonly [number, number]
  /** How hard it sits, against a wall's dirt. */
  hold?: readonly [number, number]
}
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v

export class SoftCoat implements Washable {
  readonly toWorld = new T.Matrix4()
  readonly toRest = new T.Matrix4()
  private readonly now: Float32Array
  private readonly left: Float32Array
  private readonly shift: number
  private whole = 0
  private rest = 0
  private readonly hold: readonly [number, number]
  private wave?: { at: T.Vector3, r: number, end: number, speed: number }
  private done = false
  private turn = 0
  private busy = 0
  /** Foam on it, 0 to 1, and how wet it is. */
  foam = 0
  wet = 0

  /** where: whatever stands where it stands, or nothing when place() says it. */
  constructor(readonly sheet: SoftSheet, readonly row: number, private readonly where: T.Object3D | undefined, private readonly o: SoftOptions) {
    const { grid } = sheet
    this.now = new Float32Array(4 * grid.cube.length)
    this.left = new Float32Array(grid.blocks.length)
    this.shift = grid.nx * grid.ny * grid.nz * row
    this.hold = o.hold ?? [.42, .7]
    this.soil()
  }
  /** Dirty again, all over. */
  soil() {
    const { grid } = this.sheet, { at, up, real, blocks } = grid, { now, o } = this
    now.fill(0)
    this.whole = this.rest = 0
    blocks.forEach((b, k) => {
      let left = 0
      for (let i = b.first; i < b.first + b.count; i++) {
        const [m, d] = o.need(at[3 * i], at[3 * i + 1], at[3 * i + 2], up[3 * i], up[3 * i + 1], up[3 * i + 2])
        now[4 * i] = clamp(m); now[4 * i + 1] = clamp(d)
        if (real[i]) left += Math.max(now[4 * i], now[4 * i + 1])
        this.write(i)
      }
      this.left[k] = left
      this.whole += left
    })
    this.rest = this.whole
    this.done = false; this.wave = undefined
    this.sheet.change()
  }
  private write(i: number) {
    const o = 4 * (this.shift + this.sheet.grid.cube[i]), { data } = this.sheet, { now } = this
    data[o] = now[4 * i] * 255; data[o + 1] = now[4 * i + 1] * 255; data[o + 2] = now[4 * i + 2] * 255; data[o + 3] = now[4 * i + 3] * 255
  }
  /** Where it stands, for whoever has no object of its own. */
  place(m: T.Matrix4) { this.toWorld.copy(m); this.toRest.copy(m).invert() }

  private readonly report: Done = { gone: [0, 0, 0, 0], all: 0, at: new T.Vector3() }
  stroke(b: Brush, dt: number, { take, lay, water = 0, foam = 0, rinse = 0 }: Work): Done {
    const { report, now, left, hold } = this, { gone } = report, { grid } = this.sheet, { at, up, real, blocks, each } = grid
    gone[0] = gone[1] = gone[2] = gone[3] = report.all = 0
    report.at.set(0, 0, 0)
    if (!(dt > 0)) return report
    const t0 = (take?.[0] ?? 0) * hold[0], t1 = (take?.[1] ?? 0) * hold[1], l0 = lay?.[0] ?? 0, l1 = lay?.[1] ?? 0, wets = water * 1.6 + foam * .35
    let any = false
    for (let k = 0; k < blocks.length; k++) {
      const c = blocks[k]
      if (!reaches(b, c.x, c.y, c.z, c.r + .05)) continue
      let sum = 0
      for (let i = c.first; i < c.first + c.count; i++) {
        const w = touch(b, at[3 * i], at[3 * i + 1], at[3 * i + 2], up[3 * i], up[3 * i + 1], up[3 * i + 2]) * dt, o = 4 * i
        if (w > 0) {
          any = true
          const m = now[o], d = now[o + 1]
          let m1 = clamp(m + (l0 - t0) * w), d1 = clamp(d + (l1 - t1) * w)
          // The last thin bit lets go as a whole.
          if (t0 && m1 < .22) m1 = 0
          if (t1 && d1 < .14) d1 = 0
          now[o] = m1; now[o + 1] = d1
          now[o + 2] = clamp(now[o + 2] + (foam - rinse * .55) * w)
          now[o + 3] = clamp(now[o + 3] + wets * w)
          if (real[i]) { const a = (m - m1) * each, e = (d - d1) * each; gone[0] += a; gone[1] += e; const off = a + e; if (off > 0) { report.all += off; report.at.x += at[3 * i] * off; report.at.y += at[3 * i + 1] * off; report.at.z += at[3 * i + 2] * off } }
          this.write(i)
        }
        if (real[i]) sum += Math.max(now[o], now[o + 1])
      }
      this.rest += sum - left[k]
      left[k] = sum
    }
    if (report.all > 0) report.at.multiplyScalar(1 / report.all)
    if (any) { this.busy = 9; this.sheet.change() }
    return report
  }

  share() { return this.done || !this.whole ? 1 : clamp(1 - this.rest / this.whole) }
  /** Mean of what still lies there within r, 0 to 1. */
  around(_part: number, at: T.Vector3, r: number) {
    let left = 0, all = 0
    this.sheet.grid.blocks.forEach((c, k) => { if (Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z) < r + c.r * .4) { left += this.left[k]; all += c.real } })
    return all ? left / all : 0
  }
  toDo(_part: number, from: T.Vector3, out: T.Vector3, big = 1.0, up?: T.Vector3) {
    const { blocks, up: slope, at, real } = this.sheet.grid
    let best = Infinity, found = -1
    for (let k = 0; k < blocks.length; k++) {
      const c = blocks[k]
      if (!c.real || this.left[k] < .16 * c.real) continue
      const cost = Math.hypot(c.x - from.x, (c.y - from.y) * 1.2, c.z - from.z) - big * this.left[k] / c.real
      if (cost < best) { best = cost; found = k }
    }
    if (found < 0) return false
    // The dirtiest cube of it, not its hollow middle.
    const c = blocks[found]
    let most = 0, i = c.first
    for (let j = c.first; j < c.first + c.count; j++) if (real[j]) { const v = Math.max(this.now[4 * j], this.now[4 * j + 1]); if (v > most) { most = v; i = j } }
    out.set(at[3 * i], at[3 * i + 1], at[3 * i + 2])
    if (up) up.set(slope[3 * i], slope[3 * i + 1], slope[3 * i + 2])
    return true
  }
  meets(from: T.Vector3, way: T.Vector3, far: number, out: Hit): boolean {
    const { low, wide, nx, ny, nz, cell, solid, at, up, real } = this.sheet.grid
    let near = 0, end = far
    for (const q of ['x', 'y', 'z'] as const) {
      const w = way[q], a = (low[q] - from[q]) / w, b = (low[q] + wide[q] - from[q]) / w
      if (Math.abs(w) < 1e-6) { if (from[q] < low[q] || from[q] > low[q] + wide[q]) return false; continue }
      near = Math.max(near, Math.min(a, b)); end = Math.min(end, Math.max(a, b))
    }
    for (let t = near + cell * .25; t < end; t += cell * .5) {
      const x = Math.floor((from.x + way.x * t - low.x) / cell), y = Math.floor((from.y + way.y * t - low.y) / cell), z = Math.floor((from.z + way.z * t - low.z) / cell)
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue
      const i = solid[x + nx * (y + ny * z)]
      if (i < 0 || !real[i]) continue
      out.normal.set(up[3 * i], up[3 * i + 1], up[3 * i + 2])
      if (out.normal.dot(way) > .2) continue
      out.far = Math.max(.05, t); out.part = 0
      out.point.copy(from).addScaledVector(way, out.far)
      void at
      return true
    }
    return false
  }
  private readonly rag = newBrush()
  polish(_part: number, at: T.Vector3, r = .3) { return this.stroke(ball(this.rag, at, r), 1, { take: [9, 9, 9, 9] satisfies Four }) }
  finish(_part: number, from: T.Vector3, speed = 4) {
    if (this.done) return
    this.done = true
    let end = 0
    for (const c of this.sheet.grid.blocks) end = Math.max(end, Math.hypot(c.x - from.x, c.y - from.y, c.z - from.z) + c.r)
    this.wave = { at: from.clone(), r: .1, end, speed }
  }
  clean() { this.now.fill(0); this.left.fill(0); this.rest = 0; this.done = true; for (let i = 0; i < this.sheet.grid.cube.length; i++) this.write(i); this.sheet.change() }
  help(_part: number, strength: number) { this.sheet.uniforms.softLit.value[this.row].y = strength }
  /** All the water and foam at once, for whoever shakes: how much there was. */
  shake(k = 1) {
    const { now } = this, had = this.foam + this.wet
    for (let i = 0; i < now.length; i += 4) { now[i + 2] *= 1 - k; now[i + 3] *= 1 - k * .8 }
    for (let i = 0; i < now.length / 4; i++) this.write(i)
    this.sheet.change()
    return had
  }
  /** Foam everywhere above a height, for a moment of glory. */
  lather(amount: number, from = -9) {
    const { now } = this, { at } = this.sheet.grid
    for (let i = 0; i < now.length / 4; i++) if (at[3 * i + 1] > from) { now[4 * i + 2] = Math.max(now[4 * i + 2], amount); now[4 * i + 3] = 1; this.write(i) }
    this.busy = 9
    this.sheet.change()
  }

  update(dt: number) {
    if (this.where) { this.where.updateWorldMatrix(true, false); this.toWorld.copy(this.where.matrixWorld); this.toRest.copy(this.toWorld).invert() }
    const lit = this.sheet.uniforms.softLit.value[this.row], ring = this.sheet.uniforms.softRing.value[this.row], { now } = this, { grid } = this.sheet, n = grid.cube.length
    lit.x = Math.max(0, lit.x - dt * .5)
    if (!dt) return
    const { wave } = this
    if (wave) {
      wave.r += wave.speed * dt
      ring.set(wave.at.x, wave.at.y, wave.at.z, wave.r)
      lit.x = 1
      for (let i = 0; i < n; i++) if (Math.hypot(grid.at[3 * i] - wave.at.x, grid.at[3 * i + 1] - wave.at.y, grid.at[3 * i + 2] - wave.at.z) < wave.r) { now[4 * i] = now[4 * i + 1] = 0; now[4 * i + 2] *= .8; this.write(i) }
      this.sheet.change()
      if (wave.r > wave.end + .4) { this.wave = undefined; this.left.fill(0); this.rest = 0; ring.w = -1 }
    }
    // Foam slides down and drips off, water dries. Every fourth frame is enough for that.
    this.busy = Math.max(0, this.busy - dt)
    this.turn += dt
    if (!this.busy || this.turn < .066) return
    const step = this.turn, slide = 1 - Math.exp(-step * .55), dry = Math.exp(-step * .10), fade = Math.exp(-step * .05)
    this.turn = 0
    let foam = 0, wet = 0
    for (let i = 0; i < n; i++) {
      const f = now[4 * i + 2], w = now[4 * i + 3]
      if (f > .004 || w > .004) {
        const go = f * slide * (.25 + .75 * f), to = grid.below[i]
        now[4 * i + 2] = (f - go) * fade
        if (to >= 0) { now[4 * to + 2] = Math.min(1, now[4 * to + 2] + go); now[4 * to + 3] = Math.max(now[4 * to + 3], w * .97) }
        now[4 * i + 3] = w * dry
        this.write(i)
      }
      foam += f; wet += w
    }
    this.foam = foam / n; this.wet = wet / n
    this.sheet.change()
  }
}

// ---------------------------------------------------------------- how it looks
/** What every shader needs that asks the cubes. */
export const softHead = /* glsl */`
  uniform highp sampler3D softMap;
  uniform sampler2D coatTile;
  uniform vec3 softLow, softWide;
  uniform vec2 softRows;
  uniform float softNow;
  uniform vec4 softA[2], softB[2], softC[2], softW[2], softRing[ROWS];
  uniform vec2 softLit[ROWS];
  vec4 softAt(vec3 p, float row) {
    vec3 q = (p - softLow)/softWide;
    q.z = (row + clamp(q.z,.5/softRows.y,1. - .5/softRows.y))/softRows.x;
    return textureLod(softMap,q,0.);
  }
  // Noise that lies on the thing from three sides.
  vec4 softTile(vec3 p, vec3 n, float s) {
    vec3 w = pow(abs(n),vec3(4.)); w /= w.x + w.y + w.z + 1e-5;
    return texture2D(coatTile,p.zy*s)*w.x + texture2D(coatTile,p.xz*s)*w.y + texture2D(coatTile,p.xy*s + .37)*w.z;
  }
  // What lies on a place: its colour over the one below, how much it hides, how rough and how high it is.
  void softLies(vec3 p, vec3 n, float row, inout vec3 col, inout float rough, out float hides, out float high, out vec3 glow) {
    vec4 m = softAt(p,row);
    hides = 0.; high = 0.; glow = vec3(0.);
    float soaked = clamp(m.a*1.2,0.,1.);
    col *= 1. - .14*soaked;
    rough = mix(rough,rough*.45,soaked);
    float left = 0.;
    for (int k = 0; k < 2; k++) {
      float lies = k == 0 ? m.r : m.g;
      if (lies < .012 || softA[k].a <= 0.) continue;
      vec4 c = softC[k];
      float t = dot(softTile(p,n,c.y + float(k)*.13),softW[k]), cover = smoothstep(t - c.z,t + c.z,lies*(1. + 2.*c.z) - c.z), film = smoothstep(0.,.4,lies)*.55*(1. - cover);
      vec3 tone = mix(softA[k].rgb,softB[k].rgb,smoothstep(.2,.8,t))*(1. - .45*soaked)*(.70 + .30*smoothstep(0.,.6,cover));
      float o = max(cover*softA[k].a,film);
      col = mix(col,mix(tone,softB[k].rgb*(1. - .4*soaked),film/(film + cover + .001)),o);
      rough = mix(rough,mix(softB[k].a,softB[k].a*.35,soaked),o);
      high += cover*c.x*(.4 + 1.1*t);
      hides = max(hides,o); left = max(left,o);
    }
    if (m.b > .02) {
      vec4 t = softTile(p + vec3(0.,.02*softNow,0.),n,2.1);
      float d = t.r*.65 + t.g*.35, foam = smoothstep(d*.50,d*.50 + .28,m.b);
      col = mix(col,vec3(.93,.955,.975)*(.90 + .10*t.g),foam);
      rough = mix(rough,.55,foam); high += foam*(.008 + .016*d); hides = max(hides,foam);
      glow += vec3(.030,.036,.045)*foam;
    }
    int r = int(row + .5);
    if (softRing[r].w > 0. || softLit[r].x > 0.) {
      float far = distance(p,softRing[r].xyz) - softRing[r].w, star = softTile(p,n,1.9).a*softTile(p.zxy,n,.83).a;
      glow += vec3(1.5,1.8,2.)*exp(-far*far*60.)*step(0.,softRing[r].w) + vec3(3.)*softLit[r].x*smoothstep(.50,.70,star*(.8 + .3*sin(softNow*9. + p.y*30.)));
    }
    float run = fract(p.y*.6 - softNow*.45);
    glow += vec3(.62,.50,.26)*left*softLit[r].y*(.06 + .8*smoothstep(0.,.16,run)*smoothstep(.42,.16,run));
  }
`
const rowsOf = (glsl: string, sheet: SoftSheet) => glsl.replaceAll('ROWS', String(Math.max(4, sheet.rows)))
export const softGLSL = (sheet: SoftSheet) => rowsOf(softHead, sheet)

const doors = ['physical', 'lambert', 'phong', 'toon'].map(kind => '#include <lights_' + kind + '_fragment>')
/** Puts a soft coat on a lit finish that belongs to this thing alone. Its geometry needs `softPlace` (restPlace). */
export function wear<M extends T.Material>(material: M, sheet: SoftSheet, row = 0): M {
  const before = material.onBeforeCompile, own = Object.hasOwn(material, 'customProgramCacheKey'), was = material.customProgramCacheKey, key = own ? () => was.call(material) : () => before.toString()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, sheet.uniforms)
    shader.vertexShader = 'attribute vec3 softPlace;\nvarying vec3 softV;\n' + shader.vertexShader.replace('#include <project_vertex>', 'softV = softPlace;\n#include <project_vertex>')
    let f = shader.fragmentShader
    const door = doors.find(d => f.includes(d))
    if (door) f = f.replace(door, () => `{
      vec3 q0 = dFdx(softV), q1 = dFdy(softV), n = normalize(cross(q0,q1) + vec3(1e-7));
      float rough = .8, high; vec3 glow;
      #ifdef STANDARD
        rough = roughnessFactor;
      #endif
      softLies(softV,n,${row.toFixed(1)},diffuseColor.rgb,rough,softHides,high,glow);
      diffuseColor.a = max(diffuseColor.a,softHides);
      totalEmissiveRadiance = totalEmissiveRadiance*(1. - softHides) + glow;
      #ifdef STANDARD
        roughnessFactor = clamp(rough,.05,1.);
        metalnessFactor *= 1. - softHides;
      #endif
      // Clods have sides.
      vec3 vx = dFdx(-vViewPosition), vy = dFdy(-vViewPosition), s = cross(vy,normal), t = cross(normal,vx);
      float area = dot(vx,s);
      vec3 slope = (dFdx(high)*s + dFdy(high)*t)*sign(area)/max(abs(area),1e-9);
      slope *= min(1.,1.1/max(length(slope),1e-4));
      normal = normalize(normal - slope);
    }\n` + door)
    // Lettering and lamps that no light falls on: what lies on them gets the light of an ordinary day.
    if (!door) f = f.replace('#include <opaque_fragment>', () => `{
      vec3 q0 = dFdx(softV), q1 = dFdy(softV); float rough, high; vec3 glow;
      softLies(softV,normalize(cross(q0,q1) + vec3(1e-7)),${row.toFixed(1)},diffuseColor.rgb,rough,softHides,high,glow);
      diffuseColor.a = max(diffuseColor.a,softHides);
      outgoingLight = mix(outgoingLight,diffuseColor.rgb*.8 + glow,softHides);
    }\n#include <opaque_fragment>`)
    // What covers the lacquer has no mirror in it.
    else f = f.replace('#include <opaque_fragment>', () => 'outgoingLight = mix(outgoingLight,reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + .5*reflectedLight.directSpecular + totalEmissiveRadiance,softHides);\n#include <opaque_fragment>')
    shader.fragmentShader = 'varying vec3 softV;\nfloat softHides = 0.;\n' + softGLSL(sheet) + f
  }
  material.customProgramCacheKey = () => key() + '+soft' + sheet.rows + ':' + row
  material.needsUpdate = true
  return material
}
/** Every mesh below root learns where each of its points was at rest. Gives the shape for a SoftGrid. */
export function restPlace(root: T.Object3D, skip: (m: T.Mesh) => boolean = () => false): { shapes: SoftShape[], meshes: T.Mesh[] } {
  root.updateWorldMatrix(true, true)
  const back = root.matrixWorld.clone().invert(), m = new T.Matrix4(), v = new T.Vector3(), shapes: SoftShape[] = [], meshes: T.Mesh[] = [], used = new Set<T.BufferGeometry>()
  root.traverse(o => {
    if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh || skip(o)) return
    // Four wheels are often one shape: each needs corners of its own.
    if (used.has(o.geometry)) { const own = new T.BufferGeometry().setIndex(o.geometry.index); for (const [name, a] of Object.entries(o.geometry.attributes)) own.setAttribute(name, a as T.BufferAttribute); own.groups = o.geometry.groups; o.geometry = own }
    used.add(o.geometry)
    const p = o.geometry.attributes.position as T.BufferAttribute, out = new Float32Array(3 * p.count)
    m.multiplyMatrices(back, o.matrixWorld)
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); out[3 * i] = v.x; out[3 * i + 1] = v.y; out[3 * i + 2] = v.z }
    o.geometry.setAttribute('softPlace', new T.BufferAttribute(out, 3))
    shapes.push({ position: out, index: o.geometry.index?.array })
    meshes.push(o)
  })
  return { shapes, meshes }
}
/** Dresses every finish below root once. Gives the coat. */
export function softCoat(root: T.Object3D, o: SoftOptions & { cell?: number, dirt?: readonly Dirt[], skip?: (m: T.Mesh) => boolean }) {
  const { shapes, meshes } = restPlace(root, o.skip), sheet = new SoftSheet(new SoftGrid(shapes, o.cell ?? .06), 1, o.dirt), worn = new Map<T.Material, T.Material>()
  // Finishes are shared with the rest of the valley, so it gets a set of its own.
  const own = (m: T.Material) => { let mine = worn.get(m); if (!mine) { mine = m.clone(); mine.onBeforeCompile = m.onBeforeCompile; if (Object.hasOwn(m, 'customProgramCacheKey')) mine.customProgramCacheKey = m.customProgramCacheKey; mine.userData = m.userData; worn.set(m, wear(mine, sheet)) } return mine }
  for (const mesh of meshes) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material)
  return new SoftCoat(sheet, 0, root, o)
}
