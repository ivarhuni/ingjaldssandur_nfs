import * as T from 'three'
import type { FieldContext } from '../../field'
import { lampField } from '../../lamp-field'
import { tr } from '../../i18n'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import { card } from './card'
import { Chase } from './chase'
import { lapLength, Pit, place, spotAt } from './course'
import { dialOf, frameOf, type Dial, type Frame, type Shot } from './frame'
import type { Rig } from './pack'
import { Panel } from './panel'
import { noHands } from './ride'
import { roadUnder } from './site'
import { words } from './words'
import { World } from './world'

// One race in the gravel pit, in the evening sun: the gate falls, three laps over
// all the jumps with three others, and the flag. Nothing can go wrong in it.

export function begin(ctx: FieldContext, resume: boolean, confirm: () => string): MissionField { return new Motocross(ctx, resume, confirm) }
export const laps = 3
type Beat = 'film' | 'line' | 'race' | 'flag' | 'won'
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * -Math.expm1(-rate * dt)
const start = 8, finish = 2
/** Seconds without a key: the sign comes back, the bike goes by itself. */
const sign = 6, alone = 20
/** How often the button is shown in the air, and over which jumps. */
const showings = 3, large = .85
const right = new T.Vector3()
/** What the engine is told. From eleven metres a second on it stays in one gear and hums within two and a half semitones, instead of howling up and down through every bend. */
const revs = (vs: number) => Math.min(vs * 2.6, 24 + .45 * vs)

/** The applause at the flag, before it settles. */
const loud = 1.1
/** A sound that goes on until it is stopped: what it is, how loud now, and how loud it was told to be last. */
interface Bed { readonly cue: 'cheer' | 'wind', gain: number, told?: number, held: import('../../scene-sound').HeldCue | undefined, wait: number }
export class Motocross implements MissionField {
  phase: MissionField['phase'] = 'intro'
  readonly parts = laps
  readonly pit: Pit
  readonly frame: Frame
  readonly panel?: Panel
  readonly dial?: Dial
  readonly world: World
  readonly chase: Chase
  beat: Beat = 'film'
  time = 0
  /** Seconds in this beat. */
  clock = 0
  /** Where he came in: known at the flag. */
  place = 0
  tricks = 0
  still?: readonly [readonly number[], readonly number[], number]
  /** The same from anywhere: [x, metres above the ground, z] of the lens and of what it looks at. */
  lens?: readonly [readonly number[], readonly number[], number]
  private readonly hands = noHands()
  private counted = 0
  private last = false
  private pressedAt = -9
  private pressing = false
  private idle = 0
  private driven = false
  private shown = 0
  private capped = false
  /** Nobody sits behind to press the button: over the great jumps the trick comes by itself. */
  private lone = false
  private readonly pack: { car: FieldContext['car'], x: number, z: number, speed: number, boost: boolean }[]

  constructor(private readonly ctx: FieldContext, resume: boolean, confirm: () => string) {
    void resume; void confirm
    this.pit = new Pit(roadUnder(ctx.track))
    this.frame = frameOf(ctx)
    this.frame.words(words)
    this.world = new World(ctx, this.pit)
    this.chase = new Chase(this.pit)
    this.pack = this.world.pack.rigs.slice(1).map(() => ({ car: ctx.car, x: 0, z: 0, speed: 0, boost: false }))
    if (ctx.hud && typeof document !== 'undefined') this.panel = new Panel(ctx.hud)
    this.dial = dialOf(ctx, 'bike')
    ctx.weather?.(0)
    this.ready()
    this.frame.film(this.opening(), { after: () => this.toLine(), land: 1.5 })
  }

  private ready() {
    const { world } = this
    this.beat = 'film'
    this.phase = 'drive'
    this.clock = this.counted = 0
    this.last = false
    world.pack.line(start)
    world.pack.hero.ride.fuel = .5
    for (const rig of world.pack.rigs) rig.joy = 0
    world.dress.stand()
    this.chase.round = 0
    this.chase.cut()
    this.chase.update(0, world.pack.hero.ride, this.time)
  }
  /** Whoever leaves and comes back starts the lap he was in. */
  get reached() { return Math.min(laps, this.world.pack.hero.ride.lap + 1) }
  /** Part n is lap n: they wait at the gate with the laps before it done. */
  skipTo(part: number) {
    this.ready()
    const done = clamp(Math.round(part), 1, laps) - 1
    for (const rig of this.world.pack.rigs) rig.ride.lap = done
    this.frame.film([this.lineShot(1.2)], { after: () => this.toLine(), land: 1 })
  }
  private toLine() { this.beat = 'line'; this.clock = 0 }
  private over() {
    const s = { x: 0, z: 0, fx: 0, fz: 0 }
    this.beat = 'won'
    this.phase = 'outro'
    // The race is over: the bikes stand at the gate with their engines off, and the two are on foot.
    this.world.pack.line(start)
    for (const rider of this.world.pack.hero.riders) rider.root.visible = false
    this.ctx.parkMotor?.()
    spotAt(24, 0, s)
    const yaw = Math.atan2(-s.fx, s.fz)
    // They stand there already: nobody falls out of the sky where no bike is.
    const floor = (right: number) => { const x = s.x + Math.cos(yaw) * right, z = s.z + Math.sin(yaw) * right; return { x, y: this.ctx.ground(x, z), z } }
    this.frame.win({ summary: card.title(), at: { x: s.x, z: s.z, yaw }, from: { aron: floor(-.52), joi: floor(.62) }, who: ['halli', 'gauja', 'gummi'], crowd: true })
    setTimeout(() => { this.phase = 'done' })
  }

  // ---- films ----
  private stand = () => { const h = this.world.pack.hero; return { x: h.at.x, z: h.at.z, yaw: h.yaw } }
  private lineShot(secs: number): Shot { return { secs, on: this.stand, from: { eye: [1.9, .95, -4.2], aim: [.5, 1.1, .4], fov: 54 }, to: { eye: [.35, 1.4, -3.5], aim: [0, 1.25, .4], fov: 58 }, ease: 'even' } }
  private at(s: number, lat: number, up: number) { return () => { const p = place(this.pit, s, lat, up); return { x: p[0], y: p[1], z: p[2] } } }
  /** From the air down to the gate, then low behind the line to number four. It stops two metres behind their bike, where play begins. */
  private opening(): Shot[] {
    return [
      { secs: 4.6, from: { eye: this.at(505, -120, 74), aim: this.at(300, 0, 0), fov: 48 }, to: { eye: this.at(30, -3.4, 5.2), aim: this.at(start, 0, 1), fov: 46 } },
      { secs: 3.4, join: 0, on: this.stand, from: { eye: [6.4, .7, -4.4], aim: [2.6, 1.0, .4], fov: 50 }, to: { eye: [.35, 1.4, -3.5], aim: [0, 1.25, .4], fov: 58 }, say: 'moto-3', act: t => { this.cheer(t > 1.4 ? 1 : 0) } },
    ]
  }

  advance() {}

  // ---- play ----
  update(dt: number, input: Drive) {
    const { ctx, frame, world, hands } = this, { pack, dress, crowd, roost, flock } = world, { hero } = pack, ride = hero.ride
    // Nobody else empties the list of lamps in a mission.
    lampField.clear()
    world.evening.lift()
    const playing = frame.playing && (this.beat === 'line' || this.beat === 'race')
    this.time += dt
    this.clock += dt
    const pair = !!ctx.pedals?.(), second = pair ? ctx.second?.() : undefined
    hands.gas = playing ? input.throttle : 0; hands.brake = playing ? input.brake : 0; hands.steer = playing ? input.steer : 0
    hands.boost = playing && input.boost; hands.press = playing && (ctx.itemHeld?.() ?? false)
    hands.wish = second ? { steer: second.steer, brake: second.brake } : undefined
    if (hands.gas && !frame.alone) this.driven = true
    this.idle = playing && !hands.gas && !hands.press && this.beat === 'race' ? this.idle + dt : 0
    // Nobody waits for ever: after a while the bike goes on by itself.
    if (this.idle > alone) hands.gas = Math.max(hands.gas, .8)
    if (playing && this.lone) hands.press = true
    ride.sway = ease(ride.sway, second && playing ? clamp(second.steer, -1, 1) : 0, 8, dt)
    if (hands.press && !this.pressing) this.pressedAt = this.time
    this.pressing = hands.press
    if (this.beat === 'line') this.cheer(0)
    // The count begins when the lens has come to rest behind them.
    if (this.beat === 'line') { if (frame.playing) this.count(); else this.clock = 0 }
    const racing = this.beat === 'race' || this.beat === 'flag', won = this.beat === 'won'
    // Past the flag they roll out and come to a stand in the picture.
    if (this.beat === 'flag') { hands.gas = 0; hands.brake = this.clock < .5 ? 0 : .5; hands.press = hands.boost = false; hands.steer = 0 }
    if (!racing && !won) for (const rig of pack.rigs) {
      const r = rig.ride
      r.duck = ease(r.duck, clamp(.35 + .5 * Math.sin(this.time * (5 + rig.index * .7) + rig.index * 2)), 8, dt); r.gas = clamp(Math.sin(this.time * (4 + rig.index * .5) + rig.index) * 1.6)
    }
    if (!won) pack.update(dt, this.time, hands, racing)
    for (const rig of pack.rigs) { for (const e of rig.ride.events) this.happen(rig, e); rig.ride.events.length = 0 }
    if (this.beat === 'race') this.race(pair)
    if (this.beat === 'flag') { this.cheer(1); this.chase.round = 1; if (this.clock > 5) this.over() }
    dress.update(dt, this.time, ride)
    crowd.joy.value = ease(crowd.joy.value, this.beat === 'flag' ? 1 : this.beat === 'race' ? .22 : .35, 2, dt)
    crowd.update(dt)
    // At the end a picture is taken from somewhere else, so nobody may be missing then.
    const lens = frame.cuts?.last ?? this.chase
    crowd.see(lens.eye, won ? lens.eye : lens.aim, lens.fov)
    flock.update(dt, this.chase.eye)
    roost.update(dt, pack.rigs, this.chase.eye)
    world.ground.update()
    if (won) this.after(dt)
    // Asked again here: the race may have ended a few lines above.
    if (this.beat !== 'won') {
      this.chase.update(dt, ride, this.time)
      pack.clear(this.chase.eye)
      this.sound(dt, ride.vs)
    } else if (frame.cuts) {
      // The lens of play goes along with the frame's, or the frame takes the distance between them for a jump and wipes.
      const { eye, aim, fov } = frame.cuts.last
      this.chase.eye.copy(eye); this.chase.aim.copy(aim); this.chase.fov = fov
    }
    if (frame.playing && this.beat !== 'won') frame.steps?.(this.beat === 'flag' ? laps : ride.lap, laps, { title: tr('Motocross', 'Mótorkross'), part: ride.s / lapLength })
    this.dial?.show?.(frame.playing && this.beat !== 'won')
    this.dial?.update(dt, { speed: ride.vs, boost: ride.fuel, nitro: ride.burn, steer: hands.steer, roll: ride.lean, pitch: ride.pitch })
    if (this.still) this.pose()
    if (this.lens) { const [a, b, fov] = this.lens; this.chase.eye.set(a[0], ctx.ground(a[0], a[2]) + a[1], a[2]); this.chase.aim.set(b[0], ctx.ground(b[0], b[2]) + b[1], b[2]); this.chase.fov = fov }
    ctx.draw(this.chase.eye, this.chase.aim, this.chase.fov, dt, undefined, ride.vs)
  }

  private count() {
    const { panel, ctx } = this, { hero } = this.world.pack, n = Math.floor((this.clock - .5) / .8)
    if (n >= this.counted && n < 3 && this.clock > .5) {
      this.counted = n + 1
      panel?.beat(String(3 - n))
      ctx.chime?.(523)
    }
    if (this.counted < 3 || n < 3) return
    ctx.chime?.(1046)
    this.near('clatter', hero.at.x, hero.at.z, 1)
    this.world.dress.drop()
    this.world.crowd.excite(hero.at.x, hero.at.z, 1)
    this.beat = 'race'
    this.clock = 0
    this.driven = this.driven && this.hands.gas > 0
    // Whoever loads the springs on the line and lets go with the gate shoots away.
    if (this.pressing || this.time - this.pressedAt < .9) { hero.ride.vs = 6.5; hero.ride.fuel = Math.min(1, hero.ride.fuel + .25) }
  }

  private race(pair: boolean) {
    const { world, frame } = this, r = world.pack.hero.ride
    this.cheer(0)
    if (r.lap === laps - 1 && !this.last) { this.last = true; this.frame.say('moto-11') }
    // One key at a time: the gas until he has found it, the button over the great jumps.
    const high = r.air && !r.trick && !!r.jump && r.jump.big > large && r.toGround > .55 && r.airTime > .12
    if (high && !this.capped && this.shown < showings) { this.capped = true; this.shown++ }
    if (!r.air) this.capped = false
    this.lone = high && !pair
    if (!this.driven || this.idle > sign) frame.guide.step('gas', { key: 'throttle', press: 'hold', seat: 'driver', waited: this.idle > sign, after: [999, 999] })
    else if (pair && high && this.capped) frame.guide.step('trick', { key: 'item', press: 'tap', seat: 'helper', after: [999, 999] })
    else frame.guide.clear()
    if (r.lap >= laps && r.s > finish) this.flagged()
  }
  private flagged() {
    const { hero } = this.world.pack
    this.place = hero.place
    this.beat = 'flag'
    this.frame.won?.()
    this.clock = 0
    this.frame.guide.clear()
    this.world.crowd.excite(hero.at.x, hero.at.z, 1)
  }
  private cheer(on: number) { const { hero } = this.world.pack; hero.joy = clamp(hero.joy + (on - hero.joy) * .08) }

  // ---- everything that is heard and thrown ----
  private happen(rig: Rig, e: Rig['ride']['events'][number]) {
    const { world, ctx, chase } = this, mine = rig === world.pack.hero
    world.roost.event(rig, e)
    if (e.kind === 'land') {
      for (const r of rig.riders) r.thud(e.hard)
      // The small hops of the washboard are felt in the forks, not heard one by one.
      if (!mine || e.air < .5) return
      ctx.impact?.('landing', clamp(e.hard / 13, .08, 1), this.ear(rig.at.x, rig.at.z))
      chase.thud(e.hard)
      if (e.trick) this.tricks++
    } else if (!mine) return
    else if (e.kind === 'splash') ctx.sceneCue?.('gust', { gain: .5, pan: this.ear(rig.at.x, rig.at.z).pan })
    else if (e.kind === 'rub') ctx.townSound?.('tyre', clamp(e.hard / 8, .1, .5), e.side * .5)
    else if (e.kind === 'fall') ctx.townSound?.('topple', .7, 0)
  }
  private ear(x: number, z: number) {
    const { eye, aim } = this.chase, dx = x - eye.x, dz = z - eye.z, distance = Math.hypot(dx, dz)
    right.set(-(aim.z - eye.z), 0, aim.x - eye.x).normalize()
    return { distance, pan: distance < .5 ? 0 : clamp((dx * right.x + dz * right.z) / distance, -1, 1) * .8 }
  }
  private near(cue: 'clatter', x: number, z: number, gain: number) { const at = this.ear(x, z); this.ctx.sceneCue?.(cue, { gain: gain * clamp(1.2 - at.distance / 60), pan: at.pan, distance: at.distance }) }
  private sound(dt: number, vs: number) {
    const { ctx, world } = this, { hero, rigs } = world.pack, r = hero.ride
    this.pack.forEach((p, i) => { const rig = rigs[i + 1]; p.x = rig.at.x; p.z = rig.at.z; p.speed = revs(rig.ride.vs); p.boost = rig.ride.burn })
    const { eye, aim } = this.chase
    ctx.motor?.(dt, this.beat === 'line' || this.beat === 'film' ? 6 * r.gas : revs(vs) + (r.air ? 1.5 * r.gas : 0), r.gas, r.slip > .8, 0, r.burn, undefined, undefined,
      { x: hero.at.x, z: hero.at.z, airborne: r.air, surface: r.y < this.pit.floor(r.s) - .6 ? 'water' : 'gravel', pack: this.pack, heading: Math.atan2(aim.x - eye.x, -(aim.z - eye.z)) })
  }

  private air?: { readonly people: Bed, readonly hill: Bed }
  private paged = 0
  private since = 0
  /** The engines are off, and nobody goes home yet: the crowd claps on in its mittens and the wind goes over the hill, on the page too, a little while. */
  private after(dt: number) {
    const { ctx, frame } = this, page = !!frame.party?.done, phase = frame.party?.play.phase
    this.paged = page ? this.paged + dt : 0
    this.since += dt
    // They begin loud, as one does for a winner, and it is the same hands that go on: never a second applause over the first.
    const air = this.air ??= { people: { cue: 'cheer', gain: loud, held: undefined, wait: 0 }, hill: { cue: 'wind', gain: 0, held: undefined, wait: 0 } }
    // In the one second in which nobody knows whether they are still in there, nobody claps either.
    const people = phase === 'still' ? 0 : this.since < 1.7 ? loud : page ? .34 * (1 - clamp((this.paged - 7) / 9)) : phase === 'up' ? .5 : phase === 'great' || phase === 'fall' ? .16 : .3
    const hill = phase === 'still' ? .25 : page ? .85 * (1 - clamp((this.paged - 20) / 14)) : .6
    for (const [bed, want] of [[air.people, people], [air.hill, hill]] as const) {
      // The same sound asked for within .12 s is one sound: whoever asks with every picture is refused for ever.
      if (!bed.held && want && (bed.wait -= dt) <= 0) {
        bed.wait = .25
        const held = bed.held = ctx.sceneCue?.(bed.cue, { gain: bed.told = Math.max(.01, bed.gain), hold: true })
        // Whatever ended it, a hidden window or the sound turned off: it is asked for again when it may be heard again.
        void held?.done.then(() => { if (bed.held === held) bed.held = bed.told = undefined })
      }
      bed.gain = ease(bed.gain, want, want < bed.gain && phase === 'still' ? 14 : 2.5, dt)
      if (Math.abs(bed.gain - (bed.told ?? 0)) > .004) bed.held?.move({ gain: bed.told = bed.gain })
    }
  }
  /** Photographs for whoever builds this: [right, up, ahead] of the bike. */
  private pose() {
    const [a, b, fov] = this.still!, h = this.world.pack.hero, put = (p: readonly number[], out: T.Vector3) => out.set(h.at.x + Math.cos(h.yaw) * p[0] + Math.sin(h.yaw) * p[2], h.at.y + p[1], h.at.z + Math.sin(h.yaw) * p[0] - Math.cos(h.yaw) * p[2])
    put(a, this.chase.eye); put(b, this.chase.aim); this.chase.fov = fov
  }
  dispose() { this.air?.people.held?.stop(); this.air?.hill.held?.stop(); this.world.release(); this.panel?.dispose(); this.dial?.dispose() }
}
