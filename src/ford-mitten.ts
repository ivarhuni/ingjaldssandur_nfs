import { featureAnchor } from './course-cards'
import type { ItemGate, RaceItems } from './race-items'
import type { Racer } from './types'

const catchAt = featureAnchor('hraun.mitten', 'mitten.catch')
const drop = featureAnchor('hraun.mitten', 'mitten.drop')

// A single throw per lap, from the first real strip to the first ford.
// The pickup belongs to the local car. The steering test uses the same
// line for every assist setting and never feeds back into the car.
export class FordMitten {
  private lap = 0
  private spent = false
  private recovering = false
  private furthest = 0
  launch = 0
  caught = false

  constructor(private readonly length:number, private readonly strip:ItemGate | undefined) {}

  // A recovery can put the car on the strip in the same tick.
  breakPath() {
    this.cancel()
    this.recovering = true
  }

  private cancel() {
    this.launch = 0
    this.caught = false
  }

  step(before:number, lateral:number, player:Racer, items:RaceItems, dt:number) {
    if (!(dt > 0)) return
    const recovering = this.recovering
    this.recovering = false
    const d = player.distance
    if (!Number.isFinite(d) || !Number.isFinite(before) || !items.enabled || items.playerIndex !== 0) return this.cancel()
    const lap = Math.floor(d / this.length)
    if (lap < this.lap) return this.cancel()
    if (lap > this.lap) {
      this.lap = lap
      this.spent = false
      this.cancel()
    }
    const base = lap * this.length
    const previous = this.furthest
    this.furthest = Math.max(previous, d)
    const valid = !recovering && before >= previous && d >= before && d - before <= Math.max(2, 150 * dt)
    if (!this.spent && this.strip && items.riddenPad === this.strip) {
      this.spent = true
      // Never reuse a ride left over from a wrong-way pass.
      if (valid && d > before && Math.abs(d - base - this.strip.distance) <= this.strip.length / 2 + 1)
        this.launch = d - base
    }
    if (!this.launch) return
    if (!valid || d >= base + drop) return this.cancel()
    const ford = base + catchAt
    if (before < ford && d >= ford) {
      const u = (ford - before) / (d - before)
      this.caught = lateral + (player.lateral - lateral) * u >= 1
    }
  }
}
