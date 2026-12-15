import { bridge, descentLength } from './descent'
import type { Race } from './race'
import type { Tune } from './types'

export const checkpoints = [
  { at: 3941, name: 'Switchbacks' },
  { at: bridge, name: 'Áin' },
  { at: descentLength, name: 'Finish' },
] as const

export interface StageBest {
  kit: Tune['kit']
  splits: number[] // Cumulative elapsed milliseconds, including the finish.
}

export function validBest(value: unknown): value is StageBest {
  if (!value || typeof value !== 'object') return false
  const {kit,splits} = value as Partial<StageBest>
  return !!kit && ['street','rally','turbo'].includes(kit) && Array.isArray(splits) &&
    splits.length === checkpoints.length &&
    splits.every((v,i) => Number.isSafeInteger(v) && v > (i ? splits[i-1] : 0))
}

export function timeGap(ms: number) {
  return (ms < 0 ? '−' : ms > 0 ? '+' : '') + (Math.abs(ms)/1000).toFixed(3) + ' s'
}

// Sample on physics ticks. Two runs that display the same millisecond tie.
export class StageClock {
  private metres = 0
  private elapsed = 0
  readonly splits: number[] = []
  sample(race: Pick<Race, 'player'|'time'>) {
    const {distance} = race.player
    const i = this.splits.length, point = checkpoints[i]
    if (point && distance >= point.at && distance > this.metres) {
      const t = (point.at - this.metres) / (distance - this.metres)
      this.splits.push(Math.round(1000 * (this.elapsed + t * (race.time - this.elapsed))))
    }
    this.metres = distance
    this.elapsed = race.time
    return this.splits.length > i ? point : undefined
  }
  store(records: Record<string, StageBest>, car: string, kit: Tune['kit']) {
    const previous = records[car]
    if (this.splits.length !== checkpoints.length ||
        (previous && previous.splits[2] <= this.splits[2])) return false
    records[car] = {kit, splits: this.splits.slice()}
    return true
  }
}
