import * as T from 'three'
import { addedLight, drawLate, laidSmoke, lateGLSL, lateUniforms, smokeGLSL } from './late-light'
import { ringUpload } from './ring-upload'
import { volumes } from './volume-atlas'

// Two burning lines on the road. A tyre that boosts sets fire to the ground under
// it, metre by metre, and the fire stays where it was lit: it leaps up behind the
// car, leans after it, burns low, and leaves a seam of embers in the gravel that
// the next car drives over. Each half metre is written once, when it is lit, and
// follows from the time after that. Under it the road is black with soot for a
// few seconds more, and in winter the snow has melted off it. High only.

const stride = 16
/** Metres between two flames of a line close by. */
export const flameSpacing = .46

const vertexShader = /* glsl */`
  attribute vec4 spot;  // where it stands, and when it was lit
  attribute vec4 form;  // half its width, its height, seconds it burns, a lot
  attribute vec4 shade; // its colour, and how bright
  attribute vec4 way;   // half a length of the line it belongs to; how blue its foot is
  uniform float seconds;
  varying vec2 at;
  varying vec3 grain;   // place in the noise
  varying float vAway;
  flat varying vec4 vShade, vLife; // life: how far it has burned, a lot, blue foot, ember or flame
  void main() {
    float age = seconds - spot.w, f = age/max(form.z,.001);
    at = position.xy;
    vShade = shade;
    vLife = vec4(f,form.w,way.w,position.z);
    grain = vec3(0.);
    gl_Position = vec4(2.,2.,2.,1.);
    if (form.z <= 0. || f < 0. || f >= 1.) return;
    vec3 p;
    if (position.z > .5) {
      // The seam in the road.
      vec3 along = way.xyz, across = normalize(cross(vec3(0.,1.,0.),along + vec3(1e-5,0.,0.)));
      p = spot.xyz + along*position.x*1.12 + across*(position.y*2. - 1.)*form.x*.62 + vec3(0.,.015,0.);
      grain = vec3(p.x,p.z,form.w*3.);
    } else {
      // The flame turns to the lens and stands up.
      vec3 right = normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]) + vec3(1e-5,0.,0.));
      float leap = 1. + .85*exp(-age*6.), low = pow(1. - f,.62);
      float h = form.y*leap*low*(.74 + .52*fract(form.w*7.13)), w = form.x*(1.25 - .35*f)*(1. + 1.15*abs(dot(right,way.xyz/max(length(way.xyz),.01))));
      // Dragged along by the air behind the car, then upright.
      vec3 lean = way.xyz/max(length(way.xyz),.01)*(.75*exp(-age*5.))*h;
      p = spot.xyz + right*position.x*w + vec3(0.,position.y*h - .02,0.) + lean*position.y*position.y;
      grain = vec3(dot(p,right),p.y,form.w*11.);
    }
    vec4 seen = viewMatrix*vec4(p,1.);
    vAway = -seen.z;
    vShade.a *= smoothstep(1.2,3.6,-seen.z);
    gl_Position = projectionMatrix*seen;
  }
`
const fragment = (cover: boolean) => /* glsl */`
  uniform highp sampler3D noise;
  uniform float seconds;
  varying vec2 at;
  varying vec3 grain;
  flat varying vec4 vShade, vLife;
  ${cover ? smokeGLSL + 'uniform float cover; varying float vAway;' : lateGLSL}
  vec3 burn(float t) { float c = t*t; return vec3(1.,.16 + .42*c,.006 + .10*c*c)*t*(.8 + 2.1*c); }
  void main() {
    ${cover ? 'if (vShade.a <= 0. || vLife.w > .5 || apart && (dot(gl_FragCoord.xy*2.,divide.xy) + divide.z)*divide.w < 0.) discard;' : 'if (vShade.a <= 0. || hidden()) discard;'}
    float f = vLife.x;
    vec3 light;
    if (vLife.w > .5) {
      float across = 1. - abs(at.y*2. - 1.), ends = 1. - smoothstep(.82,1.,abs(at.x));
      float crumbs = texture(noise,vec3(grain.xy*1.9,grain.z)).b, fine = texture(noise,vec3(grain.xy*3.1,grain.z + seconds*.10)).b;
      float glow = smoothstep(.40,.86,crumbs*.62 + fine*.48 + .26*across - .30*f)*smoothstep(0.,.45,across)*ends;
      light = burn(clamp(.66 - f*.60,0.,1.))*glow*(.12 + .75*smoothstep(.50,.78,fine));
    } else {
      // Gas climbs faster than it spreads, so the tongues are long and lick upwards.
      vec3 q = vec3(grain.x*1.25,grain.y*.85 - seconds*1.9,grain.z + seconds*.22);
      float big = texture(noise,q*.62).b, small = texture(noise,q*1.7 + .31).b;
      float x = at.x + (big - .5)*1.5*at.y, foot = smoothstep(0.,.20,at.y), tongue = .92 - 1.12*at.y - x*x*(1.9 + 2.2*at.y)*(1.6 - .6*foot) + (big - .5)*1.9 + (small - .5)*1.15*(.4 + at.y) - .42*f;
      float heat = smoothstep(.16,1.15,tongue)*foot;
      if (heat <= .002) discard;
      heat *= 1. - .35*f;
      ${cover ? `
      // A thick flame hides what is behind it, or it would only bleach the snow.
      float hides = smoothstep(.03,.50,heat)*min(1.,vShade.a*1.5)*cover;
      if (apart) hides *= smoothstep(-.2,.3,texelFetch(distances,ivec2(gl_FragCoord.xy),0).r - vAway);
      if (hides < .004) discard;
      LAY_SMOKE(vec3(.20,.045,.004),hides);
      return;` : ''}
      vec3 own = burn(heat);
      // White inside, its own colour at the rim.
      light = mix(vShade.rgb*heat*heat*1.9,own,.30 + .70*smoothstep(.25,.95,heat));
      light += vec3(.10,.34,1.)*vLife.z*smoothstep(.34,.0,at.y)*smoothstep(.15,.7,heat)*(1. - smoothstep(.0,.22,f))*.8;
    }
    gl_FragColor = vec4(light*vShade.a*(vLife.w > .5 ? 1. : 1.75),1.);
    #include <colorspace_fragment>
  }
`

/** Seconds the mark on the road outlives its fire. */
const linger = 3.2
const scorchVertex = /* glsl */`
  attribute vec4 spot, form, way;
  uniform float seconds;
  varying vec3 vAt;   // across, along, how dark
  varying vec2 vRoad;
  void main() {
    float age = seconds - spot.w, whole = form.z + ${linger.toFixed(1)};
    vAt = vec3(position.xy,0.);
    vRoad = vec2(0.);
    gl_Position = vec4(2.,2.,2.,1.);
    if (form.z <= 0. || age < 0. || age >= whole) return;
    vec3 along = way.xyz, across = normalize(cross(vec3(0.,1.,0.),along + vec3(1e-5,0.,0.)));
    vec3 p = spot.xyz + along*position.x*1.25 + across*position.y*form.x*(.72 + .30*smoothstep(0.,.5,age)) + vec3(0.,.012,0.);
    vAt.z = smoothstep(0.,.03,age)*(1. - smoothstep(whole - 1.8,whole,age));
    vRoad = p.xz;
    gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
  }
`
const scorchFragment = /* glsl */`
  uniform highp sampler3D noise;
  uniform vec4 burnt; // its colour, and how much of the road it hides
  varying vec3 vAt;
  varying vec2 vRoad;
  void main() {
    float crumbs = texture(noise,vec3(vRoad*.55,.3)).b, fine = texture(noise,vec3(vRoad*2.3,.7)).b;
    float edge = 1. - abs(vAt.y) + (crumbs - .5)*.9, ends = 1. - smoothstep(.55,1.,abs(vAt.x));
    float cover = smoothstep(.08,.55,edge)*ends*(.72 + .56*(fine - .5))*vAt.z*burnt.a;
    if (cover < .004) discard;
    gl_FragColor = vec4(burnt.rgb*(.7 + .7*fine),cover);
    #include <colorspace_fragment>
  }
`

/** The end of one line. Whoever drives keeps one a wheel. */
export interface LineEnd { x: number, y: number, z: number, at: number, owed: number }
export const lineEnd = (): LineEnd => ({ x: 0, y: 0, z: 0, at: -1e9, owed: 0 })

export class FireLines {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  /** What it leaves on the road. It lies in the world and not in the light over it. */
  readonly scorch: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly data: Float32Array
  private readonly buffer: T.InstancedInterleavedBuffer
  private readonly upload: ReturnType<typeof ringUpload>
  private readonly tint = new T.Color()
  private shade?: T.Mesh
  private cursor = 0
  private dirty = 0
  private expiry = -Infinity
  private seed = 1

  constructor(readonly capacity: number, readonly seconds: { value: number } = { value: 0 }) {
    const geometry = new T.InstancedBufferGeometry()
    // A flame that stands, and its ember that lies.
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0, -1, 0, 1, 1, 0, 1, -1, 1, 1, 1, 1, 1], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6])
    this.data = new Float32Array(capacity * stride)
    this.buffer = new T.InstancedInterleavedBuffer(this.data, stride)
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.upload = ringUpload(this.buffer, capacity)
    for (const [i, part] of ['spot', 'form', 'shade', 'way'].entries()) geometry.setAttribute(part, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const material = new T.ShaderMaterial({ name: 'Burning line', vertexShader, fragmentShader: fragment(false), ...addedLight, uniforms: { ...lateUniforms, noise: { value: volumes.noise.texture }, seconds } })
    material.forceSinglePass = true
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.name = 'Burning lines'
    this.mesh.frustumCulled = this.mesh.visible = false
    const ground = new T.InstancedBufferGeometry()
    ground.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    ground.setIndex([0, 1, 2, 1, 3, 2])
    for (const part of ['spot', 'form', 'way']) ground.setAttribute(part, geometry.getAttribute(part))
    ground.instanceCount = 0
    this.scorch = new T.Mesh(ground, new T.ShaderMaterial({ name: 'Burnt road', vertexShader: scorchVertex, fragmentShader: scorchFragment, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false,
      blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { noise: { value: volumes.noise.texture }, seconds, burnt: { value: new T.Vector4(.016, .013, .011, .62) } } }))
    this.scorch.name = 'Burnt lines'
    this.scorch.renderOrder = .5
    this.scorch.frustumCulled = this.scorch.visible = false
    drawLate(this.mesh, 'light', 'burning lines')
  }

  /** This much of what is behind them they hide. Asked for once, before the first picture; what does it goes beside them. */
  hides(cover: number) {
    const material = new T.ShaderMaterial({ name: 'Burning line hides', vertexShader, fragmentShader: fragment(true), ...laidSmoke, uniforms: { ...lateUniforms, noise: { value: volumes.noise.texture }, seconds: this.seconds, cover: { value: cover } } })
    material.forceSinglePass = true
    const shade = new T.Mesh(this.mesh.geometry, material)
    shade.name = 'Burning lines hide'
    shade.frustumCulled = false
    shade.visible = false
    drawLate(shade, 'smoke', 'line shade')
    return this.shade = shade
  }
  /** The road lies under snow: where it burns, the wet gravel comes out. */
  onSnow() { this.scorch.material.uniforms.burnt.value.set(.085, .072, .060, .88) }

  private lot() { return (this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0) / 4294967296 }

  /** The tyre is here now, at the road. Everything since the last time burns. */
  to(end: LineEnd, x: number, y: number, z: number, now: number, wide: number, high: number, life: number, color: number, power: number, blue: number, spacing = flameSpacing) {
    const dx = x - end.x, dy = y - end.y, dz = z - end.z, far = Math.hypot(dx, dy, dz), late = now - end.at
    if (late > 0 && late < .2 && far < 9 && far > 1e-3) {
      const { data, tint } = this
      tint.setHex(color)
      let along = spacing - end.owed
      for (; along <= far; along += spacing) {
        const f = along / far, half = spacing * .5 / far
        let i = this.cursor * stride
        data[i++] = x - dx * (1 - f) + (this.lot() - .5) * wide * .35
        data[i++] = y - dy * (1 - f)
        data[i++] = z - dz * (1 - f) + (this.lot() - .5) * wide * .35
        data[i++] = now - late * (1 - f)
        data[i++] = wide * (.8 + .4 * this.lot()); data[i++] = high; data[i++] = life * (.7 + .6 * this.lot()); data[i++] = this.lot()
        data[i++] = tint.r; data[i++] = tint.g; data[i++] = tint.b; data[i++] = power
        data[i++] = dx * half; data[i++] = dy * half; data[i++] = dz * half; data[i] = blue
        const { geometry } = this.mesh
        geometry.instanceCount = this.scorch.geometry.instanceCount = Math.max(geometry.instanceCount, this.cursor + 1)
        this.cursor = (this.cursor + 1) % this.capacity
        this.dirty++
      }
      end.owed = (end.owed + far) % spacing
      this.expiry = Math.max(this.expiry, now + life * 1.3)
    } else end.owed = 0
    end.x = x; end.y = y; end.z = z; end.at = now
  }

  /** After the last of a frame. warm draws one that nobody sees. */
  flush(warm = false) {
    const { mesh, scorch, seconds: { value: now } } = this
    mesh.visible = now < this.expiry
    scorch.visible = now < this.expiry + linger
    if (!scorch.visible) mesh.geometry.instanceCount = scorch.geometry.instanceCount = this.cursor = 0
    else this.upload(this.cursor, this.dirty)
    this.dirty = 0
    if (warm) for (const m of [mesh, scorch]) if (!m.visible) {
      m.visible = true
      m.geometry.instanceCount = Math.max(1, m.geometry.instanceCount)
    }
    if (this.shade) this.shade.visible = mesh.visible
  }

  reset() {
    this.cursor = this.dirty = this.mesh.geometry.instanceCount = this.scorch.geometry.instanceCount = 0
    this.expiry = -Infinity
    this.seed = 1
    this.mesh.visible = this.scorch.visible = false
    if (this.shade) this.shade.visible = false
    this.buffer.clearUpdateRanges()
    this.data.fill(0)
    this.buffer.needsUpdate = true
  }
}
