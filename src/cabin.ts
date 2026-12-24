import { isTractor } from './cars'
import type { Studio } from './sound-studio'
import type { Car } from './types'

// What the driver hears from the seat. Steel, glass and felt take the top off
// everything outside, and the closed box of air answers the engine's lowest
// note with a boom of its own. A rider has only a helmet, a tractor a windscreen.
// Four shelves and bells that sit at 0 dB, where they change nothing at all,
// until the camera moves in.
type Band = readonly [type:BiquadFilterType, hz:number, q:number, db:number]
const closed:readonly Band[] = [
  ['highshelf', 950, .7, -11], ['highshelf', 3400, .7, -9], ['peaking', 74, 1.1, 6.5], ['peaking', 168, 1.4, 3],
]
const helmet:readonly Band[] = [['highshelf', 2100, .7, -7], ['peaking', 240, .9, 2.5]]
const open:readonly Band[] = [['highshelf', 3000, .7, -4], ['peaking', 110, 1, 3]]

export const cabinOf = (car:Car):readonly Band[] => car.id === 'motorbike' ? helmet : isTractor(car) ? open : closed

export class Cabin {
  readonly input:AudioNode
  private readonly filters:readonly {gain:AudioParam, db:number}[]
  private inside = 0

  constructor(s:Pick<Studio, 'ctx'>, out:AudioNode, car:Car) {
    let next = out
    this.filters = cabinOf(car).map(([type, frequency, Q, db]) => {
      const filter = new BiquadFilterNode(s.ctx, {type, frequency, Q, gain:0})
      filter.connect(next)
      next = filter
      return {gain:filter.gain, db}
    })
    this.input = next
  }

  // inside: 0 on the road, 1 behind the wheel.
  update(inside:number, t:number) {
    if (inside === this.inside) return
    this.inside = inside
    for (const {gain, db} of this.filters) {
      gain.cancelScheduledValues(t)
      gain.setTargetAtTime(db * inside, t, .045)
    }
  }
}
