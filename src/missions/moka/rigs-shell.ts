import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

// Sheet metal with a belly: a cab or a tub as one skin that is bent round four soft corners, with windows and wheel
// arches cut out of it. The line of a cut is followed exactly, so that a rubber strip can lie on it.

export type Flat = [number, number]
/** The outline at one height: half its breadth, where it begins and ends along z, and how round the corners ahead and behind are. */
export interface Row { y: number, wide: number, front: number, back: number, nose: number, tail: number }
export interface Spot { readonly at: T.Vector3, readonly out: T.Vector3 }
const keys = ['wide', 'front', 'back', 'nose', 'tail'] as const

/** A curve through the points that never swings past them. */
function through(x: readonly number[], y: readonly number[]) {
  const n = x.length, d = x.slice(1).map((v, i) => (y[i + 1] - y[i]) / (v - x[i]))
  const m = x.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]))
  return (at: number) => {
    let i = 0
    while (i < n - 2 && at > x[i + 1]) i++
    const h = x[i + 1] - x[i], t = Math.min(1, Math.max(0, (at - x[i]) / h)), a = t * t, b = a * t
    return (2 * b - 3 * a + 1) * y[i] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * y[i + 1] + (b - a) * h * m[i + 1]
  }
}

// How many pieces the half of an outline has: the flat ahead, the corner, the side, the corner behind, the flat behind.
const parts = [9, 13, 16, 7, 6] as const, half = parts.reduce<number>((a, b) => a + b, 0)
/** Rounder than a circle in the corner: the light runs over it without a step. */
const soft = 2 / 2.5

export class Shell {
  private readonly curves: Record<typeof keys[number], (y: number) => number>
  readonly low: number
  readonly high: number
  /** crown: how high the roof bulges over the last row. */
  constructor(rows: readonly Row[], readonly crown = 0) {
    this.low = rows[0].y; this.high = rows[rows.length - 1].y
    this.curves = Object.fromEntries(keys.map(k => [k, through(rows.map(r => r.y), rows.map(r => r[k]))])) as typeof this.curves
  }
  row(y: number): Row { const { wide, front, back, nose, tail } = this.curves; return { y, wide: wide(y), front: front(y), back: back(y), nose: nose(y), tail: tail(y) } }
  /** Half an outline as points (x, z) from the middle ahead round the right side to the middle behind, and the way to each along the skin. */
  private line({ wide, front, back, nose, tail }: Row, shrink = 1) {
    const x: number[] = [], z: number[] = [], way = [0], mid = (front + back) / 2
    const put = (a: number, b: number) => { x.push(a * shrink); z.push(mid + (b - mid) * shrink) }
    for (let i = 0; i < parts[0]; i++) put((wide - nose) * i / parts[0], front)
    for (let i = 0; i < parts[1]; i++) { const a = i / parts[1] * Math.PI / 2; put(wide - nose + nose * Math.sin(a) ** soft, front + nose - nose * Math.cos(a) ** soft) }
    for (let i = 0; i < parts[2]; i++) put(wide, front + nose + (back - tail - front - nose) * i / parts[2])
    for (let i = 0; i < parts[3]; i++) { const a = i / parts[3] * Math.PI / 2; put(wide - tail + tail * Math.cos(a) ** soft, back - tail + tail * Math.sin(a) ** soft) }
    for (let i = 0; i <= parts[4]; i++) put((wide - tail) * (1 - i / parts[4]), back)
    for (let i = 1; i <= half; i++) way.push(way[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]))
    return { x, z, way }
  }
  private point(y: number, s: number) {
    const { x, z, way } = this.line(this.row(Math.min(this.high, Math.max(this.low, y)))), a = Math.min(Math.abs(s), way[half] - 1e-6)
    let i = 0
    while (i < half - 1 && way[i + 1] < a) i++
    const t = (a - way[i]) / (way[i + 1] - way[i])
    return new T.Vector3((x[i] + (x[i + 1] - x[i]) * t) * (Math.sign(s) || 1), y, z[i] + (z[i + 1] - z[i]) * t)
  }
  /** The skin at a height, so many metres along it from the middle of the nose; to the right is positive. */
  skin(y: number, s: number, lift = 0): Spot {
    const at = this.point(y, s), e = .03, a = this.point(y, s + e).sub(this.point(y, s - e)), b = this.point(y + e, s).sub(this.point(y - e, s))
    const out = b.cross(a).normalize()
    if (out.x * at.x + out.z * (at.z - (this.row(y).front + this.row(y).back) / 2) < 0) out.negate()
    return { at: at.addScaledVector(out, lift), out }
  }
  /** The skin of a side (-1 left, 1 right) at a height and a place along z. */
  side(y: number, z: number, side: number, lift = 0) {
    const { z: along, way } = this.line(this.row(y))
    let i: number = parts[0]
    while (i < half - parts[4] - 1 && along[i + 1] < z) i++
    return this.skin(y, side * (way[i] + (way[i + 1] - way[i]) * Math.min(1, Math.max(0, (z - along[i]) / (along[i + 1] - along[i] || 1)))), lift)
  }
  /** The skin as a mesh. keep: positive where there is metal; s is the way along the skin from the nose. lift moves it out, turned shows its other side. */
  mesh(keep: (x: number, y: number, z: number, s: number) => number = () => 1, { from = this.low, to = this.high, rows = 34, lift = 0, turned = false, roof = true } = {}) {
    const list: { y: number, x: number[], z: number[], way: number[] }[] = []
    for (let j = 0; j <= rows; j++) { const y = from + (to - from) * j / rows; list.push({ y, ...this.line(this.row(y)) }) }
    if (roof && this.crown) for (let j = 1; j <= 9; j++) { const a = j / 9 * Math.PI / 2; list.push({ y: to + this.crown * Math.sin(a), ...this.line(this.row(to), Math.max(.002, Math.cos(a) ** .8)) }) }
    const across = 2 * half + 1, at: number[] = [], facing: number[] = [], value: number[] = [], faces: number[] = []
    const spot = (j: number, i: number) => { const r = list[Math.min(list.length - 1, Math.max(0, j))], k = Math.abs(i - half); return [r.x[k] * (i < half ? -1 : 1), r.y, r.z[k], r.way[k] * (i < half ? -1 : 1)] as const }
    const a = new T.Vector3(), b = new T.Vector3()
    for (let j = 0; j < list.length; j++) for (let i = 0; i < across; i++) {
      const p = spot(j, i), l = spot(j, i ? i - 1 : across - 2), r = spot(j, i < across - 1 ? i + 1 : 1), d = spot(j - 1, i), u = spot(j + 1, i)
      b.set(u[0] - d[0], u[1] - d[1], u[2] - d[2]).cross(a.set(r[0] - l[0], r[1] - l[1], r[2] - l[2])).normalize()
      if (j === list.length - 1 && roof && this.crown) b.set(0, 1, 0)
      const m = turned ? -1 : 1
      at.push(p[0] + b.x * lift, p[1] + b.y * lift, p[2] + b.z * lift); facing.push(b.x * m, b.y * m, b.z * m); value.push(keep(p[0], p[1], p[2], p[3]))
    }
    // A face that crosses the line of a cut is cut there.
    const between = new Map<string, number>()
    const mid = (p: number, q: number) => {
      const key = p < q ? p + ':' + q : q + ':' + p, have = between.get(key)
      if (have !== undefined) return have
      const t = value[p] / (value[p] - value[q]), n = value.length
      for (let k = 0; k < 3; k++) { at.push(at[3 * p + k] + (at[3 * q + k] - at[3 * p + k]) * t); facing.push(facing[3 * p + k] + (facing[3 * q + k] - facing[3 * p + k]) * t) }
      value.push(0); between.set(key, n)
      return n
    }
    const face = (...c: number[]) => {
      const out: number[] = []
      c.forEach((p, i) => { const q = c[(i + 1) % 3]; if (value[p] >= 0) out.push(p); if (value[p] >= 0 !== value[q] >= 0) out.push(mid(p, q)) })
      for (let i = 2; i < out.length; i++) turned ? faces.push(out[0], out[i], out[i - 1]) : faces.push(out[0], out[i - 1], out[i])
    }
    for (let j = 1; j < list.length; j++) for (let i = 1; i < across; i++) { const p = (j - 1) * across + i - 1, q = p + 1, r = p + across, s = r + 1; face(p, r, q); face(q, r, s) }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(facing, 3))
    g.setAttribute('wear', new T.Float32BufferAttribute(new Float32Array(value.length).fill(.08), 1))
    return g.setIndex(faces)
  }
}

/** How far a place is from a window with round corners: negative inside it. */
export function pane(x: number, y: number, [cx, cy]: Flat, [w, h]: Flat, r: number) {
  const a = Math.abs(x - cx) - w / 2 + r, b = Math.abs(y - cy) - h / 2 + r
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r
}
/** Its outline, once round. */
export function round([cx, cy]: Flat, [w, h]: Flat, r: number, n = 7): Flat[] {
  const out: Flat[] = []
  for (const [i, [a, b]] of ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).entries()) for (let k = 0; k <= n; k++) {
    const t = (i + k / n) * Math.PI / 2
    out.push([cx + a * (w / 2 - r) + r * Math.cos(t), cy + b * (h / 2 - r) + r * Math.sin(t)])
  }
  return out
}

/** A profile (out, up) drawn along a line on a skin: a bumper, a visor, a rubber strip. */
export function drawn(line: readonly Spot[], profile: readonly Flat[], closed = false, crease = .7, far: (t: number) => number = () => 1) {
  const at: number[] = [], faces: number[] = [], n = profile.length, m = line.length, up = new T.Vector3(), along = new T.Vector3(), p = new T.Vector3()
  line.forEach(({ at: o, out }, i) => {
    along.copy(line[closed ? (i + 1) % m : Math.min(m - 1, i + 1)].at).sub(line[closed ? (i + m - 1) % m : Math.max(0, i - 1)].at).normalize()
    up.crossVectors(along, out).normalize()
    const k = far(i / (m - 1))
    for (const [a, b] of profile) { p.copy(o).addScaledVector(out, a * k).addScaledVector(up, b); at.push(p.x, p.y, p.z) }
  })
  for (let i = 0; i < (closed ? m : m - 1); i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + (k + 1) % n, c = (i + 1) % m * n + k, d = (i + 1) % m * n + (k + 1) % n; faces.push(a, b, c, b, d, c) }
  if (!closed) for (let k = 2; k < n; k++) faces.push(0, k, k - 1, (m - 1) * n, (m - 1) * n + k - 1, (m - 1) * n + k)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setIndex(faces)
  // Whichever way round the profile was given, its skin looks outward.
  let volume = 0
  const q = new T.Vector3(), r = new T.Vector3()
  for (let i = 0; i < faces.length; i += 3) volume += p.fromArray(at, 3 * faces[i]).dot(q.fromArray(at, 3 * faces[i + 1]).cross(r.fromArray(at, 3 * faces[i + 2])))
  if (volume < 0) { for (let i = 0; i < faces.length; i += 3) { const a = faces[i + 1]; faces[i + 1] = faces[i + 2]; faces[i + 2] = a } g.setIndex(faces) }
  return toCreasedNormals(g, crease)
}
/** A hood round the upper half of a lamp: longest at its top, drawn back at the sides. look is where the lamp looks. */
export function hood(at: T.Vector3, look: T.Vector3, r: number, back: number, front: number, thick = .022) {
  const n = 30, over = new T.Vector3(0, 1, 0).addScaledVector(look, -look.y).normalize(), right = new T.Vector3().crossVectors(look, over), pos: number[] = [], faces: number[] = [], p = new T.Vector3()
  for (let i = 0; i <= n; i++) {
    const a = (i / n - .5) * Math.PI * 1.16, long = back + (front - back) * Math.max(.02, Math.cos(a * .86)) ** .8
    for (const [q, f] of [[r, back], [r + .006, long - .012], [r - thick * .5, long], [r - thick, long - .014], [r - thick, back]]) { p.copy(at).addScaledVector(look, f).addScaledVector(over, q * Math.cos(a)).addScaledVector(right, q * Math.sin(a)); pos.push(p.x, p.y, p.z) }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k, b = a + 1, c = a + 5, d = c + 1; faces.push(a, c, b, b, c, d) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(faces)
  return toCreasedNormals(g, .9)
}
/** A round or flat bead as a profile. */
export const bead = (a: number, b = a, n = 10, out = 0, up = 0): Flat[] => Array.from({ length: n }, (_, i) => [out + a * Math.cos(i / n * 2 * Math.PI), up + b * Math.sin(i / n * 2 * Math.PI)])
/** A pressed plate with soft edges as a profile: from out a to b, from up c to d. */
export const plate = (a: number, b: number, c: number, d: number, r = .02): Flat[] => round([(a + b) / 2, (c + d) / 2], [b - a, d - c], Math.min(r, (b - a) / 2 - .001, (d - c) / 2 - .001), 3)

/** The inside of a wheel arch: part of a barrel about x, seen from below. */
export function barrel(r: number, x0: number, x1: number, y: number, z: number, from: number, to: number, n = 18) {
  const g = new T.CylinderGeometry(r, r, Math.abs(x1 - x0), n, 1, true, from, to - from).rotateZ(Math.PI / 2)
  const index = g.index!, normal = g.attributes.normal
  for (let i = 0; i < index.count; i += 3) { const a = index.getX(i + 1); index.setX(i + 1, index.getX(i + 2)); index.setX(i + 2, a) }
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i))
  return g.translate((x0 + x1) / 2, y, z)
}
