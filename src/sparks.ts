import * as T from 'three'
import { addedLight, drawLate, lateGLSL, type LatePlace, lateUniforms, LensSpeed, shutter } from './late-light'
import { ringUpload } from './ring-upload'

// Sparks with weight. Each is thrown once and flies on in the vertex shader: it
// slows in the air, falls, skips off the road up to three times, each time a
// little to one side, and cools from white through its own colour to a dull
// ember. It is drawn as the way it covers while the shutter is open, bent as its
// flight is bent: hottest just behind its head, thinning out into a point.
//
// The light buffer holds more than white, so a spark is brighter than paper and
// the lens blooms round it. Only High draws them.

/** Pieces of a tail. */
const bends = 5

const stride = 16

const vertexShader = /* glsl */`
  attribute vec4 birth;   // where on the road, and when
  attribute vec4 motion;  // metres a second along the road plane, and seconds to live
  attribute vec4 shape;   // half its width, metres a second upwards, height at birth, a lot
  attribute vec4 shade;   // its own colour, and how white it starts
  uniform float seconds, shutter, power;
  uniform vec2 screen;    // half the picture, in pixels
  uniform vec3 lens;      // how fast the lens moves
  varying vec4 at;        // pixels across and along the tail, its length, half its width at the head
  varying vec3 glow, ember;
  const float g = 9.81, drag = 1.25;
  float toss(float n) { return fract(sin(n)*43758.5453); }
  vec3 flight(float t) {
    float y = shape.z, rise = shape.y, slow = 1., run = 0.;
    vec2 aside = vec2(0.);
    for (int i=0;i<4;i++) {
      float hit = (rise + sqrt(rise*rise + 2.*g*max(y,0.))) / g;
      if (t <= hit || i == 3) break;
      t -= hit;
      run += slow * hit;
      // No two stones of the road lie alike.
      float lot = toss(shape.w*(3.1 + float(i)));
      rise = (g*hit - rise) * (.30 + .34*lot);
      y = 0.;
      slow *= .62 + .26*toss(shape.w*(7.7 + float(i)));
      aside += (vec2(lot,toss(shape.w*(5.3 + float(i)))) - .5)*1.5*t;
    }
    run = (1. - exp(-drag * (run + slow*t))) / drag;
    return birth.xyz + motion.xyz*run + vec3(aside.x,max(.012,y + t*(rise - .5*g*t)) - shape.z,aside.y);
  }
  void main() {
    float age = seconds - birth.w, f = age / max(motion.w,.001);
    at = vec4(0.);
    glow = ember = vec3(0.);
    gl_Position = vec4(2.,2.,2.,1.);
    if (f < 0. || f >= 1. || motion.w <= 0.) return;
    // The brighter ones leave a longer mark. The lens keeps pace with the car
    // that throws them, so only a part of its own way counts.
    float open = min(age,shutter*(.28 + .62*toss(shape.w*9.1))), end = position.y*.5 + .5;
    mat4 P = projectionMatrix * viewMatrix;
    vec4 a = P * vec4(flight(age),1.), b = P * vec4(flight(age - open) + lens*open*.45,1.);
    if (min(a.w,b.w) < .6) return;
    float past = open*(1. - end), step_ = max(open*.12,1e-4);
    vec4 here = P * vec4(flight(age - past) + lens*past*.45,1.), later = P * vec4(flight(age - past - step_) + lens*(past + step_)*.45,1.);
    if (min(here.w,later.w) < .4) return;
    vec2 head = a.xy/a.w*screen, tail = b.xy/b.w*screen, p = here.xy/here.w*screen, path = p - later.xy/later.w*screen;
    float reach = length(head - tail), pace = length(path);
    vec2 along = pace > .002 ? path/pace : vec2(0.,1.);
    float wide = min(shape.x * projectionMatrix[1][1] * screen.y / a.w,screen.y*.0034);
    // A cap at both ends.
    float cap = end > .999 ? 2.4*wide + 1.5 : end < .001 ? -1. : 0.;
    at = vec4(position.x*(2.4*wide + 1.5),reach*end + cap,reach,wide);
    p += along*cap + vec2(-along.y,along.x)*at.x;
    gl_Position = vec4(p/screen,here.z/here.w,1.);
    float hot = shade.a * (1. - smoothstep(.02,.40,f));
    vec3 own = mix(shade.rgb,shade.rgb*shade.rgb*1.1,smoothstep(.30,1.,f));
    float flicker = .70 + .30*sin(shape.w*40. + seconds*(60. + 9.*shape.w));
    // A long mark spreads the same light along its way.
    float spread = pow(2.*(wide + .5)/(2.*(wide + .5) + reach),.30);
    float power_ = power * (1. - f*f) * flicker * spread * smoothstep(1.1,4.2,a.w) * (.45 + 1.1*toss(shape.w*4.7));
    glow = mix(own,vec3(1.,.93,.80),hot) * power_;
    ember = own * power_;
  }
`

const fragmentShader = /* glsl */`
  varying vec4 at;
  varying vec3 glow, ember;
  ${lateGLSL}
  void main() {
    if (hidden()) discard;
    float s = clamp(at.y/max(at.z,.5),0.,1.);
    // A streak of hot steel: a point at the tail, broadest and whitest a little
    // behind its head, and no bead.
    float belly = pow(s,1.5)*(1. - .62*smoothstep(.86,1.,s)), wide = at.w*(.14 + .86*belly);
    // As much of the pixel as the tail covers: thin ones stay thin and calm.
    float across = clamp(wide + .5 - abs(at.x),0.,min(1.,2.*wide)) * clamp(at.y + 1.,0.,1.) * clamp(at.z + .5*at.w + .5 - at.y,0.,1.);
    float core = 1. - smoothstep(0.,wide + .4,abs(at.x));
    gl_FragColor = vec4(across*(ember*(.10 + .95*s*s) + glow*(.25 + .85*core)*pow(s,4.)*1.25),1.);
    #include <colorspace_fragment>
  }
`

export class Sparks {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly data: Float32Array
  private readonly upload: ReturnType<typeof ringUpload>
  private readonly buffer: T.InstancedInterleavedBuffer
  private readonly lens = new LensSpeed()
  private cursor = 0
  private dirty = 0
  private expiry = -Infinity

  constructor(readonly capacity: number, name: string, place: LatePlace, readonly seconds: { value: number } = { value: 0 }) {
    const geometry = new T.InstancedBufferGeometry()
    const corners: number[] = [], index: number[] = []
    for (let i = 0; i <= bends; i++) {
      corners.push(-1, 2 * i / bends - 1, 0, 1, 2 * i / bends - 1, 0)
      if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i)
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(corners, 3))
    geometry.setIndex(index)
    this.data = new Float32Array(capacity * stride)
    this.buffer = new T.InstancedInterleavedBuffer(this.data, stride)
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.upload = ringUpload(this.buffer, capacity)
    for (const [i, part] of ['birth', 'motion', 'shape', 'shade'].entries())
      geometry.setAttribute(part, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const uniforms = { seconds, shutter: { value: shutter }, power: { value: 9 }, screen: { value: new T.Vector2(1, 1) }, lens: { value: new T.Vector3() }, ...lateUniforms }
    const material = new T.ShaderMaterial({ name: 'Sparks', uniforms, vertexShader, fragmentShader, ...addedLight })
    material.forceSinglePass = true
    const mesh = this.mesh = new T.Mesh(geometry, material), view = new T.Vector4()
    mesh.name = name
    mesh.frustumCulled = mesh.visible = false
    drawLate(mesh, 'light', place)
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getCurrentViewport(view)
      uniforms.screen.value.set(view.z / 2, view.w / 2)
      uniforms.lens.value.copy(this.lens.of(camera, seconds.value))
      material.uniformsNeedUpdate = true
    }
  }

  /** One spark. Its way along the road lies in the plane of the road; up is what it leaves that plane with. */
  add(x: number, y: number, z: number, start: number, vx: number, vy: number, vz: number, life: number,
    size: number, up: number, height: number, lot: number, r: number, g: number, b: number, white: number) {
    const { data } = this
    let i = this.cursor * stride
    data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = start
    data[i++] = vx; data[i++] = vy; data[i++] = vz; data[i++] = life
    data[i++] = size; data[i++] = up; data[i++] = height; data[i++] = lot
    data[i++] = r; data[i++] = g; data[i++] = b; data[i] = white
    const { geometry } = this.mesh
    geometry.instanceCount = Math.max(geometry.instanceCount, this.cursor + 1)
    this.cursor = (this.cursor + 1) % this.capacity
    this.expiry = Math.max(this.expiry, start + life)
    this.dirty++
  }

  /** After the last spark of a frame. warm draws one that nobody sees, to link the program behind the loading screen. */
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
