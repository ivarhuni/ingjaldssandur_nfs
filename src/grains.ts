import * as T from 'three'
import { glowGLSL, glowUniforms } from './glow-lights'
import { groundCell, groundSize, type GroundMap } from './ground-map'
import { ringUpload } from './ring-upload'
import { flightGLSL } from './thrown'
import { volumeSky } from './volume-atlas'

// Everything small and solid that flies: the gravel a tyre tears loose, clods,
// cut grass, straw, lumps of snow, splinters of a fence, shards of a lamp,
// glowing crumbs. Tens of thousands of them, in one draw call.
//
// Nobody moves them. A grain is written once, when it leaves, and where it is
// follows from that and the time: the card works out its arc against the real
// ground, up to three hops with the slope of the place where it comes down, a
// short slide, and there it lies until its time is up. So nothing is read back,
// nothing runs per grain on the processor, two lenses see the same ones, a
// pause holds them and a rewound clock takes them back.

export const Grain = { Pebble: 0, Clod: 1, Blade: 2, Straw: 3, Snow: 4, Splinter: 5, Shard: 6, Ember: 7 } as const
export type GrainKind = typeof Grain[keyof typeof Grain]

const stride = 16
/** Cars that throw off what comes down on them. */
const cars = 4

const vertexShader = /* glsl */`
  attribute vec4 birth;  // where it leaves, and when
  attribute vec4 motion; // how fast, and how long it is there at all
  attribute vec4 shape;  // half its size, its kind and lot, the height of the road it left, how hot it is
  attribute vec4 tone;   // its colour
  uniform float seconds, lines;
  uniform int carCount;
  uniform vec4 carAt[${cars}], carWay[${cars}];
  varying vec3 vPlace;
  flat varying vec4 vOwn;  // colour, and how much light comes through
  flat varying vec2 vMore; // gloss, heat
  // Half its length along three axes; then how it bounces, how the ground holds it, how the air holds it, how rough it is.
  const vec3 axesOf[8] = vec3[8](vec3(1.,.62,.80),vec3(1.,.72,.88),vec3(.075,.028,1.),vec3(.040,.034,1.),vec3(1.,.80,.92),vec3(.15,.07,1.),vec3(.80,.05,1.),vec3(.62));
  const vec4 waysOf[8] = vec4[8](vec4(.44,.42,.16,.55),vec4(.12,.75,.35,.70),vec4(.02,.95,3.0,.20),vec4(.03,.95,4.2,.20),vec4(.05,.85,.60,.60),vec4(.32,.50,.50,.35),vec4(.28,.55,.45,.55),vec4(.05,.9,2.2,.5));
  ${flightGLSL(groundCell)}
  void main() {
    vPlace = vec3(0.);
    vOwn = vec4(0.);
    vMore = vec2(0.);
    gl_Position = vec4(2.,2.,2.,1.);
    float age = seconds - birth.w, stay = motion.w;
    if (stay <= 0. || age < 0. || age >= stay) return;
    int kind = int(shape.y);
    float lot = fract(shape.y), light = smoothstep(1.5,3.,waysOf[kind].z), turned, still, home = shape.z;
    vec4 ways = waysOf[kind];
    vec3 p = birth.xyz, v = motion.xyz, n = vec3(0.,1.,0.);
    // Most of them lie behind the lens by now, or so far off that they are no dot. That is asked before the arc is
    // solved, which is what costs, with the farthest it can have got in this time.
    float reach = 1. + (1.35*length(v.xz) + .8*abs(v.y))*(1. - exp(-ways.z*age))/ways.z + length(wind)*age*light, from = -(viewMatrix*vec4(p,1.)).z;
    if (from + reach < .5) return;
    float most = shape.x*projectionMatrix[1][1]*lines/max(from - reach,.5);
    if (most < .8 && toss(lot*17.7 + 3.) > most/.8) return;
    fly(p,v,n,turned,still,age,ways.xyz,lot,home,0.,light);
    // A car on its way takes it over the bonnet and the roof.
    for (int i=0;i<${cars};i++) {
      if (i >= carCount) break;
      vec3 r = p - carAt[i].xyz;
      vec2 l = vec2(dot(r.xz,carWay[i].xy),dot(r.xz,vec2(-carWay[i].y,carWay[i].x))), o = abs(l) - carWay[i].zw;
      if (o.x < 0. && o.y < 0. && r.y > .14 && r.y < carAt[i].w)
        p.y = carAt[i].y + carAt[i].w*mix(.58,1.,smoothstep(.62,.25,l.x/carWay[i].z)*smoothstep(-1.,-.75,l.x/carWay[i].z)) + shape.x;
    }
    vec3 to = (viewMatrix*vec4(p,1.)).xyz;
    float away = -to.z;
    if (away < .5) return;
    // Something thinner than a dot would only flicker. Of those far away fewer are drawn, as large as a dot.
    float dot_ = shape.x*projectionMatrix[1][1]*lines/away, size = shape.x;
    if (dot_ < .8) {
      if (toss(lot*17.7 + 3.) > dot_/.8) return;
      size *= .8/dot_;
    }
    size *= smoothstep(.5,1.5,away)*smoothstep(stay,stay - .7,age)*smoothstep(0.,.03,age);
    // Each has a shape of its own.
    vec3 q = position + (vec3(toss(lot*11.1 + dot(position,vec3(3.1,5.3,7.7))),toss(lot*23.9 + dot(position,vec3(7.1,2.3,4.9))),toss(lot*31.7 + dot(position,vec3(1.7,8.3,3.3)))) - .5)*ways.w;
    // Grass and straw run out into a point and bend.
    if (kind == 2 || kind == 3) q = vec3(position.x*(1. - .8*abs(position.z)),position.y + (toss(lot*3.7) - .3)*6.*position.z*position.z,position.z);
    q *= axesOf[kind]*(vec3(.75) + .5*vec3(toss(lot*5.1),toss(lot*6.7),toss(lot*8.3)))*size;
    // Tumbling in the air, flat on the ground once it lies.
    float spin = turned*(14. + 22.*toss(lot*9.9))*(lot < .5 ? 1. : -1.)*mix(1.,.45,light)/(1. + shape.x*9.) + lot*40., c = cos(spin), s = sin(spin);
    vec3 axis = normalize(vec3(toss(lot*2.3),toss(lot*4.7),toss(lot*6.1)) - .5 + 1e-3);
    vec3 turned_ = q*c + cross(axis,q)*s + axis*dot(axis,q)*(1. - c);
    float yaw = lot*61., lies = smoothstep(0.,.10,still);
    vec3 right = normalize(cross(vec3(sin(yaw),.01,cos(yaw)),n)), ahead = cross(n,right);
    vec3 flat_ = right*q.x + n*q.y + ahead*q.z;
    vec3 way = mix(turned_,flat_,lies);
    p += way + n*size*axesOf[kind].y*mix(.9,.45,lies);
    vPlace = p;
    float shade = .72 + .56*toss(lot*12.9), warm = (toss(lot*14.3) - .5)*.16;
    vOwn = vec4(tone.rgb*shade*vec3(1. + warm,1.,1. - warm),kind == 2 || kind == 3 ? .55 : kind == 4 ? .45 : 0.);
    vMore = vec2(kind == 6 ? 1. : kind == 4 ? (toss(lot*19.) > .994 ? 1.6 : 0.) : .04,shape.w*exp(-age*(kind == 7 ? .9 : 1.7)));
    gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
  }
`

const fragmentShader = /* glsl */`
  uniform vec3 volumeSun, volumeKey, volumeDome, volumeGround;
  varying vec3 vPlace;
  flat varying vec4 vOwn;
  flat varying vec2 vMore;
  ${glowGLSL}
  void main() {
    vec3 n = normalize(cross(dFdx(vPlace),dFdy(vPlace))), to = normalize(cameraPosition - vPlace);
    float face = dot(n,volumeSun);
    // Snow, straw and leaves let light through. A stone does not.
    vec3 key = volumeKey*(max(0.,face)*(1. - .35*vOwn.a) + vOwn.a*(.30 + .45*max(0.,-face)));
    vec3 fill = volumeDome*(.60 + .40*n.y) + volumeGround*(.35 - .35*n.y);
    float glint = pow(max(0.,dot(n,normalize(volumeSun + to))),90.)*vMore.x;
    vec3 lit = vOwn.rgb*(key + fill + glowing(vPlace)) + volumeKey*glint*7.;
    float h = vMore.y;
    lit += vec3(1.,.20 + .38*min(h,1.),.03 + .22*h*h)*h*h*7.;
    const vec3 luma = vec3(.2126,.7152,.0722);
    gl_FragColor = vec4(lit,1. - clamp(dot(vOwn.rgb*fill,luma)/max(dot(lit,luma),1e-4),0.,1.));
    #include <colorspace_fragment>
  }
`

/** A car as the grains see it. */
export interface GrainCar { x: number, y: number, z: number, fx: number, fz: number, halfWidth: number, halfLength: number, height: number }

export class Grains {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly data: Float32Array
  private readonly buffer: T.InstancedInterleavedBuffer
  private readonly upload: ReturnType<typeof ringUpload>
  private cursor = 0
  private dirty = 0
  private expiry = -Infinity
  private readonly tint = new T.Color()
  private readonly lens: { map?: GroundMap } = {}

  /** ground tells which map belongs to the lens that draws. */
  constructor(readonly capacity: number, ground: (camera: T.Camera) => GroundMap | undefined, readonly seconds: { value: number }, wind: T.Vector2) {
    const solid = new T.IcosahedronGeometry(1, 0), { position } = solid.attributes, geometry = new T.InstancedBufferGeometry()
    // Its twelve corners, each once.
    const corners: number[] = [], index: number[] = [], known = new Map<string, number>()
    for (let i = 0; i < position.count; i++) {
      const at = [position.getX(i), position.getY(i), position.getZ(i)], key = at.map(v => v.toFixed(3)).join()
      let k = known.get(key)
      if (k === undefined) { known.set(key, k = corners.length / 3); corners.push(...at) }
      index.push(k)
    }
    solid.dispose()
    geometry.setAttribute('position', new T.Float32BufferAttribute(corners, 3))
    geometry.setIndex(index)
    this.data = new Float32Array(capacity * stride)
    this.buffer = new T.InstancedInterleavedBuffer(this.data, stride)
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.upload = ringUpload(this.buffer, capacity)
    for (const [i, part] of ['birth', 'motion', 'shape', 'tone'].entries()) geometry.setAttribute(part, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const none = new T.DataTexture(new Float32Array(1).fill(-1e4), 1, 1, T.RedFormat, T.FloatType)
    none.needsUpdate = true
    const uniforms = { ...volumeSky, ...glowUniforms, seconds, lines: { value: 1 }, ground: { value: none as T.Texture }, middle: { value: new T.Vector3(0, 0, groundSize) }, wind: { value: wind },
      carCount: { value: 0 }, carAt: { value: Array.from({ length: cars }, () => new T.Vector4()) }, carWay: { value: Array.from({ length: cars }, () => new T.Vector4()) } }
    const material = new T.ShaderMaterial({ name: 'Grains', vertexShader, fragmentShader, uniforms, toneMapped: false })
    const mesh = this.mesh = new T.Mesh(geometry, material), view = new T.Vector4()
    mesh.name = 'Grains'
    mesh.frustumCulled = mesh.visible = false
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      const map = ground(camera)
      renderer.getCurrentViewport(view)
      uniforms.lines.value = view.w / 2
      uniforms.ground.value = map?.texture ?? none
      if (map) uniforms.middle.value.set(map.corner.x * groundCell + groundSize / 2, map.corner.z * groundCell + groundSize / 2, groundSize)
      material.uniformsNeedUpdate = true
    }
    geometry.addEventListener('dispose', () => { none.dispose(); material.dispose() })
  }

  /** One grain. size is half of it, in metres, stay how long it is there, home the height of the ground it leaves. */
  add(kind: GrainKind, x: number, y: number, z: number, start: number, vx: number, vy: number, vz: number, size: number, stay: number, color: T.ColorRepresentation, lot: number, home = y, heat = 0) {
    const { data, tint } = this
    tint.set(color)
    let i = this.cursor * stride
    data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = start
    data[i++] = vx; data[i++] = vy; data[i++] = vz; data[i++] = stay
    data[i++] = size; data[i++] = kind + Math.min(.9995, Math.max(.0005, lot)); data[i++] = home; data[i++] = heat
    data[i++] = tint.r; data[i++] = tint.g; data[i++] = tint.b; data[i] = 1
    const { geometry } = this.mesh
    geometry.instanceCount = Math.max(geometry.instanceCount, this.cursor + 1)
    this.cursor = (this.cursor + 1) % this.capacity
    this.expiry = Math.max(this.expiry, start + stay)
    this.dirty++
  }

  /** The cars nearest the lens. */
  among(list: readonly GrainCar[]) {
    const { carCount, carAt, carWay } = this.mesh.material.uniforms
    carCount.value = Math.min(cars, list.length)
    for (let i = 0; i < carCount.value; i++) {
      const c = list[i]
      carAt.value[i].set(c.x, c.y, c.z, c.height)
      carWay.value[i].set(c.fx, c.fz, c.halfLength, c.halfWidth)
    }
  }

  flush(warm = false) {
    const { mesh } = this
    mesh.visible = this.seconds.value < this.expiry
    if (!mesh.visible) mesh.geometry.instanceCount = this.cursor = 0
    else this.upload(this.cursor, this.dirty)
    this.dirty = 0
    if (warm && !mesh.visible) {
      mesh.visible = true
      mesh.geometry.instanceCount = 1
    }
  }

  reset() {
    this.cursor = this.dirty = this.mesh.geometry.instanceCount = 0
    this.expiry = -Infinity
    this.mesh.visible = false
    this.buffer.clearUpdateRanges()
    this.data.fill(0)
    this.buffer.needsUpdate = true
  }
}
