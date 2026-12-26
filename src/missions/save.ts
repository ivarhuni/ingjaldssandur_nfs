import { write } from '../party/album'

type StorageSlot=Pick<Storage,'getItem'|'setItem'>&Partial<Pick<Storage,'removeItem'>>
const key='sandur.missions.v1'
type Row={best?:number, part?:number}
/** What the family has done in the missions: the best score of a finished
    mission, and the part an unfinished one goes on from. */
export class MissionBook {
  private readonly rows=new Map<string,Row>()
  last?:string
  private unwritten=false
  constructor(private readonly store:()=>StorageSlot=()=>localStorage) {
    try {
      const data=JSON.parse(store().getItem(key)??'null')
      if(typeof data?.last==='string')this.last=data.last
      for(const [id,row] of Object.entries<Row>(data?.rows??{})) {
        const kept:Row={}
        for(const name of ['best','part'] as const) {
          const n=row?.[name]
          if(Number.isSafeInteger(n) && n!>=0)kept[name]=n
        }
        this.rows.set(id,kept)
      }
    } catch { /* A first visit also works without persistent storage. */ }
  }
  done(id:string) {return this.rows.get(id)?.best!==undefined}
  best(id:string) {return this.rows.get(id)?.best}
  /** The part it goes on from. parts: how many the mission has. A damaged save that names one beyond them begins at the beginning. */
  part(id:string,parts=Infinity) {
    const part=this.rows.get(id)?.part??0
    return part<=parts?part:0
  }
  visit(id:string) {this.last=id;this.save()}
  /** A part was reached. The next visit goes on from there. */
  reach(id:string,part:number) {
    const row=this.row(id)
    if(part)row.part=part
    else delete row.part
    this.save()
  }
  /** True the first time. */
  finish(id:string,score=0) {
    const row=this.row(id), first=row.best===undefined
    row.best=Math.max(row.best??0,Number.isFinite(score)?Math.max(0,Math.round(score)):0)
    delete row.part
    this.save()
    return first
  }
  private row(id:string) {
    let row=this.rows.get(id)
    if(!row)this.rows.set(id,row={})
    return row
  }
  /** What found no room is tried again when the card comes. */
  retry() {if(this.unwritten)this.save()}
  private save() {
    this.unwritten=true
    try {
      write(this.store(),key,JSON.stringify({last:this.last,rows:Object.fromEntries(this.rows)}))
      this.unwritten=false
    } catch { /* Keep this sitting's book in memory. */ }
  }
}
