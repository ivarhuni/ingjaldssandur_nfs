import type { FieldContext } from './field'
import { tr } from './i18n'
import { handset, hostCall } from './handset'
import { storyPortrait } from './story-portraits'
import { storyCast, type StoryLine } from './story-book'
import { christmasStops, readChristmas, type ChristmasDrive } from './christmas-drive'

export const christmasTitle=()=>tr('Christmas Lights','Jólaljós')

const gold='#ffca48', cyan='#78eaff'
const motionClass=(motion:boolean)=>motion?' christmas-motion':''
const svg=(view:string,body:string)=>`<svg viewBox="${view}" aria-hidden="true" focusable="false" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`

// Match the golden trail and the optional blue stars out in the snow.
function starPaths(colour=gold) {
  return `<path fill="${colour}" stroke="#142333" stroke-width="2" d="M22 1 28 14 43 17 32 27 35 42 22 35 9 42 12 27 1 17 16 14Z"/>
    <path fill="white" d="M22 9 25 18 35 19 27 24 28 31 22 27 15 31 17 24 10 19 19 18Z"/>`
}
const star=(colour=gold)=>svg('0 0 44 44',starPaths(colour))
const next=svg('0 0 22 20','<path fill="none" stroke="currentColor" stroke-width="3" d="m3 3 7 7-7 7m9-14 7 7-7 7"/>')

function windows(n:number) {
  return Array.from({length:n},(_,i)=>`<g transform="translate(${i*14})">
    <path d="M0 0H8V11H0Z" fill="#ffce55" stroke="#0c4052" stroke-width="1.6"/>
    <path d="M4 0V11M0 4H8" stroke="#fffaaf" stroke-width="1.4"/></g>`).join('')
}

// A miniature Brekka, with snow on the hipped roof and lights along the eaves.
const brekka=`<path fill="#98bebf" d="M8 31H111V80H8Z"/>
  <path fill="#f6f5dd" d="M8 31H78V80H8Z"/>
  <path fill="#164235" d="M1 33 24 10H92L118 33Z"/>
  <path fill="#218464" d="M1 33 24 10H72L83 33Z"/>
  <path fill="#f3ffff" d="M1 33 24 8H94L118 33 92 16H70L74 24 51 18 31 21 16 29Z"/>
  <path d="M6 33H111M6 56H111" stroke="#29695c" stroke-width="2"/>
  <g transform="translate(14 39)">${windows(5)}<g transform="translate(0 23)">${windows(5)}</g></g>
  <g transform="translate(84 39)">${windows(2)}<g transform="translate(0 23)">${windows(2)}</g></g>
  <path fill="#264958" d="M39 60H52V80H39Z"/><path fill="#ffbd48" d="M42 62H49V70H42Z"/>
  <path stroke="#143b3d" fill="none" d="M9 34Q25 41 42 34Q59 41 77 34Q95 41 111 34"/>
  ${Array.from({length:11},(_,i)=>`<circle cx="${10+i*10}" cy="${i%3===0?35:38}" r="2.2" fill="${['#ff3858','#fff57e','#31dca3'][i%3]}"/>`).join('')}`

function cabin() {
  return svg('0 0 130 106',`<path fill="#173d51" d="M4 47 28 17H103L126 49V93H4Z"/>
    <g transform="translate(5 12)">${brekka}</g>
    <path d="M1 94Q36 80 64 90T128 89L117 100H5Z" fill="white"/>
    <g class="christmas-twinkle" transform="translate(68 -3) scale(.85)">${starPaths()}</g>`)
}

export function christmasEntry(motion:boolean) {
  const {active,completed,best}=readChristmas()
  const invitation=active?tr('Continue','Halda áfram')+' · '+christmasStops[active.leg].name:
    completed?tr('Play again · Best ','Spila aftur · Met ')+best:tr('A winter adventure','Vetrarævintýri')
  return `<button class="christmas-entry${motionClass(motion)}" data-act="christmas" aria-describedby="christmas-invitation">
    ${cabin()}<span>${christmasTitle()}</span>${next}
    </button>
    <div class="christmas-preview story-preview" id="christmas-invitation">
      <small>${invitation}</small>
      <strong>${christmasTitle()}</strong>
      <span>${tr('Follow the stars and light up the valley','Fylgdu stjörnunum og kveiktu ljósin í dalnum')}</span>
    </div>`
}

function globe() {
  const hills=`<path fill="#185066" d="M19 157 51 94 92 110 127 87 173 115 210 82 262 132 299 114 301 224 18 231Z"/>
    <path fill="#a3d9e3" d="M19 157 51 94 92 110 127 87 156 106 127 97 140 117 123 111 96 128 113 110 75 129 83 115 46 112Z"/>
    <path fill="#8ec9dc" d="M179 113 210 82 262 132 221 118 229 138 192 107Z"/>
    <path fill="#c4eaf0" d="M10 217Q50 172 113 168L225 141Q272 140 311 174V306H8Z"/>`
  const fir=`<path fill="#0d4541" d="M0-71 19-42 12-42 26-23 17-23 32-2 0 5-31-2-16-23-26-23-12-41-20-41Z"/>
    <path fill="#eeffff" d="M0-71 16-47 7-51 9-46 0-52-14-51ZM-11-34 11-37 21-26 4-31-2-28-20-25ZM-13-13 12-17 26-5 5-10-4-6-22-6Z"/>`
  const flakes=Array.from({length:35},(_,i)=>
    `<circle cx="${47+(i*71)%223}" cy="${19+(i*53)%228}" r="${i%3*.54+1}" fill="white"/>`).join('')
  return svg('0 0 320 328',`<defs>
    <clipPath id="christmas-dome"><circle cx="160" cy="148" r="139"/></clipPath>
    <linearGradient id="christmas-night" x2="0" y2="1"><stop stop-color="#031536"/><stop offset="1" stop-color="#13708c"/></linearGradient>
    <linearGradient id="christmas-sky" x2="0" y2="1"><stop stop-color="#3bb8ba" stop-opacity="0"/><stop offset="1" stop-color="#54ffac"/></linearGradient>
    </defs>
    <g clip-path="url(#christmas-dome)">
      <path fill="url(#christmas-night)" d="M0 0H320V320H0Z"/>
      <g class="christmas-aurora">
        <path fill="url(#christmas-sky)" d="M0-30H350V48Q261 55 190 81T0 43Z"/>
        <path fill="url(#christmas-sky)" d="M0-7Q75 24 148 4L310-19V70Q215 69 143 94T0 90Z"/>
      </g>
      ${hills}
      <g transform="translate(61 166) scale(.57)">${fir}</g>
      <g transform="translate(249 161) scale(.86)">${fir}</g>
      <g transform="translate(77 80) scale(1.38)">${brekka}</g>
      <path d="M4 211Q76 177 175 194T320 191V300H4Z" fill="#fff"/>
      <path fill="#9bd5e9" d="M140 188C269 214 58 208 48 269L232 282C155 236 334 218 140 188Z"/>
      <path stroke="white" stroke-width="3" fill="none" d="M74 257Q87 234 194 222M96 275Q116 244 198 227"/>
      <g transform="translate(59 224)">${fir}</g>
      <g transform="translate(261 229) scale(1.24)">${fir}</g>
      <g class="christmas-flakes">${flakes}</g>
      <g transform="translate(127 28) scale(1.5)">${starPaths()}</g>
      <path d="M50 101Q72 48 128 39M264 219Q279 196 280 178" fill="none" stroke="white" stroke-width="9" opacity=".5"/>
    </g>
    <circle cx="160" cy="148" r="139" fill="none" stroke="#eaffff" stroke-width="6"/>
    <path fill="#8a1b34" stroke="#142333" stroke-width="5" d="M62 262Q160 252 258 262L278 309Q160 328 42 309Z"/>
    <path fill="#ed3553" d="M64 264Q160 255 256 264L268 289Q160 302 51 289Z"/>
    <path fill="none" stroke="#ffc04a" stroke-width="6" d="M60 274Q160 263 260 274M50 305Q160 319 270 305"/>
    <path fill="#ffce58" stroke="#8a1b34" stroke-width="4" d="M160 316C102 284 142 259 160 282C177 259 220 284 160 316Z"/>`)
}

function action(id:string,label:string,outline:string) {
  return `<button class="action" data-act="${id}">${svg('0 0 32 32','<path d="'+outline+'" fill="none" stroke="currentColor" stroke-width="2.5"/>')}<span>${label}</span><i>${next}</i></button>`
}

export function christmasResult(score=0,bonus=0,motion=true) {
  const single=bonus%10===1 && bonus%100!==11
  const extra=tr(bonus===1?'bonus star':'bonus stars',single?'aukastjarna':'aukastjörnur')
  return `<section class="overlay story-result christmas-result${motionClass(motion)}">
    <div class="christmas-globe">${globe()}</div>
    <p>${christmasTitle()} · ${tr('4 lights','4 ljós')}</p>
    <h2>${tr('The valley glows!','Dalurinn ljómar!')}</h2>
    <div class="christmas-score">
      ${star()}<b>${score}</b> ${tr('points','stig')}
      ${bonus?star(cyan)+'<b>'+bonus+'</b> '+extra:''}
    </div>
    <nav class="menu">
      ${action('christmas-again',tr('Play again','Spila aftur'),'M5 6v8h8M5 14a11 11 0 1 1 2 9')}
      ${action('story-menu',tr('Chapters','Kaflar'),'M16 8Q9 3 3 6v19q6-3 13 2 7-5 13-2V6q-6-3-13 2v19')}
      ${action('home',tr('Main menu','Aðalvalmynd'),'M3 15 16 4l13 11M6 13v15h7v-9h6v9h7V13')}
    </nav>
  </section>`
}

function lights() {
  return svg('0 0 158 52',`<path d="M1 4Q79 20 157 4" stroke="#a7e2ea" stroke-width="2.5" fill="none"/>
    ${['#ff607a',gold,'#57efad',cyan].map((colour,i)=>`
      <g transform="translate(${20+39*i} ${i===1||i===2?13:8})">
        <path fill="#acc4cc" d="M-7-2H7V7H-7Z"/>
        <g class="christmas-light" style="--glass:${colour}">
          <path stroke="currentColor" stroke-width="2.5" d="M-6 6C-25 28 8 48 14 24Q16 14 6 6Z"/>
          <path fill="none" stroke="white" stroke-width="3.5" d="M-7 20Q-7 16-4 13"/>
          <path class="christmas-filament" fill="white" d="M0 10 3 18 10 20 3 23 0 31-3 23-9 20-3 18Z"/>
        </g>
      </g>`).join('')}`)
}

function write(node:HTMLElement,text:string) {
  if(node.textContent!==text)node.textContent=text
}

export function christmasAdvance(phase:'intro'|'finale',lineIndex:number,lineCount:number) {
  if(lineIndex+1<lineCount)return tr('Next','Áfram')
  return phase==='intro'?tr('Let’s go!','Af stað!'):tr('See the lights','Sjá ljósin')
}

export class ChristmasHud {
  private readonly root=document.createElement('div')
  private readonly ui
  private lastLine?:StoryLine
  private lastLit=-1
  private angle=Infinity
  private charge=-1

  constructor(private readonly ctx:FieldContext,advance:()=>void,private readonly confirm:()=>string) {
    const root=this.root
    root.className='story-hud christmas-hud'+motionClass(ctx.motion!==false)
    root.innerHTML=`
      <div class="christmas-route">
        <div data-lights role="img">${lights()}</div>
        <div><small></small><strong></strong></div>
      </div>
      <div class="story-compass" role="img">
        <span data-pointer>${svg('0 0 40 40','<path d="M20 3 36 33 20 26 4 33Z" fill="#fff" stroke="#081c30" stroke-width="3.4"/>')}</span>
      </div>
      <div class="christmas-stars" role="status" aria-atomic="true">${star(cyan)}<kbd></kbd><b></b><span></span><i></i></div>
      <div class="christmas-cheer" role="status">${star()}<strong></strong></div>
      <div class="story-voice">
        <div data-face></div>
        <div class="story-words" role="status" aria-atomic="true"><b data-name></b><span data-role></span><p data-words></p></div>
        <button data-act="christmas-advance"><kbd></kbd><span></span>${next}</button>
      </div>
      <div class="story-instruments">
        <div class="story-command"><kbd></kbd><b>${tr('Hold to drive','Haltu inni til að aka')}</b>${star()}</div>
        <div class="story-speed"><span data-reset></span><strong></strong> km/h</div>
      </div>`
    const el=(selector:string)=>root.querySelector<HTMLElement>(selector)!
    this.ui={
      lights:el('[data-lights]'),bulbs:[...root.querySelectorAll('.christmas-light')],
      place:el('.christmas-route strong'), distance:el('.christmas-route small'),
      compass:el('.story-compass'),pointer:el('[data-pointer]'), bonus:el('.christmas-stars b'),
      collect:el('.christmas-stars kbd'),
      boost:el('.christmas-stars i'),bonusLabel:el('.christmas-stars span'),cheer:el('.christmas-cheer strong'),
      face:el('[data-face]'),name:el('[data-name]'),role:el('[data-role]'),words:el('[data-words]'),
      confirm:el('button kbd'),next:el('button span'),throttle:el('.story-command kbd'),
      speed:el('.story-speed strong'),reset:el('[data-reset]'),
    }
    el('button').addEventListener('click',advance)
    ctx.hud.appendChild(root)
  }

  update(play:ChristmasDrive,speed:number) {
    const {ui,root}=this
    const {phase,lit}=play
    if(root.dataset.phase!==phase) {
      root.dataset.phase=phase
      this.lastLine=undefined
      if(phase==='game'||phase==='done')ui.face.replaceChildren()
    }
    // Each stop takes over the full play area, including its own prompt.
    if(phase==='game'||phase==='done')return
    if(lit!==this.lastLit) {
      this.lastLit=lit
      ui.bulbs.forEach((bulb,i)=>bulb.classList.toggle('lit',i<lit))
      ui.lights.setAttribute('aria-label',lit+' / 4 '+tr('lights on','ljós kveikt'))
    }
    // Let the just-lit farm take the whole shot before introducing the
    // helper at the next stop. The route resumes when steering does.
    const arrival=phase==='drive' && play.arrival>0 && lit>0
    if(root.hasAttribute('data-arrival')!==arrival)root.toggleAttribute('data-arrival',arrival)
    if(arrival) {
      write(ui.cheer,tr('Lights on!','Ljósin loga!'))
      write(ui.distance,christmasTitle())
      write(ui.place,christmasStops[lit-1].name)
      return
    }
    const line=play.line
    if(this.lastLine!==line) {
      this.lastLine=line
      const who=storyCast[line.speaker]
      ui.face.innerHTML=storyPortrait(line.speaker)+handset(hostCall('christmas',phase,play.lineIndex))
      ui.name.textContent=who.name
      ui.role.textContent=who.role
      ui.words.textContent=line.text
    }
    if(phase!=='drive') {
      write(ui.distance,christmasTitle())
      write(ui.place,phase==='intro'?'Brekka':'Sæból')
      write(ui.confirm,this.confirm())
      write(ui.next,christmasAdvance(phase,play.lineIndex,play.lineCount))
      return
    }
    if(root.hasAttribute('data-catch')!==play.canCollect)root.toggleAttribute('data-catch',play.canCollect)
    write(ui.cheer,'')
    write(ui.distance,Math.max(0,Math.round(play.distance))+' m')
    write(ui.place,play.stop.name)
    const degrees=Math.round(play.bearing*180/Math.PI)
    if(this.angle!==degrees) {
      this.angle=degrees
      ui.pointer.style.transform='rotate('+degrees+'deg)'
      ui.compass.setAttribute('aria-label',Math.abs(degrees)>155?tr('Turn around','Snúðu við'):
        degrees>15?tr('Right','Til hægri'):degrees< -15?tr('Left','Til vinstri'):tr('Ahead','Beint áfram'))
    }
    write(ui.bonus,String(play.bonus))
    if(play.canCollect)write(ui.collect,this.ctx.hint?.('item')??'V')
    write(ui.bonusLabel,play.canCollect?tr('Catch!','Grípa!'):
      play.boost>0?tr('Boost!','Nitró!'):tr('Bonus','Bónus'))
    const charge=Math.round(play.boost*100)
    if(this.charge!==charge) {
      this.charge=charge
      ui.boost.style.transform='scaleX('+charge/100+')'
      root.toggleAttribute('data-boost',charge>0)
    }
    write(ui.throttle,this.ctx.hint?.('throttle')??'W')
    write(ui.speed,(speed<-.05?'R ':'')+Math.round(Math.abs(speed)*3.6))
    write(ui.reset,(this.ctx.hint?.('reset')??'R')+'  '+tr('Back on track','Á rétta leið'))
  }

  dispose(){this.root.remove()}
}
