import * as T from 'three'
import { activeGraphics } from '../../graphics'
import { fastNormals } from '../../fast-normals'
import { clamp, dice, folds, mix, soft, Spring, stalkCorners, stalks, type Stalks } from './mousse-shape'

// What lies in a bed or a tub: one soft mountain over the rim, its lip hanging over the sides and one tongue further down.
// root stands on the bed's floor at the tail: x across, y up, the bed reaches from 0 to -long.

/** What a bed's rim and ears need beside them: over them it lies .13 high, outside them this far out. */
const usual = .215
const strands = 7, ring = 5, rings = 7, out5 = new Float64Array(6), high5 = new Float64Array(6)
/** Most corners where one looks: on the dome and round the lip. */
const spaced = (g: number) => { const t = Math.abs(g); return Math.sign(g) * (t < .6 ? t / .6 * .7 : t < .945 ? .7 + (t - .6) / .345 * .28 : .98 + (t - .945) / .055 * .02) }
const over_ = (share: number) => soft(.84, .98, share)
export class Load {
  readonly root = new T.Group()
  readonly mesh: T.Mesh
  private readonly nu: number
  private readonly nv: number
  private readonly body: number
  private readonly a: Float32Array
  private readonly base: Float32Array
  private readonly out: Float32Array
  private readonly bulge: Float32Array
  private readonly side: Float32Array
  /** Where it hangs over the rim: which way, how far, how narrow. */
  private readonly drips: number[] = []
  private readonly hay: Stalks
  private readonly position: T.BufferAttribute
  private readonly muck: T.BufferAttribute
  private readonly x = new Spring(1.35, 1.3)
  private readonly z = new Spring(1.35, 1.3)
  private readonly y = new Spring(1.5, .95)
  private readonly late = new T.Vector3()
  private readonly pull = new T.Vector3()
  private readonly down = new T.Vector3()
  private readonly q = new T.Quaternion()
  private readonly feet: { x: number, z: number, thick: number, snap: number, gone: number }[] = []
  private wants = -1
  private has = 0
  private pop = new Spring(1.8, .8)
  private up = 0
  private stretched = 0
  private out_ = 0
  private wave = 9
  private waves = 0
  private time = 0
  private age = 9
  private wet = .12
  private built = -1
  private readonly curve = new Float32Array(4 * 25)
  /** tongue: on which side it hangs over the rim, 1 or -1. */
  constructor(paint: T.Material, readonly hold: { readonly wide: number, readonly long: number, readonly high: number }, seed = 1, readonly tongue: 1 | -1 = 1) {
    const tier = activeGraphics().model, roll = dice(seed + 40), nu = this.nu = tier === 'high' ? 46 : tier === 'medium' ? 30 : 22, nv = this.nv = tier === 'high' ? 70 : tier === 'medium' ? 44 : 28, n = nu * nv, many = tier === 'high' ? 170 : tier === 'medium' ? 90 : 40
    this.a = new Float32Array(2 * n); this.body = n
    const index: number[] = []
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const k = i * nv + j
      this.a[2 * k] = spaced(i / (nu - 1) * 2 - 1); this.a[2 * k + 1] = spaced(j / (nv - 1) * 2 - 1)
      if (i && j) index.push(k - nv - 1, k - nv, k - 1, k - 1, k - nv, k)
    }
    this.bulge = new Float32Array(n); this.side = new Float32Array(n)
    const all = n + many * stalkCorners + strands * rings * ring, at = new Float32Array(3 * all), g = this.geometry = new T.BufferGeometry()
    this.base = new Float32Array(3 * n)
    this.position = new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage)
    this.drips.push(tongue > 0 ? -.55 : Math.PI + .5, .62, 34)
    for (let i = 0; i < 9; i++) this.drips.push(i * .698 + (roll() - .5) * .5, .06 + .20 * roll() ** 2, 30 + 40 * roll())
    // The full shape first: folds, normals and hay are found on it and stay with their corners, however much lies there.
    this.heap(1)
    const f = new T.BufferGeometry(); f.setAttribute('position', new T.BufferAttribute(this.base.slice(), 3)); f.setIndex(index); fastNormals(f)
    this.out = Float32Array.from(f.attributes.normal.array); f.dispose()
    const h1 = new Float32Array(n), c1 = new Float32Array(n), h2 = new Float32Array(n), c2 = new Float32Array(n), h3 = new Float32Array(n), c3 = new Float32Array(n), grain = new Float32Array(3 * all), muck = new Float32Array(4 * all)
    folds(this.base, n, 1.35, 1.7, roll, h1, c1); folds(this.base, n, .62, 1.5, roll, h2, c2)
    // Clods on the cushions, where there are corners enough to carry them.
    if (tier === 'high') folds(this.base, n, .34, 1.3, roll, h3, c3)
    for (let k = 0; k < n; k++) {
      const y = this.base[3 * k + 1], over = this.side[k] ? .35 : soft(hold.high * .8, hold.high * 1.02, y)
      this.bulge[k] = (h1[k] * .58 + h2[k] * .17 + h3[k] * .075) * over
      grain.set([this.base[3 * k], y, this.base[3 * k + 2]], 3 * k)
      muck.set([clamp(c1[k] * .8 + c2[k] * .26 + c3[k] * .14) * mix(.4, 1, over), this.side[k] ? 0 : clamp((hold.high * .95 - y) / (hold.high * .95)), 0, .12], 4 * k)
    }
    this.hay = stalks(many, n, k => this.base[3 * k + 1] > hold.high * 1.02 && muck[4 * k] < .8, [.14, .48], .0075, this.out, roll, index, n)
    for (let s = 0; s < many; s++) for (let c = 0; c < stalkCorners; c++) {
      const o = s * stalkCorners + c, k = n + o, r = this.hay.root[s]
      for (let a = 0; a < 3; a++) grain[3 * k + a] = this.base[3 * r + a] + this.hay.off[3 * o + a]
      muck.set([c < 3 ? .8 : 0, 0, 1, 0], 4 * k)
    }
    // Threads that hold on to the bed's floor when it floats up.
    const from = n + many * stalkCorners
    for (let s = 0; s < strands; s++) {
      this.feet.push({ x: (roll() - .5) * hold.wide * .8, z: -hold.long * (.10 + .8 * (s + roll() * .7) / strands), thick: .08 + .07 * roll(), snap: 1.55 + .8 * roll(), gone: 9 })
      for (let r = 0; r < rings; r++) for (let c = 0; c < ring; c++) {
        const k = from + (s * rings + r) * ring + c, d = from + (s * rings + r) * ring + (c + 1) % ring
        grain.set([s, r * .1, c * .05], 3 * k); muck.set([.12, 0, 0, 1], 4 * k)
        if (r) index.push(k - ring, d - ring, k, k, d - ring, d)
      }
    }
    this.muck = new T.BufferAttribute(muck, 4).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', this.position); g.setAttribute('grain', new T.BufferAttribute(grain, 3)); g.setAttribute('muck', this.muck); g.setIndex(index)
    this.draw(); (g.attributes.normal as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    g.boundingSphere = new T.Sphere(new T.Vector3(0, hold.high + 1, -hold.long / 2), hold.long * 1.3 + 3)
    this.mesh = new T.Mesh(g, paint); this.mesh.name = 'Moka · load'; this.mesh.castShadow = this.mesh.receiveShadow = true
    this.root.add(this.mesh)
  }
  private readonly geometry: T.BufferGeometry
  /** The spreader's tub has a rim as fat as an arm: there the lip lies further out. */
  private get clear() { return this.hold.wide < 2 ? .345 : usual }
  /** The smooth mountain, before its folds: how it stands for so much of the whole. */
  private heap(share: number) {
    const { a, base, side, drips, clear, hold: { wide, long, high }, tongue } = this, more = clear - usual, bow = .24 * Math.sin(Math.PI * over_(share)), hw = wide / 2, hl = long / 2, rise = soft(.70, .86, share), over = over_(share)
    const edge = mix(high * .98 * Math.min(1, share * 1.15) ** .9, high + .34, rise), peak = edge + wide * mix(.10, .44, share) * soft(0, .12, share)
    for (let k = 0; k < this.body; k++) {
      const u = a[2 * k], v = a[2 * k + 1], t = Math.max(Math.abs(u), Math.abs(v)), s = t || 1, x = u / s, z = v / s, square = mix(6, 18, soft(.45, .74, t)), n = (Math.abs(x) ** square + Math.abs(z) ** square) ** (-1 / square)
      let r: number, y: number, e = 0
      side[k] = 0
      if (t < .7) { const q = t / .7; r = q; e = -.05; y = mix(peak, edge, 1 - Math.sqrt(Math.max(0, 1 - q ** 2.5))) + wide * .06 * (Math.sin(z * r * 5.2 + 1.2) + .7 * Math.sin(x * r * 3.1 + z * r * 2.6)) * share * (1 - q ** 4) }
      else {
        // Out over the rim, down as far as it hangs there, back in over the rim, down inside the bed and under it.
        const q = Math.min(5, (t - .7) / .28 * 5), i = Math.min(4, Math.floor(q)), f = q - i, g = f * f * (3 - 2 * f)
        // The way round the rim, so that no two places hang alike.
        const round = Math.atan2(z, x)
        let hang = .05
        for (let m = 0; m < drips.length; m += 3) { const w = Math.cos(round - drips[m]); if (w > .3) hang += drips[m + 1] * Math.exp((w - 1) * drips[m + 2]) }
        hang *= over
        const fat = Math.min(.10, hang * .2)
        out5[0] = -.05; out5[1] = mix(-.03, .30 + more + fat, over); out5[2] = mix(-.03, .33 + more + fat, over); out5[3] = mix(-.03, clear + .015, over); out5[4] = -.03; out5[5] = -.03
        high5[0] = edge; high5[1] = mix(edge * .8, high + .24 - hang * .40, rise); high5[2] = mix(edge * .6, high + .10 - (hang + .06) * over, rise); high5[3] = mix(edge * .4, high + .10 - hang * .35, rise); high5[4] = mix(edge * .2, high + .15, rise); high5[5] = 0
        // On its way out or back in the lip goes over the rim, never through it.
        for (let m = 1; m < 4; m++) high5[m] += bow
        e = mix(out5[i], out5[i + 1], g); y = mix(high5[i], high5[i + 1], g); r = 1
        if (over > 0 && q < 3.4) side[k] = 1
      }
      if (t > .9995) { r = 0; e = 0; y = 0 }
      base[3 * k] = x * n * r * (hw + e); base[3 * k + 1] = y; base[3 * k + 2] = z * n * r * (hl + e) - long / 2
    }
    void tongue
    this.built = share
  }
  /** 0 nothing to 1 full over the rim. It swells there by itself in a third of a second. */
  fill(share: number) {
    share = clamp(share)
    // Emptied is empty at once: what has slid out must not be seen in the bed again.
    if (this.wants < 0 || !share) this.has = share
    else if (share > this.wants + .004) { this.pop.go += Math.min(2.2, (share - this.wants) * 26); this.age = 0 }
    this.wants = share
  }
  /** How the bed under it moves: metres a second squared, sideways, up, forwards. It answers .3 s late. */
  push(x: number, y: number, z: number) { this.pull.set(-x, -y, z).clampLength(0, 40) }
  /** Out of the bed as one body, metres; 0 lies in it. */
  lift(metres: number) { this.up = Math.max(0, metres) }
  /** 1 is a shovelful that lands, 2.5 the giant or the third hump: it spreads, gathers, and a wave runs through it. */
  knock(strength: number) { this.y.go -= Math.min(6.5, strength * 2.6); this.wave = 0; this.waves = Math.min(.17, .07 * strength); this.age = 0 }
  /** 0 lies, 1 has slid out over the tail as one sheet, folding over the edge the way the earth pulls. */
  slide(amount: number) { this.out_ = clamp(amount) }
  /** How far a sheet falls below the hinge before it lies in a pile, metres. */
  drop = 1.7
  update(dt: number) {
    const { x, y, z, pull, late, hold } = this
    if (dt > 0) {
      this.time += dt; this.wave += dt; this.age += dt
      const n = Math.max(1, Math.ceil(dt / .009)), h = dt / n
      for (let i = 0; i < n; i++) { x.step(h, pull.x * 4.6); y.step(h, pull.y * .55); z.step(h, pull.z * 3.2); this.pop.step(h) }
      x.at = clamp(x.at, -.42, .42); z.at = clamp(z.at, -.42, .42); y.at = clamp(y.at, -.46, .5)
      const k = Math.min(1, dt / .1)
      late.x += (x.at - late.x) * k; late.y += (y.at - late.y) * k; late.z += (z.at - late.z) * k
      this.has += (Math.max(0, this.wants) - this.has) * Math.min(1, dt * 9)
      if (Math.abs(this.has - this.wants) < 5e-4) this.has = Math.max(0, this.wants)
      this.stretched += (soft(0, 2.5, this.up) * .30 - this.stretched) * Math.min(1, dt * 14)
      for (const f of this.feet) if (this.up < .05) f.gone = 9; else if (this.up > f.snap) f.gone = f.gone > 8 ? 0 : f.gone + dt
      const wet = mix(.12, 1, 1 - soft(.6, 3.4, this.age))
      if (Math.abs(wet - this.wet) > .06) { this.wet = wet; const m = this.muck.array as Float32Array; for (let i = 0; i < this.body; i++) m[4 * i + 3] = wet; this.muck.needsUpdate = true }
    }
    this.mesh.visible = this.has > .002 && this.out_ < .999
    if (!this.mesh.visible) return
    if (Math.abs(this.has - this.built) > .0012 || this.has !== this.built && this.has === this.wants) this.heap(this.has)
    if (this.out_ > 0) {
      // The way over the edge: straight along the bed, then down as the earth pulls.
      this.root.getWorldQuaternion(this.q).invert(); this.down.set(0, -1, 0).applyQuaternion(this.q)
      const { curve, down } = this, step = .25; let cz = 0, cy = 0
      for (let i = 0; i < 25; i++) { const b = soft(0, 1.3, i * step); let dz = mix(1, down.z, b), dy = mix(0, down.y, b); const l = 1 / (Math.hypot(dz, dy) || 1); dz *= l; dy *= l; curve.set([cz, cy, -dy, dz], 4 * i); cz += dz * step; cy += dy * step }
    }
    this.draw()
    void hold
  }
  private draw() {
    const { base, out, bulge, position, body, clear, hold: { wide, long, high }, x, y, z, late, up, curve } = this, to = position.array as Float32Array, share = this.has, slid = this.out_
    const squat = clamp(1 + y.at, .5, 1.5), broad = 1 / Math.sqrt(squat), float = soft(0, .45, up), tall = 1 + this.stretched, thin = 1 / Math.sqrt(tall), idle = .010 * Math.sin(this.time * 2.1), top = high + wide * .40, puff = 1 + this.pop.at * .5
    const wave = this.waves * Math.exp(-this.wave * 2.6), front = this.wave * 4.2, amount = soft(0, .35, share) * puff, away = slid * long * 1.45, last = 1 - soft(.80, 1, slid)
    const hw = wide / 2
    for (let i = 0; i < body; i++) {
      const k = 3 * i, w = bulge[i] * amount
      let px = base[k] + out[k] * w, py = base[k + 1] + out[k + 1] * w, pz = base[k + 2] + out[k + 2] * w
      const over = clamp((py - high * .55) / (top - high * .55), 0, 1.4), s = over * (.4 + .6 * over), mid = pz + long / 2
      if (wave > .002) { const r = Math.hypot(px, mid) - front; py += wave * Math.cos(r * 3.4) * Math.exp(-r * r * .5) * Math.min(1, over * 2) }
      // What stands over the rim spreads and gathers; what is between the boards only presses.
      const b = 1 + (broad - 1) * Math.min(1, over * 1.7 + float), rest = mix(high * .5, high + .14, soft(.86, .96, share)), v = py > rest || float ? 1 : 0
      px *= b; pz = -long / 2 + mid * (1 + (b - 1) * .5)
      if (v) { const foot = rest * (1 - float); py = foot + (py - foot) * squat }
      py += (idle + .012 * Math.sin(this.time * 1.7 + pz * 1.3)) * s
      px += x.at * s; pz -= z.at * s
      if (float > 0) {
        // In the air it is one long drop: round below, drawn out upwards.
        const d = clamp(1 - py / (high * 1.05)), low = 1 - Math.sqrt(Math.max(0, 1 - d * d * .93)), m = (pz + long / 2) / (long / 2), ragged = d * (.16 * Math.sin(pz * 2.9 + 1) + .10 * Math.sin(px * 3.7 + pz * 1.3))
        // Its belly hangs down in the middle, and nowhere is it straight.
        py -= float * (d * .42 * Math.max(0, 1 - m * m) * (1 - (px / hw) ** 2 * .5) + ragged)
        px *= (1 - .62 * low * float) * mix(1, thin, float); pz = -long / 2 + m * long / 2 * (1 - .42 * low * float) * mix(1, thin, float * .6); py = Math.max(py, float < 1 ? -.02 : -.6) * mix(1, tall, float) + up
      }
      if (slid > 0) {
        const lead = 1 + pz / long
        pz += away * (.72 + .28 * lead); py *= mix(1, .80, soft(0, .4, slid))
        if (pz > 0) {
          const s = this.drop * 1.5 * (1 - Math.exp(-pz / (this.drop * 1.5))), f = Math.min(23.999, s / .25), n = Math.floor(f), g = f - n, a = 4 * n, d = a + 4, th = py * mix(1, .72, soft(0, 2, pz))
          pz = mix(curve[a], curve[d], g) + mix(curve[a + 2], curve[d + 2], g) * th; py = mix(curve[a + 1], curve[d + 1], g) + mix(curve[a + 3], curve[d + 3], g) * th
          px *= mix(1, .86, soft(0, 1, s)) * mix(.4, 1, last)
        }
      } else if (!float && py < high * .97 && Math.abs(px) > hw - .02 && !this.side[i]) px = Math.sign(px) * (hw - .02)
      // The rim and its ears never come through, however it leans or is pressed.
      if (!float && slid === 0 && share > .9 && this.side[i]) { const far = Math.abs(base[k]) - hw; if (far > clear) px = Math.sign(base[k]) * Math.max(Math.abs(px), hw + clear); else if (far > -.12 && base[k + 1] > high + .12) { const low = high + (base[k + 2] > -.45 ? .20 : .12), h = py - low; if (h < .06) py = low + .06 * Math.exp(h / .06 - 1) } }
      to[k] = px; to[k + 1] = py; to[k + 2] = pz
    }
    const { off, tip, root, count } = this.hay, sx = (late.x - x.at) * 1.1, sy = (late.y - y.at) * .5, sz = -(late.z - z.at) * 1.1, grown = soft(.05, .5, share) * last
    for (let n = 0; n < count; n++) {
      const r = 3 * root[n]
      for (let c = 0; c < stalkCorners; c++) { const o = n * stalkCorners + c, k = 3 * (body + o), w = tip[o]; to[k] = to[r] + off[3 * o] * grown + sx * w; to[k + 1] = to[r + 1] + off[3 * o + 1] * grown + sy * w; to[k + 2] = to[r + 2] + off[3 * o + 2] * grown + sz * w }
    }
    const from = body + count * stalkCorners, underside = up + .10
    for (let s = 0; s < strands; s++) {
      const f = this.feet[s], held = up > .05 && f.gone > 8, back = held ? 0 : clamp(f.gone / .2), on = up > .05 && (held || back < 1) && slid === 0, pulled = clamp(up / f.snap)
      for (let r = 0; r < rings; r++) for (let c = 0; c < ring; c++) {
        const u = r / (rings - 1), k = 3 * (from + (s * rings + r) * ring + c), a = c / ring * 2 * Math.PI, ends = (2 * u - 1) ** 2
        // Fat where it holds on, a hair in the middle; snapped, the upper part springs home as a drop.
        const thick = on ? f.thick * mix(1.25 - .9 * pulled, 1.9, ends ** 2) * (held ? 1 : u > .5 ? 1 : 0) : 0, h = held ? u : mix(1, u, 1 - back)
        to[k] = f.x + Math.cos(a) * thick + x.at * .2 * u; to[k + 1] = .04 + h * underside; to[k + 2] = f.z + Math.sin(a) * thick
      }
    }
    position.needsUpdate = true
    fastNormals(this.geometry)
  }
  /** How high it stands over the bed's floor at its middle, metres. */
  get top() { return ((this.hold.high + .26 * soft(.7, .86, this.has)) * Math.min(1, this.has * 1.12) ** .8 + this.hold.wide * .48 * soft(.02, 1, this.has)) * clamp(1 + this.y.at, .5, 1.5) + this.up }
  dispose() { this.geometry.dispose() }
}
