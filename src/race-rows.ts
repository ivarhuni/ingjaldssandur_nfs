import { isRacingTrack } from './tracks'
import type { Track } from './types'

type Line = 'cogs' | 'centre' | 'left' | 'right' | 'split' | 'bank'
export interface RaceRow {
  distance: number
  line: Line
}

// Left and right reserve the quick branch through a pair of gentle bends.
// A split is an open row with a central strip between two cogs. A bank
// offers a wide exit past mud on the far shoulder.
const raceLines: Record<string, readonly Line[]> = {
  brekka:        ['cogs','centre','right','split','cogs','bank','centre','split','cogs','left','centre'],
  astun:         ['cogs','centre','split','left','cogs','centre','bank','right','split','centre'],
  saebol:        ['cogs','centre','bank','split','cogs','left','centre','split','right','cogs','centre'],
  hraun:         ['cogs','centre','cogs','bank','right','split','centre','left','cogs','bank','centre'],
  vonarland:     ['cogs','centre','left','split','centre','cogs','bank','split','right','centre'],
  'saebol-1':    ['cogs','centre','right','centre','cogs','split','centre','bank','split','left','cogs'],
  alfadalur:     ['cogs','centre','left','bank','split','cogs','right','centre','split','centre','cogs'],
  'saebol-3':    ['cogs','centre','right','split','bank','centre','cogs','split','centre','left','cogs'],
  villingadalur: ['cogs','centre','bank','cogs','split','left','centre','cogs','right','split','centre'],
  hals:          ['cogs','centre','cogs','right','bank','centre','split','cogs','left','bank','centre'],
  airport:       ['cogs','centre','split','cogs','left','centre','bank','split','right','centre','cogs'],
}

// Lap-relative stations are shared by the drivers, pickups and course art.
// Leave the grid and the last sprint of the lap free of obstacles.
export const firstRaceRow = 85
export function raceRows(track: Track): readonly RaceRow[] {
  if (!isRacingTrack(track)) return []
  const lines = raceLines[track.id]
  const pitch = (track.length - firstRaceRow - 200) / (lines.length - 1)
  return lines.map((line, i) => ({distance: firstRaceRow + pitch * i, line}))
}
