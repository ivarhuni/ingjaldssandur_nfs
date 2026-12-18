import { featureAnchor } from './course-cards'
import { itemTime, type RaceItems } from './race-items'
import type { Racer } from './types'

// The line belongs to the car, not the boost strip just before it. Observe
// one uninterrupted approach per lap, including the run up to the line.
const gate = featureAnchor('saebol-1.gulls', 'gulls.line')
const watch = gate - 30, late = gate + 70, leave = gate + 160
export class FarmGulls {
  active = false
  interrupted = false
  interruptedAt = 0
  elapsed = 0
  private visit = -1
  private approaching = false
  private knocked = false
  private last?: number
  private side = 0

  constructor(private readonly length: number) {}

  // Use the contact itself rather than the fading camera shake left by
  // an earlier hit. A second impact can be smaller than the first.
  knock() {
    this.knocked = true
  }

  private clear() {
    this.approaching = this.active = this.interrupted = false
    this.elapsed = this.interruptedAt = 0
  }

  breakPath() {
    this.clear()
    this.knocked = true
  }

  step(before: number, lateral: number, player: Racer, items: RaceItems, dt: number) {
    if (!(dt > 0)) return
    const d = player.distance
    const continuous = this.last === undefined || (before === this.last && lateral === this.side)
    this.last = d
    this.side = player.lateral
    const hit = this.knocked || items.playerIndex === 0 && items.player.hit === itemTime.hit
    this.knocked = false
    if (!Number.isFinite(d)) return this.clear()
    const lap = Math.floor(d / this.length)
    const base = lap * this.length
    if (lap < this.visit || d < base + watch || d >= base + leave) return this.clear()
    if (lap > this.visit) {
      this.clear()
      this.visit = lap
      this.approaching = before <= base + watch
    }
    // A rear contact can move the driver back by the overlap, even if
    // neither car takes a hit. Allow up to the widest pair plus yaw.
    const pushedBack = d < before
    if (!continuous || !items.enabled || items.playerIndex !== 0 || !Number.isFinite(dt) ||
        !(d >= before - 3 && d - before <= Math.max(2, 150 * dt)) ||
        !(Math.abs(player.lateral - lateral) <= Math.max(2, 30 * dt))) return this.clear()
    if (this.active || this.interrupted) {
      // Keep time for a smooth departure. Another knock cannot restart it.
      this.elapsed += dt
      if (this.active && (pushedBack || (hit && before <= base + late))) {
        this.active = false
        this.interrupted = true
        this.interruptedAt = this.elapsed
      }
      return
    }
    if (hit || pushedBack) return this.clear()
    const line = base + gate
    if (!this.approaching || before >= line || d < line) return
    this.approaching = false
    const x = lateral + (player.lateral - lateral) * ((line - before) / (d - before))
    this.active = Math.abs(x) <= 2.4
  }
}
