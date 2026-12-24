import * as T from 'three'
import { activeGraphics } from './graphics'
import { beamGLSL, lampKinds, lampMap, lampNumber, setLamp } from './lamp-light'
import { halves } from './light-formats'
import type { Vehicle } from './types'
import { lampLight, lensCentre } from './vehicle-light'

// All lamps but the player's own pair, drawn from above into one small map
// round the lens. Every headlamp, tail lamp, flame and festival bulb is one
// square laid on the ground, added to the others. What reads the map
// (lamp-light.ts) learns how much light arrives at a place, from which side and
// up to what height, for the price of two lookups. One draw call, 48 lamps or 4.

const texels = 512
/** Metres the map covers. A lens sees further, but only points of light there. */
export const fieldSize = 152
/** What lies behind the lens still lights what is before it. */
const behind = 22
const room = 180

const vertexShader = /* glsl */`
  // place and reach; light and the height of the lamp above its road;
  // ahead (east, south), half the distance between the pair, what it is.
  attribute vec4 spot, tone, sort;
  // Two vehicles in the way: middle (east, south), half length and half width.
  attribute vec4 first, second;
  uniform vec4 field;
  varying vec2 at;
  flat varying vec4 vSpot, vTone, vSort, vFirst, vSecond;
  flat varying float side;
  void main() {
    vSpot = spot; vTone = tone; vSort = sort; vFirst = first; vSecond = second;
    vec2 ahead = sort.xy, right = vec2(-ahead.y,ahead.x);
    if (sort.w < 9.) {
      // A beam: from the lamps to where it fades, wider with every metre.
      float run = mix(-.6,spot.w,position.y * .5 + .5);
      at = spot.xz + ahead * run + right * position.x * (2.6 + .78 * max(0.,run));
    } else at = spot.xz + position.xy * spot.w;
    // The left half keeps the light, the right half where it comes from.
    side = float(gl_InstanceID % 2);
    vec2 q = (at - field.xy) * field.z;
    gl_Position = vec4(q.x + side - 1.,q.y * 2. - 1.,0.,1.);
  }
`
const fragmentShader = /* glsl */`
  uniform vec4 field;
  varying vec2 at;
  flat varying vec4 vSpot, vTone, vSort, vFirst, vSecond;
  flat varying float side;
  ${beamGLSL}
  // The shadow a body throws along the road, from one lamp.
  float behindBody(vec4 body, vec2 lamp, vec2 ahead) {
    if (body.z <= 0.) return 1.;
    vec2 to = at - lamp, mid = body.xy - lamp;
    float run = dot(to,ahead), z = dot(mid,ahead);
    if (run < z) return 1.;
    vec2 right = vec2(-ahead.y,ahead.x);
    float k = z / run, x = abs(dot(to,right) * k - dot(mid,right));
    float soft = .10 + .25 * (1. - k);
    return 1. - (1. - smoothstep(body.w - soft,body.w + soft,x)) * smoothstep(z + body.z * .4,z + body.z,run);
  }
  void main() {
    vec2 q = (at - field.xy) * field.z;
    if (min(q.x,q.y) < 0. || max(q.x,q.y) > 1.) discard;
    vec2 ahead = vSort.xy, right = vec2(-ahead.y,ahead.x), to = at - vSpot.xz;
    float power, rises;
    if (vSort.w < 9.) {
      float run = dot(to,ahead), across = dot(to,right);
      // The road and the first hand above it, where the beam is at its best.
      vec3 v = vec3(across,.10 - vTone.w,run);
      float left = lampThrow(v + vec3(vSort.z,0.,0.),vSort.w,1.,0.), other = lampThrow(v - vec3(vSort.z,0.,0.),vSort.w,1.,0.);
      vec2 l = vSpot.xz - right * vSort.z, r = vSpot.xz + right * vSort.z;
      left *= behindBody(vFirst,l,ahead) * behindBody(vSecond,l,ahead);
      other *= behindBody(vFirst,r,ahead) * behindBody(vSecond,r,ahead);
      power = left + other;
      power = power * 760. * (1. - smoothstep(.72,1.,run / vSpot.w));
      power /= 1. + power * .05;
      rises = .35 + .03 * max(0.,run);
    } else if (vSort.w < 10.) {
      // Tail lamps: a red pool on the road behind, a car's length and a half.
      // It starts under the bumper and is gone before the next car.
      float run = dot(to,ahead) + .5, across = abs(dot(to,right)) - vSort.z * .6;
      float d = length(vec2(max(0.,across) * 1.55,max(0.,run))) / vSpot.w;
      power = smoothstep(-.7,.7,run) * (1. - d) * (1. - d) * step(d,1.) * 1.5 / (1. + 16. * d * d);
      rises = 1.1;
    } else {
      // A flame, a bulb, a blast: light to all sides.
      float d = min(1.,length(vec3(to.x,vTone.w * .7,to.y)) / vSpot.w);
      power = (1. - d * d) * (1. - d * d) / (1. + 14. * d * d);
      rises = vSpot.w * .7;
    }
    vec3 light = vTone.rgb * power;
    float weight = dot(light,vec3(.3,.5,.2));
    gl_FragColor = side < .5 ? vec4(light,weight * rises) : vec4(-to * weight,(vSpot.y - field.w) * weight,weight);
  }
`

export type Glow = { x: number, y: number, z: number, reach: number, colour: T.ColorRepresentation, power: number }

const eye = new T.Vector3(), look = new T.Vector3(), place = new T.Vector3(), way = new T.Vector3(), tint = new T.Color()
type Body = { x: number, z: number, long: number, wide: number }

export class LampField {
  private target?: T.WebGLRenderTarget
  private readonly spots = new Float32Array(4 * room)
  private readonly tones = new Float32Array(4 * room)
  private readonly sorts = new Float32Array(4 * room)
  private readonly firsts = new Float32Array(4 * room)
  private readonly seconds = new Float32Array(4 * room)
  private readonly geometry = new T.InstancedBufferGeometry()
  private readonly corners: T.InstancedBufferAttribute[]
  private readonly frame = { value: new T.Vector4() }
  private readonly scene = new T.Scene()
  private readonly camera = new T.Camera()
  private count = 0
  /** Lights that last for this frame only. */
  private readonly brief: number[] = []
  private fixed: readonly Glow[] = []

  constructor() {
    this.geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    this.geometry.setIndex([0, 1, 2, 0, 2, 3])
    this.corners = Object.entries({ spot: this.spots, tone: this.tones, sort: this.sorts, first: this.firsts, second: this.seconds }).map(([name, array]) => {
      // Each lamp is drawn twice, once for either half.
      const attribute = new T.InstancedBufferAttribute(array, 4, false, 2).setUsage(T.DynamicDrawUsage)
      this.geometry.setAttribute(name, attribute)
      return attribute
    })
    const material = new T.ShaderMaterial({ name: 'Lamps from above', vertexShader, fragmentShader, uniforms: { field: this.frame },
      side: T.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor })
    const mesh = new T.Mesh(this.geometry, material)
    mesh.frustumCulled = false
    this.scene.add(mesh)
    this.scene.matrixWorldAutoUpdate = false
  }

  /** The map, or nothing where the driver or the setting has no room for it. The spot lights carry it, so ask when a valley is built. */
  get texture(): T.Texture | null {
    if (!halves || activeGraphics().shader === 'low') return null
    const target = this.target ??= new T.WebGLRenderTarget(2 * texels, texels, { type: T.HalfFloatType, format: T.RGBAFormat,
      internalFormat: 'RGBA16F', minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false })
    target.texture.name = 'Lamps from above'
    return target.texture
  }

  /** A mission in the dark that has lamps says so before it asks for its world. The next field then has them; whoever says nothing pays nothing. */
  wanted = false
  /** Lamps that stand in the valley. */
  furnish(fixed: readonly Glow[]) { this.fixed = fixed }
  /** Lamps that a race brings along. They go with the valley's when it is left. */
  hang(more: readonly Glow[]) { this.fixed = [...this.fixed, ...more] }
  /** Light for the frame that is being made, on road, land and cars: a blast, a boost, sparks. */
  add(x: number, y: number, z: number, reach: number, colour: T.ColorRepresentation, power: number) {
    if (power <= 0 || !this.target || this.brief.length >= 64 * 8) return
    tint.set(colour)
    this.brief.push(x, y, z, reach, tint.r * power, tint.g * power, tint.b * power, 1)
  }
  /** A new frame. Both lenses of a split screen see the same lights. */
  clear() { this.brief.length = 0 }

  private put(x: number, y: number, z: number, reach: number, r: number, g: number, b: number, above: number, fx = 0, fz = 1, half = 0, kind = 10) {
    if (this.count >= room) return -1
    const i = 4 * this.count
    this.spots.set([x, y, z, reach], i)
    this.tones.set([r, g, b, above], i)
    this.sorts.set([fx, fz, half, kind], i)
    this.firsts.fill(0, i, i + 4)
    this.seconds.fill(0, i, i + 4)
    return this.count++
  }
  private near(x: number, z: number, reach: number) {
    const { x: left, y: top } = this.frame.value
    return x + reach > left && x - reach < left + fieldSize && z + reach > top && z - reach < top + fieldSize
  }

  /** Before a picture: every lamp round this lens. own is the car whose headlamps the materials work out themselves. */
  prepare(renderer: T.WebGLRenderer, lens: T.Camera, cars: readonly Vehicle[], own?: Vehicle, power = 1) {
    if (!this.target || power <= 0) {
      setLamp(4, 0, 0, 0, 0)
      return
    }
    lens.updateMatrixWorld()
    eye.setFromMatrixPosition(lens.matrixWorld)
    look.set(0, 0, -1).transformDirection(lens.matrixWorld).setY(0)
    if (look.lengthSq() < 1e-4) look.set(0, 0, -1)
    look.normalize()
    // Whole texels, so that a pool does not shimmer while the lens moves.
    const step = fieldSize / texels, ahead = fieldSize / 2 - behind
    const left = Math.round((eye.x + look.x * ahead - fieldSize / 2) / step) * step
    const top = Math.round((eye.z + look.z * ahead - fieldSize / 2) / step) * step
    const base = own ? own.root.position.y : eye.y - 2
    this.frame.value.set(left, top, 1 / fieldSize, base)
    this.count = 0
    const bodies: Body[] = []
    for (const { root, lamps: { front, rear, halfWidth } } of cars) if (root.visible || root === own?.root) {
      way.set(0, 0, 1).applyQuaternion(root.quaternion)
      const mid = (front[2] + rear[2]) / 2
      bodies.push({ x: root.position.x + way.x * mid, z: root.position.z + way.z * mid, long: (rear[2] - front[2]) / 2 + .15, wide: halfWidth })
    }
    for (const car of cars) {
      if (!car.root.visible && car !== own) continue
      const { root, lamps } = car, { front, rear, exhaust, emission, kind = 'led' } = lamps
      if (!this.near(root.position.x, root.position.z, 46)) continue
      way.set(0, 0, -1).applyQuaternion(lamps.frame.quaternion).applyQuaternion(root.quaternion).setY(0).normalize()
      if (car !== own) {
        lensCentre(place, car, front)
        tint.setHex(lampLight[kind]).multiplyScalar(.27 * power)
        const n = this.put(place.x, place.y, place.z, kind === 'work' ? 36 : 44, tint.r, tint.g, tint.b, Math.max(.3, place.y - root.position.y), way.x, way.z, front[0], lampKinds[kind])
        if (n >= 0) this.block(n, bodies)
      }
      lensCentre(place, car, rear)
      // The brake is seen in the lamp itself: on the road it stays a breath of red, never a patch.
      const red = (.6 + .8 * emission.x) * power
      this.put(place.x, place.y, place.z, 6.4, red, red * .022, red * .012, 0, -way.x, -way.z, rear[0], 9)
      if (lamps.sill !== undefined) {
        tint.set(lamps.sill).multiplyScalar(1.5 * power / Math.max(.2, tint.r, tint.g, tint.b))
        this.put(root.position.x, root.position.y + .25, root.position.z, 3.7, tint.r, tint.g, tint.b, .3)
      }
      if (emission.z + emission.w > .02) {
        lensCentre(place, car, exhaust)
        const blue = 9 * emission.z * power, fire = 9 * emission.w * power
        this.put(place.x - way.x * .5, place.y, place.z - way.z * .5, 7.5, blue * .22 + fire * 1.1, blue * .42 + fire * .42, blue + fire * .06, .4)
      }
    }
    for (const { x, y, z, reach, colour, power: strong } of this.fixed) if (this.near(x, z, reach)) {
      tint.set(colour).multiplyScalar(strong * power)
      this.put(x, y, z, reach, tint.r, tint.g, tint.b, 2.4)
    }
    for (let i = 0; i < this.brief.length; i += 8) {
      const [x, y, z, reach, r, g, b, above] = this.brief.slice(i, i + 8)
      if (this.near(x, z, reach)) this.put(x, y, z, reach, r, g, b, above)
    }
    for (const attribute of this.corners) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, 4 * this.count)
      attribute.needsUpdate = true
    }
    this.geometry.instanceCount = 2 * this.count
    this.draw(renderer)
    setLamp(4, left, top, 1 / fieldSize, this.count ? 1 : 0)
    setLamp(5, base, lampNumber(5, 1), 0, 150)
    lampMap.value = this.target.texture
  }

  /** The two nearest bodies ahead of a pair of lamps. */
  private block(n: number, bodies: readonly Body[]) {
    const i = 4 * n, x = this.spots[i], z = this.spots[i + 2], fx = this.sorts[i], fz = this.sorts[i + 1]
    let near = Infinity, next = Infinity
    for (const body of bodies) {
      const dx = body.x - x, dz = body.z - z, run = dx * fx + dz * fz
      if (run < body.long || run > 32 || Math.abs(dz * fx - dx * fz) > 1.5 + run * .7 || run >= next) continue
      const row = [body.x, body.z, body.long, body.wide]
      if (run < near) {
        this.seconds.set(this.firsts.subarray(i, i + 4), i)
        this.firsts.set(row, i)
        next = near
        near = run
      } else {
        this.seconds.set(row, i)
        next = run
      }
    }
  }

  private draw(renderer: T.WebGLRenderer) {
    const before = renderer.getRenderTarget(), clear = renderer.autoClear, shadows = renderer.shadowMap
    const auto = shadows.autoUpdate, due = shadows.needsUpdate, alpha = renderer.getClearAlpha(), colour = renderer.getClearColor(tint).getHex()
    shadows.autoUpdate = shadows.needsUpdate = false
    renderer.autoClear = true
    renderer.setClearColor(0x000000, 0)
    try {
      renderer.setRenderTarget(this.target!)
      renderer.render(this.scene, this.camera)
    } finally {
      renderer.setRenderTarget(before)
      renderer.setClearColor(colour, alpha)
      renderer.autoClear = clear
      shadows.autoUpdate = auto
      shadows.needsUpdate = due
    }
  }

  dispose() {
    this.target?.dispose()
    this.target = undefined
    this.geometry.dispose()
    lampMap.value = null
  }
}

/** One for the game, as the spot lights are. */
export const lampField = new LampField()
