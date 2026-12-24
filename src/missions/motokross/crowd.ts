import * as T from 'three'
import { activeGraphics } from '../../graphics'
import { banks, nearest, origin, shoulder, type Pit } from './course'
import { look, Solid } from './solid-kit'

// Everybody from three fjords, on the banks between the lanes. One drawing for
// all of them: the graphics card lifts their arms, lets them jump when somebody
// flies by, and gives each a jumper, trousers, hair and a hat of their own.

const pick = { fixed: look(0xffffff, 0), wool: look(0xffffff, 1), leg: look(0xffffff, 2), hat: look(0xffffff, 3), skin: look(0xffffff, 4), hair: look(0xffffff, 5), yoke: look(0xffffff, 6) }
/** Body 0, left arm 1, right arm 2, head 3 in the metal channel, for the bend of each. */
const of = (l: typeof pick.fixed, part: number) => look(l.colour, l.rough, part)

/** 2: a face and round sleeves, for whoever stands near. 1: the same person further off. 0: a hand high on the screen, or less. */
function person(level: 0 | 1 | 2) {
  const g = new Solid(), fine = level === 2, far = level === 0, n = [4, 6, 10][level]
  for (const s of [-1, 1]) {
    g.loft(of(pick.leg, 0), [[.06, .062, .070, s * .085, 0], [.44, .068, .076, s * .085, 0], [.82, .088, .098, s * .080, 0]], { sides: n, rows: far ? 1 : 3 })
    if (!far) g.loft(look(0x1d2126, 0, 0), [[0, .056, .115, s * .088, .035], [.05, .056, .110, s * .088, .035], [.10, .050, .060, s * .088, 0]], { sides: n, rows: 2, cap: true })
    // Arms hang down; the card swings them up from the shoulder.
    const p = s > 0 ? 1 : 2
    g.tube(of(pick.wool, p), [[s * .205, 1.36, 0], [s * .235, 1.10, 0], [s * .240, .86, .03]], t => [.052 - .014 * t, .056 - .016 * t], { sides: Math.max(3, n - 2), steps: far ? 1 : fine ? 5 : 3 })
    if (!far) g.ball(of(pick.skin, p), [s * .240, .81, .035], [.036, .050, .040], n - 2, 4)
  }
  g.loft(of(pick.wool, 0), [[.76, .150, .110], [.95, .158, .116], [1.18, .185, .126], [1.34, .188, .116], [1.43, .110, .082], [1.47, .060, .060]], { sides: n + (far ? 2 : 4), rows: far ? 3 : fine ? 9 : 5, square: .9 })
  // The yoke of an Icelandic jumper.
  g.loft(of(pick.yoke, 0), [[1.265, .192, .1265], [1.34, .193, .1205], [1.40, .150, .102]], { sides: n + (far ? 2 : 4), rows: far ? 1 : 3, square: .9 })
  if (!far) g.loft(of(pick.skin, 3), [[1.44, .048, .050], [1.52, .046, .050]], { sides: n, rows: 1 })
  g.ball(of(pick.skin, 3), [0, 1.615, .006], [.093, .118, .105], n + (far ? 2 : 4), far ? 4 : fine ? 8 : 5)
  g.ball(of(pick.hair, 3), [0, 1.640, -.016], [.102, .112, .108], n + (far ? 2 : 4), far ? 3 : fine ? 7 : 5)
  g.loft(of(pick.hat, 3), [[1.655, .110, .118, 0, -.006], [1.70, .108, .116, 0, -.008], [1.76, .072, .080, 0, -.014], [1.795, .012, .014, 0, -.018]], { sides: n + 2, rows: far ? 2 : fine ? 6 : 3 })
  if (!far) g.ball(of(pick.yoke, 3), [0, 1.815, -.018], [.034, .032, .034], n - 2, 4)
  if (fine) {
    for (const s of [-1, 1]) g.ball(look(0x1a1c22, 0, 3), [s * .036, 1.632, .101], [.0115, .017, .008], 6, 4)
    g.tube(look(0x5b1d1a, 0, 3), [[-.036, 1.572, .097], [0, 1.556, .105], [.036, 1.572, .097]], .0085, { sides: 5, steps: 6 })
    g.ball(of(pick.skin, 3), [0, 1.603, .108], [.014, .016, .012], 6, 4)
  }
  // An umbrella that opens when it rains, and its stick.
  g.loft(look(0xffffff, 7, 4), [[2.02, .62, .62], [2.10, .56, .56], [2.20, .40, .40], [2.27, .20, .20], [2.30, .01, .01]], { sides: 8, rows: far ? 3 : 6 })
  g.grid(look(0xffffff, 7, 4), 8, far ? 1 : 3, (u, v) => { const r = .612 * v, a = 6.2832 * u; return [Math.sin(a) * r, 2.285 - .265 * v ** 1.7, Math.cos(a) * r] }, { closed: true })
  g.tube(look(0x2a2c30, 0, 4), [[.14, 1.05, .10], [0, 2.36, 0]], .012, { sides: 5, steps: 2 })
  return g.geometry()
}

const lots = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

export class Crowd {
  readonly root = new T.Group()
  /** Near, further off, far: everybody is drawn by one of them. */
  private readonly bands: T.InstancedMesh[] = []
  private readonly all: Float32Array
  private readonly lots: Float32Array
  private readonly seen = { x: NaN, z: 0, fx: 0, fz: 0, zoom: 1 }
  /** 0 to 1: umbrellas up, and torches lit. */
  readonly brolly = { value: 0 }
  readonly torch = { value: 0 }
  /** How wild they are, 0 to 1, and where: the place that has just thrilled them. */
  readonly thrill = { value: new T.Vector4(0, 0, 0, 0) }
  private readonly time = { value: 0 }
  readonly joy = { value: .25 }
  readonly count: number

  constructor(pit: Pit, keep: readonly { x: number, z: number, r: number }[] = []) {
    const fine = activeGraphics().model === 'high', lot = lots(4711), at: number[] = [], seeds: number[] = []
    for (const [a, b, v, high] of banks) {
      const rows = high > 1.2 ? [-2.6, -1.45, -.4, .75, 1.9] : [-1.2, 0, 1.2]
      for (const row of rows) for (let u = a + 1; u < b - 1; u += fine ? .74 : 1.3) {
        // Families stand together, with gaps between them.
        const knot = Math.sin(u * .41 + v) + Math.sin(u * .23 + row * 1.9 + v * 2)
        if (lot() > .62 + .30 * knot) continue
        const w = row + (lot() - .5) * .5, uu = u + (lot() - .5) * .4, x = origin.x + v + w, z = origin.z - uu
        if (nearest(x, z).away < shoulder + 3 || pit.brook(x, z) < 11 || keep.some(k => (k.x - x) ** 2 + (k.z - z) ** 2 < k.r ** 2)) continue
        // They look at the lane on their side.
        const face = high > 1.2 ? (row < 0 ? -1 : 1) : 1, child = lot() < .3
        at.push(x, pit.outfield(x, z) - .02, z, (face > 0 ? Math.PI / 2 : -Math.PI / 2) + (lot() - .5) * .9, child ? .58 + .2 * lot() : .92 + .14 * lot())
        seeds.push(lot(), lot(), lot(), lot())
      }
    }
    const n = this.count = at.length / 5
    const material = new T.MeshStandardMaterial({ name: 'Motocross crowd', roughness: .92, metalness: 0, vertexColors: true })
    const bend = (shader: T.WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, { thrill: this.thrill, time: this.time, joy: this.joy, brolly: this.brolly })
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 finish; attribute vec4 seed; uniform vec4 thrill; uniform float time, joy, brolly;
        const vec3 wools[10] = vec3[10](vec3(.58,.06,.05),vec3(.05,.12,.32),vec3(.72,.42,.06),vec3(.07,.24,.12),vec3(.52,.50,.45),vec3(.10,.09,.09),vec3(.30,.09,.28),vec3(.06,.30,.36),vec3(.66,.20,.08),vec3(.34,.24,.16));
        const vec3 hairs[5] = vec3[5](vec3(.50,.30,.10),vec3(.12,.06,.03),vec3(.30,.10,.03),vec3(.42,.40,.38),vec3(.62,.46,.22));
        vec3 worn(float kind, vec4 s) {
          int a = int(s.x*9.99), b = int(fract(s.x*7. + s.y*3.)*9.99);
          if (kind < .5) return vec3(1.);
          if (kind < 1.5) return wools[a];
          if (kind < 2.5) return mix(vec3(.035,.055,.11),vec3(.10,.085,.07),step(.5,s.y));
          if (kind < 3.5) return wools[b];
          if (kind < 4.5) return mix(vec3(.72,.44,.31),vec3(.60,.33,.22),s.z);
          if (kind < 5.5) return hairs[int(s.w*4.99)];
          if (kind > 6.5) return mix(wools[int(fract(s.x*3. + s.z*5.)*9.99)],vec3(.75,.72,.66),step(.5,fract(s.w*7.))*.0)*1.25;
          return a == 4 ? vec3(.10,.09,.09) : vec3(.70,.67,.60);
        }
        float wildness() {
          vec3 p = (instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
          return clamp(joy + thrill.w*(1. - smoothstep(6.,30.,distance(p.xz,thrill.xz))) - .35*seed.y,0.,1.);
        }
        float bodyTurn(out mat2 m, float part, float wild) {
          if (part > 1.5 && part < 2.5) wild *= 1. - .8*brolly;
          float t = time*(6. + 3.*seed.z) + seed.w*6.283, side = part < 1.5 ? 1. : -1.;
          float a = (part > .5 && part < 2.5) ? side*(.10 + wild*(2.55 + .35*sin(t*1.3 + side)) + (1. - wild)*.10*sin(t*.3)) : 0.;
          m = mat2(cos(a),sin(a),-sin(a),cos(a));
          return a;
        }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        float wild = wildness(); mat2 swing; bodyTurn(swing,finish.y,wild);
        {
          float t = time*(6. + 3.*seed.z) + seed.w*6.283, sx = finish.y < .5 || finish.y > 2.5 ? 0. : finish.y < 1.5 ? .20 : -.20;
          if (sx != 0.) { transformed.xy = swing*(transformed.xy - vec2(sx,1.36)) + vec2(sx,1.36); }
          // Two in three have an umbrella, and each opens it in its own time.
          if (finish.y > 3.5) {
            float open = step(.36,fract(seed.z*3.7 + seed.x))*smoothstep(0.,.3,brolly*1.3 - .3*seed.w);
            transformed.xz *= open; transformed.xz += .05*vec2(sin(t*.22),cos(t*.19))*(transformed.y - 1.); 
            if (open < .01) transformed = vec3(0.,1.2,0.);
          }
          // Hats and long hair by lot.
          if (abs(finish.x - 3.) < .1 || (abs(finish.x - 6.) < .1 && finish.y > 2.5)) { if (seed.y > .62) transformed = vec3(0.,1.6,0.); }
          transformed.x += .05*sin(t*.5)*transformed.y*(.3 + wild);
          transformed.y += wild*wild*.26*abs(sin(t*.62));
        }`)
    }
    material.onBeforeCompile = shader => {
      bend(shader)
      shader.vertexShader = shader.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        { mat2 turn; bodyTurn(turn,finish.y,wildness()); objectNormal.xy = turn*objectNormal.xy; }`)
        .replace('#include <color_vertex>', `#include <color_vertex>
        vColor.rgb *= worn(finish.x,seed);`)
    }
    material.customProgramCacheKey = () => 'motocross crowd 3'
    // Their shadows lift the arms as they do, and hold an umbrella only when it rains.
    const shadow = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
    shadow.onBeforeCompile = bend
    shadow.customProgramCacheKey = () => 'motocross crowd shadow 3'
    this.all = new Float32Array(16 * n); this.lots = new Float32Array(seeds)
    for (const level of fine ? [2, 1, 0] as const : [1, 0] as const) {
      const geometry = person(level), mesh = new T.InstancedMesh(geometry, material, n)
      geometry.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(4 * n), 4).setUsage(T.DynamicDrawUsage))
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.name = 'Motocross · crowd ' + level
      mesh.receiveShadow = true; mesh.castShadow = fine; mesh.customDepthMaterial = shadow
      mesh.frustumCulled = false
      this.bands.push(mesh); this.root.add(mesh)
    }
    const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), y = new T.Vector3(0, 1, 0)
    for (let i = 0; i < n; i++) m.compose(p.set(at[5 * i], at[5 * i + 1], at[5 * i + 2]), q.setFromAxisAngle(y, at[5 * i + 3]), s.setScalar(at[5 * i + 4])).toArray(this.all, 16 * i)
    this.root.name = 'Motocross · everybody'
    this.sort(origin.x, origin.z, 0, 0, 1)
    this.lights(at, seeds)
  }
  private lights(at: readonly number[], seeds: readonly number[]) {
    const n = this.count, place = new Float32Array(3 * n), seed = new Float32Array(4 * n)
    for (let i = 0; i < n; i++) { place.set([at[5 * i], at[5 * i + 1] + 1.95 * at[5 * i + 4], at[5 * i + 2]], 3 * i); seed.set(seeds.slice(4 * i, 4 * i + 4), 4 * i) }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(place, 3)); g.setAttribute('seed', new T.BufferAttribute(seed, 4))
    const points = new T.Points(g, new T.ShaderMaterial({
      name: 'Torches of the crowd', transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
      uniforms: { torch: this.torch, time: this.time },
      vertexShader: `uniform float torch, time; attribute vec4 seed; varying vec3 tone;
        void main() {
          float on = smoothstep(seed.y*.8,seed.y*.8 + .2,torch), t = time*(2. + 2.*seed.z) + 6.283*seed.w;
          vec3 p = position + vec3(.35*sin(t),.12*abs(sin(t*1.3)),.35*cos(t*.8));
          vec4 q = modelViewMatrix*vec4(p,1.);
          gl_Position = on < .01 ? vec4(2.,2.,2.,1.) : projectionMatrix*q;
          gl_PointSize = clamp(projectionMatrix[1][1]*420.*.16/max(1.,-q.z),1.6,26.);
          tone = mix(vec3(1.,.86,.62),mix(vec3(.62,.86,1.),vec3(1.,.55,.80),step(.7,seed.z)),step(.45,seed.x))*on*(2.4 + 1.2*sin(t*2.));
        }`,
      fragmentShader: `varying vec3 tone; void main() { vec2 p = 2.*gl_PointCoord - 1.; float d = dot(p,p); if (d > 1.) discard; float k = 1. - d; gl_FragColor = vec4(tone*(k*k*k + .8*smoothstep(.10,.0,d)),1.); }`,
    }))
    points.name = 'Torches of the crowd'; points.frustumCulled = false
    this.root.add(points)
  }
  /** Who is drawn how, from where the lens is. Whoever stands well behind it is not drawn at all. */
  see(eye: T.Vector3, aim: T.Vector3, fov: number) {
    const { seen } = this, dx = aim.x - eye.x, dz = aim.z - eye.z, d = Math.hypot(dx, dz), up = Math.abs(aim.y - eye.y), level = d > up * .6
    const fx = level ? dx / d : 0, fz = level ? dz / d : 0, zoom = Math.tan(fov * .00873) / .577
    if ((eye.x - seen.x) ** 2 + (eye.z - seen.z) ** 2 < 2.6 && fx * seen.fx + fz * seen.fz > .996 && Math.abs(zoom - seen.zoom) < .1) return
    this.sort(eye.x, eye.z, fx, fz, zoom)
  }
  private sort(x: number, z: number, fx: number, fz: number, zoom: number) {
    const { all, lots, bands, count, seen } = this, last = bands.length - 1
    seen.x = x; seen.z = z; seen.fx = fx; seen.fz = fz; seen.zoom = zoom
    for (const band of bands) band.count = 0
    for (let i = 0; i < count; i++) {
      const dx = all[16 * i + 12] - x, dz = all[16 * i + 14] - z
      if (dx * fx + dz * fz < -15) continue
      const far = Math.hypot(dx, dz) * zoom, k = far > 62 ? last : last === 2 && far > 26 ? 1 : 0, band = bands[k], to = band.count++
      const m = band.instanceMatrix.array as Float32Array, s = (band.geometry.attributes.seed as T.InstancedBufferAttribute).array as Float32Array
      for (let j = 0; j < 16; j++) m[16 * to + j] = all[16 * i + j]
      for (let j = 0; j < 4; j++) s[4 * to + j] = lots[4 * i + j]
    }
    for (const band of bands) if (band.count) { band.instanceMatrix.needsUpdate = true; band.geometry.attributes.seed.needsUpdate = true }
  }
  /** Something worth shouting about, here. */
  excite(x: number, z: number, strength: number) { if (strength >= this.thrill.value.w) this.thrill.value.set(x, 0, z, strength) }
  update(dt: number) {
    this.time.value += dt
    const { value } = this.thrill
    value.w = Math.max(0, value.w - dt * .42)
  }
}
