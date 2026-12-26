import { tr } from '../i18n'
import { assistive } from '../hud-things'
import { print } from '../party/album'
import { storyIcon } from '../story-hud'
import { driveLabel, driveText } from '../story-atlas'
import { back, go, pickup } from '../story-atlas-marks'
import { stepSign, tallyOf, type ShelfCard, type ShelfStep } from './cards'
import { shelves } from './list'
import { counter, flipButton, shelfTitle, goText } from './mast'

export interface ShelfView {
  readonly cards:readonly ShelfCard[]
  /** The card in focus, or the one that was. */
  readonly current:string
  /** The step that waits stands in focus instead of the card. */
  readonly stepping?:boolean
  readonly next?:string
  readonly step?:ShelfStep
  readonly sign?:string
  /** The other doors: the board of rivals, and the films when one has been seen. */
  readonly doors?:string
  /** The one they come from: its photograph falls into place. */
  readonly landed?:string
}

function tile(c:ShelfCard,column:number,{current,stepping,next,sign,landed}:ShelfView) {
  const on=c.act===current, offer=c.act===next
  const kind=['sh-card',c.done?'sh-done':'',c.shut?'sh-shut':'',c.done&&c.photo?'sh-pictured':'',c.act===landed&&c.done?'sh-landing':''].filter(Boolean).join(' ')
  return `<button class="${kind}" data-act="${c.act}" data-card="${c.id}"${c.shut?' aria-disabled="true"':''}${offer?' data-next':''}${c.drive?` data-drive="${c.drive}"`:''} aria-label="${c.label}"
    aria-current="${on&&!stepping}" tabindex="${on?0:-1}" style="--c:${column}${offer&&sign?';--sign:'+sign:''}"><span class="sh-face">${
    c.done?print(c.photo):''}${c.art}${c.number?`<b class="sh-number">${c.number}</b>`:''}${c.done?`<i class="sh-tick">${storyIcon('check')}</i>`:''}</span>${
    offer?'<i class="sh-chevron"></i>':''}<span class="sh-name" aria-hidden="true">${c.title}</span></button>`
}
const barn=()=>`<button class="sh-door" data-act="garage" aria-label="${tr('Barn at Brekka','Hlaða á Brekku')}">${storyIcon('barn')}</button>`

export function shelfPage(view:ShelfView) {
  const {cards,current,stepping,step}=view
  const rows=shelves.map(shelf=>{
    const own=cards.filter(c=>c.shelf===shelf.id), {done,total}=tallyOf(own), id='shelf-'+shelf.id
    return `<div class="sh-shelf" role="group" aria-labelledby="${id}"><h2 id="${id}">${shelf.name()}<small><span class="${assistive}"> · </span>${done} / ${total}</small></h2>
      <div class="sh-row">${own.map((c,i)=>tile(c,i,view)).join('')}</div></div>`
  }).join('')
  const notes=cards.map(c=>`<div data-preview="${c.act}" data-go="${c.shut?'':goText(c)}"${c.drive?` data-drive-label="${driveLabel(c.title)}"`:''}${c.act===current&&!stepping?'':' hidden'}>
      <span class="sa-site">${c.site}</span><h2>${c.title}</h2><span class="sa-detail">${c.line}</span></div>`).join('')+
    (step?`<div data-preview="${step.act}"${stepping?'':' hidden'}><span class="sa-site">${step.site}</span><h2>${step.label}</h2><span class="sa-detail">${step.chapter}</span></div>`:'')
  const on=cards.find(c=>c.act===current)
  return `<section class="story-shelf" aria-label="${shelfTitle()} · Ingjaldssandur">
    <div class="sh-mast"><button class="sa-back" aria-label="${tr('Back','Til baka')}" data-act="back">${back}</button><h1>${shelfTitle()}</h1>${counter(tallyOf(cards))}
      <span class="sh-doors">${flipButton('map',step&&view.sign)}${barn()}${view.doors??''}</span></div>
    <nav class="sh-rows" aria-label="${tr('Choose an adventure','Veldu ævintýri')}">${rows}</nav>
    <div class="sa-launch">
      <div class="sa-summary" aria-hidden="true">${notes}</div>
      <button class="sa-drive" data-act="atlas-drive"${on?.drive&&!stepping?` aria-label="${driveLabel(on.title)}"`:' hidden'}>${pickup}${driveText()}<kbd data-atlas-shortcut></kbd></button>
      <button class="sa-go" tabindex="-1"${stepping||on?.shut?' hidden':''}>${go}<span>${on?goText(on):''}</span></button>
      ${step?`<button class="sh-step" data-act="${step.act}" aria-label="${step.label} · ${step.site}" aria-current="${!!stepping}" style="--sign:${view.sign}"><span class="sh-switch">${step.picture}</span><b>${step.label}</b>${stepSign(step)}</button>`:''}
    </div>
  </section>`
}
