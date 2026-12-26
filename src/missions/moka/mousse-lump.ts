import * as T from 'three'
import { activeGraphics } from '../../graphics'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { fastNormals } from '../../fast-normals'
import { clamp, dice, folds, mix, soft, Spring, stalkCorners, stalks, type Stalks } from './mousse-shape'

// One soft body: a shovelful, a slab in the air, the last lump. A cake with a swollen top over a cut side:
// soft skin, a mat of straw, the dark base that lay on the boards. The corners move here, on the processor, so shadows and every light see the same shape.

/** How far under its middle a lump stands on what it lies on, in its own size (mesh.scale). */
export const foot = .31
interface Rest { readonly at: Float32Array, readonly out: Float32Array, readonly jig: Float32Array, readonly body: number, readonly stalks: Stalks, readonly grain: T.BufferAttribute, readonly muck: Float32Array, readonly index: T.BufferAttribute }

function build(seed: number, big: boolean): Rest {
  const tier = activeGraphics().model, roll = dice(seed), detail = (tier === 'high' ? 13 : tier === 'medium' ? 9 : 6) + (big ? tier === 'high' ? 9 : 4 : 0), many = (tier === 'high' ? 26 : tier === 'medium' ? 16 : 9) * (big ? 3 : 1)
  const ball = new T.IcosahedronGeometry(1, detail); ball.deleteAttribute('uv'); ball.deleteAttribute('normal')
  const g = mergeVertices(ball, 1e-4), n = g.attributes.position.count, p = g.attributes.position.array as Float32Array, index = Array.from(g.index!.array)
  ball.dispose()
  const wide = 1.06 + .14 * (roll() - .5), deep = 1 - .12 * roll(), floor = -.62
  // A loaf: round above, cut straight at the sides, flat below.
  for (let i = 0; i < n; i++) {
    const x = p[3 * i], y = p[3 * i + 1], z = p[3 * i + 2], a = Math.atan2(z, x), round = 1 + .07 * Math.sin(a * 2 + seed) + .05 * Math.sin(a * 3 + seed * 2.3)
    const flat = y < floor ? floor + (y - floor) * .10 : y, side = mix(1.0 + .05 * Math.sin(a * 5 + seed * 3), 1, soft(floor, .06, y)), belly = y < .1 ? Math.min(1.22, 1 / Math.sqrt(Math.max(.2, 1 - Math.min(.92, Math.abs(y)) ** 2)) * .97) : 1
    p[3 * i] = x * wide * round * side * (y < 0 && y > -.93 ? mix(1, belly, soft(.1, -.2, y)) : 1); p[3 * i + 2] = z * deep * round * side * (y < 0 && y > -.93 ? mix(1, belly, soft(.1, -.2, y)) : 1); p[3 * i + 1] = flat * (y > 0 ? .72 : .92)
  }
  fastNormals(g)
  const out = Float32Array.from(g.attributes.normal.array), h1 = new Float32Array(n), c1 = new Float32Array(n), h2 = new Float32Array(n), c2 = new Float32Array(n)
  folds(p, n, big ? 1.0 : 1.05, 1.9, roll, h1, c1); folds(p, n, big ? .42 : .50, 1.7, roll, h2, c2)
  const down = new Float32Array(n), fold = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const y = p[3 * i + 1], tear = .16 * Math.sin(Math.atan2(p[3 * i + 2], p[3 * i]) * 3 + seed * 1.9) + .09 * Math.sin(Math.atan2(p[3 * i + 2], p[3 * i]) * 7 + seed), skin = soft(-.22 + .10 * h1[i] + tear, .02 + tear, y), under = 1 - soft(-.56, -.48, y), swell = (h1[i] * (big ? .34 : .42) + h2[i] * .09) * mix(.42, 1, skin) * (1 - under * .8)
    down[i] = clamp(1 - (y + .56) / .56) * (1 - skin); fold[i] = Math.max(clamp(c1[i] * (big ? .62 : .8) + c2[i] * .22) * mix(.15, 1, skin), .55 * Math.exp(-(((y + .16 - tear) / .06) ** 2)))
    for (let k = 0; k < 3; k++) p[3 * i + k] += out[3 * i + k] * swell + (k !== 1 ? p[3 * i + k] * .09 * soft(-.14, .06, y) * (1 - soft(.1, .6, y)) : 0)
  }
  // As much matter as the ball it stands for, so that size() is honest.
  let volume = 0
  for (let f = 0; f < index.length; f += 3) { const a = 3 * index[f], b = 3 * index[f + 1], c = 3 * index[f + 2]; volume += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6 }
  const k = Math.cbrt(Math.PI / 6 / volume); let low = 9
  for (let i = 0; i < 3 * n; i++) p[i] *= k
  for (let i = 0; i < n; i++) low = Math.min(low, p[3 * i + 1])
  for (let i = 0; i < n; i++) p[3 * i + 1] -= low + foot
  fastNormals(g); out.set(g.attributes.normal.array)
  const hay = stalks(many, n, i => fold[i] < .7 && (down[i] === 0 || Math.abs(down[i] - .52) < .10), big ? [.08, .20] : [.16, .42], big ? .0042 : .0085, out, roll, index, n), all = n + many * stalkCorners
  const at = new Float32Array(3 * all), grain = new Float32Array(3 * all), muck = new Float32Array(4 * all), jig = new Float32Array(n), metres = big ? 1.1 : .46
  at.set(p.subarray(0, 3 * n))
  for (let i = 0; i < n; i++) {
    const x = p[3 * i], y = p[3 * i + 1], z = p[3 * i + 2]
    grain[3 * i] = x * metres + seed * .73; grain[3 * i + 1] = y * metres; grain[3 * i + 2] = z * metres + seed * .41
    muck.set([fold[i], down[i], 0, 1], 4 * i)
    jig[i] = Math.sin(x * 7.3 + seed) * Math.sin(z * 6.1 + y * 4 + seed * 1.7) + .5 * Math.sin(y * 9 + x * 3)
  }
  for (let s = 0; s < many; s++) for (let c = 0; c < stalkCorners; c++) {
    const i = n + s * stalkCorners + c, r = hay.root[s]
    for (let a = 0; a < 3; a++) { at[3 * i + a] = p[3 * r + a] + hay.off[3 * (s * stalkCorners + c) + a]; grain[3 * i + a] = at[3 * i + a] * metres }
    muck.set([c < 3 ? .8 : 0, 0, 1, 0], 4 * i)
  }
  g.dispose()
  return { at, out, jig, body: n, stalks: hay, grain: new T.BufferAttribute(grain, 3), muck, index: new T.BufferAttribute(all > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1) }
}

export interface LumpLook { /** For a body of more than half a metre that stands still long enough to be looked at: finer folds, more hay. */ readonly big?: boolean }
export class Lump {
  readonly mesh: T.Mesh
  private readonly rest: Rest
  private readonly position: T.BufferAttribute
  private readonly muck: T.BufferAttribute
  private readonly axis = new T.Vector3(0, 1, 0)
  private stretch = 1
  private squash = 1
  private readonly x = new Spring(2)
  private readonly y = new Spring(2)
  private readonly z = new Spring(2)
  /** The skin's own quiver, quicker than the body. */
  private readonly j = new Spring(3.4, .7)
  private readonly late = new T.Vector3()
  private readonly was = new T.Vector3()
  private readonly speed = new T.Vector3()
  private readonly a = new T.Vector3()
  private readonly u = new T.Vector3()
  private readonly s = new T.Vector3()
  private readonly q = new T.Quaternion()
  private readonly turned = new T.Quaternion()
  private moved = false
  private stale = true
  private age = 0
  private shown = 1
  constructor(paint: T.Material, readonly seed = 1, look: LumpLook = {}) {
    const r = this.rest = build(seed, !!look.big), g = new T.BufferGeometry()
    this.position = new T.BufferAttribute(new Float32Array(r.at), 3).setUsage(T.DynamicDrawUsage)
    this.muck = new T.BufferAttribute(r.muck, 4).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', this.position); g.setAttribute('grain', r.grain); g.setAttribute('muck', this.muck); g.setIndex(r.index)
    fastNormals(g); (g.attributes.normal as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    g.boundingSphere = new T.Sphere(new T.Vector3(), 1.7)
    this.mesh = new T.Mesh(g, paint); this.mesh.name = 'Moka · lump'; this.mesh.castShadow = this.mesh.receiveShadow = true
    // The large ones have lain there all winter: no hard gleam until they are pulled loose.
    if (look.big) { this.wet(.25); this.age = 4 }
  }
  /** So many millilitres of it. The mesh's scale is how wide it is across, in metres. */
  size(ml: number) {
    const wide = Math.cbrt(Math.max(1, ml) / 1e6 * 1.9), rate = clamp(2.25 * Math.sqrt(.42 / wide), 1.3, 2.4)
    this.mesh.scale.setScalar(wide)
    this.x.rate = this.y.rate = this.z.rate = rate; this.j.rate = rate * 1.7
  }
  /** along is where it flies or hangs, in the metres of whatever the mesh hangs on: its thick end goes there. stretch 1 is at rest, 1.7 is long with a waist; squash 1 is at rest, .6 is just landed (it stands on its lowest place). */
  shape(along: T.Vector3, stretch: number, squash: number) {
    if (along.lengthSq() > 1e-8) this.axis.copy(along).normalize()
    if (stretch !== 1 || squash !== 1 || this.stretch !== 1 || this.squash !== 1) this.stale = true
    this.stretch = stretch; this.squash = squash
  }
  /** A knock: it wobbles, twice a second, still after .9 s. 1 is a hearty one; the way is where it is pushed. */
  knock(strength: number, x = 0, y = 1, z = 0) {
    const l = strength * 4.6 / (Math.hypot(x, y, z) || 1)
    this.x.go += x * l; this.y.go -= Math.abs(y) * l; this.z.go += z * l; this.j.go += strength * 3.2
  }
  /** Just cut: wet and glossy again for three seconds. */
  fresh() { this.age = 0; this.wet(1) }
  private wet(v: number) {
    if (Math.abs(v - this.shown) < .04 && v !== 1 || v === this.shown) return
    this.shown = v
    const { muck, body } = this.rest
    for (let i = 0; i < body; i++) muck[4 * i + 3] = v
    this.muck.needsUpdate = true
  }
  /** Set down somewhere else at once: that is no jolt. */
  still() { this.moved = false; this.x.rest(); this.y.rest(); this.z.rest(); this.j.rest(); this.late.setScalar(0); this.stale = true }
  update(dt: number) {
    const { mesh, x, y, z, j, late, speed, was, a } = this
    if (dt > 0) {
      this.age += dt
      if (this.age < 3.4) this.wet(Math.round((1 - soft(.4, 3, this.age)) * 12) / 12)
      // Where it is carried it lags behind and swings on by itself.
      const near = this.moved && a.copy(mesh.position).sub(was).lengthSq() < .36
      if (near) { a.divideScalar(dt); s2.copy(a).sub(speed).divideScalar(dt).clampLength(0, 30).multiplyScalar(-.55); speed.lerp(a, Math.min(1, dt * 40)) } else { s2.setScalar(0); speed.setScalar(0) }
      was.copy(mesh.position); this.moved = true
      const n = Math.max(1, Math.ceil(dt / .009)), h = dt / n
      for (let i = 0; i < n; i++) { x.step(h, s2.x); y.step(h, s2.y); z.step(h, s2.z); j.step(h) }
      for (const v of [x, y, z]) v.at = clamp(v.at, -.42, .42)
      late.x += (x.at - late.x) * Math.min(1, dt / .1); late.y += (y.at - late.y) * Math.min(1, dt / .1); late.z += (z.at - late.z) * Math.min(1, dt / .1)
    }
    if (!this.turned.equals(mesh.quaternion)) { this.turned.copy(mesh.quaternion); if (!this.calm || this.stretch !== 1 || this.squash !== 1) this.stale = true }
    if (!mesh.visible || this.calm && !this.stale) return
    this.stale = !this.calm
    this.draw()
  }
  private get calm() { return this.x.quiet && this.y.quiet && this.z.quiet && this.j.quiet }
  private draw() {
    const { rest: { at, out, jig, body, stalks: hay }, position, axis, u, s, q, late } = this, to = position.array as Float32Array
    // All in the lump's own frame, however it is turned.
    q.copy(this.mesh.quaternion).invert()
    u.set(0, 1, 0).applyQuaternion(q); this.a.copy(axis).applyQuaternion(q)
    const { x: ax, y: ay, z: az } = this.a, { x: ux, y: uy, z: uz } = u
    const long = Math.max(.4, this.stretch), waist = Math.max(0, long - 1), high = Math.max(.35, this.squash * (1 + this.y.at)), broad = 1 / Math.sqrt(high)
    s.set(this.x.at, 0, this.z.at).applyQuaternion(q)
    const quiver = this.j.at * .10, base = -foot
    for (let i = 0; i < body; i++) {
      const k = 3 * i, w = jig[i] * quiver
      let x = at[k] + out[k] * w, y = at[k + 1] + out[k + 1] * w, z = at[k + 2] + out[k + 2] * w
      if (long !== 1) {
        // Longer along its way: both ends stay round, the thick one goes first, and between them it gets a waist.
        const t = x * ax + y * ay + z * az, v = clamp(t * 2, -1.2, 1.2), g = Math.min(1.2, waist), c = 1 + g * (.16 * v - .02 - .62 * Math.exp(-(((v + .22) / .46) ** 2))), m = t + (long - 1) * .5 * Math.sin(clamp(v * 1.1, -1, 1) * Math.PI / 2) - t * c
        x = x * c + ax * m; y = y * c + ay * m; z = z * c + az * m
      }
      const t = x * ux + y * uy + z * uz, h = clamp(t - base, 0, 1.6)
      if (high !== 1) { const d = t < base ? 0 : (t - base) * (high - 1), b = mix(broad, 1 + (broad - 1) * .75, clamp(h)); x = (x - ux * t) * b + ux * (t + d); y = (y - uy * t) * b + uy * (t + d); z = (z - uz * t) * b + uz * (t + d) }
      const sway = h * (.55 + .75 * h)
      to[k] = x + s.x * sway; to[k + 1] = y + s.y * sway; to[k + 2] = z + s.z * sway
    }
    // The stalks go where their corner goes, and nod a tenth of a second later.
    s.set(late.x - this.x.at, (late.y - this.y.at) * .8, late.z - this.z.at).applyQuaternion(q)
    const { off, tip, root } = hay
    for (let n = 0; n < hay.count; n++) {
      const r = 3 * root[n]
      for (let c = 0; c < stalkCorners; c++) { const o = n * stalkCorners + c, k = 3 * (body + o), w = tip[o] * .9; to[k] = to[r] + off[3 * o] + s.x * w; to[k + 1] = to[r + 1] + off[3 * o + 1] + s.y * w; to[k + 2] = to[r + 2] + off[3 * o + 2] + s.z * w }
    }
    position.needsUpdate = true
    fastNormals(this.mesh.geometry)
  }
  dispose() { this.mesh.geometry.dispose() }
}
const s2 = new T.Vector3()
