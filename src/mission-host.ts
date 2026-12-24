import { clamp } from './cutscene'
import { storyPortrait } from './story-portraits'
import { storyCast, type StorySpeaker } from './story-book'
import { storyVoiceClips } from './story-voices'
import { tr } from './i18n'
import { speakerColour } from './cutscene-ui'
import type { FieldContext } from './field'

// Whoever speaks to the two heroes. One line at a time, never over another,
// never in the way of play: the face, the name, the words, and the voice when
// its recording is there. Without one the words stand as long as it takes to
// read them aloud.

export interface Line {
  readonly is:string
  readonly en:string
  /** Over the handset: the face comes with a crackle and a set in its hand. */
  readonly radio?:boolean
  /** Seconds it stands, when nobody has recorded it yet. */
  readonly secs?:number
}
export interface Speaker extends Line {readonly who:StorySpeaker}

export class MissionHost {
  private readonly table=new Map<string,Speaker>()
  private readonly queue:string[]=[]
  private readonly box?:HTMLElement
  private readonly parts?:{face:HTMLElement,name:HTMLElement,words:HTMLElement}
  private said?:{id:string,left:number,age:number,secs:number}
  private rest=0
  private who=''
  /** The last line that was said, for whoever counts on it. */
  last?:string

  constructor(layer:HTMLElement|undefined,private readonly ctx:FieldContext) {
    if(!layer)return
    const box=this.box=document.createElement('div')
    box.className='kit-host'
    box.hidden=true
    box.setAttribute('role','status')
    box.innerHTML='<i class="kit-face"></i><p><b></b><span></span></p><i class="kit-wave" aria-hidden="true"><u></u><u></u><u></u><u></u></i>'
    this.parts={face:box.querySelector('.kit-face')!,name:box.querySelector('b')!,words:box.querySelector('span')!}
    layer.append(box)
  }
  words(lines:Readonly<Record<string,Speaker>>) {for(const [id,line] of Object.entries(lines))this.table.set(id,line)}
  get busy() {return !!this.said||this.queue.length>0}
  get speaking() {return this.said?.id}

  say(id:string,now=false) {
    if(this.said?.id===id||this.queue.includes(id))return
    if(now)this.queue.unshift(id)
    else this.queue.push(id)
    // A place in the row is not worth much after three others.
    if(this.queue.length>3)this.queue.splice(1,1)
  }
  hush() {this.queue.length=0;this.close()}
  private close() {
    this.said=undefined
    this.rest=.25
    this.box?.setAttribute('data-gone','')
  }
  private open(id:string) {
    const line=this.table.get(id)
    this.last=id
    if(!line) {this.ctx.say?.(id);return}
    const words=tr(line.en,line.is), clip=storyVoiceClips[id]?.duration
    this.said={id,age:0,left:0,secs:line.secs??clip??clamp(.9+words.length*.062,1.4,6.5)}
    this.said.left=this.said.secs+.35
    // Whoever stands there is heard as he is; only a line that says so comes over the handset.
    this.ctx.say?.(id,!!line.radio)
    const {box,parts}=this
    if(!box||!parts)return
    if(this.who!==line.who) {
      this.who=line.who
      parts.face.innerHTML=storyPortrait(line.who)
      parts.name.textContent=storyCast[line.who].name
      box.style.setProperty('--who',speakerColour[line.who])
    }
    parts.words.textContent=words
    box.toggleAttribute('data-radio',!!line.radio)
    box.hidden=false
    box.removeAttribute('data-gone')
    // The box comes in anew for every speaker's line.
    box.style.animation='none'
    void box.offsetWidth
    box.style.animation=''
  }
  frame(dt:number) {
    const {said}=this
    if(said) {
      said.age+=dt
      said.left-=dt
      if(said.left<=0)this.close()
      return
    }
    this.rest-=dt
    if(this.rest>0)return
    const id=this.queue.shift()
    if(id)this.open(id)
  }
  dispose() {this.queue.length=0;this.box?.remove()}
}
