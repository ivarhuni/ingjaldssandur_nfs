import * as T from 'three'
import { tr } from '../../i18n'
import { success } from '../../field-success'
import { missionKit } from '../../mission-kit'
import { shadeNext } from '../../close-shade'
import { evening } from '../../sky-mood'
import { makeHeroes } from '../../story-acting-rig'
import type { FieldContext } from '../../field'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import { storyVoiceClips } from '../../story-voices'
import { plain, Quiet } from '../../wool-people'
import { Rooms } from '../../wool-rooms'
import { WoolSound } from '../../wool-sound'
import { Worn } from '../../wool-knit'
import { Barn } from './barn'
import { Kitchen, swapAt } from './kitchen'
import { keepSweater, readSweater } from './save'
import { Work, type ActId } from './work'
import { words } from './words'

// Lopapeysan: afi holds the ewe, Aron shears her, Adda Langamma spins the wool,
// Aron knits it, and in the end he wears it. One key does all of it, and the
// lens never blinks: it walks up to the window and looks at the evening, and when
// it turns round again it is in the other room. In the end it goes out there.

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const smooth = (v: number, a = 0, b = 1) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u) }
const mix = (a: number, b: number, u: number) => a + (b - a) * u
/** A value that goes through all of these at their times, without a corner and without going past one it turns at. */
export function glide(at: readonly number[], v: readonly number[], t: number) {
  const n = at.length - 1
  if (t <= at[0]) return v[0]
  if (t >= at[n]) return v[n]
  let i = 0
  while (t > at[i + 1]) i++
  const steep = (k: number) => (v[k + 1] - v[k]) / (at[k + 1] - at[k]), tilt = (k: number) => { if (k === 0 || k === n) return 0; const a = steep(k - 1), b = steep(k); return a * b <= 0 ? 0 : 2 * a * b / (a + b) }
  const h = at[i + 1] - at[i], u = (t - at[i]) / h, w = 1 - u
  return v[i] * w * w * (1 + 2 * u) + v[i + 1] * u * u * (3 - 2 * u) + h * u * w * (tilt(i) * w - tilt(i + 1) * u)
}
type Place = 'barn' | 'kitchen' | 'outside'
/** Seconds the lens takes from one act into the next. */
const join: Partial<Record<ActId, number>> = { 'white-1': 0, 'away-1': 1.2, 'away-2': 2.6, 'spin-1': 1.2, samples: 2.8, pick: .6, needles: 3.0, knit: .8, still: .6 }
/** Before the window: from here there is nothing in the picture but its bars and the evening, in both rooms the same. wide, tall: half of what is free between the curtains and above the pots. */
const window_ = { eye: V(-.75, 1.80, -.30), aim: V(-1.34, 1.74, -2.75), wide: .54, tall: .33 }
/** A place of the lens on its way: when, where, how far round it looks (0 out of the window, a half turn is back at the house), how steeply, and how wide. */
type Stop = readonly [t: number, eye: T.Vector3, turn: number, fall: number, fov: number]
const turn = (eye: T.Vector3, aim: T.Vector3) => Math.atan2(aim.x - eye.x, eye.z - aim.z), fall = (eye: T.Vector3, aim: T.Vector3) => (aim.y - eye.y) / Math.hypot(aim.x - eye.x, aim.z - eye.z)
const stop = (t: number, { eye, aim, fov }: { eye: T.Vector3; aim: T.Vector3; fov: number }): Stop => [t, eye, turn(eye, aim), fall(eye, aim), fov]
/** Before the door in the evening: Aron on the step, afi behind him, the two ewes on the meadow. Yaw 0 looks into the house. */
const step = { x: 1.30, z: -3.10 }, behind = { x: 1.44, z: -2.52 }, pasture = [[.12, -4.05, Math.PI - .55], [2.50, -3.95, Math.PI + .42]] as const

class Lopapeysa implements MissionField {
  phase: MissionField['phase'] = 'drive'
  get errand() {
    const { part, act: { id } } = this.work
    return part === 1 ? tr('Shear the ewe', 'Rýið kindina') : part === 2 ? tr('Spin the wool', 'Spinnið ullina') :
      part === 4 ? tr('Put the sweater on', 'Farið í peysuna') : id === 'samples' || id === 'pick' ? tr('Choose a pattern', 'Veljið munstur') : tr('Knit the sweater', 'Prjónið peysuna')
  }
  readonly parts = 4
  score = 0
  private readonly kit
  private readonly rooms: Rooms
  private readonly barn: Barn
  private readonly kitchen: Kitchen
  private readonly aron: Quiet
  private readonly afi: Quiet
  readonly work = new Work()
  private readonly hero: T.IUniform<number>[] = []
  private place?: Place
  private act?: ActId
  private time = 0
  private blend = 0
  private secs = 0
  private fresh = true
  private readonly eye = V()
  private readonly aim = V()
  private fov = 40
  private readonly from = { eye: V(), aim: V(), fov: 40 }
  private readonly goal = { eye: V(), aim: V(), fov: 40 }
  private readonly outEye = V()
  private readonly outAim = V()
  private said = ''
  private guest?: Worn

  constructor(private readonly ctx: FieldContext, _resume: boolean) {
    // The sun waits, low over the sea, until he has his sweater on.
    evening.latest = 95
    const kit = this.kit = missionKit(ctx)
    kit.words(words)
    ctx.parkMotor?.()
    const rooms = this.rooms = new Rooms(ctx), heroes = makeHeroes('bale')
    plain(heroes.aron.rig, 0xffb41f, [0xff662a, 0xfff3d8, 0x803324, 0xffd543], 0x192239)
    this.aron = new Quiet(heroes.aron); this.afi = new Quiet(heroes.joi)
    rooms.house.add(this.aron.root, this.afi.root)
    const seen = new Set<T.Material>()
    for (const { root } of [this.aron, this.afi]) root.traverse(o => { if (o instanceof T.Mesh) for (const m of [o.material].flat()) if (m instanceof T.MeshLambertMaterial && !seen.has(m)) { seen.add(m); this.hero.push(rooms.light.indoors(m)) } })
    this.barn = new Barn(rooms, this.aron, this.afi)
    this.kitchen = new Kitchen(rooms, this.aron, this.afi)
    ctx.stand?.([rooms.front, rooms.plot])
    this.work.begin(1)
    this.scene(0, 0, 0, false); this.lens(0)
    const at = (x: number, y: number, z: number) => { const p = rooms.world(x, y, z); return () => p }
    kit.film([{ secs: 6.2, from: { eye: at(2.35, 1.72, 1.95), aim: at(-1.2, 1.36, -2.6), fov: 44 }, to: { eye: at(1.05, 1.58, 2.50), aim: at(.15, .66, -.85), fov: 42 }, ease: 'soft' }], { land: 1.5 })
  }

  // ---------- parts ----------
  advance() {}
  get part() { return this.work.part }
  get reached() { return this.phase === 'done' || this.work.part < 2 ? 0 : this.work.part }
  skipTo(part: number) {
    this.kit.cuts.leave()
    this.kit.guide.clear(); this.said = ''
    this.work.begin(Math.max(1, part))
    // Whoever comes back finds the yoke he chose.
    if (part > 2) this.work.yoke = readSweater().chosen ?? this.work.yoke
    this.barn.wool(part < 2)
    if (part < 4) this.kitchen.undress()
    this.place = undefined; this.act = undefined; this.fresh = true
    this.barn.jump(); this.kitchen.jump()
  }
  /** Which place the lens is in now. */
  private get here(): Place {
    const { at, t } = this.work
    return at < 8 || at === 8 && t < swapAt.kitchen ? 'barn' : at < 18 || at === 18 && t < swapAt.outside ? 'kitchen' : 'outside'
  }
  private enter(place: Place) {
    const { rooms, barn, kitchen } = this, out = place === 'outside'
    this.place = place
    rooms.show(place)
    // Within four walls there is no wind.
    this.kit.house.sound?.still?.(!out)
    barn.show(place !== 'kitchen', place === 'barn'); kitchen.show(place === 'kitchen')
    barn.jump(); kitchen.jump()
    // Under the sky the room's own light is gone.
    for (const u of this.hero) u.value = out ? 0 : 1
    barn.inside = out ? 0 : 1
    const { paint } = kitchen.worn
    paint.userData.inside.value = out ? 0 : 1; paint.envMapIntensity = out ? .4 : 1.1
    if (out) {
      this.aron.place(step.x, step.z, Math.PI); this.afi.place(behind.x, behind.z, Math.PI)
      kitchen.worn.yoke = this.work.yoke; kitchen.worn.show(true); kitchen.worn.up = 0
    }
  }

  // ---------- every frame ----------
  update(dt: number, input: Drive) {
    const { ctx, kit, work } = this, playing = kit.playing && this.phase !== 'done'
    this.time += dt
    const both = ctx.pedals?.(), helper = ctx.seats?.()?.helper, pair = !!both && both.length > 1
    const steer = Math.abs(input.steer) > .3 ? input.steer : helper?.steer ?? 0
    const step = playing ? work.update(dt, { first: pair ? both[0] : input.throttle > .3, second: pair ? both[1] : undefined, steer }) : 0
    if (this.phase !== 'done') this.tell(playing)
    this.scene(dt, step, steer, pair && both[1])
    this.lens(dt)
    this.hear(dt, playing)
    if (work.finished && this.phase !== 'done') this.win()
    // The frame of the mission has two heroes of its own for its end.
    if (kit.beat > 0) { this.aron.root.visible = this.afi.root.visible = false; this.dressGuest() }
  }
  /** What is said and shown on the glass. */
  private tell(playing: boolean) {
    const { kit, work } = this, { act, sign, t } = work
    // Nothing in the first three seconds. Whoever comes back to a later part does not hear again how it all began.
    if (this.time > 3.2 && work.at === 0 && t < 4) this.once('lp-start')
    for (const news of work.take()) {
      if (news === 'done') success(this.ctx)
      if (news === 'again' && work.part === 1) this.say('lp-start')
      if (news === 'again' && act.id === 'pick') this.say('lp-yoke')
    }
    if (act.id === 'pick' && t > .25) this.once('lp-yoke')
    if (act.id === 'needles' && this.act === 'pick') keepSweater({ chosen: work.yoke })
    if (act.id === 'still' && t > .5) this.once('lp-end')
    if (sign) kit.guide.step(act.part + sign, { key: 'throttle', press: sign === 'take' ? 'tap' : 'hold', waited: sign === 'again', after: [99, 999] })
    else kit.guide.clear()
    if (this.phase === 'drive') kit.steps(work.part - 1, this.parts)
  }
  private once(id: string) { if (this.said === id) return; this.said = id; this.say(id) }
  /** A line that nobody has spoken yet is not written on the glass either: he cannot read. */
  private say(id: string) { if (storyVoiceClips[id]) this.kit.say(id) }

  private scene(dt: number, step_: number, steer: number, second: boolean) {
    const { work, rooms, barn, kitchen, aron, afi, time } = this, { here } = this
    if (here !== this.place) this.enter(here)
    rooms.update(dt)
    if (here === 'barn') barn.update(dt, time, work, step_, steer, second)
    else if (here === 'kitchen') kitchen.update(dt, time, work, step_, second)
    else {
      const smile = 1
      aron.step(dt, time, { look: this.v.set(.9, 1.1, -8), smile }); afi.step(dt, time, { look: this.v.set(1.2, .95, -4.6), smile: .8 })
      for (const b of rooms.light.ball) b.set(0, -9, 0, .01)
    }
  }
  private readonly v = V()

  // ---------- the lens ----------
  /** The window, as wide as it can be seen without what hangs and stands round it in the kitchen. */
  private window_(t: number) {
    const { eye, aim, wide, tall } = window_
    return stop(t, { eye, aim, fov: 2 * Math.atan(Math.min(tall, wide / (this.ctx.lens?.().aspect || 16 / 9)) / eye.distanceTo(aim)) * 180 / Math.PI })
  }
  /** Over everybody's heads to the window, and back into the kitchen. */
  private toKitchen(t: number) {
    const { from, goal, kitchen, work } = this, over = V(-.62, 1.77, .80), see = turn(over, window_.aim), last = { eye: V(), aim: V(), fov: 0 }
    last.fov = kitchen.lens(work, last.eye, last.aim)
    this.along([stop(0, from), [1.35, over, see, -.02, 30], this.window_(swapAt.kitchen), [2.6, over, see, -.02, 30], stop(work.act.secs, last)], t, goal)
  }
  /** To the window, out of it, over the meadow and round, until the lens sees the door. */
  private out(t: number) {
    const { from, goal, work } = this, last = { eye: this.lastEye, aim: this.lastAim, fov: 0 }, over = V(-.35, 1.74, .85)
    last.fov = this.end(last.eye, last.aim)
    this.along([stop(0, from), [1.35, over, turn(over, window_.aim), -.02, 32], this.window_(2.05), [3.4, V(-1.02, 1.88, -2.80), .04, -.06, 38], [5.0, V(-.9, 1.70, -5.4), Math.PI * .46, -.10, 38], stop(work.act.secs, last)], t, goal)
  }
  private along(way: readonly Stop[], t: number, out: { eye: T.Vector3; aim: T.Vector3; fov: number }) {
    const at = way.map(s => s[0]), go = (v: (s: Stop) => number) => glide(at, way.map(v), t), yaw = go(s => s[2])
    out.eye.set(go(s => s[1].x), go(s => s[1].y), go(s => s[1].z))
    out.aim.set(Math.sin(yaw), go(s => s[3]), -Math.cos(yaw)).multiplyScalar(4).add(out.eye)
    out.fov = go(s => s[4])
  }
  private readonly lastEye = V()
  private readonly lastAim = V()
  private settle() {
    const { goal, here, barn, kitchen, work } = this
    goal.fov = here === 'barn' ? barn.lens(work, goal.eye, goal.aim) : here === 'kitchen' ? kitchen.lens(work, goal.eye, goal.aim) : this.end(goal.eye, goal.aim)
  }
  /** What the lens goes on from. */
  private leave(p: { eye: T.Vector3; aim: T.Vector3; fov: number }) { const { from } = this; from.eye.copy(p.eye); from.aim.copy(p.aim); from.fov = p.fov }
  private lens(dt: number) {
    const { work, goal, from, eye, aim, barn, rooms, ctx, here } = this, { act, t } = work, { id } = act
    if (id !== this.act) {
      if (this.act !== undefined) this.leave({ eye, aim, fov: this.fov })
      this.act = id; this.blend = 0; this.secs = this.fresh ? 0 : join[id] ?? 0
      // Whoever comes back for the yoke sees the room first, and then the wall.
      if (this.fresh && id === 'samples') { from.eye.set(.10, 1.28, 1.96); from.aim.set(.04, .66, -.9); from.fov = 42; this.secs = act.secs }
      this.fresh = false
    }
    this.blend += dt
    let u = this.secs ? smooth(this.blend, 0, this.secs) : 1
    if (id === 'kitchen' || id === 'outside') { this.kit.filming(); if (id === 'kitchen') this.toKitchen(t); else this.out(t); u = 1 }
    else if (id === 'dressing') {
      // Up to the pattern on the wall, and down again to the sweater that has it. Meanwhile they have stood up.
      this.kit.filming()
      goal.fov = this.kitchen.sample(work, goal.eye, goal.aim)
      if (t < swapAt.dressing) u = smooth(t, 0, swapAt.dressing - .12)
      else { this.leave(goal); this.settle(); u = smooth(t, swapAt.dressing + .08, act.secs) }
    }
    else this.settle()
    eye.lerpVectors(from.eye, goal.eye, u); aim.lerpVectors(from.aim, goal.aim, u); this.fov = mix(from.fov, goal.fov, u)
    rooms.world(eye.x, eye.y, eye.z, this.outEye); rooms.world(aim.x, aim.y, aim.z, this.outAim)
    if (here === 'barn') barn.draw(dt, this.outEye)
    else if (here === 'outside') barn.pasture(dt, this.outEye, pasture)
    shadeNext(here === 'outside' ? 14 : 5)
    ctx.draw(this.outEye, this.outAim, this.fov, dt)
  }
  /** The last picture: wide, and still. */
  private end(eye: T.Vector3, aim: T.Vector3) { eye.set(.55, 1.30, -8.1); aim.set(1.28, .74, -3.1); return 33 }

  // ---------- sound ----------
  private sound?: WoolSound
  private hear(dt: number, playing: boolean) {
    const sound = this.sound = this.ctx.soundKit?.('wool', (c, o) => new WoolSound(c, o)), { barn, kitchen, work, here } = this
    if (!sound) return
    const on = playing && !work.finished
    sound.frame(dt, { clip: on && here === 'barn' ? barn.hum.clip : 0, wool: barn.hum.wool, wheel: on && here === 'kitchen' ? kitchen.noise.wheel : 0 })
    if (on && here === 'kitchen' && work.act.id === 'knit' && kitchen.noise.clicks) sound.click()
  }

  // ---------- the end ----------
  private win() {
    const { rooms, work, kit } = this, at = rooms.world(1.0, 0, -7.4, V()), to = rooms.world(1.0, 0, -8.4, V())
    this.phase = 'done'
    this.sound?.frame(0, { clip: 0, wool: 0, wheel: 0 })
    keepSweater({ yoke: work.yoke })
    const stood = (x: number, z: number) => { const p = rooms.world(x, 0, z, V()); return { x: p.x, y: p.y, z: p.z } }
    kit.win({ summary: tr('The sweater is ready!', 'Peysan er tilbúin!'), at: { x: at.x, z: at.z, yaw: Math.atan2(to.x - at.x, -(to.z - at.z)) }, from: { aron: stood(step.x, step.z), joi: stood(behind.x, behind.z) }, who: ['arelia'] })
  }
  /** The Aron of the frame wears it as well. */
  private dressGuest() {
    if (this.guest) return
    const rig = this.kit.party?.root.getObjectByName('Aron Máni')
    if (!rig) return
    const { light } = this.rooms, worn = this.guest = new Worn(light, rig)
    worn.paint.userData.inside.value = 0; worn.paint.envMapIntensity = .4; worn.yoke = this.work.yoke; worn.up = 0; worn.show(true)
  }
  dispose() {
    evening.latest = Infinity
    this.kit.house.sound?.still?.(false)
    this.barn.dispose(); this.rooms.dispose()
  }
}
export const begin = (ctx: FieldContext, resume: boolean) => new Lopapeysa(ctx, resume)
