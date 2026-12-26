import * as T from 'three'
import { EarthBox, type BoxPlan, type Spill } from './earth-box'
import type { Catcher } from './earth-fall'
import type { EarthSite } from './earth-site'
import { bolts, headlamp } from './machine-details'
import { Machined as Parts, settle } from './machine-parts'
import { axle, cabin, charcoal, guards, ink, orange, ram, sides, stack, stairs, truckPlates, worn, type Cab } from './roadworks-machines-parts'
import { dark, pivot, steel, yellow } from './story-machinery-parts'

// The big dumper. Its bed is a real box: what falls in lies where it fell, slides
// to the tail when the bed goes up and pours out over the gate. It stands on
// springs that give for every bucket, and squats when it is full.

/** Of the bed, metres: breadth, length, height of its sides. */
export const bedSize = { wide: 2.44, long: 3.35, high: .92 } as const
/** Full, in cubic metres. */
export const bedRoom = 3.9
/** Earth that has been dug lies looser: so much more room it takes in the bed. */
const swell = 1.4
const floorY = 1.34, hingeZ = 2.75
/** Plate that carries stones all day: dull and pale with dust. */
const dusty = 0xb9ae9e

export class Lorry {
  readonly root = new T.Group()
  /** What rides on the springs. */
  readonly body: T.Group
  readonly bed: T.Group
  readonly box: EarthBox
  readonly cab: Cab
  readonly smoke = new T.Object3D()
  /** 0 down, 1 up. */
  tilt = 0
  speed = 0; steer = 0
  /** The gate stays nearly shut: gravel runs out below it, a little at a time (EarthBox.drain). */
  narrow = false
  /** Cubic metres of rock that lie in it besides the earth. */
  rocks = 0
  private gone = 0
  private sink = 0; private sinkV = 0; private pitch = 0; private pitchV = 0; private roll = 0; private rollV = 0
  private time = 0
  private readonly gate: T.Group
  private readonly wheels: ((distance: number, steer: number) => void)[]
  private readonly beacon
  private readonly jack
  private readonly plan: { lip: number }
  private readonly back = new T.Matrix4()
  private readonly v = new T.Vector3()
  private readonly up = new T.Vector3(0, 1, 0)
  private readonly lean = new T.Quaternion()
  private readonly brakes: T.MeshBasicMaterial
  heading = 0

  constructor(colour = orange) {
    const { root } = this
    root.name = 'Road crew · dumper'
    const u = new Parts(), half = 1.02, r = .62
    this.wheels = [axle(root, u, -2.30, half, r, .44, true, yellow), axle(root, u, 1.02, half, r, .52, false, yellow), axle(root, u, 2.36, half, r, .52, false, yellow)]
    for (const z of [-2.30, 1.02, 2.36]) for (const s of sides) { u.bar(ink, .075, [s * .56, r, z - .42], [s * .56, r + .12, z], 8); u.bar(ink, .075, [s * .56, r + .12, z], [s * .56, r, z + .42], 8); u.bar(yellow, .055, [s * .62, r + .05, z], [s * .56, r + .62, z + .1], 10) }
    u.finish(root, 'Axles and springs')
    const body = this.body = pivot(root, 'Sprung body'), g = new Parts()
    for (const s of sides) g.box(ink, [.20, .30, 6.1], [s * .50, 1.02, -.35], .03)
    for (const z of [-2.9, -1.2, .2, 1.7, 2.6]) g.box(charcoal, [1.1, .16, .14], [0, 1.02, z], .02)
    // The nose: grille, bumper, lamps.
    g.box(colour, [2.34, .74, .72], [0, 1.30, -3.02], .09)
    g.box(ink, [2.40, .34, .30], [0, .78, -3.36], .06)
    g.box(ink, [1.50, .42, .05], [0, 1.36, -3.39], .02)
    for (let i = 0; i < 5; i++) g.box(worn, [1.42, .028, .06], [0, 1.21 + i * .075, -3.40])
    for (const s of sides) {
      headlamp(g, [s * .93, 1.26, -3.39], -1, .27, .17); g.box(orange, [.07, .15, .03], [s * 1.13, 1.27, -3.40], .008)
      bolts(g, [s * .35, .78, -3.512], [s * 1.05, .78, -3.512], 4, [0, 0, -1], .02, .015)
      // Wheel arches and steps.
      g.box(colour, [.56, .07, 1.5], [s * 1.02, 1.42, -2.30], .03); g.box(ink, [.54, .30, .06], [s * 1.02, 1.28, -1.54], .02)
      g.box(steel, [.46, .46, 1.1], [s * .96, .92, -.55], .09); g.box(dark, [.48, .50, .06], [s * .96, .92, -.32]); g.box(dark, [.48, .50, .06], [s * .96, .92, -.80])
      g.box(ink, [.56, .60, .05], [s * 1.02, .66, 3.06], .01)
    }
    stairs(g, 1.20, .46, -1.36, .80)
    stack(g, 1.0, 1.0, -1.30, 2.2)
    this.smoke.position.set(1.0, 3.42, -1.16)
    body.add(this.smoke)
    this.beacon = cabin(body, g, 0, 1.36, -2.46, 2.20, 1.62, 1.86, colour, root)
    this.cab = root.userData.cab as Cab
    guards(g, .80, 1.02, 3.08, .5)
    g.finish(body, 'Dumper chassis and nose')

    const bed = this.bed = pivot(body, 'Dumper bed', 0, floorY, hingeZ), { wide, long, high } = bedSize, w = wide / 2
    // Floor, headboard with its hood over the cab, ribbed sides, all of plate.
    g.box(worn, [wide + .16, .10, long + .16], [0, -.05, -long / 2], .02)
    for (let i = 0; i < 6; i++) g.box(ink, [wide * .9, .12, .09], [0, -.15, -.25 - i * (long - .5) / 5], .02)
    g.box(colour, [wide + .2, high + .34, .10], [0, (high + .34) / 2 - .04, -long - .05], .03)
    g.box(colour, [wide + .2, .09, .95], [0, high + .32, -long - .48], .03)
    for (const s of sides) {
      g.profile(colour, .09, s * (w + .05), [[-long - .1, -.06], [-long - .1, high + .30], [-long + .55, high], [.06, high], [.10, -.06]], .015)
      g.box(colour, [.17, .12, long - .45], [s * (w + .07), high + .01, -long / 2 + .28], .03)
      for (let i = 0; i < 5; i++) g.box(colour, [.12, high - .08, .11], [s * (w + .12), high / 2 - .02, -.12 - i * (long - .35) / 4], .02)
      // Inside, where stones have slid, it is bare and full of dust.
      g.box(dusty, [.012, high * .82, long * .94], [s * (w - .002), high * .42, -long / 2])
      g.box(ink, [.10, .16, long], [s * (w + .11), .10, -long / 2], .02)
    }
    g.box(dusty, [wide * .98, high * .9, .012], [0, high * .47, -long + .006])
    g.box(dusty, [wide * .98, .012, long * .98], [0, .004, -long / 2])
    g.finish(bed, 'Dumper box')
    const gate = this.gate = pivot(bed, 'Gate', 0, high - .02, .07)
    g.box(colour, [wide - .04, high - .10, .08], [0, -high / 2 + .02, 0], .02)
    g.box(ink, [wide * .96, .09, .14], [0, -high + .12, .02], .02)
    for (let i = -2; i <= 2; i++) g.box(colour, [.10, high - .16, .13], [i * wide * .22, -high / 2 + .02, .03], .02)
    guards(g, wide * .34, -.22, .06, .5)
    g.finish(gate, 'Gate')
    truckPlates(body, gate)
    this.jack = ram(body, [0, .98, .55], bed, [0, -.12, -long + .75], .13)
    const plan: BoxPlan & { lip: number } = { wide: wide - .05, long, nx: 13, nz: 18, floor: () => .02, side: () => high, back: high + .28, lip: high - .08, stones: 26, clods: 60 }
    this.plan = plan
    this.box = new EarthBox(plan)
    this.box.root.position.z = -long
    bed.add(this.box.root)
    // Brake lamps.
    this.brakes = new T.MeshBasicMaterial({ color: 0x5a0a08, toneMapped: false })
    for (const s of sides) { const m = new T.Mesh(new T.BoxGeometry(.24, .10, .03), this.brakes); m.position.set(s * 1.02, 1.05, 3.11); body.add(m) }
    this.place()
    settle(root, ['Block tread'])
  }

  /** For the physics of rocks: floor, sides, headboard, gate, in the bed's own space. */
  get walls() {
    const { wide, long, high } = bedSize, w = wide / 2
    return [
      { at: [0, -.10, -long / 2], half: [w + .1, .12, long / 2 + .1] }, { at: [w + .08, high / 2, -long / 2], half: [.09, high / 2 + .05, long / 2] }, { at: [-w - .08, high / 2, -long / 2], half: [.09, high / 2 + .05, long / 2] },
      { at: [0, high / 2 + .15, -long - .08], half: [w, high / 2 + .2, .1] },
    ] as { at: [number, number, number], half: [number, number, number] }[]
  }
  /** The gate for the same physics: its own root and its wall, so that it can swing out of the way. */
  readonly tail = { wall: [{ at: [0, -bedSize.high / 2, .02], half: [bedSize.wide / 2, bedSize.high / 2, .07] }] as { at: [number, number, number], half: [number, number, number] }[] }
  get gateRoot(): T.Object3D { return this.gate }
  /** The room over the bed where pieces of rock count as loaded. */
  readonly inside = new T.Box3(new T.Vector3(-bedSize.wide / 2 - .1, -.2, -bedSize.long - .1), new T.Vector3(bedSize.wide / 2 + .1, 2.6, .25))
  get load() { return this.box.volume / swell + this.rocks }
  get full() { return Math.min(1, this.load / bedRoom) }
  /** The middle of the bed and the height of its rim, in the valley. */
  middle(into: T.Vector3, back = 0) { return this.bed.localToWorld(into.set(0, bedSize.high, -bedSize.long / 2 + back)) }

  /** Clods that come down into the bed stay there. */
  readonly catch: Catcher = (x, y, z, _vx, vy, _vz, volume, mix, wet) => {
    const p = this.v.set(x, y, z).applyMatrix4(this.back)
    const { wide, long } = bedSize
    if (Math.abs(p.x) > wide / 2 - .03 || p.z > 0 || p.z < -long || p.y < -.12 + .045 * vy) return false
    const { nx, nz } = this.box.plan, k = Math.min(nz - 1, Math.max(0, Math.floor((p.z + long) / long * nz))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((p.x + wide / 2) / wide * nx)))
    if (p.y > this.box.thick[k] + .10) return false
    // The bucket is nearly as wide as the bed: what comes down by the sides rolls to the middle, and along it.
    this.box.fill(p.x * .55, T.MathUtils.clamp(p.z + long + (Math.random() - .5), .35, long - .35), volume * swell, mix, wet, .42)
    this.thump(volume * -vy * .6, p.z + long / 2, p.x)
    return true
  }
  /** Something heavy came down in it: tonnes times metres a second, how far behind its middle, how far to the right. */
  thump(push: number, along = 0, across = 0) { this.sinkV -= push * .55; this.pitchV += push * (along + .4) * .16; this.rollV -= push * across * .20 }

  /** Moves it on by its speed. x, z and heading are set by whoever drives; this finds the ground. */
  place(dt = 0, site?: Pick<EarthSite, 'height'>) {
    const { root, body, v } = this
    this.time += dt
    this.gone += this.speed * dt
    if (site) {
      const s = Math.sin(this.heading), c = Math.cos(this.heading), h = (a: number, b: number) => site.height(root.position.x + s * a + c * b, root.position.z - c * a + s * b)
      const fl = h(2.3, -1), fr = h(2.3, 1), bl = h(-1.7, -1), br = h(-1.7, 1), rise = (fl + fr - bl - br) / 2 / 4.0, bank = (fr + br - fl - bl) / 4
      const mean = (fl + fr) / 2 * .425 + (bl + br) / 2 * .575, soft = dt > 0 ? 1 - Math.exp(-dt * 14) : 1
      const before = root.position.y
      root.position.y += (mean - root.position.y) * soft
      if (dt > 0) this.sinkV -= T.MathUtils.clamp((root.position.y - before) / dt - this.rise, -1.5, 1.5) * .35
      this.rise = dt > 0 ? (root.position.y - before) / dt : 0
      this.up.lerp(v.set(-s * rise - c * bank, 1, c * rise - s * bank).normalize(), soft).normalize()
    }
    this.lean.setFromUnitVectors(v.set(0, 1, 0), this.up)
    root.quaternion.setFromAxisAngle(v.set(0, 1, 0), -this.heading).premultiply(this.lean)
    if (dt > 0) {
      const down = -.20 * this.full, d = Math.min(dt, .04), hum = (Math.abs(this.speed) * .06 + .05) * Math.sin(this.time * 61)
      this.sinkV += ((down - this.sink) * 90 - this.sinkV * 6.5 + hum) * d; this.sink = T.MathUtils.clamp(this.sink + this.sinkV * d, -.30, .10)
      this.pitchV += ((this.full * .012 - this.pitch) * 80 - this.pitchV * 5.5) * d; this.pitch = T.MathUtils.clamp(this.pitch + this.pitchV * d, -.09, .09)
      this.rollV += (-this.roll * 80 - this.rollV * 5.5) * d; this.roll = T.MathUtils.clamp(this.roll + this.rollV * d, -.09, .09)
    }
    body.position.y = this.sink
    body.rotation.set(this.pitch, 0, this.roll)
    for (const turn of this.wheels) turn(this.gone, this.steer)
    const { bed, gate, plan } = this
    bed.rotation.x = this.tilt * .92
    // The gate hangs plumb once its hook is off.
    const open = T.MathUtils.smoothstep(this.tilt, .06, .3), swings = open * (this.tilt * .92 + .35 * Math.min(1, this.box.stir * 6) + (this.rocks > .1 ? .7 : 0))
    gate.rotation.x = this.narrow ? -.24 * open : -swings
    plan.lip = bedSize.high - .08 - (this.narrow ? 0 : open * (bedSize.high - .06))
    this.jack()
    this.beacon(this.time, true)
    root.updateMatrixWorld(true)
    this.back.copy(bed.matrixWorld).invert()
  }
  private rise = 0
  brake(on: boolean) { this.brakes.color.setHex(on ? 0xff2a18 : 0x5a0a08) }
  /** The load follows how the bed stands. */
  settle(dt: number, spill: Spill) { this.box.step(dt, (x, y, z, vx, vy, vz, volume, mix, wet) => spill(x, y, z, vx, vy, vz, volume / swell, mix, wet), this.tilt > .25 ? .75 : .3) }
}
