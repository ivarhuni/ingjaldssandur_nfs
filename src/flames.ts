import * as T from 'three'
import { addedLight, drawLate, drawnLate, laidSmoke, lateGLSL, type LatePlace, lateUniforms, onlyFor, smokeGLSL } from './late-light'
import type { Sparks } from './sparks'

// Burning gas out of a nozzle: rockets, afterburners, boosters. Each flame is a
// body of light, not a cone. The shader walks through it along the line of
// sight, so it is a ragged tongue from the side and a blazing disc from behind,
// white where it is thick and hot and torn into licks where it ends. Whoever
// draws with them writes the whole list every frame. Over snow and in full
// daylight light alone turns pale, so there a flame also hides a little of what
// is behind it. High only.

const stride = 16

const vertexShader = /* glsl */`
  attribute vec4 from;  // the middle of the nozzle, and how long the flame is
  attribute vec4 way;   // which way it burns, and half the nozzle's width
  attribute vec4 tone;  // its own colour, and how bright it is
  attribute vec4 look;  // a lot, shock diamonds, how ragged, how white its core
  flat varying vec3 base, axis;
  flat varying vec4 vTone, vLook;
  flat varying vec2 size;
  varying vec3 ray;
  void main() {
    base = (viewMatrix*vec4(from.xyz,1.)).xyz;
    axis = normalize(mat3(viewMatrix)*way.xyz);
    size = vec2(from.w,way.w);
    vTone = tone;
    vLook = look;
    // A frame round both its ends as this lens sees them, however close one of them is.
    mat4 P = projectionMatrix;
    vec3 tip = base + axis*from.w;
    vec4 middle = P*vec4(mix(base,tip,.5),1.), a = P*vec4(base,1.), b = P*vec4(tip,1.);
    vec2 tall = vec2(P[1][1]/P[0][0],1.), wide = way.w*2.*P[1][1]/max(vec2(a.w,b.w),.35);
    vec2 first = a.xy/max(a.w,.35)*tall, last = b.xy/max(b.w,.35)*tall, line = last - first;
    float long_ = length(line);
    line = long_ > 1e-4 ? line/long_ : vec2(1.,0.);
    vec2 p = first + line*mix(min(-wide.x,long_ - wide.y),max(wide.x,long_ + wide.y),position.x*.5 + .5)
      + vec2(-line.y,line.x)*position.y*max(wide.x,wide.y);
    p /= tall;
    ray = vec3((p.x + P[2][0])/P[0][0],(p.y + P[2][1])/P[1][1],-1.);
    gl_Position = middle.w > .1 ? vec4(p,middle.z/middle.w,1.) : vec4(2.,2.,2.,1.);
  }
`

const fragmentShader = /* glsl */`
  uniform float seconds;
  flat varying vec3 base, axis;
  flat varying vec4 vTone, vLook;
  flat varying vec2 size;
  varying vec3 ray;
  ${lateGLSL}
  uniform vec2 lateDepths;
  float whirl(vec3 p) { return dot(sin(p),cos(p.yzx*1.07 + .4)); }
  void main() {
    if (vTone.a <= 0. || apart && (dot(gl_FragCoord.xy,divide.xy) + divide.z)*divide.w < 0.) discard;
    // The line of sight in the flame's own axes, and where it goes in and out.
    vec3 d = normalize(ray);
    float R = size.y, L = size.x, rim = R*1.9, oz = -dot(base,axis), dz = dot(d,axis);
    vec3 o = -base - axis*oz, q = d - axis*dz;
    float a = max(dot(q,q),1e-5), b = dot(o,q), h = b*b - a*(dot(o,o) - rim*rim);
    if (h <= 0.) discard;
    h = sqrt(h);
    if (abs(dz) < 1e-4) dz = 1e-4;
    float near = -oz/dz, far = (L - oz)/dz;
    float t0 = max(max((-b - h)/a,min(near,far)),.02), t1 = min((-b + h)/a,max(near,far));
    // It ends where the road or a car stands in it, each line of sight for itself.
    float wall = 1e6;
    if (apart) {
      wall = 1./((1. - texelFetch(relief,ivec2(gl_FragCoord.xy),0).r)*lateDepths.x + lateDepths.y)/max(-d.z,.05);
      t1 = min(t1,wall);
    }
    if (t1 <= t0) discard;
    float pace = (t1 - t0)/14.;
    vec3 light = vec3(0.);
    // Along a single line of sight the noise coordinate is affine in t.
    // The wind, flame shape and clock are constant for the whole jet.
    float radial = mix(.95,1.35,vLook.y), drift = mix(.26,.62,vLook.y);
    vec3 curlAt = o*(radial/R) + axis*(oz/R*drift - seconds*mix(17.,31.,vLook.y)) + vLook.x*17.;
    vec3 curlStep = q*(radial/R) + axis*(dz/R*drift);
    vec3 hot = vTone.rgb*vTone.rgb;
    for (int i=0;i<14;i++) {
      float t = t0 + (float(i) + .5)*pace, z = oz + dz*t, u = clamp(z/L,0.,1.);
      vec3 p = (o + q*t)/R;
      float r = length(p);
      float edge = (.86 + .70*smoothstep(0.,.20,u))*pow(1. - u,.60) + .03;
      // Gas that leaves faster than sound swells and pinches again and again.
      // Where it pinches it burns white: a row of diamonds that fades down the jet.
      // Ordinary tyre and exhaust flames have no shock diamonds.
      // The flag is the same over the entire flame.
      float beat = 0.;
      if (vLook.y != 0.) {
        beat = cos(z/R*1.55);
        edge = mix(edge,(.80 - .24*beat*(1. - u))*pow(1. - u,.45) + .02,vLook.y);
      }
      // Each whirl is the dot product of three sines and cosines, at
      // most 3 in magnitude. Even the largest possible curl cannot
      // reach a sample outside this envelope. Keep all fourteen steps.
      float ratio = r/edge, twist = vLook.z*(.08 + .95*u);
      if (ratio > 1.051 + 2.941*abs(twist)) continue;
      vec3 s = curlAt + curlStep*t;
      float curls = whirl(s)*.55 + whirl(s*2.1 + 3.)*.28 + whirl(s*4.3 + 7.)*.15;
      float f = ratio + curls*twist;
      float body = smoothstep(1.05,.20,f), core = smoothstep(.70,.0,f + u*1.15);
      vec3 own = mix(vTone.rgb,hot,.85*u), white = mix(own,vec3(1.,.90,.74),vLook.w);
      // Nothing burns in the lens itself, but a long flame may reach for it.
      float fades = 1. - u, clear = smoothstep(.45,1.9,t)*smoothstep(0.,.12,wall - t);
      vec3 lick = own*body*body*(2.9 - 1.2*u) + white*core*core*mix(1.6,7.6,vLook.w);
      // A jet is clean and blue as long as it is fast, and burns yellow where it meets the air.
      if (vLook.y != 0.) {
        float pinch = pow(.5 + .5*beat,7.)*exp(-1.7*u);
        vec3 mantle = mix(vTone.rgb,vec3(1.,.33,.05),smoothstep(.42,.95,u)*.9);
        vec3 jet = mantle*body*(.85 + 1.5*fades) + white*(core*core*3.2*fades + pinch*smoothstep(.70,.0,ratio)*8.5);
        lick = mix(lick,jet,vLook.y);
      }
      light += (lick + vec3(.10,.26,1.)*body*.6*smoothstep(.13,.0,u))*(pace/R*clear);
    }
    // Looking down its whole length it is bright, but not without end.
    light /= 1. + .10*max(light.r,max(light.g,light.b));
    gl_FragColor = vec4(light*vTone.a,1.);
    #include <colorspace_fragment>
  }
`

// What a flame hides, at half size: a dark tongue round its middle line.
const coverShader = /* glsl */`
  uniform float cover;
  flat varying vec3 base, axis;
  flat varying vec4 vTone, vLook;
  flat varying vec2 size;
  varying vec3 ray;
  ${smokeGLSL}
  void main() {
    if (vTone.a <= 0. || apart && (dot(gl_FragCoord.xy*2.,divide.xy) + divide.z)*divide.w < 0.) discard;
    vec3 d = normalize(ray);
    float R = size.y, L = size.x, k = dot(d,axis), e = max(1. - k*k,1e-4);
    float s = clamp((k*dot(d,base) - dot(axis,base))/e,0.,L), u = s/L;
    vec3 at = base + axis*s;
    float t = max(dot(d,at),0.), r = length(d*t - at)/R, edge = mix((.86 + .70*smoothstep(0.,.20,u))*pow(1. - u,.60),pow(1. - u,.45),vLook.y) + .05;
    float hides = smoothstep(1.35,.25,r/edge)*(1. - u*u)*smoothstep(.45,1.9,t)*min(1.,vTone.a)*cover;
    if (apart) hides *= smoothstep(-.05,.25,texelFetch(distances,ivec2(gl_FragCoord.xy),0).r/max(-d.z,.05) - t);
    if (hides < .004) discard;
    LAY_SMOKE(mix(vTone.rgb*vTone.rgb,vec3(1.,.16,.01),.75*(1. - vLook.y) + .25*u)*.16,hides);
  }
`

/** How a flame looks beyond its size and colour. */
export interface FlameLook {
  /** Any number, so that no two flicker alike. */ lot?: number
  /** Shock diamonds, 0 to 1. */ diamonds?: number
  ragged?: number
  /** How white the core burns, 0 to 1. */ white?: number
}

type Side = { mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>, shade?: T.Mesh, buffer: T.InstancedInterleavedBuffer, n: number }

export class Flames {
  // What each lens sees. The second is made when somebody first drives beside the first.
  private readonly sides: Side[]
  private now: Side
  private readonly tint = new T.Color()
  private shade?: T.ShaderMaterial

  constructor(readonly capacity: number, private readonly name: string, private readonly place: LatePlace, readonly seconds: { value: number } = { value: 0 }) {
    const material = new T.ShaderMaterial({ name: 'Flames', vertexShader, fragmentShader, ...addedLight, uniforms: { ...lateUniforms, seconds } })
    material.forceSinglePass = true
    this.sides = [this.now = this.side(material)]
  }

  private side(material: T.ShaderMaterial): Side {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
    const buffer = new T.InstancedInterleavedBuffer(new Float32Array(this.capacity * stride), stride)
    buffer.setUsage(T.DynamicDrawUsage)
    for (const [i, part] of ['from', 'way', 'tone', 'look'].entries())
      geometry.setAttribute(part, new T.InterleavedBufferAttribute(buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const mesh = new T.Mesh(geometry, material)
    mesh.name = this.name
    mesh.frustumCulled = mesh.visible = false
    drawLate(mesh, 'light', this.place)
    return { mesh, buffer, n: 0, shade: this.shade && this.hide(mesh, this.shade) }
  }
  private hide(mesh: T.Mesh, material: T.ShaderMaterial) {
    const shade = new T.Mesh(mesh.geometry, material)
    shade.name = this.name + ' hide'
    shade.frustumCulled = false
    drawLate(shade, 'smoke', 'fire shade')
    shade.visible = mesh.visible
    return shade
  }
  /** This much of what is behind them they hide. Asked for once, before the first picture; what does it goes beside the flames. */
  hides(cover: number) {
    this.shade = new T.ShaderMaterial({ name: 'Flames hide', vertexShader, fragmentShader: coverShader, ...laidSmoke, uniforms: { ...lateUniforms, cover: { value: cover } } })
    this.shade.forceSinglePass = true
    for (const side of this.sides) side.shade = this.hide(side.mesh, this.shade)
    return this.sides[0].shade!
  }

  get mesh() { return this.sides[0].mesh }
  /** What the second lens sees, once there is one. */
  get second() { return this.sides[1]?.mesh }
  get count() { return this.now.n }
  begin(seat: 0 | 1 = 0) {
    const i = seat && drawnLate() ? 1 : 0
    if (i && !this.sides[1]) {
      const { mesh } = this.sides[1] = this.side(this.mesh.material)
      this.mesh.parent?.add(mesh)
      onlyFor(this.mesh, 0)
      onlyFor(mesh, 1)
      this.sides.forEach(({ shade }, i) => { if (shade) onlyFor(shade, i as 0 | 1) })
      if (this.sides[1].shade) this.sides[0].shade!.parent?.add(this.sides[1].shade)
    }
    this.now = this.sides[i]
    this.now.n = 0
  }

  /** One flame from its nozzle along a unit vector. length and radius are metres. */
  burn(at: T.Vector3, way: T.Vector3, length: number, radius: number, color: number, power = 1, { lot = 0, diamonds = 0, ragged = 1, white = .85 }: FlameLook = {}) {
    if (this.now.n >= this.capacity || !(power > .01) || !(length > .01)) return
    const data = this.now.buffer.array as Float32Array, tint = this.tint.setHex(color)
    let i = this.now.n++ * stride
    data[i++] = at.x; data[i++] = at.y; data[i++] = at.z; data[i++] = length
    data[i++] = way.x; data[i++] = way.y; data[i++] = way.z; data[i++] = radius
    data[i++] = tint.r; data[i++] = tint.g; data[i++] = tint.b; data[i++] = power
    data[i++] = lot % 97; data[i++] = diamonds; data[i++] = ragged; data[i] = white
  }

  /** After the last of a frame. warm draws one that nobody sees. */
  end(warm = false) {
    const { mesh, buffer, n } = this.now, { geometry } = mesh
    geometry.instanceCount = warm ? Math.max(1, n) : n
    mesh.visible = geometry.instanceCount > 0
    // Drawn with the world, one lens after the other, both use the first.
    if (this.sides[1] && !drawnLate()) this.sides[1].mesh.visible = false
    for (const { mesh, shade } of this.sides) if (shade) shade.visible = mesh.visible
    if (!n) return
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0, n * stride)
    buffer.needsUpdate = true
  }
}

/** Where a part of a mount is once its car stands at root. The mount itself follows a moment later. */
export function onCar(part: T.Object3D, mount: T.Object3D, root: T.Object3D, into: T.Vector3, from?: T.Vector3) {
  if (from) into.copy(from)
  else into.setScalar(0)
  for (let n: T.Object3D | null = part; n && n !== mount.parent; n = n.parent) {
    n.updateMatrix()
    into.applyMatrix4(n.matrix)
  }
  return into.multiply(root.scale).applyQuaternion(root.quaternion).add(root.position)
}

const first = 624
let state = first
/** A new race throws the same grains for the same launches. */
export const rewindGrains = () => { state = first }
const lot = () => ((state = Math.imul(state, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
const grain = new T.Color()
/**
 * Grains out of a nozzle or a fuse, rate of them a second. They leave between
 * slow and fast metres a second along way and spread to all sides, live about
 * life seconds and start so high over the road, where they bounce.
 */
export function grains(sparks: Sparks, dt: number, rate: number, at: T.Vector3, way: T.Vector3, slow: number, fast: number, spread: number,
  life: number, color: number, height: number, size = 1) {
  grain.setHex(color)
  for (let n = Math.floor(dt * rate + lot()); n > 0; n--) {
    const a = 6.283 * lot(), h = 2 * lot() - 1, flat = Math.sqrt(1 - h * h) * spread * lot(), speed = slow + (fast - slow) * lot()
    sparks.add(at.x, at.y, at.z, sparks.seconds.value - dt * lot(), way.x * speed + Math.cos(a) * flat, way.y * speed, way.z * speed + Math.sin(a) * flat,
      life * (.35 + .9 * lot()), (.0035 + .005 * lot() ** 2) * size, h * spread * .6 + .6, height, 6.283 * lot(), grain.r, grain.g, grain.b, .55 + .45 * lot())
  }
}
