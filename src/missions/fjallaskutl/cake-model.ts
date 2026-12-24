import * as T from 'three'
import { brave, candles, type Cake } from './cake'
import { clamp, mix } from './trail'

// The cake as it is seen: three layers of sponge under icing that runs, cream,
// strawberries, and ten candles. The graphics card bends it: every corner knows
// which layer it belongs to and how high up, and four floors say where each
// layer stands, how wide it has spread and how far it leans.

const tau = 2 * Math.PI
export const tierR = [.232, .165, .104], tierH = [.125, .108, .096]
const hex = (c: number) => new T.Color(c)
const icings = [0xf47fa8, 0xfff3dc, 0x7fd8cf], sponges = [0x6f4126, 0xe8bd72, 0xf2d79a]
/** Where the wick of each candle is: layer, angle from straight behind, metres from the middle. */
const wicks = Array.from({ length: candles }, (_, i) => i === brave ? { tier: 2, a: 0, r: 0, tall: .070 } : i < 5 ? { tier: 0, a: (i - 2) * .92, r: .200, tall: .092 } : { tier: 1, a: (i - 6.5) * 1.18, r: .136, tall: .092 })

class Dough {
  readonly at: number[] = []; readonly normal: number[] = []; readonly colour: number[] = []; readonly tier: number[] = []; readonly look: number[] = []; readonly index: number[] = []
  /** tier: layer, height in it 0 to 1, metres over it, and what it is: 0 sponge and icing, 1 as painted, 2 strawberry. */
  put(p: readonly number[], n: readonly number[], c: T.Color, tier: number, v: number, over: number, kind: number, rough: number) { this.at.push(p[0], 0, p[1]); this.normal.push(n[0], n[1], n[2]); this.colour.push(c.r, c.g, c.b); this.tier.push(tier, v, over, kind); this.look.push(rough); return this.at.length / 3 - 1 }
  grid(cols: number, rows: number, make: (u: number, v: number) => number) {
    const ids: number[] = []
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) ids.push(make(i / cols, j / rows))
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = j * (cols + 1) + i; this.index.push(ids[k], ids[k + cols + 1], ids[k + 1], ids[k + 1], ids[k + cols + 1], ids[k + cols + 2]) }
  }
  /** A little ball of something on a layer: berry, cream, sprinkle. */
  blob(tier: number, x: number, z: number, up: number, w: number, h: number, c: T.Color, kind: number, rough: number, form: (t: number) => number = t => Math.sin(t * Math.PI), sides = 9, rows = 6, twist = 0) {
    this.grid(sides, rows, (u, t) => {
      const a = -u * tau + twist * t, r = form(t) * w, n = new T.Vector3(Math.cos(a), (.5 - t) * -1.6, Math.sin(a)).normalize()
      const ridge = twist ? 1 + .16 * Math.cos(a * 5 - twist * t * 5) : 1
      return this.put([x + Math.cos(a) * r * ridge, z + Math.sin(a) * r * ridge], [n.x, n.y, n.z], c, tier, 1, up + t * h, kind, rough)
    })
  }
  stick(tier: number, x: number, z: number, r: number, from: number, to: number, paint: (u: number, t: number) => T.Color, rough = .5) {
    this.grid(9, 10, (u, t) => { const a = -u * tau; return this.put([x + Math.cos(a) * r, z + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], paint(u, t), tier, 1, mix(from, to, t), 1, rough) })
    this.grid(9, 1, (u, t) => { const a = -u * tau, q = r * (1 - t); return this.put([x + Math.cos(a) * q, z + Math.sin(a) * q], [0, 1, 0], paint(u, 1), tier, 1, to, 1, rough) })
  }
}

function bake() {
  const d = new Dough(), white = hex(0xffffff), cream = hex(0xfffaf0), red = hex(0xd3122a), green = hex(0x3f9a34)
  let seed = 7
  const lot = () => (seed = seed * 16807 % 2147483647) / 2147483647
  tierR.forEach((r, i) => {
    const out = tierR[i + 1] ?? 0
    // The side, a rounded edge, and the top of it.
    d.grid(84, 14, (u, v) => { const a = -u * tau, round = v > .9 ? 1 - .05 * ((v - .9) / .1) ** 2 : 1; return d.put([Math.cos(a) * r * round, Math.sin(a) * r * round], [Math.cos(a), v > .94 ? .8 : 0, Math.sin(a)], white, i, v, 0, 0, .55) })
    d.grid(84, 3, (u, v) => { const a = -u * tau, q = mix(r * .95, Math.max(0, out * .8), v); return d.put([Math.cos(a) * q, Math.sin(a) * q], [Math.cos(a) * (1 - v) * .5, 1, Math.sin(a) * (1 - v) * .5], white, i, 1, .003 * Math.sin(v * Math.PI), 0, .5) })
    // Cream in little twists along the foot of each layer.
    const n = [22, 16, 11][i]
    for (let k = 0; k < n; k++) { const a = k / n * tau + i, q = r + .010; d.blob(i, Math.cos(a) * q, Math.sin(a) * q, -tierH[i] + .002, .022, .030, i === 1 ? hex(0xff9fc0) : cream, 1, .5, t => (1 - t) ** .7 * (t < .06 ? t / .06 : 1), 10, 5, 2.2) }
    // And round the top edge, where the next one does not stand.
    const m = [18, 13, 8][i]
    for (let k = 0; k < m; k++) { const a = (k + .5) / m * tau, q = r - .022; d.blob(i, Math.cos(a) * q, Math.sin(a) * q, 0, .017, .024, i === 2 ? hex(0xffc4d8) : cream, 1, .5, t => (1 - t) ** .7 * (t < .06 ? t / .06 : 1), 9, 5, 2.2) }
    for (let k = 0; k < [70, 46, 26][i]; k++) { const a = lot() * tau, q = mix(out + .012, r - .03, lot()); d.blob(i, Math.cos(a) * q, Math.sin(a) * q, .001, .0045, .005, hex([0xff4c25, 0xffc61a, 0x2f8fe0, 0x35b46b, 0xffffff, 0x8a4fd0][k % 6]), 1, .4, t => Math.sin(t * Math.PI), 5, 3) }
  })
  // Strawberries, and one of them right at the front of the top for whoever is quick.
  const berry = (tier: number, a: number, q: number, k: number, kind: number) => {
    const x = Math.sin(a) * q, z = Math.cos(a) * q
    d.blob(tier, x, z, .004, .024 * k, .046 * k, red, kind, .28, t => (t < .3 ? Math.sin(t / .3 * Math.PI / 2) : Math.cos((t - .3) / .7 * Math.PI / 2) ** .75), 12, 9)
    for (let i = 0; i < 5; i++) { const b = i / 5 * tau; d.blob(tier, x + Math.cos(b) * .011 * k, z + Math.sin(b) * .011 * k, .002, .010 * k, .005, green, kind === 2 ? 3 : 1, .6, t => Math.sin(t * Math.PI), 5, 3) }
  }
  for (const [tier, n, q] of [[0, 5, .200], [1, 4, .136]] as const) for (let k = 0; k < n; k++) berry(tier, (k - (n - 1) / 2) * (tier ? 1.18 : .92) + (tier ? .59 : .46) * (k % 2 ? 1 : 1) + (k === n - 1 ? .5 : 0), q, 1, 1)
  for (let k = 0; k < 5; k++) berry(2, .63 + k / 5 * tau, .060, 1.08, k === 0 ? 2 : 1)
  // The candles: striped like barber's poles, and the small one gold.
  wicks.forEach((w, i) => {
    const x = Math.sin(w.a) * w.r, z = Math.cos(w.a) * w.r, stripe = hex([0x2f8fe0, 0xff4c25, 0x35b46b, 0xffc61a, 0x8a4fd0][i % 5])
    d.stick(w.tier, x, z, i === brave ? .0095 : .0082, 0, w.tall, (u, t) => i === brave ? hex(0xf0b93a) : Math.sin(u * tau + t * 17) > 0 ? stripe : white, .35)
    d.stick(w.tier, x, z, .0014, w.tall, w.tall + .010, () => hex(0x1a1512), .9)
  })
  const g = new T.BufferGeometry(), put = (name: string, list: number[], n: number) => g.setAttribute(name, new T.Float32BufferAttribute(list, n))
  put('position', d.at, 3); put('normal', d.normal, 3); put('color', d.colour, 3); put('tier', d.tier, 4); put('gloss', d.look, 1)
  g.setIndex(d.index)
  g.boundingSphere = new T.Sphere(new T.Vector3(0, .2, 0), .6)
  return g
}

const wickCode = { vertex: /* glsl */`
  attribute vec4 spot; attribute vec4 fire;
  uniform vec2 lean; uniform float time;
  varying vec2 at; varying vec4 vFire;
  void main() {
    at = position.xy; vFire = fire;
    vec4 view = modelViewMatrix*vec4(spot.xyz,1.);
    float up = position.y*.5 + .5, big = fire.z > .5 ? 1. : 0.;
    // The flame, a glow round it, or a thread of smoke when it is gone.
    vec2 size = big > .5 ? vec2(.22,.22) : fire.y > 0. ? vec2(.020 + .05*fire.y,.035 + .16*fire.y) : vec2(.015,.033)*(.45 + .55*fire.x);
    vec2 off = vec2(position.x*size.x,big > .5 ? position.y*size.y + .02 : up*2.*size.y - .004);
    vec3 blown = (viewMatrix*vec4(lean.x,0.,lean.y,0.)).xyz;
    if (big < .5) off += blown.xy*up*up*(fire.y > 0. ? .10*fire.y*3. : .05) + vec2(sin(time*17. + spot.w*9.)*.0025*up,0.);
    view.xy += off*spot.w;
    gl_Position = projectionMatrix*view;
  }`, fragment: /* glsl */`
  uniform float time;
  varying vec2 at; varying vec4 vFire;
  void main() {
    if (vFire.z > .5) { float d = length(at); float k = pow(max(0.,1. - d),2.6)*vFire.x; gl_FragColor = vec4(vec3(1.,.46,.13)*k*.42*vFire.w,0.); }
    else if (vFire.y > 0.) {
      float t = vFire.y, up = at.y*.5 + .5, wave = .35*sin(up*9. - time*5.)*up, d = abs(at.x - wave)/(.25 + .6*up), a = smoothstep(1.,0.,d)*(1. - up)*smoothstep(0.,.1,up)*(1. - t)*.5;
      gl_FragColor = vec4(vec3(.62,.63,.66)*a,a);
    } else {
      float up = at.y*.5 + .5, w = sin(min(1.,up*1.12 + .02)*3.14159)*(1. - .55*up), d = abs(at.x)/max(.02,w), body = smoothstep(1.,.35,d)*step(up,.97);
      float core = smoothstep(.75,.0,d)*smoothstep(.95,.2,up), blue = smoothstep(.22,.02,up)*body;
      vec3 c = mix(vec3(1.,.36,.05),vec3(1.,.86,.50),core)*3.6*body; c = mix(c,vec3(.12,.25,1.)*1.2,blue*.8);
      gl_FragColor = vec4(c*vFire.x,body*vFire.x*.35);
    }
    if (gl_FragColor.a + dot(gl_FragColor.rgb,vec3(1.)) < .003) discard;
  }` }

export class CakeModel {
  /** Stands with its foot in the middle of the tray. */
  readonly root = new T.Group()
  readonly mesh: T.Mesh
  readonly fire: T.Mesh
  /** Floors: x, z, height, how wide. The fourth is the top of the top. */
  private readonly floors = [0, 1, 2, 3].map(() => new T.Vector4(0, 0, 0, 1))
  private readonly tilts = [0, 1, 2, 3].map(() => new T.Vector2())
  private readonly own = { floors: { value: this.floors }, tilts: { value: this.tilts }, run: { value: 0 }, stolen: { value: 0 }, warm: { value: 1 }, lamp: { value: 0 } }
  private readonly spots: T.InstancedBufferAttribute
  private readonly fires: T.InstancedBufferAttribute
  private readonly smoke = new Float32Array(candles)
  private readonly was = new Float32Array(candles).fill(1)
  private readonly lean = { value: new T.Vector2() }
  private readonly time = { value: 0 }
  /** Every wick, in the cake's own space. */
  readonly wicks: T.Vector3[] = wicks.map(() => new T.Vector3())

  constructor(size = 1) {
    this.root.name = 'The birthday cake'
    const material = new T.MeshPhysicalMaterial({ name: 'Cake', vertexColors: true, roughness: .55, clearcoat: .25, clearcoatRoughness: .4, side: T.DoubleSide })
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.own)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 tier; attribute float gloss;
        uniform vec4 floors[4]; uniform vec2 tilts[4]; uniform float run, stolen;
        varying vec4 vTier; varying vec3 vCake; varying float vGloss;
        float drip(float a, float i) { return .30 + .17*sin(a*5. + i*2.) + .11*sin(a*11. + i) + .06*sin(a*23. + 2.*i); }`)
        .replace('#include <beginnormal_vertex>', `
        int layer = int(tier.x + .5);
        vec4 low = floors[layer], top = floors[layer + 1];
        float up_ = tier.y, soft = up_*up_*(3. - 2.*up_);
        vec2 slope = mix(tilts[layer],tilts[layer + 1],up_), shear = (top.xy - low.xy)/max(.02,top.z - low.z);
        vec3 objectNormal = normalize(vec3(normal.x,normal.y - dot(normal.xz,shear)*.8,normal.z) + vec3(-slope.x,0.,-slope.y)*normal.y);
        #ifdef USE_TANGENT
        vec3 objectTangent = vec3( tangent.xyz );
        #endif`)
        .replace('#include <begin_vertex>', `
        float angle = atan(position.z,position.x), squash = 1. - min(1.,(top.z - low.z)/(layer == 0 ? ${tierH[0]} : layer == 1 ? ${tierH[1]} : ${tierH[2]}));
        float wide = mix(low.w,top.w,up_) + max(0.,squash)*.34*4.*up_*(1. - up_);
        // Icing hangs over the side in tongues, longer for every knock.
        float hang = tier.w < .5 ? smoothstep(-.10,.05,up_ - 1. + drip(angle,tier.x)*(1. + 1.6*run)) : 0.;
        vec3 transformed = vec3(position.x*wide,mix(low.z,top.z,up_) + tier.z,position.z*wide);
        if (tier.w < .5) transformed.xz *= 1. + .030*hang*step(.001,1. - up_ + .001);
        if ((tier.w > 1.5) && stolen > .5) transformed.y -= 9.;
        transformed.y += dot(slope,transformed.xz);
        transformed.xz += mix(low.xy,top.xy,soft) + slope*-tier.z;
        vTier = tier; vCake = vec3(angle,run,squash); vGloss = gloss;`)
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', () => `#include <common>
        varying vec4 vTier; varying vec3 vCake; varying float vGloss;
        uniform float warm, lamp;
        float drip(float a, float i) { return .30 + .17*sin(a*5. + i*2.) + .11*sin(a*11. + i) + .06*sin(a*23. + 2.*i); }
        float crumb(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
        vec3 icingOf(float i) { return i < .5 ? vec3(${[...hex(icings[0]).toArray()].map(v => v.toFixed(3))}) : i < 1.5 ? vec3(${[...hex(icings[1]).toArray()].map(v => v.toFixed(3))}) : vec3(${[...hex(icings[2]).toArray()].map(v => v.toFixed(3))}); }
        vec3 spongeOf(float i) { return i < .5 ? vec3(${[...hex(sponges[0]).toArray()].map(v => v.toFixed(3))}) : i < 1.5 ? vec3(${[...hex(sponges[1]).toArray()].map(v => v.toFixed(3))}) : vec3(${[...hex(sponges[2]).toArray()].map(v => v.toFixed(3))}); }
        float wetness = 0.;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        if (vTier.w < .5) {
          float a = vCake.x, over = smoothstep(-.02,.02,vTier.y - 1. + drip(a,vTier.x)*(1. + 1.6*vCake.y));
          vec2 cell = vec2(a*60./(1. + vTier.x*.5),vTier.y*22.);
          float n = crumb(floor(cell)), m = crumb(floor(cell*2.7));
          vec3 cake_ = spongeOf(vTier.x)*(.74 + .26*n)*(.80 + .24*m);
          // Two seams of jam and cream.
          float seam = smoothstep(.045,.02,abs(vTier.y - .34 + .012*sin(a*19.)));
          cake_ = mix(cake_,vTier.x < .5 ? vec3(.95,.88,.78) : vec3(.62,.05,.09),seam);
          diffuseColor.rgb = mix(cake_,icingOf(vTier.x),over);
          wetness = over;
        }
        if (vTier.w > 1.5 && vTier.w < 2.5) wetness = 1.;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vTier.w < .5 ? mix(.92,.30,wetness) : vGloss;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Candlelight goes a little way into cream.
        totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.55,.24)*(.035 + .10*smoothstep(.5,1.1,vTier.y))*warm;
        // The string of lanterns over the table and the lamp of the evening: pink, cream and mint, also at night.
        totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.88,.72)*(.62 + .38*clamp(vTier.y,0.,1.))*lamp;`)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= wetness;')
    }
    material.customProgramCacheKey = () => 'birthday cake 2'
    const shape = bake(), mesh = this.mesh = new T.Mesh(shape, material)
    mesh.name = 'The birthday cake'; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false
    // The shadow is that of the cake as it left the oven.
    const cast = new T.Mesh(new T.CylinderGeometry(tierR[2], tierR[0], tierH[0] + tierH[1] + tierH[2], 20).translate(0, .165, 0), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))
    mesh.castShadow = false; cast.castShadow = true; cast.name = 'Shadow of the cake'; cast.frustumCulled = false
    const quad = new T.InstancedBufferGeometry()
    quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); quad.setIndex([0, 1, 2, 1, 3, 2])
    this.spots = new T.InstancedBufferAttribute(new Float32Array(8 * candles), 4).setUsage(T.DynamicDrawUsage); this.fires = new T.InstancedBufferAttribute(new Float32Array(8 * candles), 4).setUsage(T.DynamicDrawUsage)
    quad.setAttribute('spot', this.spots); quad.setAttribute('fire', this.fires); quad.instanceCount = 2 * candles
    const flame = new T.ShaderMaterial({ name: 'Candlelight', vertexShader: wickCode.vertex, fragmentShader: wickCode.fragment, transparent: true, depthWrite: false, uniforms: { lean: this.lean, time: this.time },
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation })
    this.fire = new T.Mesh(quad, flame)
    this.fire.name = 'Candlelight'; this.fire.frustumCulled = false; this.fire.renderOrder = 8
    // A board of silver paper under it.
    const board = new T.Mesh(new T.CylinderGeometry(.268, .272, .008, 44).translate(0, .001, 0), new T.MeshStandardMaterial({ name: 'Silver paper', color: 0xdfe5e8, roughness: .28, metalness: .85 }))
    board.name = 'Cake board'; board.receiveShadow = board.castShadow = true
    this.root.add(mesh, cast, board, this.fire)
    this.root.scale.setScalar(size)
  }
  /** A place on a layer, wherever it is by now: angle from straight behind, metres out and up. */
  on(tier: number, a: number, r: number, over: number, out: T.Vector3) {
    const f = this.floors[tier + 1], t = this.tilts[tier + 1], x = Math.sin(a) * r * f.w, z = Math.cos(a) * r * f.w
    return out.set(x + f.x - t.x * over, f.z + over + t.x * x + t.y * z, z + f.y - t.y * over)
  }
  /** wind right and back in metres a second; night 0 to 1; lamp: how much of the light round it falls on it, 0 to 1. */
  update(dt: number, cake: Cake, wind: { x: number, z: number }, night: number, lamp = 0) {
    this.own.lamp.value = lamp
    this.time.value += dt
    let y = 0
    this.floors[0].set(0, 0, 0, 1 / Math.sqrt(clamp(cake.layers[0].q, .4, 1.2)) * .5 + .5)
    this.tilts[0].set(0, 0)
    let x = 0, z = 0
    cake.layers.forEach((l, i) => {
      const h = tierH[i] * clamp(l.q, .22, 1.3)
      x += l.x; z += l.z; y += h
      const next = cake.layers[i + 1], wide = next ? (1 / Math.sqrt(clamp(l.q, .4, 1.2)) + 1 / Math.sqrt(clamp(next.q, .4, 1.2))) / 2 : 1 / Math.sqrt(clamp(l.q, .4, 1.2))
      this.floors[i + 1].set(x, z, y, wide)
      this.tilts[i + 1].set(-l.x / h * .32 + this.tilts[i].x * .8, -l.z / h * .32 + this.tilts[i].y * .8)
    })
    this.own.run.value = clamp(cake.hurt / 2.4)
    this.own.stolen.value = cake.strawberry ? 0 : 1
    this.root.position.x = cake.x; this.root.position.z = cake.z
    this.lean.value.set(wind.x * .16, wind.z * .16)
    let light = 0
    const t = this.time.value
    for (let i = 0; i < candles; i++) {
      const w = wicks[i], on = cake.flame[i], p = this.on(w.tier, w.a, w.r, w.tall + .006, this.wicks[i])
      if (on <= 0 && this.was[i] > 0) this.smoke[i] = .001
      if (this.smoke[i] > 0) this.smoke[i] = on > 0 || this.smoke[i] > 1 ? 0 : this.smoke[i] + dt * .8
      this.was[i] = on
      const beat = on * (.86 + .14 * Math.sin(t * 13 + i * 5) * Math.sin(t * 7.3 + i))
      light += beat
      const big = i === brave ? .85 : 1
      this.spots.setXYZW(i, p.x, p.y, p.z, big); this.fires.setXYZW(i, beat, on > 0 ? 0 : this.smoke[i], 0, 1)
      this.spots.setXYZW(i + candles, p.x, p.y, p.z, big); this.fires.setXYZW(i + candles, beat, 0, 1, 1.65 * night * night)
    }
    this.spots.needsUpdate = this.fires.needsUpdate = true
    this.own.warm.value = light / candles * (.35 + 1.5 * night)
    return light / candles
  }
}
