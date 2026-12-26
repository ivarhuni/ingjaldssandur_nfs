import { tr } from '../i18n'
import { stamp } from '../story-atlas-marks'
import type { Tally } from './cards'

// What stands in the top bar on both sides of the screen: one counter for all
// the adventures, and the button that turns it over.

export const shelfTitle=()=>tr('The adventures','Ævintýrin')
/** The way back to it, from the map and from whatever was played. */
export const backTitle=()=>tr('The shelf','Hillan')
export const mapTitle=()=>tr('The map','Kortið')
/** What the button says: on from where they were, or from the beginning. */
export const goText=(card?:{readonly resume:boolean})=>card?.resume?tr('Continue','Halda áfram'):tr('Play','Spila')
export const counter=({done,total}:Tally)=>`<strong class="sh-count" role="img" aria-label="${done} ${tr('of','af')} ${total} ${tr('completed','lokið')}">${stamp}<span><b>${done}</b> / ${total}</span></strong>`
const drawn=(art:string)=>`<svg aria-hidden="true" viewBox="0 0 40 32" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`
const map=drawn('<path fill="#8fc36a" d="M2 7L14 3V25L2 29Z"/><path fill="#b9dd86" d="M14 3L26 7V29L14 25Z"/><path fill="#8fc36a" d="M26 7L38 3V25L26 29Z"/><path fill="none" stroke="#2f9fd0" stroke-width="3" d="M4 12Q12 9 18 15T36 19"/><path fill="#ef4530" d="M26 18Q19 10 26 7Q33 10 26 18Z"/>')
const shelf=drawn('<path fill="#ef4530" d="M4 3H12V13H4Z"/><path fill="#ffcb38" d="M16 3H24V13H16Z"/><path fill="#37c9c0" d="M28 3H36V13H28Z"/><path fill="#c98d52" d="M1 13H39V16H1Z"/><path fill="#8fc36a" d="M4 19H12V28H4Z"/><path fill="#9d7cff" d="M16 19H24V28H16Z"/><path fill="#fff6de" d="M28 19H36V28H28Z"/><path fill="#c98d52" d="M1 28H39V31H1Z"/>')
/** to: the side one comes to. sign: the colour of a lever, a duel or a cup that waits. */
export const flipButton=(to:'map'|'shelf',sign?:string)=>`<button class="sh-flip"${sign?` data-glow style="--sign:${sign}"`:''} data-act="story-flip">${to==='map'?map:shelf}<span>${to==='map'?mapTitle():backTitle()}</span><kbd data-flip-shortcut></kbd></button>`
