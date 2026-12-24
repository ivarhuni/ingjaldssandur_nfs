import * as T from 'three'
import { addedLight, drawLate, lateGLSL, lateUniforms } from './late-light'

// The air behind a car ahead. Thin lines of it leave the leader's tail, part
// over the bonnet of whoever follows and close again behind. They brighten as
// the tow builds and never cover the road. High draws them; the other tiers
// keep their dashes.

export const linesPerTow = 18
const bends = 40, stride = 12

const vertexShader = /* glsl */`
  attribute vec4 tail;    // the leader's tail, and a lot
  attribute vec4 nose;    // the follower's middle, and how strong the tow is
  attribute vec4 spread;  // right of the follower, and the angle this line takes round the car
  uniform float time;
  uniform vec2 screen;    // half the picture, in pixels
  varying vec3 at;        // pixels across the line, half its width, light
  vec3 line(float u) {
    vec3 way = nose.xyz - tail.xyz;
    float near = length(way), reach = near + 1.9, lot = tail.w;
    vec3 p = tail.xyz + way/max(near,.01)*reach*u;
    // Drawn in behind the leader, pushed apart by the follower's nose.
    float s = reach*u - near, wide = mix(.40,1.,smoothstep(0.,near*.6,reach*u)) + .26*smoothstep(-2.8,-.4,s) - .22*smoothstep(.2,1.9,s);
    wide *= .84 + .42*fract(lot*7.31);
    float a = spread.w + .09*sin(time*2.7 + lot*17. + u*4.);
    return p + spread.xyz*cos(a)*1.18*wide + vec3(0.,.58 + sin(a)*.70*wide,0.);
  }
  void main() {
    float u = position.y;
    vec4 a = projectionMatrix*viewMatrix*vec4(line(u),1.), b = projectionMatrix*viewMatrix*vec4(line(u + .02),1.);
    at = vec3(0.);
    gl_Position = vec4(2.,2.,2.,1.);
    if (nose.w <= 0. || min(a.w,b.w) < .3) return;
    vec2 way = b.xy/b.w*screen - a.xy/a.w*screen, along = way/max(length(way),.001);
    float wide = (.010 + .030*fract(tail.w*5.3))*projectionMatrix[1][1]*screen.y/a.w;
    at = vec3(position.x*(wide + 1.),wide,0.);
    gl_Position = a;
    gl_Position.xy += vec2(-along.y,along.x)*at.x/screen*a.w;
    // Short wisps chase each other down every line, a few metres apart.
    float lot = tail.w, metres = u*(length(nose.xyz - tail.xyz) + 1.9);
    float run = fract(metres*(.16 + .10*fract(lot*3.7)) - time*(2.6 + 1.6*lot) + lot*7.);
    float flow = smoothstep(.42,.86,run)*(1. - smoothstep(.88,1.,run));
    at.z = nose.w*flow*smoothstep(0.,.12,u)*(1. - smoothstep(.70,1.,u))*smoothstep(2.6,6.5,a.w);
  }
`
const fragmentShader = /* glsl */`
  varying vec3 at;
  ${lateGLSL}
  void main() {
    if (hidden()) discard;
    // Vapour, not wire: bright along its middle and gone before its rim.
    float across = 1. - min(1.,abs(at.x)/(at.y + .5));
    gl_FragColor = vec4(vec3(.62,.84,1.)*(at.z*across*across*.15),1.);
    #include <colorspace_fragment>
  }
`

export class Slipstream {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly buffer: T.InstancedInterleavedBuffer
  private readonly right = new T.Vector3()
  private n = 0

  constructor(cars: number) {
    const geometry = new T.InstancedBufferGeometry(), strip: number[] = [], index: number[] = []
    for (let i = 0; i <= bends; i++) {
      strip.push(-1, i / bends, 0, 1, i / bends, 0)
      if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i)
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(strip, 3))
    geometry.setIndex(index)
    this.buffer = new T.InstancedInterleavedBuffer(new Float32Array(cars * linesPerTow * stride), stride)
    this.buffer.setUsage(T.DynamicDrawUsage)
    for (const [i, part] of ['tail', 'nose', 'spread'].entries())
      geometry.setAttribute(part, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const screen = new T.Vector2(1, 1), view = new T.Vector4()
    const material = new T.ShaderMaterial({ name: 'Slipstream', uniforms: { time: { value: 0 }, screen: { value: screen }, ...lateUniforms }, vertexShader, fragmentShader, ...addedLight })
    material.forceSinglePass = true
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.name = 'Slipstream'
    this.mesh.frustumCulled = this.mesh.visible = false
    drawLate(this.mesh, 'light', 'slipstream')
    this.mesh.onBeforeRender = renderer => {
      renderer.getCurrentViewport(view)
      screen.set(view.z / 2, view.w / 2)
      material.uniformsNeedUpdate = true
    }
  }

  begin() { this.n = 0 }

  /** The air between two cars, tow from 0 to 1. */
  add(leader: T.Object3D, follower: T.Object3D, tow: number) {
    const data = this.buffer.array as Float32Array
    this.right.set(1, 0, 0).applyQuaternion(follower.quaternion)
    for (let i = 0; i < linesPerTow && (this.n + 1) * stride <= data.length; i++, this.n++) {
      const at = this.n * stride, a = -.35 + (Math.PI + .7) * (i + .5) / linesPerTow
      data.set([leader.position.x, leader.position.y, leader.position.z, (i * .618034) % 1,
        follower.position.x, follower.position.y, follower.position.z, tow, this.right.x, this.right.y, this.right.z, a], at)
    }
  }

  /** warm draws nothing anybody sees, to link the program behind the loading screen. */
  end(time: number, warm: boolean) {
    const { geometry, material } = this.mesh
    material.uniforms.time.value = time
    geometry.instanceCount = warm ? Math.max(1, this.n) : this.n
    this.mesh.visible = geometry.instanceCount > 0
    if (!this.n) return
    this.buffer.clearUpdateRanges()
    this.buffer.addUpdateRange(0, this.n * stride)
    this.buffer.needsUpdate = true
  }
}
