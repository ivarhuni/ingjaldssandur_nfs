import * as T from 'three'
import { bolts, pipework } from '../../machine-details'
import { Machined, workWheel } from '../../machine-parts'
import type { Rig } from './rigs'
import { bright, brighten, cast, clamp, cream, dusty, hang, ink, Lenses, many, node, Pattern, sides, stand, steel, Sway, type Worn } from './rigs-kit'
import { bead, drawn, plate, Shell } from './rigs-shell'

// The spreader: a fat green tub with a cream rim, two big soft wheels under its flanks and two upright beaters at its tail that
// look like whisks for a giant's pancakes. When it is empty it shakes itself from the drawbar to the tail, like a dog.

const hold = { wide: 1.84, long: 3.7, high: 1, floor: .7 } as const
const green = 0x2f6b45, wheel = .62, tyre = .46, track = 1.32, along = .42
const tub = new Shell([
  { y: .56, wide: .84, front: -1.86, back: 1.98, nose: .26, tail: .10 },
  { y: .70, wide: .97, front: -1.96, back: 2.00, nose: .30, tail: .10 },
  { y: 1.05, wide: 1.03, front: -2.03, back: 2.02, nose: .36, tail: .10 },
  { y: 1.38, wide: 1.08, front: -2.08, back: 2.03, nose: .42, tail: .10 },
  { y: 1.70, wide: 1.15, front: -2.12, back: 2.04, nose: .50, tail: .10 },
])
const beaters = { x: .50, z: 2.34, low: .74, high: 2.28 }

const pattern = new Pattern(root => {
  const g = new Machined()
  // Open behind, where the beaters stand.
  const mouth = (x: number, y: number, z: number) => z > 1.9 && y > .80 ? Math.abs(x) - 1.0 : 1
  g.add(green, tub.mesh(mouth, { rows: 18 }))
  g.add(dusty, tub.mesh(mouth, { rows: 14, lift: -.05, turned: true }))
  const ring = (y: number, from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => tub.skin(y, from + (to - from) * i / n))
  // The rim goes round three sides, as fat as an arm.
  g.add(cream, drawn(ring(1.70, -5.12, 5.12, 90), bead(.075, .085, 14, -.02, .02)))
  for (const s of sides) g.oval(cream, [.088, .092, .088], tub.skin(1.70, s * 5.12).at.toArray())
  g.add(cream, drawn(ring(.78, -4.4, 4.4, 70), plate(-.02, .018, -.035, .035, .010)))
  for (const s of sides) for (let i = 0; i < 7; i++) {
    // Ribs that follow the belly.
    const z = -1.45 + i * .53, rib = Array.from({ length: 9 }, (_, k) => { const y = .72 + k * .118; return tub.side(y, z, s) })
    g.add(green, drawn(rib, plate(-.02, .062, -.055, .055, .03)))
  }
  g.box(dusty, [1.80, .02, 3.8], [0, hold.floor - .005, 0], .004)
  for (let i = 0; i < 9; i++) g.box(steel, [1.70, .03, .05], [0, hold.floor + .018, -1.7 + i * .44], .006)
  // The gantry over the beaters.
  for (const s of sides) {
    g.box(green, [.13, 1.86, .15], [s * 1.10, 1.52, beaters.z - .20], .04); g.box(green, [.15, .13, .46], [s * 1.10, .66, 2.12], .03)
    g.bar(cast, .115, [s * beaters.x, beaters.high + .02, beaters.z], [s * beaters.x, beaters.high + .16, beaters.z], 22)
    g.bar(cast, .16, [s * beaters.x, .56, beaters.z], [s * beaters.x, beaters.low - .02, beaters.z], 26)
    g.box(cream, [.05, .30, .09], [s * 1.10, 1.95, beaters.z - .115], .01)
  }
  g.box(green, [2.42, .17, .22], [0, beaters.high + .22, beaters.z - .10], .06); g.box(cream, [2.0, .05, .23], [0, beaters.high + .325, beaters.z - .10], .02)
  g.box(green, [2.1, .10, .54], [0, .53, 2.26], .04)
  // Frame, axle, drawbar with its ring, the shaft in its yellow sleeve, a foot to stand on.
  for (const s of sides) { g.box(ink, [.12, .16, 3.9], [s * .42, .52, 0], .02); g.bar(ink, .055, [s * .42, .52, -1.75], [s * .05, .55, -2.92], 14); g.bar(cast, .10, [s * .55, wheel, along], [s * 1.12, wheel, along], 20); g.box(ink, [.10, .26, .22], [s * .60, .56, along], .02) }
  g.bar(cast, .075, [-1.12, wheel, along], [1.12, wheel, along], 18)
  g.box(cast, [.14, .12, .34], [0, .55, -2.86], .02); g.add(steel, new T.TorusGeometry(.075, .026, 10, 24).rotateX(Math.PI / 2).translate(0, .55, -3.08))
  g.bar(0xffb51c, .06, [0, .66, -3.05], [0, .60, -1.80], 18); g.bar(steel, .034, [0, .665, -3.14], [0, .66, -3.02], 12)
  g.bar(ink, .035, [.24, .22, -2.35], [.24, .72, -2.35], 14); g.box(ink, [.16, .02, .16], [.24, .22, -2.35], .004)
  pipework(g, [[-.10, .72, -2.95], [-.16, .74, -2.4], [-.30, .60, -1.9], [-.32, .48, -.8]], 2, .05, [1, 0, 0], [1])
  bolts(g, [-.85, 1.0, -2.055], [-.0, 1.0, -2.055], 1, [0, 0, -1], .012)
  for (const s of sides) { g.box(ink, [.44, .13, .08], [s * .82, .40, 2.42], .02) }
  g.finish(root, 'Tub')
  // A beater: a shaft with six bent loops, a balloon, and four paddles low down that throw.
  const b = new Machined(1.3), tall = beaters.high - beaters.low
  b.bar(steel, .045, [0, 0, 0], [0, tall + .06, 0], 18); b.bar(cast, .13, [0, .0, 0], [0, .07, 0], 24); b.bar(cast, .10, [0, tall - .05, 0], [0, tall + .02, 0], 22)
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a)
    b.pipe(bright, .021, [[.08, .05], [.25, .20], [.385, .52], [.42, .85], [.33, 1.18], [.17, 1.40], [.07, tall - .02]].map(([r, y]): [number, number, number] => [r * c, y, r * s]), 22)
  }
  for (let i = 0; i < 4; i++) { const a = (i + .5) / 4 * 2 * Math.PI; const y = .28 + .32 * (i % 2); b.add(cream, new T.SphereGeometry(1, 24, 14).scale(.155, .135, .026).rotateX(.35).translate(.275, y, 0).rotateY(-a)); b.bar(cast, .026, [0, y, 0], [.20 * Math.cos(a), y, .20 * Math.sin(a)], 10) }
  b.finish(root, 'Beater')
  const w = new Machined(.8)
  workWheel(w, wheel, tyre, cream, 15)
  w.finish(root, 'Wheel')
}, ['Beater', 'Wheel'], parts => { brighten(parts.get('Tub'), .42); brighten(parts.get('Beater'), .5) }, 1.05)

export class Spreader implements Rig {
  readonly root = new T.Group()
  /** What rides on the springs: hang the load on it, floor of the tub at hold.floor. */
  readonly body: T.Group
  readonly seat = new T.Object3D()
  /** The tub inside. Its rim lies just under the floor of a lorry's bed, so that a load falls in. */
  readonly hold = hold
  /** The middle between the beaters, where it leaves. */
  readonly mouth = new T.Vector3(0, 1.7, 2.35)

  private readonly worn: Worn
  private readonly wheels: T.InstancedMesh
  private readonly whisks: T.Mesh[] = []
  private readonly lamps: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  private readonly sink = new Sway(0, 12, .19, -.30, .22)
  private readonly nod = new Sway(0, 11, .18, -.10, .10)
  private readonly lean = new Sway(0, 10, .22, -.12, .12)
  private readonly flat = new Sway(0, 24, .28, -.3, 1.3)
  private readonly spin = new Sway(0, 3.4, 1)
  private weight = 0
  private wanted = 0
  private angle = 0
  private gone = 0
  private shaken = 9
  private time = 0

  constructor() {
    const { root } = this, worn = this.worn = pattern.take(0), { coat } = worn
    root.name = 'Moka · spreader'
    const top = this.body = node(root, 'On the springs')
    hang(top, 'Tub', worn.wear('Tub'), coat)
    const shape = worn.wear('Beater')
    for (const s of sides) { const m = hang(top, 'Beater', shape, coat); m.position.set(s * beaters.x, beaters.low, beaters.z); this.whisks.push(m) }
    this.wheels = many(root, 'Wheels', worn.wear('Wheel'), coat, 2, 2)
    const l = new Lenses(), back = new T.Vector3(0, 0, 1)
    for (const s of sides) { l.add(new T.Vector3(s * .92, .40, 2.462), back, .055, 0xff3a22, 0x8a0d08); l.add(new T.Vector3(s * .74, .40, 2.462), back, .055, 0xffa01e, 0xa04a06) }
    this.lamps = l.finish(top, 'Lamps')
    this.seat.name = 'Seat'; this.seat.position.set(0, 1.8, -1.7); top.add(this.seat)
    this.update(0, 0, 0)
  }
  /** The beaters, turns a second. They come up to speed and run out by themselves. */
  beat(speed: number) { this.wanted = Math.max(0, speed) }
  /** A push downwards, metres a second: 3 sinks 20 cm and the tyres bulge. */
  bump(down: number) { this.sink.v -= down; this.flat.v += down * 5.5; this.nod.v += down * .10; this.lean.v += down * .05 }
  /** What it carries, 0 empty to 1 heaped. */
  carry(share: number) { this.weight = clamp(share) }
  /** It throws up its tail: a lump flies out of it. */
  kick() { this.nod.v -= 1.15; this.sink.v += .8; this.flat.v += 5 }
  /** Empty: it shakes itself like a wet dog, 1.3 s. */
  shake() { this.shaken = 0 }
  /** True while it does. */
  get shakes() { return this.shaken < 1.3 }
  update(dt: number, metres: number, steer: number) {
    const { sink, nod, lean, flat, spin } = this
    this.time += dt; this.gone += metres
    let roll = 0, sway = 0, tail = 0, shiver = 0
    if (dt > 0) {
      this.shaken += dt
      sink.step(-.10 * this.weight, dt); nod.step(0, dt); flat.step(.10 + .22 * this.weight, dt); spin.step(this.wanted, dt)
      lean.step(clamp(steer * metres / dt * .010, -.06, .06), dt)
      this.angle += Math.max(0, spin.x) * 2 * Math.PI * dt
    }
    if (this.shaken < 1.3) {
      // It gathers itself, then the shiver runs through it, strongest in the middle.
      const t = this.shaken, much = Math.sin(Math.PI * clamp((t - .12) / 1.1)) ** .7, beat = 2 * Math.PI * 5.4 * t
      roll = .105 * much * Math.sin(beat); sway = .035 * much * Math.sin(beat - 1.1); tail = -.05 * Math.sin(Math.PI * clamp(t / .24))
      // Only shown, never added up: it is the same however often it is drawn.
      shiver = .55 * much * Math.sin(beat - .6)
    }
    const hum = .0022 * Math.min(1, spin.x) * Math.sin(this.time * 63)
    this.body.position.y = sink.x + tail + hum
    this.body.rotation.set(nod.x, sway, roll - lean.x, 'YXZ')
    this.whisks[0].rotation.y = this.angle + shiver; this.whisks[1].rotation.y = -this.angle - shiver + Math.PI / 6
    for (let i = 0; i < 2; i++) stand(this.wheels, i, (i ? 1 : -1) * track, along, wheel, this.gone, 0, flat.x + (i ? -1 : 1) * roll * 4, .17)
  }
  dispose() { this.worn.give(); this.wheels.dispose(); this.lamps.geometry.dispose(); this.lamps.material.dispose(); this.root.removeFromParent() }
}
