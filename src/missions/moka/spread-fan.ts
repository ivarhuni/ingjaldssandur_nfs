import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { activeGraphics } from '../../graphics'
import { dice, folds, stalkCorners, stalks as hay } from './mousse-shape'

// What the beaters throw: fat dollops that fly an arc and land as round discs, and stalks of hay between them.
// Each dollop knows from the start where and when it comes down and how many millilitres it is. Everything lies in
// pools; one draw for what flies, one for what lies, one for the hay.

const flying = 270, lying = 440, stalks = 220
/** Heavy: what goes up comes down soon. */
const fall = 23
/** Seconds that a disc lies there; the grass takes it over. */
const lies = 2.35
type Ground = (x: number, z: number) => number
export interface Landed { x: number, y: number, z: number, ml: number, size: number, /** Which of the things in the field it was meant for, or -1. */ goal: number }
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
/** Falls flat, springs up, and is still after .9 s. Height; its width goes the other way. */
export const squash = (t: number) => t < .08 ? 1.5 - 11.5 * t : 1 - .42 * Math.exp(-4.4 * (t - .08)) * Math.cos((t - .08) * 13.5)

/** What the paint of the muck wants to know of a corner: how deep in a fold it is, and that it is wet. */
const mucked = (g: T.BufferGeometry, fold: (x: number, y: number, z: number) => number) => {
  const p = g.getAttribute('position'), m = new Float32Array(p.count * 4), at = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { m.set([clamp(fold(p.getX(i), p.getY(i), p.getZ(i))), 0, 0, 1], i * 4); at.set([p.getX(i) * .35, p.getY(i) * .35 + .01, p.getZ(i) * .35], i * 3) }
  g.setAttribute('muck', new T.BufferAttribute(m, 4)); g.setAttribute('grain', new T.BufferAttribute(at, 3))
  return g
}
/** Out in the low sun the same muck stood there like caramel: here it is brown again. With own, each piece has a tone and a wetness of its own. */
export function outdoors(paint: T.Material, own = false) {
  const m = paint.clone(), before = paint.onBeforeCompile, key = paint.customProgramCacheKey, high = activeGraphics().shader === 'high'
  m.onBeforeCompile = (s, r) => {
    before.call(paint, s, r)
    // The paint tells its pieces apart by their place in the draw; here that place changes whenever one lands, so each brings its own number.
    if (own) s.vertexShader = 'attribute float tone;\n' + s.vertexShader.replace('fract(float(gl_InstanceID)*.618)', 'tone').replace('float(gl_InstanceID)', 'floor(tone*270.)').replace('#include <project_vertex>', '#include <project_vertex>\nvMuck.w *= tone > .6 ? 1.6 : .6;')
    else s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvMuck.w *= .35;') // What lies on a stone or a car has dried a little: no toffee.
    // Below High the light comes straight down: what lies on the field is lit most, and there it turns pale.
    s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + (high ? 'reflectedLight.directDiffuse *= vec3(.66,.67,.70); reflectedLight.directSpecular *= '+(own ? '.5' : '.25')+';' : '{ float lies = smoothstep(.3,.95,inverseTransformDirection(normal,viewMatrix).y); reflectedLight.directDiffuse *= mix(vec3(1.),vec3(.50,.47,.45),lies); reflectedLight.indirectDiffuse *= mix(1.,.72,lies); reflectedLight.directSpecular *= .6; }'))
  }
  m.customProgramCacheKey = () => key.call(paint) + '/outdoors' + +own + +high
  return m
}
/** The same shape with stalks of hay that stand out of it, and what the paint wants to know. Takes the first one away. */
export function bristle(g: T.BufferGeometry, fold: (x: number, y: number, z: number) => number, many: number, long: readonly [number, number], thick: number, seed: number, where: (i: number) => boolean = () => true) {
  const p = g.getAttribute('position'), n = p.count, index = Array.from(g.index!.array), s = hay(many, n, where, long, thick, g.getAttribute('normal').array, dice(seed), index, n), all = n + many * stalkCorners, at = new Float32Array(3 * all)
  at.set((p.array as Float32Array).subarray(0, 3 * n))
  for (let k = 0; k < many * stalkCorners; k++) { const r = s.root[Math.floor(k / stalkCorners)]; for (let a = 0; a < 3; a++) at[3 * (n + k) + a] = at[3 * r + a] + s.off[3 * k + a] }
  g.dispose()
  const done = new T.BufferGeometry(); done.setAttribute('position', new T.BufferAttribute(at, 3)); done.setIndex(index); fastNormals(done)
  mucked(done, fold)
  const muck = done.getAttribute('muck'); for (let k = n; k < all; k++) muck.setXYZW(k, 0, 0, 1, 1)
  return done
}
/** One dollop, a metre across: a fat round head that goes first (+y, the way it flies) and a soft tail after it. */
const dollop = () => {
  const ball = new T.IcosahedronGeometry(1, 3); ball.deleteAttribute('uv'); ball.deleteAttribute('normal')
  const g = mergeVertices(ball, 1e-4), p = g.getAttribute('position'); ball.dispose()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = -p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + .17 * Math.sin(a * 2 + 1 + y) + .13 * Math.sin(a * 3 + y * 3) + .08 * Math.sin(y * 6 + a), tail = Math.max(0, y), w = (1 - .30 * tail ** 2) * .54
    p.setXYZ(i, x * k * w + .10 * tail * tail, -(y < 0 ? y * .84 : y * 1.0) * .5, z * k * w)
  }
  fastNormals(g)
  return bristle(g, (x, y, z) => { const a = Math.atan2(z, x); return .30 * (.5 - Math.sin(a * 3 - y * 6) * .5) + .3 * Math.max(0, -y) }, 10, [.12, .30], .011, 5, i => p.getY(i) < .3)
}
/** One whole lump for the air, two metres across before it is scaled: round on every side, because one sees it from all of them. */
export function boulder(seed: number) {
  const ball = new T.IcosahedronGeometry(1, 13); ball.deleteAttribute('uv'); ball.deleteAttribute('normal')
  const g = mergeVertices(ball, 1e-4), p = g.getAttribute('position').array as Float32Array, n = p.length / 3, index = Array.from(g.index!.array), roll = dice(seed), h = new Float32Array(n), c = new Float32Array(n), h2 = new Float32Array(n), c2 = new Float32Array(n), many = 90
  ball.dispose()
  for (let i = 0; i < n; i++) { const x = p[3 * i], y = p[3 * i + 1], z = p[3 * i + 2], k = 1 + .10 * Math.sin(x * 2.1 + seed) + .08 * Math.sin(z * 2.7 + y * 1.9); p[3 * i] = x * 1.08 * k; p[3 * i + 1] = y * .84 * k; p[3 * i + 2] = z * .98 * k }
  fastNormals(g)
  const out = Float32Array.from(g.getAttribute('normal').array)
  folds(p, n, .95, 1.5, roll, h, c); folds(p, n, .40, 1.4, roll, h2, c2)
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) p[3 * i + a] += out[3 * i + a] * (h[i] * .40 + h2[i] * .10)
  fastNormals(g); out.set(g.getAttribute('normal').array)
  const s = hay(many, n, i => c[i] < .5, [.10, .34], .010, out, roll, index, n), all = n + many * stalkCorners, at = new Float32Array(3 * all), grain = new Float32Array(3 * all), muck = new Float32Array(4 * all)
  at.set(p)
  for (let i = 0; i < n; i++) muck.set([clamp(c[i] * .62 + c2[i] * .22), 0, 0, 1], 4 * i)
  for (let k = 0; k < many * stalkCorners; k++) { const r = s.root[Math.floor(k / stalkCorners)]; for (let a = 0; a < 3; a++) at[3 * (n + k) + a] = p[3 * r + a] + s.off[3 * k + a]; muck.set([0, 0, 1, 1], 4 * (n + k)) }
  for (let i = 0; i < 3 * all; i++) grain[i] = at[i] * .8 + seed * .31
  g.dispose()
  const done = new T.BufferGeometry()
  done.setAttribute('position', new T.BufferAttribute(at, 3)); done.setAttribute('grain', new T.BufferAttribute(grain, 3)); done.setAttribute('muck', new T.BufferAttribute(muck, 4)); done.setIndex(index); fastNormals(done)
  return done
}
/** What lies flat, one metre wide and one high on y 0: a soft middle, a shallow trough, a plump round rim. */
export function disc(rings = 7, round = 24, seed = 1) {
  const at: number[] = [], index: number[] = []
  for (let r = 0; r <= rings; r++) for (let k = 0; k < round; k++) {
    const a = k / round * Math.PI * 2, s = r / rings, f = s < .7 ? s / .7 * .80 : .80 + Math.sin((s - .7) / .3 * Math.PI / 2) * .20, wide = .5 * (1 + .06 * Math.sin(a * 3 + seed) + .04 * Math.sin(a * 5 + seed * 2.3)), rim = Math.exp(-(((f - .80) / .17) ** 2))
    const y = r === rings ? -.08 : (.62 * (1 - clamp(f / .9) ** 2 * (3 - 2 * clamp(f / .9))) + .30 + .42 * rim) * (f > .8 ? Math.sqrt(Math.max(0, 1 - ((f - .8) / .2) ** 2)) * .92 + .08 : 1) + .08 * Math.sin(a * 5 + f * 6 + seed) * f * (1 - f)
    at.push(Math.cos(a) * f * wide, y, Math.sin(a) * f * wide)
    if (r < rings) { const c = r * round + k, d = r * round + (k + 1) % round; index.push(c, d, c + round, d, d + round, c + round) }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(index); fastNormals(g)
  return mucked(g, (x, _y, z) => .34 * Math.exp(-(((Math.hypot(x, z) * 2 - .52) / .15) ** 2)) + (Math.hypot(x, z) > .485 ? .5 : 0))
}

/** The red key: the wagon hops, and one whole lump goes straight up out of the heap, hangs there while nothing happens, and comes down out in the field. */
export const kickTimes = { pop: .07, up: .42, hang: .20, down: .56 } as const
const kicks = 3, kickHigh = 4.1
export interface Kicked { x: number, y: number, z: number, ml: number, /** 1, or larger in the last lane. */ size: number }
export class Kicks {
  readonly root = new T.Group()
  private readonly lumps: { body: T.Group, ball: T.Mesh, t: number, ml: number, side: number, size: number, from: T.Vector3, to: T.Vector3, was: T.Vector3, set: boolean }[]
  constructor(paint: T.Material) {
    this.root.name = 'Moka · kicked'
    this.lumps = Array.from({ length: kicks }, (_, i) => { const body = new T.Group(), ball = new T.Mesh(boulder(21 + i * 4), paint); ball.name = 'Moka · lump'; ball.castShadow = ball.receiveShadow = true; ball.scale.setScalar(.74); body.add(ball); this.root.add(body); return { body, ball, t: -1, ml: 0, side: 1, size: 1, from: new T.Vector3(), to: new T.Vector3(), was: new T.Vector3(), set: false } })
    this.clear()
  }
  clear() { for (const l of this.lumps) { l.t = -1; l.body.visible = false } }
  /** One of them starts; its muck is already in the air. False when all three are up there. */
  kick(ml: number, side: number, size = 1) { const l = this.lumps.find(k => k.t < 0); if (!l) return false; l.t = 0; l.size = size; l.ball.scale.setScalar(.74 * size); l.ml = ml; l.side = side; l.set = false; return true }
  /** The one that was kicked last and still flies: what both of them look at. */
  get up() { let best: T.Vector3 | undefined, young = 9; for (const l of this.lumps) if (l.t > kickTimes.pop && l.t < young) { young = l.t; best = l.from } return best }
  /** top: the middle of the heap in the wagon now. aim: where such a one is to come down. */
  step(dt: number, top: T.Vector3, aim: (side: number, out: T.Vector3) => T.Vector3, hang: () => void, land: (at: Kicked) => void) {
    const { pop, up, hang: still, down } = kickTimes
    for (const l of this.lumps) {
      if (l.t < 0) continue
      const was = l.t, t = l.t += dt
      if (t < pop + up + still) {
        // Straight up out of the wagon, and with the wagon; then it stands in the air.
        const u = clamp((t - pop) / up), h = kickHigh * (1 - (1 - u) ** 2)
        l.from.set(top.x, top.y + h, top.z)
        if (was < pop + up && t >= pop + up) hang()
      } else {
        if (!l.set) { l.set = true; l.was.copy(l.from); aim(l.side, l.to) }
        const u = clamp((t - pop - up - still) / down)
        l.from.set(l.was.x + (l.to.x - l.was.x) * u, l.was.y + (l.to.y - l.was.y) * u * u, l.was.z + (l.to.z - l.was.z) * u)
        if (u >= 1) { l.t = -1; land({ x: l.to.x, y: l.to.y, z: l.to.z, ml: l.ml, size: l.size }) }
      }
    }
  }
  draw() {
    const { pop, up, hang, down } = kickTimes
    for (const { body, ball, t, from } of this.lumps) {
      const seen = t > pop * .6
      body.visible = seen
      if (!seen) continue
      body.position.copy(from)
      const rise = clamp((t - pop) / up), fall = clamp((t - pop - up - hang) / down)
      // One slow somersault. Long on its way up, wide and trembling where it stands still, long again on its way down.
      ball.rotation.x = -(.95 * (1 - (1 - rise) ** 2) + .25 * clamp((t - pop - up) / hang) + (Math.PI * 2 - 1.2) * fall)
      const still = clamp((t - pop - up) / hang), high = fall > 0 ? 1 + .30 * fall : 1 + .45 * (1 - rise) - .16 * Math.sin(Math.PI * still) + .05 * Math.sin(t * 40) * (1 - Math.abs(still * 2 - 1)), wide = 1 / Math.sqrt(high)
      body.scale.set(wide, high, wide)
    }
  }
  dispose() { this.root.removeFromParent(); for (const l of this.lumps) l.ball.geometry.dispose() }
}

export class Fan {
  readonly root = new T.Group()
  private readonly paint: T.Material
  private readonly air: T.InstancedMesh
  private readonly flat: T.InstancedMesh
  private readonly hay: T.InstancedMesh
  // from xyz, speed xyz, left at, comes down at, size, ml, goal, turn
  private readonly d = new Float64Array(flying * 12)
  private readonly used = new Uint8Array(flying)
  private readonly discs = new Float32Array(lying * 6)
  private nextDisc = 0
  private readonly straw = new Float32Array(stalks * 9)
  private nextStraw = 0
  private now = 0
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly v = new T.Vector3()
  private readonly s = new T.Vector3()
  private readonly up = new T.Vector3(0, 1, 0)
  private readonly e = new T.Euler()
  private readonly turn = new T.Quaternion()
  private readonly side = new T.Vector3(1, 0, 0)
  private readonly landed: Landed = { x: 0, y: 0, z: 0, ml: 0, size: 0, goal: -1 }
  /** How many are in the air. */
  count = 0
  constructor(paint: T.Material, straw: T.Material, private readonly ground: Ground) {
    this.root.name = 'Moka · fan'
    const make = (g: T.BufferGeometry, m: T.Material, n: number, name: string) => { const x = new T.InstancedMesh(g, m, n); x.name = name; x.frustumCulled = false; x.castShadow = name !== 'Moka · stalks'; x.receiveShadow = true; x.instanceMatrix.setUsage(T.DynamicDrawUsage); this.root.add(x); return x }
    this.paint = outdoors(paint, true); paint = this.paint
    this.air = make(dollop(), paint, flying, 'Moka · dollops'); this.flat = make(disc(), paint, lying, 'Moka · discs')
    this.hay = make(new T.CylinderGeometry(.009, .011, .34, 5).rotateX(Math.PI / 2), straw, stalks, 'Moka · stalks')
    for (const [mesh, n] of [[this.air, flying], [this.flat, lying]] as const) mesh.geometry.setAttribute('tone', new T.InstancedBufferAttribute(new Float32Array(n).fill(.5), 1).setUsage(T.DynamicDrawUsage))
    this.clear()
  }
  clear() {
    const none = new T.Matrix4().makeScale(0, 0, 0)
    this.used.fill(0); this.discs.fill(-99); this.straw.fill(-99); this.count = 0
    for (const [mesh, n] of [[this.air, flying], [this.flat, lying], [this.hay, stalks]] as const) { for (let i = 0; i < n; i++) mesh.setMatrixAt(i, none); mesh.count = 1; mesh.instanceMatrix.needsUpdate = true }
  }
  /** One dollop from here to there over a top so many metres high. Says how long it flies; 0 when all of them are in the air. */
  throw(from: T.Vector3, x: number, y: number, z: number, top: number, size: number, ml: number, goal = -1, after = 0) {
    let i = 0
    while (i < flying && this.used[i]) i++
    if (i === flying) return 0
    const high = Math.max(top, from.y + .1, y + .1), vy = Math.sqrt(2 * fall * (high - from.y)), long = vy / fall + Math.sqrt(2 * (high - y) / fall), o = i * 12
    this.used[i] = 1; this.count++
    this.d.set([from.x, from.y, from.z, (x - from.x) / long, vy, (z - from.z) / long, this.now + after, this.now + after + long, size, ml, goal, Math.random() * 6.28], o)
    return after + long
  }
  /** Hay between the dollops, lighter and slower than they are. */
  stalk(from: T.Vector3, x: number, z: number, top: number) {
    const i = this.nextStraw++ % stalks, y = this.ground(x, z) + .05, high = Math.max(top, from.y + .1), slow = fall * .62, vy = Math.sqrt(2 * slow * (high - from.y)), long = vy / slow + Math.sqrt(2 * (high - y) / slow)
    this.straw.set([from.x, from.y, from.z, (x - from.x) / long, vy, (z - from.z) / long, this.now, long, Math.random() * 6.28], i * 9)
  }
  /** A disc that lies here already. */
  lay(x: number, z: number, size: number) { this.discs.set([x, this.ground(x, z) + .045, z, size, this.now, Math.random() * 6.28], this.nextDisc++ % lying * 6) }
  step(dt: number, land: (at: Landed) => void) {
    this.now += dt
    const { d, landed } = this
    for (let i = 0; i < flying; i++) {
      if (!this.used[i]) continue
      const o = i * 12
      if (this.now < d[o + 7]) continue
      const t = d[o + 7] - d[o + 6]
      this.used[i] = 0; this.count--
      landed.x = d[o] + d[o + 3] * t; landed.z = d[o + 2] + d[o + 5] * t; landed.y = d[o + 1] + d[o + 4] * t - .5 * fall * t * t
      landed.size = d[o + 8]; landed.ml = d[o + 9]; landed.goal = d[o + 10]
      if (landed.goal < 0) this.lay(landed.x, landed.z, landed.size * 2.7)
      land(landed)
    }
  }
  private readonly none = new T.Matrix4().makeScale(0, 0, 0)
  /** Only what is seen has a place in the draw. Nothing at all to do while nothing flies or lies. */
  draw() {
    const { d, m, q, v, s, up, e, now, discs, straw, none } = this
    let a = 0, f = 0, h = 0
    const one = this.air.geometry.getAttribute('tone') as T.InstancedBufferAttribute, two = this.flat.geometry.getAttribute('tone') as T.InstancedBufferAttribute
    for (let i = 0; i < flying; i++) {
      const o = i * 12, t = now - d[o + 6]
      if (!this.used[i] || t < 0) continue
      // Drawn out along its way while it is fast, round again at the top.
      const vy = d[o + 4] - fall * t, speed = Math.hypot(d[o + 3], vy, d[o + 5]), long = 1 + clamp(speed / 22) * .25, k = d[o + 8] * Math.min(1, .45 + t * 5), wob = 1 + .09 * Math.sin(t * 13 + d[o + 11])
      q.setFromUnitVectors(up, v.set(d[o + 3], vy, d[o + 5]).normalize())
      // Every other one is torn off flat, not round, and tumbles. None is ever long and thin: a clod, never a roll.
      const flat = i % 2 === 1
      if (flat) q.multiply(this.turn.setFromAxisAngle(this.side, i + t * (3 + i % 4)))
      one.setX(a, i * .618 % 1)
      this.air.setMatrixAt(a++, m.compose(v.set(d[o] + d[o + 3] * t, d[o + 1] + d[o + 4] * t - .5 * fall * t * t, d[o + 2] + d[o + 5] * t), q, flat ? s.set(k * wob, k * 1.08 / wob, k * .86) : s.set(k / Math.sqrt(long) * wob, k * long, k / Math.sqrt(long) / wob)))
    }
    for (let i = 0; i < lying; i++) {
      const o = i * 6, t = now - discs[o + 4]
      if (t > lies + .5) continue
      // It falls flat and gathers itself; then the grass goes through it.
      const high = squash(t), away = clamp((t - lies) / .32), k = discs[o + 3] * (1 - .35 * away)
      two.setX(f, i * .618 % 1)
      this.flat.setMatrixAt(f++, m.compose(v.set(discs[o], discs[o + 1] - .10 * away, discs[o + 2]), q.setFromAxisAngle(up, discs[o + 5]), s.set(k * Math.min(1.25, 1 / Math.sqrt(high)), Math.max(.004, (.09 + .075 * k) * high * (1 - away)), k * Math.min(1.25, 1 / Math.sqrt(high)))))
    }
    for (let i = 0; i < stalks; i++) {
      const o = i * 9, t = now - straw[o + 6], long = straw[o + 7]
      if (t > long + 2.6 || long <= 0) continue
      const u = Math.min(t, long), g = fall * .62, k = clamp((long + 2.6 - t) * 2)
      e.set(u < long ? u * 7 + i : .1, straw[o + 8] + u * 3, u < long ? u * 5 : 0)
      this.hay.setMatrixAt(h++, m.compose(v.set(straw[o] + straw[o + 3] * u, straw[o + 1] + straw[o + 4] * u - .5 * g * u * u, straw[o + 2] + straw[o + 5] * u), q.setFromEuler(e), s.set(k * 1.6, k * 1.6, k * (.7 + .1 * (i % 7)))))
    }
    if (a) one.needsUpdate = true
    if (f) two.needsUpdate = true
    this.show(this.air, a); this.show(this.flat, f); this.show(this.hay, h)
  }
  private readonly shown = new Map<T.InstancedMesh, number>()
  private show(x: T.InstancedMesh, n: number) {
    const was = this.shown.get(x)
    if (!n && !was) return
    if (!n) x.setMatrixAt(0, this.none)
    this.shown.set(x, n); x.count = Math.max(1, n); x.instanceMatrix.needsUpdate = true
  }
  dispose() { this.root.removeFromParent(); this.paint.dispose(); for (const x of [this.air, this.flat, this.hay]) { x.geometry.dispose(); x.dispose() } }
}
