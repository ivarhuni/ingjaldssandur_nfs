import { worldLight, type Cutscene } from '../cutscene'
import type { SetBuilder } from '../cutscene-set'
import type { SceneBed, SceneRoom } from '../scene-cues'
import { storyBook, type StoryId } from '../story-book'
import { iFyrra, iFyrraBed, iFyrraSet, yearTurns, yearTurnsBed } from './i-fyrra'

import { filmsA1 } from './films-a1'
import { filmsA2 } from './films-a2'
import { filmsA3 } from './films-a3'
import { filmsA4 } from './films-a4'
import { filmsA5 } from './films-a5'
import { filmsA6 } from './films-a6'
import { filmsA7 } from './films-a7'

/** One film: its shots, what stands in them and its music. */
export interface Film {
  scene:Cutscene
  set:SetBuilder
  bed?:SceneBed
  room?:SceneRoom
  /** Book page for the chase camera and the film page illustration. */
  chapter?:StoryId
  /** In-world films replace the page's own introduction or farewell. */
  at?:ReelPlace
}
const additions:readonly Film[]=[...filmsA1,...filmsA2,...filmsA3,...filmsA4,...filmsA5,...filmsA6,...filmsA7]
const firstLap=additions.some(f=>f.scene.id==='s01-myrkrid')
export const films:Record<string,Film>={
  [iFyrra.id]:{scene:iFyrra,set:iFyrraSet,bed:iFyrraBed},
  ...firstLap?{}:{[yearTurns.id]:{scene:yearTurns,set:iFyrraSet,bed:yearTurnsBed}},
}
for(const film of additions) {
  const id=film.scene.id
  if(Object.hasOwn(films,id))throw new Error('Duplicate film '+id)
  films[id]=film
}

/** When a reel runs. `before`: in a night or a season of its own, ahead of the
 *  chapter. `opening`: in the chapter's world in place of its introduction, and
 *  its vehicle drives on. `ending`: in the same world, in place of the outro. */
export type ReelPlace='before'|'opening'|'ending'|'standalone'

/** Films that belong together, and the picture they share on the film page.
 *  A later reel needs only its row here. */
export interface Reel {
  readonly id:string
  readonly chapter:StoryId
  readonly at:ReelPlace
  readonly films:readonly Film[]
}
export const reels:readonly Reel[]=[
  {id:iFyrra.id,chapter:'sheep',at:'before',films:firstLap?[films[iFyrra.id]]:[films[iFyrra.id],films[yearTurns.id]]},
  ...additions.map((f):Reel=>({id:f.scene.id,chapter:f.chapter??'sheep',at:f.at??'standalone',films:[f]})),
]
export const reelFor=(chapter:StoryId,at:ReelPlace)=>reels.find(r=>r.chapter===chapter&&r.at===at)

export interface PageFilms {opening?:Film,ending?:Film}
/** An in-world opener follows the same trail rules as a standalone one.
    Use the same selection for warming the sound and starting the page. */
export function pageFilms(id:StoryId,options:{enabled:boolean,resume:boolean,checkpoint:boolean,next?:string,seen:readonly string[]},
                          catalogue:readonly Reel[]=reels):PageFilms {
  if(!options.enabled)return {}
  const page=(at:ReelPlace)=>catalogue.find(r=>r.chapter===id&&r.at===at)
  const first=options.resume&&!options.checkpoint&&options.next===id?page('opening'):undefined
  const opening=first&&!options.seen.includes(first.id)?first.films[0]:undefined
  return {opening,ending:page('ending')?.films[0]}
}

/** The light and season a reel is shown in, away from its chapter. */
export function reelWorld({chapter,films:[{scene}]}:Reel) {
  const {light,winter}=scene.world??storyBook.find(c=>c.id===chapter)!
  return worldLight({light,winter})
}
