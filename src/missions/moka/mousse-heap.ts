import * as T from 'three'
import { activeGraphics } from '../../graphics'
import { fastNormals } from '../../fast-normals'
import { clamp, dice, folds, soft, Spring, stalkCorners, stalks, type Stalks } from './mousse-shape'

// A heap that stands free: the good one beside the gate, the one they dive into, the one with two headlamps that drives about.
// root stands on the ground in its middle, y 0; wide across x, long along z, high at its top.

export class Heap {
  readonly root = new T.Group()
  readonly mesh: T.Mesh
  private readonly geometry = new T.BufferGeometry()
  private readonly rest: Float32Array
  private readonly out: Float32Array
  private readonly hay: Stalks
  private readonly body: number
  private readonly position: T.BufferAttribute
  private readonly x = new Spring(1.5, 1.1)
  private readonly y = new Spring(1.6, .9)
  private readonly z = new Spring(1.5, 1.1)
  private readonly pop = new Spring(2, .8)
  private readonly late = new T.Vector3()
  private readonly pull = new T.Vector3()
  private wants = 1
  private has = 1
  private drawn = -1
  private readonly dent = new T.Vector4(0, 0, 0, 0)
  constructor(paint: T.Material, readonly size: { readonly wide: number, readonly high: number, readonly long?: number }, seed = 1) {
    const tier = activeGraphics().model, rows = [16, 22, 30][['low', 'medium', 'high'].indexOf(tier)], round = [30, 44, 60][['low', 'medium', 'high'].indexOf(tier)], n = rows * round + 1, many = tier === 'high' ? 110 : tier === 'medium' ? 60 : 28, roll = dice(seed + 9)
    const { wide, high } = size, long = size.long ?? wide, p = new Float32Array(3 * n), index: number[] = []
    p[1] = high
    for (let i = 0; i < rows; i++) for (let j = 0; j < round; j++) {
      const k = 1 + i * round + j, f = (i + 1) / rows, a = j / round * 2 * Math.PI, foot = 1 + .09 * Math.sin(a * 3 + seed) + .06 * Math.sin(a * 5 + seed * 2)
      // Steep shoulders, a round top, a plump foot that rolls under itself.
      const t = f * 1.06, r = t < 1 ? Math.sin(t * Math.PI / 2) ** .92 : 1 - (t - 1) * .9, y = t < 1 ? Math.cos(t * Math.PI / 2) ** .80 : -(t - 1) * 1.6
      p[3 * k] = Math.cos(a) * r * foot * wide / 2; p[3 * k + 1] = y * high; p[3 * k + 2] = Math.sin(a) * r * foot * long / 2
      const next = 1 + i * round + (j + 1) % round
      if (!i) index.push(0, next, k); else index.push(k - round, next - round, k, k, next - round, next)
    }
    const f = new T.BufferGeometry(); f.setAttribute('position', new T.BufferAttribute(p, 3)); f.setIndex(index); fastNormals(f)
    const out = Float32Array.from(f.attributes.normal.array), h1 = new Float32Array(n), c1 = new Float32Array(n), h2 = new Float32Array(n), c2 = new Float32Array(n), big = Math.min(wide, long)
    folds(p, n, big * .46, 1.6, roll, h1, c1); folds(p, n, big * .21, 1.5, roll, h2, c2)
    for (let k = 0; k < n; k++) { const w = (h1[k] * .20 + h2[k] * .045) * big * soft(-.1, .12, p[3 * k + 1] / high); for (let c = 0; c < 3; c++) p[3 * k + c] += out[3 * k + c] * w }
    fastNormals(f); this.out = out.slice(); this.out.set(f.attributes.normal.array); f.dispose()
    this.rest = p; this.body = n
    this.hay = stalks(many, n, k => p[3 * k + 1] > high * .06 && c1[k] < .8, [.10, .36], .0055, this.out, roll, index, n)
    const all = n + many * stalkCorners, grain = new Float32Array(3 * all), muck = new Float32Array(4 * all)
    for (let k = 0; k < n; k++) { grain.set([p[3 * k] + seed, p[3 * k + 1], p[3 * k + 2]], 3 * k); muck.set([clamp(c1[k] * .75 + c2[k] * .25 + .5 * (1 - soft(-.02, .08, p[3 * k + 1] / high))), 0, 0, .3], 4 * k) }
    for (let s = 0; s < many; s++) for (let c = 0; c < stalkCorners; c++) { const o = s * stalkCorners + c, r = 3 * this.hay.root[s]; for (let a = 0; a < 3; a++) grain[3 * (n + o) + a] = p[r + a] + this.hay.off[3 * o + a]; muck.set([c < 3 ? .8 : 0, 0, 1, 0], 4 * (n + o)) }
    this.position = new T.BufferAttribute(new Float32Array(3 * all), 3).setUsage(T.DynamicDrawUsage)
    const g = this.geometry
    g.setAttribute('position', this.position); g.setAttribute('grain', new T.BufferAttribute(grain, 3)); g.setAttribute('muck', new T.BufferAttribute(muck, 4)); g.setIndex(index)
    this.draw(); (g.attributes.normal as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    g.boundingSphere = new T.Sphere(new T.Vector3(0, high / 2, 0), Math.max(wide, long, high) * 1.2)
    this.mesh = new T.Mesh(g, paint); this.mesh.name = 'Moka · heap'; this.mesh.castShadow = this.mesh.receiveShadow = true; this.root.add(this.mesh)
  }
  /** 0 not there, 1 all of it. It leaps up in a tenth of a second and swings into its shape. at once: without the leap. */
  grow(share: number, now = false) { share = clamp(share); if (now) { this.has = share; this.pop.rest() } else if (share > this.wants + .004) this.pop.go += Math.min(3.4, (share - this.wants) * 5); this.wants = share }
  /** As it stands when nobody has touched it. */
  still() { for (const s of [this.x, this.y, this.z, this.pop]) s.rest(); this.late.set(0, 0, 0); this.pull.set(0, 0, 0); this.has = this.wants; this.drawn = -1 }
  /** What moves it: metres a second squared, in its own frame. It leans back a little later. */
  push(x: number, y: number, z: number) { this.pull.set(-x, -y, -z).clampLength(0, 40) }
  /** Something fell into it: 1 a shovelful, 2.5 somebody head first. */
  knock(strength: number, x = 0, z = 0) { this.y.go -= Math.min(6, strength * 2.4); this.x.go += x * strength * 1.6; this.z.go += z * strength * 1.6 }
  /** A hollow where something went in: its place in the heap's own metres, how wide, and how deep (0 closes it). */
  hollow(x: number, z: number, wide: number, deep: number) { this.dent.set(x, z, wide, deep); this.drawn = -1 }
  update(dt: number) {
    const { x, y, z, pop, pull, late } = this
    if (dt > 0) {
      const n = Math.max(1, Math.ceil(dt / .009)), h = dt / n
      for (let i = 0; i < n; i++) { x.step(h, pull.x * .5); y.step(h, pull.y * .5); z.step(h, pull.z * .5); pop.step(h) }
      x.at = clamp(x.at, -.4, .4); z.at = clamp(z.at, -.4, .4); y.at = clamp(y.at, -.42, .45)
      const k = Math.min(1, dt / .1); late.x += (x.at - late.x) * k; late.y += (y.at - late.y) * k; late.z += (z.at - late.z) * k
      this.has += (this.wants - this.has) * Math.min(1, dt * 22); if (Math.abs(this.has - this.wants) < 5e-4) this.has = this.wants
    }
    this.mesh.visible = this.has > .01
    const still = x.quiet && y.quiet && z.quiet && pop.quiet && this.has === this.drawn
    if (!this.mesh.visible || still) return
    this.draw(); this.drawn = this.has
  }
  private draw() {
    const { rest, body, size: { high }, x, y, z, late, dent } = this, to = this.position.array as Float32Array, k = Math.cbrt(Math.max(1e-6, this.has)), tall = k * clamp(1 + y.at + this.pop.at, .4, 1.6), broad = k / Math.sqrt(clamp(1 + y.at + this.pop.at, .4, 1.6))
    for (let i = 0; i < body; i++) {
      const q = 3 * i, h = clamp(rest[q + 1] / high, 0, 1.2), w = h * (.4 + .6 * h) * high
      const px = rest[q] * broad + x.at * w, pz = rest[q + 2] * broad + z.at * w; let py = rest[q + 1] * tall
      if (dent.w > 0) {
        // It goes in, and what was there stands up round it as a lip.
        const d = Math.hypot(rest[q] - dent.x, rest[q + 2] - dent.y) / dent.z
        if (d < 2) { py += -dent.w * (1 - soft(.55, 1, d)) * Math.min(1, h * 3) + dent.w * .22 * Math.exp(-(((d - 1.15) / .28) ** 2)) }
      }
      to[q] = px; to[q + 1] = py; to[q + 2] = pz
    }
    const { off, tip, root, count } = this.hay, sx = (late.x - x.at) * .5, sy = (late.y - y.at) * .3, sz = (late.z - z.at) * .5, grown = soft(0, .5, this.has)
    for (let n = 0; n < count; n++) { const r = 3 * root[n]; for (let c = 0; c < stalkCorners; c++) { const o = n * stalkCorners + c, q = 3 * (body + o), w = tip[o]; to[q] = to[r] + off[3 * o] * grown + sx * w; to[q + 1] = to[r + 1] + off[3 * o + 1] * grown + sy * w; to[q + 2] = to[r + 2] + off[3 * o + 2] * grown + sz * w } }
    this.position.needsUpdate = true; fastNormals(this.geometry)
  }
  /** How high it stands now, metres. */
  get top() { return this.size.high * Math.cbrt(this.has) * clamp(1 + this.y.at, .4, 1.6) }
  dispose() { this.geometry.dispose() }
}
