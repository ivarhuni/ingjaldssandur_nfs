import * as T from 'three'

// Small tools for building a machine out of real parts: tubes, bent sheets with
// a thickness, turned pieces, castings. Every corner carries its own colour, how
// rough and how metallic it is, and which of a team's two colours it takes, so a
// whole part of a bike is one draw however many materials it has. bakeShade then
// works out how much sky each corner sees between all the others.

export type V = readonly [number, number, number]
export interface Look { colour: number, rough: number, metal: number, /** 1 the first team colour, 2 the second. */ team?: 0 | 1 | 2 }
/** Where a corner stands on the sheet of prints: across, up, and which row of prints. */
export type Print = (u: number, v: number) => readonly [across: number, up: number, row?: number]
export const look = (colour: number, rough: number, metal = 0, team: 0 | 1 | 2 = 0): Look => ({ colour, rough, metal, team })
const tau = 2 * Math.PI
const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), tint = new T.Color()

export class Solid {
  readonly position: number[] = []
  readonly normal: number[] = []
  readonly colour: number[] = []
  readonly finish: number[] = []
  readonly uv: number[] = []
  readonly index: number[] = []
  private readonly move = new T.Matrix4()
  /** For whatever bends: which bones hold a corner, and how firmly. */
  bind?: (x: number, y: number, z: number) => readonly (readonly [bone: number, share: number])[]
  private readonly bones: number[] = []
  private readonly shares: number[] = []

  /** Everything added inside make is turned and moved by this. */
  at(matrix: T.Matrix4, make: () => void) {
    const before = this.move.clone()
    this.move.multiply(matrix)
    make()
    this.move.copy(before)
  }

  /** A patch of corners, smooth within itself. closed: the last column stands on the first. */
  grid(l: Look, cols: number, rows: number, surface: (u: number, v: number) => V, { flip = false, closed = false, uv }: { flip?: boolean, closed?: boolean, uv?: Print } = {}) {
    const start = this.position.length / 3, stride = cols + 1, points: T.Vector3[] = [], normals: T.Vector3[] = []
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { points.push(new T.Vector3(...surface(i / cols, j / rows)).applyMatrix4(this.move)); normals.push(new T.Vector3()) }
    const put = (p: number, q: number, r: number) => {
      a.subVectors(points[q], points[p]); b.subVectors(points[r], points[p])
      c.crossVectors(a, b)
      if (c.lengthSq() < 1e-16) return
      if (flip) { c.negate(); this.index.push(start + p, start + r, start + q) } else this.index.push(start + p, start + q, start + r)
      normals[p].add(c); normals[q].add(c); normals[r].add(c)
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const p = j * stride + i
      put(p, p + 1, p + stride); put(p + 1, p + stride + 1, p + stride)
    }
    if (closed) for (let j = 0; j <= rows; j++) { const p = j * stride, q = p + cols; normals[p].add(normals[q]); normals[q].copy(normals[p]) }
    // Corners that fall together at a pole share a normal.
    tint.setHex(l.colour)
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const k = j * stride + i, p = points[k], n = normals[k]
      if (n.lengthSq() < 1e-20) for (let m = 0; m <= cols; m++) n.add(normals[j * stride + m])
      if (n.lengthSq() < 1e-20 && j) n.copy(normals[k - stride])
      n.normalize()
      this.position.push(p.x, p.y, p.z)
      this.normal.push(n.x, n.y, n.z)
      this.colour.push(tint.r, tint.g, tint.b)
      this.finish.push(l.rough, l.metal, l.team ?? 0)
      const at = uv?.(i / cols, j / rows)
      this.uv.push(at ? at[0] : -1, at ? (at[2] ?? 0) + .002 + .996 * at[1] : -1)
      if (this.bind) { const w = this.bind(p.x, p.y, p.z); for (let m = 0; m < 4; m++) { this.bones.push(w[m]?.[0] ?? 0); this.shares.push(w[m]?.[1] ?? 0) } }
    }
  }

  /** A bent sheet with a thickness, closed at its edges. */
  sheet(l: Look, cols: number, rows: number, surface: (u: number, v: number) => V, thick = .004, inner: Look = l, uv?: Print) {
    const e = 1e-3, n = (u: number, v: number) => {
      const p = surface(Math.max(0, u - e), v), q = surface(Math.min(1, u + e), v), r = surface(u, Math.max(0, v - e)), s = surface(u, Math.min(1, v + e))
      a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); b.set(s[0] - r[0], s[1] - r[1], s[2] - r[2])
      return c.crossVectors(a, b).normalize()
    }
    const back = (u: number, v: number): V => { const p = surface(u, v), m = n(u, v); return [p[0] - m.x * thick, p[1] - m.y * thick, p[2] - m.z * thick] }
    this.grid(l, cols, rows, surface, { uv })
    this.grid(inner, cols, rows, back, { flip: true })
    this.grid(inner, cols, 1, (u, v) => v ? surface(u, 0) : back(u, 0))
    this.grid(inner, cols, 1, (u, v) => v ? back(u, 1) : surface(u, 1))
    this.grid(inner, rows, 1, (u, v) => v ? back(0, u) : surface(0, u))
    this.grid(inner, rows, 1, (u, v) => v ? surface(1, u) : back(1, u))
  }

  /** Round, or as wide and deep as size says, along a smooth line. */
  tube(l: Look, points: readonly V[], size: number | ((t: number) => readonly [number, number]), { sides = 8, steps = (points.length - 1) * 5, caps = true, square = 1 }: { sides?: number, steps?: number, caps?: boolean, square?: number } = {}) {
    const straight = points.length === 2, curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), false, 'centripetal')
    const n = straight ? 1 : steps, frames: { p: T.Vector3, x: T.Vector3, y: T.Vector3 }[] = []
    let last: T.Vector3 | undefined
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = straight ? new T.Vector3(...points[i]) : curve.getPoint(t), d = straight ? new T.Vector3(...points[1]).sub(new T.Vector3(...points[0])).normalize() : curve.getTangent(t)
      const x = last ? last.clone().addScaledVector(d, -last.dot(d)).normalize() : new T.Vector3(0, 1, 0).cross(d).lengthSq() > .02 ? new T.Vector3(0, 1, 0).cross(d).normalize() : new T.Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize()
      last = x
      frames.push({ p, x, y: new T.Vector3().crossVectors(d, x) })
    }
    const ring = (k: number, u: number, grow = 1): V => {
      const { p, x, y } = frames[k], s = typeof size === 'number' ? [size, size] : size(k / n), ca = Math.cos(u * tau), sa = Math.sin(u * tau)
      const w = Math.sign(ca) * Math.abs(ca) ** square * s[0] * grow, h = Math.sign(sa) * Math.abs(sa) ** square * s[1] * grow
      return [p.x + x.x * w + y.x * h, p.y + x.y * w + y.y * h, p.z + x.z * w + y.z * h]
    }
    this.grid(l, sides, n, (u, v) => ring(Math.round(v * n), u), { closed: true })
    if (caps) { this.grid(l, sides, 1, (u, v) => ring(0, u, v), { closed: true }); this.grid(l, sides, 1, (u, v) => ring(n, u, 1 - v), { closed: true }) }
  }

  /** Hoops over one another: [height, half width, half depth, middle x, middle z], evened between them. From the front round over the left. */
  loft(l: Look, hoops: readonly (readonly [y: number, rx: number, rz: number, x?: number, z?: number])[], { sides = 16, rows = (hoops.length - 1) * 3, square = 1, from = 0, to = 1, cap = false, uv, bulge }: { sides?: number, rows?: number, square?: number, from?: number, to?: number, cap?: boolean, uv?: Print, bulge?: (angle: number, y: number) => number } = {}) {
    const low = hoops[0][0], high = hoops[hoops.length - 1][0], n = hoops.length
    const at = (v: number) => {
      const y = low + (high - low) * v
      let k = 1
      while (k < n - 1 && hoops[k][0] < y) k++
      const p = hoops[k - 1], q = hoops[k], o = hoops[Math.max(0, k - 2)], r = hoops[Math.min(n - 1, k + 1)], t = (y - p[0]) / (q[0] - p[0]), of = (i: 1 | 2 | 3 | 4) => {
        const A = p[i] ?? 0, B = q[i] ?? 0, a = ((B - (o[i] ?? 0)) / Math.max(1e-6, q[0] - o[0])) * (q[0] - p[0]), b = (((r[i] ?? 0) - A) / Math.max(1e-6, r[0] - p[0])) * (q[0] - p[0])
        return A + t * (a + t * (3 * (B - A) - 2 * a - b + t * (2 * (A - B) + a + b)))
      }
      return [y, of(1), of(2), of(3), of(4)] as const
    }
    const point = (u: number, v: number, grow = 1): V => {
      const [y, rx, rz, x, z] = at(v), q = (from + (to - from) * u) * tau, s = Math.sin(q), c = Math.cos(q), k = (1 + (bulge?.(q, y) ?? 0)) * grow
      return [x + Math.sign(s) * Math.abs(s) ** square * rx * k, y, z + Math.sign(c) * Math.abs(c) ** square * rz * k]
    }
    this.grid(l, sides, rows, point, { closed: to - from === 1, uv })
    if (cap) { this.grid(l, sides, 2, (u, v) => point(u, 0, v), { closed: true }); this.grid(l, sides, 2, (u, v) => point(u, 1, 1 - v), { closed: true }) }
    return point
  }

  /** Turned about the x axis: [x, radius] from left to right. Each pair is a face of its own unless soft. */
  turned(l: Look, middle: V, profile: readonly (readonly [number, number])[], { sides = 24, soft = false }: { sides?: number, soft?: boolean } = {}) {
    const [x, y, z] = middle, at = (u: number, p: readonly [number, number]): V => [x + p[0], y + p[1] * Math.cos(u * tau), z + p[1] * Math.sin(u * tau)]
    if (soft) this.grid(l, sides, profile.length - 1, (u, v) => at(u, profile[Math.round(v * (profile.length - 1))]), { closed: true })
    else for (let i = 1; i < profile.length; i++) this.grid(l, sides, 1, (u, v) => at(u, profile[i - 1 + Math.round(v)]), { closed: true })
  }

  /** A block with edges a file has been over. */
  block(l: Look, [x, y, z]: V, [w, h, d]: V, soft = .15) {
    const e = Math.min(w, h, d) * soft / 2, W = w / 2, H = h / 2, D = d / 2
    const ring: [number, number][] = [[-W + e, -H], [W - e, -H], [W, -H + e], [W, H - e], [W - e, H], [-W + e, H], [-W, H - e], [-W, -H + e]]
    for (let i = 0; i < 8; i++) { const p = ring[i], q = ring[(i + 1) % 8]; this.grid(l, 1, 1, (u, v) => { const s = u ? q : p; return [x + s[0], y + s[1], z + (v ? D : -D)] }) }
    for (const s of [-1, 1]) for (let i = 1; i < 7; i++) this.grid(l, 1, 1, (u, v) => { const p = v ? ring[0] : u ? ring[i + 1] : ring[i]; return [x + p[0], y + p[1], z + s * D] }, { flip: s < 0 })
  }

  ball(l: Look, [x, y, z]: V, [rx, ry, rz]: V, cols = 14, rows = 9) {
    this.grid(l, cols, rows, (u, v) => { const p = (v - .5) * Math.PI, q = u * tau; return [x + rx * Math.cos(p) * Math.sin(q), y + ry * Math.sin(p), z + rz * Math.cos(p) * Math.cos(q)] }, { closed: true })
  }

  geometry(shade?: Float32Array) {
    const g = new T.BufferGeometry(), n = this.position.length / 3
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colour, 3))
    g.setAttribute('finish', new T.Float32BufferAttribute(this.finish, 3))
    g.setAttribute('decal', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('open', new T.Float32BufferAttribute(shade ?? new Float32Array(n).fill(1), 1))
    if (this.bones.length) {
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.bones, 4))
      g.setAttribute('skinWeight', new T.Float32BufferAttribute(this.shares, 4))
    }
    g.setIndex(this.index)
    return g
  }
}

/** How open the sky is over every corner, seen past everything in solids. Rays through a grid of small cells. */
export function bakeShade(solids: readonly Solid[], cell = .024, reach = .42, offsets: readonly V[] = []) {
  const box = new T.Box3(), v = new T.Vector3()
  solids.forEach((s, n) => { const o = offsets[n] ?? [0, 0, 0]; for (let i = 0; i < s.position.length; i += 3) box.expandByPoint(v.set(s.position[i] + o[0], s.position[i + 1] + o[1], s.position[i + 2] + o[2])) })
  box.expandByScalar(cell * 2)
  const nx = Math.ceil((box.max.x - box.min.x) / cell), ny = Math.ceil((box.max.y - box.min.y) / cell), nz = Math.ceil((box.max.z - box.min.z) / cell), full = new Uint8Array(nx * ny * nz)
  const mark = (x: number, y: number, z: number) => { full[(Math.floor((z - box.min.z) / cell) * ny + Math.floor((y - box.min.y) / cell)) * nx + Math.floor((x - box.min.x) / cell)] = 1 }
  solids.forEach((s, n) => {
    const o = offsets[n] ?? [0, 0, 0], p = s.position
    for (let i = 0; i < s.index.length; i += 3) {
      const [q, r, t] = [s.index[i] * 3, s.index[i + 1] * 3, s.index[i + 2] * 3]
      a.set(p[r] - p[q], p[r + 1] - p[q + 1], p[r + 2] - p[q + 2]); b.set(p[t] - p[q], p[t + 1] - p[q + 1], p[t + 2] - p[q + 2])
      const m = Math.min(24, Math.ceil(Math.max(a.length(), b.length(), c.subVectors(a, b).length()) / cell * 1.3) + 1)
      for (let j = 0; j <= m; j++) for (let k = 0; k <= m - j; k++) mark(p[q] + o[0] + (a.x * j + b.x * k) / m, p[q + 1] + o[1] + (a.y * j + b.y * k) / m, p[q + 2] + o[2] + (a.z * j + b.z * k) / m)
    }
  })
  const rays: T.Vector3[] = []
  for (let i = 0; i < 26; i++) { const y = 1 - 2 * (i + .5) / 26, r = Math.sqrt(1 - y * y), f = i * 2.39996; rays.push(new T.Vector3(r * Math.cos(f), y, r * Math.sin(f))) }
  const steps = Math.ceil(reach / cell)
  return solids.map((s, n) => {
    const o = offsets[n] ?? [0, 0, 0], out = new Float32Array(s.position.length / 3), known = new Map<string, number>()
    for (let i = 0; i < out.length; i++) {
      const x = s.position[3 * i] + o[0], y = s.position[3 * i + 1] + o[1], z = s.position[3 * i + 2] + o[2]
      v.set(s.normal[3 * i], s.normal[3 * i + 1], s.normal[3 * i + 2])
      const key = [x, y, z].map(k => Math.round(k * 120)).join() + (v.x > .3 ? 1 : v.x < -.3 ? 2 : 0) + (v.y > .3 ? 1 : v.y < -.3 ? 2 : 0) + (v.z > .3 ? 1 : v.z < -.3 ? 2 : 0)
      const old = known.get(key)
      if (old !== undefined) { out[i] = old; continue }
      let open = 0, all = 0
      for (const ray of rays) {
        const d = ray.dot(v)
        if (d < .08) continue
        // The sky gives more than the ground does.
        const w = d * (.62 + .38 * ray.y)
        all += w
        let free = 1
        for (let k = 1; k <= steps; k++) {
          const t = cell * (k + .75), px = Math.floor((x + v.x * cell * .8 + ray.x * t - box.min.x) / cell), py = Math.floor((y + v.y * cell * .8 + ray.y * t - box.min.y) / cell), pz = Math.floor((z + v.z * cell * .8 + ray.z * t - box.min.z) / cell)
          if (px < 0 || py < 0 || pz < 0 || px >= nx || py >= ny || pz >= nz) break
          if (full[(pz * ny + py) * nx + px]) { free = .55 * k / steps; break }
        }
        open += w * free
      }
      known.set(key, out[i] = all ? open / all : 1)
    }
    return out
  })
}
