import * as T from 'three'

// What flies about in the workshop: hot metal when a part is bolted on, a cloud
// of paint from the gun, a cough out of the exhaust. One draw for all of it.
// Everything is thrown once and falls by itself in the vertex program.

const most = 640
const vertexShader = /* glsl */`
  attribute vec4 birth;       // where, and when
  attribute vec4 fling;       // how fast and which way, and for how long
  attribute vec4 dye;         // colour, and what it is: 0 a spark, 1 a cloud
  attribute vec2 girth;       // its size at first and at last
  uniform float clock;
  varying vec2 vAt;
  varying vec4 vDye;
  varying float vAge;
  vec3 path(float t) {
    vec3 p = birth.xyz;
    if (dye.w < .5) {
      p += fling.xyz * (1. - exp(-t * 1.5)) / 1.5;
      p.y -= 4.6 * t * t;
      // The floor throws it up again, twice, lower each time.
      if (p.y < .012) p.y = .012 + abs(sin((.012 - p.y) * 9.)) * .10 * exp(-(.012 - p.y) * 1.6);
    } else {
      p += fling.xyz * (1. - exp(-t * 2.6)) / 2.6;
      p.y += .10 * t;
    }
    return p;
  }
  void main() {
    float t = clock - birth.w, age = t / fling.w;
    vAt = position.xy;
    vAge = age;
    vDye = dye;
    if (age < 0. || age >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    vec4 at = viewMatrix * vec4(path(t),1.);
    if (dye.w < .5) {
      vec4 was = viewMatrix * vec4(path(max(0.,t - .032)),1.);
      vec2 way = at.xy - was.xy;
      float gone = length(way);
      way = gone > 1e-4 ? way / gone : vec2(1.,0.);
      vec2 aside = vec2(-way.y,way.x);
      vec4 mid = mix(was,at,position.x * .5 + .5);
      mid.xy += aside * position.y * girth.x + way * position.x * girth.x;
      gl_Position = projectionMatrix * mid;
    } else {
      float turn = birth.x * 7. + t * .5, s = sin(turn), c = cos(turn);
      at.xy += mat2(c,s,-s,c) * position.xy * mix(girth.x,girth.y,1. - exp(-age * 3.2));
      gl_Position = projectionMatrix * at;
    }
  }
`
const fragmentShader = /* glsl */`
  varying vec2 vAt;
  varying vec4 vDye;
  varying float vAge;
  float hash(vec2 p) { return fract(sin(dot(p,vec2(41.3,289.1))) * 43758.5453); }
  float soft(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i),hash(i + vec2(1.,0.)),f.x),mix(hash(i + vec2(0.,1.)),hash(i + 1.),f.x),f.y);
  }
  void main() {
    float d = dot(vAt,vAt);
    if (d >= 1.) discard;
    if (vDye.w < .5) {
      // White hot, orange, then a red that goes out.
      vec3 heat = mix(vec3(1.,.86,.52) * 9.,vec3(1.,.36,.06) * 3.4,smoothstep(0.,.45,vAge));
      heat = mix(heat,vec3(.7,.08,.01),smoothstep(.5,1.,vAge));
      gl_FragColor = vec4(heat * (1. - d) * (1. - smoothstep(.82,1.,vAge)),0.);
    } else {
      float puff = soft(vAt * 2.1 + vDye.rg * 9.) * .6 + soft(vAt * 4.7 + vAge) * .4;
      float body = smoothstep(1.,.05,sqrt(d) + (puff - .5) * .75) * (1. - vAge) * (1. - vAge) * smoothstep(0.,.05,vAge);
      float share = body * .42;
      gl_FragColor = vec4(vDye.rgb * (.30 + .42 * puff) * share,share);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export class GarageSparks {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly rows: Record<'birth' | 'fling' | 'dye' | 'girth', T.InstancedBufferAttribute>
  private readonly clock = { value: 0 }
  private next = 0
  private seed = 624
  private quiet = -1

  constructor() {
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    const row = (wide: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(most * wide), wide)
      a.setUsage(T.DynamicDrawUsage)
      return a
    }
    this.rows = { birth: row(4), fling: row(4), dye: row(4), girth: row(2) }
    for (const [name, a] of Object.entries(this.rows)) g.setAttribute(name, a)
    this.rows.birth.array.fill(-99)
    g.instanceCount = most
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ name: 'Sparks and paint mist', vertexShader, fragmentShader, uniforms: { clock: this.clock }, transparent: true, depthWrite: false,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }))
    this.mesh.name = 'Sparks'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    this.mesh.visible = false
  }
  private random(a = 0, b = 1) { return a + (b - a) * (((this.seed = Math.imul(this.seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296) }
  private throw_(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, colour: readonly [number, number, number], kind: 0 | 1, from: number, to: number, wait = 0) {
    const i = this.next++ % most, { birth, fling, dye, girth } = this.rows, now = this.clock.value + wait
    birth.setXYZW(i, x, y, z, now)
    fling.setXYZW(i, vx, vy, vz, life)
    dye.setXYZW(i, ...colour, kind)
    girth.setXY(i, from, to)
    for (const a of [birth, fling, dye, girth]) a.needsUpdate = true
    this.quiet = Math.max(this.quiet, now + life)
    this.mesh.visible = true
  }
  /** Hot metal from a place, thrown towards way. */
  sparks(at: T.Vector3, way: T.Vector3, count: number, speed = 3.4, wait = 0) {
    for (let i = 0; i < count; i++) {
      const v = speed * this.random(.35, 1)
      this.throw_(at.x + this.random(-.02, .02), at.y, at.z + this.random(-.02, .02), (way.x + this.random(-.75, .75)) * v, (way.y + this.random(-.4, .9)) * v, (way.z + this.random(-.75, .75)) * v,
        this.random(.35, .95), [1, 1, 1], 0, this.random(.0034, .0072), 0, wait + this.random(0, .07))
    }
  }
  /** A cloud: paint, dust or what an engine coughs up. */
  cloud(at: T.Vector3, way: T.Vector3, count: number, colour: T.Color, size: number, speed = 1.2, life = 1.1, wait = 0) {
    for (let i = 0; i < count; i++) {
      const k = this.random(.75, 1.2)
      this.throw_(at.x + this.random(-.5, .5) * size, at.y + this.random(-.25, .35) * size, at.z + this.random(-.5, .5) * size, (way.x + this.random(-.5, .5)) * speed, (way.y + this.random(-.2, .5)) * speed, (way.z + this.random(-.5, .5)) * speed,
        life * this.random(.7, 1.2), [colour.r * k, colour.g * k, colour.b * k], 1, size * .35, size * this.random(1, 1.7), wait + this.random(0, .10))
    }
  }
  update(dt: number) {
    this.clock.value += dt
    if (this.clock.value > this.quiet) this.mesh.visible = false
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
