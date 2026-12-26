import * as T from 'three'
import { clodMaterial } from './earth-box'
import { clodGeometry } from './earth-fall'
import { earthOrder } from './earth-ground'
import type { EarthWater } from './earth-water'

// Clods of peat that a brook brings along when it breaks through: they come out
// of the pipe with the water, fall with it, float low in it, turn as it turns,
// and stay lying where it becomes too shallow for them.

const stride = 12
/** x y z vx vy vz | radius, spin, angle, axis (radians round), age, how: 0 in the pipe, 1 falls, 2 swims, 3 lies */
export class Flotsam {
  readonly mesh: T.InstancedMesh
  private readonly d: Float32Array
  private count = 0
  private owed = 0
  private seed = 5
  private readonly m = new T.Matrix4(); private readonly q = new T.Quaternion(); private readonly p = new T.Vector3(); private readonly s = new T.Vector3(); private readonly a = new T.Vector3()
  private readonly way = { x: 0, z: 0 }
  constructor(private readonly water: EarthWater, private readonly ground: (x: number, z: number) => number, readonly room = 44) {
    this.d = new Float32Array(room * stride)
    const g = clodGeometry(), kinds = new Float32Array(room * 4), damp = new Float32Array(room).fill(.9)
    for (let i = 0; i < room; i++) kinds[4 * i + 1] = 1
    g.setAttribute('kinds', new T.InstancedBufferAttribute(kinds, 4)); g.setAttribute('damp', new T.InstancedBufferAttribute(damp, 1))
    this.mesh = new T.InstancedMesh(g, clodMaterial(), room)
    this.mesh.name = 'Water | clods of peat'
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = earthOrder.above
    this.mesh.castShadow = this.mesh.receiveShadow = true
  }
  private toss() { this.seed = Math.imul(this.seed, 1664525) + 1013904223 | 0; return (this.seed >>> 8) / 0xffffff }
  get many() { return this.count }
  clear() { this.count = this.owed = 0; this.mesh.count = 0 }
  /** So many a second come along the pipe, whose mouth is here, whose water stands so high there and runs so fast. */
  bring(dt: number, rate: number, mouth: T.Vector3, level: number, half: number, vx: number, vz: number) {
    for (this.owed += dt * rate; this.owed >= 1; this.owed--) {
      if (this.count >= this.room) return
      const o = this.count++ * stride, { d } = this, r = .022 + .062 * this.toss() ** 1.7, side = (this.toss() - .5) * 2 * Math.max(0, half - r), pace = Math.hypot(vx, vz) || 1, back = 1.6
      d[o] = mouth.x - vx / pace * back - vz / pace * side; d[o + 1] = level; d[o + 2] = mouth.z - vz / pace * back + vx / pace * side
      d[o + 3] = vx; d[o + 4] = 0; d[o + 5] = vz
      d[o + 6] = r; d[o + 7] = (this.toss() - .5) * 7; d[o + 8] = this.toss() * 6.28; d[o + 9] = this.toss() * 6.28; d[o + 10] = -back / pace; d[o + 11] = 0
    }
  }
  update(dt: number) {
    const { d, water, way } = this
    for (let i = this.count - 1; i >= 0 && dt > 0; i--) {
      const o = i * stride, r = d[o + 6]
      let how = d[o + 11]
      d[o + 10] += dt
      if (how === 0) { if (d[o + 10] >= 0) how = 1 }
      if (how === 1) d[o + 4] -= 9.81 * dt
      if (how < 3) { d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; d[o + 8] += d[o + 7] * dt }
      if (how) {
        const level = water.level(d[o], d[o + 2]), low = this.ground(d[o], d[o + 2]), deep = level - low
        if (how === 1 && d[o + 1] < Math.max(level, low)) how = 2
        else if (how === 2) {
          // It swims with half of it under water, and slows down before it touches.
          if (deep < r * .55) { how = 3; d[o + 1] = low + r * .35 } else {
            water.current(d[o], d[o + 2], way)
            const k = 1 - Math.exp(-dt * 3.2), sway = .16 * Math.sin(d[o + 10] * 3.1 + r * 200)
            d[o + 3] += (way.x * .92 + sway - d[o + 3]) * k; d[o + 5] += (way.z * .92 - sway - d[o + 5]) * k
            d[o + 4] += ((level - .12 * r - d[o + 1]) * 60 - d[o + 4] * 9) * Math.min(dt, .04)
            d[o + 7] *= Math.exp(-dt * .5)
          }
        } else if (how === 3) { if (deep > r * .9) { how = 2; d[o + 3] = d[o + 4] = d[o + 5] = 0 } else d[o + 1] = low + r * .35 }
        if (water.cellAt(d[o], d[o + 2]) < 0) { const last = --this.count * stride; if (last !== o) d.copyWithin(o, last, last + stride); continue }
      }
      d[o + 11] = how
    }
    const { mesh, m, q, p, s, a } = this
    for (let i = 0; i < this.count; i++) {
      const o = i * stride, r = d[o + 6]
      mesh.setMatrixAt(i, m.compose(p.set(d[o], d[o + 1], d[o + 2]), q.setFromAxisAngle(a.set(Math.cos(d[o + 9]), d[o + 11] > 1 ? 2.5 : .3, Math.sin(d[o + 9])).normalize(), d[o + 8]), s.set(r * 1.15, r * .72, r)))
    }
    mesh.count = this.count
    mesh.instanceMatrix.needsUpdate = true
  }
}
