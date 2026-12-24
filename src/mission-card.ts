import { ArrowRight, House, Map as MapIcon, RotateCcw, createElement } from 'lucide'
import { missionCards, type MissionCard } from './missions'
import { missionPicture } from './missions/page'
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
  mission?:MissionCard
  book:MissionBook
  /** The next job on the trail of the story, or its lever. */
  next?:{act:string,step?:SagaStep,lever?:NeonPlace}
}
/** The next one on the second page: the first of its shelf that is not done, then of the others, round and round. */
export function nextMission(from:MissionCard,book:Pick<MissionBook,'done'>,cards:readonly MissionCard[]=missionCards) {
  const at=cards.findIndex(c=>c.id===from.id), after=[...cards.slice(at+1),...cards.slice(0,Math.max(0,at))]
  return after.find(c=>c.group===from.group&&!book.done(c.id))??after.find(c=>!book.done(c.id))??after[0]
}
/** The big door: the next mission of its shelf, and where there is no other, the next job of the story. */
export function bigDoor({mission,book,next}:Omit<CardOf,'title'>) {
  const onward=mission?nextMission(mission,book):undefined
  return onward?{act:'mission-'+onward.id,name:onward.title(),art:missionPicture(onward)}:
    next?.lever?{act:next.act,name:pullText(next.lever),art:switchOf(next.lever)}:next?.step?{act:next.act,name:stepTitle(next.step),art:stepPicture(next.step)}:undefined
}
export function winCard({title,...what}:CardOf) {
  const {mission}=what, door=bigDoor(what)
  const small=(act:string,label:string,icon:Parameters<typeof createElement>[0])=>`<button class="action win-small" data-act="${act}" aria-label="${label}">${drawn(icon)}</button>`
  return `<section class="overlay win-card">
    <header><h2>${title}</h2></header>
    <nav class="menu">
      ${door?`<button class="action win-next" data-act="${door.act}"><span class="win-art">${door.art}</span><b><small>${tr('Next adventure','Næsta ævintýri')}</small>${door.name}</b><i>${drawn(ArrowRight)}</i></button>`:''}
      ${small('story-retry',tr('Play again','Spila aftur'),RotateCcw)}
      ${small('story-menu',mission?tr('More adventures','Fleiri ævintýri'):tr('Valley map','Kort af Sandinum'),MapIcon)}
      ${small('home',tr('Main menu','Aðalvalmynd'),House)}
    </nav></section>`
}
