import type { FieldContext } from './field'

// The step strip of the submarine's missions: the picture of the mission and a
// pip for every step, those that are done filled. No words. It wears what the
// strip at the river wears (fishing.css).

export class SubStrip {
  private readonly root?:HTMLElement
  private readonly pips:readonly HTMLElement[]=[]
  private now=-1
  constructor(ctx:FieldContext,picture:string,steps:number) {
    if(typeof document==='undefined'||!ctx.hud)return
    const root=this.root=document.createElement('div')
    root.className='story-hud angler'
    root.innerHTML=`<div class="angler-strip"><svg viewBox="0 0 72 72" aria-hidden="true" style="border-radius:.8vh">${picture}</svg><span aria-hidden="true" style="margin:0">${'<i></i>'.repeat(steps)}</span></div>`
    this.pips=[...root.querySelectorAll<HTMLElement>('i')]
    root.hidden=true;ctx.hud.appendChild(root)
  }
  /** So many steps are done; and whether it is seen: a film and the end have the picture to themselves. */
  show(done:number,on:boolean) {
    const {root}=this;if(!root)return
    if(root.hidden===on)root.hidden=!on
    if(done===this.now)return
    this.now=done;this.pips.forEach((pip,i)=>pip.toggleAttribute('data-done',i<done))
  }
  dispose() {this.root?.remove()}
}
