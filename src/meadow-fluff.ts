import * as T from 'three'
import { paintedGLSL } from './lamp-light'
import { bloomGLSL, fieldGLSL } from './meadow-field'
import { species, type Species } from './meadow-herbs'
import { planGLSL } from './meadow-plan'
import { nearPlan } from './meadow-size'
import { ringUpload } from './ring-upload'

// The light things that a field gives to the wind: the parachutes of the
// dandelion clocks, wool off the cotton grass and the willows, and petals. A
// car that goes through a drift of clocks draws a cloud of them behind it that
// rises, turns in its slipstream and hangs in the sun for eight seconds.
// (Torn grass, earth and hay are grains of the air, grains.ts.)
//
// Only the throw is kept, eight numbers for each. Where one is follows from
// that and the time, so two lenses see the same ones and nothing is stepped.

const room = 4096
/** Seconds after which nothing is left of one. */
export const floats = 9

const vertexShader = /* glsl */`
  attribute vec3 ray;      // which of the seven rays, how far out on it, which edge
  attribute vec4 torn;     // where it left, and when
  attribute vec4 flung;    // metres a second; the species, and below the point a lot of its own
  uniform float pixel;
  varying vec3 tone;
  #include <common>
  #include <packing>
  #include <fog_pars_vertex>
  ${planGLSL(nearPlan)}
  ${bloomGLSL}
  ${fieldGLSL}
  #ifdef LAMPS
    ${paintedGLSL}
  #endif
  void main() {
    gl_Position = vec4(2.,2.,2.,1.);
    tone = vec3(0.);
    float age = now - torn.w;
    if (age < 0. || age > ${floats.toFixed(1)}) return;
    int kind = int(flung.w);
    float own = fract(flung.w);
    vec4 lot = chance(vec2(floor(own*4096.),5.),91u), more = chance(vec2(floor(own*4096.),6.),92u);
    bool wool = kind == ${species.indexOf('cotton')}, seed = kind == ${species.indexOf('clock')} || wool;
    // A petal is one scrap, a parachute has all its rays.
    if (!seed && ray.x > 1.5) return;
    float drag = seed ? 2.3 + 1.6*lot.x : 2.1 + 1.3*lot.x, sink = seed ? .10 + .22*lot.y : .75 + .7*lot.y, stay = seed ? 6.2 + 2.8*lot.z : 2.6 + 2.2*lot.z;
    if (age > stay) return;
    float gone = (1. - exp(-drag*age)) / drag;
    vec3 at = torn.xyz + vec3(flung.x*gone,(flung.y + sink)*gone - sink*age,flung.z*gone);
    // First it whirls in the air the car leaves behind, then the wind has it.
    float whirl = exp(-.8*age), loose = 1. - exp(-1.2*age), a = age*(2.2 + 5.*whirl)*(lot.w < .5 ? 1. : -1.) + 6.2832*more.x;
    at.xz += vec2(cos(a) - cos(6.2832*more.x),sin(a) - sin(6.2832*more.x)) * (.16 + .34*more.y) * (.5 + .5*whirl);
    at.xz += vec2(-.921,-.39) * breeze * (seed ? 1.5 : .9) * (age - gone) * (.7 + .6*more.z);
    at += vec3(sin(age*1.3 + 40.*lot.x),.7*sin(age*1.7 + 31.*lot.y),cos(age*1.1 + 23.*lot.z)) * (seed ? .22 : .12) * loose;
    float floor1 = groundAt(at.xz) + .05 + .4*turfAt(at.xz).a*more.y, lies = smoothstep(.05,0.,at.y - floor1);
    at.y = max(at.y,floor1);
    float range = distance(at,cameraPosition);
    float size = smoothstep(0.,.10,age) * smoothstep(stay,stay - 1.1,age) * smoothstep(.5,1.6,range) * (1. - smoothstep(58.,78.,range));
    if (size <= 0.) return;
    float reach = (seed ? (wool ? .024 : .021) + .014*more.w : .015 + .014*more.w) * size, least = pixel * range;
    // Never thinner than the picture can show. Fewer of the far ones instead.
    float wide = max((wool ? .010 : seed ? .0030 : .020) * size,least * (seed ? .85 : 1.2));
    reach = max(reach,least * 1.7);
    if (range > 26. && lot.w < (range - 26.) / 70.) return;
    // It rocks as it sinks, the stalk below, the hairs in a flat funnel above.
    float roll = seed ? .55*sin(age*2.1 + 50.*lot.y) : age*(3. + 7.*more.y)*(1. - lies) + 6.2832*lot.x, turn = 6.2832*lot.z + age*(seed ? .9 : 4.*(1. - lies));
    vec3 up = normalize(vec3(sin(roll)*cos(turn),cos(roll)*(1. - .0*lies) + .02,sin(roll)*sin(turn)));
    vec3 u = normalize(cross(up,vec3(.31,.2,.93))), v = cross(u,up);
    vec3 toEye = normalize(cameraPosition - at), way, side;
    if (seed && ray.x > 5.5) { way = -up; reach *= wool ? .2 : 1.35; }
    else if (seed) { float b = ray.x*1.0472 + 6.2832*lot.w; way = normalize(u*cos(b) + v*sin(b) + up*(wool ? .9*sin(ray.x*2.6) : .42)); }
    else way = ray.x < .5 ? u : -u;
    side = normalize(cross(way,seed ? toEye : up) + 1e-4);
    float taper = seed ? 1. - .55*ray.y : sin(3.1416*clamp(.12 + .62*ray.y,0.,1.));
    at += way * reach * ray.y * (seed ? 1. : .8) + side * ray.z * wide * .5 * taper;
    if (!seed) at += up * ray.y*ray.y * reach * .35;

    float lit = litAt(at), facing = abs(dot(up,sun));
    vec3 skin = seed ? vec3(.80,.80,.74) : blooms[kind] * (.75 + .5*more.z);
    tone = petals * skin * mix(vec3(.45,.52,.66),vec3(.72 + .34*facing),lit);
    #ifdef LOW_SUN
      // Between the lens and the sun it lights up like a spark.
      float through = max(0.,dot(-toEye,sun));
      tone += skin * sunlight * lit * (.22*through + (seed ? 2.1 : .8)*pow(through,10.));
    #endif
    #ifdef LAMPS
      tone += underLamps(skin * .8,at,vec3(0.),0.,1.7);
    #endif
    vec4 mvPosition = viewMatrix * vec4(at,1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`
const fragmentShader = /* glsl */`
  varying vec3 tone;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    gl_FragColor = vec4(tone,1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export class MeadowFluff {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly torn = new T.InstancedBufferAttribute(new Float32Array(room * 4).fill(-1e6), 4).setUsage(T.DynamicDrawUsage)
  private readonly flung = new T.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(T.DynamicDrawUsage)
  private readonly send = [this.torn, this.flung].map(list => ringUpload(list, room))
  private seed = 90217
  private next = 0
  /** Thrown since the last picture. */
  private fresh = 0
  private last = -1e6
  /** How many slots have ever been used: no more are drawn. */
  private used = 0

  constructor(shared: Record<string, T.IUniform>, defines: Record<string, number>) {
    const geometry = new T.InstancedBufferGeometry(), corners: number[] = [], index: number[] = []
    for (let k = 0; k < 7; k++) {
      const first = corners.length / 3
      corners.push(k, 0, -1, k, 0, 1, k, 1, -1, k, 1, 1)
      index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2)
    }
    const ray = new T.Float32BufferAttribute(corners, 3)
    geometry.setAttribute('ray', ray)
    // Three counts corners by this one. The shader makes the place itself.
    geometry.setAttribute('position', ray)
    geometry.setAttribute('torn', this.torn)
    geometry.setAttribute('flung', this.flung)
    geometry.setIndex(index)
    geometry.instanceCount = 0
    const material = new T.ShaderMaterial({ name: 'Meadow fluff', side: T.DoubleSide, lights: true, fog: true, toneMapped: false, defines, vertexShader, fragmentShader,
      uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...T.UniformsUtils.clone(T.UniformsLib.lights), ...shared } })
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.name = 'Meadow | seeds and petals'
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false
  }

  random() {
    this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0
    return ((this.seed ^ this.seed >>> 15) >>> 0) / 4294967296
  }

  /** One, in metres and metres a second. */
  toss(kind: Species, x: number, y: number, z: number, vx: number, vy: number, vz: number, now: number) {
    const i = this.next * 4, torn = this.torn.array as Float32Array, flung = this.flung.array as Float32Array
    torn[i] = x; torn[i + 1] = y; torn[i + 2] = z; torn[i + 3] = now
    flung[i] = vx; flung[i + 1] = vy; flung[i + 2] = vz; flung[i + 3] = species.indexOf(kind) + .001 + .998 * this.random()
    this.next = (this.next + 1) % room
    this.used = Math.max(this.used, this.next || room)
    this.fresh++
    this.last = now
  }

  /** Before a picture. When nothing floats nothing is drawn. */
  prepare(now: number) {
    this.mesh.geometry.instanceCount = now - this.last < floats ? this.used : 0
    if (this.fresh) for (const send of this.send) send(this.next, Math.min(room, this.fresh))
    this.fresh = 0
  }

  /** The race starts again: a clean field, and the same throws as before. */
  reset() {
    ;(this.torn.array as Float32Array).fill(-1e6)
    for (const send of this.send) send(0, room)
    this.seed = 90217
    this.next = this.fresh = this.used = 0
    this.last = -1e6
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
