import * as T from 'three'

// A basalt boulder that knows where it will break. It is a bundle of columns, as
// the rock cooled, and every column has its cross joints, so the cracks that open
// under the hammer are the joints it was born with. Every piece is closed on all
// sides and fits its neighbours exactly.

type V = [number, number, number]
interface Face { pts: V[], inner: boolean, n: V }
export interface Shard {
  /** Its middle in the boulder's own space, metres; its litres in cubic metres; how far its corners reach. */
  readonly at: T.Vector3, readonly volume: number, readonly radius: number
  /** Its corners, seen from its middle, for the physics. */
  readonly hull: Float32Array
}
export interface BoulderPlan { /** Half its breadth, half its depth, half its height. */ wide: number, deep: number, tall: number, /** Metres from column to column. */ column?: number, seed: number, /** Triangles no longer than this on what can be seen. */ fine?: number }
export interface Boulder { readonly plan: BoulderPlan, readonly shards: Shard[], readonly geometry: T.BufferGeometry, readonly axis: T.Vector3, readonly volume: number, readonly low: number }

/** As many pieces as the shader has room for. */
export const shardRoom = 26
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Cuts a solid with a plane and closes it again. Keeps the side where n.x < d. */
function clip(faces: Face[], n: V, d: number, inner: boolean): Face[] {
  const out: Face[] = [], cut: V[] = [], tiny = 1e-6
  let any = false
  for (const f of faces) {
    const kept: V[] = []
    for (let i = 0; i < f.pts.length; i++) {
      const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length], da = dot(n, a) - d, db = dot(n, b) - d
      if (da <= tiny) kept.push(a); else any = true
      if (da < -tiny && db > tiny || da > tiny && db < -tiny) {
        const t = da / (da - db), p: V = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
        kept.push(p); cut.push(p)
      } else if (Math.abs(da) <= tiny) cut.push(a)
    }
    if (kept.length >= 3) out.push({ pts: kept, inner: f.inner, n: f.n })
  }
  if (!any) return faces
  if (cut.length < 3) return out
  const m: V = [0, 0, 0]
  for (const p of cut) { m[0] += p[0] / cut.length; m[1] += p[1] / cut.length; m[2] += p[2] / cut.length }
  const [e, g] = basis(n), turn = cut.map(p => { const q: V = [p[0] - m[0], p[1] - m[1], p[2] - m[2]]; return { p, a: Math.atan2(dot(q, g), dot(q, e)) } }).sort((a, b) => a.a - b.a)
  const pts: V[] = []
  for (const { p } of turn) { const l = pts[pts.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 1e-4) pts.push(p) }
  while (pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1], pts[0][2] - pts[pts.length - 1][2]) < 1e-4) pts.pop()
  if (pts.length >= 3) out.push({ pts, inner, n })
  return out
}
/** Two directions along a plane, so that e, g and n are right handed. */
function basis(n: V): [V, V] {
  const u: V = Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], e: V = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]], l = Math.hypot(...e)
  e[0] /= l; e[1] /= l; e[2] /= l
  return [e, [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]]]
}

function toss(seed: number) { let s = seed * 7919 + 13 | 0; return () => { s = Math.imul(s ^ s >>> 15, 2246822519) + 0x6d2b79f5 | 0; const t = s ^ s >>> 13; return (t >>> 0) / 4294967296 } }
const hash = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w)
  const l = (p: number, q: number, t: number) => p + (q - p) * t
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), a), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), a), b), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), a), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), a), b), c) - .5
}
/** Nothing in nature is flat. The same for both sides of a joint, because it only asks where. */
function warp(p: V, s: number, into: T.Vector3) {
  const [x, y, z] = p, a = 1.7, b = 5.1, f = .15, g = .055
  return into.set(
    x + f * noise(x * a + s, y * a, z * a) + g * noise(x * b, y * b + s, z * b),
    y + f * noise(x * a, y * a + s + 7, z * a) + g * noise(x * b + 5, y * b, z * b + s),
    z + f * noise(x * a, y * a + 3, z * a + s) + g * noise(x * b + s, y * b + 9, z * b))
}

/** Each is made once. Who comes back finds it as it was. */
const made = new Map<string, Boulder>()
export function boulder(plan: BoulderPlan): Boulder {
  const name = JSON.stringify(plan), old = made.get(name)
  if (old) return old
  const b = shape(plan)
  made.set(name, b)
  return b
}
function shape(plan: BoulderPlan): Boulder {
  const { wide, deep, tall, column = .86, seed, fine = .11 } = plan, r = toss(seed)
  // The columns lean, as they lay when the rock came down.
  const lean = .22 + .30 * r(), way = r() * 6.28, axis: V = [Math.sin(lean) * Math.cos(way), Math.cos(lean), Math.sin(lean) * Math.sin(way)], [e, g] = basis(axis)
  const seeds: { a: number, b: number, real: boolean }[] = [], ox = r() * column, oy = r() * column
  for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) {
    const a = (i + (j & 1) * .5) * column + ox + (r() - .5) * column * .42, b = j * column * .866 + oy + (r() - .5) * column * .42, far = Math.hypot(a / wide, b / deep)
    if (far < 2.6) seeds.push({ a, b, real: far < .80 })
  }
  // Weather has taken its corners.
  const planes: { n: V, d: number }[] = []
  for (let i = 0; i < 30; i++) {
    const y = 1 - 2 * (i + .5) / 30, a = i * 2.39996 + r() * .5, c = Math.sqrt(1 - y * y), na = c * Math.cos(a), nb = c * Math.sin(a)
    planes.push({ n: [e[0] * na + g[0] * nb + axis[0] * y, e[1] * na + g[1] * nb + axis[1] * y, e[2] * na + g[2] * nb + axis[2] * y], d: Math.hypot(wide * na, deep * nb, tall * y) * (.90 + .24 * r()) })
  }
  const cells: Face[][] = []
  const at = (a: number, b: number, h: number): V => [e[0] * a + g[0] * b + axis[0] * h, e[1] * a + g[1] * b + axis[1] * h, e[2] * a + g[2] * b + axis[2] * h]
  for (const s of seeds) {
    if (!s.real) continue
    const far = Math.min(1, Math.hypot(s.a / wide, s.b / deep)), half = tall * Math.sqrt(1 - .62 * far * far), top = half * (.93 + .16 * r()), low = -half * (.93 + .16 * r())
    let faces = block(2.2 * column, tall * 1.6, s, at, axis, e, g)
    for (const q of seeds) {
      if (q === s) continue
      const da = q.a - s.a, db = q.b - s.b, l = Math.hypot(da, db)
      if (l > column * 2.4) continue
      const n = at(da / l, db / l, 0), m = at((q.a + s.a) / 2, (q.b + s.b) / 2, 0)
      faces = clip(faces, n, dot(n, m), q.real)
    }
    for (const p of planes) faces = clip(faces, p.n, p.d - .09 * r(), false)
    // Joints across it, never quite level.
    const tilt = (h: number, up: number) => {
      const x = (r() - .5) * .62, y = (r() - .5) * .62, l = Math.hypot(1, x, y), n = at(x / l, y / l, 1 / l), p = at(s.a, s.b, h)
      return { n: (up > 0 ? n : [-n[0], -n[1], -n[2]]) as V, d: dot(n, p) * up }
    }
    const t = tilt(top, 1), b = tilt(low, -1)
    faces = clip(clip(faces, t.n, t.d, false), b.n, b.d, false)
    const rooms = Math.max(1, Math.round((top - low) / (column * 1.35)))
    for (let i = 1; i <= rooms; i++) {
      if (i === rooms) { cells.push(faces); break }
      const cut = tilt(low + (top - low) * (i + (r() - .5) * .85) / rooms, 1)
      cells.push(clip(faces, cut.n, cut.d, true))
      faces = clip(faces, [-cut.n[0], -cut.n[1], -cut.n[2]], -cut.d, true)
    }
  }
  const measured = cells.map(faces => ({ faces, ...measure(faces) })).filter(c => c.volume > .004).sort((a, b) => b.volume - a.volume).slice(0, shardRoom)
  const shards: Shard[] = [], pos: number[] = [], nor: number[] = [], rock: number[] = [], index: number[] = [], v = new T.Vector3()
  let volume = 0, bottom = 0
  measured.forEach((c, k) => {
    const middle = new T.Vector3(...c.at), corners = new Map<string, V>()
    for (const f of c.faces) for (const p of f.pts) corners.set(p.map(x => x.toFixed(3)).join(), p)
    const hull = new Float32Array(corners.size * 3)
    let radius = 0, i = 0
    for (const p of corners.values()) {
      warp(p, seed, v).sub(middle)
      radius = Math.max(radius, v.length())
      bottom = Math.min(bottom, p[1])
      v.multiplyScalar(.965).toArray(hull, i); i += 3
    }
    shards.push({ at: middle, volume: c.volume, radius, hull })
    volume += c.volume
    for (const f of c.faces) skin(f, c.faces, k, middle, seed, fine, pos, nor, rock, index)
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  geometry.setAttribute('rock', new T.Float32BufferAttribute(rock, 3))
  geometry.setIndex(index)
  geometry.computeBoundingSphere()
  return { plan, shards, geometry, axis: new T.Vector3(...axis), volume, low: bottom }
}
function block(half: number, tall: number, s: { a: number, b: number }, at: (a: number, b: number, h: number) => V, n: V, e: V, g: V): Face[] {
  const p = (x: number, y: number, z: number) => at(s.a + x * half, s.b + y * half, z * tall), not = (q: V): V => [-q[0], -q[1], -q[2]]
  return [
    { pts: [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], n, inner: false }, { pts: [p(-1, 1, -1), p(1, 1, -1), p(1, -1, -1), p(-1, -1, -1)], n: not(n), inner: false },
    { pts: [p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1)], n: e, inner: false }, { pts: [p(-1, 1, -1), p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1)], n: not(e), inner: false },
    { pts: [p(1, 1, -1), p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1)], n: g, inner: false }, { pts: [p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)], n: not(g), inner: false },
  ]
}
function measure(faces: Face[]): { at: V, volume: number } {
  let volume = 0
  const at: V = [0, 0, 0]
  for (const { pts } of faces) for (let i = 2; i < pts.length; i++) {
    const [a, b, c] = [pts[0], pts[i - 1], pts[i]], w = (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6
    volume += w
    for (let k = 0; k < 3; k++) at[k] += w * (a[k] + b[k] + c[k]) / 4
  }
  for (let k = 0; k < 3; k++) at[k] /= volume || 1
  return { at, volume }
}

interface Edge { a: V, d: V, ll: number, /** Out in the weather on both sides. */ old: boolean }
const edgesOf = new WeakMap<Face[], Edge[]>()
/** Every edge of a piece once. */
function worn(all: Face[]) {
  let list = edgesOf.get(all)
  if (list) return list
  const seen = new Map<string, { a: V, b: V, old: boolean }>(), name = (p: V) => p.map(x => (x + 40).toFixed(3)).join()
  for (const f of all) f.pts.forEach((a, i) => {
    const b = f.pts[(i + 1) % f.pts.length], p = name(a), q = name(b), key = p < q ? p + q : q + p, e = seen.get(key)
    if (e) e.old &&= !f.inner
    else seen.set(key, { a, b, old: !f.inner })
  })
  list = [...seen.values()].map(({ a, b, old }) => { const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return { a, d, ll: dot(d, d) || 1, old } })
  edgesOf.set(all, list)
  return list
}
function reach(p: V, { a, d, ll }: Edge) {
  const x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2], t = Math.max(0, Math.min(1, (x * d[0] + y * d[1] + z * d[2]) / ll))
  return Math.hypot(x - d[0] * t, y - d[1] * t, z - d[2] * t)
}

/** One side of a piece as a net of small triangles, bent and with worn edges. */
function skin(f: Face, all: Face[], k: number, middle: T.Vector3, seed: number, fine: number, pos: number[], nor: number[], rock: number[], index: number[]) {
  const { pts, n } = f, count = pts.length, m: V = [0, 0, 0], wear = worn(all)
  for (const p of pts) for (let i = 0; i < 3; i++) m[i] += p[i] / count
  // Which of its edges is a joint?
  const same = (p: V, q: V) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-3
  const edges = pts.map((a, i) => {
    const b = pts[(i + 1) % count], d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, joint = all.some(o => o !== f && o.inner && o.pts.some(p => same(p, a)) && o.pts.some(p => same(p, b)))
    // Points into the face.
    const u: V = [(n[1] * d[2] - n[2] * d[1]) / l, (n[2] * d[0] - n[0] * d[2]) / l, (n[0] * d[1] - n[1] * d[0]) / l]
    return { u, d: dot(u, a), joint }
  })
  const first = pos.length / 3, known = new Map<number, number>(), v = new T.Vector3(), to = new T.Vector3()
  const vertex = (p: V) => {
    // Tenths of a millimetre, all three in one number.
    const key = (Math.round(p[0] * 1e4) + 1e5) * 4e10 + (Math.round(p[1] * 1e4) + 1e5) * 2e5 + Math.round(p[2] * 1e4) + 1e5
    let i = known.get(key)
    if (i !== undefined) return i
    let edge = 1e9, seam = 1e9
    for (const { u, d, joint } of edges) { const t = Math.max(0, dot(u, p) - d); edge = Math.min(edge, t); if (joint) seam = Math.min(seam, t) }
    warp(p, seed, v)
    // Weather breaks the outer edges in flakes; the joints stay shut but for a chip here and there. And a face is dented, never at its edge.
    const chip = noise(p[0] * 4.3 + 31, p[1] * 4.3, p[2] * 4.3) + .5
    let off = 0
    for (const e of wear) { const t = Math.max(0, 1 - reach(p, e) / (e.old ? .17 : .06)); if (t > 0) off = Math.max(off, t * t * (e.old ? .016 + .085 * chip * chip : .003 + .040 * Math.max(0, chip - .62) * 2.6)) }
    if (!f.inner) off += Math.min(1, edge / .16) ** 2 * (.10 * Math.max(0, noise(p[0] * 2.7 + 5, p[1] * 2.7, p[2] * 2.7 + 9)) + .045 * Math.abs(noise(p[0] * 6.1, p[1] * 6.1 + 4, p[2] * 6.1)))
    to.copy(middle).sub(v).normalize()
    v.addScaledVector(to, off)
    i = pos.length / 3
    pos.push(v.x, v.y, v.z); nor.push(0, 0, 0); rock.push(k, f.inner ? 1 : 0, Math.min(f.inner ? edge : seam, 4))
    known.set(key, i)
    return i
  }
  const triangle = (a: V, b: V, c: V, depth: number): void => {
    const ab = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), bc = Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]), ca = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    const A = ab > fine, B = bc > fine, C = ca > fine, mid = (p: V, q: V): V => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]
    if (!A && !B && !C || depth > 7) { const i = vertex(a), j = vertex(b), l = vertex(c); if (i !== j && j !== l && l !== i) index.push(i, j, l); return }
    // Every edge decides for itself, so that two sides that share one agree.
    const p = A ? mid(a, b) : a, q = B ? mid(b, c) : b, s = C ? mid(c, a) : c
    if (A && B && C) { triangle(a, p, s, depth + 1); triangle(p, b, q, depth + 1); triangle(s, q, c, depth + 1); triangle(p, q, s, depth + 1) }
    else if (A && B) { triangle(a, p, c, depth + 1); triangle(p, b, q, depth + 1); triangle(p, q, c, depth + 1) }
    else if (B && C) { triangle(a, b, q, depth + 1); triangle(a, q, s, depth + 1); triangle(s, q, c, depth + 1) }
    else if (A && C) { triangle(a, p, s, depth + 1); triangle(p, b, c, depth + 1); triangle(p, c, s, depth + 1) }
    else if (A) { triangle(a, p, c, depth + 1); triangle(p, b, c, depth + 1) }
    else if (B) { triangle(a, b, q, depth + 1); triangle(a, q, c, depth + 1) }
    else { triangle(a, b, s, depth + 1); triangle(s, b, c, depth + 1) }
  }
  const from = index.length
  for (let i = 0; i < count; i++) triangle(m, pts[i], pts[(i + 1) % count], 0)
  // Smooth over the side, sharp at its edges.
  for (let i = from; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2]
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx
    for (const q of [a, b, c]) { nor[q] += x; nor[q + 1] += y; nor[q + 2] += z }
  }
  for (let i = first; i < pos.length / 3; i++) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; nor[i * 3] /= l; nor[i * 3 + 1] /= l; nor[i * 3 + 2] /= l }
}

/** Parts a heap of pieces into so many neighbours that hang together. */
export function part(shards: readonly Shard[], which: readonly number[], count: number, from: T.Vector3): number[][] {
  if (which.length <= count) return which.map(i => [i])
  const far = which.reduce((a, b) => shards[a].at.distanceToSquared(from) > shards[b].at.distanceToSquared(from) ? a : b), hearts = [shards[far].at.clone()]
  while (hearts.length < count) {
    const next = which.reduce((a, b) => { const d = (i: number) => Math.min(...hearts.map(h => h.distanceToSquared(shards[i].at))); return d(a) > d(b) ? a : b })
    hearts.push(shards[next].at.clone())
  }
  let groups: number[][] = []
  for (let round = 0; round < 6; round++) {
    groups = hearts.map(() => [])
    for (const i of which) { let best = 0; for (let h = 1; h < hearts.length; h++) if (hearts[h].distanceToSquared(shards[i].at) < hearts[best].distanceToSquared(shards[i].at)) best = h; groups[best].push(i) }
    groups.forEach((g, h) => { if (!g.length) return; hearts[h].set(0, 0, 0); let w = 0; for (const i of g) { hearts[h].addScaledVector(shards[i].at, shards[i].volume); w += shards[i].volume } hearts[h].divideScalar(w) })
  }
  return groups.filter(g => g.length)
}
