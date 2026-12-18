import { featureLink } from './course-cards'
import type { ItemGate, RaceItems } from './race-items'
import { raceRows } from './race-rows'
import type { Racer, Track } from './types'

// One performance per lap on Sæból 3. Nothing about the wagon feeds
// back into inventory, steering or the clock.
export class FarmParade {
  act: 0 | 1 | 2 = 0
  elapsed = 0
  private readonly strip?: ItemGate
  private readonly crates: ItemGate[]
  private lap = 0
  private spent = false
  private recovering = false
  private last?: number
  // The wagon closes its show at the first ford.
  private readonly ford = featureLink('saebol-3.parade', 'parade.ford')?.start ?? NaN

  constructor(private readonly track: Track, gates: readonly ItemGate[]) {
    const line = raceRows(track).find(row => row.line === 'split')?.distance
    this.strip = gates.find(g => g.distance === line && g.kind === 'pad')
    this.crates = gates.filter(g => g.distance === line && g.kind === 'crate')
  }

  breakPath() {
    this.recovering = true
    this.clear()
  }

  private clear() {
    this.act = 0
    this.elapsed = 0
  }

  step(before: number, lateral: number, player: Racer, items: RaceItems, dt: number) {
    if (!(dt > 0) || !this.strip) return
    const d = player.distance
    const continuous = !this.recovering && (this.last === undefined || this.last === before)
    this.last = d
    this.recovering = false
    if (!Number.isFinite(d)) return this.clear()
    const lap = Math.floor(d / this.track.length)
    if (lap < this.lap) return this.clear()
    if (lap > this.lap) {
      this.lap = lap
      this.spent = false
      this.clear()
    }
    const base = lap * this.track.length
    const line = base + this.strip.distance
    // A reset onto the strip can leave riddenPad set until its far edge.
    // Retire that visit, including any attempt to back up and cross again.
    if (!continuous || !items.enabled || items.playerIndex !== 0 || !Number.isFinite(dt) ||
        !(d >= before && d - before <= Math.max(2, 150 * dt)) ||
        !(Math.abs(player.lateral - lateral) <= Math.max(2, 30 * dt))) {
      if (Math.max(d, before) >= line - this.strip.length / 2 - 1) this.spent = true
      return this.clear()
    }
    if (d >= base + this.ford) return this.clear()
    if (this.act) {
      this.elapsed += dt
      return
    }
    if (this.spent || before >= line || d < line) return
    this.spent = true
    // The item simulation retains an actual strip ride across the row.
    // A magnet or a full pocket can make a pickup disagree with the lane.
    if (items.riddenPad === this.strip) {
      this.act = 2
      return
    }
    const x = lateral + (player.lateral - lateral) * ((line - before) / (d - before))
    for (const crate of this.crates) {
      if (Math.abs(x - crate.lateral) <= crate.width / 2) this.act = 1
    }
  }
}
