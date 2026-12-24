import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { ball, newBrush, reaches, touch, touchGLSL, type Brush, type Four } from './coat-brush'
import { chart, scatter, type ChartPart, type Charts, type PartOf } from './coat-chart'
import { coatUniforms, dress, type CoatUniforms, type Dirt } from './coat-look'
import { coatTile } from './coat-tile'
import { gpuJob } from './gpu-jobs'
import { activeGraphics } from './graphics'

export { ball, jet, lift, newBrush, onto, pad, type Brush, type Four } from './coat-brush'
export { dirts, type Dirt } from './coat-look'

// A coat on anything: dirt that is washed off, foam, running water, paint, snow.
//
//   const coat = new Coat([{ mesh }], { dirt: [dirts.storm, dirts.moss], part: (x, y, z) => x > 0 ? 1 : 0 })
//   jet(brush, eye, way, up, .06, .02, 9); coat.stroke(brush, dt, { take: [4, 1, 0, 0], water: 3 })
//   coat.update(dt); if (coat.share(1) > .94) coat.finish(1, where)
//
// Two books are kept of the same strokes. The picture lives on the graphics card, in a
// square the thing was unwrapped into, and is never read back. The count lives here, on
// places spread evenly over the surface, so a part is done when four year old eyes say so.

export interface CoatMesh { mesh: T.Mesh, /** From the mesh to the thing at rest. Left out: where it stands now against `root`. */ at?: T.Matrix4 }
export interface CoatOptions {
  /** Up to four kinds, in the order they lie: the last on top. */
  dirt: readonly Dirt[]
  /** GLSL that says how thick each kind lies: sets `vec4 d` from p and n (place and slope at rest, metres), q (metres in the square) and part (a number), with tile(q) for noise. */
  pattern?: string
  /** The same for the count, roughly: what has to come off at a place. Left out: all of it everywhere. */
  need?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => Four
  part?: PartOf
  /** Points counted on a square metre. */
  points?: number
  size?: number
  /** Water and foam that run down. On unless false. */
  film?: boolean
  /** Paint of any colour. With GLSL it starts with a picture: sets `vec4 c` (colour and how much) from p, n and q; `canvas` is a texture of your own. */
  paint?: { pattern?: string, canvas?: T.Texture } | true
  /** Colour of the water that carries dirt away. */
  silt?: number
  root?: T.Object3D
}
/** What a brush does in a second at its middle. take and lay: one number for each kind of dirt. */
export interface Work { take?: Four, lay?: Four, water?: number, foam?: number, rinse?: number, silt?: number, /** Linear colour and strength. */ paint?: readonly [number, number, number, number] }
/** What a stroke did: square metres of each kind that came off, and the middle of it in the thing's own space. */
export interface Done { gone: [number, number, number, number], all: number, at: T.Vector3 }
export interface Hit { point: T.Vector3, normal: T.Vector3, far: number, part: number }

/** Whatever can be washed: a Coat in a square of its own, or a SoftCoat (coat-soft.ts) on things that live, move or have a thousand small parts. */
export interface Washable {
  readonly toWorld: T.Matrix4
  readonly toRest: T.Matrix4
  stroke(b: Brush, dt: number, work: Work, only?: number): Done
  share(part?: number): number
  around(part: number, at: T.Vector3, r: number): number
  toDo(part: number, from: T.Vector3, out: T.Vector3, big?: number, up?: T.Vector3): boolean
  meets(from: T.Vector3, way: T.Vector3, far: number, out: Hit): boolean
  polish(part: number, at: T.Vector3, r?: number): Done
  finish(part: number, from: T.Vector3, speed?: number): void
  clean(part: number): void
  help(part: number, strength: number): void
  update(dt: number): void
}

const none: Four = [0, 0, 0, 0]
type Op = { kind: 'dirt' | 'film' | 'paint' | 'wave' | 'seal', b: Brush, a: T.Vector4, more: T.Vector4, sign: 1 | -1, part: number }
interface Cell { x: number, y: number, z: number, r: number, part: number, first: number, count: number, left: number }

const sheetVertex = /* glsl */`
  attribute vec3 coatAt;
  varying vec3 rest, up;
  varying vec2 place;
  void main() { rest = position; up = normal; place = coatAt.xy; gl_Position = vec4(coatAt.xy*2. - 1.,0.,1.); }
`
const sheetHead = /* glsl */`
  precision highp float;
  varying vec3 rest, up;
  varying vec2 place;
  uniform sampler2D coatTile;
  uniform float coatWide;
  vec4 tile(vec2 q) { return texture2D(coatTile,q); }
`
export class Coat implements Washable {
  readonly charts: Charts
  readonly uniforms: CoatUniforms
  readonly parts: { area: number, left: number, start: number, done: boolean }[] = []
  readonly dirt: T.WebGLRenderTarget
  readonly paint?: T.WebGLRenderTarget
  /** The space it was unwrapped in: place of the thing in the world, brought up to date by update(). */
  readonly toWorld = new T.Matrix4()
  readonly toRest = new T.Matrix4()
  private film: T.WebGLRenderTarget[] = []
  private readonly fall?: T.WebGLRenderTarget
  private readonly place: T.WebGLRenderTarget
  private readonly at: Float32Array
  private readonly up: Float32Array
  private readonly amount: Float32Array
  private readonly cells: Cell[] = []
  private readonly ops: Op[] = []
  private used = 0
  private readonly waves: { part: number, at: T.Vector3, r: number, end: number, speed: number }[] = []
  private readonly mesh: T.Mesh
  private readonly groups: { start: number, count: number, materialIndex: number }[] = []
  private readonly rows: { start: number, count: number, materialIndex: number }[]
  private readonly m: Record<'dirt' | 'film' | 'paint' | 'seal' | 'start' | 'art' | 'fall' | 'where', T.ShaderMaterial | undefined>
  private readonly run?: FullScreenQuad
  private begun = false
  private awake = 0
  /** Seconds foam may still lie somewhere on it. */
  foams = 0
  private owed = 0
  private readonly free: () => void
  private readonly each: number
  private readonly camera = new T.Camera()
  private readonly root: T.Object3D

  constructor(meshes: readonly CoatMesh[], private readonly o: CoatOptions) {
    const high = activeGraphics().shader === 'high', size = o.size ?? (high ? 2048 : 1024), half = size / 2
    this.root = o.root ?? meshes[0].mesh
    this.root.updateMatrixWorld(true)
    const inverse = this.root.matrixWorld.clone().invert()
    const list: ChartPart[] = meshes.map(({ mesh, at }) => ({ geometry: mesh.geometry, at: at ?? new T.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld) }))
    const charts = this.charts = chart(list, { size, part: o.part })
    this.uniforms = coatUniforms(o.dirt, charts.metres, o.silt ?? 0x4a3a28)
    const worn = new Set<T.Material>()
    meshes.forEach(({ mesh }, i) => {
      mesh.geometry = charts.shown[i]
      for (const m of [mesh.material].flat()) if (!worn.has(m)) { worn.add(m); dress(m, this.uniforms, !!o.paint) }
    })
    // ---- the count
    const per = this.each = 1 / (o.points ?? 40), { at, up, part: whose } = scatter(charts, o.points ?? 40), n = whose.length
    this.amount = new Float32Array(4 * n)
    const step = .5, map = new Map<string, number[]>()
    for (let i = 0; i < n; i++) {
      const key = whose[i] + ':' + [0, 1, 2].map(q => Math.floor(at[3 * i + q] / step)).join()
      const cell = map.get(key)
      if (cell) cell.push(i); else map.set(key, [i])
    }
    this.at = new Float32Array(3 * n); this.up = new Float32Array(3 * n)
    let next = 0
    for (const [key, ids] of map) {
      const part = +key.slice(0, key.indexOf(':')), cell: Cell = { x: 0, y: 0, z: 0, r: 0, part, first: next, count: ids.length, left: 0 }
      for (const i of ids) {
        const k = next++
        for (let q = 0; q < 3; q++) { this.at[3 * k + q] = at[3 * i + q]; this.up[3 * k + q] = up[3 * i + q] }
        cell.x += at[3 * i] / ids.length; cell.y += at[3 * i + 1] / ids.length; cell.z += at[3 * i + 2] / ids.length
        const need = o.need?.(at[3 * i], at[3 * i + 1], at[3 * i + 2], up[3 * i], up[3 * i + 1], up[3 * i + 2]) ?? [1, 0, 0, 0]
        this.amount.set(need, 4 * k)
        cell.left += Math.max(...need)
      }
      for (const i of ids) cell.r = Math.max(cell.r, Math.hypot(at[3 * i] - cell.x, at[3 * i + 1] - cell.y, at[3 * i + 2] - cell.z))
      this.cells.push(cell)
      if (part >= 0) {
        while (this.parts.length <= part) this.parts.push({ area: 0, left: 0, start: 0, done: false })
        const row = this.parts[part]
        row.area += ids.length * per; row.left += cell.left * per; row.start = row.left
      }
    }
    // ---- the pictures
    const target = (side: number, more: T.RenderTargetOptions = {}) => new T.WebGLRenderTarget(side, side, { depthBuffer: false, stencilBuffer: false, ...more })
    const mips = { generateMipmaps: true, minFilter: T.LinearMipMapLinearFilter, magFilter: T.LinearFilter, anisotropy: 8 }
    this.dirt = target(size, mips)
    if (o.paint) this.paint = target(size, mips)
    this.place = target(half, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter })
    if (o.film !== false) {
      this.fall = target(half, { minFilter: T.NearestFilter, magFilter: T.NearestFilter })
      this.film = [0, 1].map(() => target(half, { type: T.HalfFloatType }))
    }
    const u = this.uniforms, shared = { coatTile: u.coatTile, coatWide: u.coatWide }
    u.coatMap.value = this.dirt.texture
    u.coatPaint.value = this.paint?.texture ?? null
    u.coatPlace.value = this.place.texture
    u.coatFilm.value = this.film[0]?.texture ?? null
    const brushed = () => ({ ...shared, brushNow: { value: new T.Matrix4() }, brushWas: { value: new T.Matrix4() }, brushFrom: { value: new T.Vector4() }, brushHow: { value: new T.Vector3() }, amount: { value: new T.Vector4() }, more: { value: new T.Vector4() }, dirt: { value: this.dirt.texture } })
    const flat = { depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide } as const
    const sums = { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor } as const
    const pass = (fragment: string, uniforms: Record<string, T.IUniform>, how: T.ShaderMaterialParameters = { blending: T.NoBlending }) =>
      new T.ShaderMaterial({ vertexShader: sheetVertex, fragmentShader: sheetHead + fragment, uniforms, ...flat, ...how })
    this.m = {
      dirt: pass(touchGLSL + /* glsl */`
        uniform vec4 amount;
        void main() {
          float t = touched(rest,up);
          if (t <= 0.) discard;
          // It goes in flakes, not evenly, and the last grey of a step is thrown like a die.
          float n = tile(place*coatWide*1.3).g*.9 + tile(place*coatWide*3.1).a*.5;
          gl_FragColor = clamp(amount*t*(.45 + .8*n) + (tile(place*coatWide*7. + brushFrom.xy).a - .5)/255.,0.,1.);
        }`, brushed(), sums),
      film: this.film.length ? pass(touchGLSL + /* glsl */`
        uniform vec4 amount, more; // water, foam, silt, damp
        uniform sampler2D dirt;
        void main() {
          float t = touched(rest,up);
          if (t <= 0.) discard;
          vec4 d = texture2D(dirt,place);
          float n = tile(place*coatWide*2.1).g;
          gl_FragColor = vec4(amount.x*t,amount.y*t*(.5 + n),amount.z*t*min(1.,d.x + d.y + d.z + d.w),amount.w*t);
        }`, brushed(), sums) : undefined,
      paint: this.paint ? pass(touchGLSL + /* glsl */`
        uniform vec4 amount;
        void main() {
          float a = clamp(touched(rest,up)*amount.a*(.6 + .8*tile(place*coatWide*2.7).a),0.,1.);
          if (a <= 0.) discard;
          gl_FragColor = vec4(amount.rgb*a,a);
        }`, brushed(), { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }) : undefined,
      seal: pass('uniform vec4 amount; void main() { gl_FragColor = amount; }', { ...shared, amount: { value: new T.Vector4() } }, sums),
      start: pass('uniform float part; void main() { vec3 p = rest, n = normalize(up); vec2 q = place*coatWide; vec4 d = vec4(1.,0.,0.,0.);' + (o.pattern ?? '') + ' gl_FragColor = clamp(d,0.,1.); }', { ...shared, part: { value: 0 } }),
      art: this.paint ? pass('uniform sampler2D canvas; void main() { vec3 p = rest, n = normalize(up); vec2 q = place*coatWide; vec4 c = vec4(0.);' + (typeof o.paint === 'object' && o.paint.pattern || '') + ' gl_FragColor = vec4(c.rgb*c.a,c.a); }',
        { ...shared, canvas: { value: typeof o.paint === 'object' && o.paint.canvas || null } }) : undefined,
      // The way down on the surface, in steps of the square for each metre, and how steep it is.
      fall: this.fall ? pass(/* glsl */`void main() {
          vec3 pu = dFdx(rest), pv = dFdy(rest);
          float a = dot(pu,pu), b = dot(pu,pv), c = dot(pv,pv), det = max(a*c - b*b,1e-12);
          vec2 h = vec2(pu.y,pv.y), way = -vec2(c*h.x - b*h.y,a*h.y - b*h.x)/det; // pixels for each metre climbed
          float steep = clamp(length(pu*way.x + pv*way.y),0.,1.);
          way = length(way) > 1e-6 ? normalize(way) : vec2(0.);
          gl_FragColor = vec4(way*.5 + .5,steep,1.);
        }`, shared) : undefined,
      where: pass('uniform float part; void main() { gl_FragColor = vec4(rest,part + 1.); }', { ...shared, part: { value: 0 } }),
    }
    if (this.film.length) this.run = new FullScreenQuad(new T.ShaderMaterial({ ...flat, blending: T.NoBlending, uniforms: { film: { value: null }, fall: { value: this.fall!.texture }, coatTile: u.coatTile, coatWide: u.coatWide, dt: { value: 0 }, texel: { value: 1 / half } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */`
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D film, fall, coatTile;
        uniform float dt, coatWide, texel;
        void main() {
          vec4 f = texture2D(fall,vUv);
          if (f.a < .5) { gl_FragColor = vec4(0.); return; }
          vec2 way = f.xy*2. - 1.;
          float steep = f.z;
          vec4 n = texture2D(coatTile,vUv*coatWide*.8), here = texture2D(film,vUv);
          // It finds its own threads: a little sideways, and faster where there is more.
          vec2 side = vec2(-way.y,way.x)*(n.r - .5)*1.1;
          vec2 go = (way + side)*steep*dt/coatWide;
          float thick = clamp(here.r,0.,1.);
          vec2 back = vUv - go*(.35 + 1.5*thick)*(.5 + n.b), slow = vUv - way*steep*dt/coatWide*(.012 + .10*thick);
          // Never out of its own chart.
          if (texture2D(fall,back).a < .5) back = vUv;
          vec4 a = texture2D(film,back), b = texture2D(film,slow);
          float water = a.r*exp(-dt*(.42 + .5*(1. - steep))), foam = b.g*exp(-dt*(.012 + .25*thick)), silt = a.b*exp(-dt*(.30 + .9*thick));
          gl_FragColor = vec4(max(water - .012*dt,0.),max(foam - .002*dt,0.),max(silt - .01*dt,0.),max(min(water*2.,1.),here.a - dt*.055));
          gl_FragColor = min(gl_FragColor,vec4(1.6,1.4,1.6,1.));
        }` }))
    this.mesh = new T.Mesh(charts.sheet, [this.m.dirt!])
    this.mesh.frustumCulled = false
    this.rows = charts.clusters.map(({ start, count }) => ({ start, count, materialIndex: 0 }))
    charts.sheet.groups = this.groups
    this.free = gpuJob(r => this.work(r))
    this.update(0)
  }

  // ---- strokes
  private op(kind: Op['kind'], b: Brush | undefined, sign: 1 | -1, part = -1) {
    // While nobody draws, strokes pile up: the oldest goes, but never the word that a part is done.
    if (this.used > 46) {
      const old = this.ops.findIndex(o => o.kind !== 'seal')
      this.ops.splice(46, 0, ...this.ops.splice(Math.max(0, old), 1))
      this.used = 46
    }
    let op = this.ops[this.used]
    if (!op) this.ops.push(op = { kind, b: { now: new T.Matrix4(), was: new T.Matrix4(), from: new T.Vector4(), round: 2, hard: 0, far: 1e6 }, a: new T.Vector4(), more: new T.Vector4(), sign, part })
    this.used++
    op.kind = kind; op.sign = sign; op.part = part
    if (b) { op.b.now.copy(b.now); op.b.was.copy(b.was); op.b.from.copy(b.from); op.b.round = b.round; op.b.hard = b.hard; op.b.far = b.far }
    return op
  }
  private readonly report: Done = { gone: [0, 0, 0, 0], all: 0, at: new T.Vector3() }
  /** The brush works for dt seconds. It is given in the thing's own space (onto() brings it there). */
  stroke(b: Brush, dt: number, { take, lay, water = 0, foam = 0, rinse = 0, silt = 0, paint }: Work, only = -1): Done {
    const { report, amount, at, up } = this, { gone } = report
    gone[0] = gone[1] = gone[2] = gone[3] = report.all = 0
    report.at.set(0, 0, 0)
    if (!(dt > 0)) return report
    if (this.film.length && (water || foam || rinse || silt)) {
      if (rinse) this.op('film', b, -1).a.set(0, rinse * dt, 0, 0)
      if (water || foam || silt) this.op('film', b, 1).a.set(water * dt, foam * dt, silt * dt, (water + foam) * dt * 2)
      this.awake = 14
      if (foam) this.foams = 40
    }
    if (paint) this.op('paint', b, 1).a.set(paint[0], paint[1], paint[2], paint[3] * dt)
    if (take) this.op('dirt', b, -1, only).a.set(...take).multiplyScalar(dt)
    if (lay) this.op('dirt', b, 1, only).a.set(...lay).multiplyScalar(dt)
    if (!take && !lay && !paint) return report
    const t = take ?? none, l = lay ?? none
    for (const cell of this.cells) {
      if (cell.part < 0 || only >= 0 && cell.part !== only || !reaches(b, cell.x, cell.y, cell.z, cell.r)) continue
      const row = this.parts[cell.part]
      let left = 0
      for (let k = cell.first; k < cell.first + cell.count; k++) {
        const o = 4 * k, w = touch(b, at[3 * k], at[3 * k + 1], at[3 * k + 2], up[3 * k], up[3 * k + 1], up[3 * k + 2]) * dt
        if (w > 0) for (let q = 0; q < 4; q++) {
          const before = amount[o + q], now = Math.min(1, Math.max(0, before - t[q] * w + l[q] * w))
          if (now === before) continue
          amount[o + q] = now
          const off = (before - now) * this.each
          gone[q] += off
          if (off > 0) { report.all += off; report.at.x += at[3 * k] * off; report.at.y += at[3 * k + 1] * off; report.at.z += at[3 * k + 2] * off }
        }
        left += Math.max(amount[o], amount[o + 1], amount[o + 2], amount[o + 3])
      }
      row.left += (left - cell.left) * this.each
      cell.left = left
    }
    if (report.all > 0) report.at.multiplyScalar(1 / report.all)
    return report
  }

  // ---- asking
  /** How much of a part is done, 0 to 1. */
  share(part = 0) { const p = this.parts[part]; return !p || p.done ? 1 : p.start ? Math.max(0, 1 - p.left / p.start) : 1 }
  /** How much is left round a place, 0 to 1. */
  around(part: number, at: T.Vector3, r: number) {
    let left = 0, all = 0
    for (const c of this.cells) if (c.part === part && Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z) < r + c.r * .3) { left += c.left; all += c.count }
    return all ? left / all : 0
  }
  /** The nearest place that still wants work, in the thing's own space. big: how much a full patch is worth against a metre of way. */
  toDo(part: number, from: T.Vector3, out: T.Vector3, big = 1.2, up?: T.Vector3) {
    let best = Infinity, found: Cell | undefined
    for (const c of this.cells) {
      if (c.part !== part && part >= 0 || c.part < 0 || c.left < .16 * c.count) continue
      const cost = Math.hypot(c.x - from.x, (c.y - from.y) * 1.25, c.z - from.z) - big * c.left / c.count
      if (cost < best) { best = cost; found = c }
    }
    if (!found) return false
    out.set(found.x, found.y, found.z)
    if (up) { const k = 3 * found.first; up.set(this.up[k], this.up[k + 1], this.up[k + 2]) }
    return true
  }
  /** Where a line from outside meets the thing, in its own space. */
  meets(from: T.Vector3, way: T.Vector3, far: number, out: Hit): boolean {
    const p = this.charts.sheet.attributes.position.array, index = this.charts.sheet.index!.array
    let best = far, tri = -1, part = -1
    for (const c of this.charts.clusters) {
      const x = c.x - from.x, y = c.y - from.y, z = c.z - from.z, along = x * way.x + y * way.y + z * way.z
      if (along < -c.r || along - c.r > best || x * x + y * y + z * z - along * along > c.r * c.r) continue
      for (let f = c.start; f < c.start + c.count; f += 3) {
        const a = 3 * index[f], b = 3 * index[f + 1], d = 3 * index[f + 2]
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], wx = p[d] - p[a], wy = p[d + 1] - p[a + 1], wz = p[d + 2] - p[a + 2]
        const hx = way.y * wz - way.z * wy, hy = way.z * wx - way.x * wz, hz = way.x * wy - way.y * wx, det = ux * hx + uy * hy + uz * hz
        if (det < 1e-10) continue
        const sx = from.x - p[a], sy = from.y - p[a + 1], sz = from.z - p[a + 2], s = (sx * hx + sy * hy + sz * hz) / det
        if (s < 0 || s > 1) continue
        const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, t = (way.x * qx + way.y * qy + way.z * qz) / det
        if (t < 0 || s + t > 1) continue
        const d2 = (wx * qx + wy * qy + wz * qz) / det
        if (d2 > 0 && d2 < best) { best = d2; tri = f; part = c.part }
      }
    }
    if (tri < 0) return false
    const a = 3 * index[tri], b = 3 * index[tri + 1], d = 3 * index[tri + 2]
    out.far = best; out.part = part
    out.point.copy(from).addScaledVector(way, best)
    out.normal.set((p[b + 1] - p[a + 1]) * (p[d + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[d + 1] - p[a + 1]), (p[b + 2] - p[a + 2]) * (p[d] - p[a]) - (p[b] - p[a]) * (p[d + 2] - p[a + 2]), (p[b] - p[a]) * (p[d + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[d] - p[a])).normalize()
    return true
  }

  /** Counts a whole part anew: so much of each kind has to come off everywhere on it. */
  need(part: number, four: Four) {
    const row = this.parts[part]
    if (!row) return
    row.left = 0
    for (const c of this.cells) if (c.part === part) {
      for (let k = c.first; k < c.first + c.count; k++) this.amount.set(four, 4 * k)
      c.left = c.count * Math.max(...four)
      row.left += c.left * this.each
    }
    row.start = row.left; row.done = false
  }

  // ---- done
  private readonly rag = newBrush()
  /** A last bit that no jet reaches goes by itself, in the thing's own space. */
  polish(part: number, at: T.Vector3, r = .5) { return this.stroke(ball(this.rag, at, r), 1, { take: [2, 2, 2, 2] }, part) }
  /** The rest of a part goes by itself: a ring runs out from a place, takes everything along and leaves it glittering. */
  finish(part: number, from: T.Vector3, speed = 7) {
    const row = this.parts[part]
    if (!row || row.done) return
    this.forget(part)
    let end = 0
    for (const c of this.charts.clusters) if (c.part === part) end = Math.max(end, Math.hypot(c.x - from.x, c.y - from.y, c.z - from.z) + c.r)
    this.waves.push({ part, at: from.clone(), r: .2, end, speed })
  }
  /** Done from the start, as a save that goes on has it. */
  clean(part: number) { this.forget(part); this.op('seal', undefined, -1, part).a.set(1, 1, 1, 1) }
  private forget(part: number) {
    const row = this.parts[part]
    if (!row) return
    row.done = true; row.left = 0
    for (const c of this.cells) if (c.part === part) { c.left = 0; this.amount.fill(0, 4 * c.first, 4 * (c.first + c.count)) }
  }
  /** What is left of this part glows, 0 to 1. */
  help(part: number, strength: number) { this.uniforms.coatLit.value.z = part; this.uniforms.coatLit.value.w = strength }
  get washing() { return this.waves.length > 0 }

  update(dt: number) {
    this.root.updateWorldMatrix(true, false)
    this.toWorld.copy(this.root.matrixWorld)
    this.toRest.copy(this.toWorld).invert()
    const { coatNow, coatRing, coatLit } = this.uniforms
    coatNow.value += dt
    this.owed = Math.min(this.owed + dt, .1)
    this.awake = Math.max(0, this.awake - dt)
    this.foams = Math.max(0, this.foams - dt)
    coatLit.value.y = Math.max(0, coatLit.value.y - dt * .55)
    if (!this.waves.length && !coatLit.value.y) coatRing.value.w = -1
    const wave = this.waves[0]
    if (!wave || !dt) return
    wave.r += wave.speed * dt * (1 + wave.r * .12)
    coatRing.value.set(wave.at.x, wave.at.y, wave.at.z, wave.r)
    coatLit.value.x = wave.part
    coatLit.value.y = 1
    const op = this.op('wave', undefined, -1, wave.part), s = 1 / wave.r
    op.b.now.set(s, 0, 0, -wave.at.x * s, 0, s, 0, -wave.at.y * s, 0, 0, s, -wave.at.z * s, 0, 0, 0, 1)
    op.b.was.copy(op.b.now)
    op.b.from.set(wave.at.x, wave.at.y, wave.at.z, 2)
    op.b.round = 2; op.b.hard = .9; op.b.far = 1e6
    op.a.set(1, 1, 1, 1).multiplyScalar(dt * 14)
    if (wave.r > wave.end * 1.1 + .4) { this.waves.shift(); this.op('seal', undefined, -1, wave.part).a.set(1, 1, 1, 1) }
  }

  // ---- on the graphics card
  private pick(test: (c: Charts['clusters'][number]) => boolean) {
    const { groups, rows, charts } = this
    groups.length = 0
    charts.clusters.forEach((c, i) => { if (test(c)) groups.push(rows[i]) })
    return groups.length
  }
  private draw(r: T.WebGLRenderer, target: T.WebGLRenderTarget, material: T.ShaderMaterial) {
    (this.mesh.material as T.Material[])[0] = material
    r.setRenderTarget(target)
    r.render(this.mesh, this.camera)
  }
  private set(op: Op, m: T.ShaderMaterial) {
    const u = m.uniforms
    if (u.brushNow) { u.brushNow.value.copy(op.b.now); u.brushWas.value.copy(op.b.was); u.brushFrom.value.copy(op.b.from); u.brushHow.value.set(op.b.round, op.b.hard, op.b.far) }
    u.amount.value.copy(op.a)
    const way = op.sign > 0 ? T.AddEquation : T.ReverseSubtractEquation
    if (op.kind !== 'paint') m.blendEquation = m.blendEquationAlpha = way
  }
  private work(r: T.WebGLRenderer) {
    const { m, dirt, paint, place } = this
    if (!this.begun) {
      this.begun = true
      coatTile.bake(r)
      const all = (target: T.WebGLRenderTarget, material: T.ShaderMaterial) => {
        r.setRenderTarget(target); r.setClearColor(0, 0); r.clear(true, false, false)
        const mips = target.texture.generateMipmaps, { part } = material.uniforms
        target.texture.generateMipmaps = false
        // Part by part where the finish asks for it. What is never counted comes last and is part -1.
        if (part) for (let k = 0; k < this.parts.length; k++) if (this.pick(c => c.part === k)) { part.value = k; target.texture.generateMipmaps = mips; this.draw(r, target, material) }
        if (!part) { this.pick(() => true); target.texture.generateMipmaps = mips; this.draw(r, target, material) }
        target.texture.generateMipmaps = mips
      }
      const was = r.getClearColor(new T.Color()), alpha = r.getClearAlpha()
      all(dirt, m.start!)
      if (paint) all(paint, m.art!)
      if (this.fall) all(this.fall, m.fall!)
      all(place, m.where!)
      for (const f of this.film) { r.setRenderTarget(f); r.clear(true, false, false) }
      r.setClearColor(was, alpha)
      // Every program once, behind the loading card.
      this.pick((c) => c === this.charts.clusters[0])
      for (const [k, target] of [['dirt', dirt], ['paint', paint], ['film', this.film[0]], ['seal', dirt]] as const) if (target && m[k]) {
        m[k]!.uniforms.amount.value.set(0, 0, 0, 0)
        this.draw(r, target, m[k]!)
      }
      if (this.run) this.flow(r, .001)
    }
    let last = -1
    for (let i = 0; i < this.used; i++) if (this.ops[i].kind !== 'film' && this.ops[i].kind !== 'paint') last = i
    for (let i = 0; i < this.used; i++) {
      const op = this.ops[i], kind = op.kind === 'wave' ? 'dirt' : op.kind, material = m[kind]!
      const some = kind === 'seal' ? this.pick(c => c.part === op.part) : this.pick(c => (op.part < 0 || c.part === op.part) && reaches(op.b, c.x, c.y, c.z, c.r))
      if (!some) { if (i === last) last = -1; continue }
      const target = kind === 'film' ? this.film[0] : kind === 'paint' ? paint! : dirt
      this.set(op, material)
      if (kind === 'dirt' || kind === 'seal') target.texture.generateMipmaps = i === last
      this.draw(r, target, material)
      if (kind === 'dirt' || kind === 'seal') target.texture.generateMipmaps = true
    }
    this.used = 0
    if (this.run && this.awake > 0 && this.owed > 0) this.flow(r, Math.min(this.owed, .05))
    this.owed = 0
  }
  private flow(r: T.WebGLRenderer, dt: number) {
    const { film, run } = this, m = run!.material as T.ShaderMaterial
    m.uniforms.film.value = film[0].texture
    m.uniforms.dt.value = dt
    r.setRenderTarget(film[1])
    run!.render(r)
    film.reverse()
    this.uniforms.coatFilm.value = film[0].texture
  }
  dispose() {
    this.free()
    for (const t of [this.dirt, this.paint, this.fall, this.place, ...this.film]) t?.dispose()
    for (const m of Object.values(this.m)) m?.dispose()
    this.run?.material.dispose()
    this.run?.dispose()
    this.charts.sheet.dispose()
  }
}
