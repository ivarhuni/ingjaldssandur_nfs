import type { FieldContext } from './field'
import { tr } from './i18n'
import { backTitle } from './shelf/mast'
import { GlassPlate, GlassStrip, GoKey } from './glass'
import { hostCall } from './handset'
import { christmasStops, held, type ChristmasDrive } from './christmas-drive'

export const christmasTitle=()=>tr('Christmas Lights','Jólaljós')

const gold='#ffca48', cyan='#78eaff'
const motionClass=(motion:boolean)=>motion?' christmas-motion':''
const svg=(view:string,body:string)=>`<svg viewBox="${view}" aria-hidden="true" focusable="false" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`

function starPaths() {
  return `<path fill="${gold}" stroke="#142333" stroke-width="2" d="M22 1 28 14 43 17 32 27 35 42 22 35 9 42 12 27 1 17 16 14Z"/>
    <path fill="white" d="M22 9 25 18 35 19 27 24 28 31 22 27 15 31 17 24 10 19 19 18Z"/>`
}
const star=()=>svg('0 0 44 44',starPaths())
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

export function christmasResult(score=0,motion=true,menu=backTitle()) {
  return `<section class="overlay story-result christmas-result${motionClass(motion)}">
    <div class="christmas-globe">${globe()}</div>
    <p>${christmasTitle()} · ${tr('4 lights','4 ljós')}</p>
    <h2>${tr('The valley glows!','Dalurinn ljómar!')}</h2>
    <div class="christmas-score">
      ${star()}<b>${score}</b> ${tr('points','stig')}
    </div>
    <nav class="menu">
      ${action('christmas-again',tr('Play again','Spila aftur'),'M5 6v8h8M5 14a11 11 0 1 1 2 9')}
      ${action('story-menu',menu,'M16 8Q9 3 3 6v19q6-3 13 2 7-5 13-2V6q-6-3-13 2v19')}
      ${action('home',tr('Main menu','Aðalvalmynd'),'M3 15 16 4l13 11M6 13v15h7v-9h6v9h7V13')}
    </nav>
  </section>`
}

/** A bulb for every farm, in its own colour once it is lit. */
const bulbs=()=>['#ff607a',gold,'#57efad',cyan].map(colour=>svg('0 0 40 46',`<path fill="#acc4cc" d="M13 1H27V10H13Z"/>
  <path fill="${colour}" stroke="${colour}" stroke-width="2.5" d="M14 9C-5 31 28 51 34 27Q36 17 26 9Z"/>
  <path fill="white" d="M20 13 23 21 30 23 23 26 20 34 17 26 11 23 17 21Z"/>`))

// The strip: a bulb for every farm and the name of the next one. Whoever calls
// is seen while they call. The rest of the glass is the car's own.
export class ChristmasHud {
  private readonly root=document.createElement('div')
  private readonly strip
  private readonly plate
  private readonly key

  constructor(ctx:FieldContext) {
    const root=this.root
    root.className='christmas-hud'
    this.strip=new GlassStrip(root,{picture:star(),title:'Brekka',marks:bulbs()})
    this.plate=new GlassPlate(root)
    this.key=new GoKey(root,ctx)
    ctx.hud.appendChild(root)
  }

  update(play:ChristmasDrive,speed:number,throttle=0,dt=0) {
    const {root,strip,plate,key}=this
    const {phase,lit,line}=play
    // A call is heard at the start of a leg, then the road has the picture.
    const view=play.calling?'call':phase
    if(root.dataset.phase!==view)root.dataset.phase=view
    if(phase==='done')return
    strip.steps(lit)
    strip.title(phase==='intro'?'Brekka':play.arrival&&lit?christmasStops[lit-1].name:play.stop.name)
    // What was begun is heard to its end when they drive off.
    plate.frame(dt)
    if(view==='drive'||view==='game'||view==='finale')plate.quiet()
    else plate.tell(line.speaker,line.text,{clip:'host-christmas-'+(phase==='intro'?'':phase+'-')+(line.clip+1),radio:!!hostCall('christmas',phase,line.clip)})
    // At a house the held key lights the bulbs, on the road it drives.
    const game=phase==='game'
    key.frame(dt,(phase==='drive'||game)&&!(play.arrival>0),game?throttle>held:play.touched,game||Math.abs(speed)>1)
  }

  dispose(){this.root.remove()}
}
