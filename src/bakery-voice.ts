import { tr } from './i18n'
import { storyVoiceClips } from './story-voices'

// Gummi í Ástúni's lines for Brauðbakstur í Ástúni, in Neon's words
// (.studio/t3/story/missions/bakery/text.md). The index into this table is
// what hostIndex returns: rows 0 and 1 are the two arrival lines the shared
// router plays as host-bakery-1 and host-bakery-2 during the introduction.
export const bakeryLines = [
  {id:'host-bakery-1',speaker:'gummi',is:'Aron Máni, Jói! Komið inn í hlöðuna. Eigum við að baka bollur?',en:'Aron Máni, Jói! Come into the barn. Shall we bake some rolls?',est:5.17},
  {id:'host-bakery-2',speaker:'gummi',is:'Ég lagaði gamla ofninn! Prófum hann!',en:'I fixed the old oven! Let’s test it!',est:2.6},
  {id:'host-bakery-pour-go',speaker:'gummi',is:'Hveiti, mjólk og egg. Hellið!',en:'Flour, milk and eggs. Pour!',est:2.1},
  {id:'host-bakery-pour-yes',speaker:'gummi',is:'Púff! Hveiti út um allt!',en:'Poof! Flour everywhere!',est:1.7},
  {id:'host-bakery-mix-go',speaker:'gummi',is:'Hrærið! Hring eftir hring!',en:'Stir! Round and round!',est:1.9},
  {id:'host-bakery-mix-more',speaker:'gummi',is:'Enn hraðar!',en:'Even faster!',est:.9},
  {id:'host-bakery-mix-yes',speaker:'gummi',is:'Vá! Beint á nefið á mér!',en:'Whoa! Right on my nose!',est:1.8},
  {id:'host-bakery-knead-go',speaker:'gummi',is:'Hnoðið deigið! Kless, kless!',en:'Knead it! Squish, squish!',est:2.1},
  {id:'host-bakery-knead-yes',speaker:'gummi',is:'Sjáið, deigið hlær!',en:'Look, it’s laughing!',est:1.4},
  {id:'host-bakery-shape-go',speaker:'gummi',is:'Ég flet út. Veljið stimpil og skellið!',en:'I’ll roll it flat. Pick a stamp and slam!',est:2.8},
  {id:'host-bakery-stamp-car',speaker:'gummi',is:'Bíll!',en:'Car!',est:.6},
  {id:'host-bakery-stamp-tractor',speaker:'gummi',is:'Traktor!',en:'Tractor!',est:.7},
  {id:'host-bakery-stamp-sheep',speaker:'gummi',is:'Kind!',en:'Sheep!',est:.6},
  {id:'host-bakery-stamp-star',speaker:'gummi',is:'Stjarna!',en:'Star!',est:.7},
  {id:'host-bakery-stamp-heart',speaker:'gummi',is:'Hjarta!',en:'Heart!',est:.7},
  {id:'host-bakery-shape-more',speaker:'gummi',is:'Prófið annan stimpil!',en:'Try another stamp!',est:1.6},
  {id:'host-bakery-shape-yes',speaker:'gummi',is:'Sex bollur, og ein pínulítil!',en:'Six rolls, and one tiny one!',est:2.2},
  {id:'host-bakery-rise-go',speaker:'gummi',is:'Uss, deigið sefur. Haldið inni.',en:'Shh, the dough’s asleep. Hold down.',est:2.5},
  {id:'host-bakery-rise-yes',speaker:'gummi',is:'Vá, risabollur!',en:'Whoa, giant rolls!',est:1.3},
  {id:'host-bakery-bake-go',speaker:'gummi',is:'Ég sé um ofninn. Trekkið klukkuna!',en:'I’ll mind the oven. Wind the timer!',est:2.6},
  {id:'host-bakery-bell',speaker:'gummi',is:'Bjallan glóir! Hringið núna!',en:'The bell’s glowing! Ring it!',est:2.1},
  {id:'host-bakery-ding',speaker:'gummi',is:'Ding! Bollurnar eru tilbúnar!',en:'Ding! The rolls are ready!',est:2.1},
  {id:'host-bakery-share-go',speaker:'gummi',is:'Hver er svangur? Ein bolla á mann!',en:'Who’s hungry? A roll for each of us!',est:2.5},
  {id:'host-bakery-kolla',speaker:'gummi',is:'Nei sko, Kolla! Sú litla er handa þér.',en:'Oh look, Kolla! The tiny one is for you.',est:2.9},
  {id:'host-bakery-outro',speaker:'gummi',is:'Takk, bestu bakarar! Þrjár í körfuna handa nágrönnunum!',en:'Thanks, best bakers! Three in the basket for the neighbours!',est:4.1},
  {id:'host-bakery-hint-hold',speaker:'gummi',is:'Haldið fast inni!',en:'Keep holding it down!',est:1.4},
  {id:'host-bakery-hint-steer',speaker:'gummi',is:'Vinstri, hægri!',en:'Left, right!',est:1.2},
  {id:'host-bakery-hint-press',speaker:'gummi',is:'Ýtið, aftur og aftur!',en:'Press, again and again!',est:1.6},
  {id:'host-bakery-svona',speaker:'gummi',is:'Svona!',en:'Like this!',est:.7},
] as const

export type BakeCue = typeof bakeryLines[number]['id'] extends `host-bakery-${infer Name}` ? Name : never
export const cueIndex=(name:BakeCue)=>bakeryLines.findIndex(line=>line.id==='host-bakery-'+name)

/** The recorded clip for a cue index; -1 (between lines) or an unknown index has none. */
export function bakeryVoiceId(index:number) {
  return index>=0?bakeryLines[index]?.id:undefined
}
export function bakeryCaption(index:number) {
  const line=index>=0?bakeryLines[index]:undefined
  return line?tr(line.en,line.is):''
}
/** Seconds a cue holds the floor: the decoded clip, or the writer's estimate. */
export function lineSeconds(index:number) {
  const line=bakeryLines[index]
  if(!line)return 0
  return storyVoiceClips[line.id]?.duration??line.est
}

// instruction: a station's or moment's direction, never cut by anything.
// payoff: the station's last word, played over the slide to the next one.
// hint, suggestion, name: only when nothing else is speaking.
export type Say = 'instruction' | 'payoff' | 'hint' | 'suggest' | 'name'
const firm=(kind:Say)=>kind==='instruction'||kind==='payoff'

// One line at a time, paced by clip length so the captions keep the same
// rhythm with the sound off. The index falls to -1 between lines, so the
// shared router clears the clip and a repeated hint plays again.
export class BakeVoice {
  index=-1
  private kind?:Say
  private left=0
  private readonly queue:{index:number,kind:Say,wait:number}[]=[]
  /** Cue indices that played to their end since they were last asked for. */
  readonly heard=new Set<number>()
  constructor(private readonly seconds:(index:number)=>number=lineSeconds) {}

  get busy() {return this.index>=0||this.queue.length>0}
  speaking(index:number) {return this.index===index||this.queue.some(q=>q.index===index)}

  say(index:number,kind:Say) {
    if(index<0)return false
    if((this.index===index&&this.kind===kind)||this.queue.some(q=>q.index===index))return true
    if(firm(kind)) {
      this.heard.delete(index)
      if(this.index<0||!firm(this.kind!))this.start(index,kind)
      else this.queue.push({index,kind,wait:this.kind==='payoff'&&kind==='instruction'?1.5:Infinity})
      return true
    }
    if(this.queue.length||(this.index>=0&&(firm(this.kind!)||kind!=='name')))return false
    this.start(index,kind)
    return true
  }

  clear() {
    this.index=-1
    this.kind=undefined
    this.queue.length=0
  }

  update(dt:number) {
    if(this.index>=0) {
      this.left-=dt
      if(this.left<=0) {
        this.heard.add(this.index)
        this.index=-1
        this.kind=undefined
        return
      }
      // An instruction waits up to 1.5 s for a payoff to finish.
      const next=this.queue[0]
      if(next&&this.kind==='payoff'&&(next.wait-=dt)<=0) {
        this.queue.shift()
        this.start(next.index,next.kind)
      }
      return
    }
    const next=this.queue.shift()
    if(next)this.start(next.index,next.kind)
  }

  private start(index:number,kind:Say) {
    this.index=index
    this.kind=kind
    this.left=Math.max(.3,this.seconds(index))+.12
  }
}
