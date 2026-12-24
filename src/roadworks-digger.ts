import * as T from 'three'
import { EarthBox } from './earth-box'
import { bolts, joint, strip } from './machine-details'
import { Machined as Parts, settle } from './machine-parts'
import { cabin, charcoal, guards, ink, ram, sides, stack, worn, type Cab } from './roadworks-machines-parts'
import { crawler, type Crawler } from './roadworks-tracks'
import { dark, ivory, pivot, steel, yellow } from './story-machinery-parts'

// The digger as a machine: a house that swings on its ring, a boom, an arm and a
// tool on real cylinders, with the weight they have. It is told where the teeth
// should be and how the bucket should lie; two links find the way there, and the
// body answers what the arm does.

/** Boom and arm, metres between their pins. */
export const boomLong = 4.25, armLong = 2.42
/** The foot of the boom: metres before the middle of the ring, and above the tracks. */
const foot = { r: .45, y: 1.6 }
/** Of the bucket, seen from its pin: where its floor begins and how far the teeth reach. */
const pin = { y: .72, z: .12 }, lip = 1.05, tooth = 1.27
/** The chisel's point, along the tool from the pin. */
export const chisel = 1.86
export const bucketRoom = .80
export const reachLeast = 3.2, reachMost = 7.0
export type Tool = 'bucket' | 'hammer'
/** How much larger it stands than it is drawn: a big one. */
export const bigDigger = 1.25

const floorAt = (z: number) => z < .45 ? .62 * (1 - z / .45) ** 2.4 : .03 * (z - .45) / .6
const sideAt = (z: number) => z < .2 ? .70 : z < .62 ? .72 - .20 * (z - .2) / .42 : z < .92 ? .52 - .22 * (z - .62) / .3 : Math.max(.06, .30 - .25 * (z - .92) / .13)

function vents(g: Parts, w: number, y: number, z: number, count: number) {
  g.box(ink, [w, count * .085 + .04, .052], [0, y, z])
  for (let i = 0; i < count; i++) g.box(worn, [w * .945, .024, .069], [0, y + (i - (count - 1) * .5) * .085, z])
}
function bolt(g: Parts, y: number, z: number, width: number, r = .134) {
  g.bar(ink, r, [-width * .5, y, z], [width * .5, y, z], 18)
  for (const s of sides) {
    g.bar(steel, r * .62, [s * width * .5, y, z], [s * (width * .5 + .03), y, z], 14)
    g.box(steel, [.018, r * .5, r * 1.7], [s * (width * .5 + .012), y + r * .9, z])
  }
}
/** A hose that hangs between two places. */
function hose(g: Parts, x: number, points: [number, number][]) { g.pipe(0x14181d, .024, points.map(([z, y]) => [x, y, z]), points.length * 5) }

export class Digger {
  readonly root = new T.Group()
  /** What rock runs up against: its tracks and what stands on them, for Rocks.bed. */
  get shell() { const k = this.size; return [{ at: [0, .9 * k, 0], half: [1.55 * k, 1.2 * k, 1.75 * k] }] as { at: [number, number, number], half: [number, number, number] }[] }
  readonly cab: Cab
  readonly box: EarthBox
  readonly house: T.Group
  readonly bucket: T.Group
  private readonly boom: T.Group
  private readonly arm: T.Group
  private readonly hammer: T.Group
  /** What holds the load: the open bucket itself. */
  readonly scoop: T.Group
  private readonly rams: (() => void)[]
  private readonly belts: Crawler
  private readonly beacon
  private readonly rod: T.Object3D
  readonly smoke = new T.Object3D()
  tool: Tool = 'bucket'
  /** Where the tool's point is: metres from the ring, height above the tracks' ground, and how the bucket lies (0 level, 90 degrees teeth down). */
  r = 4.6; y = 1.2; lie = -.4
  /** Which way the house looks, in the valley, and the tracks. */
  look = 0; heading = 0
  /** Rocking of the whole machine on its tracks. */
  private pitch = 0; private roll = 0; private pitchV = 0; private rollV = 0
  private left = 0; private right = 0
  private time = 0
  /** 0 to 1: how the loose top of the tracks shakes. */
  clank = 0
  /** 0 to 1: how far the chisel is drawn in before its blow. */
  strike = 0
  private readonly lean = new T.Quaternion()
  private readonly v = new T.Vector3()

  constructor(colour = yellow, readonly size = bigDigger) {
    const { root } = this
    root.scale.setScalar(size)
    root.name = 'Road crew · digger'
    const hull = new Parts()
    hull.box(ink, [1.86, .50, 3.1], [0, .70, 0], .075)
    hull.profile(ink, 1.5, 0, [[-1.9, .45], [-1.9, .62], [-1.2, .95], [1.2, .95], [1.9, .62], [1.9, .45]], .03)
    hull.bar(charcoal, 1.05, [0, .816, 0], [0, 1.087, 0], 40)
    hull.bar(steel, .96, [0, 1.08, 0], [0, 1.135, 0], 44)
    hull.bar(ink, .92, [0, 1.12, 0], [0, 1.19, 0], 40)
    for (let i = 0; i < 28; i++) { const t = i / 28 * Math.PI * 2; hull.bar(steel, .02, [1.0 * Math.cos(t), 1.08, 1.0 * Math.sin(t)], [1.0 * Math.cos(t), 1.11, 1.0 * Math.sin(t)], 6) }
    this.belts = crawler(root, hull, 1.18, 1.62, .60, colour)
    for (const s of sides) hull.box(colour, [.12, .14, 1.9], [s * .84, .86, 0], .03)
    hull.finish(root, 'Undercarriage')
    const house = this.house = pivot(root, 'Turntable', 0, 1.18, 0), g = new Parts()
    g.box(dark, [2.74, .20, 3.14], [0, .096, .05], .086)
    g.box(ink, [2.78, .06, 3.2], [0, .21, .05], .02)
    // The counterweight: one heavy casting, round at the back.
    g.profile(colour, 2.62, 0, [[.55, .20], [.55, 1.02], [1.3, 1.06], [1.72, .92], [1.86, .62], [1.80, .30], [1.62, .20]], .06)
    g.box(ink, [2.66, .20, .5], [0, .44, 1.62], .05)
    for (const s of sides) bolts(g, [s * 1.318, .34, .75], [s * 1.318, .34, 1.45], 5, [s, 0, 0], .018, .014)
    g.box(colour, [2.3, .30, .06], [0, .72, 1.84], .02)
    vents(g, 1.05, .74, 1.885, 3)
    guards(g, 1.0, .40, 1.875)
    // Engine bay with its lids, and the tank and tool box beside the boom.
    g.box(colour, [2.60, .62, 1.05], [0, .55, .30], .07)
    g.box(charcoal, [1.02, .16, 1.0], [.72, .92, .72], .05)
    g.box(colour, [.92, .12, 1.12], [.74, 1.05, .72], .05)
    for (let i = 0; i < 9; i++) g.box(ink, [.34, .02, .05], [.98, 1.115, .32 + i * .1])
    g.box(colour, [.60, .56, 1.24], [1.0, .50, -.72], .07)
    g.box(ink, [.50, .03, 1.1], [1.0, .79, -.72], .01)
    for (let i = 0; i < 5; i++) g.box(steel, [.44, .02, .06], [1.0, .81, -1.16 + i * .22])
    g.bar(steel, .07, [1.12, .78, -.2], [1.12, .86, -.2], 14)
    g.box(ink, [.03, .28, .5], [1.31, .52, -.72], .01)
    stack(g, 1.02, .95, .30, .86)
    // Rails, steps and lamps.
    for (const [a, b] of [[-1.28, -.2], [.1, 1.3]] as const) {
      g.pipe(yellow, .024, [[1.27, .72, a], [1.27, 1.46, a], [1.27, 1.52, a + .08], [1.27, 1.52, b - .08], [1.27, 1.46, b], [1.27, .9, b]], 26)
    }
    for (const y of [-.45, -.18, .1]) g.box(steel, [.36, .035, .16], [-1.2, y, -.95], .01)
    for (const x of [-1.38, -1.02]) g.bar(ink, .02, [x, -.5, -.95], [x, .12, -.95], 7)
    g.box(ink, [.42, .19, .09], [1.02, .40, -1.38], .03)
    g.box(ivory, [.31, .11, .03], [1.02, .40, -1.43])
    this.beacon = cabin(house, g, -.72, .165, -.62, 1.14, 1.86, 1.90, colour, root)
    this.cab = root.userData.cab as Cab
    g.finish(house, 'House')
    this.smoke.position.set(1.02, 1.98, .42)
    house.add(this.smoke)

    const boom = this.boom = pivot(house, 'Boom', .37, foot.y - 1.18, -foot.r), a = boomLong, b = armLong
    // Its two halves meet at the knee; thick there, slim at both ends.
    g.profile(colour, .40, 0, [[.17, -.20], [-1.15, .10], [-2.30, .42], [-3.30, .20], [-a - .13, -.15], [-a - .15, .15], [-3.15, .74], [-2.42, 1.00], [-1.95, 1.0], [-.9, .62], [.17, .22]], .035)
    for (const s of sides) {
      g.profile(ink, .012, s * .235, [[-1.75, .50], [-2.7, .52], [-2.72, .60], [-1.75, .59]], 0)
      g.box(steel, [.03, .30, .30], [s * .225, .80, -2.12], .01)
      hose(g, s * .13, [[.10, .30], [-.9, .74], [-1.95, 1.12], [-2.45, 1.12], [-3.2, .84], [-a + .1, .38], [-a - .02, .28]])
      hose(g, s * .19, [[.10, .30], [-.9, .71], [-1.95, 1.09], [-2.45, 1.09], [-3.2, .81], [-a + .1, .34]])
    }
    for (const z of [-.9, -1.95, -3.0]) g.box(ink, [.36, .05, .07], [0, z === -.9 ? .70 : z === -1.95 ? 1.06 : .86, z], .01)
    g.box(ink, [.16, .13, .16], [.27, .66, -1.6], .02); g.box(ivory, [.12, .10, .02], [.27, .66, -1.69])
    joint(g, 0, 0, .56, .17); joint(g, 0, -a, .55, .16)
    // A flange along both edges of the box beam, as it is welded.
    strip(g, colour, .47, 0, [[-.2, .24], [-.9, .625], [-1.95, 1.005], [-2.42, 1.005], [-3.15, .745], [-a, .17]], .022, -1)
    strip(g, colour, .47, 0, [[-.1, -.17], [-1.15, .095], [-2.30, .415], [-3.30, .195], [-a, -.145]], .022, 1)
    g.finish(boom, 'Boom')
    this.rams = sides.map(s => ram(house, [.37 + s * .30, .20, -1.02], boom, [s * .30, .47, -2.05], .082))
    const arm = this.arm = pivot(boom, 'Dipper', 0, 0, -a)
    g.profile(colour, .30, 0, [[.52, .06], [.40, .30], [.05, .36], [-.5, .28], [-b - .09, .13], [-b - .10, -.10], [-1.1, -.20], [.02, -.20]], .025)
    for (const s of sides) hose(g, s * .09, [[.10, .42], [-.3, .42], [-.9, .34], [-1.5, .30]])
    bolt(g, .16, .46, .40, .09); bolt(g, 0, -b, .46, .11)
    g.finish(arm, 'Dip arm')
    this.rams.push(ram(boom, [0, 1.06, -2.0], arm, [0, .16, .46], .085))

    const tool = this.bucket = pivot(arm, 'Bucket', 0, 0, -b)
    const scoop = this.scoop = pivot(tool, 'Digging tool', 0, -pin.y, -pin.z)
    // Shell: its floor outside and inside, then the cheeks, teeth and ears.
    const outside: [number, number][] = [[-.06, .72], [-.105, .46], [-.07, .20], [.05, .0], [.22, -.075], [.46, -.10], [lip, -.03]], inside: [number, number][] = [[lip, .012], [.46, -.025], [.30, .02], [.16, .14], [.07, .34], [.02, .55], [.005, .72]]
    g.profile(charcoal, 1.32, 0, [...outside, ...inside], .008)
    for (const s of sides) {
      g.profile(worn, .036, s * .665, [[-.06, .72], [-.105, .46], [-.07, .20], [.05, .0], [.22, -.075], [.46, -.10], [lip, -.03], [lip - .02, .10], [.92, .30], [.62, .52], [.22, .735]], .008)
      g.profile(steel, .05, s * .672, [[lip + .02, -.04], [lip - .03, .12], [.90, .33], [.84, .30], [lip - .13, .06], [lip - .10, -.04]], .006)
      // Ears that take the pin and the link.
      g.profile(ink, .05, s * .20, [[-.10, .44], [-.12, .66], [-.10, .98], [-.02, 1.03], [.10, .86], [.26, .82], [.27, .66], [.04, .52]], .01)
      for (let i = 0; i < 3; i++) g.box(steel, [.02, .05, .16], [s * .69, -.03 + i * .02, .28 + i * .22], .004)
    }
    for (const x of [-.44, 0, .44]) g.profile(steel, .055, x, [[-.07, .52], [-.125, .30], [-.09, .10], [.03, -.05], [.22, -.13], [.55, -.14], [.55, -.09], [.24, -.08], [.05, .02], [-.05, .18], [-.085, .40]], .004)
    g.box(steel, [1.36, .045, .15], [0, -.012, lip - .03], .012)
    for (let i = -2; i <= 2; i++) {
      g.box(ink, [.13, .10, .20], [i * .295, .0, lip + .03], .025)
      g.profile(steel, .105, i * .295, [[lip + .06, -.055], [lip + .06, .055], [tooth, .012], [tooth + .01, -.02]], .012)
    }
    bolt(g, pin.y, pin.z, .47, .075); bolt(g, .93, -.05, .47, .06)
    g.finish(scoop, 'Digging bucket and five teeth')
    this.box = new EarthBox({ wide: 1.29, long: lip, nx: 13, nz: 11, floor: floorAt, side: sideAt, back: .72, lip: .06, stones: 9, clods: 26 })
    scoop.add(this.box.root)
    // The bucket's own cylinder with its links.
    this.rams.push(ram(arm, [0, .36, -.35], tool, [0, .24, -.16], .062))

    const hammer = this.hammer = pivot(tool, 'Hammer')
    g.box(colour, [.40, .42, .86], [0, 0, .62], .05)
    g.box(ink, [.44, .30, .16], [0, 0, .26], .03); g.box(ink, [.44, .46, .06], [0, 0, 1.0], .02)
    for (const s of sides) { g.box(steel, [.03, .34, .74], [s * .215, 0, .62], .01); for (const y of [-.14, .14]) for (const z of [.38, .62, .86]) g.bar(ink, .026, [s * .22, y, z], [s * .245, y, z], 6) }
    g.box(ink, [.36, .14, .30], [0, .16, .05], .03)
    bolt(g, 0, 0, .46, .08)
    g.finish(hammer, 'Hammer')
    const rod = this.rod = pivot(hammer, 'Chisel')
    g.bar(steel, .078, [0, 0, 1.0], [0, 0, 1.66], 14); g.bar(steel, .078, [0, 0, 1.66], [0, 0, chisel], 14, .012)
    g.finish(rod as T.Group, 'Chisel')
    this.equip('bucket')
    this.place()
    settle(root, ['Block tread'])
  }

  /** Changes tools: the one drops off and the other clicks in. False when it is on already. now: it was changed while nobody looked. */
  equip(tool: Tool, now = false) {
    if (this.fitted && this.tool === tool && !now) return false
    this.tool = tool
    this.scoop.visible = tool === 'bucket'
    this.hammer.visible = tool === 'hammer'
    this.swap = this.fitted && !now ? 1 : 0
    this.fitted = true
    if (now) for (const part of [this.scoop, this.hammer]) { part.scale.setScalar(1); part.rotation.y = 0 }
    return true
  }
  private fitted = false
  private swap = 0
  private readonly held = new T.Vector2()

  /** For whoever lets it glow. */
  get hammerRoot(): T.Object3D { return this.hammer }
  /** Tracks so many metres further, left and right. */
  roll_(left: number, right: number) { this.left += left / this.size; this.right += right / this.size }
  /** Something pushed or pulled at the machine: metres a second squared, forward and to the right as the house looks. */
  shove(forward: number, side: number) { this.pitchV += forward; this.rollV += side }

  /** Sets every joint for where the tool should be. at is the ground under the ring, up and the pose of the tracks. */
  place(dt = 0, up?: T.Vector3) {
    const { root, house, boom, arm, bucket, v } = this
    this.time += dt
    // A heavy thing on springs.
    if (dt > 0) {
      this.pitchV += (-this.pitch * 95 - this.pitchV * 7.5) * dt; this.rollV += (-this.roll * 95 - this.rollV * 7.5) * dt
      this.pitch = T.MathUtils.clamp(this.pitch + this.pitchV * dt, -.12, .12); this.roll = T.MathUtils.clamp(this.roll + this.rollV * dt, -.12, .12)
    }
    if (up) {
      // Stands as the ground does, and looks where the tracks look.
      this.lean.setFromUnitVectors(v.set(0, 1, 0), up)
      root.quaternion.setFromAxisAngle(v.set(0, 1, 0), -this.heading).premultiply(this.lean)
    } else root.rotation.set(0, -this.heading, 0)
    this.belts(this.left, this.right, this.clank)
    house.rotation.set(this.pitch, -(this.look - this.heading), this.roll, 'YXZ')

    const hammer = this.tool === 'hammer', c = Math.cos(this.lie), s = Math.sin(this.lie), along = (hammer ? chisel : tooth) - (hammer ? 0 : pin.z), over = hammer ? 0 : pin.y - .02
    // From the point of the tool back to the pin.
    let pr = this.r / this.size + c * along - s * over, py = this.y / this.size + s * along + c * over
    if (this.swap > 0) {
      // The arm need not jump because the new tool is longer.
      this.swap = Math.max(0, this.swap - dt * 2.6)
      const k = this.swap * this.swap, grow = 1 - k + .22 * Math.sin(Math.PI * Math.min(1, (1 - this.swap) * 1.15)), part = hammer ? this.hammer : this.scoop
      pr += (this.held.x - pr) * k; py += (this.held.y - py) * k
      part.scale.setScalar(Math.max(.05, grow)); part.rotation.y = k * 3
      if (!this.swap) { part.scale.setScalar(1); part.rotation.y = 0 }
    } else this.held.set(pr, py)
    pr -= foot.r; py -= foot.y
    const a = boomLong, b = armLong, far = a + b - .03, near = Math.abs(a - b) + .12
    let d = Math.hypot(pr, py)
    if (d > far) { pr *= far / d; py *= far / d; d = far } else if (d < near) { pr *= near / d; py *= near / d; d = near }
    const way = Math.atan2(py, pr), theta = way + Math.acos(T.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), psi = way - Math.acos(T.MathUtils.clamp((b * b + d * d - a * a) / (2 * b * d), -1, 1))
    boom.rotation.x = theta
    arm.rotation.x = psi - theta
    bucket.rotation.x = this.lie - psi
    for (const go of this.rams) go()
    this.rod.position.z = hammer ? -.16 * this.strike : 0
    this.beacon(this.time, true)
  }
  /** Cubic metres of earth in the bucket, and more of them: x and z are the bucket's own metres. */
  get earth() { return this.box.volume * this.size ** 3 }
  fill(x: number, z: number, volume: number, mix: ArrayLike<number>, wet: number, spread: number) { this.box.fill(x, z, volume / this.size ** 3, mix, wet, spread) }
  /** Where the teeth, or the chisel's point, are. */
  point(into: T.Vector3) { return this.tool === 'hammer' ? this.hammer.localToWorld(into.set(0, 0, chisel)) : this.scoop.localToWorld(into.set(0, 0, tooth)) }
  /** The middle of the open bucket. */
  mouth(into: T.Vector3) { return this.scoop.localToWorld(into.set(0, .35, .55)) }
}
