import type { FieldContext, FieldMode } from '../field'
import type { SkyLight } from '../sky'
import type { Track } from '../types'

/** The kinds of adventure, in the order they stand on the valley's second page. */
export const missionGroups=['sea','road','race','farm','build','sky','winter','surprise'] as const
export type MissionGroup=typeof missionGroups[number]

/** What the second page knows about a mission before its module is loaded.
    One folder a mission: src/missions/<id>/card.ts exports `card`, and nothing
    else has to be registered anywhere. */
export interface MissionCard {
  /** The folder's name. It is also the key of the save. */
  readonly id:string
  readonly group:MissionGroup
  /** The place on its shelf, low first. */
  readonly order:number
  title():string
  /** One short sentence, for whoever reads aloud. */
  line():string
  /** Where in the valley: the name of the place, in Icelandic. */
  readonly site:string
  /** The vehicle that waits there: its paint, plate, engine and horn. */
  readonly car:string
  /** false: it does not begin on wheels, so no vehicle rolls over the loading picture. */
  readonly rolls?:boolean
  readonly light:SkyLight
  readonly winter:boolean
  /** Another course than Road 624, whose world is the whole valley. */
  readonly track?:Track
  /** The card's own drawing: what stands inside an SVG of 72 by 72, like the pins of story-atlas.ts. */
  picture?():string
  load():Promise<{begin:BeginMission}>
}
export type BeginMission=(ctx:FieldContext,resume:boolean,confirm:()=>string)=>MissionField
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
}
