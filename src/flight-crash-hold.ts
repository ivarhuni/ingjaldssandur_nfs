import type { FieldContext } from './field'

// The big red button. It is held down to crash, and it means it: 1.2 seconds,
// while a ring fills round it in its corner. Letting go empties the ring, and
// nothing has happened.

export const holdSeconds=1.2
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

export const sheepSkull=`<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 19C10 9 1 17 4 28c2 8 12 9 13 2 .6-4-4-5-5-2M43 19c11-10 20-2 17 9-2 8-12 9-13 2-.6-4 4-5 5-2" stroke="#7a4b20" stroke-width="7.5"/>
    <path d="M21 19C10 9 1 17 4 28c2 8 12 9 13 2 .6-4-4-5-5-2M43 19c11-10 20-2 17 9-2 8-12 9-13 2-.6-4 4-5 5-2" stroke="#f1c27a" stroke-width="4.2"/>
    <path fill="#fffdf4" stroke="#1b2430" stroke-width="2.6" d="M32 12c10 0 16 6 15 15-.5 6-4 8-5 14-.8 6-1 14-10 14s-9.200-8-10-14c-1-6-4.500-8-5-14-1-9 5-15 15-15Z"/>
    <path fill="#1b2430" d="M20.500 27c0-4 3-5 5.500-4.500s4.500 3 4 6-3 5-5.500 4.500-4-2.500-4-6ZM43.500 27c0-4-3-5-5.500-4.500s-4.500 3-4 6 3 5 5.500 4.500 4-2.500 4-6Z"/>
    <path fill="#fff" d="M23.200 26.200a1.500 1.500 0 1 0 3 0 1.500 1.500 0 0 0-3 0ZM37.800 26.200a1.500 1.500 0 1 0 3 0 1.500 1.500 0 0 0-3 0Z"/>
    <path d="M29.500 41.500 31 38M34.500 41.500 33 38" stroke="#1b2430" stroke-width="2.4"/>
    <path fill="#ff8fa5" stroke="#1b2430" stroke-width="2" d="M29 50.500h6.500V55c0 5-6.500 5-6.500 0Z"/>
    <path d="M25 49.500q7 3.500 14 0" stroke="#1b2430" stroke-width="2.4"/>
    <path fill="#fff" stroke="#c8d2da" stroke-width="1.400" d="M25 13c0-4 4-5 6-3 2-4 8-2 7 2 3 1 2 5-1 5H27c-3 0-4-3-2-4Z"/>
  </g></svg>`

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
      <b>${sheepSkull}</b></div><kbd></kbd>`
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
