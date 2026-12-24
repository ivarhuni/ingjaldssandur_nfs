import * as T from 'three'
import { drawLate, laidSmoke, lateUniforms, smokeGLSL } from '../late-light'
import { puffTiles, volumeGLSL, volumes, volumeSky } from '../volume-atlas'

// Dust, tyre smoke and powder snow for the big moments: a wall of it at the
// start, a ring round a burn-out. The same lit volumes as the dust of the race
// (dust-cloud.ts), thrown wherever a show asks for them.

const heaps = 1100
/** Holi powder for shells by day, when sparks would be pale. */
const powders = [0xff3d12, 0xffb400, 0x12b6e6, 0xff2f8a, 0x7a3cf0, 0x17b85a] as const

export type Throw = {
  x: number, y: number, z: number
  /** Metres a second. */
  vx: number, vy: number, vz: number
  /** Metres across when it has opened, and seconds it hangs. */
  size: number, life: number
  /** 0 to 1. */
  cover: number
  /** 0 is the ground of the course, 1 white tyre smoke. */
  smoke?: number
  /** Metres a second it keeps rising. */
  rise?: number
  /** Coloured powder instead: which of the festival's colours. */
  powder?: number
}

const vertexShader = /* glsl */`
  uniform float seconds;
  uniform vec3 volumeSun, ground, reek, powder[${powders.length}];
  attribute vec4 birth, motion, shape;
  varying vec2 at;
  varying float away, big, which, torn, cover;
  varying vec3 tint, sunward, skyward;
  vec3 turned(vec3 v, float c, float s) { return vec3(c*v.x + s*v.y,c*v.y - s*v.x,v.z); }
  void main() {
    float age = seconds - birth.w, f = age/max(.001,motion.w);
    if (age < 0. || f >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float seed = fract(shape.w), white = floor(shape.w)*.01, lot = fract(seed*17.3), other = fract(seed*41.7);
    float drag = (1. - exp(-2.6*age))/2.6;
    float radius = shape.x*(.22 + .78*(1. - exp(-2.3*age)) + .16*age);
    vec3 p = birth.xyz + motion.xyz*drag;
    p.xz += vec2(-.921,-.389)*(age - drag)*(.7 + .9*lot);
    p.y += radius*.34 + age*shape.y*exp(-.35*age);
    vec4 view = viewMatrix*vec4(p,1.);
    vec3 back = normalize(-view.xyz), above = mat3(viewMatrix)*vec3(0.,1.,0.);
    vec3 right = normalize(cross(above,back)), up = cross(back,right);
    float turn = 6.2832*lot + (other - .5)*age*.9;
    float c = cos(turn), s = sin(turn);
    vec2 r = vec2(c*position.x - s*position.y,s*position.x + c*position.y);
    view.xyz += (right*r.x*1.1 + up*r.y*.92)*radius;
    float depth = -view.z;
    cover = shape.z*smoothstep(0.,.07,age)*pow(1. - f,1.35)*smoothstep(.5 + radius*.35,1.8 + radius*.9,depth);
    vec3 sun = mat3(viewMatrix)*volumeSun;
    sunward = turned(vec3(dot(sun,right),dot(sun,up),dot(sun,back)),c,s);
    skyward = turned(vec3(0.,dot(above,up),dot(above,back)),c,s);
    tint = white > 1.005 ? powder[int(white*100. - 100.5)] : mix(ground,reek,white);
    at = position.xy*.5 + .5;
    away = depth;
    big = radius;
    which = floor(other*16.);
    torn = f;
    gl_Position = projectionMatrix*view;
  }
`
const fragmentShader = /* glsl */`
  ${volumeGLSL}
  ${smokeGLSL}
  uniform vec3 volumeKey, volumeDome, volumeGround;
  varying vec2 at;
  varying float away, big, which, torn, cover;
  varying vec3 tint, sunward, skyward;
  void main() {
    vec4 n, f;
    #ifdef BAKED
      vec2 u = volumeTile(at,which,vec2(${puffTiles.cols.toFixed(1)},${puffTiles.rows.toFixed(1)}));
      n = texture2D(volumeNear,u); f = texture2D(volumeFar,u);
    #else
      vec2 q = at*2. - 1.;
      float lumps = .8 + .2*sin(q.x*7. + which)*sin(q.y*6. - which*2.);
      float round = max(0.,1. - dot(q,q))*lumps;
      n = vec4(vec3(.5 + .4*q.x,.5 + .4*q.y,.62)*round,round);
      f = vec4(vec3(.5 - .4*q.x,.5 - .4*q.y,.3)*round,round);
    #endif
    float gone = .55*torn, share = clamp((n.a - gone)/(1. - gone),0.,1.)*cover;
    if (share < .004) discard;
    share *= room(away,big);
    if (share < .004) discard;
    vec3 lit = volumeKey*volumeLight(n,f,normalize(sunward))
      + volumeDome*(.62*volumeLight(n,f,normalize(skyward)) + .13*(n.r + f.r + n.b))
      + volumeGround*(.5*volumeLight(n,f,-normalize(skyward)));
    vec3 light = tint*lit/max(n.a,.001);
    LAY_SMOKE(light,share)
  }
`

export class ShowDust {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly data = new Float32Array(heaps * 12)
  private readonly buffer = new T.InstancedInterleavedBuffer(this.data, 12).setUsage(T.DynamicDrawUsage)
  private readonly seconds = { value: 0 }
  private next = 0
  private until = 0
  private lots = 1

  constructor(ground: T.ColorRepresentation, baked: boolean) {
    const plane = new T.PlaneGeometry(2, 2), geometry = new T.InstancedBufferGeometry()
    geometry.setIndex(plane.index)
    geometry.setAttribute('position', plane.getAttribute('position'))
    geometry.setAttribute('birth', new T.InterleavedBufferAttribute(this.buffer, 4, 0))
    geometry.setAttribute('motion', new T.InterleavedBufferAttribute(this.buffer, 4, 4))
    geometry.setAttribute('shape', new T.InterleavedBufferAttribute(this.buffer, 4, 8))
    geometry.instanceCount = heaps
    const material = new T.ShaderMaterial({ ...laidSmoke, name: 'Show dust', vertexShader, fragmentShader, defines: baked ? { BAKED: '' } : {},
      uniforms: { ...lateUniforms, ...volumeSky, seconds: this.seconds, ground: { value: new T.Color(ground) }, reek: { value: new T.Color(.74, .75, .78) }, powder: { value: powders.map(c => new T.Color(c)) },
        volumeNear: { value: volumes.puff.textures[0] }, volumeFar: { value: volumes.puff.textures[1] } } })
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.name = 'Show dust'
    this.mesh.frustumCulled = false
    drawLate(this.mesh, 'smoke', 'show dust')
    this.reset()
  }

  /** A repeatable number, 0 to 1. */
  lot() {
    this.lots = Math.imul(this.lots, 48271) % 2147483647
    if (this.lots <= 0) this.lots += 2147483646
    return this.lots / 2147483647
  }

  puff({ x, y, z, vx, vy, vz, size, life, cover, smoke = 0, rise = .25, powder }: Throw) {
    const { data } = this, n = this.next * 12
    data[n] = x; data[n + 1] = y; data[n + 2] = z; data[n + 3] = this.seconds.value
    data[n + 4] = vx; data[n + 5] = vy; data[n + 6] = vz; data[n + 7] = life
    data[n + 8] = size; data[n + 9] = rise; data[n + 10] = cover; data[n + 11] = (powder === undefined ? Math.round(smoke * 100) : 101 + powder % powders.length) + this.lot() * .999
    this.next = (this.next + 1) % heaps
    this.until = Math.max(this.until, this.seconds.value + life)
    this.buffer.needsUpdate = true
  }

  update(dt: number) {
    this.seconds.value += dt
    this.mesh.visible = this.seconds.value < this.until
  }

  reset() {
    this.seconds.value = this.until = this.next = 0
    this.lots = 1
    for (let i = 0; i < heaps; i++) this.data[i * 12 + 3] = -1e6
    this.buffer.needsUpdate = true
    this.mesh.visible = false
  }
}
