import * as T from 'three'
import { placeSkyLight, type SkyLight } from './sky'

// What a flock throws into the air: breath on a cold morning, steam from wet wool,
// drops from a shake, turf and gravel from the hooves. Each is written once when it
// is born, and the graphics card knows from the clock where it is now. One draw.

export const airKind = { breath: 0, steam: 1, drop: 2, turf: 3, dust: 4 } as const
export type AirKind = keyof typeof airKind
const room = 2048

const vertexShader = /* glsl */`
  attribute vec4 birth, motion, look;
  uniform float seconds;
  uniform vec3 sunAt;
  varying vec2 at;
  varying float fade, kind, lot, glow;
  void main() {
    float age = seconds - birth.w, f = age/max(.001,motion.w);
    if (age < 0. || f >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    kind = look.z; lot = look.w; at = position.xy;
    bool solid = kind > 1.5 && kind < 3.5;
    float hold = solid ? .5 : 2.6, drag = (1. - exp(-hold*age))/hold;
    vec3 p = birth.xyz + motion.xyz*drag;
    if (solid) p.y = max(p.y - 4.9*age*age,birth.y - 1.1);
    else p += vec3(-.42,kind < 1.5 ? .26 : .10,-.18)*(age - drag*.6);
    float size = look.x + look.y*(1. - exp(-1.9*age));
    vec4 view = viewMatrix*vec4(p,1.);
    vec2 corner = position.xy;
    if (kind > 1.5 && kind < 2.5) {
      // A drop is drawn along its way.
      vec2 way = (mat3(viewMatrix)*(motion.xyz*exp(-hold*age) - vec3(0.,9.8*age,0.))).xy;
      float l = length(way); way = l > .01 ? way/l : vec2(0.,1.);
      corner = vec2(way.y,-way.x)*corner.x + way*corner.y*(1. + min(3.,l*.55));
    } else {
      float turn = 6.28*lot + age*(lot - .5)*(solid ? 14. : .8), c = cos(turn), s = sin(turn);
      corner = vec2(c*corner.x - s*corner.y,s*corner.x + c*corner.y);
    }
    view.xy += corner*size;
    vec3 to = normalize(p - cameraPosition);
    glow = pow(max(0.,dot(to,sunAt)),5.);
    float near = smoothstep(.35,1.4,-view.z);
    fade = (solid ? 1. - smoothstep(.75,1.,f) : smoothstep(0.,.10,f)*(1. - f)*(1. - f))*near;
    gl_Position = projectionMatrix*view;
  }
`
const fragmentShader = /* glsl */`
  uniform vec3 sunlight, dome, soil;
  varying vec2 at;
  varying float fade, kind, lot, glow;
  float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
    #define LOT(q) fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453)
    return mix(mix(LOT(i),LOT(i + vec2(1.,0.)),f.x),mix(LOT(i + vec2(0.,1.)),LOT(i + 1.),f.x),f.y); }
  void main() {
    float r = length(at);
    if (r > 1.) discard;
    if (kind > 2.5 && kind < 3.5) {
      if (r > .55 + .4*grain(at*2. + lot*40.)) discard;
      gl_FragColor = vec4(soil*(.55 + .5*at.y)*(dome*.8 + sunlight*.35),fade);
    } else if (kind > 1.5 && kind < 2.5) {
      gl_FragColor = vec4(dome*.9 + sunlight*(.25 + 1.6*glow),fade*(1. - smoothstep(.4,1.,r))*.75);
    } else {
      float soft = 1. - smoothstep(.05,1.,r), cloud = mix(.35,1.25,grain(at*2.3 + lot*60.)*.6 + grain(at*5.1 + lot*17.)*.4);
      vec3 light = dome*.85 + sunlight*(.22 + 1.9*glow);
      float thick = kind < .5 ? .30 : kind < 1.5 ? .20 : .34;
      gl_FragColor = vec4(kind > 3.5 ? light*soil*1.7 : light,clamp(soft*soft*cloud*thick*fade*(1. + glow),0.,.8));
    }
  }
`
/** The light of each hour on something thin. */
const tones: Readonly<Record<SkyLight, readonly [sun: number, sunPower: number, dome: number, domePower: number]>> = {
  day: [0xfff1d8, .8, 0xbfd6ea, .95], sunset: [0xffb878, 1.0, 0xa9a8c4, .72], aurora: [0x7fd8c0, .12, 0x6d86b8, .28], rain: [0xd8e0e6, .18, 0xa7b4bf, .7],
}

export class HerdAir {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly rows: T.InstancedInterleavedBuffer
  private readonly clock = { value: 1 }
  private at = 0
  private from = room
  private to = -1
  constructor(light: SkyLight, soil = 0x4a3f2c) {
    const g = new T.InstancedBufferGeometry(), rows = this.rows = new T.InstancedInterleavedBuffer(new Float32Array(room * 12).fill(-99), 12).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('birth', new T.InterleavedBufferAttribute(rows, 4, 0))
    g.setAttribute('motion', new T.InterleavedBufferAttribute(rows, 4, 4))
    g.setAttribute('look', new T.InterleavedBufferAttribute(rows, 4, 8))
    g.instanceCount = room
    const [sun, sunPower, dome, domePower] = tones[light], sunAt = new T.Vector3(0, 1, 0)
    placeSkyLight(light, sunAt)
    const mesh = this.mesh = new T.Mesh(g, new T.ShaderMaterial({ name: 'Breath of the flock', vertexShader, fragmentShader, transparent: true, depthWrite: false,
      uniforms: { seconds: this.clock, sunAt: { value: sunAt.normalize() }, sunlight: { value: new T.Color(sun).multiplyScalar(sunPower) }, dome: { value: new T.Color(dome).multiplyScalar(domePower) }, soil: { value: new T.Color(soil) } } }))
    mesh.name = 'Breath of the flock'
    mesh.frustumCulled = false
    mesh.renderOrder = 3
  }
  /** Something leaves a place with a speed, lives so many seconds, starts so big and grows by so much. */
  add(kind: AirKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow = 0) {
    const a = this.rows.array as Float32Array, i = this.at, o = 12 * i
    this.at = (i + 1) % room
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = this.clock.value
    a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = life
    a[o + 8] = size; a[o + 9] = grow; a[o + 10] = airKind[kind]; a[o + 11] = Math.random()
    this.from = Math.min(this.from, i)
    this.to = Math.max(this.to, i)
  }
  /** Drops all round from one spot. */
  splash(x: number, y: number, z: number, vx: number, vz: number, power: number, many = 14) {
    for (let i = 0; i < many; i++) {
      const a = Math.random() * 6.283, out = (.6 + 1.5 * Math.random()) * power
      this.add('drop', x + .3 * Math.cos(a), y, z + .3 * Math.sin(a), vx * .35 + out * Math.cos(a), (1.3 + 2.2 * Math.random()) * power, vz * .35 + out * Math.sin(a), .55 + .4 * Math.random(), .018 + .030 * Math.random())
    }
    this.add('steam', x, y + .1, z, vx * .2, .7 * power, vz * .2, .9, .35, .5)
  }
  update(dt: number) {
    this.clock.value += dt
    if (this.to < 0) return
    this.rows.clearUpdateRanges()
    this.rows.addUpdateRange(this.from * 12, (this.to - this.from + 1) * 12)
    this.rows.needsUpdate = true
    this.from = room
    this.to = -1
  }
}
