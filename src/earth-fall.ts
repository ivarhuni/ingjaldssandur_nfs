import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { clodMaterial } from './earth-box'
import type { EarthField } from './earth-field'
import { fastNormals } from './fast-normals'

// Earth on its way down. Every clod carries its litres: it falls, turns, and
// where it lands the ground, a bed or a bucket grows by exactly that much. The
// crumbs round it carry nothing and are only there to be seen.

/** A lump with broken faces, half a metre across at scale .5. */
export function clodGeometry() {
  const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position as T.BufferAttribute, v = new T.Vector3()
  g.deleteAttribute('uv')
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const k = .84 + .20 * Math.sin(v.x * 4.1 + v.z * 2.3) * Math.sin(v.y * 3.7 + 1.1) + .16 * Math.sin(v.z * 5.9 - v.y * 2.1 + .6)
    // A few flat sides, as if it had broken there.
    v.multiplyScalar(k)
    for (const [x, y, z, d] of cuts) { const over = v.x * x + v.y * y + v.z * z - d; if (over > 0) v.set(v.x - x * over, v.y - y * over, v.z - z * over) }
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.deleteAttribute('normal')
  const solid = mergeVertices(g, 1e-3)
  // Half way between broken and round.
  fastNormals(solid)
  return solid
}
const cuts = [[.62, .55, .56, .66], [-.71, .20, .67, .70], [.12, -.94, .32, .68], [-.30, .62, -.72, .69], [.83, -.21, -.51, .72]] as const

/** Something that catches clods before the ground does. True when it took this one. */
export type Catcher = (x: number, y: number, z: number, vx: number, vy: number, vz: number, volume: number, mix: ArrayLike<number>, wet: number) => boolean

const stride = 22
/** x y z vx vy vz | radius volume wet stone | axis x y z, spin, angle, age | mix | look (what clodMaterial calls damp), how flat */
export class EarthFall {
  readonly mesh: T.InstancedMesh
  /** Stones and lumps that have come to rest and lie there until something buries them, digs under them or drives over them. */
  readonly lying: T.InstancedMesh
  private readonly rests: Float32Array
  private lie = 0
  private turn = 0
  readonly catchers: Catcher[] = []
  /** Something heavy met the ground here: for dust and sound. */
  landed?: (x: number, y: number, z: number, volume: number, speed: number, stone: number) => void
  private readonly data: Float32Array
  private count_ = 0
  private readonly kinds: T.InstancedBufferAttribute
  private readonly damp: T.InstancedBufferAttribute
  private seed = 31

  constructor(private readonly field: EarthField, readonly room = 2400) {
    this.data = new Float32Array(room * stride)
    this.mesh = new T.InstancedMesh(clodGeometry(), clodMaterial(), room)
    this.mesh.name = 'Earth | falling'
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.geometry.setAttribute('kinds', this.kinds = new T.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(T.DynamicDrawUsage))
    this.mesh.geometry.setAttribute('damp', this.damp = new T.InstancedBufferAttribute(new Float32Array(room), 1).setUsage(T.DynamicDrawUsage))
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
    const many = Math.round(room / 5)
    this.rests = new Float32Array(many * stride)
    this.lying = new T.InstancedMesh(this.mesh.geometry.clone(), this.mesh.material, many)
    this.lying.name = 'Earth | lying'
    for (const [name, size] of [['kinds', 4], ['damp', 1]] as const) this.lying.geometry.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(many * size), size).setUsage(T.DynamicDrawUsage))
    this.lying.count = 0
    this.lying.frustumCulled = false
    this.lying.castShadow = this.lying.receiveShadow = true
  }
  /** One that rolled there long ago and lies. It carries nothing, as all that lie do. */
  strew(x: number, z: number, radius: number, stone: boolean, mix: ArrayLike<number>, wet: number) {
    if (this.lie >= this.rests.length / stride || !this.field.inside(x, z, .3)) return
    const n = this.count_, d = this.data, r = this.rests, o = this.lie * stride
    if (n >= this.room) return
    this.one(x, 0, z, 0, 0, 0, radius, 0, mix, wet, stone ? 1 : 0)
    this.count_ = n
    for (let k = 0; k < stride; k++) r[o + k] = d[n * stride + k]
    const k = this.field.index(x, z)
    r[o + 1] = this.field.height(x, z) + r[o + 6] * r[o + 21] * .4; r[o + 7] = k < 0 ? 0 : this.field.state[4 * k]
    if (r[o + 21] < .5) { const a = this.toss() * 6.28; r[o + 10] = Math.cos(a); r[o + 11] = 0; r[o + 12] = Math.sin(a); r[o + 14] = (this.toss() - .5) * .5 }
    this.lie++
    this.moved = true
  }
  /** Nothing falls and nothing lies about any more: the place is laid out anew. */
  calm() { this.owed.volume = 0; this.count_ = this.lie = this.mesh.count = this.lying.count = 0 }
  /** A blade or a wheel comes this way: what lies before it hops on ahead. */
  sweep(x: number, z: number, dx: number, dz: number, wide: number, speed: number) {
    const d = this.rests
    for (let i = this.lie - 1; i >= 0; i--) {
      const o = i * stride, a = (d[o] - x) * dx + (d[o + 2] - z) * dz, b = (d[o + 2] - z) * dx - (d[o] - x) * dz
      if (a < -.5 || a > .45 || Math.abs(b) > wide / 2) continue
      this.rise(i, dx * speed * (1.1 + .8 * this.toss()), .7 + .9 * this.toss(), dz * speed * (1.1 + .8 * this.toss()))
    }
  }
  /** One that lay there is in the air again. */
  private rise(i: number, vx: number, vy: number, vz: number) {
    const d = this.rests, o = i * stride
    if (this.count_ < this.room * .8) {
      const n = this.count_++ * stride, to = this.data
      for (let k = 0; k < stride; k++) to[n + k] = d[o + k]
      to[n + 1] += .02; to[n + 3] = vx; to[n + 4] = vy; to[n + 5] = vz; to[n + 7] = 0; to[n + 13] = (this.toss() - .5) * 9; to[n + 15] = 0
    }
    this.take(i)
  }
  private take(i: number) {
    const last = --this.lie * stride, o = i * stride
    if (last !== o) this.rests.copyWithin(o, last, last + stride)
    this.moved = true
  }
  private moved = false
  /** It has stopped, and stays. */
  private rest(from: number, ground: number) {
    const d = this.data, r = d[from + 6], stone = d[from + 9]
    if (r < (stone ? .045 : .07) || this.toss() > (stone ? .8 : .3) || !this.field.inside(d[from], d[from + 2], .3)) return
    const room = this.rests.length / stride
    if (this.lie >= room) this.take(Math.floor(this.toss() * this.lie))
    const o = this.lie++ * stride, to = this.rests
    for (let k = 0; k < stride; k++) to[o + k] = d[from + k]
    // A flat one lies flat.
    if (to[o + 21] < .5) { const a = this.toss() * 6.28; to[o + 10] = Math.cos(a); to[o + 11] = 0; to[o + 12] = Math.sin(a); to[o + 14] = (this.toss() - .5) * .5 }
    to[o + 1] = ground + r * to[o + 21] * .4
    // How hard the ground is under it now: when it becomes harder something has rolled over it.
    const k = this.field.index(to[o], to[o + 2])
    to[o + 7] = k < 0 ? 0 : this.field.state[4 * k]
    this.moved = true
  }
  /** A quarter of what lies about is looked at every frame. */
  private watch() {
    const d = this.rests, { field } = this
    this.turn = this.turn + 1 & 3
    for (let i = this.lie - 1; i >= 0; i--) {
      if ((i & 3) !== this.turn) continue
      const o = i * stride, h = field.height(d[o], d[o + 2]), thick = d[o + 6] * d[o + 21], up = d[o + 1] - h - thick * .4, k = field.index(d[o], d[o + 2])
      if (up < -thick * .8 || k >= 0 && field.state[4 * k] > d[o + 7] + 45) this.take(i)
      else if (up > .06) { if (this.toss() < .5) this.rise(i, 0, .1, 0); else this.take(i) }
      else if (Math.abs(up) > .004) { d[o + 1] -= up; this.moved = true }
    }
    if (!this.moved) return
    this.moved = false
    const { lying } = this, matrices = lying.instanceMatrix.array as Float32Array, kinds = lying.geometry.attributes.kinds as T.InstancedBufferAttribute, damp = lying.geometry.attributes.damp as T.InstancedBufferAttribute
    for (let i = 0; i < this.lie; i++) {
      const o = i * stride
      pose(d, o, matrices, i * 16)
      show(d, o, kinds.array as Float32Array, 4 * i)
      damp.array[i] = d[o + 20]
    }
    lying.count = this.lie
    if (this.lie) for (const [a, w] of [[lying.instanceMatrix, 16], [kinds, 4], [damp, 1]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, this.lie * w); a.needsUpdate = true }
  }
  get count() { return this.count_ }
  /** Cubic metres in the air now. */
  get volume() { let v = this.owed.volume; for (let i = 0; i < this.count_; i++) v += this.data[i * stride + 7]; return v }
  private toss() { this.seed = Math.imul(this.seed, 1664525) + 1013904223 | 0; return (this.seed >>> 8) / 0xffffff }

  private one(x: number, y: number, z: number, vx: number, vy: number, vz: number, radius: number, volume: number, mix: ArrayLike<number>, wet: number, stone: number) {
    if (this.count_ === this.room) {
      // Full: a crumb goes, or this one lands at once.
      if (!volume) return
      this.land(x, z, volume, mix, wet)
      return
    }
    const o = this.count_++ * stride, d = this.data
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz
    d[o + 6] = radius; d[o + 7] = volume; d[o + 8] = wet; d[o + 9] = stone
    const a = this.toss() * 6.28, b = this.toss() * 2 - 1, c = Math.sqrt(1 - b * b)
    d[o + 10] = c * Math.cos(a); d[o + 11] = b; d[o + 12] = c * Math.sin(a); d[o + 13] = (this.toss() - .5) * 16 / (1 + radius * 8); d[o + 14] = this.toss() * 6
    d[o + 15] = 0
    for (let k = 0; k < 4; k++) d[o + 16 + k] = mix[k]
    d[o + 20] = Math.min(1, wet + .4); d[o + 21] = .82
    if (!stone) return
    // No two stones alike: slabs that split off a lava bed, red ones from the old soil between two of them, pale ones, wet ones.
    const lot = this.toss()
    d[o + 20] = (wet > .6 || this.toss() < .28 ? .96 : .10 + .4 * wet) + (lot < .17 ? 2 : lot < .26 ? 4 : 0)
    if (radius > .05 && this.toss() < .15) { d[o + 21] = .22 + .14 * this.toss(); d[o + 6] = Math.min(.36, radius * (1.5 + .8 * this.toss())) } else d[o + 21] = .62 + .34 * this.toss()
  }
  private land(x: number, z: number, volume: number, mix: ArrayLike<number>, wet: number) {
    if (this.field.inside(x, z, .3)) this.field.drop(x, z, volume, mix, wet, .16 + Math.cbrt(volume) * .55)
  }
  /** So much earth lets go here, as a handful of clods and their crumbs. */
  pour(x: number, y: number, z: number, vx: number, vy: number, vz: number, volume: number, mix: ArrayLike<number>, wet: number, spread = .10, crumbs = 1) {
    // Many small spills of one frame go as one clod: there is not room for a thousand of them.
    const { owed } = this, least = this.count_ > this.room * .8 ? .02 : this.count_ > this.room * .5 ? .008 : .0024
    if (owed.volume && (x - owed.x) ** 2 + (z - owed.z) ** 2 > 2) this.settleUp()
    if (volume + owed.volume < least) {
      const share = volume / (volume + owed.volume)
      for (let k = 0; k < 4; k++) owed.mix[k] += (mix[k] - owed.mix[k]) * share
      owed.wet += (wet - owed.wet) * share
      owed.volume += volume; owed.x = x; owed.y = y; owed.z = z; owed.vx = vx; owed.vy = vy; owed.vz = vz
      return
    }
    volume += owed.volume; owed.volume = 0
    // A clod of about two litres; more of them only while there is room.
    const n = Math.max(1, Math.min(5, Math.round(volume / (this.count_ > this.room * .6 ? .012 : .0028))))
    for (let i = 0; i < n; i++) {
      const part = volume / n, stone = this.toss() < mix[3] * .8 + mix[0] * .15 ? 1 : 0, r = Math.min(stone ? .21 : .17, Math.cbrt(part * .24) * (stone ? .55 + 1.35 * this.toss() ** 2.4 : .7 + .6 * this.toss()))
      this.one(x + (this.toss() - .5) * spread * 2, y + (this.toss() - .5) * spread, z + (this.toss() - .5) * spread * 2, vx + (this.toss() - .5) * .7, vy - this.toss() * .5, vz + (this.toss() - .5) * .7, r, part, mix, wet, stone)
    }
    if (crumbs && this.count_ < this.room * .85) for (let i = 0, m = Math.floor(n * 1.6 * crumbs + this.toss()); i < m; i++)
      this.one(x + (this.toss() - .5) * spread * 4, y + (this.toss() - .5) * spread * 2, z + (this.toss() - .5) * spread * 4, vx + (this.toss() - .5) * 1.5, vy + (this.toss() - .6) * 1.2, vz + (this.toss() - .5) * 1.5, .012 + .028 * this.toss() ** 2, 0, mix, wet, 0)
  }
  private readonly owed = { volume: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wet: 0, mix: new Float32Array(4) }
  /** What is left of the small spills goes as well. */
  private settleUp() {
    const { owed: o } = this
    if (!o.volume) return
    this.one(o.x, o.y, o.z, o.vx, o.vy, o.vz, Math.max(.03, Math.cbrt(o.volume * .24)), o.volume, o.mix, o.wet, 0)
    o.volume = 0
  }
  /** Thrown up and out from a place: a hit, a spring, a tooth that lets go. */
  burst(x: number, y: number, z: number, count: number, speed: number, up: number, mix: ArrayLike<number>, wet: number, size = .05) {
    for (let i = 0; i < count; i++) {
      const a = this.toss() * 6.28, s = speed * (.25 + .75 * this.toss())
      this.one(x, y, z, Math.cos(a) * s, up * (.4 + .6 * this.toss()), Math.sin(a) * s, size * (.25 + .75 * this.toss() ** 2), 0, mix, wet, this.toss() < mix[3] ? 1 : 0)
    }
  }

  update(dt: number) {
    this.settleUp()
    const d = this.data, { field, mesh } = this, matrices = mesh.instanceMatrix.array as Float32Array, k4 = this.kinds.array as Float32Array, d1 = this.damp.array as Float32Array
    const drag = Math.exp(-dt * .25)
    for (let i = 0; i < this.count_; i++) {
      const o = i * stride
      d[o + 15] += dt
      d[o + 4] -= 9.81 * dt
      const small = d[o + 7] ? drag : Math.exp(-dt * 1.1)
      d[o + 3] *= small; d[o + 5] *= small
      const x = d[o] += d[o + 3] * dt, y = d[o + 1] += d[o + 4] * dt, z = d[o + 2] += d[o + 5] * dt
      d[o + 14] += d[o + 13] * dt
      const r = d[o + 6], volume = d[o + 7], mix = d.subarray(o + 16, o + 20)
      let gone = d[o + 15] > 9
      if (!gone && volume && d[o + 4] < 0) for (const take of this.catchers) if (take(x, y - r * .5, z, d[o + 3], d[o + 4], d[o + 5], volume, mix, d[o + 8])) { gone = true; break }
      if (!gone) {
        const ground = field.height(x, z)
        if (y - r * d[o + 21] * .7 <= ground) {
          const speed = -d[o + 4]
          if (volume) {
            this.land(x, z, volume, mix, d[o + 8])
            this.landed?.(x, ground, z, volume, speed, d[o + 9])
            d[o + 7] = 0
          }
          // Hops on, a little, and is part of the ground.
          if (speed > 1.1 && r > .02 && d[o + 15] < 6 && this.toss() < (d[o + 9] ? .8 : .35)) {
            d[o + 1] = ground + r * d[o + 21] * .7
            d[o + 4] = speed * (d[o + 9] ? .32 : .16)
            d[o + 3] = d[o + 3] * .5 + (this.toss() - .5) * speed * .3; d[o + 5] = d[o + 5] * .5 + (this.toss() - .5) * speed * .3
            if (!d[o + 9]) d[o + 6] *= .93
          } else { gone = true; this.rest(o, ground) }
        }
      }
      if (gone) {
        const last = --this.count_ * stride
        if (last !== o) d.copyWithin(o, last, last + stride)
        i--
        continue
      }
      pose(d, o, matrices, i * 16)
      show(d, o, k4, 4 * i)
      d1[i] = d[o + 20]
    }
    this.watch()
    mesh.count = this.count_
    if (!this.count_) return
    for (const [a, w] of [[mesh.instanceMatrix, 16], [this.kinds, 4], [this.damp, 1]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count_ * w); a.needsUpdate = true }
  }
}
/** What a clod looks like. A stone is stone all through; what it brings with it is still the earth that was poured. */
function show(d: Float32Array, o: number, to: Float32Array, at: number) {
  const stone = d[o + 9]
  for (let c = 0; c < 4; c++) to[at + c] = stone ? +(c === 3) : d[o + 16 + c]
}
/** Axis and angle, straight into the matrix. */
function pose(d: Float32Array, o: number, to: Float32Array, m: number) {
  const a = d[o + 14], c = Math.cos(a), s = Math.sin(a), t = 1 - c, ax = d[o + 10], ay = d[o + 11], az = d[o + 12], r = d[o + 6], e = r * d[o + 21], f = r * (.68 + .3 * Math.abs(ax))
  to[m] = (t * ax * ax + c) * r; to[m + 1] = (t * ax * ay + s * az) * r; to[m + 2] = (t * ax * az - s * ay) * r; to[m + 3] = 0
  to[m + 4] = (t * ax * ay - s * az) * e; to[m + 5] = (t * ay * ay + c) * e; to[m + 6] = (t * ay * az + s * ax) * e; to[m + 7] = 0
  to[m + 8] = (t * ax * az + s * ay) * f; to[m + 9] = (t * ay * az - s * ax) * f; to[m + 10] = (t * az * az + c) * f; to[m + 11] = 0
  to[m + 12] = d[o]; to[m + 13] = d[o + 1]; to[m + 14] = d[o + 2]; to[m + 15] = 1
}
