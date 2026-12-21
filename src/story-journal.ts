import type { AtlasId } from './story-atlas'

type StorageSlot=Pick<Storage,'getItem'|'setItem'>
const key='sandur.story.valley.v1'
export class ValleyJournal {
  private records=new Map<AtlasId,number>()
  last:AtlasId='year'
  constructor(private ids:readonly AtlasId[],private store:()=>StorageSlot=()=>localStorage,
    private readonly onFirst?:(id:Exclude<AtlasId,'year'>)=>void) {
    try {
      const data=JSON.parse(store().getItem(key)??'null')
      if(ids.includes(data?.last))this.last=data.last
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
  finish(id:AtlasId,score=0) {
    if(id==='year')return
    const first=!this.records.has(id),best=this.records.get(id)??0
    if(!first && best>=score)return
    this.records.set(id,Number.isFinite(score)?Math.max(best,Math.round(score)):best)
    this.save()
    if(first)this.onFirst?.(id)
  }
  private save() {
    try { this.store().setItem(key,JSON.stringify({last:this.last,records:Object.fromEntries(this.records)})) }
    catch { /* Keep this sitting's journey in memory. */ }
  }
}
