import * as T from 'three'
import { scoop, type EarthField } from './earth-field'
import { earthOrder } from './earth-ground'

// Water on ground that can be dug. It runs downhill, fills what is hollow, finds
// the lowest place in a bank and goes through it, and carries loose earth along,
// so a trickle over a dam becomes a gully by itself. A pipe is a short cut that
// has only so much room.
//
// Two decimetres a cell: what flows over each side of a cell follows from the
// slope of the water there and from how fast it already ran (after Bates 2010).

export interface Pipe { /** In and out: places in the valley and the height of the pipe's floor there. */ from: T.Vector3, to: T.Vector3, /** Metres across. */ wide: number, open: boolean, /** Cubic metres a second now. */ flow: number }
export interface Spring { x: number, z: number, /** Cubic metres a second. */ rate: number }
export interface WaterPlan { /** The corner of its window on the field and how large it is, metres along and across. */ u: number, v: number, long: number, wide: number }

export class EarthWater {
  readonly nx: number; readonly nz: number
  readonly cell: number
  readonly depth: Float32Array
  readonly bed: Float32Array
  readonly springs: Spring[] = []
  readonly pipes: Pipe[] = []
  readonly root = new T.Group()
  /** How much it takes along: 0 nothing, 1 as loose earth does. */
  scour = 1
  /** Water that left the window. */
  gone = 0
  private readonly qx: Float32Array
  private readonly qz: Float32Array
  private readonly row: Float32Array
  private readonly texture: T.DataTexture
  private readonly picture: Float32Array
  private readonly uniforms
  private readonly mesh: T.Mesh
  private turn = 0
  private wetCells = 0
  private readonly taken = scoop()

  constructor(readonly field: EarthField, readonly plan: WaterPlan) {
    const s = 2, cell = this.cell = field.cell * s, nx = this.nx = Math.round(plan.long / cell), nz = this.nz = Math.round(plan.wide / cell)
    this.depth = new Float32Array(nx * nz); this.bed = new Float32Array(nx * nz)
    this.qx = new Float32Array((nx + 1) * nz); this.qz = new Float32Array(nx * (nz + 1)); this.row = new Float32Array(nx)
    this.picture = new Float32Array(nx * nz * 4)
    this.texture = new T.DataTexture(this.picture, nx, nz, T.RGBAFormat, T.FloatType)
    this.texture.minFilter = this.texture.magFilter = T.NearestFilter
    this.look(0, 0, nx - 1, nz - 1)
    this.uniforms = { sheet: { value: this.texture }, seconds: { value: 0 }, mud: { value: .8 } }
    this.mesh = this.build()
    this.root.name = 'Water'
    this.root.add(this.mesh)
    this.draw()
    this.texture.needsUpdate = true
  }
  private i0() { return Math.round(this.plan.u / this.field.cell) }
  private j0() { return Math.round(this.plan.v / this.field.cell) }
  /** Asks the field how high the ground is now. */
  private look(a: number, b: number, c: number, d: number) {
    const { nx, field, bed } = this, i0 = this.i0(), j0 = this.j0(), f = field.nx, h = field.h
    for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) { const k = (j0 + j * 2) * f + i0 + i * 2; bed[j * nx + i] = (h[k] + h[k + 1] + h[k + f] + h[k + f + 1]) / 4 }
  }
  cellAt(x: number, z: number) {
    const i = Math.floor((this.field.along(x, z) - this.plan.u) / this.cell), j = Math.floor((this.field.across(x, z) - this.plan.v) / this.cell)
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i
  }
  /** 0 clear as a brook, 1 full of earth. */
  get murk() { return this.uniforms.mud.value }
  set murk(m: number) { this.uniforms.mud.value = m }
  /** So much water at a place, cubic metres. */
  pour(x: number, z: number, volume: number) { const k = this.cellAt(x, z); if (k < 0) { this.gone += volume; return } this.depth[k] += volume / (this.cell * this.cell) }
  /** How deep it is, metres. */
  deep(x: number, z: number) { const k = this.cellAt(x, z); return k < 0 ? 0 : this.depth[k] }
  /** The surface, or nothing where it is dry. */
  level(x: number, z: number) { const k = this.cellAt(x, z); return k < 0 || this.depth[k] < .01 ? -1e9 : this.depth[k] + this.bed[k] }
  /** Which way it runs there, in the valley, metres a second. */
  current(x: number, z: number, into: { x: number, z: number }) {
    const k = this.cellAt(x, z)
    into.x = into.z = 0
    if (k < 0 || this.depth[k] < .01) return into
    const { nx, qx, qz } = this, j = k / nx | 0, i = k - j * nx, d = Math.max(.03, this.depth[k]), a = (qx[j * (nx + 1) + i] + qx[j * (nx + 1) + i + 1]) / 2 / d, b = (qz[k] + qz[k + nx]) / 2 / d, { fx, fz } = this.field.plan
    into.x = a * fx - b * fz; into.z = a * fz + b * fx
    return into
  }
  get volume() { let v = 0; for (const d of this.depth) v += d; return v * this.cell * this.cell }
  drain() { this.depth.fill(0); this.qx.fill(0); this.qz.fill(0) }

  /** Once a frame, before the ground's picture is made. */
  step(dt: number) {
    const { field: { dirty }, nx, nz } = this
    if (dirty.x1 >= dirty.x0) {
      const a = Math.max(0, (dirty.x0 - this.i0() >> 1) - 1), b = Math.max(0, (dirty.z0 - this.j0() >> 1) - 1), c = Math.min(nx - 1, (dirty.x1 - this.i0() >> 1) + 1), d = Math.min(nz - 1, (dirty.z1 - this.j0() >> 1) + 1)
      if (c >= a && d >= b) this.look(a, b, c, d)
    }
    if (!(dt > 0)) return
    const area = this.cell * this.cell, n = Math.max(1, Math.ceil(dt / .02)), t = Math.min(dt, .06) / n
    for (const s of this.springs) this.pour(s.x, s.z, s.rate * dt)
    for (const p of this.pipes) {
      p.flow = 0
      if (!p.open) continue
      const k = this.cellAt(p.from.x, p.from.z)
      if (k < 0) continue
      const head = this.depth[k] + this.bed[k] - p.from.y
      if (head <= .01 || this.depth[k] < .003) continue
      // It drinks from the cells round its mouth as well, from each what it has.
      let all = 0
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) all += this.depth[k + j * nx + i] ?? 0
      const full = Math.min(1, head / p.wide), q = Math.min(.785 * p.wide * p.wide * full * (1.1 + 2.2 * Math.sqrt(head)), all * area * .4 / dt), left = 1 - q * dt / area / all
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = k + j * nx + i; if (c >= 0 && c < this.depth.length) this.depth[c] *= left }
      p.flow = q
    }
    for (let i = 0; i < n; i++) this.flow(t)
    this.wash(dt)
    this.uniforms.seconds.value += dt
    if (this.wetCells || this.springs.length) { this.draw(); this.texture.needsUpdate = true }
    this.mesh.visible = this.wetCells > 0
  }

  private flow(dt: number) {
    const { nx, nz, depth: d, bed, qx, qz, cell } = this, g = 9.81, rough = .0032, most = cell / dt * .22
    const run = (q: number, a: number, b: number) => {
      const ea = d[a] + bed[a], eb = d[b] + bed[b], h = Math.max(ea, eb) - Math.max(bed[a], bed[b])
      if (h <= .0015) return 0
      const w = (q - g * h * dt * (eb - ea) / cell) / (1 + g * dt * rough * Math.abs(q) / (h * h * Math.cbrt(h)))
      // Never faster than the cell allows.
      const top = h * most
      return w > top ? top : w < -top ? -top : w
    }
    let any = false
    for (let j = 0; j < nz; j++) {
      const r = j * (nx + 1), o = j * nx
      // A little of what runs beside it goes in as well: a pond comes to rest, and never jags from cell to cell.
      let before = qx[r]
      for (let i = 1; i < nx; i++) { const a = o + i - 1, q = qx[r + i]; if (d[a] > 0 || d[a + 1] > 0) { qx[r + i] = run(.86 * q + .07 * (before + qx[r + i + 1]), a, a + 1); any = true } else qx[r + i] = 0; before = q }
      // It runs out over the edge.
      qx[r] = d[o] > .002 ? -Math.sqrt(g * d[o]) * d[o] * .5 : 0
      qx[r + nx] = d[o + nx - 1] > .002 ? Math.sqrt(g * d[o + nx - 1]) * d[o + nx - 1] * .5 : 0
    }
    const above = this.row
    for (let i = 0; i < nx; i++) above[i] = qz[i]
    for (let j = 1; j < nz; j++) for (let i = 0; i < nx; i++) { const b = j * nx + i, a = b - nx, q = qz[b]; qz[b] = d[a] > 0 || d[b] > 0 ? run(.86 * q + .07 * (above[i] + qz[b + nx]), a, b) : 0; above[i] = q }
    for (let i = 0; i < nx; i++) { const b = (nz - 1) * nx + i; qz[i] = d[i] > .002 ? -Math.sqrt(g * d[i]) * d[i] * .5 : 0; qz[nz * nx + i] = d[b] > .002 ? Math.sqrt(g * d[b]) * d[b] * .5 : 0 }
    if (!any) return
    // No cell gives more than it has.
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, l = j * (nx + 1) + i
      // A dry one gives nothing, whatever ran there a moment ago.
      if (!d[k]) { if (qx[l] < 0) qx[l] = 0; if (qx[l + 1] > 0) qx[l + 1] = 0; if (qz[k] < 0) qz[k] = 0; if (qz[k + nx] > 0) qz[k + nx] = 0; continue }
      const out = Math.max(0, -qx[l]) + Math.max(0, qx[l + 1]) + Math.max(0, -qz[k]) + Math.max(0, qz[k + nx]), room = d[k] * cell / dt
      if (out > room) { const s = room / out; if (qx[l] < 0) qx[l] *= s; if (qx[l + 1] > 0) qx[l + 1] *= s; if (qz[k] < 0) qz[k] *= s; if (qz[k + nx] > 0) qz[k + nx] *= s }
    }
    let lost = 0
    for (let j = 0; j < nz; j++) { lost += Math.max(0, -qx[j * (nx + 1)]) + Math.max(0, qx[j * (nx + 1) + nx]) }
    for (let i = 0; i < nx; i++) lost += Math.max(0, -qz[i]) + Math.max(0, qz[nz * nx + i])
    this.gone += lost * dt * cell
    const s = dt / cell
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, l = j * (nx + 1) + i, v = d[k] + s * (qx[l] - qx[l + 1] + qz[k] - qz[k + nx])
      d[k] = v < 1e-5 ? 0 : v
    }
  }

  /** Wets what it touches and takes loose earth along. An eighth of the rows a frame. */
  private wash(dt: number) {
    const { nx, nz, depth: d, field, qx, qz } = this, i0 = this.i0(), j0 = this.j0(), f = field.nx, { fx, fz } = field.plan, turn = this.turn = (this.turn + 1) % 8, span = dt * 8
    if (!turn) this.wetCells = 0
    for (let j = turn; j < nz; j += 8) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, deep = d[k]
      if (deep < .004) continue
      this.wetCells++
      const c = (j0 + j * 2) * f + i0 + i * 2
      for (let t = 0; t < 4; t++) {
        const m = c + (t & 1) + (t >> 1) * f
        if (field.state[4 * m + 1] === 255 && field.wet[m] < .97) { field.wet[m] = Math.min(1, field.wet[m] + span * 1.6); field.touch(m % f, m / f | 0, false) }
      }
      if (!this.scour || deep < .015) continue
      const l = j * (nx + 1) + i, a = (qx[l] + qx[l + 1]) / 2 / deep, b = (qz[k] + qz[k + nx]) / 2 / deep, speed = Math.hypot(a, b)
      if (speed < .55) continue
      const { taken } = this, much = Math.min(.05, this.scour * span * .11 * Math.min(1.6, speed - .5) * Math.min(1, deep * 9))
      taken.volume = 0; taken.mix.fill(0); taken.wet = 0
      for (let t = 0; t < 4; t++) field.scour(c + (t & 1) + (t >> 1) * f, much, taken)
      if (!(taken.volume > 0)) continue
      // It comes to rest a little further on.
      const far = .7 + Math.random() * 1.5, u = this.plan.u + (i + 1) * this.cell + a / speed * far, v = this.plan.v + (j + 1) * this.cell + b / speed * far, x = field.worldX(u, v), z = field.worldZ(u, v)
      if (field.inside(x, z, .3)) field.drop(x, z, taken.volume, taken.mix, 1, .3)
      void fx; void fz
    }
  }

  private draw() {
    const { nx, nz, depth: d, bed, qx, qz, picture: p } = this
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, o = 4 * k, deep = d[k]
      if (deep > .004) {
        const l = j * (nx + 1) + i, w = Math.max(.03, deep)
        p[o] = bed[k] + deep; p[o + 1] = deep; p[o + 2] = (qx[l] + qx[l + 1]) / 2 / w; p[o + 3] = (qz[k] + qz[k + nx]) / 2 / w
        continue
      }
      // The shore: the water goes on level into the bank, where the bank hides it.
      let sum = 0, count = 0, a = 0, b = 0
      for (let y = Math.max(0, j - 1); y <= Math.min(nz - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(nx - 1, i + 1); x++) {
        const m = y * nx + x
        if (d[m] > .004) { sum += d[m] + bed[m]; count++; a += qx[y * (nx + 1) + x] / Math.max(.03, d[m]); b += qz[m] / Math.max(.03, d[m]) }
      }
      if (count) { p[o] = sum / count; p[o + 1] = sum / count - bed[k]; p[o + 2] = a / count; p[o + 3] = b / count } else { p[o] = bed[k] - .06; p[o + 1] = -.06; p[o + 2] = p[o + 3] = 0 }
    }
  }
  private build() {
    const { nx, nz, cell, field, plan } = this, g = new T.PlaneGeometry(1, 1, nx - 1, nz - 1), at = g.attributes.position as T.BufferAttribute, uv = g.attributes.uv as T.BufferAttribute
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, u = plan.u + (i + .75) * cell, v = plan.v + (j + .75) * cell
      at.setXYZ(k, field.worldX(u, v), 0, field.worldZ(u, v)); uv.setXY(k, (i + .5) / nx, (j + .5) / nz)
    }
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .06, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: .8 })
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        uniform sampler2D sheet; varying vec4 vSheet; varying vec2 vPlace; varying vec2 vRim;`)
        .replace('#include <beginnormal_vertex>', `
        ivec2 cell_ = ivec2(uv*vec2(${nx}.,${nz}.)), last_ = ivec2(${nx - 1},${nz - 1});
        vSheet = texelFetch(sheet,cell_,0);
        float xa = texelFetch(sheet,max(cell_ - ivec2(1,0),ivec2(0)),0).x, xb = texelFetch(sheet,min(cell_ + ivec2(1,0),last_),0).x, za = texelFetch(sheet,max(cell_ - ivec2(0,1),ivec2(0)),0).x, zb = texelFetch(sheet,min(cell_ + ivec2(0,1),last_),0).x;
        vec2 fall_ = clamp(vec2(xa - xb,za - zb)/${(2 * cell).toFixed(3)},-1.2,1.2);
        vec3 objectNormal = normalize(vec3(fall_.x*${field.plan.fx.toFixed(5)} - fall_.y*${field.plan.fz.toFixed(5)},1.,fall_.x*${field.plan.fz.toFixed(5)} + fall_.y*${field.plan.fx.toFixed(5)}));
        vPlace = uv*vec2(${plan.long.toFixed(2)},${plan.wide.toFixed(2)}); vRim = min(uv,1. - uv)*vec2(${plan.long.toFixed(2)},${plan.wide.toFixed(2)});`)
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x,vSheet.x,position.z);')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform float seconds, mud; varying vec4 vSheet; varying vec2 vPlace; varying vec2 vRim;
        float wetToss(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
        float wetNoise(vec2 p) { vec2 i = floor(p), f = p - i; f *= f*(3. - 2.*f); return mix(mix(wetToss(i),wetToss(i + vec2(1.,0.)),f.x),mix(wetToss(i + vec2(0.,1.)),wetToss(i + 1.),f.x),f.y); }
        float ripple(vec2 p, float t) { return wetNoise(p*3.1 + t*.7)*.5 + wetNoise(p*7.3 - t*1.1)*.3 + wetNoise(p*15.7 + t*1.7)*.2; }
        // The pattern goes with the water; two of them take turns, so it never tears.
        vec3 flowing(vec2 p, vec2 v) {
          float a = fract(seconds*.8), b = fract(a + .5), k = abs(a*2. - 1.); vec2 e = vec2(.035,0.);
          vec2 pa = p - v*a*1.1, pb = p - v*b*1.1 + 7.3; float t = seconds;
          vec3 x = vec3(ripple(pa,t),ripple(pa + e.xy,t),ripple(pa + e.yx,t)), y = vec3(ripple(pb,t),ripple(pb + e.xy,t),ripple(pb + e.yx,t)), h = mix(x,y,k);
          return vec3(h.x,(h.yz - h.x)/e.x);
        }`)
        .replace('#include <map_fragment>', `
        float deep = vSheet.y, pace = length(vSheet.zw);
        if (deep < .001) discard;
        vec3 wave = flowing(vPlace,vSheet.zw);
        float thin = smoothstep(.0,.05,deep), white = smoothstep(.72,1.75,pace + .9*(wave.x - .5))*smoothstep(.30,.62,wave.x + .12*pace)*thin;
        white = max(white,(1. - smoothstep(.0,.035,deep))*.25*smoothstep(.2,.8,pace));
        vec3 body = mix(mix(vec3(.10,.115,.075),vec3(.012,.035,.036),smoothstep(.1,1.1,deep)),mix(vec3(.235,.172,.105),vec3(.115,.080,.046),smoothstep(.1,.9,deep)),mud);
        diffuseColor.rgb = mix(body,vec3(.78,.80,.78),white*.85);
        diffuseColor.a = clamp(mix(1. - exp(-deep*mix(3.5,11.,mud)),1.,white)*smoothstep(.0,.02,deep) + (.18 + .30*smoothstep(.15,.9,pace))*thin,0.,.97)*smoothstep(.0,.8,min(vRim.x,vRim.y));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.05,.55,white);')
        .replace('#include <normal_fragment_maps>', `{
          vec2 tilt_ = wave.yz*(.018 + .05*clamp(pace,0.,1.6));
          vec3 up_ = normalize(vec3(-(tilt_.x*${field.plan.fx.toFixed(5)} - tilt_.y*${field.plan.fz.toFixed(5)}),1.,-(tilt_.x*${field.plan.fz.toFixed(5)} + tilt_.y*${field.plan.fx.toFixed(5)})));
          normal = normalize(normal + (viewMatrix*vec4(up_ - vec3(0.,1.,0.),0.)).xyz);
        }`)
    }
    m.customProgramCacheKey = () => `earth water ${nx} ${nz} ${plan.long} ${plan.wide} ${field.plan.fx.toFixed(5)}`
    const mesh = new T.Mesh(g, m)
    mesh.name = 'Water | surface'
    mesh.renderOrder = earthOrder.water
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    return mesh
  }
}

/** Water in the air: a spring that shoots up, a pipe that gushes, a lorry that sprinkles. Every drop lands as water. */
export class Drops {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private count = 0
  private readonly d: Float32Array
  private readonly shown: T.InstancedInterleavedBuffer
  /** Where one came down: how much. */
  landed?: (x: number, y: number, z: number, volume: number, speed: number) => void
  constructor(private readonly height: (x: number, z: number) => number, private readonly water?: EarthWater, readonly room = 900) {
    this.d = new Float32Array(room * 8)
    // As a camera sees them: a drop that flies is a bright streak along its way.
    const g = new T.InstancedBufferGeometry(), quad = new T.PlaneGeometry(2, 2)
    g.setAttribute('position', quad.attributes.position); g.setIndex(quad.index)
    this.shown = new T.InstancedInterleavedBuffer(this.d, 8, 1); this.shown.setUsage(T.DynamicDrawUsage)
    g.setAttribute('spot', new T.InterleavedBufferAttribute(this.shown, 3, 0)); g.setAttribute('going', new T.InterleavedBufferAttribute(this.shown, 4, 3))
    g.instanceCount = 0
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ name: 'Water drops', transparent: true, depthWrite: false,
      vertexShader: /* glsl */`attribute vec3 spot; attribute vec4 going; varying vec2 at; void main() { at = position.xy; vec4 p = viewMatrix*vec4(spot,1.); vec3 v = mat3(viewMatrix)*going.xyz; float pace = length(v.xy); vec2 d = pace > .01 ? v.xy/pace : vec2(0.,1.); p.xy += d*position.y*(going.w*.8 + min(.30,pace*.011)) + vec2(d.y,-d.x)*position.x*going.w*.8; gl_Position = projectionMatrix*p; }`,
      fragmentShader: /* glsl */`varying vec2 at; void main() { float r = length(at); if (r > 1.) discard; float lit = smoothstep(.75,.0,length(at - vec2(.22,.18))), rim = smoothstep(.35,.95,r); vec3 c = mix(vec3(.42,.50,.54),vec3(1.12,1.13,1.12),max(lit,.55*rim)); gl_FragColor = vec4(c,smoothstep(1.,.62,r)*(.22 + .62*lit + .25*rim));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }))
    this.mesh.name = 'Water | drops'
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = earthOrder.above + .5
  }
  throw(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, volume = 0) {
    if (this.count >= this.room) { if (volume) this.water?.pour(x, z, volume); return }
    this.d.set([x, y, z, vx, vy, vz, size, volume], this.count++ * 8)
  }
  update(dt: number) {
    const { d, mesh, shown } = this
    if (dt > 0) for (let i = 0; i < this.count; i++) {
      const o = i * 8
      d[o + 4] -= 9.81 * dt
      const k = Math.exp(-dt * .35)
      d[o + 3] *= k; d[o + 5] *= k
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt
      if (d[o + 4] < 0 && d[o + 1] < this.height(d[o], d[o + 2])) {
        if (d[o + 7]) this.water?.pour(d[o], d[o + 2], d[o + 7])
        this.landed?.(d[o], d[o + 1], d[o + 2], d[o + 7], -d[o + 4])
        const last = --this.count * 8
        if (last !== o) d.copyWithin(o, last, last + 8)
        i--
      }
    }
    mesh.geometry.instanceCount = this.count
    mesh.visible = this.count > 0
    if (this.count) { shown.clearUpdateRanges(); shown.addUpdateRange(0, this.count * 8); shown.needsUpdate = true }
  }
}
