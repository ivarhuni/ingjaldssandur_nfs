import * as T from 'three'
import type { Racer, Track } from '../types'

// What the tyres did to the road, kept for about a minute: one picture of the whole lap, laid out in road metres,
// so both lenses, every mirror and the next lap read the same marks. R pressed depth, G thrown-up rim, B turned-up
// dark ground, A everything that ever rolled here (the lanes wear in over the race).
export const memoryHalf = 12   // metres either side of the centreline
const across = 512, along = 8192, bands = 32, lasts = 75

const vertex = /* glsl */ `
  attribute vec4 mark;   // across the tyre -1..1, pressed, rim, dark
  varying vec4 vMark;
  uniform float lap;
  void main() { vMark = mark; gl_Position = vec4(position.x / ${memoryHalf}., position.y / lap * 2. - 1., 0., 1.); }
`
const fragment = /* glsl */ `
  varying vec4 vMark;
  void main() {
    float a = abs(vMark.x), tyre = 1. - smoothstep(.34,.66,a), rim = smoothstep(.36,.62,a) * (1. - smoothstep(.62,1.,a));
    gl_FragColor = vec4(vMark.y * tyre, vMark.z * rim, vMark.w * tyre, max(tyre, rim * .55));
  }
`

export class RoadMemory {
  readonly target = new T.WebGLRenderTarget(across, along, {depthBuffer: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter})
  private readonly scene = new T.Scene()
  private readonly lens = new T.Camera()
  private readonly geometry = new T.BufferGeometry()
  private readonly place = new T.BufferAttribute(new Float32Array(3 * 6 * 64), 3)
  private readonly marks = new T.BufferAttribute(new Float32Array(4 * 6 * 64), 4)
  private readonly wheels = new Map<Racer, Float32Array>()
  private readonly fade: T.Mesh
  private readonly tracks: T.Mesh
  private owed = 0
  private band = 0
  private blank = true
  private warmed = false

  constructor(private readonly track: Track) {
    this.target.texture.wrapT = T.RepeatWrapping
    this.target.texture.name = 'What the tyres did'
    this.target.texture.anisotropy = 4
    this.geometry.setAttribute('position', this.place)
    this.geometry.setAttribute('mark', this.marks)
    this.place.usage = this.marks.usage = T.DynamicDrawUsage
    this.tracks = new T.Mesh(this.geometry, new T.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, uniforms: {lap: {value: track.length}}, depthTest: false, depthWrite: false, transparent: true,
      side: T.DoubleSide,
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      blendEquationAlpha: T.AddEquation, blendSrcAlpha: T.ConstantAlphaFactor, blendDstAlpha: T.OneFactor, blendAlpha: .09,
    }))
    this.tracks.frustumCulled = false
    // Marks soften evenly: one grey level at a time, a band of the lap a turn.
    this.fade = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(vec3(1. / 255.), 0.); }',
      depthTest: false, depthWrite: false, transparent: true,
      blending: T.CustomBlending, blendEquation: T.ReverseSubtractEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    }))
    this.fade.frustumCulled = false
    this.scene.add(this.fade, this.tracks)
  }

  /** A new start: nobody has driven here yet. */
  reset() { this.blank = true; this.wheels.clear(); this.owed = 0 }

  /** Once a frame, before the first lens. */
  mark(renderer: T.WebGLRenderer, racers: readonly Racer[], dt: number) {
    const {length} = this.track
    let n = 0
    for (const r of racers) {
      let old = this.wheels.get(r)
      const fresh = !old
      if (!old) this.wheels.set(r, old = new Float32Array(8))
      const heavy = /tractor|massey/i.test(r.car.id), c = Math.cos(r.yaw), s = Math.sin(r.yaw)
      const slip = Math.min(1, Math.abs(r.yaw) * 3.2 + (r.brake ? .35 : 0) + (r.slide ? .5 : 0))
      for (let w = 0; w < 4; w++) {
        const side = w & 1 ? .78 : -.78, axle = w & 2 ? 1.32 : -1.32
        const x = r.lateral + c * side + s * axle, d = r.distance + c * axle - s * side
        const x0 = old[2 * w], d0 = old[2 * w + 1], run = Math.hypot(x - x0, d - d0)
        if (!fresh && run < .12) continue
        old[2 * w] = x; old[2 * w + 1] = d
        if (fresh || run > 14 || n >= 64 || Math.abs(x) > memoryHalf) continue
        // A quad from the last place to this one, wide enough for the tyre and what it throws up.
        // Under a nitro the driven wheels burn two dark lines that are still there on the next lap.
        const burns = w < 2 && r.boost && !r.air, half = (heavy ? .34 : .23) + .10 * slip + (burns ? .09 : 0), nx = (d - d0) / run * half, nd = -(x - x0) / run * half
        const base = ((d0 % length) + length) % length, end = base + d - d0
        // Two triangles round the same diagonal. Reuse the attribute buffers
        // directly, without building seven arrays for each moving wheel.
        const k = 6 * n, press = burns ? 1 : (heavy ? .95 : .62) + .3 * slip, rim = burns ? .15 : .4 + .6 * slip, dark = burns ? 1 : .5 + .5 * slip
        this.place.setXYZ(k, x0 - nx, base - nd, 0)
        this.place.setXYZ(k + 1, x0 + nx, base + nd, 0)
        this.place.setXYZ(k + 2, x - nx, end - nd, 0)
        this.place.setXYZ(k + 3, x - nx, end - nd, 0)
        this.place.setXYZ(k + 4, x0 + nx, base + nd, 0)
        this.place.setXYZ(k + 5, x + nx, end + nd, 0)
        for (let j = 0; j < 6; j++) this.marks.setXYZW(k + j, j === 0 || j === 2 || j === 3 ? -1 : 1, press, rim, dark)
        n++
      }
    }
    this.geometry.setDrawRange(0, n * 6)
    this.place.needsUpdate = this.marks.needsUpdate = n > 0
    // 255 levels over the whole life, each lap-wide sweep cut in bands.
    this.owed = Math.min(8, this.owed + dt * bands * 255 / lasts)
    const steps = Math.floor(this.owed)
    this.owed -= steps
    if (!n && !steps && !this.blank) return
    const before = renderer.getRenderTarget(), auto = renderer.autoClear
    // The grid is stationary during the clipped warm-up. Draw both programs
    // into one texel before the initial clear, including a zero-area tyre
    // quad so the driver sees a real draw before any wheel moves.
    if (!this.warmed && this.blank && dt === 0) {
      this.fade.visible = this.tracks.visible = true
      this.target.scissorTest = true
      this.target.scissor.set(0, 0, 1, 1)
      this.geometry.setDrawRange(0, 6)
      try {
        renderer.setRenderTarget(this.target)
        renderer.render(this.scene, this.lens)
        this.warmed = true
      } finally {
        this.geometry.setDrawRange(0, n * 6)
        this.target.scissorTest = false
        this.target.scissor.set(0, 0, across, along)
        renderer.setRenderTarget(before)
      }
    }
    renderer.autoClear = false
    renderer.setRenderTarget(this.target)
    if (this.blank) { const c = renderer.getClearColor(new T.Color()), a = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.clear(true, false, false); renderer.setClearColor(c, a); this.blank = false }
    this.fade.visible = steps > 0
    this.tracks.visible = n > 0
    if (steps) {
      // At speed several bands are due in one frame; they lie side by side.
      const tall = along / bands, first = this.band
      const count = Math.min(steps, bands - first)
      this.target.scissorTest = true
      this.target.scissor.set(0, first * tall, across, count * tall)
      this.tracks.visible = false
      renderer.setRenderTarget(this.target)
      renderer.render(this.scene, this.lens)
      this.target.scissorTest = false
      this.tracks.visible = n > 0
      this.fade.visible = false
      this.band = (first + count) % bands
      renderer.setRenderTarget(this.target)
    }
    if (n) renderer.render(this.scene, this.lens)
    renderer.setRenderTarget(before)
    renderer.autoClear = auto
  }
  dispose() { this.target.dispose(); this.geometry.dispose(); for (const m of [this.fade, this.tracks]) (m.material as T.Material).dispose() }
}

export const memoryGLSL = /* glsl */ `
  uniform sampler2D roadMemory;
  vec4 remembered(vec2 q) { return texture(roadMemory, vec2(q.x * ${(.5 / memoryHalf).toFixed(6)} + .5, q.y / lap)); }
`
