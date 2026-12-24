import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { seaWavesGLSL, type SeaWaves } from './sea-waves'

// Foam stays where it was made. A sheet of the sea round the lens, seen from
// above, remembers how much white lies on every spot and how much air is still
// on its way up under it. Breakers, whitecaps, hulls and splashes write into
// it; it stretches, tears and fades. Only the card works on it.

const size = 1024, texel = .36
/** Metres across. */
export const foamSize = size * texel
const stamps = 96

const vertexShader = 'varying vec2 vUv; void main(){vUv = uv; gl_Position=vec4(position.xy,0.,1.);}'
const passShader = /* glsl */`
  uniform sampler2D was;
  uniform vec4 window;  // middle now, middle then
  uniform float dt;
  ${seaWavesGLSL}
  varying vec2 vUv;
  float toss(vec2 p) { return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main() {
    // The sheet rolls: every place keeps its texel as long as it is inside.
    vec2 at = vUv*${foamSize.toFixed(3)}, p = at + ${foamSize.toFixed(3)}*floor((window.xy - at)/${foamSize.toFixed(3)} + .5);
    vec2 o = abs(p - window.zw);
    vec2 old = vec2(0.);
    if (max(o.x,o.y) < ${(foamSize / 2 - texel * 2).toFixed(3)}) {
      vec2 e = vec2(1./${size.toFixed(1)},0.);
      // It drifts with the wind and spreads a little.
      vec2 u = vUv - vec2(.05,.16)*dt/${foamSize.toFixed(3)};
      old = texture2D(was,u).rg*.6 + (texture2D(was,u + e.xy).rg + texture2D(was,u - e.xy).rg + texture2D(was,u + e.yx).rg + texture2D(was,u - e.yx).rg)*.1;
      // Thick foam lives longer than a thin film.
      old.r = max(0.,old.r*exp(-dt*(.16 + .55*smoothstep(.45,1.,old.r))) - dt*.034);
      old.g = max(0.,old.g*exp(-dt*.34) - dt*.012);
    }
    float d = seaLine(p.x).y - p.y;
    vec2 add = vec2(0.);
    if (d > -14.) {
      float bar = seaBar(p.x,d);
      vec4 tall = seaRow(bar,0), way = seaRow(bar,1);
      vec2 phase, k;
      seaPhases(p.x,d,phase,k);
      float group = seaGroup(p.x,d), c = cos(phase.x), front = cos(phase.x + .55);
      // The breaker throws its white forward and leaves it behind.
      float broken = way.y*smoothstep(.52,.95,max(c,front))*smoothstep(.60,.90,group);
      // In tongues and gaps, never as one white sheet.
      float tongue = .5 + .5*sin(p.x*.47 + 1.9*sin(p.x*.13 + .7*seaNow.z) + p.y*.21);
      add += vec2(1.5,2.4)*broken*(.25 + 1.1*toss(floor(p*.9) + floor(seaNow.z*3.)))*(.42 + .75*tongue);
      // Close in, what is left of it rolls up the sand.
      float wash = smoothstep(26.,6.,d)*smoothstep(-13.,-2.,d);
      add += vec2(.62,.55)*wash*smoothstep(.10,.92,front)*(.4 + .9*toss(floor(p*.6) + floor(seaNow.z*2.)));
      // Where the wind waves crowd together their tops fall over.
      float pinch = 0.;
      float windy = seaRow(d,1).z;
      for (int i=0;i<${5};i++) {
        vec4 w = seaChop[i];
        pinch += cos(dot(w.xy,p) + w.z)*w.w*windy*length(w.xy);
      }
      pinch += .10*(tall.g*k.x*c + tall.a*k.y*cos(phase.y));
      float cap = smoothstep(.20,.33,pinch*(.86 + .3*sin(.031*p.x + .043*p.y + .21*seaNow.z)));
      add += vec2(1.5,2.2)*cap*smoothstep(20.,60.,d)*(.3 + .9*seaNow.w);
    }
    gl_FragColor = vec4(min(old + add*dt,vec2(1.6)),0.,1.);
  }
`
const stampVertex = /* glsl */`
  attribute vec4 way;   // from, to, in metres on the sheet
  attribute vec4 mark;  // half its width, foam, air, how torn
  varying vec2 vAt, vWhere;
  varying vec4 vMark;
  varying float vLong;
  void main() {
    vec2 a = way.xy, b = way.zw, run = b - a;
    float l = length(run), r = mark.x;
    vec2 f = l > 1e-3 ? run/l : vec2(0.,1.), s = vec2(-f.y,f.x);
    vec2 p = a + f*(position.x > 0. ? l + r : -r) + s*position.y*r;
    vAt = vec2(dot(p - a,f),position.y*r);
    vWhere = p;
    vLong = l;
    vMark = mark;
    gl_Position = vec4(p/${foamSize.toFixed(3)}*2. - 1.,0.,1.);
  }
`
const stampFragment = /* glsl */`
  varying vec2 vAt, vWhere;
  varying vec4 vMark;
  varying float vLong;
  float toss(vec2 p) { return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main() {
    float d = length(vec2(vAt.x - clamp(vAt.x,0.,vLong),vAt.y))/vMark.x;
    if (d >= 1.) discard;
    float much = (1. - d*d)*(1. - vMark.w*toss(floor(vWhere*3.1)));
    gl_FragColor = vec4(vMark.yz*much,0.,0.);
  }
`

export class SeaFoam {
  private readonly sheets: T.WebGLRenderTarget[]
  private readonly quad: FullScreenQuad
  private readonly pass: T.ShaderMaterial
  private readonly marks = new T.Scene()
  private readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly way: T.InstancedBufferAttribute
  private readonly mark: T.InstancedBufferAttribute
  private readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private count = 0
  private turn = 0
  private waiting = 0
  private readonly middle = new T.Vector2(1e9, 1e9)
  readonly uniforms = { seaFoam: { value: null as T.Texture | null }, seaFoamAt: { value: new T.Vector3(0, 0, 1 / foamSize) } }

  constructor(waves: SeaWaves) {
    this.sheets = [0, 1].map(i => {
      const t = new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, format: T.RGFormat, depthBuffer: false, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter,
        wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, anisotropy: 8 })
      t.texture.name = 'Sea | foam ' + i
      return t
    })
    this.pass = new T.ShaderMaterial({ name: 'Sea foam', vertexShader, fragmentShader: passShader, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { ...waves.uniforms, was: { value: null }, window: { value: new T.Vector4() }, dt: { value: 0 } } })
    this.quad = new FullScreenQuad(this.pass)
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
    this.way = new T.InstancedBufferAttribute(new Float32Array(stamps * 4), 4).setUsage(T.DynamicDrawUsage)
    this.mark = new T.InstancedBufferAttribute(new Float32Array(stamps * 4), 4).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('way', this.way)
    geometry.setAttribute('mark', this.mark)
    const material = new T.ShaderMaterial({ name: 'Sea foam marks', vertexShader: stampVertex, fragmentShader: stampFragment, depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor })
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.marks.add(this.mesh)
  }

  /** White water along a way: half its width in metres, how much foam and how much air under it, 0 to 1, and how torn. */
  lay(x0: number, z0: number, x1: number, z1: number, half: number, foam: number, air = foam, torn = .5) {
    // On the sheet, and again on the other side of its seams when it lies across one.
    const bx = Math.floor(x0 / foamSize) * foamSize, bz = Math.floor(z0 / foamSize) * foamSize
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
      const ax = x0 - bx + i * foamSize, az = z0 - bz + j * foamSize, ex = x1 - bx + i * foamSize, ez = z1 - bz + j * foamSize
      if (Math.max(ax, ex) + half < 0 || Math.min(ax, ex) - half > foamSize || Math.max(az, ez) + half < 0 || Math.min(az, ez) - half > foamSize || this.count >= stamps) continue
      this.way.setXYZW(this.count, ax, az, ex, ez)
      this.mark.setXYZW(this.count++, half, foam, air, torn)
    }
  }

  /** Both sheets and one mark without strength, while the world is still loading: nothing is drawn for the first time on the way to the strand. */
  prepare(renderer: T.WebGLRenderer) {
    for (let i = 0; i < 2; i++) {
      this.lay(1, 1, 2, 2, 1, 0, 0, 0)
      this.step(renderer, 0, 0, 0)
    }
    this.middle.set(1e9, 1e9)
    this.waiting = 0
  }

  /** Time passes for the foam. Drawn before the world. */
  step(renderer: T.WebGLRenderer, x: number, z: number, dt: number) {
    this.waiting = Math.min(.1, this.waiting + dt)
    const { pass, mesh } = this, fresh = Math.abs(x - this.middle.x) > foamSize / 2 || Math.abs(z - this.middle.y) > foamSize / 2
    if (!this.waiting && !this.count && !fresh) return
    const cx = Math.round(x / texel) * texel, cz = Math.round(z / texel) * texel
    pass.uniforms.window.value.set(cx, cz, this.middle.x, this.middle.y)
    this.middle.set(cx, cz)
    pass.uniforms.dt.value = fresh ? 1.1 : this.waiting
    this.waiting = 0
    const from = this.sheets[this.turn], to = this.sheets[this.turn = 1 - this.turn]
    pass.uniforms.was.value = from.texture
    const target = renderer.getRenderTarget(), clear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate
    renderer.autoClear = false
    renderer.shadowMap.autoUpdate = false
    try {
      renderer.setRenderTarget(to)
      this.quad.render(renderer)
      if (this.count) {
        mesh.geometry.instanceCount = this.count
        this.way.needsUpdate = this.mark.needsUpdate = true
        renderer.render(this.marks, this.camera)
      }
    } finally {
      renderer.setRenderTarget(target)
      renderer.autoClear = clear
      renderer.shadowMap.autoUpdate = shadows
    }
    this.count = 0
    this.uniforms.seaFoam.value = to.texture
    this.uniforms.seaFoamAt.value.set(cx, cz, 1 / foamSize)
  }

  dispose() {
    for (const s of this.sheets) s.dispose()
    this.quad.dispose()
    this.pass.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

export const seaFoamGLSL = /* glsl */`
  uniform sampler2D seaFoam;
  uniform vec3 seaFoamAt;
  vec2 seaFoamOn(vec2 p) {
    vec2 o = abs(p - seaFoamAt.xy)*seaFoamAt.z;
    float edge = 1. - smoothstep(.42,.49,max(o.x,o.y));
    return edge > 0. ? texture2D(seaFoam,p*seaFoamAt.z).rg*edge : vec2(0.);
  }
`
