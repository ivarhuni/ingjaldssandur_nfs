import { ArrowRight, House, LayoutGrid, Map as MapIcon, RotateCcw, createElement } from 'lucide'
import { missionCards, type MissionCard } from './missions'
import { missionPicture } from './shelf/chapter-pictures'
import { backTitle } from './shelf/mast'
import type { MissionBook } from './missions/save'
import { stepPicture, stepTitle, switchOf, pullText } from './saga-trail'
import type { SagaStep } from './saga-chapters'
import type { NeonPlace } from './neon-save'
import { tr } from './i18n'

// What stands over the celebration when the medal hangs: one big door to the
// next adventure, and three small ones. The world goes on behind it.

const drawn=(node:Parameters<typeof createElement>[0])=>createElement(node,{'aria-hidden':'true'}).outerHTML
export interface CardOf {
  title:string
  /** They can be thrown once more. */
  again?:boolean
  mission?:MissionCard
  book:MissionBook
  /** The way back leads to the map, and not to the shelf. */
  toMap?:boolean
  /** The next job on the trail of the story, or its lever. */
  next?:{act:string,step?:SagaStep,lever?:NeonPlace}
}
/** The next one: the first of its kind that is not done, then of the others, round and round. */
export function nextMission(from:MissionCard,book:Pick<MissionBook,'done'>,cards:readonly MissionCard[]=missionCards) {
  const at=cards.findIndex(c=>c.id===from.id), after=[...cards.slice(at+1),...cards.slice(0,Math.max(0,at))]
  return after.find(c=>c.group===from.group&&!book.done(c.id))??after.find(c=>!book.done(c.id))??after[0]
}
/** The big door: the next mission of its shelf, and where there is no other, the next job of the story. */
export function bigDoor({mission,book,next}:Omit<CardOf,'title'>) {
  // After a quiet one the last picture stays as it is, and nothing calls to the next adventure.
  if(mission?.quiet) return
  const onward=mission?nextMission(mission,book):undefined
  return onward?{act:'mission-'+onward.id,name:onward.title(),art:missionPicture(onward)}:
    next?.lever?{act:next.act,name:pullText(next.lever),art:switchOf(next.lever)}:next?.step?{act:next.act,name:stepTitle(next.step),art:stepPicture(next.step)}:undefined
}
/** What stands over it: a quiet mission ends on its own sentence, the others on their name. */
export const winTitle=(mission:Pick<MissionCard,'quiet'|'title'>|undefined,summary:string,heading:string|undefined,name:string)=>
  mission?mission.quiet?summary:mission.title():heading??name
/** Two who fly, and the blanket below them. */
const blanket='<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="16.5" cy="9" r="3.8"/><path d="M8.5 13.5l8 4.5 7-5.5M16.5 18v5.5l-4.5 4M16.5 23.500l4.500 4"/><circle cx="33" cy="13.500" r="3"/><path d="M27 17l6 3.500 6-4.500M33 20.500v4l-3.500 3.500M33 24.500l3.500 3.500"/><path stroke="#ff8f6b" d="M4 33.500q20 13 40 0"/><path stroke="#ff8f6b" d="M4 33.500l3 7.500M44 33.500l-3 7.500"/></g></svg>'
export function winCard({title,again,toMap,...what}:CardOf) {
  const {mission}=what, door=bigDoor(what)
  const small=(act:string,label:string,icon:Parameters<typeof createElement>[0])=>`<button class="action win-small" data-act="${act}" aria-label="${label}">${drawn(icon)}</button>`
  return `<section class="overlay win-card${mission?.quiet?' win-quiet':''}">
    <header><h2>${title}</h2></header>
    <nav class="menu">
      ${door?`<button class="action win-next" data-act="${door.act}"><span class="win-art">${door.art}</span><b><small>${tr('Next adventure','Næsta ævintýri')}</small>${door.name}</b><i>${drawn(ArrowRight)}</i></button>`:''}
      ${again?`<button class="action win-small win-throw" data-act="party-again" aria-label="${tr('Throw them again','Tollera þá aftur')}">${blanket}</button>`:''}
      ${small('story-retry',tr('Play again','Spila aftur'),RotateCcw)}
      ${small('story-menu',toMap?tr('Valley map','Kort af Sandinum'):backTitle(),toMap?MapIcon:LayoutGrid)}
      ${small('home',tr('Main menu','Aðalvalmynd'),House)}
    </nav></section>`
}
