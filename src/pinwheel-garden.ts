import { featureAnchor } from './course-cards'

type Side = -1 | 0 | 1

export interface GardenPose {
  readonly at: number
  readonly side: Side
  readonly lean: number
  readonly opened: number
}

// A side is chosen between opening and choosing; the garden closes at
// the first ramp. Each wheel peaks before it leaves the chase view.
const open = featureAnchor('astun.garden', 'garden.open')
const choose = featureAnchor('astun.garden', 'garden.choose')
const close = featureAnchor('astun.garden', 'garden.close')
const peak = featureAnchor('astun.garden', 'garden.peak')
export const gardenPeaks = [peak, peak + 31, peak + 67, peak + 120] as const

export class PinwheelGarden implements GardenPose {
  at = 0
  private lap = 0
  side: Side = 0
  private preview: Side = 0
  lean = 0
  opened = 0
  since = 0
  private hold = 0
  private travel = 0
  private furthest = 0
  private last?: number

  constructor(private readonly length: number) {}

  private release() {
    this.preview = 0
    this.travel = this.hold = 0
  }

  breakPath() {
    this.release()
    this.side = 0
    this.lean = 0
  }

  step(before: number, distance: number, steer: number, lateralStep: number, dt: number) {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    if (!Number.isFinite(before) || !Number.isFinite(distance)) return this.breakPath()
    const continuous = this.last === undefined || this.last === before
    this.last = distance
    const lap = Math.floor(distance / this.length)
    if (lap < this.lap) return
    if (lap > this.lap) {
      this.breakPath()
      this.lap = lap
    }
    const base = lap * this.length
    this.at = distance - base
    if (this.opened) this.since += dt
    if (!continuous || distance < before) return this.breakPath()
    if (this.at >= close && (this.side || this.lean)) this.breakPath()
    if (distance <= this.furthest || distance <= before) return
    this.furthest = distance
    if (distance < base + open || distance >= base + close) return
    if (distance - before > Math.max(2,150*dt)) return this.breakPath()
    // Steering assistance alone cannot choose a side. Count travel
    // after steering and before rivals resolve their overlap.
    if (before < base + choose) {
      const sign = steer > .24 ? 1 : steer < -.24 ? -1 : 0
      if (sign !== this.preview) this.release()
      if (sign) {
        this.preview = sign
        this.hold += dt
        this.travel = Math.max(0,this.travel + sign*lateralStep)
        if (this.hold >= .12 && this.travel >= .12) this.side = sign
      }
      if (distance >= base + choose) this.release()
    }
    this.lean += ((this.preview || this.side) - this.lean) * (1 - Math.exp(-16 * dt))
    if (!this.side) return
    for (let i = this.side > 0 ? 0 : 1; i < 4; i += 2) {
      const station = base + gardenPeaks[i]
      if (before < station && distance >= station && !(this.opened & 1 << i)) {
        this.opened |= 1 << i
        this.since = dt * (distance - station) / (distance - before)
      }
    }
  }
}
