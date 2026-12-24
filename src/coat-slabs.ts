import * as T from 'three'
import { fastNormals } from './fast-normals'

// Moss does not come off a roof in crumbs. It lets go in cushions as large as a cat,
// slides, tips over the gutter and lies in the grass with its brown side up.
const cap = 96
interface Slab { live: boolean, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, tall: number, spin: number, ax: number, az: number, turn: number, wx: number, wz: number, state: 0 | 1 | 2 }
/** What lies under a place: how high, and the way down when it is a roof. */
export type Under = (x: number, z: number, out: { y: number, sx: number, sz: number, roof: boolean }) => void

export class Slabs {
  readonly mesh: T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>
  private readonly all: Slab[] = Array.from({ length: cap }, () => ({ live: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, tall: 1, spin: 0, ax: 0, az: 0, turn: 0, wx: 0, wz: 0, state: 0 }))
  private next = 0
  private awake = false
  private readonly u = { y: 0, sx: 0, sz: 0, roof: false }
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly e = new T.Euler()
  private readonly p = new T.Vector3()
  private readonly s = new T.Vector3()
  count = 0
  /** Seconds until the next one is heard, and how many were. */
  private hush = 0
  private heard = 0
  /** thud: one has landed there, so heavy, and whether it is heard: every one or two or three seconds, never at an even beat. */
  constructor(private readonly under: Under, private readonly thud: (x: number, y: number, z: number, size: number, heard: boolean) => void) {
    const g = new T.IcosahedronGeometry(.5, 3), p = g.attributes.position, c = new Float32Array(3 * p.count), top = new T.Color(0x7d9a35), dark = new T.Color(0x2c3a10), soil = new T.Color(0x35261a), k = new T.Color()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), lumps = .10 * Math.sin(x * 15 + z * 4) * Math.sin(z * 13 - x * 5) + .06 * Math.sin(x * 29 + 1) * Math.sin(z * 31), edge = 1 + .16 * Math.sin(Math.atan2(z, x) * 5 + 1) + .09 * Math.sin(Math.atan2(z, x) * 11)
      p.setXYZ(i, x * edge, y > 0 ? y * .52 + lumps * y * 2 : y * .16, z * edge)
      if (y < .04) k.copy(soil).multiplyScalar(.8 + .5 * Math.abs(Math.sin(x * 40) * Math.sin(z * 37))); else k.copy(dark).lerp(top, T.MathUtils.clamp(.25 + lumps * 4 + y, 0, 1))
      k.toArray(c, 3 * i)
    }
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    fastNormals(g)
    this.mesh = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), cap)
    this.mesh.name = 'Moss that came off'
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.m.makeScale(0, 0, 0)
    for (let i = 0; i < cap; i++) this.mesh.setMatrixAt(i, this.m)
  }
  drop(x: number, y: number, z: number, size: number, vx = 0, vy = 0, vz = 0) {
    const s = this.all[this.next]
    this.next = (this.next + 1) % cap
    const r = () => Math.random() * 2 - 1
    Object.assign(s, { live: true, x, y, z, vx, vy, vz, size: size * (.85 + .3 * Math.random()), tall: .7 + .5 * Math.random(), spin: r() * 1.4, turn: r() * 3, ax: 0, az: 0, wx: 0, wz: 0, state: 0 })
    this.awake = true; this.count++
  }
  update(dt: number) {
    this.hush -= dt
    if (!this.awake || !dt) return
    const { u, m, q, e, p, s: k } = this
    this.awake = false
    this.all.forEach((s, i) => {
      if (!s.live || s.state === 2) return
      this.awake = true
      this.under(s.x, s.z, u)
      const on = s.y <= u.y + .05
      if (on && u.roof) {
        // It lets go slowly and then all at once.
        const f = 3.4 * dt
        s.vx += u.sx * f; s.vz += u.sz * f; s.vx *= 1 - .22 * dt; s.vz *= 1 - .22 * dt
        s.x += s.vx * dt; s.z += s.vz * dt
        this.under(s.x, s.z, u)
        if (u.roof) { s.y = u.y; const slope = Math.hypot(u.sx, u.sz); s.ax = u.sz * .33 / (slope || 1) * 1; s.az = -u.sx * .33 / (slope || 1); s.vy = 0 } else { s.vy = -.4; s.wx = 2.2 * u.sz + s.vz * 1.1; s.wz = -s.vx * 1.1; s.state = 1 }
        s.turn += s.spin * dt * .4
      } else if (!on) {
        s.state = 1
        s.vy -= 9.81 * dt
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt
        s.ax += (s.wx || s.vz) * dt * 1.4; s.az += (s.wz || -s.vx) * dt * 1.4
      } else {
        // On the ground: either side up, and it stays.
        const over = Math.cos(s.ax) * Math.cos(s.az) < 0
        s.ax = (over ? Math.PI : 0) + (Math.random() - .5) * .25; s.az = (Math.random() - .5) * .25
        s.y = u.y + (over ? .20 * s.size * s.tall : .03)
        s.state = 2
        const loud = this.hush <= 0 && s.size > .3
        if (loud) this.hush = 1 + 1.9 * (++this.heard * .618034 % 1)
        this.thud(s.x, u.y, s.z, s.size, loud)
      }
      e.set(s.ax, s.turn, s.az)
      m.compose(p.set(s.x, s.y, s.z), q.setFromEuler(e), k.set(s.size, s.size * s.tall, s.size))
      this.mesh.setMatrixAt(i, m)
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose() }
}
