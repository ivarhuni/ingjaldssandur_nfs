import * as T from 'three'
import type { RoomLight } from './bakery-light'
import { cols, nodes, rows } from './wool-shear'

// The fleece once the clipper has been under it: a soft sheet for each flank that
// hangs from the wool still on the sheep, turns its creamy inside out and lies
// down on the floor. It moves like thick cloth, on the processor, and the locks
// of the animal ride on it (wool-ewe.ts): what falls is the wool that was cut.
// Metres of the room.

export const thick = .05
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v

/** Legs and boots a sheet may not go through. */
export interface Post { x: number; z: number; r: number; high: number }
/** Where a sheet is to lie: away from the sheep along x, z, and on which side of that line. */
export interface Lay { x: number; z: number; beside: -1 | 1 }
/** Metres both flanks reach over the line, so that they lie as one fleece. */
const lap = .09

const links: [number, number, number][] = []
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const i = r * cols + c
  if (r + 1 < rows) links.push([i, i + cols, 1])
  if (c + 1 < cols) links.push([i, i + 1, 1])
  if (r + 1 < rows && c + 1 < cols) links.push([i, i + cols + 1, .35], [i + 1, i + cols, .35])
  if (r + 3 < rows) links.push([i, i + 3 * cols, .10])
  if (c + 3 < cols) links.push([i, i + 3, .10])
}
const from = Uint16Array.from(links, l => l[0]), to = Uint16Array.from(links, l => l[1]), firm = Float32Array.from(links, l => l[2])

/** Heights of a fleece that lies already, for the next one to lie on. */
const cell = .06, field = 48
class Heap {
  private readonly high = new Float32Array(field * field)
  constructor(private readonly x: number, private readonly z: number) {}
  add(p: Float32Array) {
    const { high } = this
    for (let i = 0; i < nodes; i++) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
      const u = Math.round((p[3 * i] - this.x) / cell + field / 2) + a, v = Math.round((p[3 * i + 2] - this.z) / cell + field / 2) + b
      if (u >= 0 && v >= 0 && u < field && v < field) high[v * field + u] = Math.max(high[v * field + u], p[3 * i + 1] - (a || b ? .012 : 0))
    }
    // Soft hills, so that nothing hangs on a step.
    for (let n = 0; n < 2; n++) {
      const old = high.slice()
      for (let v = 1; v < field - 1; v++) for (let u = 1; u < field - 1; u++) { let s = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) s += old[(v + a) * field + u + b]; high[v * field + u] = s / 9 }
    }
  }
  at(x: number, z: number) {
    const u = clamp((x - this.x) / cell + field / 2, 0, field - 1.001), v = clamp((z - this.z) / cell + field / 2, 0, field - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = this.high, k = j * field + i
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + field] * (1 - a) + h[k + field + 1] * a) * b
  }
}

/** The fleece of one flank. */
export class Sheet {
  readonly p = new Float32Array(3 * nodes)
  /** Where the skin of the sheep has every point now. */
  readonly body = new Float32Array(3 * nodes)
  /** Rows the clipper is past a point: above 0 it is off. */
  readonly loose = new Float32Array(nodes).fill(-1)
  private readonly before = new Float32Array(3 * nodes)
  private readonly rest: Float32Array
  /** Metres between two columns, row by row. */
  private readonly wide = new Float32Array(rows)
  private left = 0
  /** Seconds since the last of it came off. */
  age = 0
  lies = false
  /** What lies there already. */
  private under?: Heap
  constructor(/** The skin as it was drawn: 3 x nodes from `at`. */ skin: Float32Array, at: number, readonly lay: Lay, private readonly posts: readonly Post[]) {
    this.rest = Float32Array.from(from, (i, k) => { const a = at + 3 * i, b = at + 3 * to[k]; return Math.hypot(skin[a] - skin[b], skin[a + 1] - skin[b + 1], skin[a + 2] - skin[b + 2]) })
    for (let r = 0; r < rows; r++) { let l = 0; for (let c = 0; c + 1 < cols; c++) { const a = at + 3 * (r * cols + c); l += Math.hypot(skin[a] - skin[a + 3], skin[a + 1] - skin[a + 4], skin[a + 2] - skin[a + 5]) } this.wide[r] = l / (cols - 1) }
  }
  over(x: number, z: number, ...sheets: readonly Sheet[]) { this.under = new Heap(x, z); for (const s of sheets) this.under.add(s.p) }
  private floor(x: number, z: number) { return thick * .8 + (this.under ? this.under.at(x, z) : 0) }

  /** front: the row the clipper has reached, for every column. x, z: the middle of the sheep. */
  update(dt: number, front: Float32Array, x: number, z: number) {
    if (this.lies) return
    const { p, body, loose, before } = this
    let all = true
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, now = front[c] - r
      if (now <= 0) { all = false; for (let k = 0; k < 3; k++) before[3 * i + k] = p[3 * i + k] = body[3 * i + k] }
      loose[i] = now
    }
    this.left = Math.min(this.left + dt, .05)
    const h = 1 / 120
    for (; this.left >= h; this.left -= h) this.step(h, front, x, z, all)
    if (all) { this.age += dt; if (this.age > 4.5) this.lies = true }
  }
  /** Back on the sheep. */
  clear() { this.loose.fill(-1); this.lies = false; this.age = this.left = 0; this.under = undefined }
  /** At once as it lies in the end. */
  settle(x: number, z: number) {
    const { p, body, loose } = this
    loose.fill(9)
    this.around(x, z)
    for (let i = 0; i < nodes; i++) { this.target(i, x, z); p[3 * i] = tx; p[3 * i + 2] = tz; p[3 * i + 1] = this.floor(tx, tz) + ripples[i]; }
    body.set(p); this.before.set(p)
    this.lies = true; this.age = 9
  }
  private turned = 1
  private readonly bearing = new Float64Array(cols)
  /** Which way the columns run past the lay, and the bearing of each on the sheep. */
  private around(x: number, z: number) {
    const { body, bearing, lay } = this, m = 13 * cols
    for (let c = 0; c < cols; c++) {
      let a = Math.atan2(body[3 * (m + c)] - x, body[3 * (m + c) + 2] - z)
      if (c) { while (a - bearing[c - 1] > Math.PI) a -= 2 * Math.PI; while (a - bearing[c - 1] < -Math.PI) a += 2 * Math.PI }
      bearing[c] = a
    }
    const b = 3 * (m + cols - 1), a = 3 * m
    this.turned = (body[b] - body[a]) * lay.z - (body[b + 2] - body[a + 2]) * lay.x >= 0 ? 1 : -1
  }
  /** Where a point is to lie. Wool never lies dead straight. */
  private target(i: number, x: number, z: number) {
    const r = Math.floor(i / cols), c = i % cols, { lay } = this
    const out = .34 + (rows - 1 - r) * .0365 + .022 * Math.sin(c * .55 + lay.beside * 2.4) + .012 * Math.sin(c * 1.3 + 2)
    const half = (cols - 1) / 2, side = lay.beside * ((lay.beside * this.turned * (c - half) + half) * this.wide[r] * (1 + .04 * Math.sin(r * .8)) - lap) + .02 * Math.sin(r * .62)
    tx = x + lay.x * out + lay.z * side
    tz = z + lay.z * out - lay.x * side
  }
  private step(h: number, front: Float32Array, x: number, z: number, all: boolean) {
    const { p, before, body, loose, rest, bearing, posts } = this
    // Once it is off, she may turn away from it.
    if (!all) this.around(x, z)
    const first = bearing[0], turn = Math.sign(bearing[cols - 1] - first) || 1
    for (let i = 0; i < nodes; i++) {
      if (loose[i] <= 0) continue
      const o = 3 * i, floor = this.floor(p[o], p[o + 2]) + ripples[i], low = p[o + 1] - floor
      const drag = Math.exp(-h * (low < .02 ? 11 : 3.6))
      let vx = (p[o] - before[o]) / h * drag, vy = (p[o + 1] - before[o + 1]) / h * drag, vz = (p[o + 2] - before[o + 2]) / h * drag
      vy -= 6.2 * h
      const dx = p[o] - x, dz = p[o + 2] - z, d = Math.hypot(dx, dz) || 1e-3
      // Peeled off, it leans away from the sheep, and then its own weight takes it over.
      if (!all || this.age < .5) {
        const c = columnAt(bearing, Math.atan2(dx, dz), first, turn), f = 3 * (Math.min(rows - 1, Math.max(0, Math.floor(front[c]))) * cols + c)
        const above = p[o + 1] - body[f + 1]
        if (above > -.06) { const push = 8.5 * h * clamp((above + .06) / .10); vx += dx / d * push; vz += dz / d * push }
      }
      // On the floor it is drawn out softly, as a hand would.
      this.target(i, x, z)
      const near = low < .05 ? 1 : all ? .55 : 0
      if (near) { const pull = near * (all ? 5.5 : 2.6) * h; vx += (tx - p[o]) * pull * 4; vz += (tz - p[o + 2]) * pull * 4 }
      const v = Math.hypot(vx, vy, vz), most = all ? 1.1 : 1.5
      if (v > most) { const k = most / v; vx *= k; vy *= k; vz *= k }
      before[o] = p[o]; before[o + 1] = p[o + 1]; before[o + 2] = p[o + 2]
      p[o] += vx * h; p[o + 1] += vy * h; p[o + 2] += vz * h
    }
    for (let n = 0; n < 5; n++) {
      for (let k = 0; k < from.length; k++) {
        const i = from[k], j = to[k], a = loose[i] > 0 ? 1 : 0, b = loose[j] > 0 ? 1 : 0
        if (!a && !b) continue
        const o = 3 * i, q = 3 * j, dx = p[q] - p[o], dy = p[q + 1] - p[o + 1], dz = p[q + 2] - p[o + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
        const s = firm[k] * (d - rest[k]) / d / (a + b)
        if (a) { p[o] += dx * s; p[o + 1] += dy * s; p[o + 2] += dz * s }
        if (b) { p[q] -= dx * s; p[q + 1] -= dy * s; p[q + 2] -= dz * s }
      }
      if (n === 1 || n === 3) continue
      for (let i = 0; i < nodes; i++) if (loose[i] > 0) {
        const o = 3 * i, floor = this.floor(p[o], p[o + 2]) + ripples[i]
        if (p[o + 1] < floor) p[o + 1] = floor
        // Not through the sheep: outside the wool that is still on, outside the skin where it is off.
        const dx = p[o] - x, dz = p[o + 2] - z, d = Math.hypot(dx, dz) || 1e-3, c = columnAt(bearing, Math.atan2(dx, dz), first, turn)
        if (!all || this.age < 1.2) {
          const r = rowAt(body, c, p[o + 1]), b = 3 * (r * cols + c), skin = Math.hypot(body[b] - x, body[b + 2] - z), room = skin + (r >= front[c] ? thick + .03 : .012)
          if (p[o + 1] < body[3 * c + 1] + .03 && d < room) { const k = Math.min(room - d, .0022) / d; p[o] += dx * k; p[o + 2] += dz * k }
        }
        for (const s of posts) { const ax = p[o] - s.x, az = p[o + 2] - s.z, e = Math.hypot(ax, az) || 1e-3; if (e < s.r && p[o + 1] < s.high) { p[o] = s.x + ax / e * s.r; p[o + 2] = s.z + az / e * s.r } }
      }
    }
    // Nothing about wool is sudden.
    for (let i = 0; i < nodes; i++) if (loose[i] > 0) {
      const o = 3 * i, dx = p[o] - before[o], dy = p[o + 1] - before[o + 1], dz = p[o + 2] - before[o + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), most = 1.7 * h
      if (d > most) { const k = most / d; p[o] = before[o] + dx * k; p[o + 1] = before[o + 1] + dy * k; p[o + 2] = before[o + 2] + dz * k }
    }
  }
}
let tx = 0, tz = 0
/** Wool never lies flat. */
const ripples = Float32Array.from({ length: nodes }, (_, i) => { const r = Math.floor(i / cols), c = i % cols; return .011 + .011 * Math.sin(r * .95 + .9 * Math.sin(c * .42)) + .006 * Math.sin(c * .8 + r * .3) })
function columnAt(bearing: Float64Array, a: number, first: number, turn: number) {
  let d = (a - first) * turn
  while (d < -Math.PI / 2) d += 2 * Math.PI
  while (d > 1.5 * Math.PI) d -= 2 * Math.PI
  // The columns run evenly enough round the ribs for a straight guess and one look to each side.
  let c = clamp(Math.round(d / Math.PI * (cols - 1)), 0, cols - 1)
  const miss = (k: number) => Math.abs((bearing[k] - first) * turn - d)
  while (c > 0 && miss(c - 1) < miss(c)) c--
  while (c < cols - 1 && miss(c + 1) < miss(c)) c++
  return c
}
function rowAt(body: Float32Array, c: number, y: number) {
  let r = 0
  while (r < rows - 1 && body[3 * ((r + 1) * cols + c) + 1] > y) r++
  return r
}

// ---------- the inside of the fleece ----------
const fine = 2, tall = (rows - 1) * fine + 1, across = (cols - 1) * fine + 1
const catmull = [[0, 1, 0, 0], [-.0625, .5625, .5625, -.0625]]
/** The creamy side: a finer skin over the points of the sheet, drawn only where the wool is off. */
export class Inside {
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private readonly at = new T.BufferAttribute(new Float32Array(3 * tall * across), 3).setUsage(T.DynamicDrawUsage)
  private readonly normal = new T.BufferAttribute(new Float32Array(3 * tall * across), 3).setUsage(T.DynamicDrawUsage)
  private readonly off = new T.BufferAttribute(new Float32Array(tall * across), 1).setUsage(T.DynamicDrawUsage)
  private asleep = false
  constructor(readonly sheet: Sheet, light: RoomLight, tone: number, /** 1 when the columns turn the inside up the other way. */ private readonly flip: 1 | -1, name: string) {
    const g = new T.BufferGeometry(), index: number[] = [], [a, b] = flip > 0 ? [across, 1] : [1, across], place = new Float32Array(2 * tall * across)
    for (let r = 0; r < tall; r++) for (let c = 0; c < across; c++) {
      const i = r * across + c
      place[2 * i] = c * .017; place[2 * i + 1] = r * .0185
      if (r + 1 < tall && c + 1 < across) index.push(i, i + a, i + b, i + b, i + a, i + a + b)
    }
    g.setAttribute('position', this.at); g.setAttribute('normal', this.normal); g.setAttribute('loose', this.off); g.setAttribute('place', new T.BufferAttribute(place, 2)); g.setIndex(index)
    const mesh = this.mesh = new T.Mesh(g, woolInside(light, tone))
    mesh.name = name; mesh.frustumCulled = false; mesh.receiveShadow = true
  }
  update() {
    const { sheet: { p, loose, lies }, at, normal, off } = this
    if (lies && this.asleep) return
    this.asleep = lies
    this.mesh.visible = loose.some(l => l > 0)
    const a = at.array as Float32Array, n = normal.array as Float32Array, o = off.array as Float32Array
    for (let r = 0; r < tall; r++) for (let c = 0; c < across; c++) {
      const i = r * across + c, R = r >> 1, C = c >> 1, u = catmull[r & 1], v = catmull[c & 1]
      let x = 0, y = 0, z = 0
      for (let j = 0; j < 4; j++) if (u[j]) for (let k = 0; k < 4; k++) if (v[k]) {
        const q = 3 * (clampRow(R + j - 1) * cols + clampCol(C + k - 1)), w = u[j] * v[k]
        x += p[q] * w; y += p[q + 1] * w; z += p[q + 2] * w
      }
      a[3 * i] = x; a[3 * i + 1] = y; a[3 * i + 2] = z
      const L = (rr: number, cc: number) => loose[clampRow(rr) * cols + clampCol(cc)]
      o[i] = (L(R, C) + L(R + (r & 1), C) + L(R, C + (c & 1)) + L(R + (r & 1), C + (c & 1))) / 4
    }
    for (let r = 0; r < tall; r++) for (let c = 0; c < across; c++) {
      const i = 3 * (r * across + c), u = 3 * (Math.max(0, r - 1) * across + c), d = 3 * (Math.min(tall - 1, r + 1) * across + c), l = 3 * (r * across + Math.max(0, c - 1)), m = 3 * (r * across + Math.min(across - 1, c + 1))
      const ax = a[d] - a[u], ay = a[d + 1] - a[u + 1], az = a[d + 2] - a[u + 2], bx = a[m] - a[l], by = a[m + 1] - a[l + 1], bz = a[m + 2] - a[l + 2]
      const x = (ay * bz - az * by) * this.flip, y = (az * bx - ax * bz) * this.flip, z = (ax * by - ay * bx) * this.flip, k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
      n[i] = x * k; n[i + 1] = y * k; n[i + 2] = z * k
    }
    at.needsUpdate = normal.needsUpdate = off.needsUpdate = true
  }
}
const clampRow = (r: number) => r < 0 ? 0 : r > rows - 1 ? rows - 1 : r, clampCol = (c: number) => c < 0 ? 0 : c > cols - 1 ? cols - 1 : c

/** Wool from its clean side: cream, in soft staples, with a fine crimp. */
export function woolInside(light: RoomLight, tone: number, cut = true) {
  const m = new T.MeshStandardMaterial({ color: tone, roughness: 1, side: T.DoubleSide, envMap: light.picture, envMapIntensity: .9 })
  m.name = 'Wool · inside'
  m.onBeforeCompile = shader => {
    shader.vertexShader = (cut ? 'attribute float loose; varying float vLoose;\n' : '') + 'attribute vec2 place; varying vec2 vPlace;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = place;' + (cut ? 'vLoose = loose;' : ''))
    shader.fragmentShader = (cut ? 'varying float vLoose;\n' : '') + woolGLSL + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${cut ? 'if (vLoose < .12) discard;' : ''}
        float woolHigh = staples(vPlace);
        diffuseColor.rgb *= mix(vec3(.80, .74, .66), vec3(1.05, 1.04, 1.02), smoothstep(.22, .66, woolHigh)) * (.95 + .10 * fz3(vec3(vPlace * 7., 3.)));
        if (!gl_FrontFacing) diffuseColor.rgb *= .62;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx);
          float det = dot(sx, a), high = woolHigh * .0095;
          normal = normalize(abs(det) * normal - clamp(sign(det) * (dFdx(high) * a + dFdy(high) * b), -abs(det) * 1.2, abs(det) * 1.2));
        }`)
      .replace('#include <opaque_fragment>', `
        // Light goes through it from fibre to fibre: no hard shade, a bright rim.
        float woolRim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5);
        outgoingLight += diffuseColor.rgb * (.05 + .10 * woolRim);
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'wool-inside' + (cut ? '-cut' : '')
  light.indoors(m)
  return m
}
/** Heights of wool seen from its clean side: soft tufts that run into each other, and over them the fine fibres, where the lens is near enough for them. */
const woolGLSL = /* glsl */`
  varying vec2 vPlace;
  float staples(vec2 p) {
    float near_ = 1. - smoothstep(.0006, .0024, length(fwidth(p)));
    vec2 way = vec2(fz3(vec3(p * 13., 1.)), fz3(vec3(p * 13., 7.))) - .5, q = p + .055 * way;
    float tuft = fz3(vec3(q * 34., 2.)), curl = .5 + .5 * sin(dot(q, vec2(210., 330.)) + 14. * fz3(vec3(q * 22., 4.)));
    float fibre = fz(vec3(dot(q, vec2(.50, .86)) * 90., dot(q, vec2(-.86, .50)) * 900., 5.));
    return .10 + .78 * tuft + near_ * (.10 * curl + .16 * fibre - .13);
  }
`
