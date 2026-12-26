import type { FieldContext } from './field'
import type { NeonPlace } from './neon-save'
import { standingsWait } from './cup-day'
import { write } from './party/album'
import type { FamilyField } from './saga'
import { installSagaSteps, type SagaEvent, type SagaStep } from './saga-chapters'
import type { SceneLight } from './cutscene'
import type { Car, Track } from './types'
import { beatsA1 } from './saga-beats-a1'
import { beatsA2 } from './saga-beats-a2'
import { beatsA3 } from './saga-beats-a3'
import { beatsA4 } from './saga-beats-a4'
import { beatsA5 } from './saga-beats-a5'
import { beatsA6 } from './saga-beats-a6'
import { beatsA7 } from './saga-beats-a7'

export type SagaMoment='intro'|'step'|'outro'|'drive'|'ready'|'lit'
export interface BeatContext {
  /** Signs for ready/lit, the mission or event otherwise. */
  mission:SagaStep|NeonPlace
  moment:SagaMoment
  /** Zero-based step in this play, or metres travelled on a valley drive. */
  step:number
  field?:FamilyField
  ctx?:FieldContext
  /** wait: seconds of quiet before it, while other words still stand on the screen. */
  say(cue:string,radio?:boolean,wait?:number):void
}
export interface SagaBeat {
  mission:SagaStep|NeonPlace
  moment:SagaMoment
  /** On a drive the beat fires once as this distance is crossed. */
  step?:number
  cue?:string
  wait?:number
  run?(context:BeatContext):void
}
/** One-off drives run on the same stage and seats as a mission. Finish through
    ctx.end(). Prologue leads straight to Myrkrið and earns no separate stamp. */
export interface SagaDrive {
  title():string
  /** What there is to do there, for the pause page. */
  errand():string
  car:Car['id']
  light:SceneLight
  winter?:boolean
  track?:Track
  /** During phase 'drive' take the two-seat circuit controls and item edges. */
  racing?:boolean
  build(ctx:FieldContext):FamilyField
}
export interface SagaUnit {
  beats?:readonly SagaBeat[]
  /** Rungs use the existing board, other steps supply their own drive. */
  events?:Partial<Record<SagaEvent,SagaDrive|'duel'>>
  prologue?:SagaDrive
  /** The short drive behind the quad, after the unmasking. */
  follow?:SagaDrive
  /** Each fright and its on-screen release, in scene seconds. */
  relief?:readonly {scene:string,at:number,relief:number}[]
}
export const sagaUnits:readonly SagaUnit[]=[beatsA1,beatsA2,beatsA3,beatsA4,beatsA5,beatsA6,beatsA7]
export const sagaBeats=sagaUnits.flatMap(u=>u.beats??[])
export const sagaDrives:NonNullable<SagaUnit['events']>={}
for(const {events} of sagaUnits)for(const [key,value] of Object.entries(events??{})) {
  const id=key as SagaEvent
  if(sagaDrives[id])throw new Error('Duplicate saga event '+id)
  if(value==='duel'&&!id.startsWith('rung-'))throw new Error('Missing drive for '+id)
  sagaDrives[id]=value
}
installSagaSteps(sagaDrives)
export const prologue=beatsA1.prologue
export const follow=beatsA5.follow

/** One latch per play, never saved. Repeated frames, a pause and driving back
    over a mark cannot sound the same beat twice. */
export class SagaBeats {
  private readonly fired=new Set<SagaBeat>()
  constructor(private readonly beats:readonly SagaBeat[]=sagaBeats) {}
  fire(context:BeatContext) {
    for(const beat of this.beats) {
      if(beat.mission!==context.mission||beat.moment!==context.moment||this.fired.has(beat))continue
      if(beat.step!==undefined&&(beat.moment==='drive'?context.step<beat.step:context.step!==beat.step))continue
      this.fired.add(beat)
      if(beat.cue)context.say(beat.cue,undefined,beat.wait)
      beat.run?.(context)
    }
  }
}

// One call for one lever. Where Adda has something to say about it, at the
// first lever and before the great switch, that takes the place of the cheer.
export function readyCall(place:NeonPlace,say:BeatContext['say'],beats:readonly SagaBeat[]=sagaBeats) {
  let called=false
  new SagaBeats(beats).fire({mission:place,moment:'ready',step:0,say(...line) {called=true;say(...line)}})
  // The round-up has just asked where Kolla is. Nobody says after that that all is done.
  if(!called&&place!=='airstrip')say('utkall-done')
}

/** Drives that aren't on the ladder earn only completion. The board owns
    duel results and the two final rungs. All stamps survive story replays. */
type StorageSlot=Pick<Storage,'getItem'|'setItem'>
const driveKey='sandur.story.events.v1'
export class SagaBook {
  private readonly done=new Set<SagaEvent>()
  /** Races of the Cup whose standings found no room. Written down alone they would shut the next ones out of the Cup when the game is opened anew. */
  private readonly held=new Set<SagaEvent>()
  constructor(private readonly store:()=>StorageSlot=()=>localStorage) {
    try {
      const saved=JSON.parse(store().getItem(driveKey)??'[]')
      if(Array.isArray(saved))for(const id of saved)
        if(typeof id==='string'&&Object.hasOwn(sagaDrives,id))this.done.add(id as SagaEvent)
    } catch { /* No storage is also a playable session. */ }
  }
  get completed() {return [...this.done]}
  finish(id:SagaEvent) {
    if(this.done.has(id))return
    this.done.add(id)
    // After the last race the ladder has the result, and the standings have done their part.
    if(id==='cup-3'||!standingsWait())this.held.clear()
    else if(id==='cup-1'||id==='cup-2')this.held.add(id)
    try {write(this.store(),driveKey,JSON.stringify(this.completed.filter(e=>!this.held.has(e))))} catch { /* Memory only. */ }
  }
}

/** Only the live story receives this clock. A skip supplies the last frame,
    so neither the great switch nor the repair can get stranded behind it. */
export function sceneProgress(id:string,t:number,book:{light(id:NeonPlace):boolean,mendHall():void}) {
  if(id==='s09-end'&&t>=13)book.light('gudnabud')
  if(id==='s10-open'&&t>=5.6)book.mendHall()
}
