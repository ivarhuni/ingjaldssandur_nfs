import * as T from 'three'
import { clamp, floor, lump, lumps, mix, muck, soft } from './layout'
import { before } from './litres'
import { fastNormals } from '../../fast-normals'
import { dice as rolls, folds, stalkCorners, stalks, type Stalks } from './mousse-shape'

// The dark layer of a winter. Heights on a grid are the truth: the picture is drawn from them, and what
// a shovel or a bucket takes off is counted here. Ahead of the split lie the litres of the shovels, behind
// it those of the loaders, and each half has exactly what the books say (litres.ts).

const up = 1e-4, cell = .04
const shovels = before().floor0 - before().corner, loaders = before().corner + before().floor1

export class Layer {
  readonly mesh: T.Mesh
  readonly nx = Math.round((muck.right - muck.left) / cell) + 3
  readonly nz = Math.round((muck.front - muck.back) / cell) + 3
  private readonly h = new Float64Array(this.nx * this.nz)
  private readonly full = new Float64Array(this.nx * this.nz)
  private readonly x0 = muck.left - cell
  private readonly z0 = muck.back - cell
  /** Where the uncut layer begins in each column of the shovels, from the window (0) to the manger. */
  readonly edge = new Float64Array(muck.columns)
  private readonly columnWide = (muck.right - muck.left) / muck.columns
  constructor(material: T.Material) {
    const { nx, nz, h, x0, z0, full } = this, split = muck.split, sums = [0, 0]
    for (let i = 1; i < nx - 1; i++) for (let j = 1; j < nz - 1; j++) {
      const x = x0 + i * cell, z = z0 + j * cell
      if (this.corner(x, z)) continue
      const near = z < split, k = i * nz + j
      // Higher towards the gable, trodden into low hummocks, and round where it ends.
      const rim = Math.min(z - muck.back + .02, 9) + .04 * lumps(x, z, 1.7)
      h[k] = (near ? .9 : 1) * (1 + .13 * lumps(x, z, .55) + .055 * lumps(x, z, 2.3)) * mix(.25, 1, soft(rim / .30))
      sums[+near] += h[k]
    }
    const scale = [shovels / 1e6 / (sums[0] * cell * cell), loaders / 1e6 / (sums[1] * cell * cell)]
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) h[i * nz + j] *= scale[+(z0 + j * cell < split)]
    // The step between the two halves is trodden down, litre for litre.
    for (let turn = 0; turn < 60; turn++) for (let i = 1; i < nx - 1; i++) { const at = Math.round((split - z0) / cell); for (let j = at - 14; j < at - 1; j++) this.even(i * nz + j, i * nz + j + 1); for (let j = at; j < at + 12; j++) this.even(i * nz + j, i * nz + j + 1) }
    full.set(h)
    this.mesh = new T.Mesh(this.sheet(), material)
    this.mesh.name = 'Moka · the layer'
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.reset()
  }
  private even(a: number, b: number) { const { h } = this; if (h[a] > 0 && h[b] > 0) { const m = (h[a] - h[b]) * .22; h[a] -= m; h[b] += m } }
  private corner(x: number, z: number) { return x < lump.left && z > lump.from }
  private sheet() {
    const { nx, nz, x0, z0 } = this, g = new T.BufferGeometry(), at = new Float32Array(3 * nx * nz), grain = new Float32Array(3 * nx * nz), index: number[] = []
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const k = i * nz + j
      const z = z0 + j * cell, near = clamp(1 - Math.abs(z - muck.split) / .34)
      // Where one half ends and the other begins nobody drew a line.
      at[3 * k] = x0 + i * cell; at[3 * k + 2] = z + .15 * lumps((x0 + i * cell) * .9, 3.1, 1.3) * soft(near) + .24 * lumps((x0 + i * cell) * .8, 7.3, 1.1) * soft(1 - (z - muck.back) / .7)
      grain[3 * k] = at[3 * k]; grain[3 * k + 2] = at[3 * k + 2]
      if (i && j) index.push(k - nz - 1, k - nz, k - 1, k - 1, k - nz, k)
    }
    const live = (a: Float32Array) => new T.BufferAttribute(a, 3).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', live(at)); g.setAttribute('normal', live(new Float32Array(3 * nx * nz)))
    // Where a place belongs in the matter: its straws stay on it, and its height tells the layers of the cut.
    g.setAttribute('grain', live(grain))
    g.setIndex(index)
    return g
  }
  /** All of it lies there again, or what the loaders have, or nothing. */
  reset(what: 'all' | 'loaders' | 'none' = 'all') {
    const { h, full, nx, nz, z0 } = this
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) h[i * nz + j] = what === 'all' || what === 'loaders' && z0 + j * cell < muck.split ? full[i * nz + j] : 0
    this.edge.fill(what === 'all' ? muck.split : 99)
    this.draw()
  }
  private draw(i0 = 0, i1 = this.nx - 1) {
    const { h, nx, nz } = this, g = this.mesh.geometry, p = g.attributes.position as T.BufferAttribute, n = g.attributes.normal as T.BufferAttribute, r = g.attributes.grain as T.BufferAttribute
    const at = p.array as Float32Array, out = n.array as Float32Array, grain = r.array as Float32Array
    i0 = Math.max(0, i0); i1 = Math.min(nx - 1, i1)
    for (let i = i0; i <= i1; i++) for (let j = 0; j < nz; j++) { const k = i * nz + j, v = h[k]; at[3 * k + 1] = v > up ? floor + v : floor - .03; grain[3 * k + 1] = v > up ? v : 0 }
    i0 = Math.max(0, i0 - 1); i1 = Math.min(nx - 1, i1 + 1)
    for (let i = i0; i <= i1; i++) for (let j = 0; j < nz; j++) {
      const k = 3 * (i * nz + j), a = i ? k - 3 * nz : k, b = i < nx - 1 ? k + 3 * nz : k, c = j ? k - 3 : k, d = j < nz - 1 ? k + 3 : k
      const x = (at[a + 1] - at[b + 1]) / ((b - a) / 3 / nz * cell), z = (at[c + 1] - at[d + 1]) / ((d - c) / 3 * cell), s = 1 / Math.hypot(x, 1, z)
      out[k] = x * s; out[k + 1] = s; out[k + 2] = z * s
    }
    for (const a of [p, n, r]) { a.addUpdateRange(3 * i0 * nz, 3 * (i1 - i0 + 1) * nz); a.needsUpdate = true }
  }
  /** How high it lies at a place. */
  top(x: number, z: number) {
    const i = Math.round((x - this.x0) / cell), j = Math.round((z - this.z0) / cell)
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? 0 : this.h[i * this.nz + j]
  }
  /** What still lies there, in millilitres: of the shovels, or of the loaders. */
  left(near: boolean) {
    const { h, nx, nz, z0 } = this
    let sum = 0
    for (let j = 0; j < nz; j++) if (z0 + j * cell < muck.split === near) for (let i = 0; i < nx; i++) sum += h[i * nz + j]
    return sum * cell * cell * 1e6
  }

  // ---------- the shovels ----------
  column(k: number) { return muck.left + (k + .5) * this.columnWide }
  get wide() { return this.columnWide }
  end(k: number) { return this.column(k) < lump.left ? lump.from : muck.front }
  /** The blade goes under a column up to z: everything before it comes along. Millilitres. */
  cut(k: number, z: number) {
    const { nz, h, z0, edge } = this
    z = Math.min(z, this.end(k))
    if (z <= edge[k]) return 0
    const last = z >= this.end(k) - 1e-6
    edge[k] = last ? 99 : z
    const mid = this.column(k), i0 = Math.ceil((mid - this.columnWide / 2 - this.x0) / cell - 1e-6), i1 = Math.ceil((mid + this.columnWide / 2 - this.x0) / cell - 1e-6)
    let sum = 0
    for (let i = i0; i < i1; i++) for (let j = Math.round((muck.split - z0) / cell); j < nz && (last || z0 + j * cell < z); j++) { const c = i * nz + j; if (z0 + j * cell >= this.end(k) + .03) break; sum += h[c]; h[c] = 0 }
    if (sum) this.draw(i0, i1 - 1)
    return sum * cell * cell * 1e6
  }

  // ---------- the loaders ----------
  /** The bucket goes over a place: a lane from x0 to x1, everything between two z of it. Millilitres. */
  sweep(x0: number, x1: number, z0: number, z1: number) {
    const { nz, nx, h } = this, i0 = Math.max(0, Math.ceil((x0 - this.x0) / cell)), i1 = Math.min(nx - 1, Math.floor((x1 - this.x0) / cell)), j0 = Math.max(0, Math.ceil((z0 - this.z0) / cell)), j1 = Math.min(nz - 1, Math.floor((z1 - this.z0) / cell))
    let sum = 0
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { sum += h[i * nz + j]; h[i * nz + j] = 0 }
    if (sum) this.draw(i0, i1)
    return sum * cell * cell * 1e6
  }
  dispose() { this.mesh.geometry.dispose() }
}

const along = 30
/** The front of a wave that breaks, from its crest to its foot: height and how far ahead, in its own height. The tip hangs lower than its back and .55 ahead. */
const breaking = [[1, 0], [.97, .24], [.80, .50], [.60, .55], [.53, .36], [.36, .13], [.14, .14], [0, .36]] as const
function lip(b: number): [number, number] {
  const s = b * (breaking.length - 1), i = Math.min(breaking.length - 2, Math.floor(s)), u = s - i, p = (k: number, c: 0 | 1) => breaking[Math.max(0, Math.min(breaking.length - 1, k))][c]
  const at = (c: 0 | 1) => { const a = p(i - 1, c), e = p(i, c), f = p(i + 1, c), g = p(i + 2, c); return .5 * (2 * e + (f - a) * u + (2 * a - 5 * e + 4 * f - g) * u * u + (3 * e - a - 3 * f + g) * u ** 3) }
  return [at(0), at(1)]
}
/** What a bucket pushes ahead of it: it swells, stands up like dough and curls over its own edge; its folds roll as it goes. The bucket's steel is at z 0, ahead is +z, y 0 the boards. */
export class Wave {
  readonly mesh: T.Mesh
  /** 0 it lies, 1 it stands and curls. */
  stand = 0
  /** Two that run together stand higher than either. */
  boost = 1
  /** Drawn out over an edge, metres downwards and ahead. */
  hang = 0
  /** Metres it has been pushed: so far its folds have rolled. */
  went = 0
  private shake = 0
  private age = 0
  private ml = 0
  private high = 0
  private readonly across: number
  private readonly body: number
  private readonly fold: Float32Array
  private readonly out: Float32Array
  private readonly hay: Stalks
  constructor(material: T.Material, private readonly wide: number, private readonly lot: number) {
    const across = this.across = Math.round(wide * 17), n = this.body = (along + 1) * (across + 1), roll = rolls(lot), index: number[] = [], sheet = new Float32Array(3 * n)
    for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) {
      const k = i * (across + 1) + j
      sheet.set([j / across * wide, 0, i * .052], 3 * k)
      if (i && j) index.push(k - across - 2, k - 1, k - across - 1, k - 1, k, k - across - 1)
    }
    const h1 = new Float32Array(n), c1 = new Float32Array(n), h2 = new Float32Array(n), c2 = new Float32Array(n)
    folds(sheet, n, .46, 1, roll, h1, c1); folds(sheet, n, .20, 1, roll, h2, c2)
    this.fold = h1.map((h, k) => h * .085 + h2[k] * .040); this.out = new Float32Array(3 * n)
    const many = Math.round(wide * 40), all = n + many * stalkCorners, g = new T.BufferGeometry(), at = new Float32Array(3 * all), grain = new Float32Array(3 * all), muck = new Float32Array(4 * all)
    this.mesh = new T.Mesh(g, material)
    g.setAttribute('position', new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage))
    this.ml = 520_000 * wide / 1.2; this.stand = 1; this.shape()
    this.hay = stalks(many, n, k => { const i = Math.floor(k / (across + 1)); return i > 3 && i < along - 8 && c1[k] < .8 }, [.10, .38], .0056, this.out, roll, index, n)
    for (let k = 0; k < n; k++) { grain.set([sheet[3 * k] + lot, .02 + .16 * Math.abs(Math.sin(sheet[3 * k + 2] * 9)), sheet[3 * k + 2]], 3 * k); muck.set([clamp(c1[k] * .62 + c2[k] * .24), 0, 0, 1], 4 * k) }
    for (let s = 0; s < many; s++) for (let c = 0; c < stalkCorners; c++) { const o = s * stalkCorners + c, r = 3 * this.hay.root[s]; for (let a = 0; a < 3; a++) grain[3 * (n + o) + a] = grain[r + a] + this.hay.off[3 * o + a]; muck.set([c < 3 ? .8 : 0, 0, 1, 0], 4 * (n + o)) }
    g.setAttribute('grain', new T.BufferAttribute(grain, 3)); g.setAttribute('muck', new T.BufferAttribute(muck, 4)); g.setIndex(index)
    fastNormals(g); (g.attributes.normal as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    this.mesh.name = 'Moka · the wave'; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
    this.ml = 0; this.stand = 0
    this.draw()
  }
  set millilitres(ml: number) { this.ml = ml }
  get millilitres() { return this.ml }
  /** Metres it stands over the boards. */
  get top() { return this.high }
  /** The loader stopped: it quivers. */
  knock() { this.age = 0; this.shake = 1 }
  update(dt: number) { this.age += dt; this.draw() }
  private draw() {
    this.mesh.visible = this.ml > 800
    if (!this.mesh.visible) { this.high = 0; return }
    this.shape()
    const g = this.mesh.geometry, p = g.attributes.position as T.BufferAttribute, to = p.array as Float32Array, { root, off, count } = this.hay, thin = Math.min(1, this.high / .3)
    for (let s = 0; s < count; s++) { const r = 3 * root[s]; for (let c = 0; c < stalkCorners; c++) { const o = 3 * (s * stalkCorners + c), k = 3 * this.body + o; to[k] = to[r] + off[o] * thin; to[k + 1] = to[r + 1] + off[o + 1] * thin; to[k + 2] = to[r + 2] + off[o + 2] * thin } }
    p.needsUpdate = true; fastNormals(g)
  }
  private shape() {
    const { ml, wide, lot, mesh, stand, hang, across, out, fold, went } = this
    // As much of it as there are litres, loosened up by a third; the taller it is the further it leans over.
    const area = ml / 1e6 * 1.35 / wide, rise = Math.sqrt(area * mix(.75, 1.75, soft(stand))) * mix(1, this.boost, soft(stand)), deep = area / rise * 1.32 * this.boost ** .5, curl = soft(stand) * clamp((rise - .22) / .3)
    const q = this.shake * Math.max(0, 1 - this.age / .9) ** 2 * Math.sin(this.age * 2 * Math.PI * 2.1)
    this.high = rise
    const at = mesh.geometry.attributes.position.array as Float32Array, row = across + 1
    for (let i = 0; i <= along; i++) {
      // Once round it: from the steel up over the crest, down the front and in under itself.
      const u = i / along, a = u < .42 ? u / .42 : 1, b = clamp((u - .42) / .58), [bent, far] = b > 0 ? lip(b) : [0, 0]
      for (let j = 0; j <= across; j++) {
        const e = j / across * 2 - 1, side = Math.sqrt(Math.max(0, 1 - Math.abs(e) ** 5)), wob = 1 + .10 * Math.sin(e * 5.1 + lot) + .06 * Math.sin(e * 11 + lot * 3), tall = rise * (.42 + .58 * side) * wob * (1 + .10 * q), d = deep * (.5 + .5 * side)
        let y: number, z: number
        if (b <= 0) { y = tall * Math.sin(a * Math.PI / 2) ** .8; z = .02 + d * .34 * a ** 2 + curl * tall * .22 * a ** 3 }
        else {
          // Low it is a round loaf. High it is a wave: a fat lip that rolls out over its own hollow belly.
          const t = b * Math.PI, zc = .02 + d * .34 + curl * tall * .22, loaf = .5 + .5 * Math.cos(t)
          y = tall * mix(loaf, bent, curl); z = zc + mix(Math.sin(t) * d * .34 + (1 - loaf) ** 2 * d * .62, far * tall, curl)
        }
        z += q * .10 * (y / rise) ** 1.5
        if (hang > 0) { const o = clamp((z - .02) / (deep + .05)); z += hang * .55 * o; y -= hang * 1.1 * o ** 2 }
        const k = 3 * (i * row + j)
        at[k] = e * wide / 2 * (1 + .10 * (y / rise) * curl); at[k + 1] = floor + Math.max(hang > 0 ? -9 : .004, y); at[k + 2] = z
      }
    }
    const big = Math.min(1, rise / .55)
    for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) {
      const k = 3 * (i * row + j), a = i ? k - 3 * row : k, b = i < along ? k + 3 * row : k, c = j ? k - 3 : k, d = j < across ? k + 3 : k
      const ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[d] - at[c], vy = at[d + 1] - at[c + 1], vz = at[d + 2] - at[c + 2]
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, s = 1 / (Math.hypot(x, y, z) || 1)
      out[k] = x * s; out[k + 1] = y * s; out[k + 2] = z * s
    }
    // Its folds, and slower rolls that go over it as it is pushed.
    for (let i = 1; i < along; i++) for (let j = 0; j <= across; j++) {
      const n = i * row + j, k = 3 * n, u = i / along, e = j / across * 2 - 1, f = Math.min(1, i / 4, (along - i) / 5) * big * (fold[n] + .040 * Math.sin(u * 15 - went * 4.2 + .7 * Math.sin(e * wide * 2.3 + lot)))
      at[k] += out[k] * f; at[k + 1] = Math.max(hang > 0 ? -9 : floor + .004, at[k + 1] + out[k + 1] * f); at[k + 2] = Math.max(0, at[k + 2] + out[k + 2] * f)
    }
  }
  dispose() { this.mesh.geometry.dispose() }
}
