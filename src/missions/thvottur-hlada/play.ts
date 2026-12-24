import * as T from 'three'
import { missionKit, type KitShot } from '../../mission-kit'
import type { FieldContext } from '../../field'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import { tr } from '../../i18n'
import type { Washable } from '../../coat'
import { Crew, both, byItself, lineAgain, still } from '../../coat-crew'
import { Borrowed } from '../../coat-house'
import { Hose } from '../../coat-hose'
import { Mural, muralHigh, muralWide } from '../../coat-mural'
import { Pump } from '../../coat-props'
import { Slabs } from '../../coat-slabs'
import { face, type Face, type Target } from '../../coat-wash'
import { Spring } from '../../hands-worker'
import { words } from './words'

// Hlöðuveggurinn: the barn of Brekka is green with moss. Under it is a picture that
// grandfather painted when he was seven. Two halves of a wall, one pedal, and in the
// end the whole picture in one shot. Places are metres on the wall: x along it from its
// middle, z out into the yard.

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const soft = (u: number) => { const k = clamp(u); return k * k * (3 - 2 * k) }
/** The middle of each half, and how far the aim goes to both sides of it. */
const halves = [-2.6, 2.6] as const, reach = 2.65
/** Seconds of joy: after the first half, and while everybody looks at the picture. */
const joy = [1.8, 7] as const

class BarnWall implements MissionField {
  phase: MissionField['phase'] = 'drive'
  readonly parts = 2
  score = 0
  private readonly kit
  private readonly crew: Crew
  private readonly mural: Mural
  private readonly coats: readonly Washable[]
  private readonly pump = new Pump()
  private readonly hose: Hose
  private readonly slabs: Slabs
  private readonly walls: readonly Face[]
  private readonly mine: readonly Target[]
  private readonly his: readonly Target[]
  /** What the other one wants: only water, his aim finds its own way. */
  private readonly mate = { ...still }
  /** The way the wall looks. */
  private readonly out: T.Vector3
  private part = 0
  private party = 0
  /** Where the work is on the half, evened out: people and lens follow it. */
  private slow = 0
  private soft = 0
  private fresh = true
  private awake = false
  private knows = false
  private told = false
  private asked = false
  private boy = false
  private readonly eye = V()
  private readonly gaze = V()
  private readonly eyeGoal = V()
  private readonly gazeGoal = V()
  private readonly fov = new Spring(46, 30, 11)
  private readonly tap = V()
  private readonly v = V()
  private readonly w = V()
  /** For pictures: a lens of one's own on the wall. */
  peek?: readonly [number, number, number, number, number, number, number]

  /** The step he is in, for a later visit. 0 is the beginning. */
  get reached() { return this.part ? Math.min(this.part + 1, this.parts) : 0 }
  constructor(private readonly ctx: FieldContext, _resume: boolean) {
    const { root, ground } = ctx
    this.kit = missionKit(ctx)
    this.kit.words(words)
    // The barn stays where it is: the picture is a skin on its wall to the yard.
    const barn = new Borrowed(root, 'Farms · brekka-garage')
    barn.back()
    const at = V(-3.66, 1.0, 10.6).applyMatrix4(barn.place), side = V(-3.7, 0, 6).applyMatrix4(barn.place), yaw = Math.atan2(barn.place.elements[8], barn.place.elements[10])
    at.y = Math.max(ground(at.x, at.z), ground(side.x, side.z)) + .22
    const mural = this.mural = new Mural(at, yaw - Math.PI / 2)
    this.coats = [mural.coat]
    root.add(mural.root)
    mural.root.updateWorldMatrix(true, true)
    const out = this.out = V(0, 0, 1).transformDirection(mural.root.matrixWorld)
    this.walls = halves.map(x => face(this.on(x, muralHigh / 2, 0), out, reach, muralHigh / 2 - .1))
    this.mine = halves.map((_, part) => ({ coat: mural.coat, part, lead: V(.5, 0, 0) }))
    this.his = halves.map((_, part) => ({ coat: mural.coat, part, lead: V(-.8, 0, 0) }))
    const crew = this.crew = new Crew(ctx, ground, ['lance'])
    this.slabs = new Slabs((x, z, o) => { o.y = ground(x, z); o.sx = o.sz = 0; o.roof = false }, (x, y, z, size, heard) => {
      for (let i = 0; i < 9; i++) { const a = i * .7; crew.water.flake(x, y + .1, z, Math.cos(a) * (1 + Math.random()), 1 + 1.6 * Math.random(), Math.sin(a) * (1 + Math.random()), .02 + .03 * Math.random(), i % 2 ? 0x4c6420 : 0x35261a, 9) }
      if (heard) this.sound?.hit('slap', .35 + .5 * size, 1)
    })
    for (const w of crew.washers) w.onMoss = (p, area) => { const k = .5 + .7 * Math.random(); this.slabs.drop(p.x + out.x * .14, p.y, p.z + out.z * .14, .30 + Math.min(.55, area * 1.4), out.x * k, .3, out.z * k) }
    this.hose = new Hose(18, ground)
    this.place(-7.6, 3.4, this.pump.root.position)
    this.pump.root.rotation.y = yaw + .5
    root.add(this.pump.root, this.hose.mesh, this.slabs.mesh, crew.root)
    this.kit.before({ eye: this.over(9, 12, 3.4), aim: this.on(0, 1.4, 0), fov: 44 })
    this.start(0, true)
    this.kit.film(this.opening())
  }
  private get sound() { return this.crew.sound }

  // ---------- places ----------
  /** On the wall: along it, up from its foot, and out from it. */
  private on(x: number, y: number, z: number, out = V()) { return out.set(x, y, z).applyMatrix4(this.mural.root.matrixWorld) }
  /** On the ground before it. */
  private place(x: number, z: number, out = V()) { this.on(x, 0, z, out); out.y = this.ctx.ground(out.x, out.z); return out }
  private over(x: number, z: number, up: number, out = V()) { this.place(x, z, out).y += up; return out }
  private go(i: 0 | 1, x: number, z: number) { this.place(x, z, this.w); this.crew.go(i, this.w.x, this.w.z) }

  private opening(): KitShot[] {
    const from = (p: T.Vector3) => () => p
    return [
      { secs: 4.0, from: { eye: from(this.over(11, 13, 4.2)), aim: from(this.on(1, 1.5, 0)), fov: 42 }, to: { eye: from(this.over(6.5, 10.5, 2.4)), aim: from(this.on(0, 1.4, 0)), fov: 44 }, ease: 'soft', say: 'wb-barn' },
      // The two of them before it, and round them into the view play begins in.
      { secs: 3.0, from: { eye: from(this.over(1.6, 5.2, 1.2)), aim: from(this.over(-4.2, 3.7, 1.1)), fov: 44 }, to: { eye: from(this.over(-1.4, 8.0, 1.6)), aim: from(this.on(-2.7, 1.3, 0)), fov: 46 }, join: .8 },
    ]
  }

  // ---------- parts ----------
  advance() {}
  skipTo(part: number) {
    // Whoever comes back later does not hear the film's line again.
    this.kit.cuts.leave(); this.kit.host.hush()
    for (let k = 0; k < part - 1; k++) if (k < this.parts) this.mural.coat.clean(k)
    this.start(clamp(part - 1, 0, this.parts), true)
  }
  private start(k: number, jumped: boolean) {
    const { crew } = this
    this.part = k; this.party = 0; this.soft = 0; this.knows = false; this.boy = false
    // Whoever does nothing at all need not wait again at every step.
    if (crew.idle < byItself) crew.idle = 0
    this.kit.guide.clear()
    if (k >= this.parts) { this.sides(); if (jumped) this.there(); this.win(); return }
    for (const h of crew.hands) h.mood = 'work'
    for (const q of crew.washers) { q.use('lance'); q.nozzle = 1; q.power = .6; q.spread = 1.5; q.mist = .6; q.least = .06; q.lo = -1; q.hi = 1 }
    crew.washers[0].jump(-.55, .1); crew.washers[1].jump(-.9, -.1)
    this.slow = -.55
    this.stand()
    if (jumped) this.there()
  }
  /** Nobody walked here: they are simply there. */
  private there() { for (const i of both) this.crew.jump(i, Math.atan2(-this.out.x, -this.out.z)); this.fresh = true }
  private finished() {
    const { crew, mural, part } = this
    mural.coat.finish(part, this.v.copy(crew.washers[0].spot).applyMatrix4(mural.coat.toRest).clone(), 5)
    this.sound?.hit('ding')
    for (const h of crew.hands) h.mood = 'cheer'
    this.party = joy[part]
    this.soft = 0
    this.kit.guide.clear()
    if (part === 1) this.sides()
  }
  /** He stands a little beside what he washes, the other one always on his left. */
  private stand() { const x = halves[this.part] + this.slow * 2.1 + .8; this.go(0, x, 4.0); this.go(1, x - 2.5, 3.5) }
  /** One on each side of the picture, so that nobody stands before it. */
  private sides() { this.go(0, 4.45, 2.3); this.go(1, -4.45, 2.3) }
  private win() {
    if (this.phase !== 'drive') return
    const { crew, out } = this
    this.phase = 'outro'
    this.score = Math.round(crew.washers[0].washed + crew.washers[1].washed)
    for (const w of crew.washers) w.use(undefined)
    const p = this.place(0, 3.2), from = Object.fromEntries(crew.hands.map(h => [h.hero.who, h.root.position])) as { aron: T.Vector3, joi: T.Vector3 }
    this.kit.win({ summary: tr('The picture is clean!', 'Myndin er orðin hrein!'), score: this.score, at: { x: p.x, z: p.z, yaw: Math.atan2(out.x, -out.z) }, who: ['arelia', 'gudni', 'una'], from })
  }

  /** A frame of the work. True when the half is clean. */
  private wash(dt: number) {
    const { crew, mural, part, mate } = this, [w, h] = crew.washers, { wish } = crew, wall = this.walls[part]
    if (crew.idle > 0 && (!this.knows || crew.idle > 6)) this.kit.guide.step('moss-' + part, { key: 'throttle', press: 'hold', at: () => w.spot, after: [6, 999] })
    else if (crew.idle <= 0) { this.kit.guide.clear(); this.knows = true }
    w.aim(dt, wish, wall, this.mine[part], 1.2)
    this.slow += (w.u - this.slow) * (1 - Math.exp(-dt * 1.5))
    h.hi = Math.max(-.9, w.u - .25)
    mate.press = crew.help
    h.aim(dt, mate, wall, this.his[part], .9)
    this.stand()
    crew.work(0, dt, crew.near(0, 1.6) ? wish.press : 0, this.coats, wall)
    crew.work(1, dt, crew.near(1, 1.6) ? crew.help : 0, this.coats, wall)
    // A third of the wall is clean, and something looks out.
    if (!this.asked && (part || mural.coat.share(0) > .66)) { this.asked = true; if (!part) this.kit.say('wb-what') }
    return mural.coat.share(part) > .90
  }

  // ---------- every frame ----------
  update(dt: number, input: Drive) {
    const { ctx, crew, kit, mural } = this
    this.soft += dt
    // The feast has a pair of its own.
    if (kit.beat > 0) for (const h of crew.hands) h.root.visible = false
    const playing = kit.playing && this.phase === 'drive', waited = crew.idle
    if (playing && !this.awake) { this.awake = true; for (const h of crew.hands) h.mood = 'work' }
    crew.read(dt, input, playing)
    if (this.party > 0) {
      this.party -= dt
      crew.look[0].copy(this.on(0, 1.5, 0, this.v)); crew.look[1].copy(this.v)
      if (this.part === 1 && !this.boy && this.party < joy[1] - 2) { this.boy = true; kit.say('wb-boy') }
      if (this.party <= 0) this.start(this.part + 1, false)
    } else if (this.part < this.parts) {
      if (!this.told && waited < lineAgain && crew.idle >= lineAgain) { this.told = true; kit.say('wb-barn') }
      if (this.wash(dt)) this.finished()
    }
    crew.step(dt, playing)
    this.slabs.update(dt)
    this.pump.pressure = crew.washers[0].press
    this.pump.update(dt)
    const holder = crew.hands[0]
    this.hose.step(dt, this.pump.spout(this.tap), holder.tool?.tail ? holder.tail : this.w.copy(holder.root.position).setY(holder.root.position.y + .04))
    mural.update(dt)
    // ---- the lens: before the half they wash, and in the end the whole picture in one shot
    const whole = this.part >= this.parts || this.part === 1 && this.party > 0, x = whole ? 0 : halves[this.part] * .75 + this.slow * 1.3, angle = whole ? 44 : 46
    this.over(whole ? 0 : x + .3, whole ? 9.2 : 8.2, whole ? 1.7 : 1.75, this.eyeGoal); this.on(x, whole ? 1.45 : 1.3, 0, this.gazeGoal)
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * (1.4 + 1.4 * soft(this.soft / 2.5)))
    this.eye.lerp(this.eyeGoal, k); this.gaze.lerp(this.gazeGoal, k)
    if (this.fresh) { this.fov.x = angle; this.fresh = false }
    if (this.peek) { const p = this.peek; ctx.draw(this.on(p[0], p[1], p[2], this.v), this.on(p[3], p[4], p[5], this.w), p[6], dt); return }
    ctx.draw(this.eye, this.gaze, this.fov.to(angle, dt), dt)
  }

  dispose() { this.crew.dispose(); this.mural.dispose(); this.pump.dispose(); this.hose.dispose(); this.slabs.dispose() }
}
export const begin = (ctx: FieldContext, resume: boolean) => new BarnWall(ctx, resume)
