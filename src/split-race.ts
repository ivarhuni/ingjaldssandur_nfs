import type { DriverId } from './driver-roster'
import type { Handicap } from './handicap'
import type { Race } from './race'
import type { Drive, Tune } from './types'

/** Once one is home: so many seconds may the other car stand with nobody at its pedals. */
export const still = 10
/** Then a bar runs down for ten more, and after that the race is over for both. */
export const patience = still + 10

// Both cameras see their own driver at index zero. Only the original grid
// runs its opponents, resolves contacts and advances the shared item pools.
export class SplitRace {
  readonly second: Race

  constructor(readonly first: Race, secondTune: Tune, secondDriver?: DriverId, secondHandicap?: Handicap) {
    this.second = first.addLocalDriver(secondTune, secondDriver, secondHandicap)
  }

  private idle = 0

  get done() {
    return this.first.player.finished !== null && this.second.player.finished !== null || this.idle >= patience
  }
  /** 1 as long as the one still out there drives. When nobody does the bar runs down to 0, and then the race is over for both. */
  get waiting() { return Math.min(1, Math.max(0, (patience - this.idle) / (patience - still))) }

  step(dt: number, a: Drive, b: Drive) {
    if (this.done) return
    this.first.step(dt, a, b)
    const one = this.first.player, two = this.second.player
    if ((one.finished === null) === (two.finished === null)) return
    this.idle = one.finished === null && (one.speed > 3 || a.throttle > .2) || two.finished === null && (two.speed > 3 || b.throttle > .2) ? 0 : this.idle + dt
  }
}
