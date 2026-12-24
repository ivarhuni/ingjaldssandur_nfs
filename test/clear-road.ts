import type { Race } from '../src/race'

// For a script that drives by the metre: the others are over the line and out
// of the way, so nobody bumps it, covers it or takes its prize.
export function clearRoad(race: Race) {
  for (const racer of race.racers) if (racer !== race.player) racer.finished = 0
  return race
}
