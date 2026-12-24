import * as T from 'three'

// White water in the air for Medium and Low: soft puffs that fly like the torn
// heaps of High (src/ford-splash.ts) and cost one draw. Same calls, less to see.

const room = 640
const vertexShader = /* glsl */`
  attribute vec4 birth;   // where it left the water, and when
  attribute vec4 motion;  // how it was thrown, and how long it flies
  attribute vec2 shape;   // its size, its cover
  uniform float seconds, scale;
  varying float cover, lot, wide, above;
  void main() {
    float age = seconds - birth.w, f = age/max(.001,motion.w);
    gl_Position = vec4(2.,2.,2.,1.); gl_PointSize = 0.; cover = wide = above = 0.; lot = fract(birth.x*7.13 + birth.z*3.7);
    if (age < 0. || f >= 1.) return;
    float left = exp(-1.3*age);
    vec3 p = birth.xyz + motion.xyz*(1. - left)/1.3;
    p.y -= 4.2*age*age;
    vec4 view = viewMatrix*vec4(p,1.);
    float depth = -view.z;
    cover = shape.y*smoothstep(0.,.05,age)*(1. - f*f)*smoothstep(2.6,8.,depth);
    gl_PointSize = min(220.,scale*shape.x*(.7 + 1.5*f)/max(.5,depth));
    wide = gl_PointSize*max(.5,depth)/scale; above = p.y - birth.y;
    gl_Position = projectionMatrix*view;
    // A flat puff is cut in a straight line where it meets the sea: it stands
    // a little nearer than it is, and thins out down there instead.
    vec4 nearer = projectionMatrix*vec4(view.xy,view.z + min(wide,.4*depth),1.);
    gl_Position.z = nearer.z/nearer.w*gl_Position.w;
  }
`
const fragmentShader = /* glsl */`
  uniform vec3 tone;
  varying float cover, lot, wide, above;
  void main() {
    vec2 q = gl_PointCoord*2. - 1.;
    float r = length(q), a = atan(q.y,q.x), ragged = 1. - .22*sin(a*3. + lot*30.) - .14*sin(a*7. + lot*71.);
    float c = (1. - smoothstep(.05,.95,r*ragged))*cover*smoothstep(-.2*wide,.7*wide,above - q.y*wide);
    if (c < .01) discard;
    gl_FragColor = vec4(tone*(.86 - .18*q.y),1.);
    #include <colorspace_fragment>
    gl_FragColor.a = c;
  }
`

export class PlainWater {
  readonly root = new T.Group()
  private readonly birth = new T.BufferAttribute(new Float32Array(room * 4).fill(-99), 4).setUsage(T.DynamicDrawUsage)
  private readonly motion = new T.BufferAttribute(new Float32Array(room * 4), 4).setUsage(T.DynamicDrawUsage)
  private readonly shape = new T.BufferAttribute(new Float32Array(room * 2), 2).setUsage(T.DynamicDrawUsage)
  private readonly points: T.Points
  private next = 0
  private skip = 0
  private fresh = false
  private until = -9

  constructor(private readonly seconds: { value: number }, tone: T.Color, shine: number) {
    const shape = new T.BufferGeometry(), scale = { value: 900 }
    shape.setAttribute('birth', this.birth).setAttribute('motion', this.motion).setAttribute('shape', this.shape).setAttribute('position', new T.BufferAttribute(new Float32Array(room * 3), 3))
    this.points = new T.Points(shape, new T.ShaderMaterial({ name: 'Plain spray', vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { seconds, scale, tone: { value: tone.clone().lerp(new T.Color(1, 1, 1), .4).multiplyScalar(.25 + .72 * shine) } } }))
    this.points.name = 'Sea | plain spray'
    this.points.frustumCulled = this.points.visible = false
    const size = new T.Vector2()
    this.points.onBeforeRender = (renderer, _scene, camera) => { scale.value = renderer.getDrawingBufferSize(size).y * (camera as T.PerspectiveCamera).projectionMatrix.elements[5] }
    this.root.add(this.points)
  }

  heap(x: number, y: number, z: number, start: number, vx: number, vy: number, vz: number, life: number, size: number, cover: number, _fine: number) {
    // Every second one is enough here.
    if (this.skip = 1 - this.skip) return
    const i = this.next = (this.next + 1) % room
    this.birth.setXYZW(i, x, y, z, start); this.motion.setXYZW(i, vx, vy, vz, life); this.shape.setXY(i, size * 1.25, cover * .62)
    this.until = Math.max(this.until, start + life)
    this.fresh = true
  }
  /** Too small to be seen here. */
  bead(..._drop: number[]) {}
  wheel(_id: number, at: T.Vector3, ahead: T.Vector3, right: T.Vector3, side: number, speed: number, _slip: number, dt: number, wet: number, _front?: boolean, _much?: number) {
    if (Math.random() > dt * 40 * wet * Math.min(1, speed / 9)) return
    const out = (1 + 2 * Math.random()) * side, up = 1 + Math.random() * Math.min(4, speed * .2)
    this.heap(at.x, at.y, at.z, this.seconds.value, ahead.x * speed * .3 + right.x * out, up, ahead.z * speed * .3 + right.z * out, .7, .4, .8, .2)
  }
  flush() {
    this.points.visible = this.seconds.value < this.until
    if (!this.fresh) return
    this.fresh = false
    this.birth.needsUpdate = this.motion.needsUpdate = this.shape.needsUpdate = true
  }
}
