import type { ImpactKind, ImpactMix } from './impact-kit'
import type { ItemKind } from './item-core'
import type { ArenaItems } from './arena-items'
import type { ItemCue } from './item-sounds'
import type { ArenaRound } from './arena-sim'

// What the player hears of their own prize in Karmageddon, as the circuits
// sound theirs: a knock and two soft notes at the pickup, a knock when the
// reel stops, a sound for each use and a thump where an air drop lands. A
// rocket that homes on them is a sign and no sound. Nothing whistles, climbs
// or counts. Everything goes through the field's two shared
// voices: chime (a bell on the effects bus) and impact (playImpact), so the
// mode adds no bus of its own. Pure: no Web Audio and no three.js. Blasts,
// broken crates and car hits are the town's own sounds (ArenaAudio).

/** Item sounds ride over the music: none of them ducks it. */
export const itemMix:ImpactMix = {duck:false}

export interface ItemSoundSink {
  chime(hz:number):void
  /** Placed on the deck at x/z; the mode pans it. */
  impact(kind:ImpactKind, intensity:number, x:number, z:number):void
  /** The circuits' own sound for the moment (item-sounds.ts), at x/z. False
   * while it cannot play: then a plain knock or two notes stand in for it. */
  cue?(cue:ItemCue, x:number, z:number):boolean
}

// Pitches in Hz. Two notes a fourth apart are the one sound of something good.
export const itemNotes = {pickup:[587.33,783.99], shield:[392]} as const satisfies Record<string,readonly number[]>
// Seconds between the notes.
const spacing = {pickup:.09, shield:0} as const
// An air drop is heard within this many metres of the player.
const hearing = 60

export class ArenaItemSounds {
  // Notes still to play, on the round clock.
  private readonly at = new Float64Array(32)
  private readonly hz = new Float64Array(32)
  private queued = 0
  private draw = 0
  private rolling = false
  // Túrbó, guard and wind-up timers last frame. Doubles live in a typed
  // array: a number field would box on every write.
  private readonly timers = new Float64Array(3)
  private balls = 0
  private seen = 0
  // 1 for each air drop on its way down.
  private falling = new Uint8Array(0)

  constructor(private readonly items:ArenaItems, private readonly round:ArenaRound, readonly seat:number,
    private readonly sink:ItemSoundSink) {}

  /** One frame. Silent frames (audible false) keep the state and drop queued notes. */
  update(audible:boolean) {
    const items=this.items, deck=items.deck, state=deck.states[this.seat], me=this.round.field[this.seat]
    if(!state || !me) return
    const time=this.round.time, play=audible && time>0, sink=this.sink
    if(!play) this.queued=0
    // The pickup: a knock and two soft notes.
    if(state.draw!==this.draw) {
      this.draw=state.draw
      if(play && state.held && !sink.cue?.({phase:'pickup',own:true},me.x,me.z)) {
        sink.impact('landing',.45,me.x,me.z)
        this.chord(itemNotes.pickup,spacing.pickup,time)
      }
    }
    // The reel turns in silence and stops with a knock.
    if(state.held && state.rolling>0) this.rolling=true
    else if(this.rolling) {
      this.rolling=false
      if(play && state.held) {
        if(sink.cue?.({phase:'stamp',kind:state.held,own:true},me.x,me.z)) sink.cue({phase:'ready',kind:state.held,own:true,after:.27},me.x,me.z)
        else sink.impact('landing',.6,me.x,me.z)
      }
    }
    // The player's own launches.
    const events=items.events
    let first=events.length
    while(first>0 && events[first-1].id>this.seen) first--
    for(let i=first;i<events.length;i++) {
      const e=events[i]
      this.seen=e.id
      if(!play || e.type!=='shot' || e.owner!==this.seat) continue
      this.launch(e.kind,me.x,me.z)
    }
    // Uses that launch nothing: Túrbó, the guard and Hvellur's wind-up.
    const timers=this.timers
    if(state.turbo>0 && !(timers[0]>0) && play && !sink.cue?.({phase:'fire',kind:'turbo',own:true},me.x,me.z)) sink.impact('boom',.4,me.x,me.z)
    if(state.shield>0 && !(timers[1]>0) && play && !sink.cue?.({phase:'fire',kind:'shield',own:true},me.x,me.z)) {
      sink.impact('landing',.3,me.x,me.z)
      this.chord(itemNotes.shield,spacing.shield,time)
    }
    if(state.windup>0 && !(timers[2]>0) && play && !sink.cue?.({phase:'fire',kind:'shockwave',own:true},me.x,me.z)) sink.impact('landing',.4,me.x,me.z)
    timers[0]=state.turbo
    timers[1]=state.shield
    timers[2]=state.windup
    // Every gatling ball the player fires, with a rattle on every other one.
    const balls=items.balls[this.seat]
    if(balls>this.balls && play && !sink.cue?.({phase:'ball',count:balls-1,own:true},me.x,me.z) && balls%2===0) sink.impact('crash',.22,me.x,me.z)
    this.balls=balls
    this.drops(play,me)
    // Notes due by now.
    for(let i=0;i<this.queued;) {
      if(this.at[i]>time+1e-9) { i++; continue }
      sink.chime(this.hz[i])
      this.queued--
      this.at[i]=this.at[this.queued]
      this.hz[i]=this.hz[this.queued]
    }
  }

  private launch(kind:ItemKind, x:number, z:number) {
    // The weapon's own crack, over the light boom of its launch.
    if(this.sink.cue?.({phase:'fire',kind,own:true},x,z)) {
      if(kind!=='gatling') this.sink.impact('boom',.3,x,z)
      return
    }
    if(kind==='bazooka' || kind==='homing') this.sink.impact('boom',.45,x,z)
    else if(kind==='mine') this.sink.impact('landing',.3,x,z)
    else if(kind==='gatling') this.sink.impact('crash',.3,x,z)
  }

  // An air drop comes down in silence and thumps where it lands.
  private drops(play:boolean, me:{x:number, z:number}) {
    const pickups=this.items.deck.pickups
    if(this.falling.length!==pickups.length) this.falling=new Uint8Array(pickups.length)
    for(let i=0;i<pickups.length;i++) {
      const p=pickups[i]
      if(p.drop!=='air') continue
      const dx=p.x-me.x, dz=p.z-me.z, near=dx*dx+dz*dz<=hearing*hearing
      if(p.state==='falling') this.falling[i]=1
      else {
        if(this.falling[i] && p.state==='ready' && play && near) this.sink.impact('landing',.5,p.x,p.z)
        this.falling[i]=0
      }
    }
  }

  // The first note now, the rest queued spacing apart.
  private chord(notes:readonly number[], gap:number, time:number) {
    this.sink.chime(notes[0])
    for(let i=1;i<notes.length && this.queued<this.at.length;i++) {
      this.at[this.queued]=time+gap*i
      this.hz[this.queued]=notes[i]
      this.queued++
    }
  }
}
