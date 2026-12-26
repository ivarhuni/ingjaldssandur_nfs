import * as T from 'three'
import { brown } from './mousse'
import { clamp, rubber, smooth } from './rigs-kit'
import { pane, type Flat, type Shell } from './rigs-shell'

// The windscreen of a lorry when a fat dollop lands on it: a plump star of muck with a thick rim, and two wipers that meet in
// the middle like the wings of a butterfly and cut two clean fans out of it. Everything is measured along the bent glass.

export interface Glass { readonly middle: Flat, readonly size: Flat, readonly round: number }
const nx = 104, ny = 42, reach = .92, heel = .12, open = 1.95

export class Screen {
  readonly root = new T.Group()
  private readonly mud: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private readonly arms: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private readonly at: Float32Array
  private readonly out: Float32Array
  private readonly flat: Float32Array
  private readonly thick: Float32Array
  private readonly lobes: { s: number, y: number, r: number }[] = []
  private readonly pivots: readonly [Flat, Flat]
  private far = 0
  private drawn = -1
  private stroke = -1
  /** Off the glass, for the wipers: the skin at a coarse grid. */
  private readonly spot = { at: new T.Vector3(), out: new T.Vector3() }

  /** driver: -1 when he sits on the left, 1 on the right: most of it lands before him. */
  constructor(private readonly shell: Shell, private readonly glass: Glass, driver: number) {
    const n = (nx + 1) * (ny + 1), { middle: [cx, cy], size: [w, h] } = glass
    this.at = new Float32Array(3 * n); this.out = new Float32Array(3 * n); this.flat = new Float32Array(2 * n); this.thick = new Float32Array(n)
    for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) {
      const s = cx + (i / nx - .5) * w, y = cy + (j / ny - .5) * h, p = shell.skin(y, s, .004)
      p.at.toArray(this.at, 3 * k); p.out.toArray(this.out, 3 * k); this.flat.set([s, y], 2 * k)
    }
    const g = new T.BufferGeometry(), faces: number[] = []
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; faces.push(a, c, b, b, c, d) }
    g.setIndex(faces)
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.at), 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.out), 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(4 * n), 4).setUsage(T.DynamicDrawUsage))
    g.boundingSphere = new T.Sphere(shell.skin(cy, cx).at, w)
    this.mud = new T.Mesh(g, new T.MeshPhysicalMaterial({ name: 'Moka · muck on the glass', vertexColors: true, alphaTest: .5, roughness: .5, specularIntensity: .3, emissive: new T.Color(brown.body).lerp(new T.Color(brown.lit), .35), emissiveIntensity: .22, side: T.DoubleSide }))
    this.mud.name = 'Muck on the windscreen'; this.mud.visible = false
    // One fat middle, a crown of fingers, a few loose drops.
    const put = (s: number, y: number, r: number) => this.lobes.push({ s: cx + s, y: cy + y, r })
    put(driver * .64, .02, .41); put(driver * .32, -.04, .31); put(driver * .96, -.03, .28)
    for (const [a, far, r] of [[.1, .56, .13], [.75, .50, .11], [1.35, .46, .12], [2.0, .47, .10], [2.7, .66, .14], [3.3, .80, .12], [3.85, .62, .10], [4.5, .47, .12], [5.2, .49, .10], [5.8, .55, .12]]) put(driver * (.60 + far * Math.cos(a) * 1.05), far * Math.sin(a) * .80, r)
    for (const [s, y, r] of [[-.40, .26, .062], [-.62, -.14, .080], [-.30, -.35, .050], [-.06, .36, .056]]) put(s * driver, y, r)
    this.pivots = [[cx - w * .36, cy - h / 2 + .02], [cx + w * .36, cy - h / 2 + .02]]
    const a = new T.BufferGeometry(), stations = 11, index: number[] = []
    for (let k = 0; k < 4; k++) for (let i = 1; i < stations; i++) for (let c = 0; c < 6; c++) { const o = (k * stations + i) * 6, d = (c + 1) % 6; index.push(o - 6 + c, o + c, o - 6 + d, o - 6 + d, o + c, o + d) }
    a.setIndex(index)
    a.setAttribute('position', new T.BufferAttribute(new Float32Array(4 * stations * 18), 3).setUsage(T.DynamicDrawUsage))
    a.setAttribute('normal', new T.BufferAttribute(new Float32Array(4 * stations * 18), 3).setUsage(T.DynamicDrawUsage))
    a.boundingSphere = g.boundingSphere
    this.arms = new T.Mesh(a, new T.MeshPhysicalMaterial({ name: 'Moka · wipers', color: 0x06070a, roughness: .7, specularIntensity: .25, side: T.DoubleSide }))
    this.arms.name = 'Wipers'; this.arms.castShadow = false
    this.root.add(this.mud, this.arms)
    this.draw(0, 0)
  }
  /** Where on the skin, from the grid: quick enough for every frame of a stroke. */
  private on(s: number, y: number, lift: number) {
    const { middle: [cx, cy], size: [w, h] } = this.glass, { at, out } = this, v = this.spot
    const a = clamp((s - cx) / w + .5, 0, .9999) * nx, b = clamp((y - cy) / h + .5, 0, .9999) * ny, i = Math.floor(a), j = Math.floor(b), p = a - i, q = b - j, k = 3 * (j * (nx + 1) + i), u = 3 * (nx + 1)
    const mix = (from: Float32Array, c: number) => (from[k + c] * (1 - p) + from[k + 3 + c] * p) * (1 - q) + (from[k + u + c] * (1 - p) + from[k + u + 3 + c] * p) * q
    v.out.set(mix(out, 0), mix(out, 1), mix(out, 2))
    v.at.set(mix(at, 0), mix(at, 1), mix(at, 2)).addScaledVector(v.out, lift)
    return v
  }
  /** dirt 0 none to 1 all of it there; sweep 0 to 1 is one stroke of the wipers, up and back. What was wiped stays clean until new dirt comes. */
  draw(dirt: number, sweep: number) {
    const lift = Math.sin(Math.PI * clamp(sweep)) ** 2
    if (dirt < .001) this.far = 0; else this.far = Math.max(this.far, sweep > 0 ? lift : 0)
    if (lift !== this.stroke) { this.stroke = lift; this.wipe(lift * open) }
    const now = dirt < .001 ? 0 : dirt + 2 * this.far
    if (now === this.drawn) return
    this.drawn = now
    this.mud.visible = dirt >= .001
    if (this.mud.visible) this.spread(dirt)
  }
  private spread(dirt: number) {
    const { flat, thick, at, out, glass: { middle, size, round } } = this, g = this.mud.geometry, n = thick.length, [hx, hy] = [size[0] / nx, size[1] / ny]
    // It lands small and thick and opens in a blink; going, it draws together and sinks.
    const grow = .35 + .65 * dirt, sink = .05 * smooth(dirt, .6, 1) + .16 * (1 - smooth(dirt, 0, .7))
    // What the blade has loosened comes along with it: at the top of the first stroke nothing hangs on, not in the corners either.
    const along = smooth(this.far, .5, 1), swept = this.far * open + 1.3 * smooth(this.far, .72, 1), far = reach + .75 * along
    for (let k = 0; k < n; k++) {
      const s = flat[2 * k], y = flat[2 * k + 1] + sink
      let f = 0, crown = 0
      for (const l of this.lobes) {
        const r = l.r * grow, d = 1 - ((s - l.s) ** 2 + (y - l.y) ** 2) / (r * r)
        if (d > -.6) { const e = Math.max(0, d + .6) ** 2; f += e * .62; crown = Math.max(crown, d) }
      }
      f -= .42
      // Its rim is the thickest, as of something that was thrown.
      let high = f <= 0 ? 0 : Math.sqrt(Math.min(1, f * 1.7)) * (.040 + .045 * smooth(crown, 0, .9)) + .012 * Math.exp(-(((f - .24) / .14) ** 2))
      let edge = f * .22
      if (swept > .001) for (const [side, [ps, py]] of [[1, this.pivots[0]], [-1, this.pivots[1]]] as const) {
        const a = (flat[2 * k] - ps) * side, b = flat[2 * k + 1] - py, r = Math.hypot(a, b), angle = Math.atan2(b, a)
        const outside = Math.max(r - far, heel * (1 - along) - r, (angle - swept) * r, -(angle + .12 + .5 * along) * r)
        if (outside < edge) edge = outside
        // The blade pushes a little wall before it.
        if (outside > 0) high *= 1 + .9 * Math.exp(-outside / .035)
      }
      edge = Math.min(edge, -pane(flat[2 * k], flat[2 * k + 1], middle, size, round) - .012)
      // It is plump to its very edge, also where a blade has cut it.
      thick[k] = high * Math.sqrt(clamp(edge / .035)) + .002
      g.attributes.color.array[4 * k + 3] = clamp(.5 + edge * 12)
    }
    const p = g.attributes.position.array, m = g.attributes.normal.array, c = g.attributes.color.array, low = shade[0], top = shade[1]
    for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) {
      const h = thick[k], a = (thick[i < nx ? k + 1 : k] - thick[i ? k - 1 : k]) / (2 * hx), b = (thick[j < ny ? k + nx + 1 : k] - thick[j ? k - nx - 1 : k]) / (2 * hy)
      const x = out[3 * k], y = out[3 * k + 1], z = out[3 * k + 2], l = Math.hypot(x, z) || 1, tx = -z / l, tz = x / l
      // Along the glass to the right is (tx, 0, tz); up is what is left.
      const ux = -tz * y, uy = tz * x - tx * z, uz = tx * y, long = Math.hypot(1, a, b)
      for (const [o, base, way] of [[0, x, tx * a + ux * b], [1, y, uy * b], [2, z, tz * a + uz * b]] as const) { p[3 * k + o] = at[3 * k + o] + base * h; m[3 * k + o] = (base - way) / long }
      const t = clamp(h / .10)
      c[4 * k] = low.r + (top.r - low.r) * t; c[4 * k + 1] = low.g + (top.g - low.g) * t; c[4 * k + 2] = low.b + (top.b - low.b) * t
    }
    for (const name of ['position', 'normal', 'color']) g.attributes[name].needsUpdate = true
  }
  private wipe(angle: number) {
    const g = this.arms.geometry, p = g.attributes.position.array, m = g.attributes.normal.array, stations = 11
    const c = new T.Vector3(), up = new T.Vector3(), over = new T.Vector3(), e = new T.Vector3()
    for (const [i, side] of ([1, -1] as const).entries()) for (const [part, from, to, wide, deep, lift] of [[0, -.05, .62, .034, .020, .056], [1, heel, reach, .022, .026, .026]] as const) for (let k = 0; k < stations; k++) {
      const t = k / (stations - 1), r = from + (to - from) * t, [ps, py] = this.pivots[i], cs = Math.cos(angle) * side, sn = Math.sin(angle)
      const { at, out } = this.on(ps + r * cs, py + r * sn, lift - (part ? 0 : .022 * t)); c.copy(at); up.copy(out)
      over.copy(this.on(ps + r * cs - sn * .02 * side, py + r * sn + cs * .02 * side, 0).at).sub(this.on(ps + r * cs + sn * .02 * side, py + r * sn - cs * .02 * side, 0).at).normalize()
      const w = wide * (part ? 1 : 1.25 - .55 * t) * (part && (k === 0 || k === stations - 1) ? .4 : 1)
      for (let q = 0; q < 6; q++) {
        const a = (q + .5) / 6 * 2 * Math.PI, o = 3 * (((2 * i + part) * stations + k) * 6 + q)
        e.copy(over).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)).toArray(m, o)
        e.copy(c).addScaledVector(over, w * Math.cos(a)).addScaledVector(up, deep * Math.sin(a)).toArray(p, o)
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true
  }
  dispose() { for (const m of [this.mud, this.arms]) { m.geometry.dispose(); m.material.dispose() } }
}
const shade = [new T.Color(brown.fold), new T.Color(brown.body).lerp(new T.Color(brown.lit), .12)] as const
