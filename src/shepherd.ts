import * as T from 'three'
import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import { missionKit } from './mission-kit'
import type { SceneCueName } from './scene-cues'
import { ShepherdCamera } from './shepherd-camera'
import { fold } from './shepherd-land'
import { shepherdPanel, tasks } from './shepherd-panel'
import { flockSize, partCount, ShepherdPlay, type Controls, type Cue } from './shepherd-play'
import { shepherdWords, type ShepherdLine } from './shepherd-words'
import { shepherdWorld } from './shepherd-world'
import { speedo, type Speedo } from './speedo'
import { storyVoiceClips } from './story-voices'
import { terrainFor } from './terrain-height'
import type { Car, Tune } from './types'
import { wayFinder, type Place, type WayFinder, type WayGoal } from './way'

// Göngur og réttir: the round-up from the hill to the fold,
// with everything one sees, hears and holds. The game itself is in shepherd-play.ts.

export class Shepherd implements FieldMode {
  readonly play: ShepherdPlay
  readonly parts = partCount
  private readonly kit
  private readonly world
  private readonly lens: ShepherdCamera
  private readonly hud
  private readonly ride: Car
  private readonly tune: Tune
  private readonly dial?: Speedo
  private readonly air?: WayFinder
  private readonly land?: WayFinder
  private readonly goal: WayGoal & { x: number; z: number } = { x: 0, z: 0 }
  private line: Place[] = []
  private relay = 0
  private readonly later: { in: number; run: () => void; film?: object }[] = []
  private readonly said = new Set<string>()
  private readonly spot = new T.Vector3()
  private readonly eye = new T.Vector3()
  private readonly aim = new T.Vector3()
  /** Seconds until the next one that falls into the river may be heard. */
  private wet = 0
  private ended = false
  private gone = false
  get phase() { return this.play.phase }
  get errand() { return tasks[this.play.part - 1]() }
  /** Every film of the round-up ends at Confirm, as the opening does. */
  get skippable() { return !!this.play.film }

  constructor(private readonly ctx: FieldContext, resume: boolean) {
    const ground = terrainFor(ctx.track), kit = this.kit = missionKit(ctx), tune = this.tune = ctx.tune(ctx.car)
    // The field motor uses ride identity to distinguish a swap from another frame.
    this.ride = { ...ctx.car, voice: 'quad' }
    ctx.mist?.()
    this.play = new ShepherdPlay(resume, { height: ctx.ground, wet: (x, z) => ground.wet(x, z), inYard: (x, z) => ground.inYard(x, z) }, ctx.car, tune)
    this.world = shepherdWorld(ctx, this.play, tune, (news, s) => {
      // Three fall in within a second, and one is heard.
      if (news.what === 'splash' && this.wet <= 0) { this.wet = .18 + .32 * Math.random(); ctx.townSound?.('break', .12 + .1 * s.size, this.at(s.x, s.z).pan) }
    })
    this.lens = new ShepherdCamera(this.play, ctx.ground, this.world.seen)
    this.hud = shepherdPanel(ctx, this.play)
    if (typeof Image !== 'undefined' && typeof HTMLCanvasElement !== 'undefined') {
      this.dial = speedo(ctx, 'drone')
      // From the drone the beam and the ring are enough: a line in the air lies over the sheep one looks for.
      this.air = wayFinder(ctx, { space: 'air', line: false })
      this.land = wayFinder(ctx, { open: true })
    }
    kit.words(shepherdWords)
    this.frame(0)
  }
  /** Straight to one of the five parts, as if the ones before were done. */
  skipTo(part: number) { this.play.skipTo(part); this.later.length = 0 }

  advance() {
    if (this.gone || this.phase === 'done') return
    this.play.advance()
    this.finish()
  }
  private finish() {
    if (this.ended || this.phase !== 'done') return
    this.ended = true
    this.kit.win({
      summary: tr('80 sheep are home.', '80 kindur komnar heim.'), score: flockSize,
      at: { x: fold.x + 28.3 * Math.sin(2.26), z: fold.z - 28.3 * Math.cos(2.26), yaw: 1.93 }, machine: this.world.quad.root, who: ['logi', 'gudni', 'eyrun'],
    })
  }

  update(dt: number, input: Controls) {
    if (this.gone) return
    const { play, ctx, lens, kit } = this, pair = kit.playing && play.part > 1 && play.part < 6 ? ctx.seats?.() : undefined
    // Each seat has its own machine here. R is the driver's horn, and only the pause menu sets them back.
    const hands: Controls = pair ? { ...pair.driver, reset: input.reset, kvitta: false } as Controls : input
    play.update(dt, hands, pair?.helper, lens.view)
    for (const cue of play.cues.splice(0)) this.answer(cue)
    this.wet -= dt
    this.open()
    this.tell()
    // Whoever is already holding the pedal need not be told to.
    if (this.pedal && hands.throttle > .3) kit.guide.clear()
    if (play.phase === 'outro' && play.film && play.film.t >= play.film.long) play.advance()
    this.soon(dt)
    this.frame(dt)
    const { run, part } = play
    if (part > 1 && play.phase === 'drive') ctx.motor?.(dt, Math.abs(run.speed), run.braking ? 0 : Math.max(hands.throttle, play.guided ? .5 : 0), false, run.impact, run.boosting, this.ride, this.tune, run)
    else ctx.parkMotor?.()
    this.finish()
  }
  private frame(dt: number) {
    const { play, ctx, lens, world } = this
    world.update(dt, lens.now.eye)
    const now = lens.update(dt), eye = this.eye.copy(now.eye), aim = this.aim.copy(now.aim), { fov } = now
    ctx.draw(eye, aim, fov, dt, world.quad, play.part > 1 && play.part < 6 ? play.run.speed : 0)
    this.lead(dt)
    this.hud.update(dt)
  }

  // ---- the way, the dial and the signs
  private lead(dt: number) {
    const { play, ctx, goal, air, land, dial, kit } = this, { part, run, drone, target } = play, on = play.phase === 'drive' && !play.film && kit.playing
    if (dial) {
      if (part === 1) { dial.turn('drone'); dial.update(dt, { speed: Math.hypot(drone.vx, drone.vz), height: drone.altitude }) }
      else { dial.turn('quad'); dial.update(dt, { speed: run.speed, steer: run.steer, nitro: run.boosting, impact: run.impact, recovered: run.recovered }) }
      dial.show(on && part < 6)
    }
    if (air) {
      air.show(on && part === 1)
      if (part === 1) {
        const y = ctx.ground(target.x, target.z) + 2.6
        if (target.kind !== 'none') { goal.x = target.x; goal.z = target.z; goal.y = y; goal.radius = target.r; goal.ring = false; goal.along = undefined }
        air.to(target.kind === 'none' ? undefined : goal)
        air.update(dt, { x: drone.x, z: drone.z, y: ctx.ground(drone.x, drone.z) + drone.altitude, yaw: drone.yaw, speed: Math.hypot(drone.vx, drone.vz) })
      } else air.to(undefined)
    }
    if (land) {
      // With the ram behind them the quad knows the way, and nothing is drawn on it.
      const show = on && part > 1 && part < 5 && target.kind !== 'none' && target.kind !== 'wait' && target.kind !== 'run'
      land.show(show)
      this.relay -= dt
      if (show && this.relay <= 0) { this.relay = 1.3; this.line = this.route() }
      if (part > 1) {
        goal.x = this.line.length ? this.line[this.line.length - 1].x : target.x
        goal.z = this.line.length ? this.line[this.line.length - 1].z : target.z
        goal.y = undefined; goal.radius = target.r; goal.ring = goal.beacon = false; goal.along = this.line
        land.to(show && this.line.length > 1 ? goal : undefined)
        land.update(dt, run)
      }
    }
  }
  /** From the wheels to the place that is asked for: round the flock, never through it. */
  private route(): Place[] {
    const { play } = this, { run, target, flock, part } = play, line: Place[] = [{ x: run.x, z: run.z }]
    const m = flock.middle, room = m.r + 7.5, a0 = Math.atan2(run.x - m.x, run.z - m.z), a1 = Math.atan2(target.x - m.x, target.z - m.z), turn = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)), r0 = Math.hypot(run.x - m.x, run.z - m.z), r1 = Math.hypot(target.x - m.x, target.z - m.z)
    if (Math.abs(turn) > .5 && r0 < room + 25 && part !== 3) {
      const n = Math.ceil(Math.abs(turn) / .22)
      for (let i = 1; i < n; i++) { const u = i / n, a = a0 + turn * u, r = Math.max(room, r0 + (r1 - r0) * u); line.push({ x: m.x + Math.sin(a) * r, z: m.z + Math.cos(a) * r }) }
    }
    line.push({ x: target.x, z: target.z })
    return Math.hypot(target.x - run.x, target.z - run.z) < 4 ? [] : spread(line)
  }
  private pedal = false
  /** The one key that is wanted now. Whoever holds it down need not be told. */
  private tell() {
    this.pedal = false
    const { play, kit, ctx, spot } = this, { guide } = kit, { part, flock, target } = play
    if (play.film || play.phase !== 'drive') { guide.clear(); return }
    const over = (x: number, z: number, h: number) => () => spot.set(x, ctx.ground(x, z) + h, z), seat = play.pair ? 'driver' as const : undefined
    // The dog goes by itself. Only where two play is somebody asked to send it, until it is on its way.
    const astray = play.pair && part === 2 && play.dog.mood !== 'fetch' ? flock.sheep.find(s => s.astray && s.kept < 0) : undefined
    if (part === 1 && !play.found.some(Boolean) && play.distance < 32 && target.kind === 'band') guide.step('bell', { key: 'item', press: 'tap', seat: ctx.pedals?.() ? 'helper' : undefined, at: over(target.x, target.z, 2.6) })
    else if (astray) {
      // Over the one that ran off as long as it is in the picture, and nowhere else: the dog goes by itself.
      this.inSight = this.sees(astray, this.inSight ? .62 : .5)
      if (this.inSight) guide.step('fetch' + astray.id, { key: 'item', press: 'tap', seat, at: () => spot.set(astray.x, ctx.ground(astray.x, astray.z) + 2, astray.z) })
      else guide.clear()
    } else if (part === 3 && play.bus.held) guide.clear()
    else if (part === 4 && target.kind === 'wait') { guide.clear(); this.say('gongur-9') }
    else { this.pedal = true; guide.step('drive' + part, { key: 'throttle', seat }) }
  }
  private inSight = false
  private sees(s: Place, wide: number) {
    const { eye } = this.lens.now, dx = s.x - eye.x, dz = s.z - eye.z, off = Math.atan2(dx, -dz) - this.lens.view
    return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < wide && Math.hypot(dx, dz) > 5
  }

  // ---- what one hears of it
  private at(x: number, z: number) {
    const { eye } = this.lens.now, dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz) + .01, view = this.lens.view
    return { pan: T.MathUtils.clamp((dx * Math.cos(view) + dz * Math.sin(view)) / d, -1, 1) * .8, distance: d }
  }
  private hear(name: SceneCueName, x: number, z: number, gain = 1) { this.ctx.sceneCue?.(name, { ...this.at(x, z), gain }) }
  /** What is asked for in a film belongs to that film: whoever ends it early hears none of the rest. */
  private after(seconds: number, run: () => void) { this.later.push({ in: seconds, run, film: this.play.film }) }
  private soon(dt: number) {
    for (let i = this.later.length - 1; i >= 0; i--) {
      const one = this.later[i], gone = !!one.film && one.film !== this.play.film
      if (!gone && (one.in -= dt) > 0) continue
      this.later.splice(i, 1)
      if (!gone) one.run()
    }
  }
  /** A line is said once in a round-up, and only one that can be heard is shown. The recording that opens the visit speaks the first, and the story needs its question about Kolla. */
  private say(id: ShepherdLine, now = false) { if (this.said.has(id) || id !== 'gongur-1' && id !== 'gongur-kolla' && !storyVoiceClips[id]) return; this.said.add(id); this.kit.say(id, now) }
  private bye() { this.say(this.ctx.onTrail ? 'gongur-kolla' : 'gongur-18') }
  private film?: string
  private answer(cue: Cue) {
    const { ctx, play, world } = this, { bus, dog, tup, target, drone } = play
    switch (cue) {
      case 'pulse': {
        this.hear('bell', drone.x, drone.z, .8)
        // They answer from where they stand: one hears which way.
        const { x, z, kind } = target
        if (kind === 'band') this.after(.55, () => this.hear('bell', x, z, 1.1))
        break
      }
      case 'found': this.hear('bleat', target.x, target.z, 1); this.say('gongur-3'); break
      case 'over': this.say('gongur-5'); break
      case 'whistle': this.hear('bark', dog.x, dog.z, .9); break
      case 'honk': this.hear('horn', bus.x, bus.z, 1.1); if (!ctx.sceneCue) ctx.horn?.('tractor'); break
      case 'leader': this.say('gongur-10', true); break
      case 'stomp': this.hear('thump', tup.x, tup.z, 1.1); this.after(.55, () => this.hear('thump', tup.x, tup.z, 1.1)); break
      case 'shake': {
        // A rattle that starts with one and runs through all of them, never on a beat.
        const l = play.flock.leader
        ;[0, .16, .45, .58, .93, 1.21, 1.34, 1.72].forEach((t, i) => this.after(1.25 + t, () => { this.hear('rope', l.x + (i % 3 - 1) * 5, l.z + i * .8, .45 + .04 * i); ctx.townSound?.('tyre', .08 + .015 * i, .3 * (i % 3 - 1)) }))
        this.after(2.4, () => this.hear('bark', dog.x, dog.z, .7))
        break
      }
      case 'pants': this.hear('rope', tup.x, tup.z, .9); this.after(1.25, () => this.hear('bleat', tup.x, tup.z, 1)); this.after(1.8, () => this.say('gongur-19', true)); break
      case 'open': this.say('gongur-13'); break
      // The gate falls to behind the last of them, and what is said goes on over the leap.
      case 'home': this.after(.1, () => { world.pen.cheer(); this.hear('cheer', fold.x, fold.z, .8); this.bye() }); break
      case 'done': this.bye(); ctx.sceneCue?.('strum', { gain: .6, seconds: 6.6 }); break // once: three at a time were a din
    }
  }
  /** The first words of each film. */
  private open() {
    const name = this.play.film?.name
    if (name === this.film) return
    // The words of the opening end with it.
    if (this.film === 'dawn') this.kit.host.hush()
    this.film = name
    if (name === 'dawn') this.after(.05, () => this.say('gongur-1'))
    if (name === 'saddle') this.after(.8, () => this.say('gongur-4'))
    if (name === 'bus') this.after(3.4, () => this.say('gongur-7'))
    if (name === 'ram') this.after(1.4, () => this.say('gongur-11'))
  }
  dispose() {
    this.gone = true
    this.later.length = 0
    this.hud.dispose()
    this.world.dispose()
    this.air?.dispose()
    this.land?.dispose()
    this.dial?.dispose()
    // Stage retires the complete field and its shared resources.
  }
}
/** A point every two metres. */
function spread(line: readonly Place[]) {
  const out: Place[] = []
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 2))
    for (let k = 0; k < n; k++) out.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n })
  }
  if (line.length) out.push(line[line.length - 1])
  return out
}
