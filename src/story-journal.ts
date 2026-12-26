import { write } from './party/album'
import type { AtlasId } from './story-atlas'

type StorageSlot=Pick<Storage,'getItem'|'setItem'>&Partial<Pick<Storage,'removeItem'>>
const key='sandur.story.valley.v1'
export class ValleyJournal {
  private records=new Map<AtlasId,number>()
  last:AtlasId='year'
  /** The card of the shelf that was played last. */
  card?:string
  private unwritten=false
  constructor(private ids:readonly AtlasId[],private store:()=>StorageSlot=()=>localStorage,
    private readonly onFirst?:(id:Exclude<AtlasId,'year'>)=>void) {
    try {
      const data=JSON.parse(store().getItem(key)??'null')
      if(ids.includes(data?.last))this.last=data.last
      if(typeof data?.card==='string')this.card=data.card
      for(const id of ids) {
        const score=data?.records?.[id]
        if(Number.isSafeInteger(score) && score>=0)this.records.set(id,score)
      }
    } catch { /* A first visit also works without persistent storage. */ }
  }
  stamps(chapters:number) {
    return this.ids.filter(id=>id==='year'?chapters>=10:this.records.has(id))
  }
  visit(target:AtlasId) {this.last=target; this.save()}
  played(card:string) {this.card=card; this.save()}
  finish(id:AtlasId,score=0) {
    if(id==='year')return
    const first=!this.records.has(id),best=this.records.get(id)??0
    if(!first && best>=score) {this.retry();return}
    this.records.set(id,Number.isFinite(score)?Math.max(best,Math.round(score)):best)
    this.save()
    if(first)this.onFirst?.(id)
  }
  /** What found no room is tried again: the place a trip goes on from has gone since then. The reward was given the first time. */
  retry() {if(this.unwritten)this.save()}
  private save() {
    this.unwritten=true
    try {
      write(this.store(),key,JSON.stringify({last:this.last,card:this.card,records:Object.fromEntries(this.records)}))
      this.unwritten=false
    } catch { /* Keep this sitting's journey in memory. */ }
  }
}
