import * as T from 'three'
import type { Race } from '../race'
import { Motion, snapshot, type SceneState } from '../replay'
import type { VehicleModel } from '../types'
import type { Height } from './camera-moves'
import type { Director } from './director'
import { pace, programme, type Chapter } from './programme'
import type { Playback, RaceTape } from './tape'
import { Operator, Scout, type Stand } from './tv-cameras'

// The replay. The race is driven again from its tape, so everything that flew,
// burst and slid does it once more, and the crew of tv-cameras.ts films the
// best of it. Between two chapters the last picture stays for a moment while the
// tape runs forward.

export type RerunPlace = { race: Race, own: readonly number[], height: Height, sun: T.Vector3, tape: RaceTape }
export type RerunCue = 'cut' | 'wipe' | 'open' | 'slow' | 'by' | 'end'

/** Ticks that run behind the wipe, so that dust hangs and springs move when it opens. */
const lead = 46
/** Milliseconds a picture may spend on running the tape forward. */
const slice = 22
export const closing = .26

export class Rerun implements Director {
  readonly chapters: readonly Chapter[]
  readonly everyone = true
  readonly cues: RerunCue[] = []
  state: SceneState
  moved = false
  done = false
  /** Which chapter runs. */
  index = 0
  /** 0 its own picture, 1 the last one kept. */
  wipe = 1
  /** The race that is being driven for the picture. */
  readonly race: Race
  private readonly play: Playback
  private readonly motion: Motion
  private readonly scout: Scout
  private readonly crew: Operator
  private phase: 'seek' | 'roll' | 'run' | 'close' = 'seek'
  private stands: Stand[] = []
  private shot = 0
  private ticks = 0
  private rest = 0
  private real = 0
  private coast = 0
  private slowed = false
  private passed = Infinity

  constructor(private readonly place: RerunPlace) {
    const { tape, race } = place
    this.chapters = programme(tape, race.track, place.own)
    this.play = tape.play()
    this.race = this.play.race
    this.motion = new Motion(this.race, true)
    this.state = this.motion.view(0)
    this.scout = new Scout({ track: race.track, height: place.height, sun: place.sun, tape })
    this.crew = new Operator({ track: race.track, height: place.height, sun: place.sun, tape }, this.scout)
    this.stands = this.scout.walk(this.chapter)
  }

  get chapter() { return this.chapters[this.index] }
  get cut() { return this.chapter.cuts[this.shot] }
  get focus() { return this.crew.focus }
  get reach() { return this.crew.reach }
  get station() { return this.state.racers[this.cut.car].distance }
  /** The moment is in the picture, with nothing over it. */
  get showing() { return this.phase === 'run' }
  /** Nothing to draw: the tape runs forward behind the last picture. */
  get blind() { return this.phase === 'seek' }
  /** The end of a chapter: its last picture stays until the next one is there. */
  get closing() { return this.phase === 'close' }
  get glare() { return this.crew.glare }
  /** Which camera has the picture. */
  get kind() { return Scout.kind(this.cut, this.stands[this.shot]) }
  /** How fast it runs now. */
  get rate() { return this.phase === 'run' || this.phase === 'close' ? pace(this.chapter, this.ticks) : 1 }

  /** On to the next moment, at once. */
  next() { if (this.phase === 'run') this.close() }
  /** That was enough. */
  end() {
    this.last = true
    if (this.phase === 'run') this.close()
  }
  private last = false
  private close() {
    this.phase = 'close'
    this.wipe = 0
    this.cues.push('wipe')
  }

  /** Move on by a frame. After it state is the picture, unless blind. */
  step(dt: number) {
    this.cues.length = 0
    this.moved = false
    this.real = dt
    if (this.done) return
    // Enough, and nothing in the picture yet: it need not open at all.
    if (this.last && (this.phase === 'seek' || this.phase === 'roll')) {
      this.done = true
      this.cues.push('end')
    } else if (this.phase === 'seek') this.seek()
    else {
      this.roll(dt * this.rate)
      if (this.phase === 'close') {
        this.wipe = Math.min(1, this.wipe + dt / closing)
        if (this.wipe >= 1) this.turn()
      } else if (this.phase === 'roll') {
        if (this.ticks < this.from) return
        this.phase = 'run'
        this.wipe = 0
        this.cues.push('open')
      } else this.edit()
    }
  }
  private get from() { return this.chapter.cuts[0].from }

  private turn() {
    // A copy that went its own way would show a race nobody drove.
    if (this.last || this.index + 1 >= this.chapters.length || this.play.astray() > .5) {
      this.done = true
      this.cues.push('end')
      return
    }
    this.index++
    this.shot = 0
    this.stands = this.scout.walk(this.chapter)
    this.phase = 'seek'
  }

  private seek() {
    const { play } = this, to = this.from - lead, until = performance.now() + slice
    while (play.tick < to) {
      this.motion.beforeTick()
      play.step()
      if (play.tick % 32 === 0 && performance.now() > until) return
    }
    this.ticks = play.tick
    this.rest = this.coast = 0
    this.state = this.motion.view(1)
    this.phase = 'roll'
    this.moved = true
    this.slowed = false
    this.crew.cut()
  }

  private roll(dt: number) {
    const { play } = this
    this.rest += dt * 120
    while (this.rest >= 1) {
      this.rest--
      this.ticks++
      if (play.done) continue
      this.motion.beforeTick()
      play.step()
    }
    this.state = this.motion.view(Math.min(1, this.rest))
    if (play.done) this.drift(dt)
  }
  // Over the line nobody has the wheel any more: everybody rolls on.
  private drift(dt: number) {
    this.coast += dt
    const state = snapshot(this.state)
    for (const r of state.racers) r.distance += r.speed * this.coast
    state.time += this.coast
    this.state = state
  }

  // The next camera takes over.
  private edit() {
    const { chapter } = this, last = this.shot === chapter.cuts.length - 1
    if (!last && this.ticks >= this.cut.to) {
      this.shot++
      this.crew.cut()
      this.passed = Infinity
      this.cues.push('cut')
    } else if (last && this.ticks >= this.cut.to - closing * 120 * this.rate) this.close()
    if (!this.slowed && this.rate < .7) {
      this.slowed = true
      this.cues.push('slow')
    }
  }

  aim(cam: T.PerspectiveCamera) {
    const { cut, stands, shot } = this
    this.crew.aim(cam, this.real, this.kind, cut, stands[shot], (this.ticks + this.rest - cut.from) / (cut.to - cut.from), this.state, this.cars)
    // Somebody goes by, close.
    const away = cam.position.distanceTo(this.crew.focus)
    if (this.passed < 15 && away > this.passed && this.passed !== 0) {
      this.cues.push('by')
      this.passed = 0
    } else if (this.passed !== 0) this.passed = away
  }
  private cars: readonly VehicleModel[] = []
  pose(cars: readonly VehicleModel[]) {
    this.cars = cars
    for (const car of cars) car.root.updateMatrixWorld()
  }
}
