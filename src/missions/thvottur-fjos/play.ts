import * as T from 'three'
import { missionKit, type KitShot } from '../../mission-kit'
import { turnViews } from '../../mission-cut'
import type { FieldContext } from '../../field'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import { tr } from '../../i18n'
import { ball, newBrush, onto } from '../../coat'
import { dirts, type Dirt } from '../../coat-look'
import { SoftCoat, softCoat } from '../../coat-soft'
import { Suds } from '../../coat-suds'
import { Bathers, calfRow, calfWay } from '../../coat-herd'
import { Crew, both, byItself, lineAgain, still, type Who } from '../../coat-crew'
import { Laundry } from '../../coat-laundry'
import { Machine, belt, washplace } from '../../coat-machine'
import { Puddle } from '../../coat-puddle'
import { Yard } from '../../coat-yard'
import { face, type Target } from '../../coat-wash'
import { Spring } from '../../hands-worker'
import { parkedMassey } from '../../parked-massey'
import { sheepTrailer } from '../../trap-world'
import { makeTrailVehicle } from '../../trail-vehicles'
import { clearGround } from '../../meadow-clear'
import { coatRow, sheepCoats } from '../../creatures/coats'
import { sheepWay, type Beast } from '../../creatures/rig'
import { gusts } from '../../meadow-gusts'
import { words } from './words'
import { closing } from '../../closing'

// Baðdagur: bath day at Sæból. On a slab of concrete by the sea stands a car
// wash made of what a farm has lying about, and everybody goes through it or under it:
// the Massey, a trailer that nobody has seen the colour of for years, three calves, the ram
// who was in it, and in the end grandfather. Four steps, one pedal.

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }
/** The middle of the slab in the valley, how long and wide it is, where the drain is, and where the car wash stands on it. */
export const site = { x: -906.9, z: -2466.5, long: 21, wide: 11.5, drain: [2.4, 2.9], line: -1.9 } as const
/** Where the trailer stands on the slab: its middle, and its tail. */
const yard = { x: 8.9, z: 5.6 } as const
/** Seconds the lens needs from one place to the next. */
const way = 2.8
/** Where whoever is clean stands and looks on, beside the end of the belt: the first at the far end. */
const dry = (i: number) => -2.5 + 1.15 * i
/** Where a brown puddle lies in the meadow. */
const muddy = [2.9, 10.9, 2.3] as const
const seated = /figure|rider|driver|saddle seat|aron|jói|joi|adult|junior/i

interface Stage {
  enter(jumped: boolean): void
  update(dt: number): boolean
  lens(eye: T.Vector3, aim: T.Vector3): number
  settle(): void
  /** What is said once more to whoever waits. */
  readonly line?: string
  readonly joy?: number
  finish?(): void
}
interface Thing { root: T.Group, coat: SoftCoat, suds: Suds }

/** Who is to be washed in each part. */
const jobs = [
  () => tr('Wash the red tractor', 'Þvoið rauða traktorinn'), () => tr('Wash the trailer', 'Þvoið kerruna'),
  () => tr('Wash the calves and the ram', 'Þvoið kálfana og hrútinn'), () => tr('Wash grandpa', 'Þvoið afa'),
]
class BathDay implements MissionField {
  phase: MissionField['phase'] = 'drive'
  get errand() { return jobs[Math.min(this.part, jobs.length - 1)]() }
  readonly parts = 4
  score = 0
  private readonly kit
  private readonly crew: Crew
  private readonly machine = new Machine()
  private readonly yard: Yard
  private readonly laundry: Laundry
  private readonly massey: Thing
  /** The trailer with the quad before it, and as much mud on both as there is of either. */
  private readonly trailer: Thing
  private readonly tow = new T.Group()
  private readonly calves?: Bathers
  private readonly ram?: Bathers
  private readonly beard: T.Group[]
  private readonly puddle: Puddle
  private readonly undo: () => void
  private readonly top: number
  private readonly place: T.Group
  private readonly stages: Stage[]
  private part = 0
  private t = 0
  private clock = 0
  private party = 0
  /** The way of the lens to the next place: 0 where it left, 1 there. */
  private trip = 1
  private soft = 0
  private fresh = true
  private awake = false
  private knows = false
  private washed = 0
  private readonly eye = V()
  private readonly gaze = V()
  private readonly eyeGoal = V()
  private readonly gazeGoal = V()
  private readonly left = { eye: V(), aim: V(), fov: 50 }
  private readonly want = { eye: this.eyeGoal, aim: this.gazeGoal, fov: 50 }
  private readonly now = { eye: this.eye, aim: this.gaze, fov: 50 }
  private readonly fov = new Spring(50, 30, 11)
  private readonly v = V()
  private readonly w = V()
  private readonly eyes = [this.eye]
  /** When each part began, for measurements. */
  readonly laps: number[] = []
  /** For pictures: a lens of one's own on the slab. */
  peek?: readonly [number, number, number, number, number, number, number]

  /** The step he is in, for a later visit. 0 is the beginning. */
  get reached() { return this.part ? Math.min(this.part + 1, this.parts) : 0 }
  constructor(private readonly ctx: FieldContext, _resume: boolean) {
    const { root } = ctx
    this.kit = missionKit(ctx)
    this.kit.words(words)
    let top = -Infinity
    for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) top = Math.max(top, ctx.ground(site.x + i * site.long / 8, site.z + j * site.wide / 4))
    this.top = top += .06
    // No grass comes up through concrete, and round it somebody has cut the lawn.
    this.undo = clearGround({ x: site.x, z: site.z, long: site.long + .1, wide: site.wide + .1, edge: .15 }, { x: site.x + 4, z: site.z + 2, long: 42, wide: 25, left: .34, edge: 3 }, { x: site.x + muddy[0], z: site.z + muddy[1], long: muddy[2] * 1.7, wide: muddy[2] * 1.7, edge: .7 })
    this.puddle = new Puddle(ctx.ground, site.x + muddy[0], site.z + muddy[1], muddy[2])
    const slab = this.place = washplace(site.long, site.wide, site.drain)
    slab.position.set(site.x, top, site.z)
    const crew = this.crew = new Crew(ctx, this.floor, ['lance', 'foamer'])
    this.yard = new Yard((x, z) => { const u = x - site.x, v = z - site.z; return Math.abs(u) < site.long / 2 && Math.abs(v) < site.wide / 2 ? top : ctx.ground(x, z) - .03 }, { x: site.x, z: site.z, size: site.long + 1, drain: site.drain, fall: .010, rough: .004, silt: 0x5a432c, soak: .3 })
    for (const w of crew.washers) { w.crumbs = [[0x4a3521, 0x2f2115], [0x6d5a42, 0x57462f]]; w.onWater = (at, slope, much, dirt, soap) => this.yard.pour(at.x + slope.x * .35, at.z + slope.z * .35, .42, much * 5, clamp(dirt * 2.4), soap * .55) }
    this.L(0, 0, site.line, this.machine.root.position)
    this.laundry = new Laundry(this.floor, [12.6, 15.2, 17.8].map((x, i) => ({ x: site.x + x, z: site.z + 1.2 + i * .3, yaw: Math.PI / 2, long: 4.4 })))
    // ---- what is to be washed
    const thick: Dirt = { ...dirts.mud, scale: 1.1, relief: .026 }, old: Dirt = { ...dirts.dust, a: 0x6d5a42, b: 0x9a8568, cover: .9 }, noise = (x: number, y: number, z: number) => .5 + .5 * Math.sin(x * 3.1 + 1.3 * Math.sin(z * 2.3)) * Math.sin(y * 4.1 + z * 1.7)
    const wash = (body: T.Group, name: string, cell: number, need: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => readonly [number, number], bubbles: number, skip?: (m: T.Mesh) => boolean): Thing => {
      body.name = name
      const coat = softCoat(body, { need, cell, dirt: [thick, old], hold: [.30, .5], skip }), suds = new Suds(coat.sheet, bubbles, 1.7)
      body.add(suds.mesh)
      return { root: body, coat, suds }
    }
    const tractor = parkedMassey(true) ?? box(4.4, 2.6, 2.3, 0xd51c29)
    this.massey = wash(tractor, 'Massey on bath day', .085, (x, y, z) => { const n = noise(x, y, z); return [clamp(1.25 - y * .52 + .55 * (n - .5) + (y < 1.1 ? .35 : 0)), .75 + .25 * n] }, 900)
    const { root: wagon } = sheepTrailer({ hatch: -1, ramp: false })
    this.tow.add(wagon)
    try {
      const { root: quad } = makeTrailVehicle('quad', ctx.car, ctx.tune(ctx.car)), people: T.Object3D[] = []
      quad.traverse((o: T.Object3D) => { if (seated.test(o.name)) people.push(o) })
      for (const o of people) o.removeFromParent()
      quad.position.set(0, 0, -7.35)
      this.tow.add(quad)
    } catch { /* a test has no garage */ }
    // Only the side that somebody can reach, and the roof over it. The quad before it is clean: one thing to wash.
    this.trailer = wash(this.tow, 'Trailer and quad on bath day', .075, (x, y, z, _nx, ny) => { const n = noise(x, y, z); return z < -5.6 || x > .15 || x > -.40 && ny < .25 ? [0, 0] : [clamp(.95 + .5 * n - Math.max(0, y - 1.9) * .5), 1] }, 800, m => /hey|Lukt/.test(m.name) || m.material instanceof T.MeshBasicMaterial && m.material.transparent)
    // Two of the red one's colours and one white: a child points at "hers" at once.
    const legs = (x: number, y: number, z: number): readonly [number, number] => { const n = noise(x * 2, y * 2, z * 2); return [clamp(1.35 - y * 1.15 + .7 * (n - .5)), clamp(1.2 - y * .5)] }
    this.calves = Bathers.of('calf', calfWay, [calfRow('red'), calfRow('pied'), calfRow('white')], { need: legs, dirt: [{ ...thick, relief: .012 }, { ...old, cover: .7 }], hold: [.35, .5], cell: .045, suds: 900, bubble: 1.05 })
    this.ram = Bathers.of('sheep', sheepWay, [[...coatRow(sheepCoats.white), 2]], { need: (x, y, z) => { const n = noise(x * 2, y * 2, z * 2); return [clamp(1.1 - y * .7 + .8 * (n - .5)), 1] }, dirt: [{ ...thick, relief: .012 }, old], hold: [.35, .5], cell: .045, suds: 1000, bubble: 1.3 })
    for (const b of [this.calves, this.ram]) if (b) root.add(b.root)
    this.beard = both.map(i => this.wig(crew.hands[i], crew.hands[i].hero.who === 'aron' ? .8 : 1))
    root.add(slab, this.yard.mesh, this.puddle.mesh, this.machine.root, this.laundry.root, tractor, this.tow, crew.root)
    this.stages = [this.masseyStage(), this.trailerStage(), this.showerStage(), this.grandpaStage(), this.endStage()]
    this.home()
    // No picture from before is kept: the last thing anybody sees is the clean ones.
    this.start(0, true)
    this.kit.film(this.opening())
  }
  /** Where everybody waits for his turn. */
  private home() {
    this.L(-14.5, 0, -5.5, this.massey.root.position); this.stand(this.massey.root); this.massey.root.rotation.y = -Math.PI / 2 - .25
    // The trailer waits at the end of the slab, where it will be washed. Nothing has to be moved for it.
    this.L(yard.x, 0, yard.z, this.tow.position); this.stand(this.tow); this.tow.rotation.y = 0
    this.calves?.beasts.forEach((b, i) => { this.set(b, -11.8 - i * 1.5, 2.2 - i * .9, 1.2) })
    // Nobody knows yet who sits in the trailer.
    if (this.ram) this.ram.root.visible = false
  }
  private stand(o: T.Object3D) { o.position.y = this.floor(o.position.x, o.position.z) }
  private set(b: { x: number, z: number, yaw: number, fresh: boolean, vx: number, vz: number }, x: number, z: number, yaw: number) { b.x = site.x + x; b.z = site.z + z; b.yaw = yaw; b.vx = b.vz = 0; b.fresh = true }
  /** The slab, the belt when somebody stands on it, or the meadow. */
  readonly floor = (x: number, z: number) => {
    const u = x - site.x, v = z - site.z
    if (Math.abs(u) < site.long / 2 + .06 && Math.abs(v) < site.wide / 2 + .06) return Math.abs(u) < belt.long / 2 && Math.abs(v - site.line) < belt.half ? this.top + belt.high - .04 : this.top
    return this.ctx.ground(x, z)
  }
  private L(x: number, y: number, z: number, out = V()) { return out.set(site.x + x, this.top + y, site.z + z) }
  private get sound() { return this.crew.sound }

  /** A cap and a beard of foam, for whoever comes out of the machine. */
  private wig({ root, hero }: Crew['hands'][0], size: number) {
    const g = new T.Group(), ballShape = new T.IcosahedronGeometry(1, 2), m = new T.MeshStandardMaterial({ color: 0xf6fafd, roughness: .32, emissive: 0x5d6b80, emissiveIntensity: .28 }), lumps: [number, number, number, number][] = []
    for (let i = 0; i < 13; i++) { const a = (i / 12 - .5) * 2.7; lumps.push([Math.sin(a) * .125, -.13 - .055 * Math.cos(a * 1.3) - .02 * (i % 2), Math.cos(a) * .135 + .015, .047 + .012 * (i % 3)]) }
    for (let i = 0; i < 6; i++) lumps.push([(i - 2.5) * .022, -.22 - .035 * (1 - Math.abs(i - 2.5) / 2.5), .125, .05])
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .125 * Math.sqrt(i / 16); lumps.push([Math.cos(a) * r, .185 + .085 * (1 - r / .125), Math.sin(a) * r - .02, .055 + .012 * (i % 3)]) }
    const mesh = new T.InstancedMesh(ballShape, m, lumps.length), at = new T.Matrix4()
    lumps.forEach(([x, y, z, r], i) => mesh.setMatrixAt(i, at.makeScale(r, r * .92, r).setPosition(x, y, z)))
    mesh.castShadow = true
    g.name = 'Foam beard'
    g.add(mesh); g.visible = false
    // It hangs on his head: when he nods it nods.
    const hold = new T.Group(), head = hero.rig.getObjectByName('Head') ?? hero.rig
    hold.add(g); hold.position.y = hero.eyeHeight; hold.scale.setScalar(size)
    root.add(hold); root.updateMatrixWorld(true); head.attach(hold)
    return g
  }

  private opening(): KitShot[] {
    const from = (x: number, y: number, z: number) => { const p = this.L(x, y, z); return () => p }
    return [
      { secs: 4.4, from: { eye: from(30, 13, 26), aim: from(0, 1, 0), fov: 40 }, to: { eye: from(9, 3.4, 11.5), aim: from(-3, .9, -1), fov: 46 }, ease: 'soft', say: 'vf-1' },
      { secs: 3.2, from: { eye: from(-6.2, 1.15, 3.9), aim: from(-12.4, .9, 1.4), fov: 40 }, to: { eye: from(-7.4, 1.30, 2.0), aim: from(-13.8, 1.10, -3.0), fov: 45 }, join: .8, begin: () => { for (const b of this.calves?.beasts ?? []) { b.look = 1; this.L(-8.8, 1.2, 3.4, this.v); b.lookX = this.v.x; b.lookY = this.v.y; b.lookZ = this.v.z } } },
      // The last second is the picture play begins in.
      { secs: 1.2, from: { eye: from(5.7, 2.35, 5.5), aim: from(0, 1.30, site.line), fov: 52 }, to: { eye: from(5.7, 2.35, 5.5), aim: from(0, 1.30, site.line), fov: 52 } },
    ]
  }

  // ---------- parts ----------
  advance() {}
  skipTo(part: number) {
    // Whoever comes back later does not hear the film's line again.
    this.kit.cuts.leave(); this.kit.host.hush()
    for (let k = 0; k < part - 1; k++) this.stages[k].settle()
    this.start(clamp(part - 1, 0, this.stages.length - 1), true)
  }
  private start(k: number, jumped: boolean) {
    const { crew } = this
    this.part = Math.min(k, this.stages.length - 1)
    this.laps[this.part] = this.clock
    this.t = 0; this.party = 0; this.soft = 0; this.knows = false
    this.trip = jumped ? 1 : 0; this.left.eye.copy(this.eye); this.left.aim.copy(this.gaze); this.left.fov = this.fov.x
    // Whoever does nothing at all need not wait again at every step.
    if (crew.idle < byItself) crew.idle = 0
    for (const h of crew.hands) { h.mood = 'work'; h.leans = false }
    this.machine.held = false
    for (const w of crew.washers) { w.power = w.spread = 1; w.mist = .5; w.least = .008; w.lo = -1; w.hi = 1 }
    this.kit.guide.clear()
    if (jumped) crew.carry[0] = crew.carry[1] = undefined
    this.stages[this.part].enter(jumped)
    if (jumped) { for (const i of both) crew.jump(i, Math.PI); this.fresh = true }
  }
  private finished() {
    const stage = this.stages[this.part]
    stage.finish?.()
    // Grandpa was the last of them: everybody is clean, though the lens is still on its way to see it.
    if (this.part === this.stages.length - 2) this.kit.won(Math.round(this.washed))
    this.sound?.hit('ding')
    for (const h of this.crew.hands) { h.mood = 'cheer'; h.leans = false }
    this.machine.held = false
    this.party = stage.joy ?? 1.6
    this.kit.guide.clear()
  }
  private press(id: string, at: () => T.Vector3) {
    const { idle } = this.crew
    if (idle > 0 && (idle > 6 || !this.knows)) this.kit.guide.step(id, { key: 'throttle', press: 'hold', at, waited: idle > 6, after: [6, 999] })
    else if (idle <= 0) { this.kit.guide.clear(); this.knows = true }
  }
  private readonly spot = V()
  private readonly there = () => this.spot
  /** Water, mist and mud where the drums rub, and what runs off on both sides. */
  private rub(dt: number, power: number, high: number, wide: number, gone: number, soap: number) {
    const { water } = this.crew, r = Math.random, s = () => Math.random() * 2 - 1, m = this.machine.root.position, y = m.y + belt.high
    if (r() < dt * 40 * power) water.heap(m.x + s() * .5, y + high * r(), m.z + (r() < .5 ? -1 : 1) * wide * (.8 + .4 * r()), s() * 2.6, 1.2 * r(), s() * 2.6, .5, .30, .45, .3)
    for (let i = r() < .5 ? 2 : 3; i > 0; i--) if (r() < power) water.drop(m.x + s() * .6, y + high * r(), m.z + s() * wide * 1.3, s() * 6, 3 * r(), s() * 6, .8, .010)
    // The arch rains.
    for (const [hy, hz] of this.machine.heads) if (r() < dt * 26 * power) { water.heap(m.x + 1.35, m.y + hy, m.z + hz * .92, s() * .5, hy > 2.6 ? -4.5 : -.6, -Math.sign(hz) * (hy > 2.6 ? .6 : 4.2), .42, .16, .55, .25); water.drop(m.x + 1.35, m.y + hy, m.z + hz * .92, s(), hy > 2.6 ? -5 : 0, -Math.sign(hz) * 5, .6, .012) }
    if (r() < dt * 3 * power) water.heap(m.x + s(), y + high + .3, m.z + s(), s() * .3, .5, s() * .3, 2.4, .7, .13, 1)
    for (let n = Math.min(7, gone * 26); n > r(); n--) water.flake(m.x + s() * .6, y + high * r(), m.z + (r() < .5 ? -1 : 1) * wide, s() * 5, 1 + 3 * r(), s() * 3.4 + 1.2, .015 + .045 * r() * r(), r() < .5 ? 0x3a2b1d : 0x5d4a35, 8)
    const side = r() < .5 ? -1 : 1
    this.yard.pour(m.x + s() * 1.6, m.z + side * (belt.half + .35), .5, dt * power * 11, clamp(gone * 90), soap * .5)
    Object.assign(this.crew.noise, { jet: power * .7, wall: power, dirt: clamp(gone * 60), foam: soap * .5, tin: .4 * power, pump: .5 + power })
  }

  private told = false

  /** Something on the belt is driven to and fro between the drums, by W alone or by hand. Gives the metres it moved. */
  private ride = { x: -4.4, v: 0, way: 1, passes: 0 }
  private roll(dt: number, on: number, reach: number, fast: number, home = false) {
    const { ride, crew } = this, { wish } = crew
    if (!home && wish.own && Math.abs(wish.x) > .2) ride.way = Math.sign(wish.x)
    const want = on * ride.way * fast * (wish.own ? 1.25 : 1)
    ride.v += (want - ride.v) * (1 - Math.exp(-dt * 3.2))
    ride.x += ride.v * dt
    if (ride.x > reach) { ride.x = reach; if (ride.way > 0) { ride.way = -1; ride.passes++; this.sound?.hit('click', 1, 1) } }
    if (ride.x < -reach) { ride.x = -reach; if (ride.way < 0) { ride.way = 1; ride.passes++; this.sound?.hit('click', 1, 1) } }
    this.machine.speed = ride.v
    return ride.v * dt
  }

  // ---------- part 1: the Massey ----------
  private masseyStage(): Stage {
    const { machine, crew, massey } = this
    let come = 0, asked = false, done = false
    const wheels = massey.root.children.filter((o): o is T.Group => o instanceof T.Group), from = V()
    return {
      line: 'vf-massey',
      enter: jumped => {
        // In the film it still stands where it waits.
        come = jumped && this.awake ? 1 : 0; done = false
        from.copy(massey.root.position)
        this.ride = { x: -4.2, v: 0, way: 1, passes: 0 }
        crew.washers[0].use(undefined); crew.washers[1].use('foamer')
        this.atButton(0)
        crew.go(1, site.x - 3.4, site.z + 2.3)
        asked = false
      },
      settle: () => { massey.coat.clean(); this.parkMassey() },
      update: dt => {
        const { wish } = crew
        this.spot.copy(machine.button).add(machine.root.position)
        crew.look[0].copy(massey.root.position).y += 1.3
        const on = clamp(wish.press * 1.1), before = machine.spin
        this.lean(0, on > .1 && this.awake)
        machine.spin += (on - machine.spin) * (1 - Math.exp(-dt * 4))
        if (on > .5 && before < .06) { machine.push(); this.sound?.hit('click', 1, 1); this.sound?.hit('whoosh', 1, 1) }
        this.press('massey', this.there)
        if (this.awake && !asked) { asked = true; this.kit.say('vf-massey') }
        if (come < 1) {
          if (!this.awake) return false
          come = Math.min(1, come + dt / 2.2)
          const u = smooth(come), p = massey.root.position, x = p.x
          p.lerpVectors(from, this.L(-4.2, belt.high - .04, site.line, this.v), u); p.y = Math.max(this.floor(p.x, site.z + site.line), this.v.y * u + from.y * (1 - u))
          massey.root.rotation.y = -Math.PI / 2 - .25 * (1 - u)
          for (const w of wheels) w.rotation.x -= (p.x - x) / Math.max(.4, w.position.y)
          crew.look[1].copy(p).y += 1.2
          this.rub(dt, machine.spin, 2.4, 1.3, 0, 1)
          return false
        }
        if (done) this.ride.way = 1
        this.roll(dt, on, 3.4, 1.05, done)
        const p = massey.root.position, { ride } = this
        this.L(ride.x, belt.high - .04 + .012 * machine.spin * Math.sin(this.clock * 31), site.line, p)
        massey.root.rotation.z = .006 * machine.spin * Math.sin(this.clock * 27)
        // The drums lean on it only where it is.
        const inside = clamp((2.75 - Math.abs(ride.x)) / .5)
        machine.close += (inside - machine.close) * (1 - Math.exp(-dt * 5)); machine.reach = 1.22
        machine.low += (3.02 + .10 * (1 - inside) - .24 * inside * clamp((2.0 - Math.abs(ride.x - .2)) / .4) - machine.low) * (1 - Math.exp(-dt * 5))
        const soap = ride.passes === 0 ? 1 : 0, got = massey.coat.stroke(onto(machine.slab(.6), massey.coat.toWorld, massey.coat.toRest, own2), dt, { take: [1.35 * machine.spin * (soap ? .75 : 1.5), 2.0 * machine.spin, 0, 0], foam: soap * .28 * machine.spin, water: 1.5 * machine.spin, rinse: (1 - soap) * 4 * machine.spin })
        this.washed += got.all
        this.rub(dt, machine.spin, 2.4, 1.3, got.all, soap)
        // The other one soaps it from the side.
        const f = face(this.L(ride.x, 1.5, site.line + 1.25), V(0, 0, 1), 1.9, .9), w = crew.washers[1]
        w.aim(dt, { ...still, press: crew.help }, f, { coat: massey.coat, part: 0 }, 1.4)
        crew.goal[1].set(site.x + clamp(ride.x - 1.4, -5, 3), 0, site.z + 2.4)
        crew.work(1, dt, crew.help, [massey.coat], f, .7)
        const share = massey.coat.share()
        // Clean: it rides out to the front by itself and is seen whole.
        done ||= share > .945
        return done && ride.x > 2.7
      },
      joy: 2.6,
      finish: () => { massey.coat.finish(0, V(0, 1.2, -2), 3.2); crew.hands[0].mood = 'cheer'; from.copy(massey.root.position) },
      lens: (eye, aim) => {
        const x = this.part === 0 && come >= 1 ? this.ride.x : -4.2 * smooth(come), near = this.party > 0 ? 1 : 0
        this.L(x * .42 + 5.7 - near * .5, 2.35, 5.5 - near * .4, eye); this.L(x * .74, 1.30, site.line, aim)
        return 52
      },
    }
  }
  /** Where it dries: at the other end of the slab, with its face to whoever comes. */
  private parkMassey() { const { root } = this.massey; this.L(-8.5, 0, -2.0, root.position); this.stand(root); root.rotation.set(0, Math.PI + .35, 0) }
  /** Whoever wants a shower stands in the row along the belt, the calves first: two are seen whole, the others wait beside the picture. */
  private readonly row = (n: number) => n < 2 ? [-4.95 - 1.18 * n, .2] as const : [-6.5, 2.4 + 1.1 * (n - 2)] as const
  private queue(b: Beast, i: number) { const [x, z] = this.row(i); this.set(b, x, z, Math.PI / 2); b.air = b.tuck = 0; b.look = b.perk = 1 }
  /** To the red button, so near that his hand reaches it, and on the side from which both his hand and the button are seen. */
  private atButton(i: Who) { const { button } = this.machine; this.crew.go(i, site.x + button.x - .30, site.z + site.line + button.z + .30) }
  /** His hand lies on the button as long as it is held down, and the button stays down under it. */
  private lean(i: Who, down: boolean) {
    const h = this.crew.hands[i], { machine } = this
    h.leans = machine.held = down && this.crew.near(i, .3)
    h.button.copy(machine.button).add(machine.root.position); h.button.x -= .06; h.button.y -= .02; h.button.z += .07
  }

  // ---------- part 2: a trailer nobody knows the colour of ----------
  private trailerStage(): Stage {
    const { crew, trailer, calves, ram } = this, wall = face(V(), V(-1, 0, 0), 2.2, .95), target: Target = { coat: trailer.coat, part: 0 }, his: Target = { coat: trailer.coat, part: 0, lead: V(0, 0, -1) }, mid = yard.z - 2.15
    let slow = 0, clods = 0, out = 0, away = false, worked = 0
    // Where the last clod let go: what sat round it goes with it, in under a second.
    const loose = V()
    let going = 0
    return {
      line: 'vf-trailer',
      enter: jumped => {
        away = jumped
        if (jumped) { this.parkMassey(); calves?.beasts.forEach((b, i) => this.queue(b, i)) }
        this.machine.spin = 0; this.machine.speed = 0; this.machine.close = 0; this.machine.low = 3.02
        this.L(yard.x - 1, 1.30, mid, wall.at)
        for (const q of crew.washers) { q.use('lance'); q.nozzle = 1 }
        crew.washers[0].jump(.35, .4); crew.washers[1].jump(-.5, 0)
        crew.go(0, site.x + 5.2, site.z + mid + 1.7); crew.go(1, site.x + 5.4, site.z + mid - .8)
        slow = .35; clods = 0; out = 0; worked = going = 0
        if (ram) { this.set(ram.beasts[0], yard.x - .56, mid, -Math.PI / 2); ram.root.visible = false }
        this.kit.say('vf-trailer')
      },
      settle: () => { trailer.coat.clean(); if (ram) ram.root.visible = true },
      update: dt => {
        const [w, h] = crew.washers, { wish } = crew
        // Behind the lens the tractor goes to where it dries, and the calves come to wait.
        if (!away && this.trip >= 1) { away = true; this.parkMassey(); calves?.beasts.forEach((b, i) => this.queue(b, i)) }
        this.spot.copy(w.spot)
        this.press('trailer', this.there)
        // Whoever has nobody beside him washes broader and quicker.
        const lone = crew.pair && crew.help < .1
        for (const q of crew.washers) { q.power = lone ? 1.7 : 1.45; q.spread = lone ? 1.6 : 1.4; q.least = .018 }
        w.aim(dt, wish, wall, target, lone ? 1.4 : 1.2)
        slow += (w.u - slow) * (1 - Math.exp(-dt * 1.5))
        // When the ram looks out nobody stands before him.
        const room = out > 0
        crew.goal[0].set(site.x + 5.2, 0, site.z + clamp(mid + slow * 1.6 + 1.1, room ? mid + 1.15 : 0, 5.5))
        crew.work(0, dt, crew.near(0, 1.6) ? wish.press : 0, [trailer.coat], wall, .8)
        // The other one has a lance of his own, always on his left.
        h.hi = Math.max(-.9, w.u - .2)
        mate.press = crew.help
        h.aim(dt, mate, wall, his, .85)
        crew.goal[1].set(site.x + 5.5, 0, Math.min(crew.goal[0].z - 2.5, room ? site.z + mid - .9 : 1e9))
        crew.work(1, dt, crew.near(1, 1.6) ? crew.help : 0, [trailer.coat], wall, .8)
        // Whole clods come loose and fall on the slab with a slap.
        clods += (w.gone + h.gone) * 2.2
        if (going > 0) { going -= dt; trailer.coat.polish(0, loose, .85, dt * 2.2) }
        for (; clods > 1; clods--) {
          const p = w.gone > h.gone ? w.spot : h.spot
          this.sound?.hit('slap', .7, .6)
          loose.copy(p).applyMatrix4(trailer.coat.toRest); going = .8
          for (let n = 0; n < 14; n++) crew.water.flake(p.x - .1, p.y + (Math.random() - .5) * .4, p.z + (Math.random() - .5) * .7, -1 - 1.6 * Math.random(), 1.5 * Math.random(), (Math.random() - .5) * 3, .03 + .07 * Math.random() ** 2, n % 2 ? 0x3a2b1d : 0x57432e, 14)
          this.yard.pour(p.x - .5, p.z, .5, 1.2, 1, 0)
        }
        // Whoever washes alone need not find every corner: after a while less and less is enough.
        worked += dt * +(wish.press > .1)
        const share = trailer.coat.share(), enough = .90 - clamp((worked - 20) * .02, 0, .4)
        // Somebody lives in there.
        if (ram && share > enough - .24) {
          const b = ram.beasts[0]
          // Up out of the hay, and his head through the hatch.
          out = Math.min(1, out + dt * 1.1); ram.root.visible = true
          b.air = .45 + .50 * smooth(out) + .03 * Math.abs(Math.sin(this.clock * 3)); b.tuck = .3
          b.look = 1; b.lookX = crew.at[0].x; b.lookY = crew.at[0].y + 1; b.lookZ = crew.at[0].z; b.chew = 1; b.perk = 1
          if (out > .6 && !this.told) { this.told = true; this.kit.say('vf-ram', true) }
        }
        return share > enough
      },
      joy: 2.8,
      finish: () => { this.told = false; trailer.coat.finish(0, V(-1, 1.2, -1), 4.2) },
      lens: (eye, aim) => {
        this.L(1.25, 1.85, mid + .3 + slow, eye); this.L(8.6, 1.15, mid - .1 + slow, aim)
        return 50
      },
    }
  }

  // ---------- part 3: a warm shower for three calves and a ram ----------
  private showerStage(): Stage {
    const { crew, calves, ram } = this, list = [...(calves?.beasts ?? []).map((b, i) => ({ b, coat: calves!.coats[i], tall: .62, long: .55, ram: false })), ...(ram ? [{ b: ram.beasts[0], coat: ram.coats[0], tall: .55, long: .45, ram: true }] : [])]
    const S = V(), front = face(V(), V(0, 0, 1), .6, .4), ends = [face(V(), V(0, 0, 1), .6, .4), face(V(), V(0, 0, 1), .6, .4)], rub = newBrush(), own = newBrush(), goal = V()
    // The first calf has all the time in the world. Then the others know how it goes, and so does he.
    const foamed = () => k ? 1.5 : 2.6, rinsed = () => k ? 1.7 : 2.8, shaken = () => k ? 1.8 : 2.2
    let k = 0, step: 'come' | 'foam' | 'rinse' | 'shake' = 'come', since = 0, worked = 0
    // Whether the ram has come out of the trailer.
    let out = false
    const turn = (s: typeof step) => { step = s; since = worked = 0 }
    return {
      line: 'vf-calf',
      enter: jumped => {
        k = 0; turn('come'); out = jumped
        if (jumped) list.forEach((q, i) => this.queue(q.b, i))
        this.L(-.6, 0, 2.6, S)
        crew.washers[0].use('foamer'); crew.washers[1].use('lance'); crew.washers[1].nozzle = 3
        crew.go(0, S.x - 1.6, S.z + 1.2); crew.go(1, S.x + 2.1, S.z + .1)
        this.kit.say('vf-calf')
      },
      settle: () => list.forEach((q, i) => { q.coat.clean(); this.set(q.b, 6.9, dry(i), -1.2); q.b.air = q.b.tuck = 0 }),
      update: dt => {
        const [w, h] = crew.washers, { wish } = crew, q = list[k]
        since += dt
        // He climbs down behind the lens and is the last in the row.
        if (!out && this.trip >= 1) { out = true; list.forEach((q, i) => { if (q.ram) this.queue(q.b, i) }) }
        // Whoever waits hops on the spot and wants to be next. Whoever is clean goes round the button and stands at the side.
        list.forEach(({ b, ram }, p) => {
          if (ram && !out) return
          b.shake = 0; b.wag = 1
          if (p > k) { const [x, z] = this.row(p - k - 1); this.trot(b, x + .06 * Math.sin(this.clock + p), z, dt, 2.6, Math.PI / 2); b.look = 1; b.lookX = S.x; b.lookY = S.y + 1; b.lookZ = S.z; b.air = Math.max(0, .16 * Math.sin(this.clock * 6 + p * 2)) * +(Math.sin(this.clock * .9 + p * 1.7) > .55); b.perk = 1 }
          // First back to the belt and then along it, behind the one who holds the lance.
          else if (p < k) { const u = b.x - site.x, back = u < 1 && b.z - site.z > .75, round = u < 5.9; this.trot(b, back ? .5 : 6.9, back ? .35 : round ? .35 : dry(p), dt, 2.8, round ? undefined : -1.2); b.look = .5; b.air = Math.max(0, .22 * Math.sin(this.clock * 7 + p)) * +(Math.sin(this.clock * .7 + p) > .3); b.perk = 1 }
        })
        if (!q) return true
        const { b, coat, tall, long } = q
        this.spot.set(S.x, S.y + tall, S.z + .2)
        this.press('shower', this.there)
        front.at.set(S.x, S.y + tall * .92, S.z); front.wide = long; front.high = tall * .42
        // Each jet ends at whoever stands in it.
        for (const i of both) { ends[i].at.copy(front.at); ends[i].normal.copy(crew.hands[i].tip).sub(front.at).setY(0).normalize() }
        const press = wish.press
        if (step === 'come') {
          const far = this.trot(b, S.x - site.x, S.z - site.z, dt, q.ram ? 4.2 : 3.6, Math.PI / 2)
          b.look = .4
          crew.look[0].copy(front.at); crew.look[1].copy(front.at)
          // Nothing begins before the lens is there.
          if (far < .12 && since > .4 && this.trip >= 1) { turn('foam'); w.jump(-.8, .4) }
        } else if (step === 'foam' || step === 'rinse') {
          // It leans into the warm water, shuts its eyes, and its tail goes round.
          const foams = step === 'foam'
          this.trot(b, S.x - site.x + w.u * .05, S.z - site.z + .02 * Math.sin(this.clock * 9) * press, dt, 1, Math.PI / 2)
          b.look = .8; b.lookX = crew.at[0].x; b.lookY = crew.at[0].y + 1.4; b.lookZ = crew.at[0].z
          b.blink = clamp(.62 + .3 * Math.sin(this.clock * 1.3)) * press; b.chew = press; b.perk = 0; b.twist = -.06 * press + .03 * Math.sin(this.clock * 8) * press
          // The animal is seen through the water.
          w.power = 1; w.mist = h.mist = .3
          w.aim(dt, wish, front, { coat, part: 0 }, 1.2)
          if (since > .4) w.target.x += Math.sin(this.clock * 3) * long * .6
          crew.goal[0].set(S.x + w.u * long * .5 - 1.6, 0, S.z + 1.25)
          worked += dt * press
          crew.work(0, dt, press, [], ends[0])
          goal.copy(w.target)
          if (press > .1) {
            ball(rub, goal, .42)
            const got = coat.stroke(onto(rub, coat.toWorld, coat.toRest, own), dt * press, foams ? { foam: 5, take: [2.6, 2.2, 0, 0] } : { rinse: 14, water: 6, take: [8, 8, 0, 0] })
            this.washed += got.all
            if (foams && Math.random() < dt * 9) crew.water.heap(goal.x, goal.y + .1, goal.z + .3, (Math.random() - .5) * 1.4, .5, .5 + Math.random(), .7, .16, .8, .1)
            this.yard.pour(goal.x, goal.z + .2, .35, dt * (foams ? 1.2 : 4), clamp(got.all * 30), foams ? .8 : .3)
          }
          // Warm water from the other side as well.
          h.target.copy(front.at); h.target.x += .3 * Math.sin(this.clock * 1.7)
          crew.goal[1].set(S.x + 1.9, 0, S.z + .35)
          crew.work(1, dt, foams ? 0 : Math.max(crew.help, press) * .7, [], ends[1])
          if (!foams && press > .1) { ball(rub, front.at, .8); coat.stroke(onto(rub, coat.toWorld, coat.toRest, own), dt, { rinse: 2.2 + 3 * crew.help, water: 3, take: [3, 3, 0, 0] }) }
          if (q.ram && foams) coat.lather(clamp(worked * .3), .72)
          if (foams && worked > foamed()) { turn('rinse'); w.use('lance'); w.nozzle = 3; w.jump(-.6, .5) }
          else if (!foams && worked > rinsed()) { coat.finish(0, V(0, .5, 0), 2.4); turn('shake'); if (!k) this.kit.say('vf-shake', true); b.blink = 0; b.twist = 0 }
        } else {
          crew.look[0].copy(front.at); crew.look[1].copy(front.at)
          crew.work(0, dt, 0, [], ends[0]); crew.work(1, dt, 0, [], ends[1])
          b.look = 0
          // A breath, and then everything flies.
          b.shake = since > .55 && since < shaken() - .3 ? 1 : 0
          if (b.shake) {
            coat.shake(1 - Math.exp(-dt * 2.6))
            crew.fling(b.x, b.y + tall, b.z, .45, (q.ram ? 26 : 15) * Math.min(1, dt * 40), .5)
            if (since - dt <= .55) this.sound?.hit('shake', .8, 1)
            for (const i of both) if (!crew.giggle[i]) crew.splash(i)
          }
          if (since > shaken()) { k++; turn('come'); for (const o of crew.hands) o.mood = 'work'; w.use('foamer') }
        }
        return k >= list.length
      },
      joy: 1.8,
      // So far off that the two who come next are whole in the picture.
      // And so far to the right that no house stands behind anybody's face.
      lens: (eye, aim) => { this.L(-.25, 1.30, 7.2, eye); this.L(-1.05, .85, 2.4, aim); return 50 },
    }
  }

  /** Somebody trots to a place on his own legs. */
  private trot(b: Beast, x: number, z: number, dt: number, fast = 2.6, yaw?: number) {
    const dx = site.x + x - b.x, dz = site.z + z - b.z, far = Math.hypot(dx, dz), v = Math.min(fast, far * 3.2)
    b.vx += ((far > .03 ? dx / far * v : 0) - b.vx) * (1 - Math.exp(-dt * 7)); b.vz += ((far > .03 ? dz / far * v : 0) - b.vz) * (1 - Math.exp(-dt * 7))
    b.x += b.vx * dt; b.z += b.vz * dt
    const want = far > .35 ? Math.atan2(dx, dz) : yaw ?? b.yaw, off = want - b.yaw - 2 * Math.PI * Math.round((want - b.yaw) / (2 * Math.PI))
    b.yaw += off * (1 - Math.exp(-dt * 6))
    return far
  }

  /** The same, from one side of the belt to the other: round its end. */
  private around(b: Beast, x: number, z: number, dt: number, fast?: number, yaw?: number) {
    const u = b.x - site.x, v = b.z - site.z, far = z < site.line
    if (far ? v < -3.5 : v > -.4) this.trot(b, x, z, dt, fast, yaw)
    else this.trot(b, 7.0, u < 6.3 ? v : far ? -4.6 : .6, dt, fast)
  }

  // ---------- part 4: and then it is grandfather's turn ----------
  private grandpaStage(): Stage {
    const { crew, machine } = this, herd = [...this.calves?.beasts ?? [], ...this.ram?.beasts ?? []], { joi, aron } = crew, bed = { o: machine.root as T.Object3D, up: belt.high - .04, x: 0, z: 0 }, j = crew.hands[joi], from = -3.0, off = 2.4, tall = .87
    let since = 0, x = from, mode: 'climb' | 'ride' | 'up' = 'climb'
    const turn = (m: typeof mode) => { mode = m; since = 0 }
    return {
      line: 'vf-joi',
      enter: jumped => {
        turn('climb'); x = from
        machine.reach = .9; machine.close = 0; machine.low = 3.02
        for (const w of crew.washers) w.use(undefined)
        crew.go(joi, site.x + from + tall, site.z + site.line + 1.7); this.atButton(aron)
        bed.x = x + tall
        if (jumped) crew.carry[joi] = bed
        this.kit.say('vf-joi')
      },
      settle: () => {},
      update: dt => {
        const { wish } = crew, on = clamp(Math.max(wish.press, crew.pair ? crew.help : 0) * 1.1), at = crew.at[joi]
        since += dt
        // The clean ones look on from the other side of the belt.
        herd.forEach((b, i) => { this.around(b, 1.9 + .98 * i, -4.5, dt, 3, .1 - .12 * i); b.air = b.shake = 0; b.look = 1; b.lookX = at.x; b.lookY = at.y + .6; b.lookZ = at.z })
        this.spot.copy(machine.button).add(machine.root.position)
        crew.look[aron].copy(at).y += .8
        this.lean(aron, mode === 'ride' && on > .1)
        if (mode === 'climb') {
          // Onto the belt, and down on his back, feet first.
          crew.look[joi].set(at.x + 4, at.y + 1, at.z)
          j.mood = 'laugh'
          if (!crew.carry[joi] && crew.near(joi, .5)) { crew.carry[joi] = bed; crew.air[joi].v = 4; this.sound?.hit('click', 1, 1); since = 0 }
          if (crew.carry[joi]) j.lie = smooth((since - .45) / .7)
          if (crew.carry[joi] && since > 1.3 && crew.near(aron, .8)) turn('ride')
          return false
        }
        const inside = x > -1.6 && x < 1.25, wig = this.beard[joi]
        if (mode === 'ride') {
          this.press('joi', this.there)
          const before = machine.spin
          machine.spin += (on - machine.spin) * (1 - Math.exp(-dt * 4))
          if (on > .5 && before < .06) { machine.push(); this.sound?.hit('click', 1, 1) }
          machine.speed += (on * (inside ? .36 : .95) - machine.speed) * (1 - Math.exp(-dt * 4))
          x += machine.speed * dt; bed.x = x + tall
          crew.look[joi].set(at.x + 4, at.y + 1, at.z)
          j.mood = 'laugh'
          // Between the drums he goes round and round, laughing, and comes out with a beard.
          j.roll = inside ? j.roll + dt * 5.2 * machine.spin : j.roll + (2 * Math.PI * Math.round(j.roll / (2 * Math.PI)) - j.roll) * (1 - Math.exp(-dt * 5))
          if (inside) { j.wet = 1; if (x > .2 && !wig.visible) { wig.visible = true; wig.scale.setScalar(.01) } }
          if (x > off) { turn('up'); crew.carry[joi] = undefined; crew.go(joi, site.x + off + 1.1, site.z + site.line + 2.0); crew.air[joi].v = 3 }
        } else {
          machine.spin *= Math.exp(-dt * 3); machine.speed *= Math.exp(-dt * 3)
          j.lie = 1 - smooth(since / .6); j.roll = 0; j.mood = 'laugh'
          crew.look[joi].set(at.x + .4, at.y + 1.4, at.z + 4)
        }
        if (wig.visible) wig.scale.setScalar(wig.scale.x + (1 - wig.scale.x) * (1 - Math.exp(-dt * 6)))
        machine.close += (+(inside && mode === 'ride') - machine.close) * (1 - Math.exp(-dt * 6))
        machine.low += ((inside && mode === 'ride' ? 1.30 : 3.02) - machine.low) * (1 - Math.exp(-dt * 4))
        this.rub(dt, .4 * clamp(machine.spin), 1.0, .8, 0, 1)
        return mode === 'up' && since > .9
      },
      joy: .3,
      finish: () => { machine.spin = 0; machine.speed = 0; machine.close = 0; machine.low = 3.02; j.lie = j.roll = 0; crew.hands[aron].mood = crew.hands[joi].mood = 'laugh' },
      lens: (eye, aim) => {
        // The side from which the tractor was seen: before him while he lies down, and from where he comes out while the brushes turn, so none of them stands before him.
        const at = mode === 'climb' ? from : Math.min(x, off), by = smooth((at + 2.7) / 1.5), out = smooth((at - .6) / 1.6)
        this.L(-.4 + 5.6 * by + .9 * out, 1.95 - .25 * by + .2 * out, 4.7 - 1.4 * by + 1.8 * Math.sin(Math.PI * by) + 1.2 * out, eye); this.L(at * .9, .55 + .35 * out, site.line, aim)
        return 45
      },
    }
  }

  // ---------- the end ----------
  private endStage(): Stage {
    const { crew, calves, ram } = this
    // The ram and the calves in a row with the two of them, and everybody shines.
    const row = [...(ram?.beasts ?? []).map(b => ({ b, x: -2.4, z: 1.4, yaw: .5 })), ...(calves?.beasts ?? []).map((b, i) => ({ b, x: 6.4 - i * 1.25, z: .4 + .25 * i, yaw: .15 * i - .2 }))]
    // When the dance is over the lens stands still before them: then each of the calves looks out between two people, and none from behind a head.
    const page = [[-1.1, 1.4, .3], [6.9, .9, -.5], [4.77, .9, -.35], [1.27, 0, -.1]] as const
    return {
      enter: jumped => {
        for (const h of crew.hands) h.mood = 'cheer'
        for (const w of crew.washers) w.use(undefined)
        crew.go(0, site.x + 1.2, site.z + 3.4); crew.go(1, site.x + 2.6, site.z + 3.2)
        if (jumped) for (const { b, x, z, yaw } of row) this.set(b, x, z, yaw)
        for (const { b } of row) { b.look = 0; b.perk = 1 }
        for (const h of crew.hands) h.lie = h.roll = 0
        const beard = this.beard[crew.joi]; beard.visible = true; beard.scale.setScalar(1)
      },
      settle: () => {},
      update: dt => {
        const danced = this.kit.beat >= 12
        row.forEach(({ b, ...by }, i) => { const [x, z, yaw] = danced ? page[i + (ram ? 0 : 1)] : [by.x, by.z, by.yaw]; this.around(b, x, z, dt, danced ? 2.2 : 3.6, yaw); b.air = this.t < 6 ? Math.max(0, .20 * Math.sin(this.clock * 7 + i * 1.4)) : 0 })
        // The feast has a pair of its own: ours goes, and hands over the foam.
        if (this.kit.beat > 0 && crew.hands[0].root.visible) {
          const feast = this.ctx.root.getObjectByName('Celebration')?.getObjectByName('Cutscene · heroes')
          for (const i of both) {
            // It sits on the head the same way: all heads of one person are alike.
            const head = feast?.getObjectByName(crew.hands[i].hero.rig.name)?.getObjectByName('Head'), wig = this.beard[i].parent
            if (head && wig) head.add(wig)
            crew.hands[i].root.visible = false
          }
        }
        // The lens is on its way out to all of them when the blanket has them.
        if (this.t > closing - .3 && this.phase === 'drive') {
          this.phase = 'outro'
          this.score = Math.round(this.washed)
          const p = this.L(1.8, 0, 3.7), stands = Object.fromEntries(crew.hands.map(h => [h.hero.who, h.root.position])) as { aron: T.Vector3, joi: T.Vector3 }
          const win = { summary: tr('Everybody is clean!', 'Allir eru tandurhreinir!'), score: this.score, at: { x: p.x, z: p.z, yaw: Math.PI }, machine: this.massey.root, who: ['gudni', 'una', 'mundi'] as const, from: stands }
          this.kit.win(win)
        }
        return false
      },
      lens: (eye, aim) => { this.L(4.5, 2.6, 10.5, eye); this.L(-.4, 1.0, .5, aim); return 50 },
    }
  }

  // ---------- every frame ----------
  update(dt: number, input: Drive) {
    const { ctx, crew, kit, machine } = this
    // The lens stands still here: the grass keeps one tone while the great gust goes through it.
    gusts.uniforms.silvering.value = 0
    this.clock += dt; this.t += dt; this.soft += dt
    const playing = kit.playing && this.phase === 'drive', waited = crew.idle
    if (playing && !this.awake) { this.awake = true; for (const h of crew.hands) h.mood = 'work' }
    if (playing) kit.steps(this.part, this.parts)
    crew.read(dt, input, playing)
    const stage = this.stages[this.part]
    if (stage.line && this.party <= 0 && waited < lineAgain && crew.idle >= lineAgain) kit.say(stage.line)
    if (this.party > 0) {
      this.party -= dt
      if (this.party <= 0) this.start(this.part + 1, false)
    } else if (stage.update(dt)) this.finished()
    crew.step(dt, playing)
    machine.update(dt)
    this.laundry.update(dt)
    this.yard.update(dt)
    this.puddle.update(dt)
    for (const t of [this.massey, this.trailer]) { t.coat.update(dt); t.coat.sheet.update(dt); t.suds.mesh.visible = t.coat.foam > .002 }
    for (const b of [this.calves, this.ram]) if (b?.root.visible) b.update(dt, this.eyes, this.floor)
    // ---- the lens
    const angle = this.stages[this.part].lens(this.eyeGoal, this.gazeGoal), k = this.fresh ? 1 : 1 - Math.exp(-dt * (1.4 + 2.8 * clamp(this.soft / 2.5)))
    if (this.trip < 1) {
      // To the next place in one calm flight, over everybody's heads.
      this.trip = Math.min(1, this.trip + dt / way)
      const u = smooth(this.trip), over = Math.sin(Math.PI * u)
      this.want.fov = angle
      turnViews(this.left, this.want, u, this.now)
      this.eye.y += 2.8 * over ** .7; this.gaze.y += .3 * over
      this.fov.x = this.now.fov; this.fov.v = 0
    } else { this.eye.lerp(this.eyeGoal, k); this.gaze.lerp(this.gazeGoal, k) }
    // Never through anybody's head: the lens goes round whoever stands in its way.
    for (const i of both) {
      const o = this.crew.at[i], dx = this.eye.x - o.x, dz = this.eye.z - o.z, d = Math.hypot(dx, dz)
      if (d < .95 && this.eye.y > o.y - .3 && this.eye.y < o.y + 2.3) { this.eye.x = o.x + (d > .01 ? dx / d : 1) * .95; this.eye.z = o.z + (d > .01 ? dz / d : 0) * .95 }
    }
    const low = this.floor(this.eye.x, this.eye.z) + .45
    if (this.eye.y < low) this.eye.y = low
    if (this.fresh) { this.fov.x = angle; this.fresh = false }
    if (this.peek) { const p = this.peek; ctx.draw(this.L(p[0], p[1], p[2], this.v), this.L(p[3], p[4], p[5], this.w), p[6], dt); return }
    ctx.draw(this.eye, this.gaze, this.fov.to(angle, dt), dt)
  }

  dispose() {
    gusts.uniforms.silvering.value = 1
    this.crew.dispose(); this.machine.dispose(); this.yard.dispose(); this.laundry.dispose(); this.puddle.dispose()
    for (const b of [this.calves, this.ram]) b?.dispose()
    for (const t of [this.massey, this.trailer]) { t.suds.dispose(); t.coat.sheet.dispose() }
    // The tractor, the trailer and the washing place stay in the scene: the stage gives them back.
    this.undo()
  }
}
const own2 = newBrush()
/** What the other one wants: only water, his aim finds its own way. */
const mate = { ...still }
/** What stands in for a machine whose file is not here. */
function box(long: number, high: number, wide: number, hex: number) {
  const g = new T.Group()
  g.add(new T.Mesh(new T.BoxGeometry(wide, high * .6, long).translate(0, high * .5, 0), new T.MeshStandardMaterial({ color: hex })))
  return g
}
export const begin = (ctx: FieldContext, resume: boolean) => new BathDay(ctx, resume)
