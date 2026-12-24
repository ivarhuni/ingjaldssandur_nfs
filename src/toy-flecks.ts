import * as T from 'three'
import { ringUpload } from './ring-upload'
import { volumeSky } from './volume-atlas'

// The small stuff of the heath: splinters, straw, flakes of paint, petals,
// drops, crumbs of earth and golden sparks. Written once when they fly off;
// where they are follows from that and the time, so nothing runs for them on
// the processor and a rewound clock takes them back. One draw.

export const Fleck = { Splinter: 0, Straw: 1, Flake: 2, Petal: 3, Clod: 4, Drop: 5, Spark: 6, Snow: 7 } as const
export type FleckKind = typeof Fleck[keyof typeof Fleck]
const stride = 16

const vertexShader = /* glsl */`
  attribute vec4 birth;  // where, and when
  attribute vec4 motion; // how fast, and how long it is there
  attribute vec4 shape;  // half its length, kind and lot, height of the ground, how fast that falls away to z
  attribute vec4 tone;
  uniform float seconds, lines;
  varying vec3 vPlace, vTone;
  varying vec2 vAt;
  flat varying float vKind, vHeat;
  // Half length, half width, thickness; then drag, bounce.
  const vec3 size[8] = vec3[8](vec3(1.,.11,.05),vec3(1.,.035,.03),vec3(1.,.8,.05),vec3(1.,.62,.02),vec3(1.,.8,.75),vec3(1.,.8,.8),vec3(1.),vec3(1.,.9,.85));
  const vec2 way[8] = vec2[8](vec2(.55,.30),vec2(3.4,.0),vec2(1.5,.2),vec2(3.8,.0),vec2(.35,.12),vec2(.25,.0),vec2(1.3,.45),vec2(.8,.05));
  float toss(float n) { return fract(sin(n)*43758.5453); }
  void main() {
    float age = seconds - birth.w, stay = motion.w;
    vPlace = vTone = vec3(0.); vAt = vec2(0.); vKind = vHeat = 0.;
    gl_Position = vec4(2.,2.,2.,1.);
    if (stay <= 0. || age < 0. || age >= stay) return;
    int kind = int(shape.y);
    float lot = fract(shape.y), k = way[kind].x, G = 13., vt = G/k, t = age, lies = 0., turned = age;
    vec3 p = birth.xyz, v = motion.xyz;
    // Two hops on a level floor, then it lies.
    for (int i=0;i<3;i++) {
      float h = max(0.,p.y - shape.z), hit = (v.y + sqrt(max(0.,v.y*v.y + 2.*G*h)))/G;
      for (int j=0;j<3;j++) { float e = exp(-k*hit); hit = max(1e-3,hit + (h + (v.y + vt)*(1. - e)/k - vt*hit)/max(.05,vt - (v.y + vt)*e)); }
      float go = min(t,hit), e = exp(-k*go), s = (1. - e)/k;
      p += vec3(v.x*s,(v.y + vt)*s - vt*go,v.z*s);
      v = vec3(v.x*e,(v.y + vt)*e - vt,v.z*e);
      if (t < hit) break;
      t -= go;
      p.y = shape.z;
      v = vec3(v.x*.5,-v.y*way[kind].y*(.5 + toss(lot*31. + float(i))),v.z*.5);
      if (v.y < .5 || i == 2) { lies = smoothstep(0.,.08,t); turned -= t; p.xz += v.xz*(1. - exp(-7.*t))/7.; break; }
    }
    // What is light rocks on its way down.
    if (k > 1.4) p.xz += vec2(sin(turned*5.7 + lot*40.),cos(turned*4.9 + lot*61.))*.11*(k - 1.)*.4*min(1.,turned*1.5);
    float r = shape.x*(.6 + .8*toss(lot*7.7))*smoothstep(stay,stay*.72,age)*smoothstep(-.02,.03,age);
    vec4 mid = viewMatrix*vec4(p,1.);
    float away = -mid.z;
    if (away < .35) return;
    r *= smoothstep(.35,1.1,away);
    // Never thinner than two thirds of a line of the picture.
    float line = .7*away/(projectionMatrix[1][1]*lines);
    vec3 q = position, half_ = max(size[kind]*r,vec3(line));
    vAt = position.xy;
    if (kind == 6) {
      // A spark looks at the lens.
      float blink = .55 + .45*sin(age*31. + lot*90.);
      mid.xy += position.xy*r*2.4*blink;
      gl_Position = projectionMatrix*mid;
      vPlace = p;
    } else {
      if (kind == 1) q.y += (toss(lot*3.7) - .5)*9.*q.x*q.x;
      if (kind == 3) q.z += q.x*q.x*6.;
      q *= half_;
      float spin = turned*(9. + 16.*toss(lot*9.9))*(lot < .5 ? 1. : -1.) + lot*40., c = cos(spin), s = sin(spin);
      vec3 axis = normalize(vec3(toss(lot*2.3),toss(lot*4.7),toss(lot*6.1)) - .5 + 1e-3);
      q = q*c + cross(axis,q)*s + axis*dot(axis,q)*(1. - c);
      // Lying, it is flat.
      float yaw = lot*61.;
      vec3 b = position*half_;
      q = mix(q,vec3(b.x*cos(yaw) - b.y*sin(yaw),b.z + half_.z,b.x*sin(yaw) + b.y*cos(yaw)),lies);
      vPlace = p + q;
      gl_Position = projectionMatrix*viewMatrix*vec4(vPlace,1.);
    }
    vTone = tone.rgb*(.75 + .5*toss(lot*12.9));
    vKind = float(kind); vHeat = tone.a*(1. - age/stay);
  }
`
const fragmentShader = /* glsl */`
  uniform vec3 volumeSun, volumeKey, volumeDome, volumeGround;
  varying vec3 vPlace, vTone;
  varying vec2 vAt;
  flat varying float vKind, vHeat;
  void main() {
    if (vKind == 6.) {
      // A four-pointed glint, hot in the middle.
      vec2 a = abs(vAt);
      float d = length(vAt), star = max(0.,1. - d)*exp(-9.*min(a.x,a.y)) + 1.6*exp(-34.*d*d);
      if (star < .09) discard;
      gl_FragColor = vec4(vTone*star*(2.5 + 5.*vHeat),1.);
    } else {
      vec3 n = normalize(cross(dFdx(vPlace),dFdy(vPlace))), to = normalize(cameraPosition - vPlace);
      float face = dot(n,volumeSun), thin = vKind == 1. || vKind == 3. || vKind == 7. ? .5 : 0.;
      vec3 key = volumeKey*(max(0.,face) + thin*(.25 + .5*max(0.,-face))), fill = volumeDome*(.6 + .4*n.y) + volumeGround*(.35 - .35*n.y);
      float wet = vKind == 5. ? 1. : vKind == 4. ? .25 : .05;
      vec3 lit = vTone*(key + fill) + volumeKey*pow(max(0.,dot(n,normalize(volumeSun + to))),60.)*wet*5.;
      if (vKind == 5.) lit += volumeDome*.5*pow(1. - max(0.,dot(n,to)),3.);
      const vec3 luma = vec3(.2126,.7152,.0722);
      gl_FragColor = vec4(lit,1. - clamp(dot(vTone*fill,luma)/max(dot(lit,luma),1e-4),0.,1.));
    }
    #include <colorspace_fragment>
  }
`

export class ToyFlecks {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly data: Float32Array
  private readonly buffer: T.InstancedInterleavedBuffer
  private readonly upload: ReturnType<typeof ringUpload>
  private cursor = 0
  private dirty = 0
  private expiry = -Infinity

  constructor(readonly capacity: number, readonly seconds: { value: number }) {
    const geometry = new T.InstancedBufferGeometry()
    // A flat stone of eight faces, which is all that these ever show.
    geometry.setAttribute('position', new T.Float32BufferAttribute([1, 0, 0, 0, 1, 0, -1, 0, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1], 3))
    geometry.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4, 1, 0, 5, 2, 1, 5, 3, 2, 5, 0, 3, 5])
    this.data = new Float32Array(capacity * stride)
    this.buffer = new T.InstancedInterleavedBuffer(this.data, stride)
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.upload = ringUpload(this.buffer, capacity)
    for (const [i, part] of ['birth', 'motion', 'shape', 'tone'].entries()) geometry.setAttribute(part, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const lines = { value: 500 }, view = new T.Vector4()
    const material = new T.ShaderMaterial({ name: 'Toys · flecks', vertexShader, fragmentShader, uniforms: { ...volumeSky, seconds, lines }, toneMapped: false })
    const mesh = this.mesh = new T.Mesh(geometry, material)
    mesh.name = 'Heath · flecks'
    mesh.frustumCulled = mesh.visible = false
    mesh.onBeforeRender = renderer => {
      renderer.getCurrentViewport(view)
      if (lines.value === view.w / 2) return
      lines.value = view.w / 2
      material.uniformsNeedUpdate = true
    }
  }

  /** size is half its length in metres, floor the height of the ground below, heat for sparks. The colour is linear. */
  add(kind: FleckKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, stay: number, floor: number, r: number, g: number, b: number, heat = 0, late = 0) {
    const { data } = this, start = this.seconds.value + late
    let i = this.cursor * stride
    data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = start
    data[i++] = vx; data[i++] = vy; data[i++] = vz; data[i++] = stay
    data[i++] = size; data[i++] = kind + .001 + .998 * roll(); data[i++] = floor; data[i++] = 0
    data[i++] = r; data[i++] = g; data[i++] = b; data[i] = heat
    const { geometry } = this.mesh
    geometry.instanceCount = Math.max(geometry.instanceCount, this.cursor + 1)
    this.cursor = (this.cursor + 1) % this.capacity
    this.expiry = Math.max(this.expiry, start + stay)
    this.dirty++
  }
  flush() {
    const { mesh } = this
    mesh.visible = this.seconds.value < this.expiry
    if (!mesh.visible) mesh.geometry.instanceCount = this.cursor = 0
    else this.upload(this.cursor, this.dirty)
    this.dirty = 0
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

// Dice of our own, so that a picture taken twice is the same picture.
let state = 624
export const roll = () => { state = Math.imul(state ^ state >>> 15, 2246822519) + 0x6d2b79f5 | 0; return ((state ^ state >>> 13) >>> 0) / 4294967296 }
export const reroll = (seed: number) => { state = seed | 0 }
/** Even between -1 and 1. */
export const spread = () => 2 * roll() - 1
