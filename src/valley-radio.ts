import { readSeen } from './cutscene-seen'
import type { RadioItem } from './radio-items'
import { onAir, planBreak, radioChapter, RadioLog, type RadioFacts, type RadioSlot } from './radio-schedule'
import type { RadioSound } from './radio-sound'
import type { RadioShow } from './radio-ui'
import { storyVoiceClips } from './story-voices'

// Útvarp Sandur, FM 62,4, on the drives between missions (ValleyDrive) and in
// Free Roam (story-final.md 2.6 and 9.1). The station opens each drive and
// otherwise talks between two songs: the next song waits while Mummi
// Sigurvins speaks, so he is never over a song's first ten seconds. He makes
// way at once for any other voice and never says anything a child needs.

/** The car's sound system, from src/audio.ts. */
export interface RadioDeck {
  /** Starts a recorded radio item; onEnd fires when it was heard to its end. */
  speak(id:string,onEnd:()=>void):void
  hush():void
  /** Seconds into the item that sounds now. */
  readonly position:number|undefined
  /** Somebody else is speaking: a mission line or a scene line. */
  readonly busy:boolean
  /** The song that sounds and how far into it. */
  readonly playhead:{readonly id:string,readonly time:number}|undefined
  /** The player's playlist has songs for driving. */
  readonly songs:boolean
  /** Starts one of the radio's own sounds; returns how long the break waits for it. */
  sound(name:RadioSound):number
  stopSounds():void
  /** The speech dip, held through dead air. */
  duck(on:boolean):void
  /** The music player asks this before a song starts from its beginning. */
  gate(ask:RadioGate|undefined):void
}
export type RadioGate=(signal:AbortSignal)=>Promise<void>|undefined
export type RadioField='drive'|'roam'
export interface RadioCardLike { show(show?:RadioShow):void, meter(level:number,t:number):void, dispose():void }

/** Never over a song's first ten seconds. */
export const songGuard=10
/** The first break waits this long into a drive, unless a song asks first. */
export const openDelay=1
/** Two breaks between songs are at least this far apart. */
export const betweenGap=40
/** With no songs to wait for, a break this long after the last words. */
export const quietGap=90
/** A song never waits longer than this for the radio. */
export const maxHold=40
const partGap=.35

type Part={readonly kind:'voice',readonly item:RadioItem}|{readonly kind:'sound',readonly sound:RadioSound,readonly show:RadioShow}
interface Running { readonly part:Part, readonly end:number, heard:boolean }
interface Live {
  readonly owner:object
  readonly field:RadioField
  readonly card:RadioCardLike
  clock:number
  opened:boolean
  paused:boolean
  facts:RadioFacts
  factsAt:number
  stormUntil?:number
}

// The opening break starts with the dial tuning in; an ident with its
// three guitar notes; dead air holds the music down.
function expand(slots:readonly RadioSlot[],opening:boolean):Part[] {
  const parts:Part[]=[]
  if(opening&&slots[0]?.kind==='item')parts.push({kind:'sound',sound:'tune',show:{mode:'tune'}})
  for(const slot of slots) {
    if(slot.kind==='dead') { parts.push({kind:'sound',sound:'dead',show:{mode:'dead'}}); continue }
    if(slot.item.kind==='ident')parts.push({kind:'sound',sound:'guitar',show:{mode:'talk',item:slot.item}})
    parts.push({kind:'voice',item:slot.item})
  }
  return parts
}

export class ValleyRadio {
  private live?:Live
  private parts:Part[]=[]
  private running?:Running
  private rest=0
  private readonly waiters:(()=>void)[]=[]
  private lastIdent=-Infinity
  private lastTalk=-Infinity
  private gated?:RadioDeck

  constructor(private readonly deck:()=>RadioDeck|undefined,
              private readonly facts:()=>RadioFacts,
              private readonly card:(hud:HTMLElement)=>RadioCardLike,
              readonly log=new RadioLog(),
              private readonly now=()=>performance.now()/1000,
              private readonly clipSeconds=(id:string)=>storyVoiceClips[id]?.duration) {}

  /** Once a frame. owner is the drive or Free Roam that has the radio, or
      undefined anywhere else; paused while the game is paused. */
  frame(dt:number,owner:object|undefined,field:RadioField|undefined,hud:HTMLElement|undefined,paused=false) {
    if(!owner||!field||!hud)return this.stop()
    if(this.live?.owner!==owner) {
      this.stop()
      this.live={owner,field,card:this.card(hud),clock:0,opened:false,paused:false,facts:this.facts(),factsAt:2}
    }
    if(paused)return this.hold()
    this.live!.paused=false
    this.tick(Math.max(0,dt))
  }

  /** What is on screen and in the air now, for checks. */
  get state() {
    const part=this.running?.part
    return {live:!!this.live,opened:!!this.live?.opened,
      on:part?.kind==='voice'?part.item.id:part?.sound,queued:this.parts.length,waiting:this.waiters.length}
  }

  stop() {
    const live=this.live
    if(!live)return
    const deck=this.deck()
    this.end(deck)
    deck?.stopSounds()
    deck?.gate(undefined)
    this.gated=undefined
    live.card.dispose()
    this.live=undefined
  }

  // Paused: the voice waits where it is (src/audio.ts pauses it); a sound of
  // the radio's own is cut and counts as over.
  private hold() {
    const live=this.live!
    if(live.paused)return
    live.paused=true
    const deck=this.deck()
    deck?.stopSounds()
    const run=this.running
    if(deck&&run?.part.kind==='sound')this.finish(deck,live,run)
  }

  private tick(dt:number) {
    const live=this.live!, deck=this.deck()
    live.clock+=dt
    if(!deck)return
    if(this.gated!==deck) { deck.gate(this.interlude); this.gated=deck }
    if(live.clock>=live.factsAt) { live.facts=this.facts(); live.factsAt=live.clock+2 }
    const air=onAir(live.facts)
    if(air!=='on') {
      if(this.running||this.parts.length)this.end(deck)
      if(air==='storm')this.storm(deck,live)
      else live.card.show(undefined)
      return
    }
    if(this.running)return this.advance(deck,live)
    if(this.parts.length) {
      if(live.clock>=this.rest)this.next(deck,live)
      return
    }
    live.card.show(undefined)
    if(deck.busy||!this.wants(deck,live))return
    this.open(deck,live)
  }

  private wants(deck:RadioDeck,live:Live) {
    const head=deck.playhead
    if(head&&head.time<songGuard)return false
    if(!live.opened)return live.clock>=openDelay
    // Songs to wait for: the radio speaks between them, through the gate.
    if(deck.songs)return false
    return this.now()-this.lastTalk>=quietGap
  }

  private open(deck:RadioDeck,live:Live) {
    const opening=!live.opened
    live.opened=true
    const slots=planBreak(live.facts,this.log,
      {opening,sinceIdent:this.now()-this.lastIdent,sinceTalk:this.now()-this.lastTalk})
    if(!slots.length)return false
    this.parts=expand(slots,opening)
    this.rest=live.clock
    this.next(deck,live)
    return true
  }

  private next(deck:RadioDeck,live:Live) {
    if(deck.busy)return this.end(deck)
    const part=this.parts.shift()!
    if(part.kind==='voice') {
      const seconds=this.clipSeconds(part.item.id)??part.item.limit
      const run:Running={part,end:live.clock+seconds+1.2,heard:false}
      this.running=run
      deck.speak(part.item.id,()=>{ if(this.running===run)run.heard=true })
      live.card.show({mode:'talk',item:part.item})
    } else {
      this.running={part,end:live.clock+deck.sound(part.sound),heard:false}
      if(part.sound==='dead')deck.duck(true)
      live.card.show(part.show)
    }
  }

  private advance(deck:RadioDeck,live:Live) {
    const run=this.running!, part=run.part
    live.card.meter(part.kind==='voice'?(deck.position!==undefined?1:0):part.sound==='guitar'?.6:0,live.clock)
    // Any other voice wins: the item stays due and comes back another time.
    if(part.kind==='voice'&&deck.busy)return this.end(deck)
    if(!run.heard&&live.clock<run.end)return
    this.finish(deck,live,run)
  }

  private finish(deck:RadioDeck,live:Live,run:Running) {
    this.running=undefined
    const part=run.part
    if(part.kind==='voice') {
      this.log.hear(part.item)
      if(part.item.kind==='ident')this.lastIdent=this.now()
    } else if(part.sound==='dead') {
      deck.duck(false)
      this.log.dead(radioChapter(live.facts.lit))
    }
    this.lastTalk=this.now()
    this.rest=live.clock+(part.kind==='sound'&&part.sound==='guitar'?0:partGap)
    if(!this.parts.length)this.end(deck)
  }

  // Ends the break, finished or cut short, and lets a waiting song start.
  private end(deck:RadioDeck|undefined) {
    const run=this.running
    if(run) {
      this.running=undefined
      if(run.part.kind==='voice')deck?.hush()
      else {
        deck?.stopSounds()
        if(run.part.sound==='dead')deck?.duck(false)
      }
      this.lastTalk=this.now()
    }
    this.parts=[]
    this.live?.card.show(undefined)
    for(const go of this.waiters.splice(0))go()
  }

  // The storm has taken the station: once a drive, the dial finds only hiss.
  private storm(deck:RadioDeck,live:Live) {
    if(live.stormUntil===undefined) {
      if(live.clock<openDelay)return
      live.stormUntil=live.clock+deck.sound('static')
    }
    live.card.show(live.clock<live.stormUntil?{mode:'storm'}:undefined)
    live.card.meter(0,live.clock)
  }

  /** Asked by the music player before a song starts from its beginning: a
      break that is due goes out first, and the song waits for it. */
  readonly interlude:RadioGate=signal=>{
    const live=this.live, deck=this.deck()
    if(!live||live.paused||!deck||deck.busy)return
    if(!this.running&&!this.parts.length) {
      live.facts=this.facts()
      live.factsAt=live.clock+2
      if(live.opened&&this.now()-this.lastTalk<betweenGap)return
      if(!this.open(deck,live))return
    }
    return new Promise<void>(resolve=>{
      let done=false
      const go=()=>{ if(done)return; done=true; clearTimeout(timer); resolve() }
      const timer=setTimeout(go,maxHold*1000)
      signal.addEventListener('abort',go,{once:true})
      this.waiters.push(go)
    })
  }
}

type Store=Pick<Storage,'getItem'>
const local=():Store|undefined=>{
  try { return typeof window==='undefined'?undefined:window.localStorage }
  catch { return undefined }
}
/** The neon-lights lane's save (src/neon-save.ts, neonKey): which signs glow. */
export const neonKey='sandur.neon.v1'
export function readLit(store=local()):string[] {
  try {
    const lit=JSON.parse(store?.getItem(neonKey)??'null')?.lit
    return Array.isArray(lit)?lit.filter((id):id is string=>typeof id==='string'):[]
  } catch { return [] }
}
/** Everything the radio reads, from the saves that own it. The saga's duels
    (rung-8 to road-624) arrive as events from whoever saves them. */
export function radioFacts(stamps:readonly string[],events:readonly string[]=[]):RadioFacts {
  return {lit:readLit(),events,stamps,seen:readSeen()}
}
