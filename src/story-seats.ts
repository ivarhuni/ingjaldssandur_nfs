import { DriverDraft, type DriverCard } from './drivers'
import { tr } from './i18n'
import { familyPlate, paintPlateFace, validPlate, type PlateStyle } from './plates'
import { callBadge, showCall } from './story-call'
import type { PenHint } from './story-play'
import { storyCast } from './story-book'
import type { StoryControls, StoryHero } from './story-controls'
import { familyFigure, heightRule, tossWheel } from './family-figures'
import type { MenuCue } from './menu-sound'
import { follow } from './portrait-life'
import { storyPortrait } from './story-portraits'

export type StorySeats = {
  players:1|2
  first:StoryHero
  plate:string
  savedPlate:string
  restoredPlate?:string
}

// Story remembers its own choices. Opening it never changes the racing card.
// The player count is asked on every visit, so a stored count never applies.
export function initialStorySeats(driver:DriverCard,saved?:unknown):StorySeats {
  const data=saved && typeof saved==='object'?saved as Partial<StorySeats> & {custom?:true}:{}
  // The driver can have anyone's name on the car. Use the selected portrait.
  const first=data.first==='aron'||data.first==='joi'?data.first:
    driver.id==='joi'?'joi':'aron'
  const savedPlate=validPlate(driver.plate)?(driver.custom?driver.plate:familyPlate(driver.plate)):storyCast[first].name
  const restoredPlate=validPlate(data.plate)?(data.custom===true?data.plate:familyPlate(data.plate)):undefined
  return {first,players:1,savedPlate,restoredPlate,plate:restoredPlate??savedPlate}
}

export function storySeatSave({first,plate}:StorySeats) {
  // A retired inscription can only be selected now if it was typed deliberately.
  return {first,plate,custom:familyPlate(plate)!==plate?true:undefined}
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
// A bulb horn, not a loudspeaker; and the walkie-talkie for the radio.
const horn=svg('0 0 40 40','<circle cx="9" cy="20" r="7" fill="#ff5450" stroke="#fff" stroke-width="2"/><path d="M15 17h6l14-9v24l-14-9h-6Z" fill="#ffc943" stroke="#fff" stroke-width="2"/>')
const radio=svg('0 0 40 40','<path d="M14 13V3" stroke="#fff" stroke-width="3"/><rect x="10" y="12" width="20" height="26" rx="4" fill="#ffa419" stroke="#fff" stroke-width="2"/><rect x="14" y="16" width="12" height="7" rx="1.5" fill="#102d43"/><path d="M15 28h10M15 32h10" stroke="#102d43" stroke-width="2"/>')
const arrow=svg('0 0 20 24','<path d="M6 3L15 12L6 21" fill="none" stroke="currentColor" stroke-width="3.6"/>')
const book=svg('0 0 52 43',`
  <path fill="#ffac36" stroke="#06162d" stroke-width="3" d="M2 8H50V39Q35 36 26 42Q17 36 2 39Z"/>
  <path fill="#fffbde" stroke="#06162d" stroke-width="2.4" d="M6 2Q16 1 26 7Q36 1 46 2V32Q35 31 26 37Q17 31 6 32Z"/>
  <path stroke="#508594" fill="none" stroke-width="2.5" d="M26 8V35M11 10L20 12M11 16L20 18M11 22L20 24"/>
  <path fill="#df3a22" d="M37 8L39 13L44 14L40 18L41 23L37 21L33 24L34 18L30 15L35 14Z"/>`)

function hero(seats:StorySeats,id:StoryHero) {
  const first=seats.first===id, name=storyCast[id].name
  const role=first?tr('Drives','Keyrir'):tr('Helps','Hjálpar')
  const seat=first?'P1' as const:'P2' as const, assigned=first||seats.players===2
  return `<button class="seat-hero" data-act="story-${id}" aria-pressed="${first}"
      aria-label="${name} · ${assigned?seat+' · '+role:tr('Choose driver','Velja ökumann')}">
    <span class="seat-figure" data-star="${id}">${familyFigure(id,first)}</span>
    <b>${name}</b>
    ${assigned?`<span class="seat-role">${first?wheel:heart}<strong>${seatPips(seat)}</strong>${role}</span>`:''}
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
    <div class="seat-heroes" role="group" aria-label="${tr('Choose the driver','Veldu ökumann')}">
      ${hero(seats,'joi')}<span class="seat-rule" aria-hidden="true">${heightRule()}</span>${hero(seats,'aron')}
    </div>
    <div class="seat-actions">
      ${numberPlate(seats.plate,style)}
      <button class="seat-next" data-act="story-continue">${book}${tr('Valley map','Kort af Sandinum')}${arrow}</button>
    </div>
  </section>`
}

// The other one drives: the wheel is thrown across, and both follow it with their eyes.
export function passWheel(ui:HTMLElement,driver:StoryHero,cue:(name:MenuCue,value?:number,delay?:number)=>void) {
  const figure=(id:StoryHero)=>ui.querySelector('.seat-figure[data-star='+id+']')
  const to=figure(driver), from=figure(driver==='aron'?'joi':'aron')
  if(!to||!from)return
  const land=tossWheel(to,from)
  if(!land)return
  follow(ui,to.querySelector('.fig-wheel')!,land+500)
  cue('toss')
  cue('catch',1,land/1000)
}

// Vertical navigation visits each decision once. Return to the selected
// portrait when coming back from the number plate.
export function navigateStorySeats(ui:HTMLElement,action:string) {
  if(!['left','right','up','down'].includes(action))return false
  const active=ui.ownerDocument.activeElement as HTMLElement|null
  const name=active?.dataset.act
  const rows=[['back'],['story-joi','story-aron'],['story-plate'],['story-continue']]
  const row=rows.findIndex(items=>items.includes(name??''))
  const focus=(to:string)=>ui.querySelector<HTMLElement>(`[data-act="${to}"]`)?.focus({preventScroll:true})
  if(action==='left'||action==='right') {
    if(name==='story-plate')return false // Main's standard data-cycle binding.
    if(row===1)focus(rows[row][Number(rows[row][0]===name)])
    else if(row===0)focus(action==='right'?'story-joi':'story-aron')
    else focus(action==='left'?'story-plate':'story-continue')
  } else {
    const target=rows[(row+rows.length+(action==='up'?-1:1))%rows.length]
    focus(target.find(id=>ui.querySelector(`[data-act="${id}"][aria-pressed=true]`))??target[0])
  }
  return true
}

type SeatControls=Pick<StoryControls,'hero'|'coop'|'driver'|'helper'|'label'>
type Cue='item'|'boost'|'both'|'none'|'bale'|'tied'

function baleBadge(ready:boolean) {
  const label=ready?tr('Baler ready','Rúlluvélin er tilbúin'):tr('Get the baler ready','Gerðu rúlluvélina klára')
  return `<svg role="img" aria-label="${label}" viewBox="0 0 48 40">
    <path d="M16 5H30a14 15 0 1 1 0 30H16Z" fill="#efa125" stroke="#ffeb9d" stroke-width="2"/>
    <path d="M24 8h13M25 16h17M25 24h16M24 32h11" stroke="#af5b13" stroke-width="2"/>
    <ellipse cx="16" cy="20" rx="13" ry="15" fill="#ffdb69" stroke="#fff1bb" stroke-width="2"/>
    <path d="M14 20q1-4 4-1c4 6-4 10-8 5s-1-13 5-14 11 5 10 12" fill="none" stroke="#9a4a0e" stroke-width="3" stroke-linecap="round"/>
    ${ready?'<path d="M30 5q10 13 0 30" fill="none" stroke="#fff7e2" stroke-width="4"/><circle cx="36" cy="26" r="12" fill="#53f4dc"/><path d="m29 26 5 5 9-11" stroke="#081e33" fill="none" stroke-width="4"/>':''}</svg>`
}

// The seat is a colour and one or two pips; "P1" and "P2" stay in the
// accessible names.
const seatPips=(seat:'P1'|'P2')=>'<span class="seat-pips" aria-hidden="true"><i></i>'+(seat==='P2'?'<i></i>':'')+'</span>'

function badge(id:StoryHero,first:StoryHero,driving:boolean) {
  const seat=id===first?'P1':'P2'
  const role=driving?tr('Drives','Keyrir'):tr('Helps','Hjálpar')
  return `<span class="seat-badge" data-seat="${seat}" aria-label="${seat} · ${storyCast[id].name} · ${role}" role="img">
    ${storyPortrait(id)}${seatPips(seat)}${driving?wheel:heart}
  </span>`
}

// Each seat's Kvitta key beside its badge: the horn, or the handset while
// a press answers the radio.
const kvittaCue=(seat:'driver'|'helper')=>`<span data-seat-kvitta="${seat}" role="img"><kbd></kbd>${horn}${radio}</span>`

export class StorySeatHud {
  private readonly root=document.createElement('div')
  private driver?:StoryHero
  private item?:HTMLElement
  private boost?:HTMLElement
  private call?:HTMLElement
  private kvitta:HTMLElement[]=[]
  private radio?:boolean
  private tick=0

  constructor(private readonly container:HTMLElement,private readonly controls:SeatControls,motion:boolean) {
    this.root.className='story-seat-hud'+(motion?' seats-motion':'')
    container.appendChild(this.root)
    this.update()
  }

  update(active=true,cue:Cue='both',call?:PenHint) {
    const {controls,root}=this
    if(root.hidden===active)root.hidden=!active
    if(!active)return
    const bale=cue==='bale'||cue==='tied'?cue:undefined
    if(this.driver!==controls.driver || root.dataset.bale!==bale) {
      // Changing the key picture must not restart the portrait arrivals.
      if(this.driver!==controls.driver) {
        this.driver=controls.driver
        // In a pair either seat can press Kvitta, each with its own key.
        root.innerHTML=badge(controls.driver,controls.hero,true)+
          (controls.coop?kvittaCue('driver')+badge(controls.helper,controls.hero,false)+kvittaCue('helper'):'')+
          '<div class="seat-bindings"></div>'
        this.kvitta=controls.coop?[root.querySelector<HTMLElement>('[data-seat-kvitta=driver]')!,
          root.querySelector<HTMLElement>('[data-seat-kvitta=helper]')!]:[]
        this.radio=undefined
        this.tick=0
      }
      if(bale)root.dataset.bale=bale
      else delete root.dataset.bale
      const item=bale?baleBadge(bale==='tied'):tr('Help','Hjálpa')
      const boost=tr('Boost','Nitró')
      const key=bale==='tied'?'':'<kbd></kbd>'
      root.querySelector<HTMLElement>('.seat-bindings')!.innerHTML=controls.coop?`<span data-seat-item>${key}${item}</span>
         ${callBadge}<span data-seat-boost><kbd></kbd>${bolt}<span>${boost}</span></span>`:''
      this.call=root.querySelector<HTMLElement>('[data-pen-hint]')??undefined
      this.item=root.querySelector<HTMLElement>('[data-seat-item]')??undefined
      this.boost=root.querySelector<HTMLElement>('[data-seat-boost]')??undefined
    }
    if(this.kvitta.length)this.kvittaKeys()
    if(!controls.coop)return
    showCall(this.call!,call,call?controls.label('item'):'')
    if(call)cue='none'
    if(bale!=='tied')this.hint(this.item!,'item',bale?'item':cue)
    this.hint(this.boost!,'boost',cue)
  }

  // The story HUD flags a carried line; the field loop flags a call that
  // is transmitting. Either way a press answers the radio. Bindings change
  // only on a rebind or a controller rejoining, so the keys are re-read
  // after a swap and twice a second, not every frame.
  private kvittaKeys() {
    const {container}=this
    const radio=!!container.hasAttribute?.('data-kvitta-radio') || !!container.hasAttribute?.('data-transmitting')
    const fresh=this.tick++%30===0
    if(radio===this.radio && !fresh)return
    const changed=radio!==this.radio
    this.radio=radio
    for(let i=0;i<this.kvitta.length;i++) {
      const node=this.kvitta[i]
      const key=this.controls.label('reset',i?'helper':'driver'),kbd=node.firstChild!
      if(kbd.textContent===key && !changed)continue
      kbd.textContent=key
      node.toggleAttribute('data-radio',radio)
      node.setAttribute('aria-label',key+' · '+(radio?tr('Answer the radio','Svara í talstöðina'):tr('Horn','Flauta')))
    }
  }

  private hint(node:HTMLElement,key:'item'|'boost',cue:Cue) {
    const label=cue==='both'||cue===key?this.controls.label(key):''
    if(node.hidden===!!label)node.hidden=!label
    if(label && node.firstChild!.textContent!==label)node.firstChild!.textContent=label
  }

  dispose(){this.root.remove()}
}
