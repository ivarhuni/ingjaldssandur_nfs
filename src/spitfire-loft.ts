// Geometry kernel for the Spitfire: monotone station interpolation, the
// super-ellipse fuselage, NACA wing and tail sections, the hood shells, the
// lofted ducts and the wing-root fillet. Everything is in the level frame of
// the true-size aeroplane (spitfire-spec.ts); the airframe scales it.
//
// A Patch is one parametric grid. Normals come from the grid's own partial
// derivatives, so two patches that meet tangentially also meet in shading.
import * as T from 'three'
import { spitfireSpec as S, levelLift, deg } from './spitfire-spec'

export type P3 = [number, number, number]
export type Part = 'fuselage' | 'wing' | 'fillet' | 'tailplane' | 'fin' | 'aileron' | 'flap' | 'elevator' | 'rudder' |
  'spinner' | 'pod' | 'duct' | 'intake' | 'bay'
export interface Patch {
  readonly part: Part
  /** +1 starboard, -1 port, 0 on the centreline. */
  readonly side: number
  readonly cols: number
  readonly rows: number
  readonly pos: Float32Array
  readonly nrm: Float32Array
  /** Triangles as local vertex triples, degenerate ones left out. */
  readonly tris: Uint32Array
  /** Mean arc lengths in metres along u and v, for the atlas. */
  readonly width: number
  readonly height: number
  /** Atlas UVs, filled by packAtlas. */
  uv?: Float32Array
  /** A flat colour, for vertex-coloured fittings. */
  color?: number
}
export interface GridOptions {
  /** A point inside the solid, or one per grid point: the patch is turned so its normals face away from it. */
  inside?: P3 | ((u: number, v: number) => P3)
  /** u wraps around: the first and last columns are the same seam. */
  wrap?: boolean
  /** Turn the normals the other way after any inside test. */
  flip?: boolean
}

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (x: number, a = 0, b = 1) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const sgnPow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e

/** A monotone cubic through (x, y) pairs (Fritsch and Carlson): no overshoot between stations. */
export function monotone(xs: readonly number[], ys: readonly number[]) {
  const n = xs.length
  const d: number[] = [], m: number[] = new Array(n).fill(0)
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  m[0] = d[0]
  m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i] }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0] + m[0] * (x - xs[0])
    if (x >= xs[n - 1]) return ys[n - 1] + m[n - 1] * (x - xs[n - 1])
    let i = 0
    while (x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1]
  }
}
/** Piecewise linear through (x, y) pairs, clamped at both ends. */
export function polyline(points: readonly (readonly number[])[]) {
  return (x: number) => {
    if (x <= points[0][0]) return points[0][1]
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, y0] = points[i], [x1, y1] = points[i + 1]
      if (x <= x1) return lerp(y0, y1, (x - x0) / (x1 - x0))
    }
    return points[points.length - 1][1]
  }
}

// ---------- the grid builder ----------
export function grid(part: Part, side: number, cols: number, rows: number, f: (u: number, v: number) => P3,
  options: GridOptions = {}): Patch {
  const w = cols + 1, count = w * (rows + 1)
  const pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3)
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const p = f(i / cols, j / rows), k = (j * w + i) * 3
    pos[k] = p[0]; pos[k + 1] = p[1]; pos[k + 2] = p[2]
  }
  const at = (i: number, j: number, c: number) => pos[(j * w + i) * 3 + c]
  const a = new T.Vector3(), b = new T.Vector3(), n = new T.Vector3()
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    let i0 = Math.max(0, i - 1), i1 = Math.min(cols, i + 1)
    if (options.wrap && (i === 0 || i === cols)) { i0 = cols - 1; i1 = 1 }
    const j0 = Math.max(0, j - 1), j1 = Math.min(rows, j + 1)
    a.set(at(i1, j, 0) - at(i0, j, 0), at(i1, j, 1) - at(i0, j, 1), at(i1, j, 2) - at(i0, j, 2))
    b.set(at(i, j1, 0) - at(i, j0, 0), at(i, j1, 1) - at(i, j0, 1), at(i, j1, 2) - at(i, j0, 2))
    n.crossVectors(a, b)
    // At a pole one direction collapses. Borrow the next row or column.
    for (let step = 1; n.lengthSq() < 1e-14 && step < 4; step++) {
      const jj = j === 0 ? Math.min(rows, step) : j === rows ? Math.max(0, rows - step) : j
      const ii = i === 0 ? Math.min(cols, step) : i === cols ? Math.max(0, cols - step) : i
      a.set(at(i1, jj, 0) - at(i0, jj, 0), at(i1, jj, 1) - at(i0, jj, 1), at(i1, jj, 2) - at(i0, jj, 2))
      b.set(at(ii, j1, 0) - at(ii, j0, 0), at(ii, j1, 1) - at(ii, j0, 1), at(ii, j1, 2) - at(ii, j0, 2))
      n.crossVectors(a, b)
    }
    n.normalize()
    const k = (j * w + i) * 3
    nrm[k] = n.x; nrm[k + 1] = n.y; nrm[k + 2] = n.z
  }
  let flip = !!options.flip
  const inside = options.inside
  if (inside) {
    let score = 0
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const k = (j * w + i) * 3
      const [x, y, z] = typeof inside === 'function' ? inside(i / cols, j / rows) : inside
      score += Math.sign(nrm[k] * (pos[k] - x) + nrm[k + 1] * (pos[k + 1] - y) + nrm[k + 2] * (pos[k + 2] - z))
    }
    if (score < 0) flip = !flip
  }
  if (flip) for (let k = 0; k < nrm.length; k++) nrm[k] = -nrm[k]
  const tris: number[] = []
  const area = (p: number, q: number, r: number) => {
    a.set(pos[q * 3] - pos[p * 3], pos[q * 3 + 1] - pos[p * 3 + 1], pos[q * 3 + 2] - pos[p * 3 + 2])
    b.set(pos[r * 3] - pos[p * 3], pos[r * 3 + 1] - pos[p * 3 + 1], pos[r * 3 + 2] - pos[p * 3 + 2])
    return n.crossVectors(a, b).length()
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const p = j * w + i, d = p + w
    for (const [x, y, z] of [[p, p + 1, d], [d, p + 1, d + 1]]) {
      if (area(x, y, z) < 1e-9) continue
      if (flip) tris.push(x, z, y)
      else tris.push(x, y, z)
    }
  }
  // Mean arc lengths for metric UVs.
  let width = 0, height = 0
  for (let j = 0; j <= rows; j++) for (let i = 0; i < cols; i++)
    width += Math.hypot(at(i + 1, j, 0) - at(i, j, 0), at(i + 1, j, 1) - at(i, j, 1), at(i + 1, j, 2) - at(i, j, 2))
  for (let i = 0; i <= cols; i++) for (let j = 0; j < rows; j++)
    height += Math.hypot(at(i, j + 1, 0) - at(i, j, 0), at(i, j + 1, 1) - at(i, j, 1), at(i, j + 1, 2) - at(i, j, 2))
  return {part, side, cols, rows, pos, nrm, tris: new Uint32Array(tris), width: width / (rows + 1), height: height / (cols + 1)}
}

/** Mirror a starboard patch to port: x negated, winding and normals kept facing out. */
export function mirrored(p: Patch): Patch {
  const pos = p.pos.slice(), nrm = p.nrm.slice(), tris = p.tris.slice()
  for (let k = 0; k < pos.length; k += 3) { pos[k] = -pos[k]; nrm[k] = -nrm[k] }
  for (let k = 0; k < tris.length; k += 3) { const t = tris[k + 1]; tris[k + 1] = tris[k + 2]; tris[k + 2] = t }
  return {...p, side: -p.side, pos, nrm, tris, uv: undefined}
}

// ---------- atlas ----------
/**
 * Give every patch its own rectangle at one shared texel size, in rows of
 * rectangles. UVs follow the mean arc length along each grid direction.
 * Returns the metres per texel that fitted.
 */
export function packAtlas(patches: readonly Patch[], size: number, pad = 4) {
  const area = patches.reduce((sum, p) => sum + p.width * p.height, 0)
  let texel = Math.sqrt(area / (size * size * .8))
  for (let attempt = 0; attempt < 40; attempt++, texel *= 1.04) {
    const rects = place(patches, size, texel, pad)
    if (!rects) continue
    patches.forEach((p, n) => {
      const [x0, y0, w, h] = rects[n]
      const cw = p.cols + 1
      const at = (i: number, j: number, c: number) => p.pos[(j * cw + i) * 3 + c]
      const us = [0], vs = [0]
      for (let i = 0; i < p.cols; i++) {
        let s = 0
        for (let j = 0; j <= p.rows; j++) s += Math.hypot(at(i + 1, j, 0) - at(i, j, 0), at(i + 1, j, 1) - at(i, j, 1), at(i + 1, j, 2) - at(i, j, 2))
        us.push(us[i] + s / (p.rows + 1) + 1e-6)
      }
      for (let j = 0; j < p.rows; j++) {
        let s = 0
        for (let i = 0; i <= p.cols; i++) s += Math.hypot(at(i, j + 1, 0) - at(i, j, 0), at(i, j + 1, 1) - at(i, j, 1), at(i, j + 1, 2) - at(i, j, 2))
        vs.push(vs[j] + s / (p.cols + 1) + 1e-6)
      }
      const uv = new Float32Array((p.cols + 1) * (p.rows + 1) * 2)
      for (let j = 0; j <= p.rows; j++) for (let i = 0; i <= p.cols; i++) {
        const k = (j * cw + i) * 2
        uv[k] = (x0 + pad + us[i] / us[p.cols] * (w - 2 * pad)) / size
        uv[k + 1] = (y0 + pad + vs[j] / vs[p.rows] * (h - 2 * pad)) / size
      }
      p.uv = uv
    })
    return texel
  }
  throw new Error('Spitfire atlas does not fit')
}
function place(patches: readonly Patch[], size: number, texel: number, pad: number) {
  const dims = patches.map((p, i) => ({i, w: Math.ceil(p.width / texel) + 2 * pad, h: Math.ceil(p.height / texel) + 2 * pad}))
  for (const d of dims) if (d.w > size) { const t = d.w; d.w = Math.min(size, t) }
  const order = [...dims].sort((a, b) => b.h - a.h)
  const rects: [number, number, number, number][] = []
  let x = 0, y = 0, shelf = 0
  for (const d of order) {
    if (d.w > size || d.h > size) return
    if (x + d.w > size) { y += shelf; x = 0; shelf = 0 }
    if (y + d.h > size) return
    rects[d.i] = [x, y, d.w, d.h]
    x += d.w
    shelf = Math.max(shelf, d.h)
  }
  return rects
}

export const tinted = (p: Patch, color: number): Patch => ({...p, color})

/** One BufferGeometry from patches: position, normal and, when packed, uv; colour when any patch has one. */
export function geometryOf(patches: readonly Patch[], offset?: readonly number[]) {
  let vertices = 0, indices = 0
  for (const p of patches) { vertices += p.pos.length / 3; indices += p.tris.length }
  const pos = new Float32Array(vertices * 3), nrm = new Float32Array(vertices * 3), uv = new Float32Array(vertices * 2)
  const colored = patches.some(p => p.color !== undefined)
  const rgb = colored ? new Float32Array(vertices * 3) : undefined
  const index = new Uint32Array(indices)
  const tint = new T.Color()
  let v = 0, i = 0
  for (const p of patches) {
    pos.set(p.pos, v * 3)
    nrm.set(p.nrm, v * 3)
    if (p.uv) uv.set(p.uv, v * 2)
    if (rgb) {
      tint.setHex(p.color ?? 0xffffff)
      for (let k = 0; k < p.pos.length / 3; k++) rgb.set([tint.r, tint.g, tint.b], (v + k) * 3)
    }
    for (let k = 0; k < p.tris.length; k++) index[i + k] = p.tris[k] + v
    v += p.pos.length / 3
    i += p.tris.length
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nrm, 3))
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  if (rgb) g.setAttribute('color', new T.BufferAttribute(rgb, 3))
  g.setIndex(new T.BufferAttribute(index, 1))
  if (offset) g.translate(-offset[0], -offset[1], -offset[2])
  g.computeBoundingSphere()
  return g
}

// ---------- fuselage ----------
const L = levelLift
const stations = S.fuselage_stations
const zs = stations.map(s => s.z)
const deckOf = (s: typeof stations[number]) => 'loft_top' in s ? s.loft_top : s.top
const topLine = monotone(zs, stations.map(deckOf))
const bottomLine = monotone(zs, stations.map(s => s.bottom))
const widthLine = monotone(zs, stations.map(s => s.halfwidth))
const powerLine = monotone(zs, stations.map(s => s.exponent))
export const sill = S.fuselage_notes.sill_y
export const fuselageEnds = [zs[0], zs[zs.length - 1]] as const

/** The super-ellipse fuselage section at z, D-frame heights. */
export function section(z: number) {
  const top = topLine(z), bottom = bottomLine(z)
  const y0 = top - .45 * (top - bottom)
  return {top, bottom, y0, up: top - y0, down: y0 - bottom, hw: widthLine(z), n: powerLine(z)}
}
/** Half-width of the fuselage at height y (D-frame), 0 above or below it. */
export function fuselageHalfWidth(z: number, y: number) {
  const s = section(z)
  const t = y >= s.y0 ? (y - s.y0) / s.up : (s.y0 - y) / s.down
  if (t >= 1) return 0
  return s.hw * (1 - t ** s.n) ** (1 / s.n)
}
/** The point at angle a (0 bottom, pi/2 starboard, pi top), level frame. */
export function fuselagePoint(z: number, a: number): P3 {
  const s = section(z)
  const c = -Math.cos(a)
  const x = s.hw * sgnPow(Math.sin(a), 2 / s.n)
  const y = s.y0 + (c > 0 ? s.up : s.down) * sgnPow(c, 2 / s.n)
  return [x, y + L, z]
}

// Cockpit openings: inside them the top of the section dips into a dark tub.
const openings = [S.fuselage_notes.front_opening_z, S.fuselage_notes.rear_opening_z]
const floor = S.fuselage_notes.interior_tub_floor_y
/** 1 inside a cockpit opening, easing to 0 over 4 cm at its ends. */
export function tubDepth(z: number) {
  let d = 0
  for (const [a, b] of openings) d = Math.max(d, smooth(z, a, a + .04) * (1 - smooth(z, b - .04, b)))
  return d
}
/** The fuselage with its cockpit tubs: angle a around, D-frame z. */
export function hullPoint(z: number, a: number): P3 {
  const p = fuselagePoint(z, a)
  const d = tubDepth(z)
  if (!d) return p
  const s = section(z)
  if (sill >= s.top) return p
  // The angles where the section crosses the sill.
  const c = ((sill - s.y0) / s.up) ** (s.n / 2)
  const as = Math.acos(-c)
  if (a <= as || a >= 2 * Math.PI - as) return p
  const xs = s.hw * Math.sin(as) ** (2 / s.n)
  // The U: a 2 cm lip, the wall down to the floor, the floor across.
  const lip = .02, xw = xs - lip, wall = sill - floor
  const length = 2 * (lip + wall) + 2 * xw
  let q = (a - as) / (2 * Math.PI - 2 * as) * length
  let x: number, y: number
  if (q < lip) { x = xs - q; y = sill }
  else if ((q -= lip) < wall) { x = xw; y = sill - q }
  else if ((q -= wall) < 2 * xw) { x = xw - q; y = floor }
  else if ((q -= 2 * xw) < wall) { x = -xw; y = floor + q }
  else { x = -xw - (q - wall); y = sill }
  return [lerp(p[0], x, d), lerp(p[1], y + L, d), z]
}

// ---------- wing ----------
const W = S.wing
const tanDihedral = Math.tan(deg(W.dihedral_deg))
/** The wing station at eta, from the planform rules the table was made from. */
export function wingStation(eta: number) {
  const e = clamp(eta)
  const chord = Math.max(.1, W.root_chord * Math.sqrt(Math.max(0, 1 - e * e)))
  const le = W.z_ref - W.ref_line_chord_fraction * chord
  return {
    eta: e, x: e * W.half_span, chord, le, te: le + chord,
    y: W.y_spar_root + e * W.half_span * tanDihedral,
    tc: lerp(.13, .094, e), twist: deg(lerp(W.incidence_root_deg, W.incidence_tip_deg, e)),
  }
}
/** NACA 4-digit thickness (half, unit chord) with the trailing edge kept 4.4 mm thick in metres. */
export const thickness = (x: number, tc: number) =>
  5 * tc * (.2969 * Math.sqrt(Math.max(0, x)) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1015 * x ** 4)
const camber = (x: number) => {
  const m = .02, p = .2
  return x < p ? m / (p * p) * (2 * p * x - x * x) : m / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x)
}
/** Chord fraction around the section: s 0 trailing edge upper, .5 leading edge, 1 trailing edge lower. */
export const aroundChord = (s: number) => (1 + Math.cos(2 * Math.PI * s)) / 2
/** A wing surface point, level frame; upper or lower at chord fraction x, closing over the last 1 % of span. */
export function wingSurface(side: number, eta: number, x: number, upper: boolean): P3 {
  const st = wingStation(eta)
  const close = eta > .99 ? Math.sqrt(clamp((1 - eta) / .01)) : 1
  const half = (thickness(x, st.tc) + .0022 / st.chord * x) * close
  const yc = camber(x) * close
  const dz = (x - W.ref_line_chord_fraction) * st.chord, dy = (yc + (upper ? half : -half)) * st.chord
  const c = Math.cos(st.twist), s = Math.sin(st.twist)
  return [side * st.x, st.y + L + dy * c - dz * s, W.z_ref + dz * c + dy * s]
}
export function wingPoint(side: number, eta: number, s: number): P3 {
  return wingSurface(side, eta, aroundChord(s), s < .5)
}
/** Height of the wing's upper or lower skin at span x and z, level frame (undefined off the chord). */
export function wingSkinY(x: number, z: number, upper: boolean) {
  const st = wingStation(Math.abs(x) / W.half_span)
  let f = clamp((z - st.le) / st.chord)
  // The twist moves the chord slightly; two fixed-point steps find the station point at z.
  for (let k = 0; k < 3; k++) {
    const p = wingSurface(1, st.eta, f, upper)
    f = clamp(f + (z - p[2]) / st.chord)
  }
  return wingSurface(1, st.eta, f, upper)[1]
}

// ---------- tail ----------
const TP = S.tailplane
const tailLe = polyline(TP.le), tailTe = polyline(TP.te)
export const elevatorHinge = TP.le[0][1] + TP.elevator_hinge_fraction * (TP.te[0][1] - TP.le[0][1])
export function tailplanePoint(x: number, z: number, upper: boolean): P3 {
  const a = Math.abs(x), le = tailLe(a), te = tailTe(a), chord = Math.max(.02, te - le)
  const tc = lerp(.09, .07, a / TP.half_span)
  const xc = clamp((z - le) / chord)
  const close = a > TP.half_span - .015 ? Math.sqrt(clamp((TP.half_span - a) / .015)) : 1
  const half = (thickness(xc, tc) * chord + .0022 * xc) * close
  return [x, TP.y + L + (upper ? half : -half), z]
}
export const tailplaneEdges = (x: number) => [tailLe(Math.abs(x)), tailTe(Math.abs(x))] as const

const fin = S.fin_rudder_side_profile
const top = fin.reduce((best, p, i) => p[1] > fin[best][1] ? i : best, 0)
const bottom = fin.reduce((best, p, i) => p[1] < fin[best][1] ? i : best, 0)
// Both edges run up from the lowest point of the rudder to the top of the fin.
const frontAt = polyline([fin[bottom], ...fin.slice(bottom + 1), ...fin.slice(0, top + 1)].map(([z, y]) => [y, z]))
const backAt = polyline(fin.slice(top, bottom + 1).reverse().map(([z, y]) => [y, z]))
export const finSpan = [Math.min(...fin.map(p => p[1])), fin[top][1]] as const
const [h0, h1] = S.rudder_hinge
export const rudderHinge = (y: number) => lerp(h1[0], h0[0], (y - h1[1]) / (h0[1] - h1[1]))
export const finEdges = (y: number) => [frontAt(y), backAt(y)] as const
/** The fin and rudder: a symmetric section, .11 m thick at the root and .04 at the top. */
export function finPoint(y: number, z: number, side: number): P3 {
  const [front, back] = finEdges(y)
  const chord = Math.max(.02, back - front)
  const xc = clamp((z - front) / chord)
  const t = lerp(.11, .04, clamp((y - .53) / (finSpan[1] - .53)))
  const close = y > finSpan[1] - .02 ? Math.sqrt(clamp((finSpan[1] - y) / .02)) : 1
  const half = (thickness(xc, .12) / thickness(.3, .12) * t / 2 + .0022 * xc) * close
  return [side * half, y + L, z]
}

// ---------- hoods ----------
const C = S.canopy
export const hoodProfiles = {
  windscreen: monotone(C.windscreen_fixed.map(p => p[0]), C.windscreen_fixed.map(p => p[1])),
  front: monotone(C.front_hood_sliding.map(p => p[0]), C.front_hood_sliding.map(p => p[1])),
  middle: monotone(C.mid_section_fixed.profile.map(p => p[0]), C.mid_section_fixed.profile.map(p => p[1])),
  rear: monotone(C.rear_hood_sliding.map(p => p[0]), C.rear_hood_sliding.map(p => p[1])),
}
const hoodPower = 2.6
/** The rear hood rides the sill to z 2.6, then the fuselage top line up to .52 at its tail. */
export function hoodBase(z: number) {
  return z <= 2.6 ? sill : lerp(sill, .52, smooth(z, 2.6, 3.5))
}
/** A hood cross-section: phi 0 at the starboard sill, pi/2 at the peak, pi at the port sill. */
export function hoodPoint(z: number, phi: number, peak: number, base: number = sill, halfWidth: number = C.hood_half_width_at_sill): P3 {
  const height = Math.max(.002, peak - base)
  return [halfWidth * sgnPow(Math.cos(phi), 2 / hoodPower), base + height * Math.abs(Math.sin(phi)) ** (2 / hoodPower) + L, z]
}
/** Half-width of a hood at height y: the super-ellipse of the spec. */
export function hoodHalfWidth(y: number, peak: number, base: number = sill, halfWidth: number = C.hood_half_width_at_sill) {
  const t = clamp((y - base) / (peak - base))
  return halfWidth * (1 - t ** hoodPower) ** (1 / hoodPower)
}

// ---------- the wing-root fillet ----------
const F = S.wing_fillet
/** Wing-root fillet offset onto the wing and radius up the fuselage, by z. */
export function filletSize(z: number) {
  const root = wingStation(0)
  const t = clamp((z - root.le) / (root.te - root.le))
  const fade = 1 - smooth(z, root.te, F.ends_at_z)
  const offset = (z < F.offset_m.max_at_z ? lerp(F.offset_m.leading_edge, F.offset_m.max, smooth(z, root.le, F.offset_m.max_at_z)) : F.offset_m.max) * fade
  const radius = lerp(F.radius_m.leading_edge, F.radius_m.trailing_edge, smooth(t, 0, 1)) * fade
  return {offset, radius}
}
/** Where the wing's upper skin meets the fuselage side at z: x and y, level frame. */
export function rootJoint(z: number) {
  const root = wingStation(0)
  const zz = Math.min(z, root.te - .002)
  let x = .25
  for (let k = 0; k < 12; k++) {
    const y = wingSkinY(x, zz, true) - L
    const w = fuselageHalfWidth(z, y)
    x = lerp(x, w, .7)
  }
  return {x, y: wingSkinY(x, zz, true)}
}
