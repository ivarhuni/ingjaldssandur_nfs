import * as T from 'three'
import { wholeFloats } from './light-formats'
import { forMap, linkAhead } from './link-ahead'
import { trodAcross, trodParts, trodTexels } from './meadow-field'

// Where wheels have pressed the grass down. A map that wraps round the valley
// every hundred and twenty-eight metres keeps, for each quarter of a metre,
// when a wheel last went over it, which way it went and how hard it pressed.
// The blades read it and straighten again by themselves as time goes by, so
// nothing has to be faded and a car that has driven off costs nothing. For the
// tracks of wheels time also passes with every metre that is driven and with
// every degree that a car turns, so that nobody sees his own track closed to a
// ring, however tight the bend.
//
// Of the sixteen squares of the map each belongs to one place in the valley at
// a time. Whoever drives into a square that belongs to another place wipes it.

const span = trodAcross / trodParts, part = trodTexels / trodParts
const most = 144
export type Wheels = { x: number, z: number, /** right of the car, level */ rx: number, rz: number, /** middle of a rear wheel from the middle of the car */ track: number, /** breadth of the mark */ width: number, /** half the breadth of what brushes over the grass between them */ body?: number }
const patch = [0, 1, 2, 2, 1, 3]
type Edge = { x: number, z: number, rx: number, rz: number }
/** A car's last mark, and where it stood and looked in the last picture. slack: how far it has turned to one side of late. off: it stood on a road or flew in the last picture. */
type Mark = Edge & { seen: Edge, slack: number, off: boolean }

/** How hard the belly of a car presses, next to its wheels. */
export const brushed = .55
/** How hard feet press, and the seconds until the last blade under them stands again. Between the belly and the wheels: the blades know by it who it was (meadow-field.ts). */
export const footed = .68, footTime = 124
/** Seconds that a metre counts for as long as it takes less time than that: forty metres behind the car the grass is half up, at sixty it stands. */
export const rolledTime = .62
/** Degrees to either side of its way that a car may swing at no cost, and the seconds that every further degree counts: when it has turned about three hundred, what it began with stands again. */
const swing = 20, turnedTime = 40 / 270
/** Metres between two pictures that are no drive: somebody has put the car there. */
const jump = 12

export class Trodden {
  readonly owners = Array.from({ length: trodParts * trodParts }, () => new T.Vector2(1e6, 1e6))
  readonly target = new T.WebGLRenderTarget(trodTexels, trodTexels, { type: T.FloatType, format: T.RGBAFormat, internalFormat: 'RGBA32F',
    minFilter: T.NearestFilter, magFilter: T.NearestFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: false, depthBuffer: false })
  /** Seconds this meadow has been driven in. */
  now = 100
  /** The same for the tracks of wheels, which also count metres. */
  rolled = 100
  private metres = 0
  private degrees = 0
  /** When a wheel last pressed something down, and when a foot did. */
  last = -1e6
  foot = -1e6
  /** Whether anything still lies. */
  get lies() { return this.rolled - this.last < 41 || this.now - this.foot < footTime }
  /** Marks waiting for the next picture. */
  count = 0
  private linked = false
  private readonly wheels = new Map<object, Mark>()
  private readonly corners = new Float32Array(most * 6 * 4)
  private readonly scene = new T.Scene()
  private readonly camera = new T.Camera()
  private readonly geometry = new T.BufferGeometry()
  private readonly material = new T.ShaderMaterial({ name: 'Meadow · wheel tracks', depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide,
    uniforms: { square: { value: new T.Vector2() }, when: { value: new T.Vector2() } },
    vertexShader: `attribute vec4 mark; varying vec2 way; uniform vec2 square;
      void main() { vec2 at = (mark.xy - square) * ${(1 / span).toFixed(6)}; gl_Position = vec4(at * 2. - 1.,0.,1.); way = mark.zw; }`,
    fragmentShader: `varying vec2 way; uniform vec2 when;
      void main() { float power = length(way); gl_FragColor = vec4(power > .6 && power < .75 ? when.y : when.x,way / max(.001,power),power); }` })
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

  /** Time goes by, and with it what the quickest car has driven since the last picture, or how far one has turned. */
  pass(dt: number) {
    this.now += dt
    this.rolled += dt > 0 ? Math.max(dt, this.metres * rolledTime, this.degrees * turnedTime) : dt
    this.metres = this.degrees = 0
  }
  /** A pair of wheels rolled on to here. Call it in every picture, also where the wheels lay nothing over: on a road and in the air they are only watched, so that what they do there is neither drawn nor counted when they come back. */
  roll(car: object, { x, z, rx, rz, track, width, body = 0 }: Wheels, lays = true) {
    const from = this.wheels.get(car)
    if (!from) { this.wheels.set(car, { x, z, rx, rz, seen: { x, z, rx, rz }, slack: 0, off: !lays }); return }
    // The clock counts what lies between two pictures. A mark is drawn less often, and its length would count again what the pictures before it have counted.
    const { seen } = from, moved = Math.hypot(x - seen.x, z - seen.z)
    if (moved < jump) {
      from.slack += Math.atan2(seen.rx * rz - seen.rz * rx, seen.rx * rx + seen.rz * rz) * 180 / Math.PI
      if (lays) {
        this.metres = Math.max(this.metres, moved)
        this.degrees = Math.max(this.degrees, Math.abs(from.slack) - swing)
      }
      from.slack = Math.max(-swing, Math.min(swing, from.slack))
    } else from.slack = 0
    Object.assign(seen, { x, z, rx, rz })
    // A new strip begins where the wheels come back to the grass.
    if (!lays || from.off) { Object.assign(from, { x, z, rx, rz, off: !lays }); return }
    const way = Math.hypot(x - from.x, z - from.z)
    // Half a texel is too little to draw.
    if (way < .12) return
    // The belly first: what it brushes over gets up again soon. The wheels go over that.
    if (way < jump) for (const side of [...body ? [2] : [], ...track > .05 ? [-1, 1] : [0]]) {
      if (side === 2) this.strip(from, seen, -body, body, brushed)
      else this.strip(from, seen, side * track - width / 2, side * track + width / 2, .92)
    }
    Object.assign(from, { x, z, rx, rz })
  }
  /** Nobody sees this car now. Where it turns up again it begins anew. */
  leave(car: object) { this.wheels.delete(car) }
  /** Something else lays the grass over like a wheel, from here along dx, dz: the wind of a rotor. It draws and does not drive, so no track gets up any sooner for it. */
  stroke(x: number, z: number, dx: number, dz: number, width: number) {
    const way = Math.hypot(dx, dz) || 1, rx = -dz / way, rz = dx / way
    this.strip({ x, z, rx, rz }, { x: x + dx, z: z + dz, rx, rz }, -width / 2, width / 2, .92)
  }
  /** One piece for the next picture, from a to b metres right of the middle. */
  private strip(from: Edge, to: Edge, a: number, b: number, power: number) {
    if (this.count === most) return
    const dx = to.x - from.x, dz = to.z - from.z, way = Math.hypot(dx, dz) || 1, px = dx / way * power, pz = dz / way * power
    const corner = [[from, a], [from, b], [to, a], [to, b]] as const
    for (const [k, c] of patch.entries()) {
      const [end, aside] = corner[c]
      this.corners.set([end.x + end.rx * aside, end.z + end.rz * aside, px, pz], (this.count * 6 + k) * 4)
    }
    this.count++
    this.last = this.rolled
  }

  /** Feet of animals: one patch of the meadow, half its breadth to every side, laid over along dx, dz. It stands up again within two minutes. */
  press(x: number, z: number, dx: number, dz: number, half: number, power = 1) {
    if (this.count === most) return
    const way = Math.hypot(dx, dz) || 1, ux = dx / way, uz = dz / way, hard = .62 + (footed - .62) * Math.min(1, power), px = ux * hard, pz = uz * hard
    for (const [k, c] of patch.entries()) {
      const a = half * (c & 1 ? 1 : -1), b = half * (c & 2 ? 1 : -1)
      this.corners.set([x + ux * a - uz * b, z + uz * a + ux * b, px, pz], (this.count * 6 + k) * 4)
    }
    this.count++
    this.foot = this.now
  }

  link(renderer: T.WebGLRenderer) { if (wholeFloats()) forMap(renderer, () => { linkAhead(renderer, this.scene, this.camera) }) }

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
    this.material.uniforms.when.value.set(this.rolled, this.now)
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
    this.last = this.foot = -1e6
  }

  dispose() {
    this.target.dispose()
    this.geometry.dispose()
    this.material.dispose()
  }
}
