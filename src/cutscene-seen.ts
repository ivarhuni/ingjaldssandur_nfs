import { write } from './party/album'
import { guardSeconds, firstHold, laterHold } from './cutscene'

// Which films this family has seen. A seen film can be skipped quickly, and
// it has a picture on the film page (Bíó) in the logbook.
export const seenKey='sandur.cutscene.seen.v1'
type Store=Pick<Storage,'getItem'|'setItem'>
const local=():Store|undefined=>{
  try { return typeof window==='undefined'?undefined:window.localStorage }
  catch { return undefined }
}
// Storage can refuse a write. The visit still remembers.
const memory=new Set<string>()

export function readSeen(store=local()):string[] {
  let saved:unknown
  try { saved=JSON.parse(store?.getItem(seenKey)??'[]') } catch {}
  const list=Array.isArray(saved)?saved.filter((id):id is string=>typeof id==='string'):[]
  return [...new Set([...list,...memory])]
}
export function markSeen(id:string,store=local()) {
  const list=readSeen(store)
  if(list.includes(id) && memory.has(id))return
  memory.add(id)
  if(!list.includes(id))list.push(id)
  try { if(store)write(store,seenKey,JSON.stringify(list)) } catch {}
}
export const forgetSeen=()=>memory.clear()

// Holding the pedal skips a film. A tap never does. A pedal held since before
// the film must be let go first, so nobody skips what they were driving to.
export class HoldToSkip {
  private armed=false
  private held=0
  readonly seconds:number
  constructor(readonly seen:boolean) {this.seconds=seen?laterHold:firstHold}
  get progress() {return Math.min(1,this.held/this.seconds)}
  /** Returns true on the frame the ring closes. */
  update(dt:number,pedal:number,sceneTime:number) {
    const down=pedal>=(this.held?.25:.45)
    if(!down) {
      this.armed=true
      this.held=Math.max(0,this.held-dt*4)
      return false
    }
    if(!this.armed || (!this.seen && sceneTime<guardSeconds))return false
    const open=this.held>=this.seconds
    this.held+=dt
    return !open && this.held>=this.seconds
  }
}

/** Fresh presses of one seat, at most one answer every `every` seconds. */
export class SeatTap {
  private down=true
  age=Infinity
  /** Answer now, for a press that came another way. */
  answer(every:number) {if(this.age>=every)this.age=0}
  update(dt:number,pedal:number,every:number,still:boolean) {
    this.age+=dt
    const down=pedal>=(this.down?.25:.45), fresh=down&&!this.down
    this.down=down
    if(!fresh||still||this.age<every)return false
    this.age=0
    return true
  }
}
