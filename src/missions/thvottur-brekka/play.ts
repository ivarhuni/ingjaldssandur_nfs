import * as T from 'three'
import { missionKit, type KitShot } from '../../mission-kit'
import { makeHeroes } from '../../story-acting-rig'
import type { FieldContext } from '../../field'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import type { Washable } from '../../coat'
import { tr } from '../../i18n'
import { Borrowed, DirtyHouse, panes, rest, roof, south, tidied, yard } from '../../coat-house'
import { Pump, Scaffold } from '../../coat-props'
import { Parlour } from '../../coat-room'
import { Lift } from '../../coat-lift'
import { Slabs } from '../../coat-slabs'
import { Hose } from '../../coat-hose'
import { Mural, muralHigh } from '../../coat-mural'
import { Water } from '../../coat-water'
import { Washer, face, type Face, type Target } from '../../coat-wash'
import type { WashState } from '../../coat-sound'
import { Aim, type Wish } from '../../hands-aim'
import { Worker, Spring } from '../../hands-worker'
import { gusts } from '../../meadow-gusts'
import { words } from './words'
import { closing } from '../../closing'

// Stóri þvotturinn: Brekka is washed before the family comes. Everything happens in one
// place that turns from grey to white while one looks at it, and stays so. Five steps,
// one pedal: the wall to the road, the long wall, the windows, the roof, and in the end the
// wall of the barn: under its moss is a picture that grandfather painted when he was seven.

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const soft = (u: number) => { const k = clamp(u); return k * k * (3 - 2 * k) }
type Who = 0 | 1
const both = [0, 1] as const
interface Carry { o: T.Object3D, up: number, x: number, z: number }

/** One piece of the work. It knows where people stand, what they do and what the lens sees. */
interface Stage {
  /** It begins. jumped: nobody walked here, so everybody is simply there. */
  enter(jumped: boolean): void
  /** True when it is done. */
  update(dt: number, wish: Wish, help: number): boolean
  /** Sets the lens and returns its angle. */
  lens(eye: T.Vector3, aim: T.Vector3): number
  /** What a part leaves behind when it was done in another visit. */
  settle(): void
  /** What is said once more to whoever waits. */
  readonly line?: string
  /** Seconds of joy at its end, what happens then, and every frame while it lasts, t seconds in. */
  readonly joy?: number
  finish?(): void
  after?(t: number, dt: number): void
}
/** Seconds without a pedal until the key is shown again, the line is said again, and the work goes on by itself. */
const signAgain = 6, lineAgain = 12, byItself = 20
/** Seconds of a hop onto the scaffold, into the basket and down again. */
const hop = .7
/** The way of the lens to each part: how far out from the house and how high it swings. */
const arcs = [[0, 0], [3.5, 1.2], [1.4, 1.4], [0, 3.6], [0, 0], [0, 0]] as const

/** What there is to wash in each part. */
const jobs = [
  () => tr('Wash the wall of the house', 'Þvoið húsvegginn'), () => tr('Wash the long wall from the platform', 'Þvoið langa vegginn af pallinum'),
  () => tr('Wash the windows', 'Þvoið gluggana'), () => tr('Wash the roof', 'Þvoið þakið'), () => tr('Rinse the wall of the barn', 'Skolið hlöðuvegginn'),
]
class Wash implements MissionField {
  phase: MissionField['phase'] = 'drive'
  get errand() { return jobs[Math.min(this.part, jobs.length - 1)]() }
  readonly parts = 5
  score = 0
  private readonly kit
  private readonly house: DirtyHouse
  private readonly parlour = new Parlour()
  private readonly water: Water
  private readonly pump = new Pump()
  private readonly scaffold = new Scaffold()
  private readonly lift = new Lift()
  private readonly slabs: Slabs
  /** The picture on the barn. */
  private readonly mural: Mural
  /** Puts back what stood where the scaffold rolls. */
  private readonly untidy: () => void
  private readonly hose: Hose
  private readonly hands: [Worker, Worker]
  private readonly washers: [Washer, Washer]
  private readonly aimer = new Aim()
  private readonly still: Wish = { x: 0, y: 0, press: 0, own: false, item: false, boost: false, jump: false, back: false }
  private readonly alone: Wish = { ...this.still, press: .6 }
  /** What the other one wants: only water, his aim finds its own way. */
  private readonly mate: Wish = { ...this.still }
  /** Where each of them wants to stand, the way there, and what carries him. */
  private readonly goal = [V(), V()]
  private readonly at = [V(), V()]
  private readonly pace = [V(), V()]
  private readonly way: T.Vector3[][] = [[], []]
  private readonly look = [V(), V()]
  private readonly carry: (Carry | undefined)[] = [undefined, undefined]
  /** A hop up or down: from where, and how far it has come. */
  private readonly left = [V(), V()]
  private readonly hopped = [1, 1]
  private readonly giggle = [0, 0]
  private readonly eye = V()
  private readonly gaze = V()
  private readonly eyeGoal = V()
  private readonly gazeGoal = V()
  private readonly fov = new Spring(43, 30, 11)
  private readonly tap = V()
  private readonly v = V()
  private readonly w = V()
  private fresh = true
  private soft = 0
  private t = 0
  private idle = 0
  private part = 0
  private party = 0
  private tractor = 0
  private readonly stages: Stage[]
  private readonly noise: WashState = { jet: 0, wall: 0, dirt: 0, foam: 0, tin: 0, squeak: 0, pump: 0 }
  /** For pictures: a lens of one's own, in metres of the house. */
  peek?: readonly [number, number, number, number, number, number, number]

  /** The step he is in, for a later visit. 0 is the beginning. */
  get reached() { return this.part ? Math.min(this.part + 1, this.parts) : 0 }
  constructor(private readonly ctx: FieldContext, _resume: boolean) {
    const { root, ground, light, winter } = ctx
    this.kit = missionKit(ctx)
    this.kit.words(words)
    const house = this.house = new DirtyHouse(root, light, winter)
    house.root.add(this.parlour.root)
    this.untidy = tidied(root, 'Farms · Brekka yard', ['barrow', 'ball', 'bicycle'])
    const water = this.water = new Water(ground, 2)
    this.slabs = new Slabs((x, z, out) => {
      const p = this.v.set(x, 0, z).applyMatrix4(house.coat.toRest), ax = Math.abs(p.x), az = Math.abs(p.z)
      out.roof = false; out.sx = out.sz = 0
      if (ax < 3.86 && az < 7.1) {
        // The hipped roof: the nearer edge decides.
        const long = 3.78 - ax, end = (7.03 - az) / 1.06, d = Math.min(long, end)
        out.roof = true
        out.y = this.w.set(p.x, 5.42 + 1.27 * clamp(d / 3.78), p.z).applyMatrix4(house.coat.toWorld).y
        this.w.set(long < end ? Math.sign(p.x) : 0, 0, long < end ? 0 : Math.sign(p.z)).transformDirection(house.coat.toWorld)
        out.sx = this.w.x; out.sz = this.w.z
      } else out.y = ground(x, z)
    }, (x, y, z, size, heard) => {
      for (let i = 0; i < 9; i++) { const a = i * .7; water.flake(x, y + .1, z, Math.cos(a) * (1 + Math.random()), 1 + 1.6 * Math.random(), Math.sin(a) * (1 + Math.random()), .02 + .03 * Math.random(), i % 2 ? 0x4c6420 : 0x35261a, 9) }
      if (heard) this.sound?.hit('slap', .35 + .5 * size, 1)
    })
    // The barn stays where it is: the picture is a skin on its wall to the yard.
    const barn = new Borrowed(root, 'Farms · brekka-garage')
    barn.back()
    const at = V(-3.66, 1.0, 10.6).applyMatrix4(barn.place), beside = V(-3.7, 0, 6).applyMatrix4(barn.place)
    at.y = Math.max(ground(at.x, at.z), ground(beside.x, beside.z)) + .22
    const mural = this.mural = new Mural(at, Math.atan2(barn.place.elements[8], barn.place.elements[10]) - Math.PI / 2)
    root.add(mural.root)
    mural.root.updateWorldMatrix(true, true)
    this.barn = [mural.coat]
    const off = V(0, 0, 1).transformDirection(mural.root.matrixWorld)
    this.hose = new Hose(22, ground)
    root.add(water.root, this.pump.root, this.scaffold.root, this.hose.mesh, this.lift.root, this.lift.basket, this.slabs.mesh)
    const pair = makeHeroes('bale'), first = ctx.driverHero?.() ?? 'aron', second = first === 'aron' ? 'joi' : 'aron'
    this.hands = [new Worker(pair[first]), new Worker(pair[second])]
    for (const h of this.hands) root.add(h.root)
    this.washers = [new Washer(ctx, this.hands[0], water, 0), new Washer(ctx, this.hands[1], water, 1)]
    for (const w of this.washers) w.onMoss = (at, area) => {
      const size = .30 + Math.min(.55, area * 1.4), k = .5 + .7 * Math.random()
      if (this.part === 3) this.slabs.drop(at.x, at.y, at.z, size)
      else if (this.part === 4) this.slabs.drop(at.x + off.x * .14, at.y, at.z + off.z * .14, size, off.x * k, .3, off.z * k)
    }
    // Every tool stands in the scene once, so nothing has to link later.
    const shelf = new T.Group()
    shelf.name = 'Shelf of tools'
    for (const w of this.washers) shelf.add(...w.ready('lance', 'wiper'))
    shelf.visible = false
    root.add(shelf)
    this.put(this.pump.root, 7.6, 11.6, 2.4)
    this.put(this.scaffold.root, 5.7, 4, 0)
    this.trail(4.5)
    this.stages = [this.wallStage(), this.scaffoldStage(), this.paneStage(), this.roofStage(), this.barnStage(), this.endStage()]
    // No picture from before is kept: once the house is white, the last thing anybody sees is a white house.
    this.start(0, true)
    this.kit.film(this.opening())
  }
  private get sound() { return this.washers[0].sound }

  // ---------- places ----------
  /** A place of the house on the ground. */
  private g(x: number, z: number, up = 0, out = V()) { this.house.at(x, 0, z, out); out.y = this.ctx.ground(out.x, out.z) + up; return out }
  private put(o: T.Object3D, x: number, z: number, yaw: number) { this.g(x, z, 0, o.position); o.rotation.y = yaw + this.turn }
  /** The way the house is turned. */
  private get turn() { const m = this.house.root.matrixWorld.elements; return Math.atan2(m[8], m[10]) }
  private park(z: number) { this.tractor = z; this.put(this.lift.root, 9.9, z, 0) }
  /** The tractor at rest, with the basket low beside it. */
  private trail(z: number) { this.park(z); this.g(12.7, z + 3.2, .45, this.lift.want) }

  /** From the yard to the grey house, and then the two of them before it: the lens goes round them into the view play begins in. No water before that. */
  private opening(): KitShot[] {
    const { house } = this, from = (x: number, y: number, z: number) => { const p = house.at(x, y, z); return () => p }
    return [
      { secs: 4.6, from: { eye: from(22, 12, 28.5), aim: from(1.5, 2, 0), fov: 40 }, to: { eye: from(13, 5.5, 20), aim: from(0, 2.6, 3), fov: 44 }, ease: 'soft', say: 'wb-1' },
      { secs: 4.2, from: { eye: from(4.3, 1.1, 13.2), aim: from(-.4, 1.2, 9.0), fov: 44 }, to: { eye: from(2.4, 1.3, 14.6), aim: from(.2, 1.8, 7.0), fov: 43 }, join: .9, begin: () => { this.hands[0].mood = 'cheer'; this.hands[1].mood = 'cheer' } },
    ]
  }
  /** The film is over and the work has begun. */
  private awake = false

  // ---------- parts ----------
  advance() {}
  skipTo(part: number) {
    // Whoever comes back later does not hear the film's line again.
    this.kit.cuts.leave(); this.kit.host.hush()
    for (let k = 0; k < part - 1; k++) this.stages[k].settle()
    this.start(clamp(part - 1, 0, this.stages.length - 1), true)
  }
  private start(k: number, jumped: boolean) {
    this.part = Math.min(k, this.stages.length - 1)
    this.t = 0; this.party = 0; this.soft = 0; this.trip = jumped ? 1 : 0
    this.leave.eye.copy(this.eye); this.leave.gaze.copy(this.gaze)
    // Whoever does nothing at all need not wait again at every step.
    if (this.idle < byItself) this.idle = 0
    for (const h of this.hands) h.mood = 'work'
    for (const w of this.washers) { w.power = w.spread = 1; w.mist = .6; w.least = .06; w.lo = -1; w.hi = 1 }
    this.kit.guide.clear()
    this.knows = false
    if (jumped) { this.carry[0] = this.carry[1] = undefined; this.hopped[0] = this.hopped[1] = 1 }
    this.stages[this.part].enter(jumped)
    if (jumped) this.there()
  }
  /** Nobody walked here: they are simply where they want to be, and the lens is with them. */
  private there(yaw = 0) {
    for (const i of both) {
      this.way[i].length = 0
      const c = this.carry[i]
      if (c) this.ride(c, this.at[i])
      else this.at[i].copy(this.goal[i])
      this.pace[i].set(0, 0, 0); this.hands[i].place(this.at[i].x, this.at[i].y, this.at[i].z, yaw)
    }
    this.trip = 1
    this.fresh = true
  }
  private finished() {
    const stage = this.stages[this.part]
    stage.finish?.()
    // The barn was the last of it: the picture is clean, though they still look at it.
    if (this.part === this.stages.length - 2) this.kit.won(Math.round(this.washers[0].washed + this.washers[1].washed))
    this.sound?.hit('ding')
    for (const h of this.hands) h.mood = 'cheer'
    this.t = 0
    this.party = stage.joy ?? 1.7
    this.kit.guide.clear()
  }

  // ---------- people ----------
  /** Sends somebody to a place of the house, by way of others. */
  private go(i: Who, x: number, z: number, ...by: [number, number][]) { this.g(x, z, 0, this.goal[i]); this.way[i] = by.map(([a, b]) => this.g(a, b)) }
  private ride(c: Carry, out: T.Vector3) {
    c.o.updateWorldMatrix(true, false)
    return out.set(c.x, c.up, c.z).applyMatrix4(c.o.matrixWorld)
  }
  /** Up onto something that carries him, in one hop. */
  private board(i: Who, c: Carry) { this.carry[i] = c; this.way[i].length = 0; this.left[i].copy(this.at[i]); this.hopped[i] = 0; this.sound?.hit('click', .8) }
  /** Down from it, to a place on the ground. */
  private alight(i: Who, x: number, z: number) { this.carry[i] = undefined; this.go(i, x, z); this.left[i].copy(this.at[i]); this.hopped[i] = 0 }
  private walk(i: Who, dt: number) {
    const c = this.carry[i], at = this.at[i]
    if (c) { this.ride(c, at); this.goal[i].copy(at) }
    if (this.hopped[i] < 1) {
      const u = this.hopped[i] = Math.min(1, this.hopped[i] + dt / hop), to = c ? at : this.goal[i]
      const y = T.MathUtils.lerp(this.left[i].y, to.y, soft(u * 1.15)) + .42 * Math.sin(Math.PI * u)
      at.lerpVectors(this.left[i], to, soft(u)); at.y = y
      this.pace[i].set(0, 0, 0)
      return
    }
    if (c) return
    const next = this.way[i][0] ?? this.goal[i], v = this.pace[i], dx = next.x - at.x, dz = next.z - at.z, far = Math.hypot(dx, dz)
    if (this.way[i].length && far < .8) this.way[i].shift()
    const last = !this.way[i].length, top = 5.2, want = Math.min(top, last ? far * 5 : top), k = 1 - Math.exp(-dt * 9)
    v.x += ((far > .01 ? dx / far * want : 0) - v.x) * k; v.z += ((far > .01 ? dz / far * want : 0) - v.z) * k
    at.x += v.x * dt; at.z += v.z * dt
    at.y = this.ctx.ground(at.x, at.z)
  }
  private near(i: Who, far = 1.1) { return !this.way[i].length && this.hopped[i] >= 1 && Math.hypot(this.at[i].x - this.goal[i].x, this.at[i].z - this.goal[i].z) < far }
  /** He is up and stands. */
  private aboard(i: Who) { return !!this.carry[i] && this.hopped[i] >= 1 }

  // ---------- the hands ----------
  private work(i: Who, dt: number, press: number, f: Face) {
    const w = this.washers[i]
    this.look[i].copy(w.target)
    w.work(dt, press, this.part === 4 ? this.barn : this.coats, f)
    w.hear(this.noise, this.part === 3 ? .5 : 0)
    // Whoever stands in the water gets wet, and finds it wonderful.
    const o = 1 - i as Who, p = this.v.copy(this.at[o])
    p.y += .8
    if (w.press > .4 && w.kind === 'lance' && !this.giggle[o]) {
      p.sub(this.hands[i].tip)
      const along = p.dot(this.hands[i].way)
      if (along > .5 && along < Math.min(9, w.hit.far + .3) && p.addScaledVector(this.hands[i].way, -along).length() < .42) this.splash(o)
    }
  }
  private splash(i: Who) {
    this.giggle[i] = 2.1
    this.hands[i].wet = 1
    this.sound?.hit('slap', .8, 1.3)
    const p = this.at[i]
    for (let k = 0; k < 26; k++) { const a = Math.random() * 7; this.water.drop(p.x, p.y + .5 + Math.random() * .8, p.z, Math.cos(a) * 3 * Math.random(), 1 + 3 * Math.random(), Math.sin(a) * 3 * Math.random(), .9, .012) }
  }
  private readonly coats: DirtyHouse['coat'][] = []
  private readonly barn: readonly Washable[]
  /** What the pedal does now: shown until he has done it, and again when he has forgotten it for a while. */
  private press(id: string) {
    if (this.idle > 0 && (!this.knows || this.idle > signAgain)) this.kit.guide.step(id, { key: 'throttle', press: 'hold', at: () => this.washers[0].spot, waited: this.idle > signAgain, after: [signAgain, 999] })
    else if (this.idle <= 0) { this.kit.guide.clear(); this.knows = true }
  }
  private knows = false
  /** The second seat is taken and sleeps. */
  private lone(help: number) { const pedals = this.ctx.pedals?.(); return !!pedals && pedals.length > 1 && help < .1 }
  /** The other one aims by himself. */
  private assist(w: Washer, dt: number, help: number, f: Face, target: Target, speed: number) { this.mate.press = help; w.aim(dt, this.mate, f, target, speed) }

  // ---------- step 1: the wall to the road ----------
  private wallStage(): Stage {
    const { house, washers, goal } = this, wall = face(house.at(0, 2.66, 6.84), house.way(0, 0, 1), 3.3, 2.42), mine: Target = { coat: house.coat, part: south, lead: V(.5, 0, 0) }, his: Target = { coat: house.coat, part: south, lead: V(-.8, 0, 0) }
    const out = house.way(0, 0, 1), side = house.way(1, 0, 0)
    // The middle of the wall goes first, and then each his own half: nothing dark is left standing between them.
    const middle = [V(.4, .6, 6.84), V(-.6, .8, 6.84), V(0, 1.5, 6.84), V(-.7, 1.9, 6.84), V(0, 2.6, 6.84)]
    let slow = .2, tall = 0, played = 0, open = false, fade = 0
    // He stands a little beside what he washes, so the lens sees it over his shoulder; the other one always on his left.
    const stand = () => { const x = .95 + slow * 1.2; this.g(x, 10.1, 0, goal[0]); this.g(x - 2.6, 9.5, 0, goal[1]) }
    return {
      line: 'wb-2',
      enter: () => {
        slow = .2; tall = played = fade = 0; open = false
        for (const w of washers) { w.use('lance'); w.nozzle = 2 }
        washers[0].jump(.2, .1); washers[1].jump(-.45, -.1)
        stand()
      },
      settle: () => house.coat.clean(south),
      update: (dt, wish, help) => {
        const [w, h] = washers
        this.press('wash-1')
        if (this.awake && played < 3 && (played += dt) >= 3) this.kit.say('wb-2')
        // Whoever has nobody beside him washes broader and quicker.
        const lone = this.lone(help)
        w.power = h.power = lone ? 2 : 1.4; w.spread = h.spread = lone ? 2.1 : 1.65
        if (!open && middle.every(p => house.coat.around(south, p, .7) < .2)) { open = true; fade = .9 }
        // The last dark bits of it go by themselves: nothing is left standing between the two.
        if (fade > 0) { fade -= dt; for (const p of middle) house.coat.polish(south, p, .8, dt * 1.3) }
        const x = this.rest(w.spot).x
        // His half is the right one: he looks there first, so they do not both go to the left.
        mine.lead!.x = open ? Math.max(.5, 1.7 - x) : .4 - x; his.lead!.x = open ? -.8 : -.5 - this.rest(h.spot).x
        w.aim(dt, wish, wall, mine, lone ? 1.9 : 1.3)
        slow += (w.u - slow) * (1 - Math.exp(-dt * 1.6)); tall += (w.v - tall) * (1 - Math.exp(-dt * 1.2))
        stand()
        this.work(0, dt, wish.press, wall)
        h.hi = Math.max(-.95, w.u - .22)
        this.assist(h, dt, help, wall, his, 1.05)
        this.work(1, dt, help, wall)
        return house.coat.share(south) > .93
      },
      finish: () => house.coat.finish(south, this.rest(washers[0].spot)),
      lens: (eye, aim) => {
        eye.copy(this.at[0]).addScaledVector(out, 4.7).addScaledVector(side, .5)
        eye.y = this.ctx.ground(eye.x, eye.z) + 1.25 + .15 * tall
        aim.copy(house.at(slow * 1.2, 1.9 + .25 * tall, 6.8))
        return 43
      },
    }
  }
  private rest(p: T.Vector3) { return p.clone().applyMatrix4(this.house.coat.toRest) }

  // ---------- step 2: the long wall, from a scaffold that rolls ----------
  private scaffoldStage(): Stage {
    const { house, washers, scaffold } = this, wall = face(house.at(3.6, 2.66, 0), house.way(1, 0, 0), 6.3, 2.42), target: Target = { coat: house.coat, part: yard, lead: V(0, 0, 1.1) }
    const decks: [Carry, Carry] = [{ o: scaffold.root, up: scaffold.deck, x: -.08, z: -.58 }, { o: scaffold.root, up: scaffold.deck, x: -.08, z: .56 }]
    const p = V(), was = V(), first = 4.0, last = -5.1
    let z = first, speed = 0, slow = -.8, aloft = 0
    const steps = () => { for (const s of [-2.4, -1.5, -.6]) house.coat.polish(rest, p.set(4.4, .1, s), 1.3) }
    return {
      enter: jumped => {
        z = first; speed = 0; slow = -.8; aloft = +jumped
        for (const w of washers) { w.use('lance'); w.nozzle = 3 }
        washers[0].jump(-.72, .3); washers[1].jump(-.95, -.2)
        this.go(0, 6.7, first - .3, [6.0, 9.2]); this.go(1, 6.7, first + 1, [5.0, 9.4])
        if (jumped) for (const i of both) this.carry[i] = decks[i]
      },
      settle: () => { house.coat.clean(yard); steps(); this.put(scaffold.root, 5.7, last, 0) },
      update: (dt, wish, help) => {
        const [w, h] = washers
        for (const i of both) if (!this.carry[i] && this.near(i, .9)) this.board(i, decks[i])
        const here = this.aboard(0)
        aloft = clamp(aloft + (here && this.aboard(1) ? dt / 1.4 : 0))
        this.press('wash-2')
        // They have learnt it on the first wall: from here on they take more at a time.
        for (const q of washers) { q.power = 2.3; q.spread = 2.3 }
        w.aim(dt, here ? wish : this.still, wall, target, 2.8)
        slow += (w.u - slow) * (1 - Math.exp(-dt * 1.2))
        // It rolls along by itself, slowly, when the work has gone on ahead of it.
        const ahead = clamp(-w.u * 6.3 + .3, last, first) - z, far = Math.max(0, Math.abs(ahead) - .8)
        speed += (Math.sign(ahead) * Math.min(1.9, far * 1.9) - speed) * (1 - Math.exp(-dt * 3))
        if (here && this.aboard(1)) z += speed * dt
        was.copy(scaffold.root.position)
        this.put(scaffold.root, 5.7, z, 0)
        scaffold.update(dt, Math.sign(speed) * Math.hypot(was.x - scaffold.root.position.x, was.z - scaffold.root.position.z))
        this.work(0, dt, here ? wish.press : 0, wall)
        h.hi = Math.max(-.95, w.u - .06); h.lo = Math.max(-1, w.u - .42)
        this.assist(h, dt, this.aboard(1) ? help : 0, wall, target, 2.5)
        this.work(1, dt, this.aboard(1) ? help : 0, wall)
        return house.coat.share(yard) > .925
      },
      finish: () => { house.coat.finish(yard, this.rest(washers[0].spot), 9); steps() },
      lens: (eye, aim) => {
        // Lower while they still walk to it and climb.
        const up = soft(aloft)
        this.g(9.1, z + 2.9, 3.2 + .7 * up, eye)
        aim.copy(house.at(3.6, 1.2 + 1.5 * up + .2 * washers[0].v * up, z - 1.0 - slow * .5))
        return 58
      },
    }
  }

  // ---------- step 3: the windows, and who is behind one of them ----------
  private paneStage(): Stage {
    const { house, washers, parlour } = this, wall = face(house.at(3.6, 1.48, -1.42), house.way(1, 0, 0), 3.75, .62), mine: Target = { coat: house.coat, part: panes, lead: V(0, 0, .6) }, his: Target = { coat: house.coat, part: panes, lead: V() }
    const seen = [false, false, false, false], spot = V(), someone = parlour.granny.root, beyond = -9.2
    const where = (w: Washer) => -1.42 - w.u * 3.75, along = (z: number) => (-1.42 - z) / 3.75
    /** The window each of them wipes: the first one his own, the other one the next that is still grey. When only one is left they share it. */
    const at: [number, number] = [0, 1]
    const nearest = (z: number, any: boolean) => { let best = Infinity, k = at[0]; parlour.panes.forEach((p, i) => { const d = Math.abs(p.z - z); if ((any || !seen[i]) && d < best) { best = d; k = i } }); return k }
    const choose = (z: number, own: boolean) => {
      const k = at[0] = nearest(z, own), after = seen.findIndex((s, i) => !s && i > k), before = seen.lastIndexOf(false, k - 1)
      at[1] = after > 0 ? after : k > 0 && before >= 0 ? before : k
    }
    // Slowly over grey glass, at a run from one window to the next.
    const grey = (w: Washer) => { const z = where(w); return parlour.panes.some((p, i) => !seen[i] && Math.abs(p.z - z) < p.half + .12) }
    const pace = (w: Washer, slowly: number) => grey(w) ? slowly : 2.6
    /** Seconds in which the last of the dirt goes from a pane by itself. */
    const fades = [0, 0, 0, 0]
    // The first one to the left of his window and the other one to the right of it, so both and the glass are seen.
    // They go round the steps before the door and round the kennel.
    const stand = (i: Who) => {
      const p = parlour.panes[at[i]], q = parlour.panes[at[0]], left = q.z + q.half + .16
      let s = i ? p.z - p.half - .16 : left
      if (i && at[1] < at[0]) s = Math.max(s, left + .9)
      this.g(s > -2.65 && s < .05 || s < -4.7 ? 5.35 : 4.55, s, 0, this.goal[i])
    }
    let slow = 1.77, next = -.14, her = -1, said = false, close = 0, hello = -1, there = 0, rolls = 0
    // The scaffold rolls on past the corner of the house when nobody stands on it any more: nobody works inside it.
    const away = (dt: number) => {
      const { scaffold } = this, was = there
      if (this.carry[0] || this.carry[1] || this.hopped[0] < 1 || this.hopped[1] < 1) return
      rolls += (Math.min(1.5, (there - beyond) * 1.4) - rolls) * (1 - Math.exp(-dt * 2.5))
      there = Math.max(beyond, there - rolls * dt)
      this.put(scaffold.root, 5.7, there, 0)
      scaffold.update(dt, there - was)
    }
    return {
      line: 'wb-pane',
      enter: jumped => {
        for (const w of washers) w.use('wiper')
        washers[0].jump(-.95, .6); washers[1].jump(-.3, .6)
        seen.fill(false); fades.fill(0); choose(2, false)
        slow = parlour.panes[at[0]].z; next = parlour.panes[at[1]].z; her = -1; said = false; close = +jumped; hello = -1; rolls = 0; there = jumped ? beyond : this.rest(this.scaffold.root.position).z
        if (jumped) { stand(0); stand(1); this.way[0].length = this.way[1].length = 0; this.put(this.scaffold.root, 5.7, beyond, 0) }
        else { this.alight(0, 7.3, -3.2); this.alight(1, 7.3, -2.2) }
        this.walked[0] = this.walked[1] = jumped
        // Behind the grey nobody can be seen, and nobody stands there yet.
        someone.visible = false
        this.kit.say('wb-pane')
      },
      settle: () => { house.coat.clean(panes); someone.visible = true; this.put(this.scaffold.root, 5.7, beyond, 0) },
      update: (dt, wish, help) => {
        const [w, h] = washers, shared = at[0] === at[1], last = parlour.panes[at[0]]
        away(dt)
        if (close || this.walked[0] && this.walked[1] && this.near(0, 1.2) && this.near(1, 1.2)) close = Math.min(1, close + dt / 1.6)
        this.press('wipe')
        // At the last pane he takes the left of it and the other one the right.
        mine.lead!.z = shared ? last.z + last.half * .7 - this.rest(w.spot).z : .6
        w.spread = h.spread = .55; w.aim(dt, wish, wall, mine, pace(w, .18))
        const z = where(w)
        choose(z, wish.own)
        slow += (parlour.panes[at[0]].z - slow) * (1 - Math.exp(-dt * 1.6)); next += (parlour.panes[at[1]].z - next) * (1 - Math.exp(-dt * 1.6))
        // First down from the scaffold and round it, then along the wall.
        if (this.hopped[0] >= 1) { if (!this.walked[0]) { this.walked[0] = true; this.way[0] = [this.g(6.8, 1.2)] } stand(0) }
        const here = this.near(0, 1.2)
        // Nobody wipes on the way, over a pane that is clean.
        this.work(0, dt, here && grey(w) ? wish.press : 0, wall)
        // The other one keeps to his own window until he has the next.
        const own = parlour.panes[at[1]]
        h.lo = Math.max(-1, along(own.z + own.half)); h.hi = Math.min(1, along(own.z - own.half))
        his.lead!.z = (shared ? own.z - own.half * .7 : clamp(where(h), own.z - own.half, own.z + own.half)) - this.rest(h.spot).z
        this.assist(h, dt, help, wall, his, pace(h, .08))
        if (this.hopped[1] >= 1) { if (!this.walked[1]) { this.walked[1] = true; this.way[1] = [this.g(7.0, .6)] } stand(1) }
        this.work(1, dt, this.near(1, 1.2) && grey(h) ? help : 0, wall)
        parlour.panes.forEach((p, i) => {
          if (fades[i] > 0) { fades[i] -= dt; house.coat.polish(panes, spot.set(3.55, 1.48, p.z), .95, dt * 1.3) }
          if (seen[i]) return
          spot.set(3.55, 1.48, p.z)
          // What is left may be too little to look for: then the pane is clean.
          const left = house.coat.around(panes, spot, .75)
          // The other one stops when his looks clean: nobody wipes a clear pane.
          if (left >= (i === at[0] ? .16 : .3) || i === at[0] && left >= .05 && house.coat.toDo(panes, spot, this.v, 0) && Math.abs(this.v.z - p.z) < .75) return
          seen[i] = true; fades[i] = .9; this.sound?.hit('pop')
          const clean = seen.filter(Boolean).length
          // Two are clean: she comes to the one that will be clear first, and is there when it is. Never to the first one: the lens has gone on from there.
          if (clean === 2) {
            const dirt = parlour.panes.map((q, k) => seen[k] ? 9 : house.coat.around(panes, spot.set(3.55, 1.48, q.z), .75) + (k ? 0 : 5))
            her = dirt.indexOf(Math.min(...dirt))
            someone.visible = true; parlour.stand(parlour.panes[her].z, () => false, true)
          }
        })
        if (!said && her >= 0 && seen[her]) { said = true; hello = 0 }
        // She says hello as soon as nobody stands before her window.
        if (hello >= 0) {
          const before = both.some(i => Math.abs(this.v.copy(this.at[i]).applyMatrix4(house.coat.toRest).z - parlour.panes[parlour.at].z) < .35)
          if ((hello += dt) > 3 || !before && parlour.there) { hello = -1; this.kit.say('wb-hello'); this.quiet = 0 }
        }
        return house.coat.share(panes) > .95 || seen.every(Boolean)
      },
      joy: 2.6,
      finish: () => { house.coat.finish(panes, this.rest(washers[0].spot), 1.6); if (hello >= 0 || !said) { said = true; hello = -1; this.kit.say('wb-hello'); this.quiet = 0 } },
      after: (_t, dt) => away(dt),
      lens: (eye, aim) => {
        // Both of them whole, and both windows. While they still run over from the scaffold it stays further off.
        const z = (slow + next) / 2, apart = Math.abs(slow - next), far = 1 - soft(close)
        this.g(8.3 + .4 * apart + 2.2 * far, z + 1.4 + .6 * far, 2.0 + .8 * far, eye)
        aim.copy(house.at(3.4, .95, z - .4))
        return 52
      },
    }
  }
  /** On the way from the scaffold to the wall. */
  private readonly walked = [false, false]
  /** Seconds since she said hello. */
  private quiet = 99
  /** The way of the lens to the next place: 0 when it leaves, 1 when it is there. */
  private trip = 1
  private readonly leave = { eye: V(), gaze: V() }

  // ---------- step 4: the roof, from a basket at the end of a long arm ----------
  private roofStage(): Stage {
    const { house, washers, lift } = this, n = house.way(.318, .948, 0), up = house.way(-.948, .318, 0), wall = face(house.at(1.95, 6.02, 0), n, 6.3, 1.95, up), target: Target = { coat: house.coat, part: roof, lead: V(0, 0, .8) }
    const floors: [Carry, Carry] = [{ o: lift.basket, up: .03, x: -.12, z: -.31 }, { o: lift.basket, up: .03, x: -.12, z: .31 }], side = house.way(1, 0, 0), top = 6.1
    let slow = -.8, high = 0, along = 0, asked = false, said = false, down = 0, swing = 0
    const rested = V()
    const basket = () => this.g(6.45, along = clamp(-slow * 6.3 + .4, -5.6, 5.6), .4 + high, lift.want)
    const there = () => swing >= 1 && Math.hypot(lift.basket.position.x - lift.want.x, lift.basket.position.z - lift.want.z) < .35
    return {
      line: 'wb-roof',
      enter: jumped => {
        for (const w of washers) { w.use('lance'); w.nozzle = 1 }
        washers[0].jump(-.72, -.4); washers[1].jump(-.95, -.2)
        slow = -.8; high = 0; asked = said = false; down = 0; swing = +jumped
        rested.copy(lift.want)
        this.go(0, 6.4, 3.9, [5.4, 1.5]); this.go(1, 7.2, 3.8, [5.6, -1.5])
        if (jumped) { high = top; this.park(3.2); for (const i of both) this.carry[i] = floors[i]; basket(); lift.jump() }
      },
      settle: () => { house.coat.clean(roof); house.coat.clean(rest); this.trail(-3) },
      update: (dt, wish, help) => {
        const [w, h] = washers, was = this.tractor, up = this.carry[0] && this.carry[1]
        // A line needs eight seconds of its own.
        if (!asked && this.quiet >= 8) { asked = true; this.kit.say('wb-roof') }
        // The arm swings the basket over to them, low, and takes both of them up. It waits until the lens has gone by.
        this.park(up && high > 1 ? this.tractor + clamp(clamp(-slow * 6.3 - 1.4, -7, 4.2) - this.tractor, -1.6 * dt, 1.6 * dt) : Math.max(3.2, this.tractor - 4.6 * dt))
        basket()
        if (swing < 1) {
          if (this.trip > .5) swing = Math.min(1, swing + dt / 2.4)
          const q = soft(swing), over = Math.sin(Math.PI * q)
          lift.want.lerpVectors(rested, this.v.copy(lift.want), q).addScaledVector(house.way(0, 0, 1, this.w), 2.4 * over).y += 3.2 * over
        }
        if (this.tractor <= 3.3 && there()) for (const i of both) if (!this.carry[i] && this.near(i, .9)) this.board(i, floors[i])
        if (this.aboard(0) && this.aboard(1)) high = Math.min(top, high + dt * (1.3 + 2.1 * clamp(high, 0, 1.2)) * (high > 5.4 ? .55 : 1))
        const here = high > 5.2
        for (const q of washers) { q.power = 1.95; q.spread = 2.15 }
        w.aim(dt, here ? wish : this.still, wall, target, 2.4)
        slow += (w.u - slow) * (1 - Math.exp(-dt * 1.1))
        this.press('roof')
        this.work(0, dt, here ? wish.press : 0, wall)
        h.hi = Math.max(-.85, w.u - .10); h.lo = Math.max(-.88, w.u - .42)
        this.assist(h, dt, here ? help : 0, wall, target, 2.3)
        this.work(1, dt, here ? help : 0, wall)
        lift.update(dt, was - this.tractor, w.press * (w.burst > 0 ? 1.6 : .35), side.x, side.z)
        if (w.burst > .85) this.soft = Math.min(this.soft, .6)
        return house.coat.share(roof) > .90
      },
      joy: 4.6,
      finish: () => { const at = this.rest(washers[0].spot); house.coat.finish(roof, at, 6); house.coat.finish(rest, at, 9) },
      // What is left goes by itself, the basket sinks to the grass, and they hop out and run to the front.
      after: (t, dt) => {
        if (t > 1.6 && !said) { said = true; this.quiet = 0; this.kit.say('wb-white') }
        const u = down = clamp((t - .9) / 2.6)
        this.g(6.45 + .9 * soft(u * 1.4), T.MathUtils.lerp(along, Math.max(along, -2.4), soft(u)), .4 + top * (1 - soft(u)), lift.want)
        lift.update(dt, 0)
        if (u >= 1 && there()) for (const i of both) {
          if (this.aboard(i)) { this.hands[i].mood = 'work'; this.alight(i, 8.4 + i * .4, Math.max(along, -2.4) + 1.5 + i * .7) }
          else if (!this.carry[i] && this.hopped[i] >= 1) this.g(9.6 + i * .9, 6.2 - i * .7, 0, this.goal[i])
        }
      },
      lens: (eye, aim) => {
        const z = along, rise = soft(high / top), wide = soft(down)
        // From the front while the arm goes up, then over their shoulders, and at last the whole house from the yard.
        this.g(5.0 + 5.15 * rise, z + 6.4 - 3.3 * rise, 1.7 + 7.7 * rise, eye).lerp(this.g(14.2, 12.8, 3.4, this.v), wide)
        aim.copy(house.at(5.9 - 3.9 * rise, 1.5 + 4.6 * rise, z - .9)).lerp(house.at(1.4, 2.3, 3.2, this.v), wide)
        return 56 - 2 * wide
      },
    }
  }

  // ---------- step 5: the wall of the barn, and what is under its moss ----------
  /** On the wall of the barn: along it from its middle, up from its foot, and out into the yard. */
  private on(x: number, y: number, z: number, out = V()) { return out.set(x, y, z).applyMatrix4(this.mural.root.matrixWorld) }
  /** On the ground before it. */
  private before(x: number, z: number, up = 0, out = V()) { this.on(x, 0, z, out); out.y = this.ctx.ground(out.x, out.z) + up; return out }
  /** One on each side of the picture, so that nobody stands before it. */
  private sides() { this.way[0].length = this.way[1].length = 0; this.before(4.45, 2.3, 0, this.goal[0]); this.before(-4.45, 2.3, 0, this.goal[1]) }
  /** The whole picture in one shot, metres before it. */
  private whole(far: number, eye: T.Vector3, aim: T.Vector3) { this.before(0, far, 1.75, eye); this.on(0, 1.4, 0, aim); return 43 }
  private barnStage(): Stage {
    const { washers, goal } = this, { coat } = this.mural, out = this.on(0, 0, 1).sub(this.on(0, 0, 0)), half = 5.2, wall = face(this.on(0, muralHigh / 2, 0), out, half, muralHigh / 2 - .1)
    // Each has his own half, he the right one, and both begin in the middle. Whoever is done first helps the other.
    const mine: Target = { coat, part: 1, lead: V(.5, 0, 0) }, his: Target = { coat, part: 0, lead: V(-.5, 0, 0) }, clean = [false, false]
    let right = .5, left = -.5, asked = false, what = false, boy = false, near = 0
    // Both stay near the middle and wash outwards, so that nobody stands before his own water.
    const stand = () => { this.before(Math.max(.8, right * .63 - .9), 4.0, 0, goal[0]); this.before(Math.min(-.8, left * .63 + .9), 3.7, 0, goal[1]) }
    return {
      line: 'wb-barn',
      enter: jumped => {
        for (const w of washers) { w.use('lance'); w.nozzle = 1 }
        washers[0].jump(.1, .1); washers[1].jump(-.1, -.1)
        clean.fill(false); mine.part = 1; his.part = 0
        right = .5; left = -.5; asked = what = boy = false; near = 0
        this.way[0].length = this.way[1].length = 0
        stand()
        if (jumped) return
        // Something rolls past, and they stand before the barn.
        this.carry[0] = this.carry[1] = undefined; this.hopped[0] = this.hopped[1] = 1
        this.there(Math.atan2(-out.x, -out.z))
        const from = (p: T.Vector3) => () => p
        this.kit.film([{ secs: 2.6, wipe: 'bale', from: { eye: from(this.before(9, 12.5, 3.6)), aim: from(this.on(1, 1.5, 0)), fov: 42 }, to: { eye: from(this.before(4, 11, 2.2)), aim: from(this.on(0, 1.4, 0)), fov: 43 }, ease: 'soft' }])
      },
      settle: () => { coat.clean(0); coat.clean(1) },
      update: (dt, wish, help) => {
        const [w, h] = washers, lone = this.lone(help), k = 1 - Math.exp(-dt * 1.5)
        // A line needs eight seconds of its own.
        if (!asked && this.quiet >= 8) { asked = true; this.quiet = 0; this.kit.say('wb-barn') }
        if (!what && asked && this.quiet >= 8 && coat.share(0) + coat.share(1) > .9) { what = true; this.quiet = 0; this.kit.say('wb-what') }
        this.press('barn')
        for (const q of washers) { q.power = lone ? 1.9 : 1.5; q.spread = lone ? 2.4 : 2 }
        for (const i of both) if (!clean[i] && coat.share(i) > .9) { clean[i] = true; coat.finish(i, this.v.copy(washers[1 - i].spot).applyMatrix4(coat.toRest).clone(), 5) }
        if (clean[1]) mine.part = 0
        if (clean[0]) his.part = 1
        w.aim(dt, wish, wall, mine, lone ? 2.1 : 1.8)
        right += (w.u * half - right) * k
        h.hi = Math.max(-.95, w.u - .15)
        this.assist(h, dt, help, wall, his, 1.8)
        left += (h.u * half - left) * k
        stand()
        this.work(0, dt, this.near(0, 1.6) ? wish.press : 0, wall)
        this.work(1, dt, this.near(1, 1.6) ? help : 0, wall)
        return clean[0] && clean[1]
      },
      joy: closing,
      finish: () => this.sides(),
      // They step aside and look at it.
      after: (t, dt) => {
        near = Math.min(1, near + dt / closing)
        for (const i of both) this.on(0, 1.5, 0, this.look[i])
        if (!boy && t > .3) { boy = true; this.quiet = 0; this.kit.say('wb-boy') }
      },
      lens: (eye, aim) => this.whole(10 - .4 * soft(near), eye, aim),
    }
  }

  // ---------- the end ----------
  private endStage(): Stage {
    return {
      enter: jumped => {
        for (const w of this.washers) w.use(undefined)
        this.trip = 1
        if (jumped) this.sides()
        if (this.phase !== 'drive') return
        this.phase = 'outro'
        this.score = Math.round(this.washers[0].washed + this.washers[1].washed)
        const p = this.before(0, 3.2), out = this.on(0, 0, 1).sub(this.on(0, 0, 0)), [a, b] = this.hands, stands = { [a.hero.who]: a.root.position, [b.hero.who]: b.root.position }
        // The feast is before the picture, and begins with them where they stand.
        const win = { summary: tr('The picture is clean!', 'Myndin er orðin hrein!'), score: this.score, at: { x: p.x, z: p.z, yaw: Math.atan2(out.x, -out.z) }, who: ['arelia', 'gudni'] as const, ...jumped ? {} : { from: stands as { aron: T.Vector3, joi: T.Vector3 } } }
        this.kit.win(win)
      },
      settle: () => {},
      update: () => false,
      lens: (eye, aim) => this.whole(9.6, eye, aim),
    }
  }

  // ---------- every frame ----------
  update(dt: number, input: Drive) {
    const { ctx, house, water, hands, kit, noise, hose, washers } = this
    // The lens stands still here: the grass keeps one tone while the great gust goes through it.
    gusts.uniforms.silvering.value = 0
    // The feast has a pair of its own.
    if (kit.beat > 0) for (const h of hands) h.root.visible = false
    if (!this.coats.length) this.coats.push(house.coat)
    this.t += dt; this.soft += dt; this.quiet += dt
    const playing = kit.playing && this.phase === 'drive', stage = this.stages[this.part]
    if (playing) kit.steps(this.part, this.parts)
    let wish = playing ? this.aimer.read(dt, input) : this.still
    const idle = this.idle
    if (playing) this.idle = wish.press > .1 || wish.own ? 0 : this.idle + dt
    if (playing && !this.awake) { this.awake = true; for (const h of hands) h.mood = 'work' }
    if (stage.line && this.party <= 0 && idle < lineAgain && this.idle >= lineAgain) kit.say(stage.line)
    // Nobody does anything for a long while: it goes on by itself, slowly.
    if (this.idle > byItself) wish = this.alone
    noise.jet = noise.wall = noise.dirt = noise.foam = noise.tin = noise.squeak = noise.pump = 0
    const pedals = ctx.pedals?.(), pair = !!pedals && pedals.length > 1
    // Alone, the other one works whenever he does.
    const help = !playing ? 0 : pair ? +pedals[1] : wish.press > .1 ? .8 : 0
    if (wish.boost && washers[0].blast()) this.soft = Math.min(this.soft, .5)
    if (this.party > 0) {
      this.party -= dt
      for (const i of both) this.work(i, dt, 0, this.nothing)
      stage.after?.(this.t, dt)
      if (this.party <= 0) this.start(this.part + 1, false)
    } else if (stage.update(dt, wish, help)) this.finished()
    if (this.part !== 3) this.lift.update(dt, 0)
    for (const i of both) {
      this.walk(i, dt)
      this.giggle[i] = Math.max(0, this.giggle[i] - dt)
      const mood = hands[i].mood
      if (this.giggle[i] > .3 && mood === 'work') hands[i].mood = 'laugh'
      hands[i].step(dt, this.at[i], this.look[i], washers[i].press)
      hands[i].mood = mood
    }
    this.parlour.update(dt)
    this.slabs.update(dt)
    this.pump.pressure = washers[0].press
    this.pump.update(dt)
    const holder = hands[0]
    hose.step(dt, this.pump.spout(this.tap), holder.tool?.tail ? holder.tail : this.w.copy(holder.root.position).setY(holder.root.position.y + .04))
    house.coat.update(dt)
    this.mural.update(dt)
    water.update(dt)
    if (noise.jet > 0 || playing) this.sound?.update(noise); else this.sound?.silence()
    // ---- the lens: it flies to where the work is, over everybody's heads, and then stays close
    this.trip = Math.min(1, this.trip + dt / 2.4)
    const angle = this.stages[this.part].lens(this.eyeGoal, this.gazeGoal), k = this.fresh ? 1 : 1 - Math.exp(-dt * (1.4 + 2.8 * clamp(this.soft / 2.5)))
    if (this.phase === 'drive' && this.trip < 1) {
      // It leaves and arrives softly, in an arc away from the house, and looks after the two of them on the way: nobody is cut by the edge of the picture.
      const { leave } = this, s = soft(this.trip), [out, up] = arcs[this.part], arc = Math.sin(Math.PI * s)
      const them = this.v.addVectors(this.at[0], this.at[1]).multiplyScalar(.5), look = .8 * soft(this.trip * 3) * (1 - soft((this.trip - .6) / .4))
      them.y += 1
      this.gaze.lerpVectors(leave.gaze, this.gazeGoal, s).lerp(them, look)
      const away = this.w.addVectors(leave.eye, this.eyeGoal).multiplyScalar(.5).sub(house.at(0, 0, 0, this.v)).setY(0).normalize()
      this.eye.lerpVectors(leave.eye, this.eyeGoal, s).addScaledVector(away, out * arc).y += up * arc
    } else { this.eye.lerp(this.eyeGoal, k); this.gaze.lerp(this.gazeGoal, k) }
    const low = ctx.ground(this.eye.x, this.eye.z) + .5
    if (this.eye.y < low) this.eye.y = low
    if (this.fresh) { this.fov.x = angle; this.fresh = false }
    if (this.peek) { const p = this.peek; ctx.draw(house.at(p[0], p[1], p[2], this.v), house.at(p[3], p[4], p[5], this.w), p[6], dt); return }
    ctx.draw(this.eye, this.gaze, this.fov.to(angle + 5 * +(washers[0].burst > 0), dt), dt)
  }
  private readonly nothing: Face = face(V(), V(0, 0, 1), 1, 1)

  dispose() {
    gusts.uniforms.silvering.value = 1
    this.aimer.dispose()
    this.untidy()
    this.house.dispose()
    this.mural.dispose()
    this.parlour.dispose()
    this.water.dispose()
    this.hose.dispose()
    this.pump.dispose()
    this.scaffold.dispose()
    this.lift.dispose()
    this.slabs.dispose()
  }
}
export const begin = (ctx: FieldContext, resume: boolean) => new Wash(ctx, resume)
