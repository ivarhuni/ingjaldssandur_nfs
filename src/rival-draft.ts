import { begun } from './ahead'
import { activeGraphics } from './graphics'
import type { DriverId } from './driver-roster'
import { gridPlates, rivalPlate, rivalSteps } from './grid-detail'
import { plateFontReady } from './plates'
import { stockRivals, type StockRival } from './rival-store'
import { advance, type Steps } from './steps'
import type { Car } from './types'

// Builds the next grid in idle time, one car after another, and leaves each
// in the store as if a race had just given it back. A car half built when
// the choice changes is finished: every race takes eleven of the same few.
export class RivalDraft {
  private job?:{preset:string, steps:Steps<StockRival>}

  /** Cars in seat order, the drivers first. Call with the graphics of the race in force. True once all wait. */
  prepare(cars:readonly Car[], mine:string, second:string|undefined, budgetMs:number, crew?:readonly DriverId[]) {
    const preset=JSON.stringify(activeGraphics())
    // A half-built car of another preset is never drawn.
    if(this.job && this.job.preset!==preset) this.job=undefined
    if(!this.job) {
      const players=second ? 2 : 1
      const seat=cars.findIndex(({id},i)=>i>=players && !stockRivals.knows(id))
      if(seat<0) return true
      if(!plateFontReady()) return false
      const plates=gridPlates(cars,mine,second,crew)
      this.job={preset,steps:begun('rivals',rivalSteps(cars[seat],plates[seat],rivalPlate))}
    }
    const {job}=this
    // One that throws is not there to go on with.
    this.job=undefined
    const step=advance(job.steps,budgetMs)
    if(step.done) stockRivals.giveBack(stockRivals.add(step.value))
    else this.job=job
    return false
  }
}
