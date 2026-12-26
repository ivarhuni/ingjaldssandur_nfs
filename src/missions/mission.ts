import type { FieldContext, FieldMode } from '../field'
import type { SkyLight } from '../sky'
import type { Track } from '../types'

/** The kinds of adventure, in the order `missionCards` has them. */
export const missionGroups=['sea','road','race','farm','build','sky','winter','surprise'] as const
export type MissionGroup=typeof missionGroups[number]

/** What the shelf knows about a mission before its module is loaded.
    One folder a mission: src/missions/<id>/card.ts exports `card`, and
    src/shelf/list.ts gives it its place. test/shelf.test.ts says so when it has none. */
export interface MissionCard {
  /** The folder's name. It is also the key of the save. */
  readonly id:string
  readonly group:MissionGroup
  /** The place on its shelf, low first. */
  readonly order:number
  title():string
  /** One short sentence, for whoever reads aloud. */
  line():string
  /** The same for whoever goes on from `later`, when that is other work. */
  onward?():string
  /** What is to be done, for the pause page, when the line does not say it. A mission whose parts are different work tells it itself (FieldMode.errand). */
  errand?():string
  /** Where in the valley: the name of the place, in Icelandic. */
  readonly site:string
  /** The vehicle that waits there: its paint, plate, engine and horn. */
  readonly car:string
  /** How many parts there are to go on from, as the mission itself has them (MissionField.parts). A save that names one beyond them promises nothing on the card, and begins at the beginning. */
  readonly parts?:number
  /** false: it does not begin on wheels, so no vehicle rolls over the loading picture. */
  readonly rolls?:boolean
  readonly light:SkyLight
  /** The light below High, for a mission whose sky turns while it is played: only the sky of High can turn. */
  readonly lightBelow?:SkyLight
  readonly winter:boolean
  /** No song from the press until its page is left, and no celebration: its quiet is its music. */
  readonly quiet?:true
  /** Another course than Road 624, whose world is the whole valley. */
  readonly track?:Track
  /** The card's own drawing: what stands inside an SVG of 72 by 72, like the pins of story-atlas.ts. */
  picture?():string
  /** A later part that is a game of its own: whoever begins the chapter anew from there begins that part. Both stand on one card. */
  readonly later?:number
  load():Promise<{begin:BeginMission}>
}
/** part: where skipTo will put it at once, for a mission whose first picture must not be that of its beginning. */
export type BeginMission=(ctx:FieldContext,resume:boolean,confirm:()=>string,part?:number)=>MissionField
export interface MissionField extends FieldMode {
  /** intro: the host speaks and confirm goes on. drive: the players play.
      outro: the closing line. done: ctx.end was called. */
  readonly phase:'intro'|'drive'|'outro'|'done'
  /** Confirm was pressed outside play. */
  advance():void
  /** A film or a change of scene holds the players. */
  readonly sagaBusy?:boolean
  /** Somebody calls over the radio, so the horn answers. */
  readonly calling?:boolean
  readonly score?:number
  /** Pause offers Back on the road, which sends one input.reset. */
  readonly recovers?:boolean
  /** How many parts it has, and a start at the beginning of one as if the
      ones before were done (0 is the opening): for saves, tests and pictures. */
  readonly parts?:number
  skipTo?(part:number):void
  /** The part the next visit goes on from, for whoever leaves in the middle. 0 is the beginning. */
  readonly reached?:number
  /** The part that is on the screen, also once it is won and nothing is kept any more: what begins anew from the pause. Without it, reached. */
  readonly playing?:number
  /** Each seat has its own hero and its own work from beginning to end, so the pause does not offer to swap them. */
  readonly keepsSeats?:boolean
}
