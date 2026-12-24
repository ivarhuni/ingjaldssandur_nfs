import * as T from 'three'
import { wholeFloats } from './light-formats'
import { trodAcross, trodParts, trodTexels } from './meadow-field'

// Where wheels have pressed the grass down. A map that wraps round the valley
// every hundred and twenty-eight metres keeps, for each quarter of a metre,
// when a wheel last went over it, which way it went and how hard it pressed.
// The blades read it and straighten again by themselves as time goes by, so
// nothing has to be faded and a car that has driven off costs nothing.
//
// Of the sixteen squares of the map each belongs to one place in the valley at
// a time. Whoever drives into a square that belongs to another place wipes it.

const span = trodAcross / trodParts, part = trodTexels / trodParts
const most = 144
export type Wheels = { x: number, z: number, /** right of the car, level */ rx: number, rz: number, /** middle of a rear wheel from the middle of the car */ track: number, /** breadth of the mark */ width: number, /** half the breadth of what brushes over the grass between them */ body?: number }
type Mark = { x: number, z: number, rx: number, rz: number }

/** How hard the belly of a car presses, next to its wheels. */
export const brushed = .55

export class Trodden {
  readonly owners = Array.from({ length: trodParts * trodParts }, () => new T.Vector2(1e6, 1e6))
  readonly target = new T.WebGLRenderTarget(trodTexels, trodTexels, { type: T.FloatType, format: T.RGBAFormat, internalFormat: 'RGBA32F',
    minFilter: T.NearestFilter, magFilter: T.NearestFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: false, depthBuffer: false })
  /** Seconds this meadow has been driven in. */
  now = 100
  /** When a wheel last pressed something down. */
  last = -1e6
  /** Marks waiting for the next picture. */
  count = 0
  private linked = false
  private readonly wheels = new Map<object, Mark>()
  private readonly corners = new Float32Array(most * 6 * 4)
  private readonly scene = new T.Scene()
  private readonly camera = new T.Camera()
  private readonly geometry = new T.BufferGeometry()
  private readonly material = new T.ShaderMaterial({ name: 'Meadow · wheel tracks', depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide,
    uniforms: { square: { value: new T.Vector2() }, when: { value: 0 } },
    vertexShader: `attribute vec4 mark; varying vec2 way; uniform vec2 square;
      void main() { vec2 at = (mark.xy - square) * ${(1 / span).toFixed(6)}; gl_Position = vec4(at * 2. - 1.,0.,1.); way = mark.zw; }`,
    fragmentShader: `varying vec2 way; uniform float when;
      void main() { float power = length(way); gl_FragColor = vec4(when,way / max(.001,power),power); }` })
  private readonly mark = new T.BufferAttribute(this.corners, 4).setUsage(T.DynamicDrawUsage)

  constructor() {
    this.target.texture.name = 'Meadow · wheel tracks'
    this.geometry.setAttribute('mark', this.mark)
    this.geometry.setAttribute('position', this.mark)
    const mesh = new T.Mesh(this.geometry, this.material)
    mesh.frustumCulled = false
    this.scene.add(mesh)
    this.scene.matrixWorldAutoUpdate = false
  }

  /** A pair of wheels rolled on to here. */
  roll(car: object, { x, z, rx, rz, track, width, body = 0 }: Wheels) {
    const from = this.wheels.get(car), dx = x - (from?.x ?? x), dz = z - (from?.z ?? z), way = Math.hypot(dx, dz)
    // Half a texel is too little to draw, and a jump is not a drive.
    if (from && way < .12) return
    // The belly first: what it brushes over gets up again soon. The wheels go over that.
    if (from && way < 12) for (const side of [...body ? [2] : [], ...track > .05 ? [-1, 1] : [0]]) {
      if (this.count === most) break
      const belly = side === 2, power = belly ? brushed : .92
      const px = dx / way * power, pz = dz / way * power, a = belly ? -body : side * track - width / 2, b = belly ? body : side * track + width / 2
      const corner = [[from.x + from.rx * a, from.z + from.rz * a], [from.x + from.rx * b, from.z + from.rz * b], [x + rx * a, z + rz * a], [x + rx * b, z + rz * b]]
      for (const [k, c] of [0, 1, 2, 2, 1, 3].entries()) this.corners.set([corner[c][0], corner[c][1], px, pz], (this.count * 6 + k) * 4)
      this.count++
      this.last = this.now
    }
    if (from) Object.assign(from, { x, z, rx, rz })
    else this.wheels.set(car, { x, z, rx, rz })
  }

  /** Before a picture: put the waiting marks into the map. The first one links the program too, long before a wheel leaves the road. */
  draw(renderer: T.WebGLRenderer) {
    // A driver without 32-bit floats keeps its grass standing.
    if (!wholeFloats()) this.count = 0
    if (!wholeFloats() || !this.count && this.linked) return
    const { target, corners, count } = this, before = renderer.getRenderTarget(), clear = renderer.autoClear, shadows = renderer.shadowMap, auto = shadows.autoUpdate, due = shadows.needsUpdate
    const alpha = renderer.getClearAlpha(), colour = renderer.getClearColor(new T.Color())
    // The squares that the marks touch, each once.
    const squares = new Map<string, [number, number]>()
    for (let i = 0; i < count * 24; i += 4) {
      const a = Math.floor(corners[i] / span), b = Math.floor(corners[i + 1] / span)
      squares.set(a + ',' + b, [a, b])
    }
    this.mark.clearUpdateRanges()
    this.mark.addUpdateRange(0, count * 24)
    this.mark.needsUpdate = true
    this.geometry.setDrawRange(0, count * 6)
    this.material.uniforms.when.value = this.now
    shadows.autoUpdate = shadows.needsUpdate = false
    renderer.autoClear = false
    renderer.setClearColor(0x000000, 0)
    target.scissorTest = true
    const wrap = (n: number) => ((n % trodParts) + trodParts) % trodParts
    try {
      if (!this.linked) {
        renderer.setRenderTarget(target)
        this.geometry.setDrawRange(0, 0)
        renderer.render(this.scene, this.camera)
        this.geometry.setDrawRange(0, count * 6)
        this.linked = true
      }
      for (const [a, b] of squares.values()) {
        const x = wrap(a), y = wrap(b), owner = this.owners[x + y * trodParts]
        target.viewport.set(x * part, y * part, part, part)
        target.scissor.set(x * part, y * part, part, part)
        renderer.setRenderTarget(target)
        if (owner.x !== a || owner.y !== b) {
          renderer.clear(true, false, false)
          owner.set(a, b)
        }
        this.material.uniforms.square.value.set(a * span, b * span)
        renderer.render(this.scene, this.camera)
      }
    } finally {
      renderer.setRenderTarget(before)
      renderer.autoClear = clear
      renderer.setClearColor(colour, alpha)
      shadows.autoUpdate = auto
      shadows.needsUpdate = due
    }
    this.count = 0
  }

  /** Nobody has driven here. */
  reset() {
    for (const owner of this.owners) owner.set(1e6, 1e6)
    this.wheels.clear()
    this.count = 0
    this.last = -1e6
  }

  dispose() {
    this.target.dispose()
    this.geometry.dispose()
    this.material.dispose()
  }
}
