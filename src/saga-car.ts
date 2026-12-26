import { write } from './party/album'
import { isMission, sagaMissions, tenthPage, type SagaMission, type SagaStep } from './saga-chapters'

export const lampKey='sandur.saga.lamps.v1'
export const lampOrder:readonly SagaMission[]=[...sagaMissions.filter(isMission),tenthPage]
export type DressStage=0|1|2|3|4
export const dressStage=(lamps:number):DressStage=>lamps>=24?4:lamps>=18?3:lamps>=12?2:lamps>=6?1:0

// A stamp and a page are earned in different books. Remember their order
// together on this device, including after a family starts the year again.
type Slot=Pick<Storage,'getItem'|'setItem'>
export class LampBook {
  private readonly earned:SagaMission[]=[]
  constructor(private readonly store:()=>Slot=()=>localStorage) {}
  get lamps():readonly SagaMission[] { return this.earned }
  get stage() { return dressStage(this.earned.length) }

  private add(id:SagaStep) {
    if(!isMission(id)||!lampOrder.includes(id)||this.earned.includes(id))return false
    this.earned.push(id)
    return true
  }

  // An old save doesn't know the order across the two books. Fill its
  // missing slots in chapter order. Neither book ever loses a checkpoint.
  restore(done:ReadonlySet<SagaStep>) {
    try {
      const ids=JSON.parse(this.store().getItem(lampKey)??'null')
      if(Array.isArray(ids))for(const id of ids)this.add(id)
    } catch { /* The two books also work without a lamp record. */ }
    const count=this.earned.length
    for(const id of lampOrder)if(done.has(id))this.add(id)
    if(this.earned.length!==count)this.save()
  }

  light(id:SagaStep) {
    if(!this.add(id))return false
    this.save()
    return true
  }

  private save() {
    try { write(this.store(),lampKey,JSON.stringify(this.earned)) }
    catch { /* Keep this sitting's order in memory. */ }
  }
}
export const sagaCar=new LampBook()
