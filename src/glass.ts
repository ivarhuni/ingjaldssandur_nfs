import type { FieldContext } from './field'
import { speakerColour } from './cutscene-ui'
import { handset } from './handset'
import { storyCast, type StorySpeaker } from './story-book'
import { storyPortrait } from './story-portraits'
import { storyVoiceClips } from './story-voices'

// The glass of every mission (direction.md, section 5), and the only drawing of
// each thing on it: the strip top left, whoever speaks bottom left, one key low
// in the middle. The dial is speedo.ts, the faces beside the pause mark are
// story-seats.ts. Four things at most, five while somebody speaks. The looks
// are in glass.css; a mission that wants another look is wrong.

const write=(node:HTMLElement,text:string)=>{if(node.textContent!==text)node.textContent=text}
const hide=(node:HTMLElement,hidden:boolean)=>{if(node.hidden!==hidden)node.hidden=hidden}
const mark=(node:HTMLElement,name:string,on:boolean)=>{if(node.hasAttribute(name)!==on)node.toggleAttribute(name,on)}

/** At most three words and one short row: a longer name is not cut short, it stays away, and the picture speaks. */
export const stripTitle=(title='')=>{
  const text=title.trim()
  return text.split(/\s+/).length<=3&&text.length<=20?text:''
}
/** More things than this are one bar that fills, and so is a single long way. */
export const mostPips=5

export interface StripLook {
  /** A whole <svg>, or what stands inside one of 72 by 72 as on a mission's card. */
  readonly picture:string
  readonly title?:string
  /** How many steps, or things to find. */
  readonly steps?:number
  /** In place of the plain pips: a picture for each of them, grey until it is done. Five at most. */
  readonly marks?:readonly string[]
}
/** The mission's picture, its name in three words at most, and a pip for every step. Never a sentence. */
export class GlassStrip {
  readonly root=document.createElement('div')
  private readonly drawing:HTMLElement
  private readonly name:HTMLElement
  private readonly row:HTMLElement
  private marks?:readonly string[]
  private total=-1
  private state=''
  private drawn=''
  constructor(parent:{appendChild(node:HTMLElement):unknown},{picture,title,steps=0,marks}:StripLook) {
    const {root}=this
    root.className='glass-strip'
    root.setAttribute('role','status')
    root.innerHTML='<i class="glass-picture" aria-hidden="true"></i><div><b></b><span class="glass-pips" role="img"></span></div>'
    this.drawing=root.querySelector<HTMLElement>('.glass-picture')!
    this.name=root.querySelector<HTMLElement>('b')!
    this.row=root.querySelector<HTMLElement>('.glass-pips')!
    this.marks=marks
    this.picture(picture)
    this.title(title)
    this.steps(0,marks?.length??steps)
    parent.appendChild(root)
  }
  picture(art:string) {
    if(art===this.drawn)return
    this.drawn=art
    this.drawing.innerHTML=art.trimStart().startsWith('<svg')?art:'<svg viewBox="0 0 72 72">'+art+'</svg>'
  }
  title(title?:string) {
    const text=stripTitle(title)
    write(this.name,text)
    hide(this.name,!text)
  }
  /** done of total are filled, the next one is white. part: how much of that next one, for a lap or a long stretch. */
  steps(done:number,total=this.marks?.length??this.total,part=0) {
    const {row}=this
    const share=Math.round(20*Math.max(0,Math.min(1,part)))/20, state=[done,total,share].join()
    if(state===this.state)return
    this.state=state
    const one=total===1||total>mostPips
    if(total!==this.total) {
      this.total=total
      row.innerHTML=one?'<i class="glass-bar"></i>':Array.from({length:Math.max(0,total)},(_,i)=>this.marks?.[i]?'<i class="glass-mark">'+this.marks[i]+'</i>':'<i></i>').join('')
      hide(row,!total)
    }
    row.setAttribute('aria-label',Math.min(done,total)+' / '+total)
    const pips=row.children as unknown as ArrayLike<HTMLElement>
    if(one)pips[0]?.style.setProperty('--part',String(Math.min(1,(done+share)/total)))
    else for(let i=0;i<pips.length;i++) {
      mark(pips[i],'data-done',i<done)
      mark(pips[i],'data-now',i===done)
      pips[i].style.setProperty('--part',i===done?String(share):'0')
    }
  }
  show(on:boolean) {hide(this.root,!on)}
  dispose() {this.root.remove()}
}

/** Seconds a plate stands after the voice. */
export const plateRest=.5
/** The most a line may have while somebody plays: eight words. */
export const plateMost={words:8,signs:48} as const
/** Letters on one row. What is longer has two alike, so that no half of the plate is empty. */
export const plateRow=(words:string)=>words.length<=32?words.length+2:Math.max(24,Math.ceil(words.length/2)+5)

export interface PlateLook {
  /** He calls from somewhere else: the set is in his hand. */
  readonly radio?:boolean
  /** The name over the words, for somebody the family has not met yet. */
  readonly named?:boolean
}
/** Seconds it takes to read a line aloud, for one that nobody has recorded. */
export const readingSeconds=(words:string)=>Math.max(1.4,Math.min(6.5,.9+words.length*.062))
/** Seconds a line is on the glass: as long as its recording, or as long as it takes to read it, and a moment more. */
export const plateSeconds=(words:string,clip?:string,reading?:number)=>((clip&&storyVoiceClips[clip]?.duration)||(reading??readingSeconds(words)))+plateRest

/** What stands on the plate, and which recording says it. */
export interface Told extends PlateLook {
  readonly clip?:string
  /** Seconds it stands while nobody has recorded it. */
  readonly secs?:number
}
/** Whoever speaks: the face and one line, for as long as the voice lasts, whatever else goes on meanwhile. */
export class GlassPlate {
  readonly root=document.createElement('div')
  private readonly face:HTMLElement
  private readonly name:HTMLElement
  private readonly words:HTMLElement
  private seen=''
  private asked=''
  /** Seconds until it leaves. */
  private left=0
  constructor(parent:{appendChild(node:HTMLElement):unknown}) {
    const {root}=this
    root.className='glass-plate'
    root.hidden=true
    root.setAttribute('role','status')
    root.setAttribute('aria-atomic','true')
    root.innerHTML='<i data-face></i><p><b></b><span></span></p>'
    this.face=root.querySelector<HTMLElement>('[data-face]')!
    this.name=root.querySelector<HTMLElement>('b')!
    this.words=root.querySelector<HTMLElement>('span')!
    parent.appendChild(root)
  }
  get showing() {return this.left>0}
  /** Once a frame while the line is meant, or once: its clock starts when it is another than before. */
  tell(who:StorySpeaker,words:string,{clip,secs,...look}:Told={}) {
    const asked=clip??words
    if(asked!==this.asked) {this.asked=asked;this.left=plateSeconds(words,clip,secs)}
    if(this.left>0)this.show(who,words,look)
  }
  /** Nobody has anything to say now. What was begun is still heard out, and the same line later is a new one. */
  quiet() {this.asked=''}
  /** resting: the game is paused, so the line waits out of sight. */
  frame(dt:number,resting=false) {
    if(!this.left)return
    hide(this.root,resting)
    if(!resting&&(this.left-=dt)<=1e-6)this.hide()
  }
  /** For the story, which has a clock of its own. */
  show(who:StorySpeaker,words:string,{radio=false,named=false}:PlateLook={}) {
    const {root}=this, seen=[who,radio,named,words].join('|')
    if(seen!==this.seen) {
      this.seen=seen
      this.face.innerHTML='<span>'+storyPortrait(who)+'</span>'+handset(radio)
      this.name.textContent=named?storyCast[who].name:''
      hide(this.name,!named)
      this.words.textContent=words
      root.style.setProperty('--row',String(plateRow(words)))
      root.style.setProperty('--who',speakerColour[who])
    }
    hide(root,false)
  }
  hide() {this.left=0;hide(this.root,true)}
  dispose() {this.root.remove()}
}

/** The hand that shows what to do with the key, when nobody has for a while. */
const hand='<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M24 58q-9-8-14-20q-1-5 4-5l8 7V13q0-5 5-5t5 5v16q6-3 9 1q6-2 8 3q6-1 7 5v8q0 8-5 13Z"/></svg>'
/** The one drawing of a key, for whoever writes his own markup: the grid of a race. */
export const keyMarkup=(more='',cap='')=>'<div class="glass-key" data-press="hold" aria-hidden="true" hidden '+more+'><i></i><kbd '+cap+'></kbd>'+hand+'</div>'

export interface KeyLook {
  /** Held down, or tapped: the cap shows it once when it comes and again every six seconds. */
  readonly press?:'hold'|'tap'
  /** Nobody has pressed it for a while: a hand comes and shows it. */
  readonly hand?:boolean
  /** A picture above the cap, for a key that means something else than go: an <svg>. */
  readonly over?:string
}
/** One white cap low in the middle. Two people have one each, left and right of it. */
export class GlassKey {
  readonly root:HTMLElement
  private readonly cap:HTMLElement
  private readonly above:HTMLElement
  private drawn=''
  constructor(parent:{appendChild(node:HTMLElement):unknown}) {
    const box=document.createElement('div')
    box.innerHTML=keyMarkup()
    this.root=box.firstElementChild as HTMLElement
    this.cap=this.root.querySelector<HTMLElement>('kbd')!
    this.above=this.root.querySelector<HTMLElement>('i')!
    parent.appendChild(this.root)
  }
  get showing() {return !this.root.hidden}
  /** Once a frame. key: what is written on it, or nothing for no key. seat: whose it is when two play. */
  show(key:string|undefined,{press='hold',hand:helps=false,over=''}:KeyLook={},seat?:'driver'|'helper') {
    const {root,cap,above}=this
    if(!key) {hide(root,true);return}
    write(cap,key)
    mark(cap,'data-wide',key.length>2)
    if(over!==this.drawn) {this.drawn=over;above.innerHTML=over}
    if(root.dataset.press!==press)root.dataset.press=press
    if(root.dataset.seat!==seat) {if(seat)root.dataset.seat=seat;else delete root.dataset.seat}
    mark(root,'data-hand',helps)
    hide(root,false)
  }
  dispose() {this.root.remove()}
}

/** Seconds without a hand on it until a key is shown again. */
export const patience=6
/** When a key is shown: from the first second until it has done its work once, and again after six seconds of nothing. */
export class KeySign {
  shown=false
  private learnt=false
  private idle=0
  /** It has been waited for: time for the hand. */
  get late() {return this.idle>=patience}
  /** open: there is something to press for. act: somebody does. learnt: it has worked. */
  frame(dt:number,open:boolean,act:boolean,learnt:boolean) {
    this.learnt||=learnt
    if(act)this.idle=0
    else if(open)this.idle+=dt
    return this.shown=open&&(!this.learnt||this.late)
  }
}
/** The same for the key that makes it go: known once it has rolled for two seconds under his own hand.
    What the game drives by itself teaches nobody, and the key stays there with the hand. */
export class GoSign {
  private readonly sign=new KeySign()
  private rolled=0
  get shown() {return this.sign.shown}
  get late() {return this.sign.late}
  /** hand: somebody touches a key or a stick himself. rolls: it moves. */
  frame(dt:number,open:boolean,hand:boolean,rolls:boolean) {
    const {sign}=this
    if(open&&hand&&rolls)this.rolled+=dt
    return sign.frame(dt,open,hand,this.rolled>=2||hand&&sign.late)
  }
}

/** The key that makes it go, for whoever drives a road. */
export class GoKey {
  private readonly sign=new GoSign()
  private readonly key:GlassKey
  constructor(parent:{appendChild(node:HTMLElement):unknown},private readonly ctx:Pick<FieldContext,'hint'|'second'>) {this.key=new GlassKey(parent)}
  /** open: there is a road to drive. hand: he touches a key himself. rolls: it moves. */
  frame(dt:number,open:boolean,hand:boolean,rolls:boolean) {
    const {sign,key,ctx}=this
    key.show(sign.frame(dt,open,hand,rolls)?ctx.hint?.('throttle')??'W':undefined,{hand:sign.late},ctx.second?.()?'driver':undefined)
  }
  dispose() {this.key.dispose()}
}
/** What the second of two does beside the one who drives, with a picture of it above the cap. */
export class MateKey {
  private readonly sign=new KeySign()
  private readonly key:GlassKey
  constructor(parent:{appendChild(node:HTMLElement):unknown},private readonly ctx:Pick<FieldContext,'hint'|'second'>,private readonly over:string) {this.key=new GlassKey(parent)}
  frame(dt:number,open:boolean,pressed:boolean) {
    const {sign,key,ctx,over}=this
    key.show(sign.frame(dt,open&&!!ctx.second?.(),pressed,pressed)?ctx.hint?.('item','helper'):undefined,{press:'tap',hand:sign.late,over},'helper')
  }
  dispose() {this.key.dispose()}
}
type Seat='driver'|'helper'
/** One cap in the middle for one, and one each, left and right of it, for two who do the same work. */
export class SeatKeys {
  private readonly keys:readonly [GlassKey,GlassKey]
  constructor(parent:{appendChild(node:HTMLElement):unknown},private readonly ctx:Pick<FieldContext,'hint'|'pedals'>) {this.keys=[new GlassKey(parent),new GlassKey(parent)]}
  /** who: only this one of the two has something to do. */
  show(on:boolean,look?:KeyLook,who?:Seat,label:(seat?:Seat)=>string|undefined=seat=>this.ctx.hint?.('throttle',seat)??(seat==='helper'?undefined:'W')) {
    const {keys:[one,two],ctx}=this, pair=!!ctx.pedals?.(), first=pair?'driver':undefined
    one.show(on&&who!=='helper'?label(first):undefined,look,first)
    two.show(on&&pair&&who!=='driver'?label('helper'):undefined,look,'helper')
  }
  dispose() {for(const key of this.keys)key.dispose()}
}
/** The same work for both: a cap each when two play. */
export class PairKey {
  readonly sign=new KeySign()
  private readonly keys:SeatKeys
  constructor(parent:{appendChild(node:HTMLElement):unknown},ctx:Pick<FieldContext,'hint'|'pedals'>) {this.keys=new SeatKeys(parent,ctx)}
  frame(dt:number,open:boolean,act:boolean,learnt:boolean) {
    const {sign,keys}=this
    keys.show(sign.frame(dt,open,act,learnt),{hand:sign.late})
  }
  dispose() {this.keys.dispose()}
}
