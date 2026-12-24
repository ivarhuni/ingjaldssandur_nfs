import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { coatTile } from './coat-tile'
import { gpuJob } from './gpu-jobs'
import { activeGraphics } from './graphics'
import { fastNormals } from './fast-normals'

// Where the dirty water goes. A square of ground on which water really runs: it lies in a
// grid on the graphics card, flows from every cell to the lower one beside it, takes mud
// and foam along, stands in the hollows and gurgles down the drain. What it leaves is wet
// for a while. Pour into it where something is washed; nothing is read back.
//
//   const yard = new Yard((x, z) => ground(x, z), { x, z, size: 20, drain: [x + 2, z], fall: .02 })
//   root.add(yard.mesh); yard.pour(x, z, .4, 3 * dt, .6, .1); yard.update(dt)

export interface YardOptions {
  /** The middle in the world, how wide it is, and how it is turned. */
  x: number, z: number, size: number, yaw?: number
  /** Where the water goes in the end, in metres of the yard. */
  drain?: readonly [number, number]
  /** Metres it falls for each metre towards the drain. */
  fall?: number
  /** How rough the ground is, in metres: .004 for concrete, .02 for gravel. */
  rough?: number
  /** Colour of what the water carries. */
  silt?: number
  /** Water soaks away: 1 on a meadow, 0 on concrete. */
  soak?: number
}
const pours = 12
export class Yard {
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private films: T.WebGLRenderTarget[]
  private readonly bed: T.DataTexture
  private readonly run: FullScreenQuad
  private readonly u
  private readonly list = Array.from({ length: pours }, () => ({ at: new T.Vector4(), what: new T.Vector4() }))
  private used = 0
  private owed = 0
  private awake = 0
  private begun = false
  private readonly free: () => void
  private readonly c: number
  private readonly s: number
  /** How much is on its way to the drain, roughly: for the sound of it. */
  gurgle = 0

  constructor(ground: (x: number, z: number) => number, private readonly o: YardOptions) {
    const { x, z, size, yaw = 0, drain = [0, 0], fall = .012, rough = .006 } = o, side = activeGraphics().shader === 'high' ? 384 : 192, n = 97
    this.c = Math.cos(yaw); this.s = Math.sin(yaw)
    const at = (u: number, v: number) => [x + this.c * u + this.s * v, z - this.s * u + this.c * v] as const
    // ---- the ground, as water sees it: its own shape, and a fall to the drain
    const heights = new Float32Array(4 * n * n), position = new Float32Array(3 * n * n), uv = new Float32Array(2 * n * n), index: number[] = []
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (i / (n - 1) - .5) * size, v = (j / (n - 1) - .5) * size, [wx, wz] = at(u, v), y = ground(wx, wz), k = i + n * j, d = Math.hypot(u - drain[0], v - drain[1])
      heights[4 * k] = (y + d * fall - .10 * Math.exp(-d * d / .12)) * 100
      position.set([wx, y, wz], 3 * k)
      uv.set([i / (n - 1), j / (n - 1)], 2 * k)
      if (i && j) { const a = k - n - 1; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1) }
    }
    let low = Infinity
    for (let k = 0; k < n * n; k++) low = Math.min(low, heights[4 * k])
    for (let k = 0; k < n * n; k++) heights[4 * k] -= low
    this.bed = new T.DataTexture(heights, n, n, T.RGBAFormat, T.FloatType)
    this.bed.minFilter = this.bed.magFilter = T.NearestFilter
    this.bed.needsUpdate = true
    const target = () => new T.WebGLRenderTarget(side, side, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter })
    this.films = [target(), target()]
    this.u = {
      film: { value: this.films[0].texture }, bed: { value: this.bed }, coatTile: { value: coatTile.map }, dt: { value: 0 }, texel: { value: 1 / side }, wide: { value: size }, rough: { value: rough * 100 }, many: { value: 0 },
      drain: { value: new T.Vector4(drain[0] / size + .5, drain[1] / size + .5, .28 / size, 0) }, soak: { value: o.soak ?? .15 },
      pourAt: { value: this.list.map(p => p.at) }, pourWhat: { value: this.list.map(p => p.what) },
    }
    this.run = new FullScreenQuad(new T.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */`
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D film, bed, coatTile;
        uniform float dt, texel, wide, rough, soak;
        uniform vec4 drain, pourAt[${pours}], pourWhat[${pours}];
        uniform int many;
        float bedAt(vec2 p) {
          // The ground between its own points, smoothly, with its small hollows.
          vec2 q = clamp(p,0.,1.)*${n - 1}., i = min(floor(q),${n - 2}.), f = q - i;
          ivec2 k = ivec2(i);
          float a = texelFetch(bed,k,0).r, b = texelFetch(bed,k + ivec2(1,0),0).r, c = texelFetch(bed,k + ivec2(0,1),0).r, d = texelFetch(bed,k + ivec2(1,1),0).r;
          return mix(mix(a,b,f.x),mix(c,d,f.x),f.y) + rough*(texture2D(coatTile,p*wide*.21).r + .4*texture2D(coatTile,p*wide*.83).r);
        }
        void main() {
          vec4 here = texture2D(film,vUv); // water in centimetres, silt, foam, damp
          float top = bedAt(vUv) + here.r, leave = 0.;
          vec3 come = vec3(0.);
          for (int k = 0; k < 4; k++) {
            vec2 at = vUv + (k == 0 ? vec2(texel,0.) : k == 1 ? vec2(-texel,0.) : k == 2 ? vec2(0.,texel) : vec2(0.,-texel));
            if (at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1.) { leave += here.r*.2; continue; }
            vec4 there = texture2D(film,at);
            float high = bedAt(at) + there.r, down = top - high;
            // A thin skin sticks to the ground: only what stands above it runs.
            if (down > 0.) leave += min(max(0.,here.r - .035)*.24,down*.24);
            else { float w = min(max(0.,there.r - .035)*.24,-down*.24), part = w/max(there.r,1e-4); come += vec3(w,there.g*part,there.b*part); }
          }
          float stays = 1. - min(1.,leave/max(here.r,1e-4));
          vec3 next = vec3(here.r - leave,here.gb*stays) + come;
          for (int k = 0; k < many; k++) {
            float d = length((vUv - pourAt[k].xy)/pourAt[k].z), w = exp(-d*d*2.2)*pourAt[k].w;
            next += vec3(w,w*pourWhat[k].x,w*pourWhat[k].y);
          }
          // Down the drain.
          float hole = 1. - smoothstep(.6,1.,length(vUv - drain.xy)/drain.z);
          next *= 1. - .30*hole;
          next.r = max(0.,next.r - dt*(.010 + .05*soak));
          // Mud settles and stays as a film; foam bursts.
          next.g *= exp(-dt*(next.r > .03 ? .05 : .16)); next.b *= exp(-dt*.30);
          gl_FragColor = vec4(min(next,vec3(6.,6.,4.)),max(min(1.,next.r*7.),here.a - dt*.018));
        }` }))
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(position, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(index)
    fastNormals(g)
    const material = new T.MeshStandardMaterial({ name: 'Running water', color: 0xffffff, roughness: .05, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }), silt = new T.Color(o.silt ?? 0x5b4630), clock = this.clock
    material.userData.castShadow = false
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { film: this.u.film, coatTile: this.u.coatTile, yardClock: clock, yardSilt: { value: silt }, yardWide: { value: new T.Vector2(size, 1 / side) }, yardTurn: { value: new T.Vector2(this.c, this.s) } })
      shader.vertexShader = 'varying vec2 vYard;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += .008; vYard = uv;')
      shader.fragmentShader = `varying vec2 vYard; uniform sampler2D film, coatTile; uniform float yardClock; uniform vec3 yardSilt; uniform vec2 yardWide, yardTurn; float yardThere = 0.;
      ` + shader.fragmentShader.replace('#include <lights_physical_fragment>', `{
        vec4 w = texture2D(film,vYard);
        float e = yardWide.y*1.5, rim = smoothstep(0.,.03,min(min(vYard.x,1. - vYard.x),min(vYard.y,1. - vYard.y)));
        vec2 slope = vec2(texture2D(film,vYard + vec2(e,0.)).r - texture2D(film,vYard - vec2(e,0.)).r,texture2D(film,vYard + vec2(0.,e)).r - texture2D(film,vYard - vec2(0.,e)).r);
        float deep = w.r, there = smoothstep(.02,.10,deep)*rim, muddy = clamp(w.g/max(deep,.06),0.,1.), damp = w.a*rim;
        // It runs to where it is lower, and carries its ripples along.
        vec2 go = -slope*2.2, q = vYard*yardWide.x;
        go /= max(1.,length(go)*1.4);
        float p0 = fract(yardClock*.7), p1 = fract(yardClock*.7 + .5), blend3 = abs(p0*2. - 1.);
        #define RIPPLE(o) mix(texture2D(coatTile,(q - go*p0)*.55 + o).r + .5*texture2D(coatTile,(q - go*p0*1.3)*1.7 + o).r,texture2D(coatTile,(q - go*p1)*.55 + .37 + o).r + .5*texture2D(coatTile,(q - go*p1*1.3)*1.7 + .37 + o).r,blend3)
        float h0 = RIPPLE(0.), hx = RIPPLE(vec2(.012,0.)), hy = RIPPLE(vec2(0.,.012));
        vec2 lean = (vec2(hx,hy) - h0)*(.35 + 1.3*min(1.,length(slope)*3.))*there*.7 + slope*.16*there;
        lean = vec2(yardTurn.x*lean.x + yardTurn.y*lean.y,-yardTurn.y*lean.x + yardTurn.x*lean.y);
        normal = normalize(normal - mat3(viewMatrix)*vec3(lean.x,0.,lean.y));
        float froth = texture2D(coatTile,(q - go*mix(p0,p1,blend3))*1.1).g*.6 + texture2D(coatTile,q*2.7).g*.4, foam = smoothstep(.10 + froth*1.05,.30 + froth*1.15,.95*w.b/max(.14,deep*.8))*rim*smoothstep(.01,.06,w.b);
        float brown = max(there*min(1.,muddy*1.5)*(1. - exp(-deep*4.5)),.55*clamp(w.g*1.6,0.,1.)*rim);
        vec3 body = yardSilt*(.75 + .5*texture2D(coatTile,q*.4).r);
        diffuseColor.rgb = mix(body*brown,vec3(.92,.95,.97),foam);
        // Wet ground is darker; clear water lets it through.
        diffuseColor.a = max(max(.44*damp,brown),foam);
        // A skin of water on concrete is dark and shows a little sky, never a lake.
        yardThere = max(.42*there,.22*damp)*(1. - foam);
        roughnessFactor = mix(mix(.42,.16,there),.6,foam);
      }
      #include <lights_physical_fragment>`)
        .replace('#include <opaque_fragment>', 'outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + min(reflectedLight.directSpecular*.25 + reflectedLight.indirectSpecular,vec3(.30))*yardThere;\n#include <opaque_fragment>')
    }
    material.customProgramCacheKey = () => 'running-water'
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = 'Running water'
    this.mesh.receiveShadow = true
    this.mesh.renderOrder = 1
    this.mesh.frustumCulled = false
    this.free = gpuJob(r => this.work(r))
  }
  private readonly clock = { value: 0 }
  /** Water at a place of the world: how far it spreads, centimetres of it, and how much mud and foam it has in it (0 to 1). */
  pour(x: number, z: number, r: number, much: number, silt = 0, foam = 0) {
    const { o, c, s } = this, dx = x - o.x, dz = z - o.z, u = (c * dx - s * dz) / o.size + .5, v = (s * dx + c * dz) / o.size + .5
    if (u < 0 || v < 0 || u > 1 || v > 1 || !(much > 0)) return
    this.gurgle += much * r * r
    // A full list takes it in with the last one.
    const p = this.list[Math.min(this.used, pours - 1)]
    if (this.used < pours) { this.used++; p.at.set(u, v, r / o.size, much); p.what.set(silt, foam, 0, 0) } else p.at.w += much
    this.awake = 45
  }
  update(dt: number) {
    this.clock.value = (this.clock.value + dt) % 1000
    this.owed = Math.min(this.owed + dt, .05)
    this.awake = Math.max(0, this.awake - dt)
    this.gurgle *= Math.exp(-dt * .5)
    this.mesh.visible = this.awake > 0 || !this.begun
  }
  private work(r: T.WebGLRenderer) {
    const { u, run } = this
    if (!this.begun) {
      this.begun = true
      coatTile.bake(r)
      const was = r.getClearColor(new T.Color()), alpha = r.getClearAlpha()
      for (const f of this.films) { r.setRenderTarget(f); r.setClearColor(0, 0); r.clear(true, false, false) }
      r.setClearColor(was, alpha)
      u.many.value = 0; u.dt.value = 0
      this.step(r)
    }
    if (!this.awake || !(this.owed > 0)) return
    // Always in steps of the same length, so water runs as fast on every machine.
    const steps = Math.min(4, Math.max(1, Math.round(this.owed * 120)))
    u.dt.value = this.owed / steps
    for (let i = 0; i < steps; i++) { u.many.value = i ? 0 : this.used; this.step(r) }
    this.used = 0; this.owed = 0
    void run
  }
  private step(r: T.WebGLRenderer) {
    this.u.film.value = this.films[0].texture
    r.setRenderTarget(this.films[1])
    this.run.render(r)
    this.films.reverse()
    this.u.film.value = this.films[0].texture
  }
  dispose() {
    this.free()
    for (const f of this.films) f.dispose()
    this.bed.dispose()
    ;(this.run.material as T.Material).dispose()
    this.run.dispose()
    this.mesh.geometry.dispose(); this.mesh.material.dispose()
    this.mesh.removeFromParent()
  }
}
