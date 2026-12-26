import * as T from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { CalmLens, type Sight } from './calm-lens'
import { cars, makeTune } from './cars'
import { tr } from './i18n'
import { missionKit } from './mission-kit'
import { OneKey } from './one-key'
import { roadMachineIcon } from './roadworks-card'
import { CabCrew, foreman, SoloCrew } from './roadworks-crew'
import { Haul } from './roadworks-haul'
import { DigStep } from './roadworks-job-dig'
import { bystanders, GravelStep, RollStep } from './roadworks-job-flat'
import { PipeStep } from './roadworks-job-pipe'
import { TipStep } from './roadworks-job-tip'
import type { Stage } from './roadworks-lay'
import { readRoadworks, roadSteps, saveRoadworks } from './roadworks-play'
import { roadAcross, slideMiddle, slideSite } from './roadworks-slide'
import { Smoke } from './roadworks-smoke'
import { roadworksWords } from './roadworks-voice'
import { clamp, tipAt, Works, type Step } from './roadworks-works'
import { Shadows } from './shadows'
import { makeVehicle } from './vehicle'
import { wayFinder, type WayFinder } from './way'
import { rideGuide } from './way-ride'

export { readRoadworks } from './roadworks-play'
export { roadMachineIcon, roadworksResult } from './roadworks-card'

// Vegavinna. A slide lies over Road 624. The digger takes it off, the lorry tips
// it, the digger lays a pipe under the road for the brook, the lorry lays gravel
// and the roller rolls it; and then the family's own car drives over the new
// stretch. One held key does the work of every machine.

const first = slideSite.station - slideMiddle
/** How the site lies when a step begins. */
const lies: readonly Stage[] = [0, 0, 2, 3, 5]
/** Metres a second of the car that opens the road under a held key, where it comes from and where it stops; and the seconds it is seen to have come before they leap. */
const drives = 9, comes = 66, goes = 15, stays = .9

const jobs = [
  () => tr('Dig the slide off the road', 'Mokið skriðunni af veginum'), () => tr('Tip the load off the lorry', 'Sturtið af vörubílnum'),
  () => tr('Lay the pipe under the road', 'Leggið rörið undir veginn'), () => tr('Spread gravel on the road', 'Dreifið möl á veginn'), () => tr('Roll the road smooth', 'Valtið veginn'),
]
export class Roadworks implements FieldMode {
  get errand() { return this.over >= 0 ? tr('Drive over the new road', 'Keyrið yfir nýja veginn') : jobs[Math.min(this.play.step, jobs.length - 1)]() }
  phase: 'drive' | 'done' = 'drive'
  /** What the story asks of a visit. */
  readonly play: { step: number, mode: 'open' | 'drive' | 'finale', phase: string } = { step: 0, mode: 'open', phase: 'drive' }
  readonly parts = 5
  readonly works: Works
  readonly haul: Haul
  readonly dig: DigStep; readonly tip: TipStep; readonly pipe: PipeStep; readonly gravel: GravelStep; readonly roll: RollStep
  readonly steps: readonly Step[]
  readonly key: OneKey
  readonly lens: CalmLens
  /** For pictures: eye and aim in the site's own metres, heights over the ground. */
  still?: { u: number, v: number, y: number, tu: number, tv: number, ty: number, fov?: number }
  /** Seconds of play. */
  time = 0
  private readonly kit
  private readonly smoke = new Smoke()
  private readonly crew: CabCrew; private readonly driver: SoloCrew; private readonly mate: SoloCrew
  private readonly foremen
  private readonly way?: WayFinder
  /** How fast the machine goes. While an arm works there is none. */
  private readonly dial
  private readonly ride = { x: 0, z: 0, yaw: 0, speed: 0 }
  /** The second of two has the machine now. */
  private helped = false
  /** The lens has come to the machine. */
  private saw = true
  /** The step whose key was shown already: a step of the lens to the side is no new one. */
  private signed = 0
  private readonly car
  private readonly end: Sight
  /** Seconds since the last machine was done, where the car is, metres along the site, how fast it goes, and the seconds since it came. */
  private over = -1; private u = comes; private pace = 0; private come = 0
  /** Machines that are done go on by themselves, out of the way: metres they have gone. */
  private leaves = 0; private moves = 0
  private readonly diesel = cars.find(c => c.id === 'massey-max')
  private readonly dieselTune = this.diesel && makeTune(this.diesel)
  private readonly eye = new T.Vector3(); private readonly aim = new T.Vector3(); private readonly at = new T.Vector3()
  private note = 0
  private readonly spot = { x: 0, z: 0, heading: 0 }

  constructor(private readonly ctx: FieldContext, resume: boolean, _confirm: () => string) {
    const kit = this.kit = missionKit(ctx), hero = () => ctx.driverHero?.() ?? 'aron', saved = readRoadworks()
    kit.words(roadworksWords)
    // Begun anew is begun anew, also for whoever leaves before the first machine is done.
    if (!resume && saved.active) saveRoadworks({ completed: saved.completed, active: false, step: 0 })
    this.key = new OneKey(ctx)
    const works = this.works = new Works(ctx, kit)
    works.lay(0)
    this.haul = new Haul(works.site, ctx.track, works.rocks, { from: first + 8.7, to: tipAt.station - 4.2, beside: 3.3, lane: 1.2, turn: tipAt.lateral - 1.2, ahead: true, fast: 4.8 }, works.tip)
    this.dig = new DigStep(works, this.haul)
    this.tip = new TipStep(works, this.haul)
    this.pipe = new PipeStep(works, this.dig.dig.digger)
    this.gravel = new GravelStep(works, this.pipe.back)
    this.roll = new RollStep(works)
    this.steps = [this.dig, this.tip, this.pipe, this.gravel, this.roll]
    bystanders(works)
    ctx.root.add(this.haul.lorry.root, this.smoke.mesh)
    for (const o of [this.haul.lorry.root, this.smoke.mesh]) works.above(o)
    this.crew = new CabCrew(hero)
    this.driver = new SoloCrew(hero()); this.mate = new SoloCrew(hero() === 'aron' ? 'joi' : 'aron')
    this.driver.board(this.dig.cab); this.mate.board(this.haul.lorry.cab)
    this.foremen = (['gummi', 'mummi'] as const).map(who => { const f = foreman(who); ctx.root.add(f.root); works.above(f.root); return f })
    const cx30 = cars.find(c => c.id === 'cx30') ?? ctx.car
    this.car = makeVehicle(cx30, makeTune(cx30))
    ctx.prepareVehicle?.(this.car)
    Shadows.prepare(this.car.root)
    ctx.root.add(this.car.root)
    works.above(this.car.root)
    if (typeof document !== 'undefined') { this.way = wayFinder(ctx); this.way.show(false) }
    this.dial = rideGuide(ctx, 'tractor', false)
    this.dial.show(false)
    const y = works.at(24, roadAcross, this.at).y
    this.end = { eye: works.at(-6.5, 8.6, undefined, 0), aim: works.at(25, 14.2, undefined, 0).setY(y - .2), fov: 44, travel: 3, round: works.at(1, -6, undefined, 5) }
    this.end.eye.y = Math.max(y + 3, works.site.height(this.end.eye.x, this.end.eye.z) + 2)
    this.lens = new CalmLens(this.dig.sight, (x, z) => works.site.height(x, z))
    const begun = resume && saved.active ? saved.step : 0
    this.enter(begun, true)
    if (!begun) this.film()
    works.update(0)
    this.draw(0)
  }
  /** One slow look at the slide, and into the view of play. No word is said in it. */
  private film() {
    const { works, kit } = this
    kit.film([{ secs: 4.4, from: { eye: () => works.at(41, 0, new T.Vector3(), 8), aim: () => works.at(17, 14, new T.Vector3(), .6), fov: 46 }, to: { eye: () => works.at(31, 2, new T.Vector3(), 5.2), aim: () => works.at(13, 12.5, new T.Vector3(), 1), fov: 44 } }],
      { land: 2.2, after: () => { this.play.mode = 'drive'; this.key.begin(); kit.say('host-roadworks-1') } })
    if (!kit.theatre) this.play.mode = 'drive'
  }

  /** anew: the site is laid out for it, as after a pause of days or in a test. */
  private enter(step: number, anew = false) {
    const { works, play, dig, pipe, roll, haul, gravel, lens } = this, now = this.steps[step]
    play.step = step
    if (anew) {
      this.signed = step
      this.over = -1; this.phase = 'drive'; play.phase = 'drive'; this.u = comes; this.pace = this.come = 0
      play.mode = step ? 'drive' : 'open'
      works.lay(lies[step])
      pipe.away(step < 2)
      this.leaves = this.moves = 0
      if (step > 2) { pipe.lie(); this.leaves = pipe.park() }
      if (step > 3) this.moves = gravel.park()
      if (step < 2) dig.renew()
      haul.stand(step < 1 ? 'digger' : 'heap', step > 1 ? 1 : 0)
      if (step === 1) { dig.begin(); haul.stand('digger', 0); haul.stay = true; this.load() }
    } else if (step === 2) {
      // Nobody looks this way now: the last of the slide is gone, and what the brook did to the road under it is seen.
      works.lay(2, false, false)
    }
    // From the tip the lorry goes for gravel, and stands ready with it while the pipe is laid.
    if (anew || step < 2) haul.lorry.root.visible = step < 2
    gravel.lorry.root.visible = step > 1
    if (step === 2) gravel.wait()
    // While the lorry goes by it stands beside the road.
    if (step < 4) roll.park(step < 2)
    now.begin()
    if (step === 1) this.way?.to({ ...this.tip.goal, radius: 4, open: false })
    this.watchers(step)
    const pair = step < 2
    this.driver.show(pair); this.mate.show(pair); this.crew.root.visible = !pair
    if (!pair) this.crew.board(now.cab)
    // It has come nearly as far as the new stretch, and waits there.
    this.car.root.visible = step === 4
    if (anew) lens.at(now.sight)
    this.key.begin()
  }
  /** A full lorry, for a visit that goes on with the second step. */
  private load() {
    const { box } = this.haul.lorry, mix = Float32Array.of(.04, .66, .1, .2)
    for (let i = 0; i < 300; i++) box.fill((Math.random() - .5) * 2, .2 + Math.random() * 2.8, 5 / 300, mix, .3, .4)
    for (let i = 0; i < 20; i++) box.step(.05, () => {})
  }
  /** Gummi and Mummi stand well away from the wheels. */
  private watchers(step: number) {
    const { works } = this, [u, v] = step < 2 ? [.5, 4] : step < 3 ? [5.5, 2.5] : [14, 2.5]
    this.foremen.forEach((f, i) => { works.at(u - i * .8, v - i * .4, f.root.position); f.root.rotation.y = -(works.along + (step < 2 ? .8 : .9)) })
  }

  /** Enter: nothing here waits for it; the frame kit passes over the film by itself. */
  advance() {}
  update(dt: number, input: Drive) {
    const { kit, key, works, haul, play, steps } = this, playing = kit.playing && this.phase === 'drive', step = steps[play.step], busy = playing && this.over < 0
    // The last machine has gone, and the family's own car has the key: once it is in the picture, for whoever still holds on from the rolling.
    const rides = playing && this.over >= .4 && !this.come && this.lens.sight === this.end && this.lens.there > .85
    if (busy) this.time += dt
    // What the second one does: beside the first, or instead of them.
    const helps = key.pair && step.helps, theirs = helps && !step.together
    // Their turn has come: their key is shown.
    if (theirs && !this.helped) key.begin()
    this.helped = theirs
    key.update(dt, input.throttle > .3, rides || busy && step.wanted && !theirs, rides && key.pair || busy && helps)
    // No sign over a place that only goes by, and no dial before the machine is seen.
    const seen = this.lens.there > .85, turn = this.over < 0 ? play.step : steps.length
    if (seen && !this.saw && this.signed !== turn) { this.signed = turn; key.begin() }
    this.saw = seen
    if (!playing || !seen || this.over >= 0 && this.lens.sight !== this.end) key.hide()
    const pace = theirs ? key.mate : key.pace
    if (this.over < 0) step.update(playing ? dt : 0, { pace, mate: key.mate, steer: playing ? input.steer : 0, pair: key.pair, there: this.lens.sight === step.sight && this.lens.there === 1 })
    if (play.step === 1) this.dig.fold(playing ? dt : 0)
    if (play.step < 2) haul.update(dt, !playing ? 0 : play.step ? pace : key.pair ? key.mate : 1)
    if (play.step === 1 && this.way) {
      const { root, heading, speed } = haul.lorry
      this.way.show(playing && haul.state === 'goes')
      this.way.update(dt, { x: root.position.x, z: root.position.z, yaw: heading, speed: Math.abs(speed) })
    }
    this.ride.speed = this.over < 0 ? Math.abs(step.speed) : this.pace
    this.dial.update(dt, this.ride, undefined, seen && (rides || busy && (play.step === 1 || play.step > 2)))
    // Those that are done go on along the road and off it.
    if (play.step === 3) this.leaves = this.pipe.leave(dt, this.leaves)
    if (play.step === 4) this.moves = this.gravel.leave(dt, this.moves)
    if (this.over >= 0) this.roll.leave(dt)
    works.update(dt)
    if (busy && step.done) this.next()
    if (this.over >= 0) this.open(dt, rides)
    // Not before the roller is out of the picture.
    if (this.over > 1.2) this.lens.go(this.end)
    else if (this.over < 0) this.lens.go(steps[play.step].sight)
    this.lens.update(dt)
    // The empty lorry goes when nobody sees it any more.
    if (play.step === 2 && this.lens.there > .7) haul.lorry.root.visible = false
    this.alive(dt)
    this.noise(dt, pace)
    if (playing) this.kit.steps(this.over >= 0 ? roadSteps.length : play.step, roadSteps.length, { picture: roadMachineIcon(roadSteps[play.step] ?? 'roller') })
    this.draw(dt)
  }
  private next() {
    const { play, ctx } = this
    // Two soft notes: that is done.
    ctx.chime?.(440); this.note = .17
    if (play.step === roadSteps.length - 1) {
      this.over = 0
      this.key.begin()
      // The road is mended. The win is written before the place is cleared: they may leave while they drive over it.
      this.kit.won()
      saveRoadworks({ completed: true, active: false, step: 0 })
      return
    }
    this.keep(play.step + 1)
    if (play.step === 1) this.way?.show(false)
    this.enter(play.step + 1)
  }
  private keep(step: number) { saveRoadworks({ completed: readRoadworks().completed, active: true, step }) }
  /** The road is open: the child drives the family's car over the new stretch, either of two does, and Gummi lifts a hand. */
  private open(dt: number, rides: boolean) {
    const was = this.over, { key, ctx } = this
    this.over += dt
    if (was < .5 && this.over >= .5) this.kit.say('roadworks-open')
    // The key is its pedal. Let go, it rolls to rest; and at the end of the new stretch it stops by itself.
    const hold = rides ? drives * Math.max(key.pace, ctx.pedals?.()?.[1] ? key.mate : 0) : 0
    this.pace = Math.min(this.pace + Math.max(-1.8 * dt, Math.min(3.2 * dt, hold - this.pace)), Math.sqrt(2 * 3.4 * Math.max(0, this.u - goes)))
    this.u -= this.pace * dt
    if (this.phase === 'done' || this.u > goes + .05) return
    this.come += dt
    if (this.come < stays) return
    this.phase = 'done'; this.play.phase = 'done'; this.play.mode = 'finale'
    // They stand on the old road, and between them one sees the car and the whole of the new one. Gummi and Mummi stand there already.
    const at = this.works.at(1.2, roadAcross - 1.2, new T.Vector3()), party = this.ctx.root.getObjectByName('Celebration')
    if (party) this.works.above(party)
    this.kit.win({ summary: tr('The road is open.', 'Vegurinn er opinn.'), at: { x: at.x, z: at.z, yaw: this.works.along + Math.PI - .12 }, who: ['betty'] })
  }
  private alive(dt: number) {
    const { play, haul, dig, pipe, gravel, smoke, works, kit, car } = this, step = this.steps[play.step], hard = clamp(step.power)
    if (play.step === 0) { smoke.puff(dig.dig.digger.smoke, dt, hard); smoke.puff(haul.lorry.smoke, dt, .1) } else if (play.step === 1) smoke.puff(haul.lorry.smoke, dt, hard)
    else if (play.step === 2) smoke.puff(pipe.digger.smoke, dt, hard)
    else if (play.step === 3) smoke.puff(gravel.lorry.smoke, dt, hard)
    smoke.update(dt)
    this.crew.update(dt, 0); this.driver.update(dt, 0); this.mate.update(dt, haul.waits ? 1.2 : 0)
    const talks = kit.host.speaking
    this.foremen.forEach((f, i) => f.update(dt, talks && !i ? 1 : 0, this.over > 2.5 && !i ? 1 : 0))
    if (car.root.visible) {
      const { x, z, heading } = works.on(this.u, roadAcross - 1.7, this.spot)
      car.root.position.set(x, works.site.height(x, z), z)
      car.root.rotation.y = -(heading + Math.PI)
      car.lamps.emission.y = 1
      car.update(dt, this.pace, 0, false, false)
    }
  }
  private noise(dt: number, pace: number) {
    const { ctx, play, works } = this, step = this.steps[play.step], { speed = 0, tracked = false, stone = 0, gravel = 0 } = { speed: Math.abs(step.speed), ...step.sound }, quiet = this.over >= 0
    if (this.note > 0 && (this.note -= dt) <= 0) ctx.chime?.(587.33)
    if (quiet) ctx.motor?.(dt, this.pace, .2 + .5 * this.key.pace, false, 0, false)
    else ctx.motor?.(dt, speed, Math.max(.2, step.power * Math.max(pace, .2)), false, 0, false, this.diesel, this.dieselTune)
    ctx.works?.()?.update(dt, { speed: quiet ? 0 : speed, tracked, whine: 0, stone: quiet ? 0 : stone, gravel: quiet ? clamp(works.flow) : gravel, hum: 0 })
  }
  private draw(dt: number) {
    const { ctx, still, lens, works: { site: { field } } } = this
    if (still) {
      const { u, v, y, tu, tv, ty, fov = 45 } = still, a = field.worldX(u, v), b = field.worldZ(u, v), c = field.worldX(tu, tv), d = field.worldZ(tu, tv)
      ctx.draw(this.eye.set(a, field.height(a, b) + y, b), this.aim.set(c, field.height(c, d) + ty, d), fov, dt)
    } else ctx.draw(lens.eye, lens.aim, lens.fov, dt)
  }
  /** The start of a step, as if those before were done: 1 to 5. */
  skipTo(part: number) { this.enter(Math.max(0, Math.min(roadSteps.length, part) - 1), true); this.play.mode = 'drive' }
  dispose() {
    this.ctx.works?.()?.silence()
    this.key.dispose()
    this.way?.dispose()
    this.dial.dispose()
    this.works.rocks.dispose()
  }
}
