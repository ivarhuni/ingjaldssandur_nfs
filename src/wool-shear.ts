import type { Pack } from './creatures/pack'

// Where the wool of a sheep sits. The body in public/animals has its fleece as
// thousands of locks. Here every lock learns its place on one sheet a flank: a row
// (from the neck back to the rump) and a column (from the belly up to the back).
// The same grid gives the skin below, which the animal file does not have, and
// the soft sheet (wool-fleece.ts) that carries the locks once they are cut.
// Metres of the animal as it was drawn: +z forward, +y up, +x its left.

export const rows = 27, cols = 25, nodes = rows * cols
/** Its middle from the nape down the neck and along the back: y, z. */
const axis: readonly (readonly [number, number])[] = [[.80, .405], [.735, .355], [.665, .30], [.62, .22], [.605, .10], [.60, 0], [.60, -.15], [.595, -.30], [.585, -.44], [.575, -.53]]
const legs = axis.slice(1).map(([y, z], i) => Math.hypot(y - axis[i][0], z - axis[i][1])), long = legs.reduce((a, b) => a + b, 0)
const spine = Array.from({ length: rows }, (_, r) => {
  let s = r / (rows - 1) * long, i = 0
  while (i < legs.length - 1 && s > legs[i]) s -= legs[i++]
  const u = Math.min(1, s / legs[i]), [y0, z0] = axis[i], [y1, z1] = axis[i + 1]
  return { y: y0 + (y1 - y0) * u, z: z0 + (z1 - z0) * u, ty: 0, tz: 0 }
})
for (const [r, p] of spine.entries()) {
  const a = spine[Math.max(0, r - 2)], b = spine[Math.min(rows - 1, r + 2)], l = Math.hypot(b.y - a.y, b.z - a.z)
  p.ty = (b.y - a.y) / l; p.tz = (b.z - a.z) / l
}
/** The way out from the middle in a row, for an angle from the belly (0) to the back (pi). side: 1 its left. */
const out = (r: number, angle: number, side: number): [number, number, number] => {
  const { ty, tz } = spine[r], s = Math.sin(angle), c = -Math.cos(angle)
  // Square to the way the row runs, upwards at the back.
  return [side * s, c * -tz, c * ty]
}
const angleOf = (c: number) => Math.PI * c / (cols - 1)

/** Two numbers in the grid between which something lies, and how far. */
const between = (v: number, n: number) => { const x = Math.max(0, Math.min(n - 1, v)), i = Math.min(n - 2, Math.floor(x)); return [i, x - i] as const }
/** A place on a sheet of rows by cols points, as the shader reads it. */
export function sheetAt(p: ArrayLike<number>, from: number, row: number, col: number, into: number[] | Float32Array | Float64Array, at = 0) {
  const [r, u] = between(row, rows), [c, v] = between(col, cols), a = from + 3 * (r * cols + c), b = a + 3 * cols
  for (let k = 0; k < 3; k++) into[at + k] = (p[a + k] * (1 - v) + p[a + 3 + k] * v) * (1 - u) + (p[b + k] * (1 - v) + p[b + 3 + k] * v) * u
  return into
}
const unit = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v }
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** Along the rows, along the columns, and off the sheet: the three ways a lock is measured in. */
export function sheetFrame(p: ArrayLike<number>, from: number, row: number, col: number) {
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], d = [0, 0, 0]
  sheetAt(p, from, row - .5, col, a); sheetAt(p, from, row + .5, col, b); sheetAt(p, from, row, col - .5, c); sheetAt(p, from, row, col + .5, d)
  const fr = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), fn = unit(cross(fr, [d[0] - c[0], d[1] - c[1], d[2] - c[2]]))
  return [fr, cross(fn, fr), fn] as const
}

/** What a copy of the body gets beside what its file has. */
export interface Shorn {
  /** Row, column and flank (0 its left, 1 its right) of the lock a point belongs to; flank -1 stays on the sheep. */
  cell: Float32Array
  /** The point against the root of its lock, and its normal, in the ways of the sheet there. */
  off: Float32Array
  grain: Float32Array
}
export interface Grid {
  /** Both flanks of the skin: 2 x nodes places, and the three bones that carry each. */
  at: Float32Array
  joint: Uint8Array
  weight: Float32Array
}
export interface Body { position: Float32Array; normal: Float32Array; index: ArrayLike<number>; joint: ArrayLike<number>; weight: ArrayLike<number>; mark: ArrayLike<number> }

/** Every lock is one island of the mesh. Gives each point the number of its lock, and each lock its root. */
function locksOf(b: Body) {
  const n = b.position.length / 3, up = new Int32Array(n)
  for (let i = 0; i < n; i++) up[i] = i
  const top = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  // Points that lie on each other belong together, also when the file has them twice.
  for (let t = 0; t < b.index.length; t += 3) {
    const i = b.index[t]
    if (b.joint[4 * i + 3] !== 1) continue
    const a = top(i), c = top(b.index[t + 1])
    up[a] = c
    up[top(b.index[t + 2])] = c
  }
  const lock = new Int32Array(n).fill(-1), number = new Map<number, number>(), sum: number[][] = [], box: number[][] = []
  for (let i = 0; i < n; i++) {
    if (b.joint[4 * i + 3] !== 1) continue
    const t = top(i)
    let k = number.get(t)
    if (k === undefined) { number.set(t, k = sum.length); sum.push([0, 0, 0, 0, i, 9]); box.push([9, 9, 9, -9, -9, -9]) }
    lock[i] = k
    for (let a = 0; a < 3; a++) { const v = b.position[3 * i + a]; box[k][a] = Math.min(box[k][a], v); box[k][3 + a] = Math.max(box[k][3 + a], v) }
    const s = sum[k], along = b.mark[4 * i] / 255, w = Math.exp(-14 * along)
    s[0] += w * b.position[3 * i]; s[1] += w * b.position[3 * i + 1]; s[2] += w * b.position[3 * i + 2]; s[3] += w
    if (along < s[5]) { s[5] = along; s[4] = i }
  }
  return { lock, roots: sum.map(([x, y, z, w, i], k) => ({ at: [x / w, y / w, z / w], i, long: Math.hypot(...[0, 1, 2].map(a => box[k][3 + a] - box[k][a])) })) }
}
/** Row, angle and radius of a place, seen from the middle of the body. */
export function around(p: ArrayLike<number>) {
  let best = Infinity, r = 0
  for (let k = 0; k < rows; k++) {
    const { y, z, ty, tz } = spine[k], dy = p[1] - y, dz = p[2] - z, off = Math.abs(dy * ty + dz * tz), far = Math.hypot(p[0], dy, dz), cost = off + .25 * far
    if (cost < best) { best = cost; r = k }
  }
  const s = spine[r], dy = p[1] - s.y, dz = p[2] - s.z, high = dy * -s.tz + dz * s.ty
  const row = Math.max(0, Math.min(rows - 1, r + (dy * s.ty + dz * s.tz) / (long / (rows - 1))))
  return { row, angle: Math.atan2(Math.abs(p[0]), -high), radius: Math.hypot(p[0], high) }
}

/** Reads the wool of a body. keep: bones whose wool stays on (the tuft on the brow, the tail). names: of the bones, for left and right. */
export function readWool(b: Body, keep: ReadonlySet<number>, names: readonly string[]) {
  const { lock, roots } = locksOf(b), n = b.position.length / 3
  // One island goes round the whole body, below all the locks. The skin stands in for it.
  const whole = roots.map(r => r.long > .45), stays = roots.map((r, i) => whole[i] || keep.has(b.joint[4 * r.i])), place = roots.map(r => ({ ...around(r.at), side: r.at[0] >= 0 ? 0 : 1 }))
  return {
    locks: roots.length,
    /** Whether a point belongs to that. */
    below: (i: number) => lock[i] >= 0 && whole[lock[i]],
    /** The skin below this wool. The middle copy of a body is enough for it. */
    grid(): Grid {
      const grid: Grid = { at: new Float32Array(6 * nodes), joint: new Uint8Array(6 * nodes), weight: new Float32Array(6 * nodes) }
      const cut = place.map((_, i) => i).filter(i => !stays[i]), m = cut.length
      const row = Float64Array.from(cut, i => place[i].row), col = Float64Array.from(cut, i => place[i].angle / Math.PI * (cols - 1)), far = Float64Array.from(cut, i => place[i].radius)
      const twin = names.map(name => /[LR]$/.test(name) ? names.indexOf(name.slice(0, -1) + (name.endsWith('L') ? 'R' : 'L')) : -1)
      const bones = [new Float64Array(names.length), new Float64Array(names.length)]
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        let sum = 0, radius = 0
        const thin = Math.max(.35, Math.sin(angleOf(c)))
        bones[0].fill(0); bones[1].fill(0)
        for (let q = 0; q < m; q++) {
          const dr = row[q] - r, dc = (col[q] - c) * thin, d = dr * dr + dc * dc
          if (d > 30) continue
          // Both flanks are the same shape: a root on one says something about the other as well.
          const w = Math.exp(-d / 3.4), { side } = place[cut[q]], o = 4 * roots[cut[q]].i
          sum += w; radius += w * far[q]
          if (d < 12) for (let k = 0; k < 3; k++) {
            const j = b.joint[o + k], share = b.weight[o + k] / 255 * w
            if (share > 0) { bones[side][j] += share; bones[1 - side][twin[j] >= 0 ? twin[j] : j] += share }
          }
        }
        for (const side of [0, 1]) {
          const o = 3 * (side * nodes + r * cols + c), way = out(r, angleOf(c), side ? -1 : 1), R = sum > 0 ? radius / sum : .16
          grid.at[o] = way[0] * R; grid.at[o + 1] = spine[r].y + way[1] * R; grid.at[o + 2] = spine[r].z + way[2] * R
          const list = Array.from(bones[side], (w, j) => [j, w]).filter(([, w]) => w > 0).sort((a, z) => z[1] - a[1]).slice(0, 3), all = list.reduce((a, [, w]) => a + w, 0) || 1
          for (let k = 0; k < 3; k++) { grid.joint[o + k] = list[k]?.[0] ?? 0; grid.weight[o + k] = list[k] ? list[k][1] / all : 0 }
        }
      }
      return grid
    },
    /** Every point against the root of its lock, on such a skin. */
    seat(g: Grid): Shorn {
      const cell = new Float32Array(3 * n).fill(-1), off = new Float32Array(3 * n), grain = new Float32Array(3 * n)
      const frames = roots.map((_, i) => {
        if (stays[i]) return
        const { row, angle, side } = place[i], col = angle / Math.PI * (cols - 1), from = side * 3 * nodes
        return { row, col, side, root: sheetAt(g.at, from, row, col, [0, 0, 0]) as number[], frame: sheetFrame(g.at, from, row, col) }
      })
      for (let i = 0; i < n; i++) {
        const f = lock[i] < 0 ? undefined : frames[lock[i]]
        if (!f) continue
        cell[3 * i] = f.row; cell[3 * i + 1] = f.col; cell[3 * i + 2] = f.side
        const x = b.position[3 * i] - f.root[0], y = b.position[3 * i + 1] - f.root[1], z = b.position[3 * i + 2] - f.root[2]
        const nx = b.normal[3 * i], ny = b.normal[3 * i + 1], nz = b.normal[3 * i + 2]
        for (let k = 0; k < 3; k++) { const w = f.frame[k]; off[3 * i + k] = x * w[0] + y * w[1] + z * w[2]; grain[3 * i + k] = nx * w[0] + ny * w[1] + nz * w[2] }
      }
      return { cell, off, grain }
    },
  }
}

// ---------- the skin ----------
/** The skin as a mesh of its own points: a tube along the rows, a little slimmer than the roots of the wool, so that no wool stands in it. It runs on into her head in front, however she bends her neck, and is round behind. bones: the numbers of her neck, nape and head. */
export function skinOf(grid: Grid, bones: readonly [neck: number, nape: number, head: number]) {
  const round = 2 * (cols - 1), position: number[] = [], joint: number[] = [], weight: number[] = [], index: number[] = []
  // Her neck is thin below its wool.
  const neck = (r: number) => { const u = Math.min(1, r / 7); return .66 + .34 * u * u * (3 - 2 * u) }
  const slim = (r: number, c: number) => neck(r) * (.90 - .07 * (1 - c / (cols - 1)) * Math.sin(Math.PI * Math.min(1, r / (rows - 1))))
  const join = (a: number, b: number) => { for (let s = 0; s < round; s++) { const n = (s + 1) % round; index.push(a + s, b + s, a + n, a + n, b + s, b + n) } }
  for (let r = 0; r < rows; r++) {
    for (let s = 0; s < round; s++) {
      // Up its left flank from the belly, down its right one.
      const side = s < cols ? 0 : 1, c = side ? round - s : s, o = 3 * (side * nodes + r * cols + c), k = slim(r, c)
      position.push(grid.at[o] * k, spine[r].y + (grid.at[o + 1] - spine[r].y) * k, spine[r].z + (grid.at[o + 2] - spine[r].z) * k)
      for (let j = 0; j < 3; j++) { joint.push(grid.joint[o + j]); weight.push(grid.weight[o + j]) }
    }
    if (r) join((r - 1) * round, r * round)
  }
  /** Rings that close an end, each so far on from it and so wide; the last one is a point. share: how much of it neck, nape and head carry. */
  const close = (from: number, y1: number, z1: number, rings: readonly (readonly [on: number, wide: number, share?: readonly [number, number, number]])[], front: boolean) => {
    let y = 0, z = 0, last = from
    for (let s = 0; s < round; s++) { y += position[3 * (from + s) + 1] / round; z += position[3 * (from + s) + 2] / round }
    for (const [on, wide, share] of rings) {
      const at = position.length / 3
      for (let s = 0; s < (wide ? round : 1); s++) {
        const o = 3 * (from + (wide ? s : cols - 1))
        position.push(wide * position[o], y + on * y1 + wide * (position[o + 1] - y), z + on * z1 + wide * (position[o + 2] - z))
        for (let j = 0; j < 3; j++) { joint.push(share ? bones[j] : joint[o + j]); weight.push(share ? share[j] : weight[o + j]) }
      }
      if (wide) front ? join(at, last) : join(last, at)
      else for (let s = 0; s < round; s++) { const a = last + s, b = last + (s + 1) % round; front ? index.push(at, a, b) : index.push(a, at, b) }
      last = at
    }
  }
  const a = spine[0], b = spine[rows - 1]
  close(0, -a.ty, -a.tz, [[.035, .88, [.25, .5, .25]], [.07, .62, [0, .4, .6]], [.09, 0, [0, 0, 1]]], true)
  close((rows - 1) * round, b.ty, b.tz, [[.022, .86], [.040, .58], [.050, 0]], false)
  return { position: new Float32Array(position), joint: Uint8Array.from(joint), weight: new Float32Array(weight), index }
}

/** Shares of three bones as bytes that make exactly 255 together. The bones carry a point into the valley, hundreds of metres from its middle: one byte too few and it stands metres beside the sheep. */
export function wholeShares(weight: Float32Array) {
  const out = new Uint8Array(weight.length)
  for (let i = 0; i < weight.length; i += 3) {
    const a = Math.round(255 * weight[i]), b = Math.min(255 - a, Math.round(255 * weight[i + 1]))
    out[i] = a; out[i + 1] = b; out[i + 2] = 255 - a - b
  }
  return out
}

/** A copy of an animal, unpacked. */
export function bodyOf(pack: Pack, level: number): Body & { coat: Uint8Array } {
  const { index, position, normal, joint, weight, mark, coat, low, size } = pack.copy(level), n = position.length / 3
  const at = new Float32Array(3 * n), out3 = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) at[3 * i + k] = low[k] + position[3 * i + k] / 65535 * size[k]
    let x = normal[2 * i] / 32767, y = normal[2 * i + 1] / 32767
    const z = 1 - Math.abs(x) - Math.abs(y)
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]
    const l = Math.hypot(x, y, z)
    out3[3 * i] = x / l; out3[3 * i + 1] = y / l; out3[3 * i + 2] = z / l
  }
  return { position: at, normal: out3, index: index as ArrayLike<number>, joint: joint as Uint8Array, weight: weight as Uint8Array, mark: mark as Uint8Array, coat: coat as Uint8Array }
}

// ---------- the clipper ----------
/** The stripes of a flank: seconds of each stroke, and of the way back for the next. Nobody shears like a clock. */
const strokes = [1.50, 1.65, 1.40, 1.60, 1.45] as const, stripes = strokes.length, back = .52
const begins = strokes.map((_, i) => strokes.slice(0, i).reduce((sum, s) => sum + s + back, 0))
export const flankSeconds = begins[stripes - 1] + strokes[stripes - 1] + back
/** Columns the clipper itself goes over. What is left at both edges comes off with it. */
const first = 3.2, last = cols - 1 - 3.2
const ease = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v) }

/** One flank under the clipper. It never leaves the wool, whatever is steered. */
export class Clip {
  /** Row up to which the wool is off, for every column. */
  readonly front = new Float32Array(cols)
  /** Seconds of work done. */
  time = 0
  /** Where the comb is. */
  row = 0
  col = 0
  /** 1 in the wool, 0 on the way back above it. */
  down = 0
  private readonly before = new Float32Array(cols)
  private stripe = 0
  private bend = 0
  /** way: 1 from the belly to the back, -1 the other way about. */
  constructor(readonly way: 1 | -1) { this.move(0, 0) }
  get done() { return this.time >= flankSeconds - 1e-6 }
  reset() { this.time = 0; this.stripe = 0; this.bend = 0; this.front.fill(0); this.before.fill(0); this.move(0, 0) }
  finish() { this.time = flankSeconds; this.stripe = stripes - 1; this.front.fill(rows); this.before.fill(rows); this.down = 0 }
  /** steer: -1 to 1 bends the stripe a little towards the neck or the rump. */
  move(dt: number, steer: number) {
    if (this.done) { this.finish(); return }
    this.time = Math.min(flankSeconds, this.time + dt)
    let now = this.stripe
    while (now < stripes - 1 && this.time >= begins[now + 1]) now++
    if (now !== this.stripe) { this.before.set(this.front); this.stripe = now; this.bend = 0 }
    this.bend += (Math.max(-1, Math.min(1, steer)) - this.bend) * (1 - Math.exp(-2.5 * dt))
    if (this.time >= flankSeconds) { this.finish(); return }
    const stroke = strokes[now], t = this.time - begins[now], u = Math.min(1, t / stroke), k = u * (1.5 - .5 * u * u) * .4 + ease(u) * .6
    const span = last - first, along = first + span * k
    this.down = t < stroke ? ease(u * 9) * ease((1 - u) * 9) : 0
    const at = t < stroke ? along : last - span * ease((t - stroke) / back)
    this.col = this.way > 0 ? at : cols - 1 - at
    const edge = this.edge(this.col, now, this.bend)
    this.row = Math.max(.6, Math.min(rows - 1.2, edge - .5 * rows / stripes))
    // Behind the comb the wool is off. The edges the lens hardly sees come along at both ends of the stroke.
    const reach = t < stroke ? along - 1.0 + (k < .06 ? -9 + 150 * k : 0) + (k > .94 ? (k - .94) * 150 : 0) : 99
    for (let c = 0; c < cols; c++) {
      const from = this.way > 0 ? c : cols - 1 - c, w = ease((reach - from) / 1.4 + .5)
      const goal = this.before[c] + (this.edge(c, now, this.bend) - this.before[c]) * w
      this.front[c] = Math.max(this.front[c], goal)
    }
  }
  /** The row a stripe reaches at a column: straight round the ribs, bent a little by whoever steers. */
  private edge(c: number, stripe: number, bend: number) {
    if (stripe >= stripes - 1) return rows
    const wide = rows / stripes, middle = 1 - Math.abs(c / (cols - 1) * 2 - 1) ** 2
    return Math.max(this.before[Math.round(Math.max(0, Math.min(cols - 1, c)))] + .3, (stripe + 1) * wide + bend * .34 * wide * middle + .16 * wide * Math.sin(c * .9 + stripe * 2.1))
  }
}
