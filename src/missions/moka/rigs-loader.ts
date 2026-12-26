import * as T from 'three'
import { bolts } from '../../machine-details'
import { Machined, workWheel } from '../../machine-parts'
import type { Rig } from './rigs'
import { black, bright, brighten, cast, clamp, cream, hang, ink, Lenses, many, node, paint, Pattern, sides, smooth, stand, steel, Sway, type Worn } from './rigs-kit'
import { bead, drawn, hood, pane, round, Shell, type Flat } from './rigs-shell'
import type { Who } from './stage'

// The tiny loader: a bean on four fat tyres with a bucket broader than itself, so small that whoever drives it sits on top
// like on a pony. Its two round lamps stand on stalks: when it drives under its own wave they stretch and look out of the heap.
// The blue one hiccups after a turn, the red one wags its bucket when it has emptied it.

const wheel = .225, tyre = .20, track = .345, base = [-.30, .32] as const, body = paint[0]
const hinge = { y: .70, z: .36 }, pin = { y: .17, z: -.60 }, armLong = Math.hypot(pin.y - hinge.y, pin.z - hinge.z), armLow = Math.atan2(pin.y - hinge.y, hinge.z - pin.z)
const bean = new Shell([
  { y: .17, wide: .20, front: -.44, back: .46, nose: .16, tail: .14 },
  { y: .28, wide: .235, front: -.52, back: .52, nose: .20, tail: .17 },
  { y: .44, wide: .24, front: -.54, back: .54, nose: .21, tail: .18 },
  { y: .58, wide: .225, front: -.50, back: .53, nose: .20, tail: .18 },
], .055)
const engine = new Shell([
  { y: .56, wide: .27, front: .19, back: .56, nose: .08, tail: .14 },
  { y: .72, wide: .27, front: .20, back: .565, nose: .08, tail: .15 },
  { y: .82, wide: .245, front: .22, back: .545, nose: .08, tail: .14 },
], .05)

const pattern = new Pattern(root => {
  const g = new Machined(.7)
  g.add(body, bean.mesh(undefined, { rows: 14 }))
  g.add(body, engine.mesh(undefined, { rows: 8 }))
  // Its face: a small mouth of bars under the lamps, and a cream band all round.
  const line = (y: number, from: number, to: number, n: number, lift = 0) => Array.from({ length: n + 1 }, (_, i) => bean.skin(y, from + (to - from) * i / n, lift))
  g.add(black, bean.mesh((x, y, z, s) => z > -.2 ? -1 : -pane(s, y, [0, .385], [.26, .15], .065), { from: .26, to: .5, rows: 12, lift: .003, roof: false }))
  g.add(bright, drawn(round([0, .385], [.26, .15], .065).map(([s, y]) => bean.skin(y, s)), bead(.012, .012, 8), true))
  for (const y of [-.038, 0, .038]) g.add(steel, drawn(line(.385 + y, -.115 + Math.abs(y) * .5, .115 - Math.abs(y) * .5, 6, .004), bead(.012, .008, 6)))
  g.add(cream, drawn(line(.525, -.66, .66, 34), bead(.012, .024, 10)))
  // Behind: slits that breathe, a lid with a handle, a stub of a pipe.
  for (let i = -3; i <= 3; i++) g.box(black, [.022, .13, .02], [i * .05, .70, .560], .004)
  g.pipe(bright, .011, [[-.06, .845, .47], [-.06, .885, .47], [.06, .885, .47], [.06, .845, .47]], 14)
  g.bar(ink, .030, [.19, .80, .44], [.19, .93, .44], 16); g.bar(bright, .023, [.19, .92, .44], [.19, 1.06, .44], 16); g.box(ink, [.055, .008, .055], [.19, 1.075, .455], .002, -.6)
  // A floor for the feet, guards over the tyres like shoulders.
  g.box(ink, [.60, .025, .40], [0, .455, -.10], .01)
  for (let i = -4; i <= 4; i++) g.box(steel, [.52, .008, .012], [0, .470, -.10 + i * .04], .002)
  for (const s of sides) {
    for (const z of base) {
      const over = Array.from({ length: 13 }, (_, i): Flat => { const a = Math.PI * (.06 + .88 * i / 12); return [z - .262 * Math.cos(a), wheel + .262 * Math.sin(a)] })
      g.profile(body, .20, s * track, [...over, ...over.map(([z1, y]): Flat => [z + (z1 - z) * 1.085, wheel + (y - wheel) * 1.085]).reverse()], .006)
    }
    // The post that carries the arm, and two levers by his knees.
    g.profile(body, .05, s * .285, [[.20, .44], [.24, .78], [.44, .78], [.50, .44]], .01)
    g.bar(ink, .036, [s * .25, hinge.y, hinge.z], [s * .43, hinge.y, hinge.z], 18); g.bar(bright, .020, [s * .24, hinge.y, hinge.z], [s * .445, hinge.y, hinge.z], 12)
    g.bar(steel, .009, [s * .15, .46, -.27], [s * .16, .70, -.23], 9); g.oval(black, [.026, .032, .026], [s * .16, .715, -.228])
    g.bar(cast, .055, [s * .20, wheel, base[0]], [s * .30, wheel, base[0]], 16); g.bar(cast, .055, [s * .20, wheel, base[1]], [s * .30, wheel, base[1]], 16)
  }
  // The seat: a pressed pan with a low back, cream, on a spring.
  g.bar(ink, .05, [0, .46, .06], [0, .60, .06], 14)
  g.add(cream, new T.SphereGeometry(1, 26, 14, 0, 2 * Math.PI, Math.PI * .42, Math.PI * .58).scale(.215, .075, .20).translate(0, .665, .05))
  g.add(cream, new T.CapsuleGeometry(.075, .22, 6, 18).rotateZ(Math.PI / 2).scale(1, 1.05, .42).translate(0, .765, .215))
  // The bar over it, as thick as a wrist.
  g.pipe(ink, .027, [[-.30, .56, .30], [-.315, .90, .30], [-.30, 1.10, .30], [-.22, 1.185, .30], [0, 1.195, .30], [.22, 1.185, .30], [.30, 1.10, .30], [.315, .90, .30], [.30, .56, .30]], 34)
  g.finish(root, 'Body')
  const arms = new Machined(.8)
  // Drawn at rest in the loader's own metres and hung from the hinge.
  const at = (z: number, y: number): Flat => [z - hinge.z, y - hinge.y]
  for (const s of sides) {
    arms.profile(body, .062, s * .365, [at(.42, .74), at(.34, .775), at(-.28, .66), at(-.50, .50), at(-.66, .22), at(-.655, .12), at(-.58, .115), at(-.54, .20), at(-.44, .40), at(-.26, .555), at(.36, .635)], .012)
    bolts(arms, [s * .400, .705 - hinge.y, .30 - hinge.z], [s * .400, .60 - hinge.y, -.24 - hinge.z], 3, [s, 0, 0], .012)
    arms.bar(bright, .024, [s * .32, pin.y - hinge.y, pin.z - hinge.z], [s * .41, pin.y - hinge.y, pin.z - hinge.z], 14)
    arms.bar(ink, .030, [s * .365, .60 - hinge.y, -.10 - hinge.z], [s * .365, .42 - hinge.y, -.40 - hinge.z], 14); arms.bar(bright, .017, [s * .365, .42 - hinge.y, -.40 - hinge.z], [s * .365, .33 - hinge.y, -.545 - hinge.z], 12)
  }
  arms.bar(body, .035, [-.36, .36 - hinge.y, -.56 - hinge.z], [.36, .36 - hinge.y, -.56 - hinge.z], 16)
  arms.finish(root, 'Arms')
  // The bucket, round behind like half a barrel, its edge worn bright. Its origin is the pin.
  const b = new Machined(1.2), wide = 1.15, outer: Flat[] = [], inner: Flat[] = []
  for (let i = 0; i <= 12; i++) { const a = -Math.PI * .5 + Math.PI * .98 * i / 12, r = .205; outer.push([-.10 + r * Math.cos(a), .085 + r * Math.sin(a)]); inner.push([-.10 + (r - .022) * Math.cos(a), .085 + (r - .022) * Math.sin(a)]) }
  const shell: Flat[] = [[-.42, -.120], ...outer, [-.15, .300], [-.15, .272], ...inner.reverse(), [-.40, -.098]]
  b.profile(body, wide, 0, shell, .004)
  b.box(steel, [wide + .02, .022, .11], [0, -.110, -.375], .006)
  for (const s of sides) {
    b.profile(body, .026, s * (wide / 2 - .010), [[-.40, -.115], ...outer.reverse().map(([z, y]): Flat => [z, y]).reverse(), [-.17, .290], [-.30, .12]], .006)
    b.box(ink, [.05, .16, .10], [s * .365, .02, .10], .01)
    outer.reverse()
  }
  b.bar(body, .026, [-wide / 2 + .01, .292, -.145], [wide / 2 - .01, .292, -.145], 14)
  for (const x of [-.28, 0, .28]) b.box(body, [.04, .20, .03], [x, .08, .115], .01)
  bolts(b, [-.50, -.096, -.385], [.50, -.096, -.385], 7, [0, 1, 0], .012)
  b.finish(root, 'Bucket')
  const w = new Machined(.9)
  workWheel(w, wheel, tyre, cream, 13)
  w.finish(root, 'Wheel')
  // One lamp on its stalk: the origin is where the stalk comes out of the bonnet.
  const e = new Machined(.4), look = new T.Vector3(0, 0, -1), eye = new T.Vector3(0, .115, -.02)
  e.bar(ink, .022, [0, -.36, .02], [0, .06, .01], 12)
  e.add(body, new T.SphereGeometry(.098, 26, 18, 0, 2 * Math.PI, 0, Math.PI * .62).rotateX(Math.PI / 2).scale(1, 1, .95).translate(0, .115, -.015))
  e.bar(bright, .104, [0, .115, -.028], [0, .115, -.050], 30)
  e.add(body, hood(eye, look, .112, -.02, .105, .010))
  e.finish(root, 'Lamp')
}, ['Wheel', 'Lamp', 'Bucket'], parts => {
  // So small that all of it would count as low: its paint is dirty to the knee, not to the lamps.
  const a = parts.get('Body')!.attributes.above; for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) * 2.6)
  for (const [name, high] of [['Lamp', 2], ['Arms', 2], ['Bucket', 1.05]] as const) parts.get(name)!.attributes.above.array.fill(high)
  for (const g of parts.values()) brighten(g, .25)
}, .95)

export class LittleLoader implements Rig {
  readonly root = new T.Group()
  /** Everything over the wheels. */
  readonly body: T.Group
  readonly seat = new T.Object3D()
  /** The bucket itself: hang on it what lies in it. Its floor is .10 m under its origin, its edge .42 m ahead. */
  readonly scoop: T.Group
  /** The middle of the bucket's edge, in the loader's own metres; it goes with the bucket. */
  readonly edge = new T.Vector3(0, .05, -1.02)
  /** The two lamps, where they are now. */
  readonly eyes: readonly [T.Group, T.Group]
  readonly smoke: T.Object3D

  private readonly worn: Worn
  private readonly arms: T.Group
  private readonly wheels: T.InstancedMesh
  private readonly lenses: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = []
  private readonly beacon?: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  private readonly sink = new Sway(0, 24, .22, -.07, .30)
  private readonly nod = new Sway(0, 17, .20, -.35, 1.2)
  private readonly lean = new Sway(0, 16, .20, -.22, .22)
  private readonly flat = new Sway(0, 34, .3, -.4, 1)
  private readonly high = new Sway(0, 13, .62)
  private readonly pour = new Sway(0, 15, .55)
  private readonly look = new Sway(0, 15, .30, 0, 1.4)
  private readonly rolled: [number, number] = [0, 0]
  private readonly q = new T.Quaternion()
  private readonly v = new T.Vector3()
  private lift = 0
  private emptied = 0
  private full = false
  private peeks = 0
  private strains = 0
  private raised = 0
  private yaw?: number
  private time = 0
  private wag = 9
  private hop = 9
  private was = 0

  constructor(readonly who: Who) {
    const { root } = this, worn = this.worn = pattern.take(who), { coat } = worn
    root.name = who ? 'Moka · red loader' : 'Moka · blue loader'
    const top = this.body = node(root, 'Over the wheels')
    hang(top, 'Body', worn.wear('Body'), coat)
    this.arms = node(top, 'Arms', 0, hinge.y, hinge.z)
    hang(this.arms, 'Arms', worn.wear('Arms'), coat)
    this.scoop = node(top, 'Bucket', 0, pin.y, pin.z)
    hang(this.scoop, 'Bucket', worn.wear('Bucket'), coat)
    this.wheels = many(root, 'Wheels', worn.wear('Wheel'), coat, 4, 1.2)
    const shape = worn.wear('Lamp')
    this.eyes = sides.map(s => {
      const eye = node(top, 'Lamp', s * .125, .60, -.33); eye.rotation.y = -s * .10
      hang(eye, 'Lamp', shape, coat)
      const lens = new Lenses(); lens.add(new T.Vector3(0, .115, -.051), new T.Vector3(0, 0, -1), .086, 0xfff3d2, 0xe2b766, .32)
      this.lenses.push(lens.finish(eye, 'Lens'))
      return eye
    }) as unknown as readonly [T.Group, T.Group]
    if (who) {
      const g = new T.LatheGeometry([[.052, 0], [.052, .045], [.040, .078], [0, .092]].map(([r, y]) => new T.Vector2(r, y)), 20)
      this.beacon = hang(top, 'Beacon', g, new T.MeshBasicMaterial({ color: 0xffa21a }), false); this.beacon.position.set(0, 1.215, .30)
    }
    this.seat.name = 'Seat'; this.seat.position.set(0, .69, .06); top.add(this.seat)
    this.smoke = node(top, 'Exhaust', .19, 1.10, .46)
    this.update(0, 0, 0)
  }
  /** lift 0 on the floor to 1 over the roll bar, tip 0 level to 1 emptied. */
  bucket(lift: number, tip: number) { this.lift = clamp(lift); this.emptied = clamp(tip) }
  /** It turned on the spot and stands: one hiccup, a little hop of its rear wheels. */
  hiccup() { this.hop = 0; this.nod.v -= this.who ? .9 : 3.4; this.sink.v += this.who ? .25 : .9 }
  /** A push downwards, metres a second. */
  bump(down: number) { this.sink.v -= down; this.flat.v += down * 9; for (const e of [this.look]) e.v += down * 1.4; this.lean.v += down * (this.was % 2 ? 1 : -1); this.was++ }
  /** The lamps stretch on their stalks, 0 to 1, .34 m up: for when it drives inside its own heap. */
  peek(amount: number) { this.peeks = clamp(amount) }
  /** It pushes against something that does not move: the rear wheels spin, the nose lifts, all of it shivers. 0 to 1. */
  strain(amount: number) { this.strains = clamp(amount) }
  /** It rears up on its hind wheels like a pony, 0 to 1. */
  rear(amount: number) { this.raised = clamp(amount) }

  update(dt: number, metres: number, _steer: number) {
    const { root, sink, nod, lean, flat, high, pour, look, v } = this
    this.time += dt
    // Turning on the spot rolls one side ahead and the other back.
    v.set(0, 0, -1).applyQuaternion(root.getWorldQuaternion(this.q))
    const yaw = Math.atan2(-v.x, -v.z), turned = this.yaw === undefined ? 0 : Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)); this.yaw = yaw
    this.rolled[0] += metres - turned * track; this.rolled[1] += metres + turned * track
    if (dt > 0) {
      const rate = turned / dt, speed = metres / dt, t = this.time, idle = .0011 * Math.sin(t * 71), s = this.strains
      this.hop += dt; this.wag += dt
      const jump = this.who ? 0 : .055 * Math.max(0, Math.sin(Math.PI * clamp(this.hop / .16)))
      sink.step(.10 * this.raised, dt); flat.step(.10 + .25 * s, dt)
      nod.step(.05 * s + .95 * this.raised + clamp(speed * .012, -.05, .05), dt)
      lean.step(clamp(rate * .028, -.14, .14), dt)
      // Up they shoot past their goal; down they are gone in .3 s.
      if (this.peeks < look.x) { look.x += (this.peeks - look.x) * (1 - Math.exp(-dt * 16)); look.v = 0 } else look.step(this.peeks, dt)
      high.step(this.lift, dt); pour.step(this.emptied, dt)
      if (this.emptied > .75) this.full = true
      if (this.full && this.emptied < .3) { this.full = false; if (this.who) this.wag = 0 }
      this.body.position.y = sink.x + jump + idle + .006 * s * Math.sin(t * 47)
      this.body.rotation.set(nod.x - jump * 1.4, 0, lean.x + .012 * s * Math.sin(t * 39))
    }
    const up = armLow + high.x * 1.12, wags = this.wag < .8 ? .22 * Math.sin(this.wag * 2 * Math.PI * 2.5) * (1 - this.wag / .8) : 0
    this.arms.rotation.x = up - armLow
    this.scoop.position.set(0, hinge.y + armLong * Math.sin(up), hinge.z - armLong * Math.cos(up))
    this.scoop.rotation.set(-pour.x * 1.22, wags, 0)
    const c = Math.cos(this.scoop.rotation.x), n = Math.sin(this.scoop.rotation.x)
    this.edge.set(0, this.scoop.position.y - .12 * c + .42 * n, this.scoop.position.z - .12 * n - .42 * c)
    for (const [i, eye] of this.eyes.entries()) { eye.position.y = .60 + .34 * look.x; eye.rotation.z = (i ? -1 : 1) * .10 * look.x + lean.v * .010; eye.rotation.x = -look.v * .012 }
    // On its hind wheels it leaves the front ones hanging in the air; the root does not move.
    const rise = Math.sin(nod.x) * (base[1] - base[0]) * smooth(this.raised, 0, .2)
    for (let i = 0; i < 4; i++) {
      const s = i & 1, ahead = i < 2
      stand(this.wheels, i, (s ? 1 : -1) * track, base[ahead ? 0 : 1] + (ahead ? (1 - Math.cos(nod.x)) * .6 * smooth(this.raised, 0, .2) : 0), wheel, this.rolled[s] + (ahead ? 0 : this.spun), 0, this.flat.x, .16)
      if (ahead && rise > .001) { this.wheels.getMatrixAt(i, this.m); this.m.elements[13] += rise; this.wheels.setMatrixAt(i, this.m) }
    }
    this.spun += this.strains * dt * 2.6
    if (this.raised > .01) { const a = this.body.rotation.x, dy = wheel, dz = base[1]; this.body.position.y += dy - dy * Math.cos(a) + dz * Math.sin(a); this.body.position.z = dz - dz * Math.cos(a) - dy * Math.sin(a) } else this.body.position.z = 0
  }
  private spun = 0
  private readonly m = new T.Matrix4()
  dispose() {
    this.worn.give(); this.wheels.dispose()
    for (const l of [...this.lenses, ...this.beacon ? [this.beacon] : []]) { l.geometry.dispose(); l.material.dispose() }
    this.root.removeFromParent()
  }
}
