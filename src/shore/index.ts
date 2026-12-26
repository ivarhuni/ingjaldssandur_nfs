import './shore.css'
import { Motion } from './motion'
import { NextGrid, type GridHost, type Ground } from './next-grid'
import { OpenSea } from './open-sea'
import { Shore, type Host } from './shore'
import { View } from './view'
import { kept, Yard, type Painting } from './yard'

export { ControlsRoom } from './controls-page'
export { drivingKeys, inHand, menuKeys } from './guide'
export { MusicRoom } from './music-page'
export type { Page, Room, Seat } from './page'
export { creditsPage, graphicsPage, languagePage, settingsPage, type RaceFacts } from './pages'
export { cupDeparturePage, departurePage, fieldPause, racePause, roomExitPage, storyResetPage, type FieldPause, type RacePause, type Waiting } from './pause-pages'
export { Seating } from './seating'
export type { Turn } from './seats'
export { frontOn, shoreOn } from './switch'

export type Landfall = ReturnType<typeof landfall>

/** The new menu, laid over the page after #ui, and the game's picture (scene) beside it. still: everything is in its place at once (?motion=0). */
export function landfall(ui:Element, scene:HTMLElement, host:Host & {grid:GridHost, painting:Painting}, still:boolean) {
  const motion = new Motion(), view = new View(motion, ui), water = new OpenSea(motion, view, scene), grid = new NextGrid(scene, host.grid)
  const menu = new Shore({...host, act(id, d) {
    if (id === 'split-layout' || id === 'camera') water.change()
    host.act(id, d)
    if (id === 'title-season') grid.season()
  }}, view)
  const yard = new Yard(motion, scene, host.painting)
  /** Pictures in a row in which the next grid stood drawn: the first one may take long. */
  let drawn = 0
  const shore = Object.assign(menu, {grid, water, yard,
    /** The land's picture and its letters are at hand before anybody asks for them. */
    warm() { view.warm() },
    /** The race, the mission or the next grid goes. Before it does: what is seen of it stays until the title's picture has come. */
    part(stage:Ground, underway:boolean) {
      if (menu.open) yard.part(underway || grid.seen, underway, () => {
        try { return grid.give() ?? kept(scene, water.again(stage, motion.now)) }
        catch (error) { console.warn('The last picture could not be kept', error) }
      })
    },
    /** Every picture, after the hands. stage: once there is one. underway: somebody races behind the menu. */
    behind(stage:Ground|undefined, underway:boolean, now:number, dt:number) {
      if (menu.open) view.raced = underway
      if (!menu.open || underway) grid.drop()
      if (grid.frame(dt) && stage) water.again(stage, now)
      water.frame(stage, underway || grid.up, now, dt)
      drawn = grid.seen && stage?.subject && !stage.stale ? drawn + 1 : 0
      yard.frame(menu.open, underway, yard.leaving ? grid.seen : grid.called && drawn > 1)
      const live = menu.open && (underway || grid.seen && yard.leaving)
      if (live !== (document.body.dataset.sea === 'live')) if (live) document.body.dataset.sea = 'live'; else delete document.body.dataset.sea
    }})
  view.onSea = sea => { water.show(sea);grid.show(sea) }
  motion.still = still
  // Whoever goes to another window lets go of everything here, and hears of it no more.
  window.addEventListener('blur', () => menu.rest())
  document.addEventListener('visibilitychange', () => { if (document.hidden) menu.rest() })
  view.listen({
    point:id => shore.point(id), choose:(id, d) => shore.choose(id, d), nudge:(id, d) => shore.nudge(id, d),
    drag:(id, share, done) => shore.drag(id, share, done), back:() => shore.back(),
  })
  return shore
}
