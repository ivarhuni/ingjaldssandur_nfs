import { PosterRig } from './poster-rig'
import { hush, type Cue } from './menu-sound'

// One painted world behind every menu screen (decision section 2). It is
// built once at boot, in #world between the 3D canvas and #ui (main.ts
// inserts it before #telemetry, the HUD layer under #ui), and never
// rebuilt on a screen change, so the idle never restarts. src/main.ts reaches
// it only through this contract.
export type WorldView = 'sharp' | 'soft' | 'away' | 'bench' | 'hidden'
export type Door = 'cup' | 'story' | 'race' | 'roam' | 'garage' | 'events' | 'settings'

export const doors: readonly Door[] = ['cup', 'story', 'race', 'roam', 'garage', 'events', 'settings']
export const isDoor = (name: string): name is Door => (doors as readonly string[]).includes(name)

const soft = new Set(['events', 'language', 'lan', 'story-setup', 'story-atlas', 'shelf', 'films', 'driver'])
const bench = new Set(['settings', 'graphics', 'controls', 'playlist', 'credits'])
const away = new Set(['cup', 'loading'])
// The modes the car drives off to. Track map is no drive door: it opens from
// More modes, where the car stays parked.
const driven = (mode?: string) => mode === 'cup' || mode === 'race'

// Pure. Every name in main.ts's Screen type has a case; an unknown screen is 'hidden'.
export function worldView(screen: string, ctx: {mode?: string, racing: boolean}): WorldView {
  if (screen === 'home') return 'sharp'
  if (soft.has(screen)) return 'soft'
  if (bench.has(screen)) return 'bench'
  if (away.has(screen)) return 'away'
  if (screen === 'players' || screen === 'split') return driven(ctx.mode) ? 'away' : 'soft'
  return 'hidden'
}

export interface MenuWorld {
  show(view: WorldView, opts?: {back?: boolean, still?: boolean}): void
  arrive(): number            // starts the drive-in; returns the ms at which the menu deals in
  readonly arriving: boolean
  land(): boolean             // finish the arrival now; true if one was playing
  gesture(door: Door): void   // focus settled on a door: its sound and the car's answer
  launch(door: Door): void    // a door was chosen: its stinger, and the car leaves on a drive door
  honk(): void
  wink(side: -1 | 1): void
  answer(strength: number): void   // a setting changed, 0 to 1
  plate(): void               // the driver or the plate changed
  /** Behind the new menus (src/shore) the picture lives on, and is parked while the game's own covers it. */
  rest(on: boolean): void
  readonly el: HTMLElement
  activeWork(): number        // rAF loops, timers and running animations the world owns; 0 when hidden (checks read it)
}

// Step 0: the views are plain classes on #world (src/menu-world.css), the car
// stays on its mark on every view, and gesture, launch and honk answer with
// the rig's rev. Lane B builds the views, the leave and the return.
export function mountWorld(before: HTMLElement, cue: Cue): MenuWorld {
  const el = document.createElement('div')
  el.id = 'world'
  el.setAttribute('aria-hidden', 'true')
  el.innerHTML = '<div class="world-poster"></div>'
  before.before(el)
  const poster = el.firstElementChild as HTMLElement
  const rig = new PosterRig(poster)
  let view: WorldView | undefined
  const arrival = (state: 'playing' | 'done') => { document.body.dataset.arrival = state }
  arrival('done')
  // The car's box while it stands on its mark (on every view but away and
  // hidden): the pointer-only honk button in #ui is placed from these.
  const root = document.documentElement.style
  const placeCar = () => {
    const box = view === 'away' || view === 'hidden' ? undefined : rig.carBox()
    for (const [name, value] of [['x', box?.x], ['y', box?.y], ['w', box?.width], ['h', box?.height]] as const) {
      if (value === undefined) root.removeProperty('--car-' + name)
      else root.setProperty('--car-' + name, Math.round(value) + 'px')
    }
  }
  placeCar()
  window.addEventListener('resize', placeCar)

  const world: MenuWorld = {
    show(next, opts = {}) {
      const was = view
      view = next
      el.className = 'view-' + next
      document.body.dataset.world = next
      if (was === 'hidden' && next !== 'hidden') rig.layout()
      placeCar()
      if (next === 'sharp' && !opts.still) {
        rig.resume()
        rig.startIdle()
        return
      }
      // Out of focus, a still frame or hidden: the car is parked and every
      // loop the world owns stops.
      world.land()
      rig.pause()
      if (next === 'hidden') hush()
    },
    arrive() {
      arrival('playing')
      rig.resume()
      return rig.arrive({cue: (name, inMs) => cue(name, 1, inMs / 1000), done: () => arrival('done')})
    },
    get arriving() { return rig.arriving },
    land() {
      if (!rig.skip()) return false
      // The cues of the drive-in that have not started yet are dropped.
      hush()
      return true
    },
    gesture(door) {
      if (view !== 'sharp' || rig.arriving) return
      const hero = door === 'cup' || door === 'story'
      rig.rev(hero ? .55 : .18)
      if (hero) cue('rev', .3)
    },
    launch(door) {
      if (door === 'events' || door === 'settings') return
      rig.rev(1)
      cue(door === 'cup' ? 'go-cup' : door === 'story' ? 'go-story' : 'go')
    },
    honk() {
      rig.rev(.3)
      cue('honk')
    },
    wink() { /* Lane B: the lamp on that side winks. */ },
    answer() { /* Lane B: the lamp and underglow bloom by the size of the change. */ },
    plate() { /* The rig reads --title-plate from the document element; Lane B flips it on. */ },
    rest(on) {
      if (view !== 'sharp') return
      if (on) rig.pause()
      else {
        rig.resume()
        rig.startIdle()
      }
    },
    el,
    activeWork() { return rig.work() },
  }
  return world
}
