import type { Vector3 } from 'three'
import { tr } from './i18n'
import type { Joy } from './joycon'
import type { Race } from './race'
import type { SceneState } from './replay'
import { skyDirection, type SkyLight } from './sky'
import type { Stage } from './stage'
import { terrainFor } from './terrain-height'
import type { VehicleModel } from './types'
import { viewpoints } from './viewpoints'
import { PhotoDesk, tools, type Keys, type Settings } from './show/photo-desk'
import { carShots, leans, lenses, PhotoFlight, shutters, still, stops, type Hands, type Shot } from './show/photo-flight'
import { develop, papers, type Paper, type Words } from './show/photo-paper'

// The photo mode: a moment that stands still, a camera somebody flies
// through it, and a picture on the disk. Works over any scene the race stage
// can draw: a paused race for one or two, or a moment of the replay.

const lights: readonly SkyLight[] = ['day', 'sunset', 'aurora', 'rain']
/** Pictures are this wide when the machine can draw them so. */
const wide = 3840
const dead = (v = 0) => Math.abs(v) < .16 ? 0 : Math.sign(v) * ((Math.abs(v) - .16) / .84) ** 1.6

type Pad = { axes: readonly number[], buttons: readonly number[], joy?: Joy }

export type PhotoHost = {
  /** What stands still. The race itself when it is only paused. */
  state?: SceneState
  /** Whose picture it is, seen from where the lens already stands. Otherwise the player's, from the best side. */
  star?: number
  /** What the lens turns to first. */
  look?: Vector3
  /** Puts the machines where they are, when that is not where the race has them: on a podium. */
  pose?(cars: readonly VehicleModel[]): void
  light: SkyLight
  /** The names of the keys and buttons in hand. The same object as long as nothing about them changes. */
  keys(): Keys
  /** Build the same place in another light. */
  relight?(light: SkyLight): Promise<void>
  failed(error: unknown): void
  sound?(cue: 'shutter' | 'move'): void
}

export class Photo {
  private readonly flight: PhotoFlight
  private readonly shots: Shot[]
  private readonly desk?: PhotoDesk
  private readonly events = new AbortController()
  private readonly keys = new Set<string>()
  private index = 0
  /** Which side of the car comes next. */
  private side = 0
  private paper: Paper = 'full'
  /** The light somebody chose, and the one that is lit. */
  private light: SkyLight
  private lit: SkyLight
  private readonly first: SkyLight
  private viewportRevision = -1
  private dirty = true
  private drag?: [number, number]
  private held = new Set<number>()
  private shoot = 0
  /** One photograph after another goes to the disk. */
  private saved?: Promise<void>
  private wait = 0
  private lighting = false
  /** The shutter was pressed while the light was changing: the picture comes with the light. */
  private late = false
  private closed = false
  /** The button Enter was pressed on, when it was not the shutter. */
  private chosen?: HTMLElement

  constructor(private readonly stage: Stage, private readonly race: Race, private readonly ui: HTMLElement, private readonly host?: PhotoHost) {
    const { track } = race, land = terrainFor(track), state = this.state, own = state.racers.indexOf(state.player)
    this.light = this.lit = this.first = host?.light ?? 'day'
    const places = viewpoints(track).map(({ name, position, target, fov }): Shot => ({ name, eye: position, aim: target, lens: 12 / Math.tan(fov * Math.PI / 360), stop: 16, shutter: 0 }))
    this.flight = new PhotoFlight({ state, own: Math.max(0, own), height: (x, z) => Math.max(land.water, land.height(x, z)), sun: skyDirection(track, this.light), pose: host?.pose })
    this.shots = places
    stage.director = this.flight
    if (host) this.desk = new PhotoDesk(ui, host.keys(), what => this.press(what))
    this.select(0)
    if (host?.star !== undefined) {
      const { view } = stage, eye = view.position.clone()
      this.flight.star = host.star
      this.side = carShots - 1
      this.flight.go({ name: '', eye, aim: host.look?.clone() ?? view.getWorldDirection(eye.clone()).multiplyScalar(20).add(eye), lens: 12 / Math.tan(view.fov * Math.PI / 360), stop: 5.6, shutter: 0 })
      this.name()
    }
    const { signal } = this.events
    ui.addEventListener('pointerdown', e => {
      if ((e.target as Element).closest('button')) return
      this.drag = [0, 0]
      ui.setPointerCapture(e.pointerId)
    }, { signal })
    ui.addEventListener('lostpointercapture', () => this.drag = undefined, { signal })
    ui.addEventListener('pointermove', e => {
      if (!this.drag) return
      this.drag[0] -= .0042 * e.movementX
      this.drag[1] -= .0042 * e.movementY
    }, { signal })
    ui.addEventListener('wheel', e => {
      e.preventDefault()
      this.flight.lens *= Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .003)
      this.dirty = true
    }, { passive: false, signal })
    window.addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      this.keys.add(e.code)
      if (e.repeat) return
      if (e.code === 'KeyH') this.nav('camera')
      if (e.code === 'Space') this.save()
      if (e.code === 'KeyQ') this.press('place')
      if (e.code === 'KeyE') this.press('car')
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        const at = document.activeElement as HTMLElement | null
        this.chosen = at && ui.contains(at) && at.matches(':focus-visible') && at.dataset.act !== 'save-photo' ? at : undefined
      }
    }, { signal })
    window.addEventListener('keyup', e => this.keys.delete(e.code), { signal })
    window.addEventListener('blur', () => this.keys.clear(), { signal })
  }
  private get state(): SceneState { return this.host?.state ?? this.race }

  /** The next place of the course, with the car itself between the last and the first. */
  select(delta: number) {
    const all = this.shots.length + 1
    this.index = (this.index + delta + all) % all
    if (this.index) this.flight.go(this.shots[this.index - 1])
    else this.round(0)
    this.name()
  }
  private round(k: number) {
    const { flight } = this
    this.index = 0
    this.side = k
    flight.show(k)
  }
  private name() {
    const { car } = this.state.racers[this.flight.star]
    const words = this.index ? this.shots[this.index - 1].name : car.make + ' ' + car.model
    this.ui.querySelector('[data-view]')!.textContent = words
    this.ui.querySelector('[data-shot]')!.textContent = (this.index + 1) + ' / ' + (this.shots.length + 1)
    this.dirty = true
  }

  /** What the menu's buttons do here. True when it was for the camera. */
  nav(a: string) {
    const { desk } = this
    if (a === 'camera') { this.ui.classList.toggle('clean'); return true }
    if (a === 'confirm') {
      // Enter is for the button that is lit, a pad's button is the shutter.
      if (this.chosen) this.chosen.click()
      else this.save()
      this.chosen = undefined
      return true
    }
    if (!desk) return false
    if (a === 'left' || a === 'right') {
      desk.tool = tools[(tools.indexOf(desk.tool) + (a === 'left' ? -1 : 1) + tools.length) % tools.length]
      this.ui.classList.remove('clean')
      this.host?.sound?.('move')
      this.dirty = true
      return true
    }
    if (a === 'up' || a === 'down') { this.change(a === 'up' ? 1 : -1); return true }
    return false
  }
  private press(what: string) {
    if (what === 'prev-view') this.select(-1)
    else if (what === 'next-view' || what === 'place') this.select(1)
    else if (what === 'save-photo') this.save()
    else if (what === 'car') {
      // Whoever is in the lens is the star now.
      const { flight } = this, same = this.index === 0 && (flight.subject ?? flight.star) === flight.star
      if (!same && flight.subject !== undefined) flight.star = flight.subject
      this.round(same ? (this.side + 1) % carShots : 0)
      this.name()
    } else if (this.desk) {
      const tool = what as typeof tools[number]
      if (this.desk.tool === tool) this.change(1, true)
      this.desk.tool = tool
      this.dirty = true
    }
    if (what !== 'save-photo') this.host?.sound?.('move')
  }

  // One step of the tool in hand. round: past the end comes the beginning.
  private change(by: number, round = false) {
    const { flight, desk } = this
    if (!desk) return
    const next = <V>(list: readonly V[], at: number) => list[round || desk.tool === 'light' || desk.tool === 'paper' ? (at + by + list.length) % list.length : Math.max(0, Math.min(list.length - 1, at + by))]
    const near = (list: readonly number[], value: number) => list.reduce((best, v, i) => Math.abs(Math.log(v / value)) < Math.abs(Math.log(list[best] / value)) ? i : best, 0)
    if (desk.tool === 'light') {
      if (!this.host?.relight || this.lighting) return
      this.light = next(lights, lights.indexOf(this.light))
      // Whoever goes past a light does not wait for it.
      this.wait = .38
    } else if (desk.tool === 'lens') flight.lens = next(lenses, near(lenses, flight.lens))
    else if (desk.tool === 'blur') flight.stop = next(stops.map((_, i) => i), flight.stop)
    else if (desk.tool === 'speed') flight.exposure = next(shutters.map((_, i) => i), flight.exposure)
    else if (desk.tool === 'lean') flight.lean = next(leans, leans.reduce<number>((best, v, i) => Math.abs(v - flight.lean) < Math.abs(leans[best] - flight.lean) ? i : best, 0))
    else this.paper = next(papers, papers.indexOf(this.paper))
    this.ui.classList.remove('clean')
    this.host?.sound?.('move')
    this.dirty = true
  }

  private async relight(light: SkyLight) {
    this.lighting = true
    this.desk?.shut(true, this.settings)
    try {
      // The dark is on the screen first.
      await new Promise(done => setTimeout(done, 190))
      await this.host!.relight!(light)
      this.lit = light
      if (this.closed) return
      this.flight.sun = skyDirection(this.race.track, light)
      this.stage.director = this.flight
      this.dirty = true
    } finally {
      this.lighting = false
      if (!this.closed) this.desk?.shut(false)
    }
  }
  /** Another light than the race has is lit. */
  get strange() { return this.lit !== this.first || this.lighting }
  /** The light it all began in. Wait for it before the race goes on. */
  async restore() {
    this.finish()
    while (this.lighting) await new Promise(done => setTimeout(done, 30))
    this.light = this.first
    if (this.lit !== this.first && !this.closed) await this.relight(this.first)
  }

  private hands(pad?: Pad): Hands {
    const { keys, drag } = this, key = (plus: string, minus: string) => Number(keys.has(plus)) - Number(keys.has(minus)), axes = pad?.axes ?? [], buttons = pad?.buttons ?? []
    const now = new Set<number>()
    buttons.forEach((v, i) => { if (v > (this.held.has(i) ? .35 : .55)) now.add(i) })
    if (now.has(4) && !this.held.has(4)) this.press('place')
    if (now.has(5) && !this.held.has(5)) this.press('car')
    // Half a Joy-Con has no arrows. Two of its buttons go round the tools and round what is in hand.
    if (pad?.joy && pad.joy !== 'pair') {
      if (now.has(3) && !this.held.has(3)) this.nav('right')
      if (now.has(2) && !this.held.has(2)) this.change(1, true)
    }
    this.held = now
    this.drag = drag && [0, 0]
    // Half a Joy-Con has one stick: it goes round, and nearer.
    const x = key('KeyD', 'KeyA') + dead(axes[0]), y = key('KeyW', 'KeyS') - dead(axes[1]), lift = key('KeyR', 'KeyF') + dead(buttons[7]) - dead(buttons[6]), turn = dead(axes[2]), tip = -dead(axes[3])
    if (!x && !y && !lift && !turn && !tip && !(drag?.[0] || drag?.[1])) return still
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), lift: Math.max(-1, Math.min(1, lift)), turn, tip, drag: drag?.[0] || drag?.[1] ? drag : undefined }
  }

  draw(dt: number, pad?: Pad) {
    this.chosen = undefined
    if (this.host) this.desk?.name(this.host.keys())
    if (this.lighting) return
    const { stage, flight, desk } = this
    if (this.wait > 0 && (this.wait -= dt) <= 0 && this.light !== this.lit) { this.relight(this.light).catch(this.host!.failed); return }
    if (this.late && this.wait <= 0) { this.late = false; this.save() }
    const hands = this.hands(pad)
    flight.step(dt, hands)
    // The flash is on the screen before the machine takes a breath for the big picture.
    if (this.shoot && !--this.shoot) { this.take(); return }
    if (!this.dirty && !flight.changed && this.viewportRevision === stage.viewportRevision) {
      desk?.follow(flight.frame(stage.view), true, stage.view, false)
      return
    }
    stage.drawShow(this.state, 0)
    if (this.dirty || this.viewportRevision !== stage.viewportRevision) desk?.show(this.settings, this.words)
    desk?.follow(flight.frame(stage.view), Math.abs(flight.sharpness) < .02, stage.view, flight.flying || hands !== still)
    this.viewportRevision = stage.viewportRevision
    this.dirty = false
  }

  private get settings(): Settings { const { flight } = this; return { light: this.light, lens: flight.lens, stop: flight.stop, exposure: flight.exposure, lean: flight.lean, paper: this.paper } }
  private get words(): Words {
    return { place: this.race.track.name, greeting: tr('Greetings from', 'Bestu kveðjur'), valley: tr('Ingjaldssandur', 'Ingjaldssandur'),
      date: new Date().toLocaleDateString(tr('en-GB', 'is-IS'), { day: 'numeric', month: 'short', year: 'numeric' }) }
  }

  /** The shutter. */
  save() {
    if (this.shoot) return
    if (this.lighting || this.wait > 0) { this.late = true; return }
    if (!this.desk) { this.take(); return }
    this.desk.blaze()
    this.host?.sound?.('shutter')
    this.shoot = 2
  }
  /** A pressed shutter is a kept picture, also for whoever leaves before the flash is gone. */
  private finish() {
    if (!this.shoot) return
    this.shoot = 0
    this.take()
  }
  private take() {
    const { stage, desk } = this
    const picture = stage.develop(this.state, wide), stamp = new Date().toISOString().replaceAll(/[-:]/g, '').slice(0, 15).toLowerCase()
    const name = 'sandur-' + this.race.track.id + '-' + this.index + '-' + stamp + '.jpg'
    const paper = desk ? develop(picture, desk.sheet, window.innerWidth, this.lit, this.words) : picture
    const print = desk?.hand(paper)
    const keep = async () => stage.savePhoto(name, paper)
    const saved: Promise<void> = this.saved = (this.saved ? this.saved.then(keep) : keep()).catch(() => false).then(kept => {
      if (this.saved === saved) this.saved = undefined
      if (print && !this.closed) desk!.kept(print, kept)
    })
  }

  dispose() {
    this.finish()
    this.closed = true
    this.events.abort()
    this.desk?.dispose()
    if (this.stage.director === this.flight) this.stage.director = undefined
    this.ui.classList.remove('clean')
  }
}
