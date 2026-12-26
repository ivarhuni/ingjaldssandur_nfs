import { GlassPlate } from './glass'
import type { StorySpeaker } from './story-book'
import { storyVoiceClips } from './story-voices'
import { tr } from './i18n'

/** What the story says into a mission, between two of them or beside a lever, in English. The Icelandic is
 * the recording's own text, so the two can never differ. A line that already stands on the glass by its own
 * means (a film, the search for tracks, the plough, the last race) has no row here. */
export const plateWords:Readonly<Record<string,string>>={
  's01-end-1':'That is one light! Look, Aron!',
  's01-mid-2':'The sheep are home. Now you may switch it on!',
  'utkall-done':'All done, over!',
  'utkall-answer-gudni':'Loud and clear!',
  'utkall-answer-betty':'Loud and clear!',
  's02-mid-2':'One bell is missing. Where can it be?',
  's03-mid-3':'Who has been nibbling at my turnips?',
  's05-mid-1':'Kubb in the break! Aron Máni throws first.',
  's05-mid-2':'Logi honks twice. That means: you are not half bad, Aron!',
  's06-mid-6':'I can see one light in the fog on Háls. A ghost with one eye?',
  's08-mid-1':'At Hraun we drive even when it snows. Dare you?',
  's09-mid-5':'Everybody to Samkomuhúsið! The big switch is waiting.',
  's10-mid-1':'The last light! Now the car is wide awake.',
}

/** Name, face and text of whoever speaks over the handset in the story, for as long as the line is heard.
 * With the sound off it stands just as long. It hangs over the field, the race and the map alike. */
export class SagaPlate {
  private plate?:GlassPlate
  constructor(private readonly host:()=>HTMLElement|undefined) {}
  get showing() {return !!this.plate?.showing}
  open(id:string,radio=true) {
    const clip=storyVoiceClips[id],host=this.host()
    if(!clip||!plateWords[id]||!host)return
    this.clear()
    this.plate=new GlassPlate(host)
    this.plate.tell(clip.speaker as StorySpeaker,tr(plateWords[id],clip.text),{clip:id,radio,named:true})
  }
  /** resting: the game is paused, so the line waits out of sight. */
  frame(dt:number,resting=false) {
    if(!this.plate)return
    this.plate.frame(dt,resting)
    if(!this.plate.showing)this.clear()
  }
  clear() {
    this.plate?.dispose()
    this.plate=undefined
  }
}
