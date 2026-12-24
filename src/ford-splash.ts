import * as T from 'three'
import { drawLate, laidSmoke, lateUniforms, LensSpeed, shutter, smokeGLSL } from './late-light'
import { ringUpload } from './ring-upload'
import { Sparks } from './sparks'
import { sprayTiles, volumeGLSL, volumes, volumeSky } from './volume-atlas'

// The water a wheel throws in a ford on High. Every stretch of the way it
// leaves the tyre as torn heaps of white water, lit through by the valley's own
// sun and sky, with a shower of drops round them. They keep the speed they were
// thrown with, so the car leaves its own wings standing beside the road, and
// they fall back into the ford by their own weight.

const stride = 12, heaps = 1500, showers = 6144
/** Metres of way between two throws of one wheel. */
const pitch = .42

const vertexShader = /* glsl */`
  uniform float seconds, shutter;
  uniform vec3 volumeSun, lens;
  uniform vec2 recycle;   // the next place in the ring, and one over its size
  attribute vec4 birth;   // where it left the water, and when
  attribute vec4 motion;  // how it was thrown, and how long it flies
  attribute vec4 shape;   // its size, its cover, how fine it is, a lot
  varying vec2 at;
  varying float away, big, which, torn, thick, fine, through, above_;
  void main() {
    float age = seconds - birth.w, f = age/max(.001,motion.w);
    if (age < 0. || f >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float lot = fract(shape.w*.37), other = fract(shape.w*.731);
    fine = shape.z;
    // A sheet keeps its way where dust would stop, and falls like the water it
    // is. The finer it is, the sooner the air has it.
    float drag = mix(.7,3.4,fine), fall = mix(9.81,2.1,fine), left = exp(-drag*age), run = (1. - left)/drag;
    vec3 p = birth.xyz + motion.xyz*run, v = motion.xyz*left;
    p.y -= .5*fall*age*age;
    v.y -= fall*age;
    p.xz += vec2(-.921,-.389)*(age - run)*1.5*fine;
    float radius = shape.x*(.40 + (1.1 + .9*fine)*(1. - exp(-3.6*age)) + .45*age);
    p.y = max(p.y,birth.y + radius*.10);
    vec4 view = viewMatrix*vec4(p,1.);
    float depth = -view.z;
    // Its strands lie along its flight, as the lens sees it go by.
    vec3 own = mat3(viewMatrix)*v, rel = own - mat3(viewMatrix)*lens;
    vec2 flight = own.xy + view.xy*own.z/max(1.,depth), pass = (rel.xy + view.xy*rel.z/max(1.,depth))*shutter;
    vec2 way = flight*mix(.075,.02,fine) + pass*.8;
    float length_ = length(way);
    vec2 up = length_ > 1e-3 ? way/length_ : vec2(0.,1.);
    // Never the same picture the same way round.
    float tilt = (lot - .5)*mix(.38,5.,fine), c = cos(tilt), s = sin(tilt);
    up = vec2(c*up.x - s*up.y,s*up.x + c*up.y);
    vec2 right = vec2(up.y,-up.x)*(other > .5 ? 1. : -1.);
    float long_ = radius*1.12 + min(length_*.9,radius*2.2);
    view.xy += right*position.x*radius*mix(.86,1.1,fine) + up*position.y*long_;
    float beside = abs(view.x)/max(1.,depth);
    thick = shape.y*smoothstep(0.,.035,age)*(1. - f*f)*pow(radius*1.12/long_,.55);
    thick *= smoothstep(.02,.10,fract((float(gl_InstanceID) - recycle.x)*recycle.y));
    // Clear of the lens, and thinner over the lane ahead.
    thick *= smoothstep(1.3,3.6,depth)*(1. - smoothstep(110.,170.,depth))*mix(.40,1.,smoothstep(.03,.19,beside));
    vec3 sun = mat3(viewMatrix)*volumeSun, back = normalize(-view.xyz);
    // Against the sun it lights up from inside.
    through = pow(max(0.,-dot(sun,back)),5.);
    above_ = dot(up*position.y + right*position.x,normalize((mat3(viewMatrix)*vec3(0.,1.,0.)).xy + 1e-4));
    at = position.xy*.5 + .5;
    away = depth;
    big = radius;
    which = floor(other*8.);
    torn = f;
    gl_Position = projectionMatrix*view;
  }
`

const fragmentShader = /* glsl */`
  ${volumeGLSL}
  ${smokeGLSL}
  uniform sampler2D water;
  uniform vec3 volumeKey, volumeDome, volumeGround, froth;
  varying vec2 at;
  varying float away, big, which, torn, thick, fine, through, above_;
  void main() {
    vec4 w = texture2D(water,volumeTile(at,which,vec2(${sprayTiles.cols.toFixed(1)},${sprayTiles.rows.toFixed(1)})));
    // Strands part first, beads fly on, and the haze thins last.
    float hold = smoothstep(torn*.95 - .24,torn*.95 + .10,w.a), strands = w.r*hold*(1. - fine), beads = w.g*(1. - .7*fine);
    float cover = 1. - exp(-(strands*2.1 + beads*1.5 + w.b*mix(.62,.95,fine)*(1. - .55*torn))*thick);
    if (cover < .004) discard;
    cover *= room(away,big);
    if (cover < .004) discard;
    // Where the water is thick it catches the sun. Between, it only holds the sky.
    float lobe = smoothstep(-1.1,1.15,.80*above_ + 1.1*(max(strands,beads) - .30));
    vec3 sun = mix(volumeKey,vec3(dot(volumeKey,vec3(.3,.5,.2))),.55);
    vec3 lit = sun*(mix(.16,.72,lobe) + 1.25*through*(1. - .55*lobe)) + volumeDome*mix(.62,1.10,lobe) + volumeGround*.22;
    vec3 light = froth*lit;
    LAY_SMOKE(light,cover)
  }
`

export class FordSplash {
  readonly root = new T.Group()
  private readonly drops: Sparks
  private readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly data = new Float32Array(heaps * stride)
  private readonly buffer: T.InstancedInterleavedBuffer
  private readonly upload: ReturnType<typeof ringUpload>
  private readonly recycle = new T.Vector2(0, 1 / heaps)
  private readonly lens = new LensSpeed()
  private cursor = 0
  private dirty = 0
  private expiry = -Infinity
  private state = 1
  /** How far each wheel has gone since its last throw, and whether it was in the water. */
  private readonly wheels = new Map<number, { way: number, wet: boolean }>()

  private readonly froth = new T.Color()

  /** shine is how much light stands in the valley, 1 by day. */
  constructor(private readonly seconds: { value: number }, froth: T.Color, private readonly shine: number, of: 'Ford' | 'Wave' = 'Ford') {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
    this.buffer = new T.InstancedInterleavedBuffer(this.data, stride)
    this.buffer.setUsage(T.DynamicDrawUsage)
    this.upload = ringUpload(this.buffer, heaps)
    for (const [i, part] of ['birth', 'motion', 'shape'].entries())
      geometry.setAttribute(part, new T.InterleavedBufferAttribute(this.buffer, 4, 4 * i))
    geometry.instanceCount = 0
    const own = { value: new T.Vector3() }
    const material = new T.ShaderMaterial({ name: 'Splash', fragmentShader,
      // At sea the lens flies through every crown. Close to it the water thins out, so that nobody is ever blind.
      vertexShader: of === 'Ford' ? vertexShader : vertexShader.replace('smoothstep(1.3,3.6,depth)', 'smoothstep(2.6,8.2,depth)').replace('mix(.40,1.,smoothstep(.03,.19,beside))', 'mix(.34,1.,smoothstep(.04,.26,beside))'), ...laidSmoke, uniforms: { ...lateUniforms, ...volumeSky,
      seconds, shutter: { value: shutter }, lens: own, recycle: { value: this.recycle }, froth: { value: new T.Color(froth).lerp(new T.Color(1, 1, 1), .55).multiplyScalar(Math.min(1, .30 + .7 * shine)) },
      water: { value: volumes.spray.texture } } })
    this.froth.copy(froth)
    material.forceSinglePass = true
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.name = of + ' | splash'
    this.mesh.frustumCulled = this.mesh.visible = false
    drawLate(this.mesh, 'smoke', of === 'Ford' ? 'splash' : 'wave splash')
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      own.value.copy(this.lens.of(camera, seconds.value))
      material.uniformsNeedUpdate = true
    }
    this.drops = new Sparks(showers, of + ' | drops', of === 'Ford' ? 'ford drops' : 'wave drops', seconds)
    this.drops.mesh.material.uniforms.power.value = 1
    this.root.add(this.mesh, this.drops.mesh)
    this.reset()
  }

  private random() { return ((this.state = Math.imul(this.state, 1664525) + 1013904223 | 0) >>> 0) / 4294967296 }

  /** One torn heap of water: where, when, how thrown, how long it flies, its size, its cover and how fine it is (0 heavy sheets, 1 mist). */
  heap(x: number, y: number, z: number, start: number, vx: number, vy: number, vz: number, life: number, size: number, cover: number, fine: number) {
    const { data } = this
    let i = this.cursor * stride
    data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = start
    data[i++] = vx; data[i++] = vy; data[i++] = vz; data[i++] = life
    data[i++] = size; data[i++] = cover; data[i++] = fine; data[i] = 100 * this.random()
    const { geometry } = this.mesh
    geometry.instanceCount = Math.max(geometry.instanceCount, this.cursor + 1)
    this.cursor = (this.cursor + 1) % heaps
    this.recycle.x = this.cursor
    this.expiry = Math.max(this.expiry, start + life)
    this.dirty++
  }

  /** One heap of water out of anything else that falls in: where, how fast, how long, how big, how thick and how fine. */
  throwUp(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, cover: number, fine: number) {
    this.heap(x, y, z, this.seconds.value, vx, vy, vz, life, size, cover, fine)
  }
  /**
   * One wheel over dt seconds. id tells the wheels apart. at is where it meets
   * the water now, ahead and right the unit vectors of its road, side which way
   * it throws, deep how far it is in, share how much of the full picture to draw.
   */
  wheel(id: number, at: T.Vector3, ahead: T.Vector3, right: T.Vector3, side: number, speed: number, sideways: number, dt: number,
    deep: number, front: boolean, share: number) {
    let wheel = this.wheels.get(id)
    if (!wheel) this.wheels.set(id, wheel = { way: 0, wet: false })
    if (deep < .06 || speed < 3) { wheel.wet = false; wheel.way = 0; return }
    const now = this.seconds.value, power = T.MathUtils.smoothstep(speed, 1, 44), force = deep * power
    const toss = (back: number, out: number, up: number, along: number, life: number, size: number, cover: number, fine: number) => {
      const o = side * out + sideways * .6, x = at.x - ahead.x * speed * back, y = at.y - ahead.y * speed * back, z = at.z - ahead.z * speed * back
      this.heap(x + right.x * side * .10, y + .05, z + right.z * side * .10, now - back, ahead.x * along + right.x * o, ahead.y * along + up, ahead.z * along + right.z * o, life, size, cover, fine)
    }
    const { froth, shine, drops } = this
    const drop = (back: number, out: number, up: number, along: number, size: number) => {
      const o = side * out + sideways * .6, x = at.x - ahead.x * speed * back, y = at.y - ahead.y * speed * back, z = at.z - ahead.z * speed * back
      // Gone when it is back in the water.
      const life = (up + Math.sqrt(up * up + 19.62 * .06)) / 9.81, light = shine * (.55 + .9 * this.random())
      drops.add(x + right.x * side * .12, y + .06, z + right.z * side * .12, now - back, ahead.x * along + right.x * o, ahead.y * along, ahead.z * along + right.z * o, life,
        size, up, .06, 7 * this.random(), froth.r * light, froth.g * light, froth.b * light, 0)
    }
    const r = () => this.random()
    if (!wheel.wet && front) {
      // The nose hits the water: one tall fan on either side.
      wheel.wet = true
      for (let i = 0; i < 16 * share; i++) toss(0, (2.6 + 5.6 * r()) * power, (2.4 + 6.2 * r()) * power, speed * (.62 + .26 * r()), .75 + .5 * r(), .26 + .26 * r(), .95, .1 + .2 * r())
      for (let i = 0; i < 110 * share; i++) drop(0, (2 + 8.5 * r()) * power, (2 + 7.4 * r()) * power, speed * (.55 + .4 * r()), .004 + .009 * r() * r())
    }
    wheel.wet = true
    wheel.way += speed * dt
    const step = pitch / share, lift = front ? 1 : .72
    for (; wheel.way >= step; wheel.way -= step) {
      const back = Math.min(dt, (wheel.way - step) / speed), a = r()
      // Heavy water low and wide, white water above it, and a breath of mist.
      toss(back, (2.6 + 4.2 * a) * force * lift, (1.5 + 2.4 * r()) * force * lift, speed * (.34 + .22 * r()), .42 + .36 * r(), .17 + .15 * r(), .92, .06)
      toss(back, (1.5 + 3.6 * r()) * force * lift, (2.8 + 2.9 * a) * force * lift, speed * (.30 + .24 * r()), .62 + .42 * r(), .15 + .17 * r(), .80, .22)
      if (a > .45) toss(back, (1. + 2.2 * r()) * force, (1.7 + 1.9 * r()) * force, speed * (.24 + .2 * r()), 1. + .8 * r(), .30 + .22 * r(), .30 * deep, .92)
      for (let i = 0; i < (front ? 9 : 6); i++) drop(back * r(), (1.6 + 7.2 * r()) * force * lift, (1.4 + 5.6 * Math.sqrt(r())) * force * lift, speed * (.26 + .4 * r()), .003 + .008 * r() * r())
    }
  }

  /** One drop on its own arc, until it is back at the height it left. */
  bead(x: number, y: number, z: number, start: number, vx: number, vy: number, vz: number, size: number) {
    const { froth, shine } = this, light = shine * (.55 + .9 * this.random()), life = (vy + Math.sqrt(Math.max(0, vy * vy + 19.62 * .3))) / 9.81
    this.drops.add(x, y, z, start, vx, 0, vz, life, size, vy, .06, 7 * this.random(), froth.r * light, froth.g * light, froth.b * light, 0)
  }
  /** Water that something other than a wheel throws: a car that falls in, a rotor over a river. Thrown at vx, vy, vz from now; fine is 0 for a heavy sheet, 1 for mist. */
  toss(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, cover: number, fine: number) {
    this.heap(x, y, z, this.seconds.value, vx, vy, vz, life, size, cover, fine)
  }
  /** One drop of it, gone when it is back where it came from, or after life seconds. */
  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life = (vy + Math.sqrt(vy * vy + 19.62 * .06)) / 9.81) {
    const { froth, shine } = this, light = shine * (.55 + .9 * this.random())
    this.drops.add(x, y, z, this.seconds.value, vx, 0, vz, life, size, vy, .06, 7 * this.random(), froth.r * light, froth.g * light, froth.b * light, 0)
  }

  /** This one has left the water; the next time it goes in is a first time again. */
  leave(id: number) { this.wheels.delete(id) }

  /** After the last wheel of a frame. warm draws one of each that nobody sees. */
  flush(warm = false) {
    const { mesh } = this
    mesh.visible = this.seconds.value < this.expiry
    if (!mesh.visible) mesh.geometry.instanceCount = this.cursor = 0
    else this.upload(this.cursor, this.dirty)
    this.dirty = 0
    this.drops.flush(warm)
    if (warm && !mesh.visible) {
      mesh.visible = true
      mesh.geometry.instanceCount = 1
    }
  }

  reset() {
    this.cursor = this.dirty = this.mesh.geometry.instanceCount = 0
    this.recycle.x = 0
    this.expiry = -Infinity
    this.state = 5417
    this.wheels.clear()
    this.mesh.visible = false
    this.buffer.clearUpdateRanges()
    this.data.fill(0)
    this.buffer.needsUpdate = true
    this.drops.reset()
  }
}
