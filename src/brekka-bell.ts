import { jumpLip } from './race-jumps'
import { raceStunts } from './race-stunts'
import type { Track } from './types'

type Side = -1 | 0 | 1
export interface BellPose {
  readonly lap: number
  readonly at: number
  readonly side: Side
  readonly locked: boolean
  readonly invited: Side
  readonly mask: number
  readonly result: 'caught' | 'repeat' | 'miss' | undefined
  readonly elapsed: number
  readonly resultAge: number
  readonly choiceAge: number
}

// Call with the button, answer with the steering. Ignore the bottle
// level, auto braking, item boosts and who got to the pickup first.
export class BrekkaBell implements BellPose {
  lap = 0
  at = 0
  side: Side = 0
  locked = false
  mask = 0
  result: BellPose['result']
  elapsed = 0
  resultAge = 0
  choiceAge = 0
  readonly lip: number
  private last?: number
  private interrupted = false

  constructor(private readonly track: Track) {
    const ramp = raceStunts(track).jumps[0]
    this.lip = ramp.start + (ramp.end - ramp.start) * jumpLip
  }

  get invited(): Side {
    return this.mask === 1 ? 1 : this.mask === 2 ? -1 : 0
  }

  breakPath() {
    if ((this.at < 290 && !this.side) || this.result) return
    this.interrupted = true
    this.side = 0
    this.locked = false
  }

  step(before: number, distance: number, branch: number, held: boolean, dt: number) {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    if (!Number.isFinite(distance) || !Number.isFinite(before)) return this.breakPath()
    const lap = Math.floor(distance / this.track.length)
    const continuous = lap > this.lap || this.last === undefined || this.last === before
    this.last = distance
    if (lap < this.lap) return this.breakPath()
    if (lap > this.lap) {
      this.lap = lap
      this.side = 0
      this.locked = this.interrupted = false
      this.result = undefined
      this.elapsed = this.resultAge = this.choiceAge = 0
    }
    const base = lap * this.track.length
    this.at = distance - base
    if (this.side) this.choiceAge += dt
    if (this.result) {
      this.elapsed += dt
      this.resultAge += dt
      return
    }
    if (this.interrupted || (!this.side && distance < base + 290)) return
    if (!continuous || distance < before || distance - before > Math.max(2, 150 * dt)) {
      return this.breakPath()
    }

    // Compare in race metres so an exact later-lap lip still counts on
    // the tick it was reached. The command can change even when stopped.
    const lip = base + this.lip
    if (!this.locked) {
      if (before >= lip) return
      const side = held ? 1 : -1
      if (side !== this.side) this.choiceAge = 0
      this.side = side
      if (distance < lip) return
      this.locked = true
      this.elapsed = dt * (distance - lip) / (distance - before)
    } else this.elapsed += dt

    // Inside the committed part of the first fork, before the strip.
    const gate = base + 630
    if (before >= gate || distance < gate) return
    this.resultAge = dt * (distance - gate) / (distance - before)
    const bit = this.side === -1 ? 1 : 2
    this.result = branch !== this.side ? 'miss' : this.mask & bit ? 'repeat' : 'caught'
    if (this.result === 'caught') this.mask |= bit
  }
}
