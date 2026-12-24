import type { FieldContext } from './field'

// The button for crashing on purpose: a small picture in ink above the dial. It
// is held down, and it means it: 1.5 seconds, while a ring fills round it where
// it stands. Letting go empties the ring, and nothing has happened.

export const holdSeconds=1.5
/** A shorter press belongs to the mission: the shepherds' drone takes it as its own. */
export const tapSeconds=.28
export type HoldEvent='press'|'tap'|'alarm'|'sigh'|'crash'
/** The logic of it, apart from any picture. */
export class Hold {
  /** 0 calm, 1 crash. */
  full=0
  held=false
  private seconds=0
  /** After a crash, and at the start, the button has to come up once before it counts. */
  private armed=false
  private alarmed=false
  step(dt:number,down:boolean):HoldEvent|undefined {
    if(!down) {
      const was=this.held, {seconds,alarmed}=this
      this.held=false
      this.armed=true
      this.alarmed=false
      this.seconds=0
      this.full=Math.max(0,this.full-dt/.42)
      return was?alarmed?'sigh':seconds<=tapSeconds?'tap':undefined:undefined
    }
    if(!this.armed)return
    const first=!this.held
    this.held=true
    this.seconds+=dt
    // The ring starts to fill when it is no longer a tap.
    this.full=Math.min(1,Math.max(0,this.seconds-tapSeconds*.5)/(holdSeconds-tapSeconds*.5))
    if(this.seconds>=holdSeconds) {
      this.armed=this.held=this.alarmed=false
      this.seconds=0
      return 'crash'
    }
    if(!this.alarmed&&this.seconds>tapSeconds){this.alarmed=true;return 'alarm'}
    return first?'press':undefined
  }
  reset(){this.full=this.seconds=0;this.held=this.armed=this.alarmed=false}
}

/** Somebody under a parachute: that is what comes of it. White on ink, like every picture on the glass. */
const picture=`<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path fill="#fff" stroke="none" d="M7 30C7 15 18 6 32 6s25 9 25 24q-6.200-5-12.500 0-6.200-5-12.500 0-6.200-5-12.500 0-6.300-5-12.500 0Z"/>
  <path stroke-width="2.4" d="M8 31 30 45M20 32 31 44M44 32 33 44M56 31 34 45"/>
  <circle cx="32" cy="46" r="4.200" fill="#fff" stroke="none"/><path stroke-width="4" d="M32 50V55M25 46 32 52 39 46M28 61 32 55 36 61"/>
</svg>`

const round=2*Math.PI*45
export class HoldButton {
  readonly root=document.createElement('div')
  private readonly ring:SVGCircleElement
  private readonly key:HTMLElement
  private shown=''
  private label=''
  private left=''
  constructor(private readonly ctx:FieldContext) {
    this.root.className='crash-ui crash-button'
    this.root.setAttribute('aria-hidden','true')
    this.root.innerHTML=`<div class="crash-press"><svg class="crash-ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45"/><circle class="go" cx="50" cy="50" r="45" stroke-dasharray="${round}" stroke-dashoffset="${round}"/></svg>
      <b>${picture}</b></div><kbd></kbd>`
    this.ring=this.root.querySelector('.go')!
    this.key=this.root.querySelector('kbd')!
    ctx.hud.append(this.root)
  }
  update(full:number,held:boolean,ready:boolean) {
    const label=this.ctx.hint?.('handbrake')??'Space'
    if(label!==this.label){this.label=label;this.key.innerHTML=/^\s*</.test(label)?label:'';if(!this.key.innerHTML)this.key.textContent=label}
    const state=!ready?'off':held?'held':full>0?'sigh':'calm'
    if(state!==this.shown){this.shown=state;this.root.dataset.state=state}
    const left=(round*(1-(state==='held'||state==='sigh'?full:0))).toFixed(1)
    // Empty, even the round end of the stroke is gone.
    if(left!==this.left){this.left=left;this.ring.style.strokeDashoffset=left;this.ring.style.visibility=+left<round-.5?'':'hidden'}
  }
  dispose(){this.root.remove()}
}
