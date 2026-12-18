import { featureAnchor } from './course-cards'
import type { ForkSection } from './race-stunts'

// Both whales have surfaced by the time the car reaches the strip.
const surface = featureAnchor('saebol.whales', 'whale.surface')

// The two paths rejoin well before the central strip. Remember which
// divider the driver followed, even after the car is free to cross over.
export class WhaleBreach {
  private lap = 0
  private lead = 0
  private elapsed = 0

  constructor(private readonly length:number, private readonly fork:ForkSection) {}

  step(distance:number, branch:number, dt:number) {
    const lap = Math.floor(distance / this.length)
    if (lap < this.lap) return
    if (lap > this.lap) {
      this.lap = lap
      this.lead = this.elapsed = 0
    }
    const at = distance - lap * this.length
    if (at < this.fork.start) return
    if (at < this.fork.end) {
      if (branch && !this.elapsed) this.lead = branch
    } else if (this.lead && this.elapsed < 2.2) {
      this.elapsed = at >= surface ? 2.2 : this.elapsed + dt
    }
  }

  // The second whale answers just before the first one crests.
  phase(side:number) {
    return this.elapsed - (side === this.lead ? 0 : .48)
  }
}
