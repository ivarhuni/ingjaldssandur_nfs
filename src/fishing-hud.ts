import type { FieldContext } from './field'
import { skins } from './fishing-fish'
import { tripName } from './fishing-words'

// What stands on the glass while they fish: one small strip with the picture of
// the trip and a pip for every step. The key sign is the frame kit's.
const hex=(n:number)=>'#'+n.toString(16).padStart(6,'0')
function trout() {
  const s=skins.urridi
  return `<svg viewBox="0 0 98 60" aria-hidden="true" stroke-linejoin="round"><path d="M5 31C16 17 44 13 72 26L92 14Q87 30 92 46L72 35C46 47 18 45 5 31Z" fill="${hex(s.flank)}" stroke="#fff" stroke-width="3"/>
    <path d="M9 34Q40 50 70 34 40 41 9 34Z" fill="${hex(s.belly)}"/><path d="M12 25C24 17 46 16 70 27 46 22 26 22 12 25Z" fill="${hex(s.back)}"/>
    <path d="M44 16 56 9 60 21Z M40 44 48 53 52 43Z" fill="${hex(s.fin)}" stroke="#fff" stroke-width="2"/>
    <circle cx="17" cy="28" r="3.4" fill="#ffd76a"/><circle cx="16.6" cy="28" r="1.8" fill="#04101f"/></svg>`
}
export class FishingHud {
  readonly root=document.createElement('div')
  private readonly pips:readonly HTMLElement[]
  private now=-1
  constructor(ctx:FieldContext,steps:number) {
    const {root}=this
    root.className='story-hud angler'
    root.innerHTML=`<div class="angler-strip">${trout()}<div><b></b><span role="img">${'<i></i>'.repeat(steps)}</span></div></div>`
    root.querySelector('b')!.textContent=tripName()
    this.pips=[...root.querySelectorAll<HTMLElement>('i')]
    ctx.hud.appendChild(root)
  }
  /** So many steps are done. */
  done(steps:number) {
    if(steps===this.now)return
    this.now=steps
    for(const [i,pip] of this.pips.entries())pip.toggleAttribute('data-done',i<steps)
  }
  /** Out of the way while a film, the lens or the end has the picture. */
  show(on:boolean) { if(this.root.hidden===on)this.root.hidden=!on }
  dispose() { this.root.remove() }
}
