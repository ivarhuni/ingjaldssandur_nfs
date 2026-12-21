import type { DriverId } from './driver-roster'
import type { Handicap } from './handicap'
import type { Race } from './race'
import type { Drive, Tune } from './types'

// Both cameras see their own driver at index zero. Only the original grid
// runs its opponents, resolves contacts and advances the shared item pools.
export class SplitRace {
  readonly second: Race

  constructor(readonly first: Race, secondTune: Tune, secondDriver?: DriverId, secondHandicap?: Handicap) {
    this.second = first.addLocalDriver(secondTune, secondDriver, secondHandicap)
  }

  get done() {
    return this.first.player.finished !== null && this.second.player.finished !== null
  }

  step(dt: number, a: Drive, b: Drive) {
    if (!this.done) this.first.step(dt, a, b)
  }
}
