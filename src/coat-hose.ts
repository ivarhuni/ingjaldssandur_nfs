import * as T from 'three'

// A hose that lies on the ground and comes along: a chain of knots that keep their
// distance. Its end lies on the ground or hangs from a hand.
const knots = 44, round = 7, fine = 4, rings = (knots - 1) * fine + 1
export class Hose {
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private readonly p = new Float32Array(3 * knots)
  private readonly was = new Float32Array(3 * knots)
  private gap: number
  private readonly n = new T.Vector3()
  private readonly b = new T.Vector3()
  private readonly t = new T.Vector3()
  private readonly m = new Float64Array(6)
  private fresh = true
  constructor(length: number, private readonly ground: (x: number, z: number) => number, colour = 0xffb01c, private readonly thick = .017) {
    this.gap = length / (knots - 1)
    const g = new T.BufferGeometry(), index: number[] = [], c = new T.Color(colour), d = new T.Color(0x14181d), colours: number[] = []
    for (let i = 0; i < rings; i++) for (let k = 0; k < round; k++) {
      const q = k === 0 ? d : c
      colours.push(q.r, q.g, q.b)
      if (i) { const a = i * round + k, b = i * round + (k + 1) % round; index.push(a - round, a, b - round, b - round, a, b) }
    }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * rings * round), 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(3 * rings * round), 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
    g.setIndex(index)
    this.mesh = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .5 }))
    this.mesh.name = 'Hose'
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
  }
  /** So many metres of it are off the reel. */
  reel(metres: number) { this.gap = metres / (knots - 1) }
  /** from: the tap. to: where its other end is held or lies. */
  step(dt: number, from: T.Vector3, to: T.Vector3) {
    const { p, was, gap, t } = this, last = 3 * (knots - 1)
    // Whoever holds it stands somewhere else all at once: it is laid down anew and hangs still from the first picture on.
    const laid = this.fresh || Math.hypot(to.x - p[last], to.y - p[last + 1], to.z - p[last + 2]) > 1.5
    if (laid) {
      for (let i = 0; i < knots; i++) { const k = i / (knots - 1), x = from.x + (to.x - from.x) * k + Math.sin(k * 9) * .9 * k * (1 - k) * 4, z = from.z + (to.z - from.z) * k + Math.cos(k * 7) * .8 * k * (1 - k) * 4; p.set([x, this.ground(x, z) + .03, z], 3 * i) }
      was.set(p)
      this.fresh = false
    }
    const steps = laid ? 60 : Math.max(1, Math.min(4, Math.round(dt * 120))), h = laid ? .05 : dt / steps
    for (let s = 0; s < steps && h > 0; s++) {
      for (let i = 1; i < knots; i++) {
        const o = 3 * i, floor = this.ground(p[o], p[o + 2]) + this.thick, lies = p[o + 1] <= floor + .012
        const hold = laid ? 0 : lies ? .80 : .985
        for (let q = 0; q < 3; q++) { const v = (p[o + q] - was[o + q]) * (q === 1 ? laid ? 0 : .985 : hold); was[o + q] = p[o + q]; p[o + q] += v - (q === 1 ? 9.81 * h * h : 0) }
        if (p[o + 1] < floor) { p[o + 1] = floor; was[o + 1] = floor }
      }
      for (let pass = 0; pass < 14; pass++) {
        p[0] = from.x; p[1] = from.y; p[2] = from.z
        p[last] = to.x; p[last + 1] = to.y; p[last + 2] = to.z
        for (let i = 0; i < knots - 1; i++) {
          const a = 3 * i, b = a + 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], long = Math.hypot(x, y, z) || 1e-6
          if (long <= gap) continue
          const k = (long - gap) / long, wa = i ? .5 : 0, wb = i === knots - 2 ? 0 : 1 - wa, sum = wa + wb || 1
          p[a] += x * k * wa / sum; p[a + 1] += y * k * wa / sum; p[a + 2] += z * k * wa / sum
          p[b] -= x * k * wb / sum; p[b + 1] -= y * k * wb / sum; p[b + 2] -= z * k * wb / sum
        }
      }
    }
    if (laid) was.set(p)
    // ---- the skin
    const at = this.mesh.geometry.attributes.position as T.BufferAttribute, nm = this.mesh.geometry.attributes.normal as T.BufferAttribute, { n, b } = this
    n.set(0, 1, 0)
    for (let i = 0; i < rings; i++) {
      // A soft curve through the knots.
      const j = Math.min(knots - 2, Math.floor(i / fine)), u = i / fine - j, a = 3 * Math.max(0, j - 1), o0 = 3 * j, o1 = o0 + 3, c = 3 * Math.min(knots - 1, j + 2), { m } = this
      for (let q = 0; q < 3; q++) {
        const p0 = p[a + q], p1 = p[o0 + q], p2 = p[o1 + q], p3 = p[c + q], e = p2 - p0, f = 2 * p0 - 5 * p1 + 4 * p2 - p3, g = 3 * p1 - p0 - 3 * p2 + p3
        m[q] = p1 + .5 * u * (e + u * (f + u * g)); m[3 + q] = .5 * (e + u * (2 * f + 3 * u * g))
      }
      t.set(m[3], m[4], m[5]); if (t.lengthSq() < 1e-10) t.set(1, 0, 0)
      t.normalize()
      n.addScaledVector(t, -n.dot(t))
      if (n.lengthSq() < 1e-6) n.set(1, 0, 0)
      n.normalize(); b.crossVectors(t, n)
      for (let k = 0; k < round; k++) {
        const g = k / round * Math.PI * 2, x = Math.cos(g), y = Math.sin(g), o = i * round + k
        const nx = n.x * x + b.x * y, ny = n.y * x + b.y * y, nz = n.z * x + b.z * y
        nm.setXYZ(o, nx, ny, nz)
        at.setXYZ(o, m[0] + nx * this.thick, m[1] + ny * this.thick, m[2] + nz * this.thick)
      }
    }
    at.needsUpdate = nm.needsUpdate = true
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
