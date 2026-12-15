import { raceRows } from './race-rows'
import type { Track } from './types'

interface Section { start: number; end: number }
export interface ForkSection extends Section { fastSide: -1 | 1 }
interface Course {
  forks: readonly ForkSection[]
  jumps: readonly Section[]
  fords: readonly Section[]
  loops: readonly Section[]
}

// Fictional festival installations, in lap metres. Keep landings away from
// the next decision. Shallows are temporary splash runs, not surveyed roads
// through Áin. The bridge near Brekka remains the crossing.
type Beat = [start: number, span: number]
interface Card { jumps: Beat[]; fords: Beat[]; loop?: Beat }
const cards: Record<string, Card> = {
  brekka:         { jumps:[[417,114],[2420,120]], fords:[[1372,46]], loop:[996,186] },
  astun:          { jumps:[[449,132],[1600,112]], fords:[[1104,46],[2266,62]] },
  saebol:         { jumps:[[1032,140],[1854,106]], fords:[[516,58],[2551,66]] },
  hraun:          { jumps:[[735,122],[2700,138]], fords:[[467,44],[1850,54]], loop:[1542,186] },
  vonarland:      { jumps:[[422,126],[1288,115]], fords:[[996,45],[1620,58]] },
  'saebol-1':     { jumps:[[1290,132],[2130,141]], fords:[[430,64],[1650,55]] },
  alfadalur:      { jumps:[[1048,111],[2720,134]], fords:[[795,54],[2180,45]], loop:[1264,190] },
  'saebol-3':     { jumps:[[420,115],[1568,141]], fords:[[1093,52],[2160,60]] },
  villingadalur:  { jumps:[[750,133],[1854,123]], fords:[[455,46],[2514,62]] },
  hals:           { jumps:[[435,141],[1330,116]], fords:[[1120,44],[2536,64]] },
  airport:        { jumps:[[1370,133],[2850,138]], fords:[[824,52]], loop:[416,200] },
}
const empty: Course = {forks:[],jumps:[],fords:[],loops:[]}
const layouts = new WeakMap<Track['at'], Course>()
const section = ([start, span]: Beat): Section => ({start, end:start+span})

export function raceStunts(track: Track): Course {
  const known = layouts.get(track.at)
  if (known) return known
  const card = cards[track.id]
  const rows = card && raceRows(track)
  if (!rows?.length) return empty
  const forks: ForkSection[] = []
  for (const {line,distance} of rows) {
    if (line==='left' || line==='right') {
      forks.push({start:distance-72, end:distance+72, fastSide:line==='left' ? -1 : 1})
    }
  }
  const layout = {forks, jumps:card.jumps.map(section), fords:card.fords.map(section),
    loops:card.loop ? [section(card.loop)] : []}
  layouts.set(track.at, layout)
  return layout
}
