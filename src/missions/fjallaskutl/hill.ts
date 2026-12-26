import * as T from 'three'
import { GlowLights } from '../../glow-lights'
import { activeGraphics } from '../../graphics'
import { lampField } from '../../lamp-field'
import { cairns, clamp, cragTop, mix, part, reach, smooth, spotAt, type Trail } from './trail'
import { growth, plainMap } from './growth'
import { lots, stoneShape } from './soil'
import { solidMaterial } from '../motokross/bikes'
import { look, Solid, type V } from '../motokross/solid-kit'

// What stands and runs beside the way: cairns with a lantern in them, the water
// that falls over the steps, the bog and its cotton grass, and the tide.

const waterCode = /* glsl */`
  float hashW(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
  float noiseW(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(hashW(i),hashW(i + vec2(1.,0.)),f.x),mix(hashW(i + vec2(0.,1.)),hashW(i + vec2(1.,1.)),f.x),f.y); }
  float tideEdge(float s) { return tide + 1.9*sin(clock*.55 + s*.03) + .8*sin(clock*.93 - s*.11) + .3*sin(s*.7 + clock) + .12*sin(s*2.3); }
  float wavesW(vec2 p, float run) { return noiseW(vec2(p.x*2.3,p.y*1.1 - clock*run)) + .55*noiseW(vec2(p.x*5.7 + 3.,p.y*2.9 - clock*run*2.1)) + .3*noiseW(p*9.1 + clock*.7); }
`

const q = new T.Quaternion(), p = new T.Vector3(), k = new T.Vector3(), e = new T.Euler(), colour = new T.Color()
const warm = 0xffb45a

export class Hill {
  readonly root = new T.Group()
  /** Where the sea ends on the sand, metres beside the way. */
  private readonly tide = { value: -11 }
  private readonly clock = { value: 0 }
  private readonly dark = { value: 0 }
  private readonly lamps: { x: number, y: number, z: number, flare: number }[] = []
  private readonly glass?: T.InstancedMesh
  readonly glow?: GlowLights

  constructor(private readonly trail: Trail, private readonly from: number, private readonly to: number, night: boolean, stone: T.Material) {
    this.root.name = 'Over the mountain · beside the way'
    const has = (id: Parameters<typeof part>[0]) => part(id).from >= from - 1 && part(id).to <= to + 1
    this.dark.value = night ? 1 : 0
    const water = this.water()
    if (has('bog')) { this.pool(water, part('bog').from + .5, part('bog').to - .5, 6.4, -.19, .15); this.cotton() }
    if (has('crag')) this.fall(water)
    if (has('sand')) this.sea(water)
    this.glass = this.piles(stone)
    this.root.add(growth(trail, from, to))
    if (activeGraphics().shader === 'high') { this.glow = new GlowLights(); this.glow.night = night; this.root.add(this.glow.mesh) }
  }

  private water() {
    const material = new T.MeshStandardMaterial({ name: 'Water on the mountain', color: 0xffffff, roughness: .07, metalness: 0, transparent: true, depthWrite: false })
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { clock: this.clock, tide: this.tide, dark: this.dark })
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 way; attribute vec4 run; varying vec2 vWay; varying vec4 vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = way; vRun = run;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', () => '#include <common>\nuniform float clock, tide, dark; varying vec2 vWay; varying vec4 vRun;\n' + waterCode)
        // way: metres beside and along. run: how fast along, foam, 1 the sea, how it is turned.
        .replace('#include <color_fragment>', `
          float shore = 99., foam = vRun.y, alight = 0.;
          if (vRun.z > .5) {
            shore = tideEdge(vWay.y) - vWay.x;
            if (shore < 0.) discard;
            // At night whatever lives in the edge of it glows.
            float fine = noiseW(vec2(vWay.x*8.,vWay.y*1.7 + clock*3.2));
            alight = dark*.55*smoothstep(1.3,.15,shore)*smoothstep(.45,.85,fine);
            float roll = sin(shore*.42 + clock*1.15 + .6*noiseW(vWay*.3));
            foam = max(foam,smoothstep(.55,.0,shore + .5*noiseW(vWay*3.) - .25)*.95 + smoothstep(.72,.98,roll)*smoothstep(16.,3.,shore)*.85 + .4*smoothstep(4.,0.,shore)*noiseW(vWay*2.2 + clock*.2));
          }
          float wa = wavesW(vWay,vRun.x), lace = smoothstep(1.05,1.42,wa + foam*.95)*smoothstep(.02,.22,foam);
          float white_ = clamp(max(lace,smoothstep(.62,1.,foam)*(.55 + .5*noiseW(vec2(vWay.x*4.,vWay.y*2. - clock*vRun.x*2.4)))),0.,1.);
          diffuseColor.rgb = mix(vRun.z > .5 ? vec3(.018,.075,.085) : vec3(.030,.055,.048),vRun.z > .5 ? vec3(.86,.92,.94) : vec3(.46,.54,.57),white_);
          diffuseColor.a = mix(vRun.z > .5 ? mix(.30,.88,smoothstep(0.,7.,shore)) : .66,.94,white_);
          if (vRun.x < 0.) {
            // It falls in strands that break up on their way down, thin at both sides, and the rock shows between them.
            float across = min(vWay.x + 3.75,-.30 - vWay.x), sway = noiseW(vec2(vWay.x*1.1,vWay.y*.35 + clock*1.2));
            float strand = noiseW(vec2(vWay.x*3.2 + 1.4*sway,vWay.y*.45 + clock*2.2)), thin = noiseW(vec2(vWay.x*9. + 2.2*sway,vWay.y*1.4 + clock*5.4)), beads = noiseW(vec2(vWay.x*21.,vWay.y*4.4 + clock*10.5));
            float veil = smoothstep(-.10,.65,across - .65*strand + .12)*smoothstep(.34,.86,strand*.62 + thin*.44 + beads*.18 + .12*smoothstep(.3,1.2,across));
            diffuseColor.rgb = mix(vec3(.10,.16,.18),mix(vec3(.40,.52,.58),vec3(.95,.98,1.),smoothstep(.40,.95,thin*.6 + beads*.5)),.22 + .78*veil);
            diffuseColor.a *= mix(.06,.95,veil);
          }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.02,.46,.52)*alight;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.06,.75,white_);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float d = .06, w0 = wa, wx = wavesW(vWay + vec2(d,0.),vRun.x), wy = wavesW(vWay + vec2(0.,d),vRun.x);
            vec2 bump = vec2(wx - w0,wy - w0)/d*.045; vec2 f = vec2(cos(vRun.w),sin(vRun.w));
            vec3 lean = vec3(-f.y,0.,f.x)*bump.x + vec3(f.x,0.,f.y)*bump.y;
            normal = normalize(normal - (viewMatrix*vec4(lean,0.)).xyz); }`)
    }
    material.customProgramCacheKey = () => 'water on the mountain 5'
    return material
  }
  private sheet(name: string, material: T.Material, ss: readonly number[], lats: readonly number[], high: (s: number, lat: number) => number, run: (s: number, lat: number) => readonly [number, number, number], along: readonly number[] = ss) {
    const n = lats.length, at: number[] = [], normal: number[] = [], way: number[] = [], flow: number[] = [], index: number[] = [], spot = { x: 0, z: 0, fx: 0, fz: 0 }
    ss.forEach((s, j) => lats.forEach((lat, i) => {
      spotAt(s, lat, spot)
      const d = .15, y = high(s, lat), ds = (high(s + d, lat) - high(s - d, lat)) / (2 * d), dl = (high(s, lat + d) - high(s, lat - d)) / (2 * d), l = Math.hypot(ds, dl, 1), [speed, foam, sea] = run(s, lat)
      at.push(spot.x, y, spot.z); normal.push((-ds * spot.fx + dl * spot.fz) / l, 1 / l, (-ds * spot.fz - dl * spot.fx) / l)
      way.push(lat, along[j]); flow.push(speed, foam, sea, Math.atan2(spot.fz, spot.fx))
      if (j < ss.length - 1 && i < n - 1) { const c = j * n + i; index.push(c, c + 1, c + n, c + 1, c + n + 1, c + n) }
    }))
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setAttribute('way', new T.Float32BufferAttribute(way, 2)); g.setAttribute('run', new T.Float32BufferAttribute(flow, 4)); g.setIndex(index)
    const mesh = new T.Mesh(g, material)
    mesh.name = name; mesh.receiveShadow = true; mesh.renderOrder = 2
    this.root.add(mesh)
  }
  private pool(material: T.Material, a: number, b: number, wide: number, deep: number, speed: number) {
    this.sheet('Bog water', material, steps(a, b, 1.5), steps(-wide, wide, 1.2), (s, lat) => this.trail.floor(s, lat) + deep, () => [speed, 0, 0])
  }
  /** It comes over the edge, falls from step to step on their left, and is gone under the stones. */
  private fall(material: T.Material) {
    const crag = part('crag'), { trail } = this, high = (s: number, lat: number) => trail.height(s, lat) + .055 + .03 * Math.sin(lat * 3 + s) - .10 * smooth(.95, 0, Math.abs(lat + .3)) - .12 * smooth(-3.0, -3.8, lat)
    // Water that falls has to be measured along the way it falls.
    const rows = steps(crag.from + 1, cragTop + 9, .12), along = [0]
    for (let i = 1; i < rows.length; i++) along.push(along[i - 1] + Math.hypot(rows[i] - rows[i - 1], high(rows[i], -2) - high(rows[i - 1], -2)))
    this.sheet('The falls', material, rows, steps(-3.7, -.35, .28), high, (s, lat) => {
      const fall = clamp((trail.height(s + .2, lat) - trail.height(s - .2, lat)) / .4 * .8), foot = clamp((trail.height(s + 1.1, lat) - trail.height(s, lat)) * .9)
      return [-(1.6 + 2.6 * fall), Math.max(fall, foot * .75), 0]
    }, along)
  }
  private sea(material: T.Material) {
    const s0 = part('sand'), { trail } = this
    this.sheet('The tide', material, steps(s0.from + 26, s0.to, 3), [-64, -56, -48, -42, -37, -32, -28, -25, -22, -19, -16.5, -14.5, -13, -11.5, -10, -8.5, -7, -5.5, -4, -2.5, -1, .5, 2, 3.5, 5, 6.5, 8, 9.5, 11, 12.5], (s, lat) => {
      const a = spotAt(s, lat), ground = lat > -reach + 3 ? trail.skin(s, lat) : trail.land.height(a.x, a.z)
      return Math.max(ground + .05, .12 + .02 * lat / 64) + (lat < -30 ? .03 : 0)
    }, () => [.35, 0, 1])
  }

  /** White heads of cotton grass, nodding. */
  private cotton() {
    const s = new Solid(), stem = look(0x6f7d3c, .9), wool = look(0xf6f4ec, .95), lot = lots(91), list: T.Matrix4[] = [], bog = part('bog')
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, r = .05 + .10 * lot(), h = .30 + .22 * lot(), x = Math.cos(a) * r, z = Math.sin(a) * r, top: V = [x * 2.1, h, z * 2.1]
      s.tube(stem, [[x * .5, 0, z * .5], [x, h * .6, z], top], .0028, { sides: 3, steps: 3, caps: false })
      s.grid(wool, 6, 4, (u, v) => { const q_ = u * 6.283, w = Math.sin(v * Math.PI) ** .7 * .026; return [top[0] + Math.cos(q_) * w + .012 * v, top[1] - .022 + v * .062, top[2] + Math.sin(q_) * w] }, { closed: true, flip: true })
      s.grid(look(0x8a8c45, .9), 1, 3, (u, v) => [x * .4 + Math.cos(a + 1) * (.02 + .10 * v * v) + (u - .5) * .008 * (1 - v), v * h * .62, z * .4 + Math.sin(a + 1) * (.02 + .10 * v * v)])
    }
    for (let i = 0; i < 330; i++) {
      const at = mix(bog.from - 4, bog.to + 5, lot()), side = lot() < .5 ? -1 : 1, lat = side * (1.15 + 7.5 * lot() ** 1.4), spot = spotAt(at, lat), g = .8 + .7 * lot()
      list.push(new T.Matrix4().compose(p.set(spot.x, this.trail.skin(at, lat) - .02, spot.z), q.setFromEuler(e.set(.12 * (lot() - .5), lot() * 6.3, .16 * (lot() - .5))), k.setScalar(g)))
    }
    this.root.add(many('Cotton grass', s.geometry(), list))
  }
  /** Cairns, and in each of them a lantern that somebody has lit. */
  private piles(stone: T.Material) {
    const here = cairns.filter(c => c.s > this.from && c.s < this.to), rocks: T.Matrix4[] = [], glass: T.Matrix4[] = [], frame: T.Matrix4[] = []
    here.forEach((c, n) => {
      const lot = lots(17 + n * 5), spot = spotAt(c.s, c.lat), base = this.trail.skin(c.s, c.lat)
      let y = base - .12
      for (let i = 0; i < 9; i++) {
        const r = mix(.52, .24, i / 8), h = .10 + .05 * lot(), count = i < 4 ? 3 : i < 7 ? 2 : 1
        for (let j = 0; j < count; j++) { const a = j / count * 6.283 + i * 1.1, o = count > 1 ? r * .52 : 0; rocks.push(new T.Matrix4().compose(p.set(spot.x + Math.cos(a) * o, y + h, spot.z + Math.sin(a) * o), q.setFromEuler(e.set(.14 * (lot() - .5), a + lot(), .14 * (lot() - .5))), k.set(r * (count > 1 ? .74 : 1), h * 1.1, r * (count > 1 ? .62 : .9)))) }
        y += h * 1.72
      }
      const top = y + .05
      glass.push(new T.Matrix4().makeTranslation(spot.x, top, spot.z)); frame.push(glass[n].clone())
      this.lamps.push({ x: spot.x, y: top + .15, z: spot.z, flare: 0 })
    })
    if (!here.length) return undefined
    const mesh = new T.InstancedMesh(stoneShape(2, 21), stone, rocks.length)
    rocks.forEach((r, i) => mesh.setMatrixAt(i, r))
    mesh.name = 'Cairns'; mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere()
    const s = new Solid(), iron = look(0x1c1d20, .5, .6), brass = look(0xd2a24a, .3, .9)
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.tube(iron, [[x * .085, 0, z * .085], [x * .085, .25, z * .085]], .008, { sides: 6 })
    s.block(iron, [0, .008, 0], [.205, .022, .205], .2); s.block(iron, [0, .255, 0], [.215, .022, .215], .2)
    s.loft(iron, [[.262, .100, .100], [.31, .058, .058], [.338, .020, .020]], { sides: 4, square: .8, cap: true }); s.tube(brass, [[-.055, .345, 0], [0, .41, 0], [.055, .345, 0]], .006, { sides: 6 })
    s.loft(look(0xfff2d0, .5), [[.018, .022, .022], [.115, .021, .021]], { sides: 10, cap: true })
    this.root.add(mesh, many('Lanterns', s.geometry(), frame))
    const flame = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8).scale(.030, .055, .030).translate(0, .155, 0), new T.MeshBasicMaterial({ name: 'Lantern light', color: 0xffffff, toneMapped: true }), glass.length)
    flame.name = 'Lantern light'; flame.frustumCulled = false
    glass.forEach((g, i) => { flame.setMatrixAt(i, g); flame.setColorAt(i, new T.Color(4, 2.1, .7)) })
    this.root.add(flame)
    return flame
  }
  /** The sea goes out, down to where the sand is as low as the sea itself: there is a party on the beach. */
  ebb() { this.tide.value = -70 }
  get shore() { return this.tide.value }
  /** A lantern flares up as they pass. */
  flare(i: number) { const l = this.lamps[i]; if (l) l.flare = 1; return l }

  update(dt: number, eye: T.Vector3) {
    this.clock.value += dt
    const t = this.clock.value
    this.lamps.forEach((l, i) => {
      l.flare = Math.max(0, l.flare - dt * .55)
      const beat = (.8 + .2 * Math.sin(t * 9 + i * 4) * Math.sin(t * 5.3 + i)) * (1 + 2.4 * l.flare)
      this.glass?.setColorAt(i, colour.setRGB(4 * beat, 2.1 * beat, .7 * beat))
      if (l.flare > 0) lampField.add(l.x, l.y + .4, l.z, 9 + 6 * l.flare, warm, .4 * beat)
      if ((l.x - eye.x) ** 2 + (l.z - eye.z) ** 2 < 160 ** 2) this.glow?.add(l.x, l.y, l.z, 3.4 + 3 * l.flare, warm, .35 * beat, false)
    })
    if (this.glass?.instanceColor) this.glass.instanceColor.needsUpdate = true
  }
}

export const steps = (a: number, b: number, gap: number) => { const n = Math.max(1, Math.round((b - a) / gap)); return Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n)) }
/** Many of one thing made of Solid parts, in one draw. */
export function many(name: string, shape: T.BufferGeometry, list: readonly T.Matrix4[], colours: { first: number, second: number } = { first: 0xd8231f, second: 0xf4f5f3 }) {
  const mesh = new T.InstancedMesh(shape, solidMaterial(plainMap(), name, false, { team: { ...colours, number: '', name: '' }, state: new T.Vector4() }), list.length)
  list.forEach((one, i) => mesh.setMatrixAt(i, one))
  mesh.name = name; mesh.castShadow = mesh.receiveShadow = true
  mesh.computeBoundingSphere()
  return mesh
}
