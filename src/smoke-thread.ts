import * as T from 'three'
import { glowGLSL, glowUniforms } from './glow-lights'
import { drawLate, laidSmoke, type LatePlace, lateUniforms, smokeGLSL } from './late-light'
import { ringUpload } from './ring-upload'
import { volumes, volumeSky } from './volume-atlas'

// The smoke something leaves behind on its way: a rocket, a burning clod, a
// firework. Between two points of that way lies one length of round, torn smoke.
// The shader looks through it along the line of sight, so it is a thread from
// the side and a cloud from behind, and where one length ends the next goes on
// without a seam. It is written once and from then on follows from the time: it
// swells, rises, goes with the wind and comes apart. High only.

const stride = 16
/** Metres before the lens: a thread is gone nearer than the first and whole from the second on. */
export const threadRoom = [1.4, 6] as const

const vertexShader = /* glsl */`
  attribute vec4 older, newer; // the two ends, and when the thing was there
  attribute vec4 form;         // half its width at birth, how fast it swells, seconds it lasts, a lot
  attribute vec4 tone;         // its colour, and how hot it leaves
  uniform float seconds;
  uniform vec2 wind;
  flat varying vec3 base, axis, vTone;
  flat varying vec4 vEnds;     // half its width and its age at both ends
  flat varying vec4 vForm;     // how long it is, seconds it lasts, a lot, heat
  varying vec3 ray;
  vec3 drift(vec3 p, float age) {
    return p + vec3(wind.x,.42,wind.y)*age*(1. - .5*exp(-2.*age)) + vec3(sin(p.z*1.1 + fract(form.w)*6.),.5*sin(p.x*.9 + p.z*.7),cos(p.x*1.3 + fract(form.w)*9.))*.16*age;
  }
  void main() {
    vec2 age = seconds - vec2(older.w,newer.w), wide = form.x + form.y*sqrt(max(age,0.));
    vEnds = vec4(wide,age);
    vTone = tone.rgb;
    base = (viewMatrix*vec4(drift(older.xyz,age.x),1.)).xyz;
    vec3 tip = (viewMatrix*vec4(drift(newer.xyz,age.y),1.)).xyz, way = tip - base;
    float long_ = length(way);
    axis = way/max(long_,1e-4);
    vForm = vec4(long_,form.z,form.w,tone.a); // the lot, and its thickness before the point
    ray = vec3(0.);
    gl_Position = vec4(2.,2.,2.,1.);
    if (form.z <= 0. || age.y < 0. || age.y >= form.z || long_ < 1e-3 || (base.z > -.6 && tip.z > -.6)) return;
    // A frame round both its ends as this lens sees them.
    mat4 P = projectionMatrix;
    vec4 a = P*vec4(base,1.), b = P*vec4(tip,1.);
    vec2 tall = vec2(P[1][1]/P[0][0],1.), r = wide*1.08*P[1][1]/max(vec2(a.w,b.w),.5);
    vec2 first = a.xy/max(a.w,.5)*tall, last = b.xy/max(b.w,.5)*tall, line = last - first;
    float far = length(line);
    line = far > 1e-4 ? line/far : vec2(1.,0.);
    vec2 p = first + line*mix(min(-r.x,far - r.y),max(r.x,far + r.y),position.x*.5 + .5) + vec2(-line.y,line.x)*position.y*max(r.x,r.y);
    p /= tall;
    ray = vec3((p.x + P[2][0])/P[0][0],(p.y + P[2][1])/P[1][1],-1.);
    gl_Position = vec4(p,0.,1.);
  }
`

const fragmentShader = /* glsl */`
  uniform highp sampler3D noise;
  uniform vec3 volumeSun, volumeKey, volumeDome, volumeGround;
  uniform vec2 wind;
  flat varying vec3 base, axis, vTone;
  flat varying vec4 vEnds, vForm;
  varying vec3 ray;
  ${smokeGLSL}
  ${glowGLSL}
  void main() {
    vec3 d = normalize(ray);
    float R = max(vEnds.x,vEnds.y), L = vForm.x, oz = -dot(base,axis), dz = dot(d,axis);
    vec3 o = -base - axis*oz, q = d - axis*dz;
    float a = max(dot(q,q),1e-5), b = dot(o,q), h = b*b - a*(dot(o,o) - R*R);
    if (h <= 0.) discard;
    h = sqrt(h);
    if (abs(dz) < 1e-4) dz = 1e-4;
    float near = -oz/dz, far = (L - oz)/dz;
    float t0 = max(max((-b - h)/a,min(near,far)),.6), t1 = min((-b + h)/a,max(near,far));
    if (apart) {
      if ((dot(gl_FragCoord.xy*2.,divide.xy) + divide.z)*divide.w < 0.) discard;
      t1 = min(t1,texelFetch(distances,ivec2(gl_FragCoord.xy),0).r/max(-d.z,.05));
    }
    if (t1 <= t0) discard;
    mat3 back = transpose(mat3(viewMatrix));
    vec3 side = back*axis, sun = volumeSun;
    float pace = (t1 - t0)/6., left = 1., away = t0*-d.z;
    vec3 light = vec3(0.);
    float lod = log2(max(1.,.23*away)), c = dot(back*d,sun);
    float phase = .55 + .75*pow(max(0.,c),4.);
    for (int i=0;i<6;i++) {
      float t = t0 + (float(i) + .5)*pace, u = clamp((oz + dz*t)/L,0.,1.), wide = mix(vEnds.x,vEnds.y,u), age = mix(vEnds.z,vEnds.w,u), f = age/vForm.y;
      if (f >= 1.) continue;
      vec3 off = (o + q*t)/wide, p = cameraPosition + back*d*t;
      float r = length(off);
      if (r > 1.) continue;
      // The pattern goes where the smoke goes.
      vec3 n = p - vec3(wind.x,.42,wind.y)*age + fract(vForm.z)*7.;
      float big = textureLod(noise,n*.42,lod).b, small = textureLod(noise,n*1.30 + .3,lod + 1.).b, body = .55*big + .45*small;
      float rim = .32 + .36*f + .42*r*r;
      // It never comes out evenly: thick here, nearly nothing there.
      float even = mix(1.,smoothstep(.30,.62,textureLod(noise,n*.17 + .7,0.).g),.35 + .5*f);
      float dense = smoothstep(rim - .10,rim + .20,body + .16)*(1. - r*r*.6)*even;
      if (dense < .004) continue;
      float ahead = .55*textureLod(noise,n*.42 + sun*.10,lod).b + .45*textureLod(noise,n*1.30 + .3 + sun*.17,lod + 1.).b;
      vec3 out_ = back*off;
      float lit = smoothstep(.0,1.,.50 + 2.4*(body - ahead) + .42*dot(out_,sun));
      vec3 here = vTone*(volumeKey*phase*mix(.12,1.,lit) + volumeDome*(.52 + .34*out_.y) + volumeGround*(.30 - .22*out_.y));
      if (glowCount > 0) here += vTone*glowing(p)*.8;
      // It leaves the nozzle burning.
      float hot = vForm.w*exp(-age*11.);
      here += vec3(1.,.36,.08)*hot*(1.2 + 4.*hot*(1. - r));
      float stop = 1. - exp(-dense*pace*(floor(vForm.z)*.25/wide)*(1. - f)*(1. - f*.5)*smoothstep(0.,.03,age));
      light += left*stop*here;
      left *= 1. - stop;
    }
    float cover = 1. - left;
    if (cover < .003) discard;
    light /= cover;
    cover *= room(away + 1.,1.)*smoothstep(${threadRoom.map(v => v.toFixed(1)).join()},away)*(1. - .35*smoothstep(.4,1.2,R/max(away,.1)));
    LAY_SMOKE(light,cover)
  }
`

/** How a thread looks. Metres and seconds. */
export interface ThreadLook {
  /** Half its width when it leaves. */ width: number
  /** What a second adds to that at first. */ grow: number
  life: number
  color: T.ColorRepresentation
  /** How it burns as it leaves, 0 to 1. */ heat?: number
  /** How much of what is behind it a fresh one hides: 1 is a rocket's. */ thick?: number
  lot?: number
}
/** The end that grows. Whoever draws keeps one for each thing that smokes. */
export interface ThreadEnd { x: number, y: number, z: number, at: number }
export const threadEnd = (): ThreadEnd => ({ x: 0, y: 0, z: 0, at: -1e9 })

export class SmokeThreads {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly data: Float32Array
  private readonly buffer: T.InstancedInterleavedBuffer
  private readonly upload: ReturnType<typeof ringUpload>
  private readonly tint = new T.Color()
  private cursor = 0
  private dirty = 0
  private expiry = -Infinity

  constructor(readonly capacity: number, name: string, place: LatePlace, readonly seconds: { value: number } = { value: 0 }, wind = new T.Vector2(-1.25, -.53)) {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
    this.data = new Float32Array(capacity * stride)
    this.buffer = new T.InstancedInterleavedBuffer(this.data, stride)
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.upload = ringUpload(this.buffer, capacity)
    for (const [i, part] of ['older', 'newer', 'form', 'tone'].entries()) geometry.setAttribute(part, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const material = new T.ShaderMaterial({ name: 'Smoke threads', vertexShader, fragmentShader, ...laidSmoke, depthTest: false,
      uniforms: { ...lateUniforms, ...volumeSky, ...glowUniforms, noise: { value: volumes.noise.texture }, seconds, wind: { value: wind } } })
    material.forceSinglePass = true
    const mesh = this.mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.frustumCulled = mesh.visible = false
    drawLate(mesh, 'smoke', place)
  }

  /** The thing is here now. A new length is laid once it has gone far enough; a jump starts a new thread. */
  to(end: ThreadEnd, x: number, y: number, z: number, { width, grow, life, color, heat = 0, thick = 1, lot = 0 }: ThreadLook, spacing = .7, now = this.seconds.value) {
    const far = Math.hypot(x - end.x, y - end.y, z - end.z), late = now - end.at
    if (late >= 0 && late < .35 && far < 16) {
      if (far < spacing) return
      const { data, tint } = this
      tint.set(color)
      let i = this.cursor * stride
      data[i++] = end.x; data[i++] = end.y; data[i++] = end.z; data[i++] = end.at
      data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = now
      data[i++] = width; data[i++] = grow; data[i++] = life; data[i++] = Math.max(1, Math.round(thick * 9)) + Math.min(.999, lot % 1)
      data[i++] = tint.r; data[i++] = tint.g; data[i++] = tint.b; data[i] = heat
      const { geometry } = this.mesh
      geometry.instanceCount = Math.max(geometry.instanceCount, this.cursor + 1)
      this.cursor = (this.cursor + 1) % this.capacity
      this.expiry = Math.max(this.expiry, now + life)
      this.dirty++
    }
    end.x = x; end.y = y; end.z = z; end.at = now
  }

  /** After the last of a frame. warm draws one that nobody sees. */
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
