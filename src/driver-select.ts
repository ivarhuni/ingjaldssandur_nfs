import { ArrowLeft, Check, ChevronLeft, ChevronRight, ChevronsRight, Delete, Flag, KeyRound, LockKeyhole, Palette, Pencil, X, createElement, type IconNode } from 'lucide'
import { aronMitts } from './aron-art'
import { carPicture } from './car-shots'
import { cars } from './cars'
import { driverPortrait } from './driver-art'
import { driverById, type DriverId } from './drivers'
import { handicapOf, type Handicaps } from './handicap'
import { handicapControl, paintHandicap } from './handicap-view'
import { tr } from './i18n'
import type { Nav } from './input'
import { paintPlateFace, plateStyles, validPlate, validPlateStyle, type PlateStyle } from './plates'
import type { MenuCue } from './menu-sound'
import { cheer, takePlace } from './portrait-life'
import { plateCollection, plateReward } from './progression'
import { statCard, tierBadge, tierPhrase } from './stat-card'
import type { Car } from './types'
import './driver-select.css'
import './stat-card.css'

// Only the picker uses this order. Keep plate cycling and seat defaults independent.
const portraitRows = ([
  ['aron','logi','eyrun','brodir','joi'],
  ['oskar','kristjan','gummi','halli','sigurvins'],
  ['halla','gudni','siggi','betty','mundi']
] satisfies DriverId[][]).map(row=>row.map(driverById))
const drivers = portraitRows.flat()

const icon=(symbol:IconNode)=>createElement(symbol,{'aria-hidden':'true'}).outerHTML
const number=(n:number)=>String(n).padStart(2,'0')
const shortNames:Record<string,string>={
  joi:driverById('joi').name, aron:'Aron Máni', sigurvins:'Mummi S.', oskar:'Kristján Ó.', kristjan:'Kristján G.'
}
const carName=(car:Car)=>car.make+' '+car.model
const plateTitle=()=>tr('Number plate','Númeraplata')

function feature(id:DriverId, car:Car, locked:boolean, playerTwo:boolean, handicaps:Handicaps, preview=false, plate=driverById(id).plate, style:PlateStyle='classic') {
  const driver=driverById(id)
  const cue=playerTwo ? tr('Shared vehicle','Sama farartæki og leikmaður 1') :
    locked ? tr('Vehicle fixed for this cup','Sama farartæki í öllu bikarmótinu') :
    preview ? tr('Select this driver and vehicle','Veldu ökumanninn og farartækið') :
    driver.car!==car.id ? tr('Your pick from the barn','Þitt val úr hlöðunni') : ''
  return `<div class="driver-bust" data-face="${id}" data-star="${id}">${driverPortrait(id)}</div>${id==='aron'?aronMitts('driver-hands'):''}
    ${carPicture(car,{plate,style},'driver-car')}
    ${statCard(id,handicapOf(handicaps,id))}
    <div class="driver-bio">
      ${preview?'<strong>'+tr('Preview','Forskoðun')+'</strong>':''}
      <h2 class="${driver.name.length>14?'driver-long':''}">${driver.name}</h2>
      <span class="stat-tier-phrase">${tierPhrase(id)}</span>
      <p>${driver.tag}</p>
      <div class="driver-machine">${icon(KeyRound)}${carName(car)}</div>
      ${cue?`<small>${cue}</small>`:''}
    </div>`
}

function roster(id:DriverId) {
  const tile=(driver:typeof drivers[number])=>{
    const selected=driver.id===id
    const label=shortNames[driver.id]??driver.name.split(' ')[0]
    return `<button data-act="pick-${driver.id}" data-portrait="${driver.id}" aria-pressed="${selected}" aria-label="${driver.name}">
      <span data-face="${driver.id}">${driverPortrait(driver.id)}</span>
      ${tierBadge(driver.id)}
      <b>${label}</b>${selected?'<i>'+icon(Check)+'</i>':''}
    </button>`
  }
  return portraitRows.map(row=>
    `<div class="driver-row">${row.map(tile).join('')}</div>`).join('')
}

// Twelve columns, including a number row and every Icelandic letter.
const keyRows=['1234567890-Ö','QWERTYUIOPÐÁ','ASDFGHJKLÆÉÍ','ZXCVBNMÞÓÚÝØ']
function glyphs() {
  return keyRows.map(row=>`<div class="driver-keys">${[...row].map(key=>
    `<button type="button" data-glyph="${key}">${key}</button>`).join('')}</div>`).join('')+
    `<div class="driver-keys">
      <button type="button" data-key="shift" aria-pressed="true" aria-label="${tr('Uppercase','Hástafir')}">Aa</button>
      <button type="button" data-glyph=" ">${tr('Space','Bil')}</button>
      <button type="button" data-key="delete" aria-label="${tr('Delete','Eyða')}">${icon(Delete)}</button>
    </div>`
}
function editor() {
  return `<dialog class="driver-editor" aria-labelledby="driver-edit-title">
    <form novalidate>
      <h2 id="driver-edit-title">${tr('Your number plate','Þín númeraplata')}</h2>
      <canvas width="512" height="128" aria-hidden="true"></canvas>
      <div class="driver-field">
        <input class="driver-lettering" aria-label="${plateTitle()}" aria-describedby="driver-help" autocapitalize="off" autocomplete="off" spellcheck="false" autofocus>
        <span aria-hidden="true"></span>
      </div>
      <p id="driver-help" role="status"></p>
      <div class="driver-keyboard" hidden></div>
      <div class="driver-choices">
        <button type="button" data-key="cancel">${icon(X)}${tr('Cancel','Hætta við')}</button>
        <button type="submit">${icon(Check)}${tr('Use plate','Nota númer')}</button>
      </div>
    </form>
  </dialog>`
}

export function driverScreen(id:DriverId,plate:string,car:Car,starting:boolean,locked=false,options:readonly string[]=[],playerTwo=false,style:PlateStyle='classic',handicaps:Handicaps={}):string {
  const title=playerTwo?tr('Player 2','Leikmaður 2'):tr('Choose driver','Veldu ökumann')
  locked ||= playerTwo
  // validPlate permits only visible letters, digits, spaces and hyphens.
  const initial=validPlate(plate) ? plate : driverById(id).plate
  const position=options.indexOf(initial)
  return `<section class="driver-room" aria-labelledby="driver-heading">
    <div class="driver-sky"></div>
    <div class="driver-feature" data-driver="${id}" data-locked="${locked}" data-player-two="${playerTwo}" aria-live="polite" aria-atomic="true">${feature(id,car,locked,playerTwo,handicaps,false,initial,style)}</div>
    ${handicapControl('driver-wind',handicapOf(handicaps,id))}
    <header class="driver-head">
      <button class="go-back" aria-label="${tr('Back','Til baka')}" data-act="back">${icon(ArrowLeft)}</button>
      <h1 id="driver-heading">${title}</h1>
      <strong><b>${number(drivers.findIndex(driver=>driver.id===id)+1)}</b> <span>/ ${drivers.length}</span></strong>
    </header>
    <div class="driver-roster" role="group" aria-label="${title}">${roster(id)}</div>
    <div class="driver-dock">
      <div class="driver-registration">
        <button class="driver-selector" data-act="driver-plate" data-cycle="true" data-lettering="${initial}">
          <i data-delta="-1">${icon(ChevronLeft)}</i>
          <canvas width="512" height="128" aria-hidden="true"></canvas>
          <i data-delta="1">${icon(ChevronRight)}</i>
          ${position<0?'':'<small>'+number(position+1)+' / '+options.length+'</small>'}
        </button>
        <div class="driver-tools">
          <button class="driver-write" data-act="driver-write"><span>${icon(Pencil)}${tr('Edit plate','Breyta númeri')}</span></button>
          <button class="driver-write" data-act="driver-style" data-style="${style}" aria-haspopup="dialog">
            <span>${icon(Palette)}${tr('Plate style','Útlit plötu')}</span>
          </button>
        </div>
      </div>
      <button class="driver-ready" data-act="driver-confirm">
        ${icon(starting?Flag:Check)}
        ${starting?tr('Start','Leggja af stað'):tr('Confirm','Staðfesta')}
        ${icon(ChevronsRight)}
      </button>
    </div>
    <div class="hints"></div>
    ${editor()}
    <dialog class="driver-styles" aria-labelledby="plate-styles-heading"></dialog>
  </section>`
}

type MenuSound=(name:MenuCue,value?:number,delay?:number)=>void
// The one who is picked does his trick, and the whole lineup jumps for him.
export function celebrateDriver(root:HTMLElement,id:DriverId,cue:MenuSound) {
  cheer(root,id)
  cue('cheer',drivers.findIndex(driver=>driver.id===id)/drivers.length)
  if(id==='gummi')cue('slide',1,.35)
  if(id==='kristjan')cue('visor',1,.1)
}

export function mountDriverScreen(root:HTMLElement, car:Car, onCustom:(plate:string)=>void, onStyle:(style:PlateStyle)=>void, handicaps:()=>Handicaps=()=>({}), {lively=false,arriving=false,cue}:{lively?:boolean,arriving?:boolean,cue?:MenuSound}={}) {
  const room=root.querySelector<HTMLElement>('.driver-room')!
  const hero=room.querySelector<HTMLElement>('.driver-feature')!
  const selected=driverById(hero.dataset.driver!)
  const locked=hero.dataset.locked==='true'
  const plateSelector=room.querySelector<HTMLButtonElement>('.driver-selector')!
  const canvas=plateSelector.querySelector('canvas')!
  const current=plateSelector.dataset.lettering!
  const index=plateSelector.querySelector('small')?.textContent
  const style=room.querySelector<HTMLElement>('[data-act=driver-style]')!.dataset.style as PlateStyle
  plateSelector.setAttribute('aria-label',[plateTitle(),current,plateReward(style).title,index].filter(Boolean).join(' · '))
  paintPlateFace(canvas,current,style)
  document.fonts?.ready.then(()=>{if(room.isConnected) paintPlateFace(canvas,current,style)})
  const gallery=room.querySelector<HTMLDialogElement>('.driver-styles')!
  gallery.addEventListener('click',e=>{
    const button=(e.target as Element).closest('button')
    if(!button)return
    const id=button.dataset.design
    if(!id){gallery.close();return}
    if(validPlateStyle(id) && plateReward(id).unlocked) {
      gallery.close()
      onStyle(id)
    }
  })
  gallery.addEventListener('keydown',e=>{
    e.stopPropagation()
    if(e.key==='Escape'){e.preventDefault();gallery.close()}
    else if(e.key.startsWith('Arrow')) {
      e.preventDefault()
      handleDriverEdit(root,e.key.slice(5).toLowerCase() as Nav)
    }
  })
  const arrive=()=>{
    const bust=hero.querySelector('.driver-bust')
    if(!lively||!bust)return
    takePlace(bust,viewed)
    if(viewed==='aron') {cue?.('climb');cue?.('pop',1,.74)}
  }
  let viewed=selected.id
  if(arriving)arrive()
  function show(candidate?:string) {
    const d=candidate?driverById(candidate):selected
    if(d.id===viewed) return
    viewed=d.id
    room.querySelector('[data-hovered]')?.removeAttribute('data-hovered')
    const preview=d.id!==selected.id
    if(preview) room.querySelector('[data-portrait="'+viewed+'"]')?.setAttribute('data-hovered','')
    room.querySelector('.driver-head b')!.textContent=number(drivers.indexOf(d)+1)
    hero.innerHTML=feature(d.id,preview&&!locked ? cars.find(c=>c.id===d.car)! : car,locked,hero.dataset.playerTwo==='true',handicaps(),preview,preview?d.plate:current,preview?'classic':style)
    paintHandicap(room,'driver-wind',handicapOf(handicaps(),d.id))
    arrive()
  }
  room.addEventListener('focusin',e=>show((e.target as HTMLElement).dataset.portrait))
  const portraits=room.querySelector<HTMLElement>('.driver-roster')!
  // Opening this screen under a stationary cursor must not preview a
  // different driver while the user is confirming a keyboard selection.
  portraits.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'&&(e.movementX||e.movementY)) {
      const tile=(e.target as Element).closest<HTMLElement>('[data-portrait]')
      show(tile?.dataset.portrait)
    }
  })
  portraits.addEventListener('pointerleave',()=>show((document.activeElement as HTMLElement|null)?.dataset.portrait))

  const dialog=room.querySelector<HTMLDialogElement>('.driver-editor')!
  const input=dialog.querySelector('input')!
  const face=dialog.querySelector('canvas')!
  const counter=dialog.querySelector('span')!
  const help=dialog.querySelector('p')!
  function validate() {
    const text=input.value.normalize('NFC').trim()
    const ok=validPlate(text)
    const invalid=text.match(/[^A-Za-zÀ-ÖØ-öø-ÿ0-9 -]/u)?.[0]
    counter.textContent=text.length+' / 18'
    const message=text.length>18 ? tr('Use up to 18 characters.','Notaðu mest 18 stafi.') :
      !text ? tr('Enter a name or number.','Sláðu inn nafn eða númer.') :
      invalid ? tr('Remove “'+invalid+'”. Use letters, digits, spaces or hyphens.','Fjarlægðu „'+invalid+'“. Notaðu bókstafi, tölur, bil eða bandstrik.') :
      /(^[ -]|[ -]$|[ -]{2})/.test(text) ? tr('One space or hyphen between words.','Eitt bil eða bandstrik á milli orða.') :
      dialog.classList.contains('driver-pad') && input.selectionStart===0 && input.selectionEnd===input.value.length ?
        tr('The first key replaces this plate. Aa switches case.','Fyrsti stafurinn kemur í stað númersins. Aa velur há- eða lágstafi.') :
      tr('Use letters, digits, spaces or hyphens.','Notaðu bókstafi, tölur, bil eða bandstrik.')
    if(help.textContent!==message) help.textContent=message
    input.setAttribute('aria-invalid',String(!ok))
    dialog.querySelector<HTMLButtonElement>('[type=submit]')!.disabled=!ok
    if(ok) paintPlateFace(face,text,style)
    face.style.opacity=ok?'1':'.35'
    return ok?text:null
  }
  input.addEventListener('input',validate)
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation()
    if(e.key==='Escape'&&!e.isComposing) {e.preventDefault();dialog.close()}
    const dir=e.key.startsWith('Arrow')?e.key.slice(5).toLowerCase():null
    if(dir && e.target!==input && dialog.classList.contains('driver-pad')) {
      e.preventDefault()
      handleDriverEdit(root,dir as Nav)
    }
  })
  dialog.querySelector('[data-key=cancel]')!.addEventListener('click',()=>dialog.close())
  const keyboard=dialog.querySelector<HTMLElement>('.driver-keyboard')!
  keyboard.addEventListener('click',e=>{
    const button=(e.target as Element).closest('button')
    if(!button) return
    if(button.dataset.key==='shift') {
      const upper=button.getAttribute('aria-pressed')!=='true'
      button.setAttribute('aria-pressed',String(upper))
      keyboard.querySelectorAll<HTMLElement>('[data-glyph]:not([data-glyph=" "])').forEach(key=>{
        const letter=key.dataset.glyph!
        key.textContent=upper?letter:letter.toLowerCase()
      })
      return
    }
    const start=input.selectionStart??input.value.length
    const end=input.selectionEnd??start
    const letter=button.dataset.glyph
    const char=letter===' '?' ':letter?button.textContent!:''
    if(!char) input.setRangeText('',start===end?Math.max(0,start-1):start,end,'end')
    else if(input.value.length-(end-start)<18) input.setRangeText(char,start,end,'end')
    else {help.textContent=tr('Delete a character to make room.','Eyddu staf til að búa til pláss.');return}
    validate()
  })
  dialog.querySelector('form')!.addEventListener('submit',e=>{
    e.preventDefault()
    const text=validate()
    if(!text) {input.focus();return}
    dialog.close()
    onCustom(text)
  })
  input.defaultValue=current
}

// Build the seven canvases only when the collection is opened. Switching
// drivers and cycling the family inscriptions should paint just one plate.
export function editPlateStyle(root:HTMLElement) {
  const gallery=root.querySelector<HTMLDialogElement>('.driver-styles')!
  const current=root.querySelector<HTMLElement>('[data-act=driver-style]')!.dataset.style
  const label=root.querySelector<HTMLElement>('[data-lettering]')!.dataset.lettering!
  const tile=(id:PlateStyle)=>{
    const {title,unlocked,hint}=plateReward(id)
    const selected=id===current
    return `<button type="button" data-design="${id}" aria-pressed="${selected}" aria-disabled="${!unlocked}">
      <canvas width="512" height="128" aria-hidden="true"></canvas>
      <strong>${selected?icon(Check):unlocked?'':icon(LockKeyhole)}${title}</strong>
      <small>${selected?tr('Selected','Valið'):hint}</small>
    </button>`
  }
  const note=plateStyles.every(id=>plateReward(id).unlocked)?'':`<p>${tr(
    'One stamp for every new chapter, track or event. Any place counts.',
    'Einn stimpill fyrir nýjan kafla, nýja braut eða keppni. Öll sæti gilda.')}</p>`
  gallery.innerHTML=`<header><h2 id="plate-styles-heading">${tr('Plate style','Útlit númeraplötu')}</h2>
      <b>${plateCollection()}</b></header>
    <div class="driver-samples">
      ${plateStyles.map(tile).join('')}
      <button type="button" class="driver-return">${icon(ArrowLeft)}${tr('Back','Til baka')}</button>
    </div>${note}`
  const paint=()=>gallery.querySelectorAll('canvas').forEach((canvas,i)=>paintPlateFace(canvas,label,plateStyles[i]))
  paint()
  if(document.fonts?.status==='loading')document.fonts.ready.then(()=>{if(gallery.open)paint()})
  gallery.showModal()
  gallery.querySelector<HTMLButtonElement>('[aria-pressed=true]')!.focus()
}

function navigatePlateStyles(gallery:HTMLDialogElement,action:Nav) {
  const choices=[...gallery.querySelectorAll('button')]
  const index=choices.findIndex(b=>b===document.activeElement)
  if(action==='back'||action==='pause') gallery.close()
  else if(action==='confirm') choices[index]?.click()
  else if(action==='up'||action==='down'||action==='left'||action==='right') {
    const columns=choices.findIndex(b=>b.offsetTop!==choices[0].offsetTop)
    const step=(action==='up'||action==='down'?columns:1)*(action==='up'||action==='left'?-1:1)
    choices[(index+step+choices.length)%choices.length].focus()
  }
  return true
}

function openKeyboard(dialog:HTMLDialogElement) {
  const grid=dialog.querySelector<HTMLElement>('.driver-keyboard')!
  grid.hidden=false
  grid.innerHTML=glyphs()
  dialog.classList.add('driver-pad')
  grid.querySelector<HTMLButtonElement>('[data-glyph=A]')!.focus()
}

export function editDriverPlate(root:HTMLElement,controller=false) {
  const dialog=root.querySelector<HTMLDialogElement>('.driver-editor')!
  const input=dialog.querySelector('input')!
  dialog.classList.remove('driver-pad')
  dialog.querySelector<HTMLElement>('.driver-keyboard')!.hidden=true
  input.value=input.defaultValue
  dialog.showModal()
  input.focus()
  input.select()
  if(controller) openKeyboard(dialog)
  input.dispatchEvent(new Event('input'))
}

export function handleDriverEdit(root:HTMLElement, action:Nav):boolean {
  const gallery=root.querySelector<HTMLDialogElement>('.driver-styles[open]')
  if(gallery) return navigatePlateStyles(gallery,action)
  const dialog=root.querySelector<HTMLDialogElement>('.driver-editor[open]')
  if(!dialog) return false
  if(action==='back'||action==='pause') {dialog.close();return true}
  if(!dialog.classList.contains('driver-pad')) {openKeyboard(dialog);return true}
  const current=document.activeElement
  if(action==='confirm') {
    if(current instanceof HTMLButtonElement) current.click()
    else dialog.querySelector('form')!.requestSubmit()
  } else if(action==='up'||action==='down'||action==='left'||action==='right') {
    const rows=Array.from(dialog.querySelectorAll('.driver-keys,.driver-choices'),row=>[...row.querySelectorAll<HTMLButtonElement>('button:enabled')])
    const y=rows.findIndex(row=>row.some(el=>el===current))
    if(y<0) {rows[2][0].focus();return true}
    const x=rows[y].findIndex(el=>el===current)
    const delta=action==='up'||action==='left'?-1:1
    const horizontal=action==='left'||action==='right'
    const row=horizontal?rows[y]:rows[(y+delta+rows.length)%rows.length]
    const index=horizontal?(x+delta+row.length)%row.length:Math.floor((x+.5)*row.length/rows[y].length)
    row[index].focus()
  }
  return true
}

// Keep the same column when moving between rows. Down from the last
// portrait row always reaches the number plate.
export function navigateDriver(root:HTMLElement, action:Nav):boolean {
  if(action!=='up'&&action!=='down'&&action!=='left'&&action!=='right') return false
  const el=document.activeElement as HTMLElement|null
  const rows=Array.from(root.querySelectorAll('.driver-row'),row=>[...row.querySelectorAll('button')])
  const delta=action==='up'||action==='left'?-1:1
  const sideways=action==='left'||action==='right'
  const which=el?.dataset.act
  let next:string|undefined
  if(el?.dataset.portrait) {
    const row=rows.findIndex(buttons=>buttons.some(button=>button===el))
    const index=rows[row].findIndex(button=>button===el)
    const to=rows[sideways?row:row+delta]
    // Right from the last column steps over to the stars on the driver.
    if(action==='right'&&index===to!.length-1) next='driver-wind'
    else if(!to) next=delta===1?'driver-plate':'back'
    else {
      const target=sideways ? (index+delta+to.length)%to.length : Math.round((index+.5)*to.length/rows[row].length-.5)
      next=to[target].dataset.act
    }
  } else {
    const pick=root.querySelector<HTMLButtonElement>('[data-portrait][aria-pressed=true]')?.dataset.act
    if(which==='driver-wind') {
      if(sideways) return false
      next=delta===1?'driver-confirm':pick
    } else if(which==='driver-plate') {
      if(sideways) return false
      next=delta===1?'driver-write':pick
    } else if(which==='driver-write') next=action==='right'?'driver-style':delta===1?'driver-confirm':'driver-plate'
    else if(which==='driver-style') next=delta===1?'driver-confirm':sideways?'driver-write':'driver-plate'
    else if(which==='driver-confirm') next=delta===1?'back':sideways?'driver-style':'driver-wind'
    else next=delta===1?pick:'driver-confirm'
  }
  const button=root.querySelector<HTMLButtonElement>('[data-act="'+next+'"]')
  button?.focus({preventScroll:true})
  return !!button
}
