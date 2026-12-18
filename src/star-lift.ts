import { featureAnchor } from './course-cards'

const chargeSeconds = .2
// The ride starts at the second ford and ends at the pendants. The
// bottle charge counts between the two windows below.
const pickupAt = featureAnchor('alfadalur.lift', 'star.pickup')
const deliverAt = featureAnchor('alfadalur.lift', 'star.deliver')
const cueAt = pickupAt + 95, chargeAt = pickupAt + 80

// One ride per lap, on any line through Álfadalur's second ford.
// The two arrivals only live for the duration of this local race.
export class StarLift {
  lap = 0
  at = 0
  carrying = false
  pending = false
  fill = 0
  delivered:0|1|2 = 0
  mask = 0
  private furthest = 0

  constructor(private readonly length:number) {}

  get cue() {
    return this.carrying && this.at >= cueAt && this.fill < 1
  }

  // Don't ask for a hold that would empty the bottle before the comet
  // lights. A previous short burst still counts toward the same tail.
  canLight(nitro:number, drain:number) {
    return this.cue && nitro + 1e-9 >= (1-this.fill)*chargeSeconds*drain
  }

  cancel() {
    this.carrying = this.pending = false
    this.fill = 0
  }

  step(before:number, distance:number, dt:number, held:boolean, boosting:boolean, waiting:boolean) {
    if (!(dt > 0) || !Number.isFinite(before) || !Number.isFinite(distance)) return
    const lap = Math.floor(distance / this.length)
    if (lap < this.lap) return
    if (lap > this.lap) {
      this.cancel()
      this.lap = lap
      this.delivered = 0
      this.furthest = 0
    }
    // Compare crossings in race metres. Subtracting the fractional lap
    // length first can put an exact second-lap crossing just short.
    const base = lap * this.length
    this.at = distance - base
    // A stopped driver can still press or release the button.
    if (distance <= this.furthest || distance <= before) {
      this.pending = this.carrying && this.fill < 1 && waiting
      return
    }
    const pickup = base + pickupAt
    const crossing = this.furthest < pickup && before < pickup && distance >= pickup
    this.furthest = distance
    if (distance - before > Math.max(2, 150 * dt)) {
      this.cancel()
      return
    }
    if (crossing) this.carrying = true
    if (!this.carrying) return

    // Credit the same tick as the driving input. Passive boosts and
    // assisted braking alone never count. A short interruption is fine.
    if (before >= base + chargeAt && before < base + deliverAt && held && boosting) {
      this.fill += dt / chargeSeconds
      if (this.fill >= 1 - 1e-9) this.fill = 1
    }
    this.pending = this.fill < 1 && waiting
    if (distance >= base + deliverAt) {
      this.delivered = this.fill === 1 ? 2 : 1
      this.mask |= this.delivered
      this.carrying = this.pending = false
    }
  }
}
