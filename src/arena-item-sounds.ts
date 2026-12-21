import type { ImpactKind, ImpactMix } from './impact-kit'
import { airDropLead } from './deck-items'
import { reelTicks, revealTime } from './item-reveal'
import type { ItemKind } from './item-core'
import type { ArenaItems } from './arena-items'
import type { ItemCue } from './item-sounds'
import type { ArenaRound } from './arena-sim'

// What the player hears of their own prize in Karmageddon, as the circuits
// sound theirs: a strike at the pickup, a tick for every icon crossing the
// reel, a chord at the stamp, a sound for each use, the warning bell for a
// rocket that homes on them, and a falling whistle for each air drop with a
// thump where it lands. Everything goes through the field's two shared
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
   * while it cannot play: then the notes below stand in for it. */
  cue?(cue:ItemCue, x:number, z:number):boolean
}

// Pitches in Hz. The pickup, stamp, guard and warning pitches are the
// circuits' (racing-foley.ts), so a prize sounds the same in every mode.
export const itemNotes = {
  pickup:[987.77,1318.5],
  // One rising step per icon crossing the window.
  reel:[523.25,587.33,659.25,783.99,880,1046.5,1174.66,1318.5,1567.98,1760],
  stamp:[523.25,659.25,783.99,1046.5],
  rocket:[392,587.33,880],
  mine:[659.25,493.88],
  gatling:[1174.66,1396.91],
  shockwave:[392,587.33,880,1174.66],
  shield:[392,587.33,783.99],
  turbo:[329.63,493.88,739.99,1108.73],
  warning:[987.77,739.99],
  // An air drop's fall, one note per eighth of its lead.
  whistle:[1760,1567.98,1396.91,1244.51,1108.73,987.77,880,783.99],
} as const satisfies Record<string,readonly number[]>
// Seconds between the notes of each chord or run.
const spacing = {pickup:.07, stamp:.03, rocket:.05, mine:.12, shockwave:.06, shield:.05, turbo:.07, warning:.184} as const
// An air drop is heard within this many metres of the player.
const hearing = 60
// The reel's crossings; the last one is the stamp.
const ticks = reelTicks().slice(0,-1)

export class ArenaItemSounds {
  // Notes still to play, on the round clock.
  private readonly at = new Float64Array(32)
  private readonly hz = new Float64Array(32)
  private queued = 0
  private draw = 0
  private tick = 0
  private rolling = false
  // Túrbó, guard and wind-up timers last frame. Doubles live in a typed
  // array: a number field would box on every write.
  private readonly timers = new Float64Array(3)
  private balls = 0
  private seen = 0
  private warned = 0
  // The last whistle note each air drop played, -1 when not falling.
  private whistle = new Int8Array(0)

  constructor(private readonly items:ArenaItems, private readonly round:ArenaRound, readonly seat:number,
    private readonly sink:ItemSoundSink) {}

  /** One frame. Silent frames (audible false) keep the state and drop queued notes. */
  update(audible:boolean) {
    const items=this.items, deck=items.deck, state=deck.states[this.seat], me=this.round.field[this.seat]
    if(!state || !me) return
    const time=this.round.time, play=audible && time>0, sink=this.sink
    if(!play) this.queued=0
    // The pickup: a cog strike and a two-note shimmer.
    if(state.draw!==this.draw) {
      this.draw=state.draw
      this.tick=0
      if(play && state.held && !sink.cue?.({phase:'pickup',own:true},me.x,me.z)) {
        sink.impact('landing',.45,me.x,me.z)
        this.chord(itemNotes.pickup,spacing.pickup,time)
      }
    }
    // The reel: one tick per crossing (a slam plays only the latest), then
    // the stamp's thump and chord.
    if(state.held && state.rolling>0) {
      const elapsed=revealTime-state.rolling
      let next=this.tick
      while(next<ticks.length && ticks[next]<=elapsed+1e-9) next++
      if(next>this.tick && play) sink.chime(itemNotes.reel[(next-1)%itemNotes.reel.length])
      this.tick=next
      this.rolling=true
    } else if(this.rolling) {
      this.rolling=false
      if(play && state.held) {
        if(sink.cue?.({phase:'stamp',kind:state.held,own:true},me.x,me.z)) sink.cue({phase:'ready',kind:state.held,own:true,after:.27},me.x,me.z)
        else {
          sink.impact('landing',.6,me.x,me.z)
          this.chord(itemNotes.stamp,spacing.stamp,time)
        }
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
      this.launch(e.kind,me.x,me.z,time)
    }
    // Uses that launch nothing: Túrbó, the guard and Hvellur's wind-up.
    const timers=this.timers
    if(state.turbo>0 && !(timers[0]>0) && play && !sink.cue?.({phase:'fire',kind:'turbo',own:true},me.x,me.z)) {
      sink.impact('boom',.4,me.x,me.z)
      this.chord(itemNotes.turbo,spacing.turbo,time)
    }
    if(state.shield>0 && !(timers[1]>0) && play && !sink.cue?.({phase:'fire',kind:'shield',own:true},me.x,me.z)) {
      sink.impact('landing',.3,me.x,me.z)
      this.chord(itemNotes.shield,spacing.shield,time)
    }
    if(state.windup>0 && !(timers[2]>0) && play && !sink.cue?.({phase:'fire',kind:'shockwave',own:true},me.x,me.z)) this.chord(itemNotes.shockwave,spacing.shockwave,time)
    timers[0]=state.turbo
    timers[1]=state.shield
    timers[2]=state.windup
    // Every gatling ball the player fires, with a rattle on every other one.
    const balls=items.balls[this.seat]
    if(balls>this.balls && play && !sink.cue?.({phase:'ball',count:balls-1,own:true},me.x,me.z)) {
      sink.chime(itemNotes.gatling[balls%2])
      if(balls%2===0) sink.impact('crash',.22,me.x,me.z)
    }
    this.balls=balls
    // The circuits' two-stroke warning bell, once per rocket homing on the player.
    const shots=deck.shots
    for(let i=0;i<shots.length;i++) {
      const shot=shots[i]
      if(shot.kind!=='homing' || shot.target!==this.seat || shot.id<=this.warned) continue
      this.warned=shot.id
      if(play && !sink.cue?.({phase:'warning'},shot.x,shot.z)) this.chord(itemNotes.warning,spacing.warning,time)
    }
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

  private launch(kind:ItemKind, x:number, z:number, time:number) {
    // The weapon's own crack, over the light boom of its launch.
    if(this.sink.cue?.({phase:'fire',kind,own:true},x,z)) {
      if(kind!=='gatling') this.sink.impact('boom',.3,x,z)
      return
    }
    if(kind==='bazooka' || kind==='homing') {
      this.sink.impact('boom',.45,x,z)
      this.chord(itemNotes.rocket,spacing.rocket,time)
    } else if(kind==='mine') {
      this.sink.impact('landing',.3,x,z)
      this.chord(itemNotes.mine,spacing.mine,time)
    } else if(kind==='gatling') this.sink.impact('crash',.3,x,z)
  }

  // An air drop whistles down through its last airDropLead and thumps
  // where it lands.
  private drops(play:boolean, me:{x:number, z:number}) {
    const pickups=this.items.deck.pickups, notes=itemNotes.whistle
    if(this.whistle.length!==pickups.length) this.whistle=new Int8Array(pickups.length).fill(-1)
    for(let i=0;i<pickups.length;i++) {
      const p=pickups[i]
      if(p.drop!=='air') continue
      const dx=p.x-me.x, dz=p.z-me.z, near=dx*dx+dz*dz<=hearing*hearing
      if(p.state==='falling') {
        const step=Math.min(notes.length-1,Math.floor((airDropLead-p.eta)/(airDropLead/notes.length)+1e-9))
        if(step>this.whistle[i]) {
          if(play && near) this.sink.chime(notes[step])
          this.whistle[i]=step
        }
      } else {
        if(this.whistle[i]>=0 && p.state==='ready' && play && near) this.sink.impact('landing',.5,p.x,p.z)
        this.whistle[i]=-1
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
