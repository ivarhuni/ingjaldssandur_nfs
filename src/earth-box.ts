import * as T from 'three'
import { dressMatter } from './earth-look'
import { clodGeometry } from './earth-fall'
import type { Scoop } from './earth-field'

// Earth in something that is carried: a bucket, a lorry's bed, a barrow. A small
// field of its own on the floor of the box, with walls round it. Which way is
// down follows from how the box stands and from how it is swung, so the load
// heaps, leans, slides to the tail when the bed goes up and runs over the lip
// when the arm is thrown about. What leaves is handed to `spill`, litre for litre.

export interface BoxPlan {
  /** Across (x), and from the back wall (z = 0) to the lip (z = long), metres. */
  wide: number, long: number, nx: number, nz: number
  /** Height of the floor, of the side walls along it, of the back and of the lip. */
  floor(z: number, x: number): number, side(z: number): number, back: number, lip: number
  /** Stones that lie in the load. */
  stones?: number, clods?: number
}
export type Spill = (x: number, y: number, z: number, vx: number, vy: number, vz: number, volume: number, mix: ArrayLike<number>, wet: number) => void

const local = new T.Vector3(), turn = new T.Quaternion(), at = new T.Vector3(), before = new T.Vector3(), size = new T.Vector3(), out = new T.Vector3()
const lift = new T.Matrix4(), spin = new T.Quaternion(), big = new T.Vector3()

export class EarthBox {
  readonly root = new T.Group()
  readonly thick: Float32Array
  private readonly floor: Float32Array
  private readonly mix: Float32Array
  private readonly moist: Float32Array
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private readonly lumps: T.InstancedMesh
  private readonly lots: { i: number, j: number, r: number, q: T.Quaternion, sink: number, flat: number, look: number }[] = []
  private readonly was = new T.Vector3()
  private readonly speed = new T.Vector3()
  private readonly pull = new T.Vector3()
  private fresh = true
  /** Moves of the last step, 0 when the load lies still. */
  stir = 0
  private stale = true

  constructor(readonly plan: BoxPlan) {
    const { nx, nz, wide, long } = plan, n = nx * nz
    this.root.name = 'Load'
    this.thick = new Float32Array(n)
    this.floor = new Float32Array(n)
    this.mix = new Float32Array(n * 4)
    this.moist = new Float32Array(n)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) this.floor[j * nx + i] = plan.floor((j + .5) * long / nz, (i + .5) * wide / nx - wide / 2)
    const g = new T.BufferGeometry(), corners = (nx + 1) * (nz + 1), index: number[] = []
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(corners * 3), 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(corners * 3), 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('kinds', new T.BufferAttribute(new Float32Array(corners * 4), 4).setUsage(T.DynamicDrawUsage))
    g.setAttribute('damp', new T.BufferAttribute(new Float32Array(corners), 1).setUsage(T.DynamicDrawUsage))
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; index.push(a, c, b, b, c, d) }
    g.setIndex(index)
    const material = dressMatter(new T.MeshStandardMaterial({ roughness: 1, metalness: 0, side: T.DoubleSide }), 'load', {
      head: 'attribute vec4 kinds; attribute float damp; varying vec4 vKinds; varying float vDamp;', vertex: 'vKinds = kinds; vDamp = damp;', pars: 'varying vec4 vKinds; varying float vDamp;',
      code: 'vec4 k = vKinds/max(dot(vKinds,vec4(1.)),.01); g = earthSurface(k,0.,0.,vDamp,at,up,dx,dy,up);' })
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = 'Load | earth'
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
    const count = (plan.stones ?? 10) + (plan.clods ?? 26)
    this.lumps = new T.InstancedMesh(clodGeometry(), clodMaterial(), count)
    this.lumps.name = 'Load | clods and stones'
    this.lumps.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.lumps.geometry = this.lumps.geometry.clone()
    this.lumps.geometry.setAttribute('kinds', new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage))
    this.lumps.geometry.setAttribute('damp', new T.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(T.DynamicDrawUsage))
    this.lumps.frustumCulled = false
    this.lumps.castShadow = this.lumps.receiveShadow = true
    let seed = 77
    const toss = () => { seed = Math.imul(seed, 1664525) + 1013904223 | 0; return (seed >>> 8) / 0xffffff }
    for (let k = 0; k < count; k++) {
      const stone = k < (plan.stones ?? 10)
      // Every seventh a slab, every sixth red, some pale, some wet: the same family as those that fall (earth-fall.ts).
      const slab = stone && toss() < .15, lot = toss()
      this.lots.push({ i: Math.floor(toss() * nx), j: Math.floor(toss() * nz), r: (stone ? .050 + .105 * toss() ** 2 : .025 + .055 * toss()) * Math.min(1.7, Math.max(1, wide / 1.4)) * (slab ? 1.6 : 1), sink: .1 + .5 * toss(),
        flat: slab ? .28 : stone ? .62 + .34 * toss() : .8, look: stone ? (toss() < .28 ? .96 : .2) + (lot < .17 ? 2 : lot < .26 ? 4 : 0) : .7,
        q: new T.Quaternion().setFromEuler(slab ? new T.Euler(toss() * .7 - .35, toss() * 6, toss() * .7 - .35, 'YXZ') : new T.Euler(toss() * 6, toss() * 6, toss() * 6)) })
    }
    this.root.add(this.mesh, this.lumps)
    this.shape()
  }

  get volume() { let v = 0; for (const t of this.thick) v += t; return v * this.plan.wide * this.plan.long / (this.plan.nx * this.plan.nz) }
  /** What is in it, all mixed. */
  taste(into: Scoop) {
    into.volume = 0; into.mix.fill(0); into.wet = 0
    const cell = this.plan.wide * this.plan.long / (this.plan.nx * this.plan.nz)
    for (let k = 0; k < this.thick.length; k++) {
      const v = this.thick[k] * cell
      if (v < 1e-7) continue
      into.volume += v
      for (let c = 0; c < 4; c++) into.mix[c] += this.mix[4 * k + c] * v
      into.wet += this.moist[k] * v
    }
    if (into.volume > 0) { for (let c = 0; c < 4; c++) into.mix[c] /= into.volume; into.wet /= into.volume }
    return into
  }
  private lay(k: number, metres: number, mix: ArrayLike<number>, wet: number) {
    const share = metres / (metres + Math.min(this.thick[k], .12) + 1e-5)
    for (let c = 0; c < 4; c++) this.mix[4 * k + c] += (mix[c] - this.mix[4 * k + c]) * share
    this.moist[k] += (wet - this.moist[k]) * share
    this.thick[k] += metres
    this.stale = true
  }
  /** Earth comes in at a place on the floor, in the box's own metres. False when that is outside. */
  fill(x: number, z: number, volume: number, mix: ArrayLike<number>, wet: number, spread = .16) {
    const { nx, nz, wide, long } = this.plan
    if (Math.abs(x) > wide / 2 || z < 0 || z > long || !(volume > 0)) return false
    const dx = wide / nx, dz = long / nz, u = (x + wide / 2) / dx - .5, v = z / dz - .5, rx = Math.max(.75, spread / dx), rz = Math.max(.75, spread / dz)
    let sum = 0
    for (let pass = 0; pass < 2; pass++) for (let j = Math.max(0, Math.ceil(v - rz)); j <= Math.min(nz - 1, v + rz); j++) for (let i = Math.max(0, Math.ceil(u - rx)); i <= Math.min(nx - 1, u + rx); i++) {
      const w = Math.max(.02, 1 - ((i - u) / rx) ** 2 - ((j - v) / rz) ** 2)
      if (!pass) sum += w
      else this.lay(j * nx + i, volume * w / (sum * dx * dz), mix, wet)
    }
    if (!sum) this.lay(Math.min(nz - 1, Math.max(0, Math.round(v))) * nx + Math.min(nx - 1, Math.max(0, Math.round(u))), volume / (dx * dz), mix, wet)
    return true
  }
  empty() { this.thick.fill(0); this.stale = true }
  /** Runs out below a gate that is a little open, until so much is left: the front end empties first. */
  drain(volume: number) {
    const { nx, nz } = this.plan, now = this.volume
    if (!(now > volume)) return
    const lost = 1 - volume / now
    for (let k = 0; k < this.thick.length; k++) this.thick[k] *= Math.max(0, 1 - lost * (1.6 - 1.2 * (Math.floor(k / nx) + .5) / nz))
    this.stale = true
  }

  /** How far the heap stands over the lip and the walls in its middle. */
  get top() { let top = 0; for (let k = 0; k < this.thick.length; k++) if (this.thick[k] > .002) top = Math.max(top, this.floor[k] + this.thick[k]); return top }

  /** Runs what is too steep for how the box stands now. Call after the machine has moved. */
  step(dt: number, spill: Spill, loosen = 0) {
    if (!(dt > 0)) return
    const { root, plan } = this, { nx, nz, wide, long } = plan
    root.updateWorldMatrix(true, false)
    root.matrixWorld.decompose(at, turn, size)
    if (this.fresh) { this.was.copy(at); this.fresh = false }
    before.copy(at).sub(this.was).divideScalar(dt)
    // How it is thrown about, as a pull on the load. Smoothed: a load is heavy.
    out.copy(before).sub(this.speed).divideScalar(dt).clampLength(0, 14)
    this.pull.lerp(out, 1 - Math.exp(-dt * 9))
    this.speed.copy(before)
    this.was.copy(at)
    turn.invert()
    // Up, as the load feels it.
    local.set(this.pull.x * .45, 9.81 + Math.max(-6, this.pull.y * .5), this.pull.z * .45).normalize().applyQuaternion(turn)
    const { x: ux, y: uy, z: uz } = local, { thick, floor } = this, dx = wide / nx, dz = long / nz, hold = .62 - .45 * loosen
    turn.invert()
    const speed = this.speed
    let stir = 0
    const leave = (k: number, metres: number, x: number, y: number, z: number, push: number) => {
      thick[k] -= metres
      stir += metres
      this.stale = true
      local.set(x, y, z).applyQuaternion(turn).multiplyScalar(size.x).add(at)
      const vx = speed.x + (this.toss() - .5) * .5, vz = speed.z + (this.toss() - .5) * .5
      out.set(0, 0, push).applyQuaternion(turn)
      spill(local.x, local.y, local.z, vx + out.x, speed.y * .6 + Math.min(0, out.y) - .3, vz + out.z, metres * dx * dz * size.x ** 3, this.mix.subarray(4 * k, 4 * k + 4), this.moist[k])
    }
    for (let round = 0; round < 4; round++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      if (thick[k] < 1e-4) continue
      const x = (i + .5) * dx - wide / 2, z = (j + .5) * dz, top = floor[k] + thick[k]
      if (uy < .12) {
        // Turned over: all of it falls out.
        leave(k, Math.min(thick[k], .02 + thick[k] * .16), x, top, z, 0)
        continue
      }
      const own = top * uy + x * ux + z * uz
      let low = -1, drop = 0, edge = 0
      for (let d = 0; d < 4; d++) {
        const a = i + (d === 0 ? 1 : d === 1 ? -1 : 0), b = j + (d === 2 ? 1 : d === 3 ? -1 : 0), run = d < 2 ? dx : dz
        let to: number, wall = 0
        if (a < 0 || a >= nx) { to = Math.max(plan.side(z), floor[k]) * uy + (x + (a < 0 ? -dx : dx) * .5) * ux + z * uz; wall = 1 }
        else if (b >= nz) { to = Math.max(plan.lip, 0) * uy + x * ux + long * uz; wall = 2 }
        else if (b < 0) { to = plan.back * uy + x * ux; wall = 3 }
        else {
          const m = b * nx + a
          to = (floor[m] + thick[m]) * uy + (x + (a - i) * dx) * ux + (z + (b - j) * dz) * uz
        }
        const fall = own - to - hold * run * (wall ? .45 : 1)
        if (fall > drop) { drop = fall; low = wall ? -2 - d : (j + (d === 2 ? 1 : d === 3 ? -1 : 0)) * nx + a; edge = wall }
      }
      if (low === -1 || drop < .0015) continue
      // What is poured on one place does not stand there as a tower.
      const metres = Math.min(thick[k], drop * .36 / Math.max(.3, uy), Math.max(.09, drop * .2))
      if (metres < 4e-4) continue
      if (low >= 0) {
        thick[k] -= metres
        stir += metres
        this.lay(low, metres, this.mix.subarray(4 * k, 4 * k + 4), this.moist[k])
      } else {
        const d = -2 - low
        leave(k, metres, edge === 1 ? x + (d === 0 ? .5 : -.5) * dx * 1.3 : x, edge === 2 ? plan.lip + .03 : edge === 3 ? plan.back : plan.side(z) + .02, edge === 2 ? long + .03 : edge === 3 ? -.03 : z, edge === 2 ? .5 : 0)
      }
    }
    this.stir = stir
    if (this.stale) this.shape()
  }
  private seed = 5
  private toss() { this.seed = Math.imul(this.seed, 1664525) + 1013904223 | 0; return (this.seed >>> 8) / 0xffffff }

  /** The picture of it. */
  shape() {
    this.stale = false
    const { plan: { nx, nz, wide, long }, thick, floor } = this, { position, normal, kinds, damp } = this.mesh.geometry.attributes as Record<string, T.BufferAttribute>
    const p = position.array as Float32Array, q = normal.array as Float32Array, w = kinds.array as Float32Array, m = damp.array as Float32Array, row = nx + 1
    let any = false
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      let y = 0, count = 0, load = 0, wet = 0, a = 0, b = 0, c = 0, d = 0
      for (let t = 0; t < 4; t++) {
        const ci = i - (t & 1), cj = j - (t >> 1)
        if (ci < 0 || cj < 0 || ci >= nx || cj >= nz) continue
        const k = cj * nx + ci, s = thick[k] + 1e-4
        y += floor[k] + (thick[k] > .004 ? thick[k] : -.03); count++
        load += s; wet += this.moist[k] * s
        a += this.mix[4 * k] * s; b += this.mix[4 * k + 1] * s; c += this.mix[4 * k + 2] * s; d += this.mix[4 * k + 3] * s
        if (thick[k] > .004) any = true
      }
      const n = j * row + i, lump = load / count > .03 ? (Math.sin(i * 12.9898 + j * 78.233) * 43758.5453 % 1) * .035 : 0
      p[3 * n] = i * wide / nx - wide / 2; p[3 * n + 1] = y / count + lump; p[3 * n + 2] = j * long / nz
      w[4 * n] = a / load; w[4 * n + 1] = b / load; w[4 * n + 2] = c / load; w[4 * n + 3] = d / load
      m[n] = Math.min(1, wet / load + .45)
    }
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const l = p[3 * (j * row + Math.max(0, i - 1)) + 1], r = p[3 * (j * row + Math.min(nx, i + 1)) + 1], u = p[3 * (Math.max(0, j - 1) * row + i) + 1], v = p[3 * (Math.min(nz, j + 1) * row + i) + 1]
      const x = (l - r) / (2 * wide / nx), z = (u - v) / (2 * long / nz), s = 1 / Math.hypot(x, 1, z), n = 3 * (j * row + i)
      q[n] = x * s; q[n + 1] = s; q[n + 2] = z * s
    }
    position.needsUpdate = normal.needsUpdate = kinds.needsUpdate = damp.needsUpdate = true
    this.mesh.visible = any
    const { lumps, lots } = this, k4 = lumps.geometry.attributes.kinds as T.InstancedBufferAttribute, d1 = lumps.geometry.attributes.damp as T.InstancedBufferAttribute
    let count = 0
    const stones = this.plan.stones ?? 10
    for (let s = 0; s < lots.length; s++) {
      const { i, j, r, q: way, sink, flat, look } = lots[s], k = j * nx + i, t = thick[k]
      if (t < r * 1.1) continue
      const lies = floor[k] + t + r * Math.min(1, flat * 1.4) * (.55 - sink)
      lift.compose(at.set((i + .5) * wide / nx - wide / 2, lies, (j + .5) * long / nz), spin.copy(way), big.set(r, r * flat, r * .85))
      lumps.setMatrixAt(count, lift)
      if (s < stones) k4.setXYZW(count, 0, 0, 0, 1)
      else k4.setXYZW(count, this.mix[4 * k], this.mix[4 * k + 1], this.mix[4 * k + 2], this.mix[4 * k + 3])
      d1.setX(count++, look)
    }
    lumps.count = count
    lumps.instanceMatrix.needsUpdate = k4.needsUpdate = d1.needsUpdate = true
  }
}

let clods: T.MeshStandardMaterial | undefined
/** One material for every clod: in the air, in a bucket, on the ground. A stage disposes it with its field; it is then made again. */
export function clodMaterial() {
  if (clods) return clods
  const m = clods = dressMatter(new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }), 'clod', {
    head: 'attribute vec4 kinds; attribute float damp; flat varying vec4 vKinds; flat varying float vDamp;', vertex: 'vKinds = kinds; vDamp = damp;', pars: 'flat varying vec4 vKinds; flat varying float vDamp;',
    rest: 'position*length(instanceMatrix[0].xyz) + fract(float(gl_InstanceID)*vec3(.754877,.569840,.438579))*7.',
    // damp also says what sort of stone it is: 2 more is red, 4 more is pale.
    code: `vec4 k = vKinds/max(dot(vKinds,vec4(1.)),.01); float sort = floor(vDamp*.5 + .01);
      g = earthSurface(k,.55,0.,vDamp - 2.*sort,at*1.6,up,dx*1.6,dy*1.6,up); g.colour *= .86 + .34*earthToss(floor(at.xz*.5));
      if (sort > .5) { float v = earthGrey(g.colour); g.colour = sort < 1.5 ? v*vec3(2.15,.98,.70) : v*vec3(1.95,1.82,1.58); }` })
  m.addEventListener('dispose', () => { if (clods === m) clods = undefined })
  return m
}
