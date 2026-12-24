import type { Soundtrack } from '../audio'
import type { Inputs } from '../input'
import type { Photo, PhotoHost } from '../photo'
import type { Race } from '../race'
import { Motion, type SceneState } from '../replay'
import { skyDirection, type SkyLight } from '../sky'
import type { Stage } from '../stage'
import { terrainFor } from '../terrain-height'
import { AnyPress } from './any-press'
import { seatColours } from '../arena-seats'
import { isRacingTrack } from '../tracks'
import { Arrival, type ArrivalScene } from './arrival'
import { alone, Finale } from './finale'
import { closing, Rerun } from './rerun'
import { ShowFrame } from './show-frame'
import type { RaceTape } from './tape'

// Who has the picture: the race, or one of its shows. main.ts asks once a
// frame. While a show runs the race does not step, and any button ends it.

export type ShowHost = {
  stage(): Stage | undefined
  audio: Soundtrack
  input: Inputs
  /** The replay is over and the results are back. */
  returned?(): void
  /** Where a mouse is pressed. */
  window?: Window
  /** The player has asked for no motion. */
  still(): boolean
  /** Somebody to take pictures of this moment, with the tools in mount. */
  photographer?(race: Race, state: SceneState, mount: HTMLElement, more: Pick<PhotoHost, 'star' | 'look' | 'pose'> & { /** Another light is lit, and everything that stood there has been built again. */ relit?(): void }): Photo
  failed?(error: unknown): void
}

export class RaceShow {
  private readonly frame_: ShowFrame
  private arrival?: { show: Arrival, race: Race, /** Two share the screen that follows. */ pair: boolean, view: ReturnType<Motion['view']>, scene?: ArrivalScene }
  private finale?: { show: Finale, race: Race, results?: () => void, won: readonly number[] }
  private rerun?: { show: Rerun, first: boolean }
  /** The replay stands still, or the podium, and somebody takes a picture of it. */
  private photo?: Photo
  /** Whether driving keys chose nothing on the page below. */
  private flying: Inputs['flying'] = false
  /** The race on tape, as long as its podium stands. */
  private tape?: RaceTape
  /** The wipe has started to run over the results: seconds until the replay has the picture. */
  private leaving?: { wait: number }
  private press?: AnyPress
  /** Courses this family has flown over since the game was opened. */
  private readonly flown = new Set<string>()
  private age = 0
  private pressed = false
  /** The wind round the lens, as long as a shot in the air lasts. */
  private air?: ReturnType<Soundtrack['sceneCue']>
  /** The one crowd that may be heard, and the seconds it has left. */
  private crowd?: { cue: ReturnType<Soundtrack['sceneCue']>, left: number }

  constructor(private readonly host: ShowHost, page: HTMLElement) { this.frame_ = new ShowFrame(page) }

  get active() { return !!this.arrival || !!this.finale || !!this.rerun }
  /** The replay, or a photographer, has the picture and the buttons. */
  get rerunning() { return !!this.rerun || !!this.leaving || !!this.photo }
  /** What it sounds like while the page below is not what one sees. */
  get sound() { return this.photo ? 'photo' as const : this.rerun ? 'race' as const : undefined }
  /** There is a race on tape to look at. */
  get taped() { return !!this.finale && !!this.tape }
  /** Presses belong to the show, not to a menu. */
  get busy() { return !!this.arrival || !!this.finale?.results }
  /** The finish plays and its results are not up yet. */
  get finishing() { return !!this.finale?.results }

  /** Fly in. The race waits at three. */
  arrive(race: Race, second: Race | undefined, light: SkyLight) {
    this.stop()
    const { host } = this, stage = host.stage()
    if (!stage?.show || host.still()) return
    const { track } = race, land = terrainFor(track), key = track.id + light
    const show = new Arrival({ track, racers: race.racers, own: second ? [0, 1] : [0], height: (x, z) => land.height(x, z),
      sun: skyDirection(track, light), course: stage.show.course, beat: () => host.audio.nextBeat, short: this.flown.has(key) })
    this.flown.add(key)
    this.arrival = { show, race, pair: !!second, view: new Motion(race).view(0) }
    this.press = new AnyPress(host.input)
    this.age = 0
    this.pressed = false
    stage.director = show
    this.frame_.open('arrival', this.key)
    this.frame_.fade(1)
    if (show.scene === 'valley') this.frame_.title(track, light)
  }

  /** Everybody is home. The show leads to the results; false when they should come at once. */
  finish(race: Race, second: Race | undefined, light: SkyLight, results: () => void, tape?: RaceTape) {
    this.stop()
    const { host } = this, stage = host.stage()
    if (!stage?.show || host.still() || !isRacingTrack(race.track)) return false
    const { track } = race, land = terrainFor(track)
    // On a shared screen the show follows whoever came in last, just now.
    const home = (r: Race) => r.player.finished ?? -1
    const own = second ? (home(second) > home(race) ? [1, 0] : [0, 1]) : [0]
    this.own = own
    const show = new Finale({ race, own, height: (x, z) => land.height(x, z), sun: skyDirection(track, light), art: stage.show })
    this.finale = { show, race, results, won: second ? [race.position, second.position] : [race.position] }
    this.tape = tape
    this.press = new AnyPress(host.input)
    this.age = 0
    stage.director = show
    host.audio.curtain()
    this.frame_.open('finale', this.key)
    // One of them stayed out there: nobody is crossing the line now, so it begins with the podium.
    if (second && Math.min(home(race), home(second)) < 0) show.skip()
    return true
  }

  private celebrate(dt: number) {
    const { host, frame_: frame } = this, stage = host.stage(), finale = this.finale!, { show } = finale
    if (!stage) return false
    this.age += dt
    const pressed = this.press?.poll() && this.age > 1.8
    show.step(dt)
    stage.drawShow(show.state, dt * show.rate)
    // The podium stays in the picture until the replay has its first.
    if (this.leaving) stage.keep(frame.still)
    this.quieten(dt)
    for (const cue of show.cues) this.cheer(cue)
    for (const shell of stage.show?.fireworks.opened ?? []) host.audio.festive(shell.kind, shell)
    frame.judge(show.marks)
    if (!finale.results) {
      this.wait(dt)
      return true
    }
    frame.hint(this.age > 1.9)
    if (pressed || show.scene === 'podium' && show.seconds > alone) {
      show.skip()
      this.settle()
    }
    return true
  }
  /** The results come up over the podium, which goes on living behind them. */
  settle() {
    const { finale } = this
    if (!finale?.results) return
    const { results } = finale
    this.hush(.4)
    finale.results = undefined
    finale.show.skip()
    finale.show.showing = true
    this.press?.dispose()
    this.press = undefined
    this.frame_.close()
    this.host.input.actions(false)
    results()
    this.offer()
  }

  // The results stay until somebody chooses something. Then the wipe runs over them.
  private wait(dt: number) {
    const { leaving } = this
    if (leaving && (leaving.wait -= dt) <= 0) this.roll()
  }

  /** From the results to the replay. */
  replay() {
    if (this.rerunning || !this.taped || this.finishing) return
    this.frame_.wipe('shut')
    this.host.audio.sceneCue('gust', { gain: .5, pitch: 1.6 })
    this.leaving = { wait: closing + .05 }
  }
  private roll() {
    const { host, tape } = this, finale = this.finale!, stage = host.stage()
    this.leaving = undefined
    this.frame_.offer()
    if (!stage?.show || !tape) return
    const { race, show: podium } = finale, land = terrainFor(race.track)
    stage.show.reset()
    const show = new Rerun({ race, own: podium.places.length ? this.own : [0], height: (x, z) => land.height(x, z), sun: skyDirection(race.track, stage.show.light), tape })
    // Its own race, so its boxes, weapons and lamps are the ones in the picture.
    stage.director = undefined
    stage.restart(show.race)
    stage.director = show
    this.rerun = { show, first: true }
    this.signs(show.chapters)
    host.audio.mode('race')
    host.window?.addEventListener('pointerdown', this.click)
  }
  // The replay hears what a menu hears, and its signs name just that.
  private signs(chapters: Rerun['chapters']) {
    const { input, photographer } = this.host
    this.frame_.replay(chapters.map(c => c.kind), input.navLabel('confirm'), input.navLabel('back'), photographer && this.cameraKey)
  }
  private readonly click = (e: Event) => {
    if (!this.photo) this.steer((e.target as Element | null)?.closest?.<HTMLElement>('[data-show-act]')?.dataset.showAct ?? 'confirm')
  }
  /** What the menu's buttons do to a replay. */
  steer(a: string) {
    const { rerun, photo } = this
    if (photo) {
      if (a === 'back' || a === 'pause') this.unfreeze()
      else photo.nav(a)
    } else if (!rerun) return
    else if (a === 'camera' && rerun.show.showing) this.freeze()
    else if (a === 'back' || a === 'pause') rerun.show.end()
    else if (a === 'confirm' || a === 'right') rerun.show.next()
  }

  // The tape stands still, and somebody walks round in the moment.
  private freeze() {
    const { host } = this, { show } = this.rerun!
    if (!host.photographer) return
    this.photo = host.photographer(show.race, show.state, this.studio(), { star: show.cut.car })
  }
  private studio() {
    const { host } = this, mount = this.frame_.studio(() => this.steer('back'))
    host.audio.mode('photo')
    this.flying = host.input.flying
    host.input.actions(false)
    return mount
  }
  /** Behind the results: a picture of the podium. False when there is none. */
  portrait() {
    const { host, finale } = this
    if (!finale || !finale.show.showing || finale.results || this.rerunning || !host.photographer) return false
    const { race } = finale
    this.photo = host.photographer(race, finale.show.state, this.studio(), { star: this.own[0], look: finale.show.heart, pose: cars => this.finale?.show.pose(cars),
      relit: () => {
        // In another light it is another trailer.
        this.again().step(1 / 60)
      } })
    return true
  }
  // And it runs on, in its own light and through the television's lens.
  private unfreeze() {
    const { photo } = this
    if (!photo) return
    const on = () => {
      const show = this.rerun?.show ?? this.finale?.show
      if (this.photo !== photo || !show) return
      this.drop()
      this.host.stage()!.director = show
      this.host.audio.mode(this.rerun ? 'race' : 'finish')
      if (!this.rerun) {
        this.offer()
        this.frame_.regain()
      }
    }
    if (photo.strange) photo.restore().then(on).catch(e => this.host.failed?.(e))
    else on()
  }
  private drop() {
    if (!this.photo) return
    this.photo.dispose()
    this.photo = undefined
    this.host.input.flying = this.flying
    this.host.input.actions(false)
    this.frame_.clear()
  }

  private televise(dt: number) {
    const { host, frame_: frame } = this, stage = host.stage(), { show } = this.rerun!
    if (!stage) return false
    show.step(dt)
    for (const cue of show.cues) {
      if (cue === 'wipe') frame.wipe('shut')
      else if (cue === 'open') frame.wipe('open')
      if (cue === 'wipe') host.audio.sceneCue('gust', { gain: .5, pitch: 1.6 })
      else if (cue === 'by') host.audio.sceneCue('launch', { gain: .55, car: show.state.racers[show.cut.car].car.id })
      else if (cue === 'slow') host.audio.sceneCue('hush', { gain: .8 })
    }
    if (show.done) return this.back(dt)
    if (show.blind) {
      // The last picture stays, and the row of moments has gone on.
      frame.at(show.index)
      return true
    }
    stage.drawShow(show.state, dt * show.rate)
    if (show.closing) stage.keep(frame.still)
    host.audio.update(dt * show.rate, show.race)
    return true
  }
  // The podium again, behind the results, as it was left.
  private back(dt: number) {
    const { host } = this, stage = host.stage()!
    this.quit()
    stage.restart(this.finale!.race)
    const show = stage.director = this.again()
    show.step(dt)
    stage.drawShow(show.state, dt)
    host.audio.mode('finish')
    this.frame_.wipe('open')
    this.offer()
    host.returned?.()
    return true
  }
  // The podium behind the results, as it was left, with what stands on the stage now.
  private again() {
    const stage = this.host.stage()!, { race, won } = this.finale!, land = terrainFor(race.track)
    const show = new Finale({ race, own: this.own, height: (x, z) => land.height(x, z), sun: skyDirection(race.track, stage.show!.light), art: stage.show! })
    show.settle()
    show.showing = true
    show.panel = 1
    this.finale = { show, race, won }
    return show
  }
  private offer() {
    if (this.host.photographer) this.frame_.offer(this.cameraKey, () => this.portrait())
  }
  private get cameraKey() {
    const { input } = this.host
    return input.bindingLabel(input.device === 'Keyboard' ? 'keyboard' : 'controller', 'camera', true).split(' / ')[0]
  }
  // Nothing of the replay stays but the wipe over it.
  private quit() {
    const { host } = this, stage = host.stage()
    this.leaving = undefined
    this.drop()
    if (!this.rerun) return
    this.rerun = undefined
    host.window?.removeEventListener('pointerdown', this.click)
    this.frame_.close()
    stage?.show?.reset()
    if (stage) stage.director = undefined
    host.input.actions(false)
  }
  private own: readonly number[] = [0]

  // One crowd at a time, and never longer than this: the cue itself has no end.
  private applaud(gain: number) {
    this.hush(.1)
    this.crowd = { cue: this.host.audio.sceneCue('cheer', { gain }), left: 1.7 }
  }
  private quieten(dt: number) { if (this.crowd && (this.crowd.left -= dt) <= 0) this.hush(.15) }
  private hush(fade: number) {
    this.crowd?.cue?.stop(fade)
    this.crowd = undefined
  }

  private cheer(cue: Finale['cues'][number]) {
    const { audio } = this.host, { race, won } = this.finale!, pan = Math.sin(this.age * 7.3) * .5
    if (cue === 'line') {
      this.applaud(1)
      this.frame_.won(won, won.length > 1 ? seatColours : undefined)
    } else if (cue === 'snap') audio.sceneCue('shutter', { gain: 1 })
    else if (cue === 'shell') audio.festive('mortar', undefined, pan)
    else if (cue === 'spin') audio.sceneCue('launch', { gain: 1, car: race.player.car.id })
    else if (cue === 'podium') {
      this.applaud(1.2)
      // Whoever stands up there has the medal in front of the machine.
      if (won.every(place => place < 4)) this.frame_.won([])
    }
    else if (cue === 'paper') audio.festive('paper')
  }

  private get key() {
    const { input } = this.host
    return input.device === 'Keyboard' ? '␣' : input.navLabel('confirm')
  }

  /** Draw this frame of the show. False when the race has the picture. */
  frame(dt: number) {
    if (this.photo) {
      const { input, audio } = this.host
      this.photo.draw(dt, input.devices.find(d => d.standard && d.label === input.device))
      if (this.rerun) audio.update(dt, this.rerun.show.race)
      return true
    }
    if (this.rerun) return this.televise(dt)
    if (this.finale) return this.celebrate(dt)
    const { arrival, host, frame_: frame } = this, stage = host.stage()
    if (!arrival || !stage) return false
    const { show, race, view } = arrival, { track } = race
    this.age += dt
    if (this.press?.poll()) this.pressed = true
    if (this.pressed && this.age > .35) show.skip()
    if (show.done) {
      if (arrival.pair) stage.drawShow(view, dt)
      this.part(stage)
      return false
    }
    stage.drawShow(view, dt)
    if (show.scene !== arrival.scene) this.heard(arrival.scene = show.scene, race)
    frame.fade(Math.max(0, 1 - this.age / .55))
    if (show.scene === 'valley') {
      frame.draw(stage.show!.course.head / track.length)
      frame.name(this.age > .5)
    } else frame.name(false)
    frame.hint(this.age > 1.4)
    host.audio.update(dt, race)
    // The last picture of the show is the first of the race.
    if (show.done) this.part(stage)
    return true
  }
  // One lens becomes two: the whole picture melts away over the shared screen instead of jumping to it.
  private part(stage: Stage) {
    const last = this.arrival?.pair && stage.keep()
    this.stop()
    if (last) this.frame_.melt(last)
  }

  // What each shot sounds like, with the cues the films of the valley have.
  private heard(scene: ArrivalScene, race: Race) {
    const { audio } = this.host
    this.air?.stop(.25)
    this.air = undefined
    if (scene === 'valley') this.air = audio.sceneCue('gust', { gain: .8 })
    else if (scene === 'flight') this.air = audio.sceneCue('gust', { gain: 1.1, pitch: 1.3 })
    else if (scene === 'comet') audio.sceneCue('glint', { gain: .7 })
    else if (scene === 'pipe') audio.sceneCue('bark', { gain: .8, car: race.racers[race.racers.length - 1].car.id })
    else if (scene === 'wheel') audio.sceneCue('bark', { gain: .9, car: race.player.car.id })
  }

  /** The race takes over, now. */
  stop() {
    this.hush(.1)
    this.quit()
    const { arrival, finale, host } = this
    if (!arrival && !finale) return
    this.arrival = this.finale = this.tape = undefined
    arrival?.show.skip()
    if (finale) host.stage()?.show?.reset()
    this.air?.stop(.2)
    this.air = undefined
    this.press?.dispose()
    this.press = undefined
    const stage = host.stage()
    if (stage) stage.director = undefined
    this.frame_.close()
    // The button that ended the show does nothing else.
    host.input.actions(false)
  }
}
