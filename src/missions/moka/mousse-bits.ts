import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { activeGraphics } from '../../graphics'
import { fastNormals } from '../../fast-normals'
import { clamp, dice, mix, soft, stalkCorners, stalks } from './mousse-shape'

// What tears, flies and sticks: threads, dollops and round discs. All pools, one draw call for each kind; nothing is made while one plays.

export type Floor = (x: number, z: number) => number
const turn = 2 * Math.PI

const across = 6, along = 12
/** Threads between what lifts and what stays: fat where they hold on, sagging, thin in the middle; at half a metre they snap and both ends spring home with a bead on them. */
export class Threads {
  readonly root = new T.Group()
  readonly mesh: T.Mesh
  private readonly position: T.BufferAttribute
  private readonly geometry = new T.BufferGeometry()
  private readonly list: { state: 0 | 1 | 2 | 3, from: T.Vector3, to: T.Vector3, long: number, reach: number, age: number, called: boolean, lot: number }[]
  private readonly p = new T.Vector3()
  private readonly n = new T.Vector3()
  private readonly u = new T.Vector3()
  private readonly w = new T.Vector3()
  private shown = 1
  /** One has just snapped here: for its tick. */
  onsnap?: (at: T.Vector3) => void
  constructor(paint: T.Material, readonly most = 12) {
    const many = most * (along + 1) * across, index: number[] = [], grain = new Float32Array(3 * many), muck = new Float32Array(4 * many), roll = dice(5)
    this.list = Array.from({ length: most }, () => ({ state: 0 as const, from: new T.Vector3(), to: new T.Vector3(), long: 0, reach: .5, age: 0, called: false, lot: roll() }))
    for (let t = 0; t < most; t++) for (let i = 0; i <= along; i++) for (let c = 0; c < across; c++) {
      const k = (t * (along + 1) + i) * across + c, d = (t * (along + 1) + i) * across + (c + 1) % across
      grain.set([t * .31 + c * .004, i * .04, .2], 3 * k); muck.set([.10, 0, 0, 1], 4 * k)
      if (i < along) index.push(k, d, k + across, d, d + across, k + across)
    }
    const g = this.geometry
    this.position = new T.BufferAttribute(new Float32Array(3 * many), 3).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', this.position); g.setAttribute('grain', new T.BufferAttribute(grain, 3)); g.setAttribute('muck', new T.BufferAttribute(muck, 4)); g.setIndex(index)
    fastNormals(g); (g.attributes.normal as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    this.mesh = new T.Mesh(g, paint); this.mesh.name = 'Moka · threads'; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true
    this.root.add(this.mesh)
  }
  /** A thread from here to there, in the metres of root; call it every frame while it lasts. False once it has snapped. reach: how long it gets. It can be pulled anew when nobody has asked for it during one update. */
  pull(id: number, from: T.Vector3, to: T.Vector3, reach = .5): boolean {
    const t = this.list[id % this.most], long = from.distanceTo(to)
    t.called = true
    if (t.state === 0) { t.state = 1; t.age = 0 }
    if (t.state > 1) return false
    t.from.copy(from); t.to.copy(to); t.long = long; t.reach = reach * (.85 + .3 * t.lot)
    if (long < t.reach) return true
    t.state = 2; t.age = 0
    this.onsnap?.(this.p.addVectors(from, to).multiplyScalar(.5))
    return false
  }
  /** Lets go of all of them at once. */
  clear() { for (const t of this.list) { t.state = 0; t.called = false } }
  update(dt: number) {
    let any = 0
    this.list.forEach((t, k) => {
      t.age += dt
      if (t.state === 1 && !t.called && dt > 0) { t.state = 2; t.age = 0 }
      if (t.state === 2 && t.age > .24) t.state = 3
      if (t.state === 3 && !t.called) t.state = 0
      if (dt > 0) t.called = false
      if (t.state === 1 || t.state === 2) { any++; this.draw(t, k) } else this.hide(k)
    })
    this.mesh.visible = any > 0 || this.shown > 0
    if (any || this.shown) { this.position.needsUpdate = true; fastNormals(this.geometry) }
    this.shown = any
  }
  private hide(k: number) { const a = this.position.array as Float32Array, n = 3 * across * (along + 1); a.fill(0, k * n, (k + 1) * n) }
  private draw(t: (typeof this.list)[number], k: number) {
    const { p, n, u, w } = this, a = this.position.array as Float32Array, pulled = clamp(t.long / t.reach), snapped = t.state === 2, back = snapped ? 1 - (1 - clamp(t.age / .2)) ** 2 : 0
    n.subVectors(t.to, t.from).normalize(); u.set(0, 1, 0)
    if (Math.abs(n.y) > .9) u.set(1, 0, 0)
    w.crossVectors(n, u).normalize(); u.crossVectors(w, n)
    const sag = .16 * t.long * (1 - pulled * .75) * (1 - Math.abs(n.y) * .8), tremble = snapped ? 0 : .004 * pulled * Math.sin(t.age * 60 + t.lot * 9)
    for (let i = 0; i <= along; i++) {
      const s = i / along, end = Math.abs(2 * s - 1), half = s < .5 ? 0 : 1
      // Snapped: each half runs home to where it holds on, and carries a bead.
      const at = snapped ? half ? 1 - (1 - s) * (1 - back) : s * (1 - back) : s
      let r = mix(.015, .0028, soft(0, 1, pulled)) + .028 * end ** 5 * mix(1, .75, pulled)
      if (snapped) { const near = Math.exp(-((((half ? s - .5 : .5 - s) - .06) / .07) ** 2)); r = Math.max(.006, r + .016 * near) * (1 - back ** 4) }
      p.lerpVectors(t.from, t.to, at); p.y -= 4 * at * (1 - at) * sag; p.x += tremble * (1 - end)
      for (let c = 0; c < across; c++) { const q = 3 * ((k * (along + 1) + i) * across + c), g = c / across * turn, x = Math.cos(g) * r, y = Math.sin(g) * r; a[q] = p.x + w.x * x + u.x * y; a[q + 1] = p.y + w.y * x + u.y * y; a[q + 2] = p.z + w.z * x + u.z * y }
    }
    if (snapped) {
      // Both rings at the gap close to a point: what is between two points has no skin.
      const m = 3 * across * (k * (along + 1) + along / 2)
      for (const [ring, like] of [[m, m - 3 * across], [m + 3 * across, m + 6 * across]]) for (let f = 0; f < 3; f++) { let mid = 0; for (let c = 0; c < across; c++) mid += a[like + 3 * c + f] / across; for (let c = 0; c < across; c++) a[ring + 3 * c + f] = mid }
    }
  }
  dispose() { this.geometry.dispose() }
}

/** Hay in a small body: a few stalks added to a geometry that has its corners already. */
export function hayed(at: number[], grain: number[], muck: number[], index: number[], many: number, from: (i: number) => boolean, long: readonly [number, number], thick: number, seed: number) {
  const n = at.length / 3, g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(index.slice()); fastNormals(g)
  const hay = stalks(many, n, from, long, thick, g.attributes.normal.array, dice(seed), index, n); g.dispose()
  for (let s = 0; s < many; s++) for (let c = 0; c < stalkCorners; c++) { const o = 3 * (s * stalkCorners + c), r = 3 * hay.root[s]; at.push(at[r] + hay.off[o], at[r + 1] + hay.off[o + 1], at[r + 2] + hay.off[o + 2]); grain.push(s * .1, c * .01, .3); muck.push(c < 3 ? .7 : 0, 0, 1, 0) }
  const out = new T.BufferGeometry()
  out.setAttribute('position', new T.Float32BufferAttribute(at, 3)); out.setAttribute('grain', new T.Float32BufferAttribute(grain, 3)); out.setAttribute('muck', new T.Float32BufferAttribute(muck, 4)); out.setIndex(index)
  return fastNormals(out)
}
/** One dollop in the air, 1 across: a fat round head that goes first (-y) and a soft tail after it. */
function dollop(tier: number, thick = .024) {
  const ball = new T.IcosahedronGeometry(1, [3, 4, 6][tier]); ball.deleteAttribute('uv'); ball.deleteAttribute('normal')
  const g = mergeVertices(ball, 1e-4), p = g.attributes.position; ball.dispose()
  const at: number[] = [], grain: number[] = [], muck: number[] = [], index = Array.from(g.index!.array)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + .13 * Math.sin(a * 2 + 1 + y) + .10 * Math.sin(a * 3 + y * 3) + .06 * Math.sin(y * 6 + a), tail = Math.max(0, y), w = (1 - .48 * tail ** 1.5) * .54
    at.push(x * k * w + .10 * tail * tail, (y < 0 ? y * .78 : y * 1.12) * .5, z * k * w); grain.push(x * .05, y * .05, z * .05); muck.push(clamp(.30 * (.5 - Math.sin(a * 3 + y * 3) * .5) + .15 * tail), 0, 0, 1)
  }
  g.dispose()
  return hayed(at, grain, muck, index, [2, 4, 5][tier], i => at[3 * i + 1] > -.2, [.35, .85], thick, 8)
}
/** The same for whoever flies them by himself (the spreader's fan): the head goes first to +y, some hay in each. */
export const flyer = () => dollop(activeGraphics().model === 'low' ? 0 : 1, .014).rotateX(Math.PI)
/** What lies flat on something, 1 m across and 1 high, looking up: a soft middle, a shallow trough, a plump round rim. star: with fat round arms and loose drops, as a slab looks that has hit a wall. */
function splat(star: boolean, tier: number) {
  const rings = 10, round = star ? [88, 132, 198][tier] : [18, 26, 36][tier], at: number[] = [], grain: number[] = [], muck: number[] = [], index: number[] = [], roll = dice(star ? 77 : 33)
  const arms = 11, lengths = Array.from({ length: arms }, (_, i) => (i % 2 ? .30 : .37) + .06 * roll()), fat = Array.from({ length: arms }, () => .046 + .018 * roll()), off = Array.from({ length: arms }, () => (roll() - .5) * .16)
  const edge = (a: number) => {
    if (!star) return .5 * (1 + .05 * Math.sin(a * 3 + 1) + .035 * Math.sin(a * 5 + 2))
    let r = .245
    for (let i = 0; i < arms; i++) {
      // A neck and a round drop at its end.
      let d = Math.abs(a - (i / arms * turn + off[i])); d = Math.abs(d - turn * Math.round(d / turn))
      const l = lengths[i], w = fat[i], s = l * Math.sin(d), neck = w * .74 / Math.max(.01, Math.sin(Math.min(d, 1.5)))
      if (d < 1 && s < w) r = Math.max(r, l * Math.cos(d) + Math.sqrt(w * w - s * s)); else if (d < 1) r = Math.max(r, Math.min(l, neck))
    }
    return r
  }
  for (let i = 0; i <= rings; i++) for (let j = 0; j < round; j++) {
    const s = i / rings, a = j / round * turn, e = edge(a), f = s < .7 ? s / .7 * .80 : .80 + Math.sin((s - .7) / .3 * Math.PI / 2) * .20, r = f * e
    const arm = star ? clamp((e - .27) / .1) : 0, rim = Math.exp(-(((f - .80) / .17) ** 2)), h = i === rings ? -.05 : (.62 * (1 - soft(0, .9, f)) + .34 + (star ? .22 + .30 * arm : .42) * rim) * (f > .8 ? Math.sqrt(Math.max(0, 1 - ((f - .8) / .2) ** 2)) * .92 + .08 : 1) + .06 * Math.sin(a * 5 + f * 6) * f * (1 - f)
    at.push(Math.cos(a) * r, h, Math.sin(a) * r)
    grain.push(Math.cos(a) * r * .4, h * .03, Math.sin(a) * r * .4); muck.push(clamp(.34 * Math.exp(-(((f - .52) / .15) ** 2)) + (i === rings ? .8 : 0)), 0, 0, star ? 2 : 1)
    if (i < rings) { const k = i * round + j, d = i * round + (j + 1) % round; index.push(k, d, k + round, d, d + round, k + round) }
  }
  if (star) for (let i = 0; i < 9; i++) {
    // Loose drops beyond the arms.
    const a = (i + roll() * .6) / 9 * turn, r = .49 + .07 * roll(), w = .020 + .022 * roll(), first = at.length / 3
    for (let y = 0; y < 4; y++) for (let j = 0; j < 10; j++) { const b = j / 10 * turn, f = [1, .95, .7, .02][y]; at.push(Math.cos(a) * r + Math.cos(b) * w * f, [-.04, .22, .40, .48][y], Math.sin(a) * r + Math.sin(b) * w * f); grain.push(Math.cos(a) * .3, 0, Math.sin(a) * .3 + .01 * j); muck.push(y ? .05 : .7, 0, 0, 2); if (y < 3) { const k = first + y * 10 + j, d = first + y * 10 + (j + 1) % 10; index.push(k, k + 10, d, d, k + 10, d + 10) } }
  }
  const body = (rings + 1) * round
  return hayed(at, grain, muck, index, star ? 14 : [2, 3, 4][tier], i => i < body && Math.hypot(at[3 * i], at[3 * i + 2]) < (star ? .3 : .4) && at[3 * i + 1] > .2, star ? [.10, .26] : [.25, .55], star ? .007 : .013, 21)
}

const none = new T.Matrix4().makeScale(0, 0, 0)
interface Drop { live: boolean, x: number, y: number, z: number, vx: number, vy: number, vz: number, wide: number, age: number, spin: number, floor: Floor, stay: number, land?: (x: number, y: number, z: number, wide: number) => void }
interface Disc { live: boolean, at: T.Vector3, up: T.Vector3, wide: number, thick: number, slide: number, hang: number, seconds: number, age: number, lot: number }
/** Four walls a dollop sticks to, in the metres of root. */
export interface Walls { readonly x0: number, readonly x1: number, readonly z0: number, readonly z1: number, readonly top: number }

/** Crowns of dollops where something lands, round discs that stay or slide, and dollops thrown out in rings. No litres. */
export class Splats {
  readonly root = new T.Group()
  readonly drops: T.InstancedMesh
  readonly discs: T.InstancedMesh
  readonly stars: T.InstancedMesh
  private readonly air: Drop[]
  private readonly flat: Disc[]
  private readonly star_: Disc[]
  private next = 0
  private nextDisc = 0
  private nextStar = 0
  private readonly roll = dice(91)
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly q2 = new T.Quaternion()
  private readonly p = new T.Vector3()
  private readonly s = new T.Vector3()
  private readonly v = new T.Vector3()
  private readonly up = new T.Vector3(0, 1, 0)
  /** What pulls them down, metres a second squared: a little less than outside, so that one sees them fly. */
  gravity = 7.5
  /** Set it and rings stick to the walls. */
  walls?: Walls
  /** One has come down or hit a wall, so wide: for its patter. */
  onland?: (x: number, y: number, z: number, wide: number) => void
  constructor(paint: T.Material, readonly most = 120) {
    const tier = ['low', 'medium', 'high'].indexOf(activeGraphics().model), stars = 6
    const pool = (g: T.BufferGeometry, n: number, name: string) => { const m = new T.InstancedMesh(g, paint, n); m.name = 'Moka · ' + name; m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.root.add(m); return m }
    this.drops = pool(dollop(tier), most, 'dollops'); this.discs = pool(splat(false, tier), most, 'discs'); this.stars = pool(splat(true, tier), stars, 'stars')
    const disc = (): Disc => ({ live: false, at: new T.Vector3(), up: new T.Vector3(), wide: 0, thick: 0, slide: 0, hang: 0, seconds: 0, age: 0, lot: 0 })
    this.air = Array.from({ length: most }, () => ({ live: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wide: 0, age: 0, spin: 0, floor: () => 0, stay: 1.6 }))
    this.flat = Array.from({ length: most }, disc); this.star_ = Array.from({ length: stars }, disc)
  }
  /** One dollop on its way, so wide in metres. Where it comes down it lies as a disc for stay seconds (0: for good), or land is told instead. */
  toss(at: T.Vector3, vx: number, vy: number, vz: number, wide: number, floor: Floor, stay = 1.6, land?: Drop['land']) {
    const d = this.air[this.next]; this.next = (this.next + 1) % this.most
    d.live = true; d.x = at.x; d.y = at.y; d.z = at.z; d.vx = vx; d.vy = vy; d.vz = vz; d.wide = wide; d.age = 0; d.spin = this.roll() * 6; d.floor = floor; d.stay = stay; d.land = land
  }
  /** strength 1 is a shovelful: twelve that leap up and out like a crown. floor says how high the ground is under a place. */
  crown(at: T.Vector3, strength: number, floor: Floor) {
    const n = Math.min(20, Math.round(9 + 3 * strength)), k = Math.sqrt(strength), a0 = this.roll() * turn
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + .5 * (this.roll() - .5)) / n * turn, out = (.75 + .5 * this.roll()) * k, tall = i % 2 ? 1 : .68
      this.v.set(at.x + Math.cos(a) * .16 * k, at.y + .04, at.z + Math.sin(a) * .16 * k)
      this.toss(this.v, Math.cos(a) * out, (2.3 + .7 * this.roll()) * tall * Math.sqrt(k), Math.sin(a) * out, [.10, .15, .23][i % 3] * (.88 + .24 * this.roll()) * k, floor)
    }
  }
  /** A round disc on a wall, a road, a window: it slides down (metres) and is gone after so many seconds; 0 stays. */
  disc(at: T.Vector3, normal: T.Vector3, wide: number, slide = 0, seconds = 0) {
    const d = this.flat[this.nextDisc]; this.nextDisc = (this.nextDisc + 1) % this.most
    this.lay(d, at, normal, wide, slide, seconds, .12)
  }
  /** A whole slab flat on a wall: a perfect star. It hangs, then slides down so many metres and is gone when it is there. */
  star(at: T.Vector3, normal: T.Vector3, wide: number, slide: number, hang = .6, sliding = .8) {
    const d = this.star_[this.nextStar]; this.nextStar = (this.nextStar + 1) % this.star_.length
    this.lay(d, at, normal, wide, slide, hang + sliding, hang)
  }
  private lay(d: Disc, at: T.Vector3, normal: T.Vector3, wide: number, slide: number, seconds: number, hang: number) {
    d.live = true; d.at.copy(at); d.up.copy(normal).normalize(); d.wide = wide; d.thick = Math.min(.12, wide * .22); d.slide = slide; d.seconds = seconds; d.hang = hang; d.age = 0; d.lot = this.roll()
  }
  /** Thrown out flat all round, as when a loader turns on the spot. */
  ring(at: T.Vector3, speed: number, count: number, floor: Floor) {
    const a0 = this.roll() * turn
    for (let i = 0; i < count; i++) { const a = a0 + (i + .35 * (this.roll() - .5)) / count * turn, s = speed * (.62 + .62 * this.roll()); this.v.set(at.x + Math.cos(a) * .45, at.y, at.z + Math.sin(a) * .45); this.toss(this.v, Math.cos(a) * s, (.14 + .34 * this.roll()) * speed, Math.sin(a) * s, .07 + .12 * this.roll() ** 1.5, floor, 1.4) }
  }
  update(dt: number) {
    const { air, walls, m, q, q2, p, s, v, up } = this
    let n = 0
    // Each keeps its own place in the pool, for its brown and its hay come from there.
    for (let i = 0; i < air.length; i++) {
      const d = air[i]
      this.drops.setMatrixAt(i, none)
      if (!d.live) continue
      d.age += dt; d.vy -= this.gravity * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt
      if (walls && d.y < walls.top && (d.x < walls.x0 || d.x > walls.x1 || d.z < walls.z0 || d.z > walls.z1)) {
        d.live = false
        const x = clamp(d.x, walls.x0, walls.x1), z = clamp(d.z, walls.z0, walls.z1), side = Math.abs(d.x - x) >= Math.abs(d.z - z)
        this.disc(p.set(x, Math.max(d.y, d.floor(x, z) + .05), z), v.set(side ? Math.sign(x - d.x) || 1 : 0, 0, side ? 0 : Math.sign(z - d.z) || 1), d.wide * 1.9, Math.max(0, d.y - d.floor(x, z)), 1.8)
        this.onland?.(x, d.y, z, d.wide); continue
      }
      const low = d.floor(d.x, d.z)
      if (d.y < low + d.wide * .2 && d.vy < 0 || d.age > 6) {
        d.live = false
        if (d.land) d.land(d.x, low, d.z, d.wide)
        else if (d.age <= 6) { const e = .06; v.set(d.floor(d.x - e, d.z) - d.floor(d.x + e, d.z), 2 * e, d.floor(d.x, d.z - e) - d.floor(d.x, d.z + e)); this.disc(p.set(d.x, low, d.z), v, d.wide * 1.9, 0, d.stay) }
        this.onland?.(d.x, low, d.z, d.wide); continue
      }
      // A drop on its way: longer the faster it goes, and it trembles at first.
      const speed = Math.hypot(d.vx, d.vy, d.vz), long = Math.min(1.5, .92 + speed * .09) * (1 + .16 * Math.sin(d.age * 26) * Math.exp(-d.age * 5)), grow = Math.min(1, .35 + d.age * 9)
      q.setFromUnitVectors(up, v.set(d.vx, d.vy, d.vz).multiplyScalar(-1 / (speed || 1))); q.multiply(q2.setFromAxisAngle(up, d.spin))
      // Every other one is a flat cake that tumbles; the rest are round and pull a tail.
      const cake = d.spin % 1 < .5, thin = d.wide * grow / Math.sqrt(long)
      if (cake) { q.multiply(q2.setFromAxisAngle(v.set(1, 0, 0), 1.2 + d.age * (3 + d.spin))); s.set(d.wide * grow * 1.18, d.wide * grow * .74, d.wide * grow * 1.08) } else s.set(thin, d.wide * grow * long, thin)
      this.drops.setMatrixAt(i, m.compose(p.set(d.x, d.y, d.z), q, s)); n = i + 1
    }
    this.put(this.drops, n)
    this.lie(this.flat, this.discs, dt); this.lie(this.star_, this.stars, dt)
  }
  private put(mesh: T.InstancedMesh, n: number) { mesh.count = n; if (n) { mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, 16 * n); mesh.instanceMatrix.needsUpdate = true } }
  private lie(list: Disc[], mesh: T.InstancedMesh, dt: number) {
    const { m, q, q2, p, s, v, up } = this
    let n = 0
    for (let i = 0; i < list.length; i++) {
      const d = list[i]
      mesh.setMatrixAt(i, none)
      if (!d.live) continue
      d.age += dt
      if (d.seconds && d.age >= d.seconds) { d.live = false; continue }
      // It arrives fast, spreads too far, gathers itself: still after .9 s.
      const t = d.age, hit = t < .06 ? mix(.35, 1.22, t / .06) : 1 + .22 * Math.cos((t - .06) * 13) * Math.exp(-(t - .06) * 5), last = d.seconds ? soft(0, .22, d.seconds - t) : 1
      const slides = d.seconds ? Math.max(.1, d.seconds - d.hang) : .5, u = clamp((t - d.hang) / slides), gone = d.slide * u * u, longer = d.slide ? 1 + .45 * Math.sin(Math.PI * Math.min(1, u * 1.1)) * Math.min(1, d.slide) : 1
      q.setFromUnitVectors(up, d.up)
      p.copy(d.at).addScaledVector(d.up, .002); p.y -= gone
      const wall = Math.abs(d.up.y) < .7, w = d.wide * hit * last
      if (wall) {
        // On a wall its own z is made to point down, so that it can grow longer that way.
        v.set(0, -1, 0).applyQuaternion(q2.copy(q).invert()); q.multiply(q2.setFromAxisAngle(up, Math.atan2(v.x, v.z)))
      } else q.multiply(q2.setFromAxisAngle(up, d.lot * turn))
      mesh.setMatrixAt(i, m.compose(p, q, s.set(w / Math.sqrt(longer), d.thick / hit * (wall ? 1 : last), w * longer))); n = i + 1
    }
    this.put(mesh, n)
  }
  /** All gone: before another picture. */
  clear() { for (const d of this.air) d.live = false; for (const d of this.flat) d.live = false; for (const d of this.star_) d.live = false; this.update(0) }
  dispose() { for (const m of [this.drops, this.discs, this.stars]) { m.geometry.dispose(); m.dispose() } }
}
