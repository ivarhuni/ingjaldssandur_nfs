import type { DriverId } from './driver-roster'
import type { Profile } from './profile'
import type { Race } from './race'
import { pressed, type RaceTape } from './show/tape'
import type { SkyLight } from './sky'
import type { Drive } from './types'

// The graphics card can lose its picture in the middle of a race, and nothing
// that was painted once comes back with it, so the page has to begin again.
// The race need not: its grid and the buttons pressed since are the race.

/** What the grid was made of. */
export interface RaceParts {
  track: string
  car: string
  driver: DriverId
  /** Whoever sits beside, in a race for two. */
  second?: { car: string, driver: DriverId }
  cup?: { round: number, champion: boolean }
  level: Profile['level']
  assisted: boolean
  manual: boolean
  seed: number
  sky: SkyLight
}
export interface KeptRace extends RaceParts {
  ticks: number
  /** The buttons of each seat (RaceTape.pack). */
  hands: string[]
  /** Where everybody was: the proof that it is the same race again. */
  where: string
}

export const keptKey = 'need-for-sandur.kept-race'
const whereabouts = (race: Race) => race.racers.map(r => r.distance.toFixed(3) + ',' + r.lateral.toFixed(3)).join(' ')

/** True when the race waits in the storage for the next page. */
export function keepRace(storage: Pick<Storage, 'setItem'>, parts: RaceParts, race: Race, tape: RaceTape) {
  const kept: KeptRace = { ...parts, ticks: tape.ticks, hands: tape.pack(), where: whereabouts(race) }
  try {
    storage.setItem(keptKey, JSON.stringify(kept))
    return true
  } catch { return false }
}

/** The race the last page left behind, handed out once. */
export function takeRace(storage: Pick<Storage, 'getItem' | 'removeItem'>): KeptRace | undefined {
  try {
    const raw = storage.getItem(keptKey)
    if (!raw) return
    storage.removeItem(keptKey)
    return JSON.parse(raw) as KeptRace
  } catch { return }
}

/**
 * Drives a race on its grid to where the kept one was. breath lets the loading
 * screen draw now and then, and says whether anybody still waits for it.
 */
export async function driveBack(kept: KeptRace, race: Race, step: (a: Drive, b?: Drive) => void, breath: () => Promise<boolean>) {
  const hands = kept.hands.map(pressed)
  let since = performance.now()
  for (let tick = 0; tick < kept.ticks; tick++) {
    const [a, b] = hands.map(next => next())
    if (!a) return false
    step(a, b)
    if (performance.now() - since < 40) continue
    if (!await breath()) return false
    since = performance.now()
  }
  return whereabouts(race) === kept.where
}
