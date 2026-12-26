import type { Scene } from './sound-studio'

/** What the game shows, and whether anybody is looking at it. */
export interface Shown {
  readonly hidden:boolean
  /** Another window is in front of it. */
  readonly away:boolean
  /** The finish of a race knows its own. */
  readonly show?:Scene
  readonly screen:string
  /** The celebration of a mission lives on behind its card. */
  readonly celebrating:boolean
  /** A race or a mission is under way behind a menu. */
  readonly underway:boolean
}
/** Which mix belongs to what is on the screen, whenever the window comes or goes. */
export function sceneFor({hidden,away,show,screen,celebrating,underway}:Shown):Scene {
  if(hidden)return 'silent'
  if(show)return show
  // Behind another window the celebration is as quiet as a mission that is paused, and goes on where it was.
  if(screen==='field-finish'&&celebrating)return away?'pause':'race'
  if(screen==='race'||screen==='field')return 'race'
  if(screen==='tour'||screen==='photo')return screen
  if(screen==='finish'||screen==='field-finish')return 'finish'
  return underway?'pause':'menu'
}
