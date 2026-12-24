import * as T from 'three'
import { drawLate, laidSmoke, lateUniforms, LensSpeed, shutter, smokeGLSL } from './late-light'
import { roll } from './toy-flecks'
import { puffTiles, volumeGLSL, volumes, volumeSky } from './volume-atlas'
import { ringUpload } from './ring-upload'

// Chaff out of a burst bale, dry earth, powder snow: heaps of real volume
// (volume-atlas.ts) that are thrown up, slow down, swell and are gone within
// two seconds. Drawn with the smoke, so they are soft against ground and cars.

const stride = 12
const vertexShader = /* glsl */`
  uniform float seconds, shutter;
  uniform vec3 volumeSun, lens;
  attribute vec4 birth, motion, tone; // where and when; how fast and how long; colour, with half its size and how thick in one number
  varying vec2 at;
  varying float away, big, which, torn, thick;
  varying vec3 paint, sunward, skyward;
  vec3 turned(vec3 v, float c, float s) { return vec3(c*v.x + s*v.y,c*v.y - s*v.x,v.z); }
  void main() {
    float age = seconds - birth.w, f = age/max(.001,motion.w);
    if (age < 0. || f >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float lot = fract(birth.w*7.31 + birth.x*3.7), size = floor(tone.w)*.01, k = 3.1, slow = (1. - exp(-k*age))/k;
    float radius = size*(.42 + 1.25*(1. - exp(-3.2*age)) + .22*age);
    vec3 p = birth.xyz + motion.xyz*slow - vec3(0.,.55*age*age,0.) + vec3(-.92,0.,-.39)*(age - slow)*1.3;
    vec4 view = viewMatrix*vec4(p,1.);
    vec3 back = normalize(-view.xyz), above = mat3(viewMatrix)*vec3(0.,1.,0.), right = normalize(cross(above,back)), up = cross(back,right);
    float turn = 6.2832*lot + (lot - .5)*2.4*(1. - exp(-1.5*age)), c = cos(turn), s = sin(turn);
    vec2 r = vec2(c*position.x - s*position.y,s*position.x + c*position.y);
    vec3 corner = (right*r.x + up*r.y)*radius;
    vec2 way = (mat3(viewMatrix)*(motion.xyz*exp(-k*age) - lens)).xy*shutter;
    view.xyz += corner;
    float depth = -view.z;
    thick = fract(tone.w)*smoothstep(0.,.05,age)*(1. - f)*(1. - f)*radius*2./(radius*2. + length(way))*smoothstep(1.4,4.5,depth);
    vec3 sun = mat3(viewMatrix)*volumeSun;
    sunward = turned(vec3(dot(sun,right),dot(sun,up),dot(sun,back)),c,s);
    skyward = turned(vec3(0.,dot(above,up),dot(above,back)),c,s);
    paint = tone.rgb; at = position.xy*.5 + .5; away = depth; big = radius; which = floor(lot*16.); torn = f;
    gl_Position = projectionMatrix*view;
  }
`
const fragmentShader = /* glsl */`
  ${volumeGLSL}
  ${smokeGLSL}
  uniform vec3 volumeKey, volumeDome, volumeGround;
  varying vec2 at;
  varying float away, big, which, torn, thick;
  varying vec3 paint, sunward, skyward;
  void main() {
    vec2 u = volumeTile(at,which,vec2(${puffTiles.cols.toFixed(1)},${puffTiles.rows.toFixed(1)}));
    vec4 n = texture2D(volumeNear,u), f = texture2D(volumeFar,u);
    float gone = .6*torn, cover = clamp((n.a - gone)/(1. - gone),0.,1.)*thick;
    if (cover < .004) discard;
    cover *= room(away,big);
    if (cover < .004) discard;
    vec3 lit = volumeKey*volumeLight(n,f,normalize(sunward)) + volumeDome*(.62*volumeLight(n,f,normalize(skyward)) + .13*(n.r + f.r + n.b)) + volumeGround*(.5*volumeLight(n,f,-normalize(skyward)));
    vec3 light = paint*lit/n.a;
    LAY_SMOKE(light,cover)
  }
`

export class ToyClouds {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly data: Float32Array
  private readonly buffer: T.InstancedInterleavedBuffer
  private readonly upload: ReturnType<typeof ringUpload>
  private cursor = 0
  private dirty = 0
  private expiry = -Infinity

  constructor(readonly capacity: number, readonly seconds: { value: number }) {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    this.data = new Float32Array(capacity * stride)
    this.buffer = new T.InstancedInterleavedBuffer(this.data, stride)
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.upload = ringUpload(this.buffer, capacity)
    for (const [i, part] of ['birth', 'motion', 'tone'].entries()) geometry.setAttribute(part, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const lens = new LensSpeed(), own = { value: new T.Vector3() }
    const material = new T.ShaderMaterial({ ...laidSmoke, name: 'Toys · clouds', vertexShader, fragmentShader, uniforms: { ...lateUniforms, ...volumeSky, seconds, lens: own, shutter: { value: shutter },
      volumeNear: { value: volumes.puff.textures[0] }, volumeFar: { value: volumes.puff.textures[1] } } })
    const mesh = this.mesh = new T.Mesh(geometry, material)
    mesh.name = 'Heath · clouds'
    mesh.frustumCulled = mesh.visible = false
    drawLate(mesh, 'smoke', 'toy smoke')
    mesh.onBeforeRender = (_renderer, _scene, camera) => { own.value.copy(lens.of(camera, seconds.value)); material.uniformsNeedUpdate = true }
  }

  /** size is half of what it grows to, in metres, thick from 0 to 1. The colour is linear. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, thick: number, stay: number, r: number, g: number, b: number) {
    const { data } = this, now = this.seconds.value
    let i = this.cursor * stride
    data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = now + .0004 * roll()
    data[i++] = vx; data[i++] = vy; data[i++] = vz; data[i++] = stay
    data[i++] = r; data[i++] = g; data[i++] = b; data[i] = Math.round(size * 100) + Math.min(.98, thick)
    const { geometry } = this.mesh
    geometry.instanceCount = Math.max(geometry.instanceCount, this.cursor + 1)
    this.cursor = (this.cursor + 1) % this.capacity
    this.expiry = Math.max(this.expiry, now + stay)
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
