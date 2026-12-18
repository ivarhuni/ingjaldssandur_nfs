import { featureAnchor } from './course-cards'
import type { Race } from './race'

type DriftFrame = Pick<Race,'driftCharge'|'driftTier'|'driftExit'|'miniTurbo'|'miniTurboTier'>

const from = featureAnchor('hals.kite', 'kite.start'), to = featureAnchor('hals.kite', 'kite.end')

// The sail follows the existing drift. Never spend, extend or grant a burst.
export class DriftKite {
  at = 0
  lift = 0
  waiting = false
  tier = 0
  release = 0
  bank = 0
  private lap = 0
  private earned = 0
  private paid = 0

  constructor(private readonly length:number) {}

  reset() {
    this.earned = this.paid = this.tier = this.release = this.bank = this.lift = 0
    this.waiting = false
  }

  step(distance:number, dt:number, drift:DriftFrame, paidThisTick:boolean, burst:boolean, parkedTier=0) {
    const lap = Math.floor(distance / this.length)
    if (lap < this.lap) return
    if (lap > this.lap) {
      this.reset()
      this.lap = lap
    }
    const base = lap * this.length
    this.at = distance - base
    if (distance < base + from || distance >= base + to) {
      if (this.lift || this.earned || this.paid || this.release) this.reset()
      return
    }

    // Only a charge seen on this bend can pass through catch or banked
    // into a paid release. An incoming or resumed burst isn't a new award.
    const parked = drift.driftExit?.tier ?? parkedTier
    if (drift.driftTier) this.earned = Math.max(this.earned, drift.driftTier)
    else if (!parked && !paidThisTick) this.earned = 0
    if (paidThisTick) {
      // A linked hop can keep a stronger spark, or a brush with the
      // verge can lower the final tier. Follow the actual award.
      this.paid = drift.miniTurboTier <= this.earned ? drift.miniTurboTier : 0
      this.earned = 0
    }
    // A handbrake press can temporarily park a paid, still untouched
    // burst inside CircuitDrift. A linked exit resumes it without a
    // second payment. Drop the claim if it expires or changes tier.
    const held = drift.miniTurbo > 0 ? drift.miniTurboTier : parked
    if (held !== this.paid) this.paid = 0

    // An item can hold a paid mini-turbo for many ticks. Bank the kite
    // only when that burst actually pushes, never on bottle power.
    if (this.paid && drift.miniTurbo > 0 && burst) {
      this.release = this.at
      this.tier = this.paid
      this.paid = 0
    }
    this.waiting = !!(this.paid || (this.earned && drift.driftExit))
    const travel = this.at - this.release
    this.bank = travel >= 0 && travel < 15 ? Math.sin(Math.PI * (travel + 1) / 16) : 0
    const target = this.bank ? 1 : this.waiting ? .4 : Math.sqrt(drift.driftCharge)
    this.lift += (target - this.lift) * (1 - Math.exp(-dt * 12))
    if (!target && this.lift < .001) this.lift = 0
  }
}
