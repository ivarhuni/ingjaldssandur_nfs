import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CastFigure, neutral } from './cast-figure'
import { castMaterial } from './cast-kit'
import { fastNormals } from './fast-normals'
import type { FieldContext } from './field'

// The bus of the valley: short, round-nosed, sunshine yellow over cream, and always
// a little late. It has a horn, a folding door and a driver who waves.

const inside = () => busSize.floor + .02
const paint = 0xf2b21c, cream = 0xf4ecd8, dark = 0x1a1d22
export const busSize = { long: 8.2, wide: 2.36, high: 2.75, floor: .74 } as const

/** A box with all its edges rolled over, the way a coachbuilder does it. */
function shell(long: number, high: number, wide: number, r: number, nose = 0) {
  const g = new T.BoxGeometry(wide, high, long, 10, 10, 26), p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const cx = T.MathUtils.clamp(x, -wide / 2 + r, wide / 2 - r), cy = T.MathUtils.clamp(y, -high / 2 + r * .4, high / 2 - r), cz = T.MathUtils.clamp(z, -long / 2 + r, long / 2 - r)
    const dx = x - cx, dy = y - cy, dz = z - cz, d = Math.hypot(dx, dy, dz)
    if (d > 1e-5) { const k = r / Math.max(d, 1e-5), m = Math.min(1, k); x = cx + dx * m; y = cy + dy * m; z = cz + dz * m }
    // The front leans back above the waist.
    if (nose && z < 0) z += nose * Math.max(0, (y / high + .02)) * (-z / (long / 2)) ** 6
    p.setXYZ(i, x, y, z)
  }
  return fastNormals(g)
}
const at = (g: T.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z))
const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => at(new T.BoxGeometry(w, h, d), x, y, z, rx)
function merged(parts: T.BufferGeometry[], material: T.Material, name: string) {
  const mesh = new T.Mesh(mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g)), material)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

export class HerdBus {
  readonly root = new T.Group()
  private readonly wheels: T.Object3D[] = []
  private readonly door = new T.Group()
  private readonly lamps: T.MeshBasicMaterial
  private readonly blink: T.MeshBasicMaterial
  private readonly driver?: CastFigure
  private readonly pose = neutral()
  private roll = 0
  private bob = 0
  private clock = 0
  constructor(ctx: FieldContext) {
    const { root } = this, { long, wide, high, floor } = busSize, body = high - floor
    root.name = 'Sveitarútan'
    const yellow = new T.MeshPhysicalMaterial({ name: 'Bus paint', color: paint, roughness: .34, metalness: .05, clearcoat: .7, clearcoatRoughness: .16 }), pale = new T.MeshStandardMaterial({ name: 'Bus cream', color: cream, roughness: .4 })
    const black = new T.MeshStandardMaterial({ name: 'Bus rubber', color: dark, roughness: .82 }), chrome = new T.MeshStandardMaterial({ name: 'Bus chrome', color: 0xd9dcdf, metalness: 1, roughness: .2 })
    const glass = new T.MeshPhysicalMaterial({ name: 'Bus glass', color: 0x16222a, roughness: .06, metalness: 0, transparent: true, opacity: .46, side: T.DoubleSide, depthWrite: false })
    // Below the waist yellow, above it a cream frame of posts with a roof on them: one can see through, and in.
    const waist = floor + .82, sill = 1.02, roof = high - .17
    const lower = shell(long, .95, wide, .16)
    lower.translate(0, waist - .47, 0)
    root.add(merged([lower], yellow, 'Bus side'))
    const cap = shell(long - .08, .46, wide - .06, .20, .10)
    cap.translate(0, roof - .02, 0)
    const posts: T.BufferGeometry[] = [cap], windows = 6, step = (long - 1.0) / windows
    for (let i = 0; i <= windows; i++) for (const s of [-1, 1]) posts.push(box(.07, sill, .11, s * (wide / 2 - .055), waist + sill / 2 - .06, -long / 2 + .55 + i * step))
    for (const s of [-1, 1]) for (const z of [-long / 2 + .10, long / 2 - .10]) posts.push(box(.11, sill, .11, s * (wide / 2 - .14), waist + sill / 2 - .06, z))
    posts.push(box(wide - .3, .1, .08, 0, waist - .02, long / 2 - .07))
    root.add(merged(posts, pale, 'Bus roof'))
    const panes: T.BufferGeometry[] = []
    for (const s of [-1, 1]) panes.push(at(new T.PlaneGeometry(long - .5, sill - .05), s * (wide / 2 - .045), waist + sill / 2 - .06, 0, 0, Math.PI / 2, 0))
    panes.push(at(new T.PlaneGeometry(wide - .3, sill), 0, waist + sill / 2 - .05, -long / 2 + .10, -.08), at(new T.PlaneGeometry(wide - .3, sill - .1), 0, waist + sill / 2 - .05, long / 2 - .09))
    const pane = merged(panes, glass, 'Bus windows')
    pane.castShadow = false
    pane.renderOrder = 2
    root.add(pane)
    // Floor, seats and a wheel: what one sees inside.
    const seats = [box(wide - .16, .06, long - .3, 0, floor + .06, 0)]
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) if (i < 4 || s < 0) seats.push(box(.82, .12, .42, s * .62, floor + .50, -long / 2 + 2.1 + i * 1.14), box(.82, .66, .10, s * .62, floor + .82, -long / 2 + 2.33 + i * 1.14, .12))
    seats.push(box(.5, .12, .46, .62, floor + .5, -long / 2 + 1.25), box(.5, .75, .10, .62, floor + .86, -long / 2 + 1.5, .1))
    root.add(merged(seats, new T.MeshStandardMaterial({ name: 'Bus seats', color: 0x7a2b2b, roughness: .9 }), 'Bus seats'))
    // Bumpers, grille, wipers, the band along the side and arches.
    const trim = [box(wide + .04, .20, .16, 0, .52, -long / 2 - .03), box(wide + .04, .20, .16, 0, .52, long / 2 + .03), box(1.2, .06, .04, 0, .98, -long / 2 - .015), box(1.2, .06, .04, 0, 1.08, -long / 2 - .015), box(1.2, .06, .04, 0, .88, -long / 2 - .015)]
    for (const s of [-1, 1]) trim.push(box(.025, .05, long - .6, s * (wide / 2 + .004), waist - .03, 0), box(.03, .3, .22, s * (wide / 2 + .2), waist + .55, -long / 2 + .22))
    root.add(merged(trim, chrome, 'Bus chrome'))
    const rubber = [box(wide - .25, .12, long - .9, 0, .52, 0)]
    for (const s of [-1, 1]) { rubber.push(box(.03, .035, .5, s * .5, waist + .1, -long / 2 + .03, -1.2)); for (const z of [-2.55, 2.35]) rubber.push(at(new T.CylinderGeometry(.56, .56, .05, 24, 1, false, 0, Math.PI), s * (wide / 2 - .012), .50, z, 0, 0, Math.PI / 2)) }
    root.add(merged(rubber, black, 'Bus rubber'))
    const tyre = new T.TorusGeometry(.36, .13, 12, 28).rotateY(Math.PI / 2), hub = new T.CylinderGeometry(.25, .25, .2, 20).rotateZ(Math.PI / 2)
    for (const s of [-1, 1]) for (const z of [-2.55, 2.35]) {
      const wheel = new T.Group()
      wheel.position.set(s * (wide / 2 - .20), .48, z)
      wheel.add(merged([tyre.clone()], black, 'Bus tyre'), merged([hub.clone(), ...Array.from({ length: 5 }, (_, i) => at(new T.CylinderGeometry(.035, .035, .24, 8), 0, .13 * Math.cos(i * 1.257), .13 * Math.sin(i * 1.257), 0, 0, Math.PI / 2))], pale, 'Bus hub'))
      root.add(wheel)
      this.wheels.push(wheel)
    }
    this.lamps = new T.MeshBasicMaterial({ name: 'Bus lamps', color: new T.Color(2.6, 2.3, 1.7) })
    root.add(merged([-1, 1].map(s => at(new T.SphereGeometry(.13, 16, 10).scale(1, 1, .4), s * .84, .96, -long / 2 - .01)), this.lamps, 'Bus lamps'))
    this.blink = new T.MeshBasicMaterial({ name: 'Bus blinkers', color: 0x5a2c06 })
    root.add(merged([-1, 1].flatMap(s => [at(new T.SphereGeometry(.07, 10, 8).scale(1, 1, .5), s * 1.05, .96, -long / 2 + .02), at(new T.SphereGeometry(.07, 10, 8).scale(1, 1, .5), s * .95, 1.0, long / 2 + .02)]), this.blink, 'Bus blinkers'))
    // The door folds on the right side.
    this.door.position.set(wide / 2 + .01, floor + .02, -long / 2 + 1.02)
    this.door.add(merged([box(.05, 1.72, .74, 0, .88, .37)], pale, 'Bus door'))
    root.add(this.door)
    if (typeof document !== 'undefined') {
      this.driver = new CastFigure('oskar', castMaterial())
      this.driver.root.scale.setScalar(.92)
      Object.assign(this.pose, { x: .58, z: -long / 2 + 1.3, yaw: Math.PI, seat: { height: .5, reach: .48, drop: .1 } })
      root.add(this.driver.root)
    }
    root.add(sign())
    ctx.prepareCraft?.(root)
    root.visible = true
  }
  /** Where a passenger stands: by the last window, looking out. */
  readonly seat = { x: -.62, y: busSize.floor + .10, z: 2.02 }
  place(x: number, y: number, z: number, yaw: number, pitch: number, speed: number, horn: number, open: number, dt: number) {
    const { root } = this
    this.clock += dt
    this.roll -= speed * dt / .48
    this.bob += ((horn > 3 ? .05 : 0) - this.bob) * Math.min(1, dt * 14)
    root.position.set(x, y + this.bob + (speed > 1 ? .012 * Math.sin(this.clock * 17) : .004 * Math.sin(this.clock * 40)), z)
    root.rotation.set(pitch, -yaw, speed > 1 ? .008 * Math.sin(this.clock * 9) : 0, 'YXZ')
    for (const w of this.wheels) w.rotation.x = this.roll
    this.door.rotation.y = -open * 1.45
    this.blink.color.setHex(speed < 1 && this.clock % .8 < .42 ? 0xff8a12 : 0x5a2c06)
    const { driver, pose } = this
    if (driver) {
      // Two hands on the wheel; one of them goes to the horn, and later up to greet.
      const beat = this.clock, wave = open > .5 ? 1 : 0
      pose.lean = .1 + (horn > 2.9 ? .12 : 0)
      pose.look.yaw = wave ? -.7 : .12 * Math.sin(beat * .7)
      pose.arms.L.hand.set(.12, wave ? .55 + .10 * Math.sin(beat * 9) : -.22, wave ? .35 : .72)
      pose.arms.R.hand.set(.02, -.2, horn > 2.9 ? .82 : .70)
      pose.mouth = wave ? 'smile' : horn > 2.6 ? 'open' : 'rest'
      pose.voice = horn > 2.6 ? .7 : 0
      driver.pose(pose, inside)
    }
  }
}
/** Its plate over the windscreen, with a sheep on it instead of a number. */
function sign() {
  const g = new T.PlaneGeometry(1.3, .26)
  if (typeof document === 'undefined') return new T.Group()
  const canvas = document.createElement('canvas')
  canvas.width = 320; canvas.height = 64
  const c = canvas.getContext('2d')!
  c.fillStyle = '#14181d'; c.fillRect(0, 0, 320, 64)
  c.fillStyle = '#ffd45a'; c.font = '700 40px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillText('SVEITIN', 160, 35)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ name: 'Bus sign', map, color: new T.Color(1.4, 1.4, 1.4) }))
  mesh.name = 'Bus sign'
  mesh.position.set(0, busSize.high - .23, -busSize.long / 2 - .015)
  mesh.rotation.y = Math.PI
  return mesh
}
