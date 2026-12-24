import type { FieldContext } from './field'
import { storyCast, type StorySpeaker } from './story-book'
import { storyPortrait } from './story-portraits'

// The little that stands on the glass of a quiet visit: whoever speaks, for as
// long as the voice lasts, and the one key to press.

export class VisitPlate {
  private readonly root=document.createElement('div')
  private who?:StorySpeaker
  private words=''
  constructor(parent:HTMLElement) {
    const {root}=this
    root.className='visit-plate'
    root.hidden=true
    root.setAttribute('role','status')
    root.setAttribute('aria-atomic','true')
    root.innerHTML='<i data-face></i><div><b data-name></b><p data-message></p></div>'
    parent.appendChild(root)
  }
  show(who:StorySpeaker,words:string) {
    const {root}=this
    if(this.who!==who) {
      this.who=who
      root.querySelector('[data-face]')!.innerHTML=storyPortrait(who)
      root.querySelector('[data-name]')!.textContent=storyCast[who].name
    }
    if(this.words!==words) {
      this.words=words
      const p=root.querySelector<HTMLElement>('[data-message]')!
      p.textContent=words
      // Two lines, or three for a long one: the plate ends before the key in the middle.
      p.style.maxWidth=Math.ceil(words.length>70?words.length*.27+4.5:words.length*.39+6)+'ch'
    }
    if(root.hidden)root.hidden=false
  }
  hide() {if(!this.root.hidden)this.root.hidden=true}
}

const patience=6
/** Whether the key is shown: from the start until it has been used, and again after six seconds without a hand. */
export class KeySign {
  shown=false
  /** Counts up whenever the sign should wobble once. */
  wobbles=0
  private learnt=false
  private idle=0
  frame(dt:number,open:boolean,act:boolean,learnt:boolean) {
    this.learnt||=learnt
    const before=this.idle
    if(act||learnt)this.idle=0
    else if(open)this.idle+=dt
    const late=this.idle>=patience, shown=open&&(!this.learnt||late)
    if(shown&&(!this.shown||Math.floor(this.idle/patience)>Math.floor(before/patience)))this.wobbles++
    this.shown=shown
  }
}

/** One key cap for each seat, low in the middle. */
export class VisitKey {
  readonly sign=new KeySign()
  private readonly root=document.createElement('div')
  private readonly caps:HTMLElement[]
  private wobbles=0
  constructor(parent:HTMLElement,private readonly ctx:FieldContext) {
    const {root}=this
    root.className='visit-key'
    root.hidden=true
    root.innerHTML='<kbd></kbd><kbd></kbd>'
    this.caps=[...root.querySelectorAll('kbd')]
    parent.appendChild(root)
  }
  frame(dt:number,open:boolean,act:boolean,learnt:boolean) {
    const {sign,root,caps,ctx}=this
    sign.frame(dt,open,act,learnt)
    if(root.hidden===sign.shown)root.hidden=!sign.shown
    if(!sign.shown)return
    const pair=!!ctx.pedals?.()
    for(const [i,cap] of caps.entries()) {
      const text=i&&!pair?'':ctx.hint?.('throttle',pair?i?'helper':'driver':undefined)??(i?'':'W')
      if(cap.textContent!==text)cap.textContent=text
      if(cap.hidden!==!text)cap.hidden=!text
    }
    if(this.wobbles===sign.wobbles)return
    this.wobbles=sign.wobbles
    root.style.animation='none'
    void root.offsetWidth
    root.style.animation=''
  }
}
