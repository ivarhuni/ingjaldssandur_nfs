import './kassabill.css'
import type { FieldContext } from '../../field'
import { SeatKeys } from '../../glass'

// What this mission has of its own on the glass: when the one key is asked
// for, and the three figures of the start. The strip is the kit's.

export class Hud {
  readonly root=document.createElement('div')
  private readonly figure=document.createElement('div')
  private readonly key:SeatKeys
  private asked=false
  private late=false
  private who?:'driver'
  constructor(ctx:Pick<FieldContext,'hud'|'hint'|'pedals'>) {
    const {root,figure}=this
    root.className='kassabill'
    figure.className='kb-count'
    figure.hidden=true
    root.append(figure)
    this.key=new SeatKeys(root,ctx)
    ctx.hud.append(root)
  }
  /** Once a frame, after everything that may have asked for the key. */
  update() {
    this.key.show(this.asked,{hand:this.late},this.who)
    this.asked=false
  }
  /** The one key is asked for in this frame. late: it has been waited for, and a hand shows it. who: only the first of two can. */
  hint(late=false,who?:'driver') {this.asked=true;this.late=late;this.who=who}
  get asks() {return this.asked}
  count(text:string) {
    const {figure}=this
    if(figure.hidden===!!text)figure.hidden=!text
    if(figure.textContent===text)return
    figure.textContent=text
    figure.classList.remove('kb-in')
    void figure.offsetWidth
    figure.classList.add('kb-in')
  }
  dispose() {this.root.remove()}
}
