import * as T from 'three'
import { machinery, tones, type Tone } from './machine-finish'
import { Parts, tau, type Point } from './story-machinery-parts'

// The same words as Parts (a box, a bar, a pipe, a side elevation), spoken by a
// workshop: every sheet has a folded edge that catches the light, every shaft a
// chamfer, and paint is worn off where it would be. One draw for each moving
// assembly, as before. settle() then finds out how much sky every corner sees.

type Tint = Tone
// The palette of story-machinery-parts.ts and roadworks-machines-parts.ts. Metal and rubber are what they are; the rest is paint.
const stuff = new Map<number, Tint>([
  [0xa9bac4, 'zinc'], [0x627482, 'galvanised'], [0x9dabaf, 'zinc'], [0x8a939c, 'steel'], [0xb3c6d3, 'steel'], [0xdce8ef, 'polished'], [0x43525f, 'iron'],
  [0x303e4d, 'crackle'], [0x141c26, 'black'], [0x172230, 'black'], [0x202833, 'crackle'], [0x3e4854, 'cast'],
  [0x131722, 'rubber'], [0x272933, 'rubber'], [0x30343b, 'rubber'],
])
const soft = (hex: number) => stuff.get(hex) === 'rubber'

/** Corners, faces and how worn each corner is, put together by hand. */
class Shape {
  private readonly at: number[] = []
  private readonly facing: number[] = []
  private readonly worn: number[] = []
  private readonly faces: number[] = []
  get size() { return this.worn.length }
  point(x: number, y: number, z: number, nx: number, ny: number, nz: number, wear: number) {
    this.at.push(x, y, z)
    this.facing.push(nx, ny, nz)
    return this.worn.push(wear) - 1
  }
  /** Turned over when it would face away from its own corners. */
  face(a: number, b: number, c: number) {
    const { at, facing } = this, v = (i: number, k: number) => at[3 * i + k]
    const ux = v(b, 0) - v(a, 0), uy = v(b, 1) - v(a, 1), uz = v(b, 2) - v(a, 2), wx = v(c, 0) - v(a, 0), wy = v(c, 1) - v(a, 1), wz = v(c, 2) - v(a, 2)
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx
    if (nx * nx + ny * ny + nz * nz < 1e-16) return
    const n = (k: number) => facing[3 * a + k] + facing[3 * b + k] + facing[3 * c + k]
    if (nx * n(0) + ny * n(1) + nz * n(2) < 0) this.faces.push(a, c, b)
    else this.faces.push(a, b, c)
  }
  quad(a: number, b: number, c: number, d: number) {
    this.face(a, b, c)
    this.face(a, c, d)
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.at, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.facing, 3))
    g.setAttribute('wear', new T.Float32BufferAttribute(this.worn, 1))
    return g.setIndex(this.faces)
  }
}

const rim = .58, slim = .34
/** A box with a folded edge: 188 triangles for a panel, 44 for a slat. */
export function pressed(size: Point, fold = 0) {
  const least = Math.min(...size), c = Math.min(.49 * least, fold || T.MathUtils.clamp(.09 * least, .0015, .011)), shape = new Shape()
  // Where the grid has lines on each axis. A long side gets a second line inside, so that the wear stays at the edge.
  const lines = size.map(s => {
    const h = s / 2, i = T.MathUtils.clamp(.16 * s, .012, .06)
    return s > .28 && h - c - i > .012 ? [-h + c, -h + c + i, h - c - i, h - c] : [-h + c, h - c]
  })
  const grid = new Map<string, number>()
  for (const axis of [0, 1, 2]) for (const side of [-1, 1]) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, a = lines[u], b = lines[v]
    const id: number[][] = a.map((p, i) => b.map((q, j) => {
      const at = [0, 0, 0], n = [0, 0, 0]
      at[axis] = side * size[axis] / 2; at[u] = p; at[v] = q; n[axis] = side
      const edge = (k: number, list: number[]) => k && k < list.length - 1 ? 0 : list.length > 2 ? rim : slim
      const index = shape.point(at[0], at[1], at[2], n[0], n[1], n[2], Math.max(edge(i, a), edge(j, b)))
      const cell = [0, 0, 0]
      cell[u] = i; cell[v] = j; cell[axis] = side < 0 ? 0 : lines[axis].length - 1
      grid.set(axis + ':' + cell, index)
      return index
    }))
    for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) shape.quad(id[i - 1][j - 1], id[i][j - 1], id[i][j], id[i - 1][j])
  }
  const spot = (axis: number, cell: number[]) => grid.get(axis + ':' + cell)!
  for (const along of [0, 1, 2]) for (const p of [0, 1]) for (const q of [0, 1]) {
    const u = (along + 1) % 3, v = (along + 2) % 3
    for (let k = 1; k < lines[along].length; k++) {
      const at = (i: number) => { const cell = [0, 0, 0]; cell[along] = i; cell[u] = p * (lines[u].length - 1); cell[v] = q * (lines[v].length - 1); return cell }
      shape.quad(spot(u, at(k - 1)), spot(u, at(k)), spot(v, at(k)), spot(v, at(k - 1)))
    }
  }
  for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) {
    const cell = [x, y, z].map((s, k) => s * (lines[k].length - 1))
    shape.face(spot(0, cell), spot(1, cell), spot(2, cell))
  }
  return shape.build()
}

/** A shaft along y from -length / 2 to length / 2, chamfered at both ends. */
export function turned(r0: number, r1: number, length: number, around: number) {
  const shape = new Shape(), h = length / 2, c = Math.min(.22 * Math.min(r0, r1) + .001, .2 * length, .009), i = Math.min(.05, .22 * length)
  const lean = (r0 - r1) / length, k = 1 / Math.hypot(1, lean), ends = length > .5 * Math.min(r0, r1) ? rim : slim
  const rows: [number, number, number, number, number][] = [[Math.max(0, r0 - c), -h, 0, -1, ends]]
  if (r0 > .05) rows.unshift([r0 * .55, -h, 0, -1, .1])
  rows.push([r0, -h + c, k, k * lean, ends * .8])
  if (length > .16) rows.push([r0 - lean * i, -h + c + i, k, k * lean, .08], [r1 + lean * i, h - c - i, k, k * lean, .08])
  rows.push([r1, h - c, k, k * lean, ends * .8], [Math.max(0, r1 - c), h, 0, 1, ends])
  if (r1 > .05) rows.push([r1 * .55, h, 0, 1, .1])
  const lines = rows.map(([r, y, side, up, wear]) => Array.from({ length: around + 1 }, (_, j) => {
    const a = j / around * 2 * Math.PI, x = Math.sin(a), z = Math.cos(a)
    return shape.point(r * x, y, r * z, side * x, up, side * z, wear)
  }))
  for (let row = 1; row < lines.length; row++) for (let j = 0; j < around; j++) shape.quad(lines[row - 1][j], lines[row - 1][j + 1], lines[row][j + 1], lines[row][j])
  for (const [line, y, up] of [[lines[0], -h, -1], [lines[lines.length - 1], h, 1]] as const) {
    const middle = shape.point(0, y, 0, 0, up, 0, .1)
    for (let j = 0; j < around; j++) shape.face(line[j], line[j + 1], middle)
  }
  return shape.build()
}

/** The head of a bolt on its washer, along y. Flat on six sides. */
export function bolt(r: number, length: number) {
  const shape = new Shape(), h = length / 2, w = Math.min(.3 * length, .2 * r), c = Math.min(.12 * r, .2 * length)
  const ring = (radius: number, y: number, side: number, up: number, count: number, wear: number) => Array.from({ length: count }, (_, j) => {
    const a = j / count * 2 * Math.PI, x = Math.sin(a), z = Math.cos(a)
    return shape.point(radius * x, y, radius * z, side * x, up, side * z, wear)
  })
  const lap = (a: number[], b: number[]) => a.forEach((_, j) => { const n = (j + 1) % a.length; shape.quad(a[j], a[n], b[n], b[j]) })
  // Both ends, for whoever is seen from behind.
  const washer = [ring(1.18 * r, -h, 1, 0, 12, .3), ring(1.18 * r, -h + w, 1, 0, 12, .3)], top = ring(1.18 * r, -h + w, 0, 1, 12, .3), hole = ring(.6 * r, -h + w, 0, 1, 12, .1)
  lap(washer[0], washer[1])
  lap(top, hole)
  for (let j = 0; j < 6; j++) {
    const a = (j + .5) / 3 * Math.PI, corner = (q: number, y: number, radius: number, up = 0) => {
      const b = (j + q) / 3 * Math.PI
      return shape.point(radius * Math.sin(b), y, radius * Math.cos(b), up ? 0 : Math.sin(a), up, up ? 0 : Math.cos(a), .55)
    }
    shape.quad(corner(0, -h + w, r), corner(1, -h + w, r), corner(1, h - c, r), corner(0, h - c, r))
    shape.quad(corner(0, h - c, r, .7), corner(1, h - c, r, .7), corner(1, h, .84 * r, 1), corner(0, h, .84 * r, 1))
    shape.face(corner(0, h, .84 * r, 1), corner(1, h, .84 * r, 1), shape.point(0, h, 0, 0, 1, 0, .3))
  }
  return shape.build()
}

type Flat = [number, number]
/** A plate cut to an outline, thick along x from -width / 2 to width / 2, its edges dressed with a file. Points are (z, y). */
export function cut(outline: readonly Flat[], width: number, bevel: number, round = .009) {
  const turn = T.ShapeUtils.area(outline.map(([z, y]) => new T.Vector2(z, y))) < 0 ? [...outline].reverse() : outline
  const p = turn.filter(([z, y], i) => { const [a, b] = turn[(i + turn.length - 1) % turn.length]; return Math.hypot(z - a, y - b) > 1e-5 }), n = p.length
  const out = p.map(([z, y], i): Flat => { const [a, b] = p[(i + 1) % n], l = Math.hypot(a - z, b - y); return [(b - y) / l, -(a - z) / l] })
  const long = p.map(([z, y], i) => Math.hypot(p[(i + 1) % n][0] - z, p[(i + 1) % n][1] - y))
  const mitre = (i: number, d: number): Flat => {
    const a = out[(i + n - 1) % n], b = out[i], k = d / Math.max(.35, 1 + a[0] * b[0] + a[1] * b[1])
    return [p[i][0] + (a[0] + b[0]) * k, p[i][1] + (a[1] + b[1]) * k]
  }
  // The flat of the plate starts a little way in, unless the plate is too narrow for that.
  let inner: Flat[] = p, inset = 0
  for (const d of [.05, .025, .012, .006]) {
    const tried = p.map((_, i) => mitre(i, -d))
    if (!tried.every(([z, y], i) => { const [a, b] = tried[(i + 1) % n], q = p[(i + 1) % n]; return (a - z) * (q[0] - p[i][0]) + (b - y) * (q[1] - p[i][1]) > .1 * long[i] ** 2 })) continue
    if (T.ShapeUtils.area(tried.map(([z, y]) => new T.Vector2(z, y))) <= 0) continue
    inner = tried
    inset = d
    break
  }
  const shape = new Shape(), chamfer = bevel || Math.min(.004, .2 * width), X = width / 2 + bevel, grow = bevel ? bevel : 0, low = Math.min(.05, .2 * width)
  // Round every corner by two points that share its edges' normals; a gentle bend keeps one.
  const loop: { at: Flat, n: Flat, i: number }[] = []
  for (let i = 0; i < n; i++) {
    const a = out[(i + n - 1) % n], b = out[i], bend = a[0] * b[0] + a[1] * b[1]
    if (bend > .9) { const l = Math.hypot(a[0] + b[0], a[1] + b[1]); loop.push({ at: p[i], n: [(a[0] + b[0]) / l, (a[1] + b[1]) / l], i }); continue }
    const before = Math.min(round, .3 * long[(i + n - 1) % n]), after = Math.min(round, .3 * long[i])
    loop.push({ at: [p[i][0] + a[1] * before, p[i][1] - a[0] * before], n: a, i }, { at: [p[i][0] - b[1] * after, p[i][1] + b[0] * after], n: b, i })
  }
  const sides: number[][] = []
  for (const side of [-1, 1]) {
    const x = side * X, cap = loop.map(({ at, n: m }) => shape.point(x, at[1] - (grow ? 0 : m[1] * chamfer), at[0] - (grow ? 0 : m[0] * chamfer), side, 0, 0, inset ? rim : slim))
    const flat = inner.map(([z, y]) => shape.point(x, y, z, side, 0, 0, inset ? 0 : slim))
    if (inset) loop.forEach(({ i }, j) => { const k = (j + 1) % loop.length; shape.quad(cap[j], cap[k], flat[loop[k].i], flat[i]) })
    const corners = inset ? flat : cap, ring = inset ? inner : loop.map(({ at }) => at)
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(ring.map(([z, y]) => new T.Vector2(z, y)), [])) shape.face(corners[a], corners[b], corners[c])
    const wall = (from: number, wear: number) => loop.map(({ at, n: m }) => shape.point(side * from, at[1] + m[1] * grow, at[0] + m[0] * grow, 0, m[1], m[0], wear))
    const edge = wall(X - chamfer, width > .08 ? rim : slim)
    const lap = (a: number[], b: number[]) => a.forEach((_, j) => { const k = (j + 1) % a.length; shape.quad(a[j], a[k], b[k], b[j]) })
    lap(cap, edge)
    if (width > .08) { const inside = wall(X - chamfer - low, .06); lap(edge, inside); sides.push(inside) } else sides.push(edge)
  }
  sides[0].forEach((_, j) => { const k = (j + 1) % loop.length; shape.quad(sides[0][j], sides[0][k], sides[1][k], sides[1][j]) })
  return shape.build()
}

/** Turned about x: points are (x, r), a crease where the outline bends hard. side -1 for the left hand of a pair. */
export function spun(outline: readonly Flat[], around: number, side = 1) {
  const shape = new Shape(), n = outline.length
  const ways = outline.slice(1).map(([x, r], i): Flat => { const dx = x - outline[i][0], dr = r - outline[i][1], l = Math.hypot(dx, dr) || 1; return [-dr / l, dx / l] })
  const rows: [number, number, number, number, number][] = []
  outline.forEach(([x, r], i) => {
    const a = ways[Math.max(0, i - 1)], b = ways[Math.min(n - 2, i)], l = Math.hypot(a[0] + b[0], a[1] + b[1])
    if (i && i < n - 1 && a[0] * b[0] + a[1] * b[1] < .72) rows.push([x, r, ...a, .8], [x, r, ...b, .8])
    else rows.push([x, r, (a[0] + b[0]) / l, (a[1] + b[1]) / l, .12])
  })
  const lines = rows.map(([x, r, nx, nr, wear]) => Array.from({ length: around + 1 }, (_, j) => {
    const t = j / around * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t)
    return shape.point(side * x, r * c, r * s, side * nx, nr * c, nr * s, wear)
  }))
  for (let row = 1; row < lines.length; row++) {
    if (rows[row][0] === rows[row - 1][0] && rows[row][1] === rows[row - 1][1]) continue
    for (let j = 0; j < around; j++) shape.quad(lines[row - 1][j], lines[row - 1][j + 1], lines[row][j + 1], lines[row][j])
  }
  return shape.build()
}

const coats = new WeakMap<T.Object3D, T.Material>()
/** One coat of paint, dirt and wear for a whole machine: the node at the top of the tree keeps it. */
function coatOf(node: T.Object3D, age: number) {
  while (node.parent) node = node.parent
  const have = coats.get(node) ?? machinery(age)
  coats.set(node, have)
  return have
}

/** How much a machine has been through: 0 is new, 1 is half a century on a farm. */
export const age = .52

export class Machined extends Parts {
  private readonly tints: Tint[] = []
  private along = 0
  /** worn: how much of the wear shows. 0 for plastic film and new timber. */
  constructor(private readonly worn = 1) { super() }
  add(hex: number, g: T.BufferGeometry, tint: Tint = stuff.get(hex) ?? 'own') {
    super.add(hex, this.along ? g.translate(this.along, 0, 0) : g)
    this.tints.push(tint)
  }

  /** Whatever make() adds goes this far to the right. */
  aside(x: number, make: () => void) {
    const before = this.along
    this.along += x
    make()
    this.along = before
  }

  box(hex: number, size: Point, center: Point, r = 0, pitch = 0) {
    this.add(hex, pressed(size, r).rotateX(pitch).translate(...center))
  }

  oval(hex: number, size: Point, center: Point, pitch = 0) {
    this.add(hex, new T.SphereGeometry(1, 26, 16).scale(...size).rotateX(pitch).translate(...center))
  }

  bar(hex: number, r: number, a: Point, b: Point, segments = 10, endRadius = r) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b), length = start.distanceTo(end), most = Math.max(r, endRadius)
    const turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), end.clone().sub(start).normalize())
    const g = segments <= 8 && r < .06 && length < 2.2 * r ? bolt(r, length)
      : turned(r, endRadius, length, Math.max(segments, most < .016 ? 7 : most < .03 ? 9 : most < .07 ? 13 : most < .16 ? 20 : most < .35 ? 30 : 44))
    this.add(hex, g.applyQuaternion(turn).translate(...start.lerp(end, .5).toArray()))
  }

  pipe(hex: number, r: number, points: Point[], steps = points.length * 3) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
    this.add(hex, new T.TubeGeometry(path, Math.round(steps * 1.6), r, r < .02 ? 7 : 10))
    // A hose is pressed into a steel sleeve at both ends.
    if (stuff.get(hex) && r < .032) for (const t of [0, 1]) {
      const at = path.getPoint(t), way = path.getTangent(t).multiplyScalar(t ? -2.6 * r : 2.6 * r)
      this.bar(0xa9bac4, r * 1.3, at.toArray(), at.add(way).toArray(), 10)
    }
  }

  /** Turned about x from an outline of (x, r). */
  round(hex: number, outline: readonly Flat[], around = 40, side = 1) {
    this.add(hex, spun(outline, around, side))
  }

  /** round: how far a corner is taken back. A cutting edge has next to nothing. */
  profile(hex: number, width: number, x: number, points: [number, number][], bevel = .01, round?: number) {
    this.add(hex, cut(points, width, bevel, round).translate(x, 0, 0))
  }

  /** Cut from sheet and laid flat: the outline is (x, z), y the middle of its thickness. */
  slab(hex: number, thick: number, y: number, outline: readonly Flat[], bevel = .01) {
    this.add(hex, cut(outline.map(([x, z]): Flat => [z, -x]), thick, bevel).rotateZ(Math.PI / 2).translate(0, y, 0))
  }
  /** Cut from sheet and stood across the machine: the outline is (x, y). */
  front(hex: number, thick: number, z: number, outline: readonly Flat[], bevel = .01) {
    this.add(hex, cut(outline, thick, bevel).rotateY(Math.PI / 2).translate(0, 0, z))
  }

  /** The coat that finish() would give under this node. */
  coat(parent: T.Object3D) { return coatOf(parent, age) }

  finish(parent: T.Group, name: string, material?: T.Material) {
    // Corners of all pieces: where, which way, what of, how worn. A given material keeps the plain colours.
    const own = !material, shapes = this.take(), tints = this.tints.splice(0)
    shapes.forEach((g, i) => {
      const n = g.attributes.position.count, wear = g.attributes.wear as T.BufferAttribute | undefined, color = g.attributes.color as T.BufferAttribute
      const tint = tints[i], tone = tones.indexOf(tint)
      if (own) {
        const uv = new Float32Array(2 * n)
        for (let k = 0; k < n; k++) uv[2 * k] = tone + .04 + .9 * this.worn * (wear ? wear.getX(k) : .2)
        g.setAttribute('uv', new T.BufferAttribute(uv, 2))
        g.setAttribute('bake', new T.BufferAttribute(new Float32Array(n).fill(1), 1))
        g.setAttribute('above', new T.BufferAttribute(new Float32Array(n).fill(1), 1))
        if (tint !== 'own') for (let k = 0; k < 3 * n; k++) color.array[k] = 1
      }
      for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'color', ...(own ? ['uv', 'bake', 'above'] : [])].includes(key)) g.deleteAttribute(key)
    })
    return this.weld(shapes, parent, name, material ?? coatOf(parent, age))
  }
}

/** A wheel for a digger or a dumper, about x: a carcass with a bulge, blocks that wrap the shoulder, a dished rim, nuts and a planet hub. */
export function workWheel(g: Machined, r: number, width: number, color: number, blocks = 22) {
  const rubber = 0x131722, w = width, pitch = tau / blocks
  const half: Flat[] = [[.955, 0], [.950, .30], [.935, .42], [.880, .505], [.780, .530], [.680, .490], [.612, .400]]
  g.round(rubber, [...half.slice(1).reverse().map(([k, x]): Flat => [-x * w, k * r]), ...half.map(([k, x]): Flat => [x * w, k * r])], 56)
  for (let i = 0; i < blocks; i++) for (const s of [-1, 1]) {
    const a = (i + (s > 0 ? .5 : 0)) * pitch, deep = r * pitch * .56
    g.add(rubber, pressed([w * .47, r * .095, deep], .012 * r).rotateY(.32 * s).translate(s * w * .235, r * .953, 0).rotateX(a))
    g.add(rubber, pressed([r * .06, r * .20, deep * .92], .012 * r).rotateZ(.34 * s).translate(s * w * .492, r * .868, -.115 * w).rotateX(a))
  }
  for (const s of [-1, 1]) {
    g.round(color, [[.30 * w, .640 * r], [.455 * w, .645 * r], [.475 * w, .622 * r], [.455 * w, .598 * r], [.36 * w, .588 * r], [.30 * w, .545 * r], [.20 * w, .505 * r],
      [.17 * w, .43 * r], [.17 * w, .27 * r]], 48, s)
    g.round(0x3e4854, [[.17 * w, .275 * r], [.30 * w, .27 * r], [.335 * w, .245 * r], [.345 * w, .16 * r], [.40 * w, .15 * r], [.41 * w, .13 * r], [.41 * w, .0005]], 32, s)
    for (let i = 0; i < 10; i++) {
      const a = tau * i / 10, c = Math.cos(a), d = Math.sin(a)
      g.bar(0xa9bac4, .026 * r + .004, [s * .168 * w, .34 * r * c, .34 * r * d], [s * (.168 * w + .034 * r), .34 * r * c, .34 * r * d], 6)
      // Hand holes in the disc, where the brake drum shows.
      const m = a + tau / 20
      if (i % 2) g.add(0x202833, new T.CircleGeometry(.040 * r, 14).rotateY(s * Math.PI / 2).translate(s * (.171 * w), .445 * r * Math.cos(m), .445 * r * Math.sin(m)))
    }
    for (let i = 0; i < 6; i++) {
      const a = tau * (i + .5) / 6
      g.bar(0xa9bac4, .017 * r + .002, [s * .343 * w, .20 * r * Math.cos(a), .20 * r * Math.sin(a)], [s * (.343 * w + .02 * r), .20 * r * Math.cos(a), .20 * r * Math.sin(a)], 6)
    }
  }
}

// ---- how much sky ---------------------------------------------------------

const ways = Array.from({ length: 44 }, (_, i) => {
  const y = 1 - 2 * (i + .5) / 44, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5))
  return [r * Math.cos(a), y, r * Math.sin(a)] as const
})

/** Finds for every corner of a machine at rest how open it stands, and how high above the ground: dust lies low, and dark sits in the gaps.
    round: assemblies that turn. Their light must not turn with them, so they only see themselves. */
export function settle(root: T.Object3D, round: readonly string[] = []) {
  root.updateMatrixWorld(true)
  const home = root.matrixWorld.clone().invert(), done = new Set<T.BufferGeometry>()
  const parts: { g: T.BufferGeometry, frame: T.Matrix4 }[] = [], wheels: T.BufferGeometry[] = []
  root.traverse(node => {
    if (!(node instanceof T.Mesh) || node instanceof T.InstancedMesh || !node.geometry.attributes.above) return
    if (round.includes(node.name)) { if (!done.has(node.geometry)) wheels.push(node.geometry) }
    parts.push({ g: node.geometry, frame: new T.Matrix4().multiplyMatrices(home, node.matrixWorld) })
    done.add(node.geometry)
  })
  if (!parts.length) return
  shade(parts, parts.filter(p => !wheels.includes(p.g)), true)
  for (const g of wheels) { const own = [{ g, frame: new T.Matrix4() }]; shade(own, own, false) }
}

function shade(blocks: readonly { g: T.BufferGeometry, frame: T.Matrix4 }[], lit: typeof blocks, ground: boolean) {
  const box = new T.Box3(), piece = new T.Box3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  for (const { g, frame } of blocks) { g.computeBoundingBox(); box.union(piece.copy(g.boundingBox!).applyMatrix4(frame)) }
  const span = box.getSize(new T.Vector3()), cell = Math.max(.028, Math.max(span.x, span.y, span.z) / 110)
  box.expandByScalar(cell * 2)
  const [nx, ny, nz] = box.getSize(span).toArray().map(s => Math.ceil(s / cell) + 1), full = new Uint8Array(nx * ny * nz), o = box.min
  for (const { g, frame } of blocks) {
    const p = g.attributes.position, index = g.index!
    const spots = new Float32Array(3 * p.count)
    for (let i = 0; i < p.count; i++) a.fromBufferAttribute(p, i).applyMatrix4(frame).sub(o).divideScalar(cell).toArray(spots, 3 * i)
    for (let i = 0; i < index.count; i += 3) {
      a.fromArray(spots, 3 * index.getX(i)); b.fromArray(spots, 3 * index.getX(i + 1)); c.fromArray(spots, 3 * index.getX(i + 2))
      const n = Math.max(1, Math.ceil(Math.sqrt(Math.max(a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a))) * 1.3))
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
        const s = u / n, t = v / n, r = 1 - s - t
        full[(a.x * r + b.x * s + c.x * t | 0) + nx * ((a.y * r + b.y * s + c.y * t | 0) + ny * (a.z * r + b.z * s + c.z * t | 0))] = 1
      }
    }
  }
  const known = new Map<string, number>(), reach = Math.min(20, Math.ceil(1.1 / cell)), turn = new T.Matrix3()
  for (const { g, frame } of lit) {
    const p = g.attributes.position, n = g.attributes.normal, bake = g.attributes.bake as T.BufferAttribute, above = g.attributes.above as T.BufferAttribute
    turn.getNormalMatrix(frame)
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i).applyMatrix4(frame)
      above.setX(i, ground ? a.y : .6)
      b.fromBufferAttribute(n, i).applyMatrix3(turn).normalize()
      a.sub(o).divideScalar(cell)
      const key = [a.x * 2 | 0, a.y * 2 | 0, a.z * 2 | 0, Math.round(b.x * 2), Math.round(b.y * 2), Math.round(b.z * 2)].join()
      let open = known.get(key)
      if (open === undefined) {
        let sum = 0, all = 0
        const sx = a.x + b.x * 1.5, sy = a.y + b.y * 1.5, sz = a.z + b.z * 1.5, floor = -o.y / cell
        for (const [dx, dy, dz] of ways) {
          const w = dx * b.x + dy * b.y + dz * b.z
          if (w < .08) continue
          all += w
          let seen = 1
          for (let s = 0; s < reach; s++) {
            const x = sx + dx * s, y = sy + dy * s, z = sz + dz * s
            // The ground gives back a third of what falls on it, away from the shadow underneath.
            if (ground && y < floor) { seen = .42; break }
            if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) break
            if (full[(x | 0) + nx * ((y | 0) + ny * (z | 0))]) { seen = .55 * s / reach; break }
          }
          sum += w * seen
        }
        known.set(key, open = all ? Math.max(.05, sum / all) : 1)
      }
      bake.setX(i, open)
    }
    bake.needsUpdate = above.needsUpdate = true
  }
}
