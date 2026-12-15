import { DriverDraft, type DriverCard } from './drivers'
import { tr } from './i18n'
import { familyPlate, paintPlateFace, validPlate, type PlateStyle } from './plates'
import { callBadge, showCall } from './story-call'
import { wheelBadge } from './story-wheels'
import type { PenHint } from './story-play'
import { storyCast } from './story-book'
import type { StoryControls, StoryHero } from './story-controls'
import { storyPortrait } from './story-portraits'

export type StorySeats = {
  players:1|2
  first:StoryHero
  plate:string
  savedPlate:string
  restoredPlate?:string
}

// Story remembers its own choices. Opening it never changes the racing card.
export function initialStorySeats(driver:DriverCard,saved?:unknown):StorySeats {
  const data=saved && typeof saved==='object'?saved as Partial<StorySeats> & {custom?:true}:{}
  // The driver can have anyone's name on the car. Use the selected portrait.
  const first=data.first==='aron'||data.first==='joi'?data.first:
    driver.id==='joi'?'joi':'aron'
  const savedPlate=validPlate(driver.plate)?(driver.custom?driver.plate:familyPlate(driver.plate)):storyCast[first].name
  const restoredPlate=validPlate(data.plate)?(data.custom===true?data.plate:familyPlate(data.plate)):undefined
  return {first,players:data.players===2?2:1,savedPlate,restoredPlate,plate:restoredPlate??savedPlate}
}

export function storySeatSave({first,players,plate}:StorySeats) {
  // A retired inscription can only be selected now if it was typed deliberately.
  return {first,players,plate,custom:familyPlate(plate)!==plate?true:undefined}
}

const seatKey='sandur.story.seats.v1'
export class StorySeatMemory {
  private pending?:ReturnType<typeof storySeatSave>
  constructor(private readonly store:()=>Pick<Storage,'getItem'|'setItem'>=()=>localStorage) {}

  read(driver:DriverCard) {
    let saved:unknown=this.pending
    if(!saved) {
      try { saved=JSON.parse(this.store().getItem(seatKey)??'null') } catch { /* First trip. */ }
    }
    return initialStorySeats(driver,saved)
  }

  confirm(seats:StorySeats) {
    // Snapshot the confirmed setup. Subsequent edits can still be cancelled.
    this.pending=storySeatSave(seats)
    try {
      this.store().setItem(seatKey,JSON.stringify(this.pending))
      this.pending=undefined
    } catch { /* Use the snapshot for this session. */ }
  }
}

export function changeStorySeats(seats:StorySeats,action:string,delta=1) {
  switch(action) {
    case 'story-joi':
    case 'story-aron': {
      const next=action==='story-joi'?'joi':'aron'
      if(seats.plate===storyCast[seats.first].name)seats.plate=storyCast[next].name
      seats.first=next
      break
    }
    case 'story-solo': seats.players=1;break
    case 'story-pair': seats.players=2;break
    case 'story-plate': {
      const draft=new DriverDraft({id:seats.first,plate:seats.savedPlate})
      if(seats.restoredPlate)draft.write(seats.restoredPlate)
      const options=draft.options
      const index=options.findIndex(name=>name.toLowerCase()===seats.plate.toLowerCase())
      seats.plate=options[(index+options.length+Math.sign(delta))%options.length]
      break
    }
    default:return false
  }
  return true
}

const svg=(view:string,art:string)=>`<svg aria-hidden="true" focusable="false" viewBox="${view}" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`
const wheel=svg('0 0 40 40',`
  <circle cx="20" cy="20" r="18" fill="#0c2037" stroke="#fff" stroke-width="2"/>
  <circle cx="20" cy="20" r="12.8" fill="#77eaf2"/>
  <path fill="#0c2037" d="M4 16H36V21Q23 20 23 35H17Q17 20 4 21Z"/>
  <circle cx="20" cy="20" r="4" fill="#fff3bf"/>`)
const heart=svg('0 0 40 40',`
  <path fill="#ff5450" stroke="#fff" stroke-width="2.8" d="M20 36C15 30 2 23 2 14C2 3 14 1 20 10C26 1 38 3 38 14C38 23 25 30 20 36Z"/>
  <path stroke="#ffcf9c" stroke-width="3.5" fill="none" d="M8 15Q8 10 12 10"/>`)
const bolt=svg('0 0 40 40','<path d="M22 2 5 23H18L16 38 35 15H21Z" fill="#ffc943" stroke="#fff" stroke-width="2"/>')
const arrow=svg('0 0 20 24','<path d="M6 3L15 12L6 21" fill="none" stroke="currentColor" stroke-width="3.6"/>')
const book=svg('0 0 52 43',`
  <path fill="#ffac36" stroke="#06162d" stroke-width="3" d="M2 8H50V39Q35 36 26 42Q17 36 2 39Z"/>
  <path fill="#fffbde" stroke="#06162d" stroke-width="2.4" d="M6 2Q16 1 26 7Q36 1 46 2V32Q35 31 26 37Q17 31 6 32Z"/>
  <path stroke="#508594" fill="none" stroke-width="2.5" d="M26 8V35M11 10L20 12M11 16L20 18M11 22L20 24"/>
  <path fill="#df3a22" d="M37 8L39 13L44 14L40 18L41 23L37 21L33 24L34 18L30 15L35 14Z"/>`)

function controller(colour:string) {
  return svg('0 0 62 42',`
    <path fill="${colour}" stroke="#06162d" stroke-width="3" d="M4 19Q7 0 19 3L24 5H38L43 3Q55 0 58 19L60 32Q59 46 46 36L39 29H23L16 36Q3 46 2 32Z"/>
    <path fill="none" stroke="white" stroke-width="3" d="M9 16Q11 5 19 8M42 8Q50 4 53 14"/>
    <path fill="#0a243f" d="M14 11H19V16H24V21H19V26H14V21H9V16H14Z"/>
    <circle fill="#142342" cx="43" cy="21" r="3.8"/><circle fill="#c93028" cx="50" cy="15" r="3.8"/>`)
}
function players(seats:StorySeats,n:1|2) {
  const label=n===1?tr('1 player','1 leikmaður'):tr('2 players','2 leikmenn')
  return `<button class="seat-mode" data-act="story-${n===1?'solo':'pair'}" aria-pressed="${seats.players===n}">
    <i>${controller('#5de8ee')}${n===2?controller('#ffca47'):''}</i>${label}
  </button>`
}

function hero(seats:StorySeats,id:StoryHero) {
  const first=seats.first===id, name=storyCast[id].name
  const role=first?tr('Drives','Keyrir'):tr('Helps','Hjálpar')
  const seat=first?'P1':'P2', assigned=first||seats.players===2
  return `<button class="seat-hero" data-act="story-${id}" aria-pressed="${first}"
      aria-label="${name} · ${assigned?seat+' · '+role:tr('Choose driver','Velja ökumann')}">
    <span class="seat-bust">${storyPortrait(id)}</span>
    <b>${name}</b>
    ${assigned?`<span class="seat-role">${first?wheel:heart}<strong>${seat}</strong>${role}</span>`:''}
  </button>`
}

function numberPlate(plate:string,style:PlateStyle) {
  const title=tr('Number plate','Númeraplata')
  let face=plate
  if(typeof document!=='undefined') {
    const canvas=document.createElement('canvas')
    paintPlateFace(canvas,plate,style)
    face=`<img alt="" src="${canvas.toDataURL()}">`
  }
  return `<button data-act="story-plate" class="seat-plate" data-cycle="true" aria-label="${title} · ${plate}">
    <span>${title}</span><i data-delta="-1">${arrow}</i>${face}<i data-delta="1">${arrow}</i>
  </button>`
}

export function storySetup(seats:StorySeats,motion:boolean,style:PlateStyle='classic') {
  return `<section class="story-seats${motion?' seats-motion':''}">
    <div class="seat-count" role="group" aria-label="${tr('Players','Leikmenn')}">${players(seats,1)}${players(seats,2)}</div>
    <div class="seat-heroes" role="group" aria-label="${tr('Choose the driver','Veldu ökumann')}">
      ${hero(seats,'joi')}${hero(seats,'aron')}
    </div>
    <div class="seat-actions">
      ${numberPlate(seats.plate,style)}
      <button class="seat-next" data-act="story-continue">${book}${tr('Valley map','Kort af Sandinum')}${arrow}</button>
    </div>
  </section>`
}

// Vertical navigation visits each decision once. Return to the selected
// portrait or player count when coming back from the number plate.
export function navigateStorySeats(ui:HTMLElement,action:string) {
  if(!['left','right','up','down'].includes(action))return false
  const active=ui.ownerDocument.activeElement as HTMLElement|null
  const name=active?.dataset.act
  const rows=[['back'],['story-solo','story-pair'],['story-joi','story-aron'],['story-plate'],['story-continue']]
  const row=rows.findIndex(items=>items.includes(name??''))
  const focus=(to:string)=>ui.querySelector<HTMLElement>(`[data-act="${to}"]`)?.focus({preventScroll:true})
  if(action==='left'||action==='right') {
    if(name==='story-plate')return false // Main's standard data-cycle binding.
    if(row===1||row===2)focus(rows[row][Number(rows[row][0]===name)])
    else if(row===0)focus(action==='right'?'story-solo':'story-pair')
    else focus(action==='left'?'story-plate':'story-continue')
  } else {
    const target=rows[(row+rows.length+(action==='up'?-1:1))%rows.length]
    focus(target.find(id=>ui.querySelector(`[data-act="${id}"][aria-pressed=true]`))??target[0])
  }
  return true
}

type SeatControls=Pick<StoryControls,'hero'|'coop'|'driver'|'helper'|'label'>
type Cue='item'|'boost'|'both'|'none'|'catch'|'pinned'

function badge(id:StoryHero,first:StoryHero,driving:boolean) {
  const seat=id===first?'P1':'P2'
  const role=driving?tr('Drives','Keyrir'):tr('Helps','Hjálpar')
  return `<span class="seat-badge" data-seat="${seat}" aria-label="${seat} · ${storyCast[id].name} · ${role}" role="img">
    ${storyPortrait(id)}<b>${seat}</b>${driving?wheel:heart}
  </span>`
}

export class StorySeatHud {
  private readonly root=document.createElement('div')
  private driver?:StoryHero
  private item?:HTMLElement
  private boost?:HTMLElement
  private call?:HTMLElement

  constructor(container:HTMLElement,private readonly controls:SeatControls,motion:boolean) {
    this.root.className='story-seat-hud'+(motion?' seats-motion':'')
    container.appendChild(this.root)
    this.update()
  }

  update(active=true,cue:Cue='both',call?:PenHint) {
    const {controls,root}=this
    if(root.hidden===active)root.hidden=!active
    if(!active)return
    const wheel=cue==='catch'||cue==='pinned'?cue:undefined
    if(this.driver!==controls.driver || root.dataset.wheel!==wheel) {
      // Changing the key picture must not restart the portrait arrivals.
      if(this.driver!==controls.driver) {
        this.driver=controls.driver
        root.innerHTML=badge(controls.driver,controls.hero,true)+(controls.coop?badge(controls.helper,controls.hero,false):'')+
          '<div class="seat-bindings"></div>'
      }
      if(wheel)root.dataset.wheel=wheel
      else delete root.dataset.wheel
      const item=wheel?wheelBadge(wheel==='pinned'):tr('Help','Hjálpa')
      const boost=tr('Boost','Nitró')
      root.querySelector<HTMLElement>('.seat-bindings')!.innerHTML=controls.coop||wheel?`<span data-seat-item><kbd></kbd>${item}</span>
         ${callBadge}<span data-seat-boost><kbd></kbd>${bolt}<span>${boost}</span></span>`:''
      this.call=root.querySelector<HTMLElement>('[data-pen-hint]')??undefined
      this.item=root.querySelector<HTMLElement>('[data-seat-item]')??undefined
      this.boost=root.querySelector<HTMLElement>('[data-seat-boost]')??undefined
    }
    if(wheel)cue='both'
    else if(!controls.coop)return
    showCall(this.call!,call,call?controls.label('item'):'')
    if(call)cue='none'
    this.hint(this.item!,'item',cue)
    this.hint(this.boost!,'boost',cue)
  }

  private hint(node:HTMLElement,key:'item'|'boost',cue:Cue) {
    const label=cue==='both'||cue===key?this.controls.label(key):''
    if(node.hidden===!!label)node.hidden=!label
    if(label && node.firstChild!.textContent!==label)node.firstChild!.textContent=label
  }

  dispose(){this.root.remove()}
}
