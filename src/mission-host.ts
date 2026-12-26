import { GlassPlate, plateRest, readingSeconds } from './glass'
import type { StorySpeaker } from './story-book'
import { storyVoiceClips } from './story-voices'
import { tr } from './i18n'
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
export interface Speaker extends Line {
  readonly who:StorySpeaker
  /** The name stands over the words too, for somebody the family has not met yet. */
  readonly named?:boolean
}

export class MissionHost {
  private readonly table=new Map<string,Speaker>()
  private readonly queue:string[]=[]
  private readonly plate?:GlassPlate
  private said?:{id:string,left:number,age:number,secs:number}
  private rest=0
  /** Seconds since anybody has spoken. */
  silence=99
  /** The last line that was said, for whoever counts on it. */
  last?:string
  /** What the mission itself has to say at the photograph, in place of the neighbours' word. */
  readonly parting:string[]=[]

  constructor(layer:HTMLElement|undefined,private readonly ctx:FieldContext) {
    if(layer)this.plate=new GlassPlate(layer)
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
  hush() {this.queue.length=0;this.close();this.plate?.hide()}
  private close() {
    this.said=undefined
    this.rest=.25
  }
  private open(id:string) {
    const line=this.table.get(id)
    this.last=id
    if(!line) {this.ctx.say?.(id);return}
    const words=tr(line.en,line.is), clip=storyVoiceClips[id]?.duration
    this.said={id,age:0,left:0,secs:line.secs??clip??readingSeconds(words)}
    this.said.left=this.said.secs+plateRest
    // Whoever stands there is heard as he is; only a line that says so comes over the handset.
    this.ctx.say?.(id,!!line.radio)
    this.plate?.quiet()
    this.plate?.tell(line.who,words,{clip:id,secs:line.secs,radio:line.radio,named:line.named})
  }
  frame(dt:number) {
    this.plate?.frame(dt)
    const {said}=this
    this.silence=said?0:this.silence+dt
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
  dispose() {this.queue.length=0;this.plate?.dispose()}
}
