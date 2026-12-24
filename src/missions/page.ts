import { tr } from '../i18n'
import { atlasPicture } from '../story-atlas'
import { storyIcon } from '../story-hud'
import { missionCards, type MissionCard } from '.'
import type { MissionBook } from './save'

export const missionsTitle=()=>tr('More adventures','Fleiri ævintýri')
export const missionPicture=(card:MissionCard)=>'<svg aria-hidden="true" viewBox="0 0 72 72" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">'+
  (card.picture?.()??'<circle cx="36" cy="36" r="24" fill="#ffcb38"/>')+'</svg>'
/** The second page of the valley: a card for every adventure, side by side. A tick is on the ones that are done. */
export const missionPage=(book:MissionBook)=>'<div class="mission-shelves">'+missionCards.map(c=>
  '<button data-act="mission-'+c.id+'"'+(book.done(c.id)?' class="done"':'')+'>'+missionPicture(c)+'<b>'+c.title()+'</b>'+
  (book.done(c.id)?'<i>'+storyIcon('check')+'</i>':'')+'</button>').join('')+'</div>'
export const missionsEntry=()=>missionCards.length?`<button class="story-missions" data-act="missions">${atlasPicture('year')} ${missionsTitle()} ${storyIcon('next')}</button>`:''
