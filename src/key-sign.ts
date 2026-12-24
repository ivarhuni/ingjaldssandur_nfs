import type { FieldContext } from './field'

// One key of the device he holds, at the foot of the picture, with a small
// arrow for what it does. No words. It wobbles once when it comes and once more
// after every six seconds of waiting.

const arrow={
  up:'<svg aria-hidden="true" viewBox="0 0 40 28"><path d="M20 3 35 24 20 18 5 24Z"/></svg>',
  down:'<svg aria-hidden="true" viewBox="0 0 40 28"><path d="M20 25 35 4 20 10 5 4Z"/></svg>',
}
export type KeyArrow=keyof typeof arrow
const every=6

export class KeySign {
  private readonly root=document.createElement('div')
  private readonly cap
  private readonly above
  private key=''
  private look=''
  private clock=0
  private readonly motion
  constructor(ctx:Pick<FieldContext,'hud'|'motion'>) {
    this.motion=ctx.motion!==false
    this.root.className='key-sign'
    this.root.innerHTML='<i></i><kbd></kbd>'
    this.above=this.root.querySelector<HTMLElement>('i')!
    this.cap=this.root.querySelector<HTMLElement>('kbd')!
    ctx.hud.appendChild(this.root)
  }
  /** Once a frame: the key to show, or undefined for none. over is an arrow or a picture of its own. */
  update(dt:number,key:string|undefined,over:KeyArrow|`<svg${string}`='up') {
    const on=!!key,came=on&&!this.root.classList.contains('on')
    this.root.classList.toggle('on',on)
    if(!key)return
    if(key!==this.key) {
      this.key=this.cap.textContent=key
      this.cap.toggleAttribute('data-wide',key.length>2)
    }
    if(over!==this.look) {
      this.look=over
      this.above.innerHTML=over==='up'||over==='down'?arrow[over]:over
      this.above.toggleAttribute('data-picture',over!=='up'&&over!=='down')
    }
    this.clock=came?0:this.clock+dt
    if(came||this.clock>=every) {this.clock=0;this.wobble()}
  }
  private wobble() {
    if(this.motion)this.cap.animate?.([{rotate:'0deg'},{rotate:'-9deg'},{rotate:'8deg'},{rotate:'-4deg'},{rotate:'0deg'}],{duration:400,easing:'ease-in-out'})
  }
  dispose() {this.root.remove()}
}

/** When the driver needs to see which key makes it go: from the first second
    until it has rolled for two, and again after six seconds of standing. */
export class GoSign {
  private rolled=0
  private stood=0
  shown=true
  update(dt:number,speed:number,there=false) {
    if(there) {this.stood=0;return this.shown=false}
    const rolls=Math.abs(speed)>1
    if(this.shown) {
      if(rolls&&(this.rolled+=dt)>=2)this.shown=false
    } else {
      this.stood=rolls?0:this.stood+dt
      if(this.stood>=every) {this.shown=true;this.rolled=0}
    }
    if(rolls)this.stood=0
    return this.shown
  }
}
