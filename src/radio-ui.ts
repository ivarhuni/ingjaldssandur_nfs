import { tr } from './i18n'
import { radioPlaceColour, radioPlaces, type RadioItem } from './radio-items'
import { storyPortrait } from './story-portraits'

// Útvarp Sandur on screen while it speaks: Mummi Sigurvins's face in a big
// radio card, the dial on 62,4, a meter that dances with his voice, and one
// picture that says what the news is about, for a child who cannot read. The
// words are the caption under it, for whoever drives with the child.
export type RadioMode='tune'|'talk'|'dead'|'storm'
export interface RadioShow { readonly mode:RadioMode, readonly item?:RadioItem }

const svg=(inside:string)=>`<svg viewBox="0 0 64 64" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${inside}</svg>`
const guitar=svg(`<path d="M44 8l12 12-4 4-4-1-14 14" fill="none" stroke="#5b3417" stroke-width="5"/>
  <path d="M30 30c-6-6-17-4-20 4-2 6 2 9 1 13-1 5 4 10 9 8 4-1 7 3 13 1 8-3 10-14 3-20-3-3-3-3-6-6Z" fill="#ff9b2e" stroke="#5b3417" stroke-width="3"/>
  <circle cx="25" cy="40" r="5" fill="#5b3417"/><path d="M50 10l4 4" stroke="#fff3c4" stroke-width="3"/>`)
const flag=svg(`<path d="M14 58V7" stroke="#20313f" stroke-width="5"/>
  <path d="M16 9h40v26H16Z" fill="#fff" stroke="#20313f" stroke-width="3"/>
  <path d="M16 9h10v8.6H16ZM36 9h10v8.6H36ZM26 17.6h10v8.7H26ZM46 17.6h10v8.7H46ZM16 26.3h10V35H16ZM36 26.3h10V35H36Z" fill="#20313f"/>`)
const swirl=svg(`<path d="M8 22c14-9 34-9 40 0 4 7-6 12-12 7" fill="none" stroke="#7fd8ff" stroke-width="5"/>
  <path d="M6 36c18-5 36-3 44 4" fill="none" stroke="#bdeeff" stroke-width="4"/>
  <path d="M41 44l9 0 2 6c0 4-13 4-13 0Z" fill="#ffd24a" stroke="#5b3a0c" stroke-width="2.5"/>
  <circle cx="45.5" cy="53" r="2.6" fill="#5b3a0c"/>
  <text x="17" y="56" font-size="20" font-weight="900" fill="#ffffff" stroke="#173149" stroke-width="1.6" paint-order="stroke">?</text>`)
const house=(colour:string)=>svg(`<path d="M8 30 32 10l24 20" fill="none" stroke="${colour}" stroke-width="5"/>
  <path d="M14 28h36v26H14Z" fill="#fffdf4" stroke="#17394c" stroke-width="3"/>
  <path d="M27 38h10v16H27Z" fill="#17394c"/><path d="M18 34h6v6h-6ZM40 34h6v6h-6Z" fill="${colour}"/>
  <path d="M8 30 32 10l24 20" fill="none" stroke="${colour}" stroke-width="2" opacity=".5" transform="translate(0 -4)"/>`)
const sun=svg(`<circle cx="32" cy="32" r="12" fill="#ffd23c" stroke="#e48a12" stroke-width="3"/>
  ${[0,45,90,135,180,225,270,315].map(a=>`<path d="M32 6v9" stroke="#ffb51e" stroke-width="5" transform="rotate(${a} 32 32)"/>`).join('')}`)
const fog=svg(`<circle cx="40" cy="22" r="10" fill="#ffe27a"/>${[30,40,50].map((y,i)=>`<path d="M${8+i*4} ${y}h${48-i*6}" stroke="#d8e7f2" stroke-width="6"/>`).join('')}`)
const snow=svg(`${[0,60,120].map(a=>`<path d="M32 8v48M24 14l8 6 8-6M24 50l8-6 8 6" fill="none" stroke="#d9c8ff" stroke-width="4" transform="rotate(${a} 32 32)"/>`).join('')}`)
const storm=svg(`<path d="M14 36c-7 0-9-10-2-13 0-9 12-12 17-6 4-7 18-6 19 4 8 0 9 15 0 15Z" fill="#7a8796" stroke="#2c3a48" stroke-width="3"/>
  ${[18,30,42].map(x=>`<path d="M${x} 44l-3 7M${x+4} 46l-3 7" stroke="#eef6ff" stroke-width="3"/>`).join('')}`)
const aurora=svg(`<path d="M4 40c10-20 18-26 28-14s18 8 28-14" fill="none" stroke="#5dffb0" stroke-width="6" opacity=".9"/>
  <path d="M4 48c10-14 20-18 28-8s18 4 28-10" fill="none" stroke="#ff6fc8" stroke-width="4" opacity=".8"/>
  ${[[12,12],[50,40],[30,8]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2" fill="#fff"/>`).join('')}`)
const notes=svg(`${[[12,38],[28,28],[44,34]].map(([x,y])=>`<path d="M${x+6} ${y}v-14l8-2" fill="none" stroke="#e8fbff" stroke-width="3"/><circle cx="${x+3}" cy="${y}" r="4" fill="#e8fbff"/>`).join('')}`)
const antenna=svg(`<path d="M14 54h36V30H14Z" fill="#33485c" stroke="#16222e" stroke-width="3"/><circle cx="24" cy="42" r="5" fill="#8aa2b8"/>
  <path d="M38 38h8M38 44h8" stroke="#8aa2b8" stroke-width="3"/><path d="M30 30 22 8M30 30l10-12 4 6" fill="none" stroke="#16222e" stroke-width="3"/>`)

/** The picture that tells a child what the news is about. */
export function radioPicture(show:RadioShow) {
  if(show.mode==='dead')return notes
  if(show.mode==='storm')return antenna
  const item=show.item
  if(!item||show.mode==='tune'||item.kind==='ident')return guitar
  if(item.kind==='ad')return house(radioPlaceColour[radioPlaces[item.n-1]])
  if(item.kind==='race')return flag
  if(item.kind==='ghost')return swirl
  return item.n===9?storm:item.n===10?aurora:item.n===8?snow:item.n===6||item.n===7?fog:sun
}

export class RadioCard {
  readonly root:HTMLElement
  private readonly bars:HTMLElement[]
  private readonly badge:HTMLElement
  private readonly words:HTMLElement
  private shown?:RadioShow
  constructor(parent:HTMLElement) {
    const root=this.root=document.createElement('div')
    root.className='valley-radio'
    root.setAttribute('aria-live','polite')
    root.innerHTML=`<div class="vr-set">
        <div class="vr-face">${storyPortrait('sigurvins')}<i class="vr-static"></i></div>
        <div class="vr-badge"></div>
        <div class="vr-meter" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
        <div class="vr-dial" aria-hidden="true"><b>FM</b><span><i></i></span><svg class="vr-wave" viewBox="0 0 24 24"><path d="M3 8q4.5-5 9 0t9 0M3 16q4.5-5 9 0t9 0" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg></div>
      </div>
      <p class="vr-caption"><b>Útvarp Sandur · Mummi Sigurvins</b><span></span></p>`
    this.bars=[...root.querySelectorAll<HTMLElement>('.vr-meter i')]
    this.badge=root.querySelector('.vr-badge')!
    this.words=root.querySelector('.vr-caption span')!
    parent.appendChild(root)
  }
  show(show?:RadioShow) {
    const root=this.root
    root.classList.toggle('on',!!show)
    if(!show||(show.mode===this.shown?.mode&&show.item===this.shown?.item))return
    this.shown=show
    root.dataset.mode=show.mode
    root.dataset.kind=show.item?.kind??''
    this.badge.innerHTML=radioPicture(show)
    const words=show.mode==='storm'?tr('Radio Sandur is off the air in the storm.','Útvarp Sandur dettur út í óveðrinu.'):
      show.mode==='dead'?'…':show.item?.text??''
    this.words.textContent=words
    this.words.parentElement!.hidden=!words
  }
  /** 0 to 1 while he speaks. */
  meter(level:number,t:number) {
    this.bars.forEach((bar,i)=>{
      const wave=level?.25+.75*level*Math.abs(Math.sin(t*(7.3+i*2.1)+i*1.7)*Math.sin(t*3.1+i)):.08
      bar.style.setProperty('--level',wave.toFixed(2))
    })
  }
  dispose() { this.root.remove() }
}
