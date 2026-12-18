import { courseCard, type CourseCard, type CoursePiece } from './course-cards'
import { cardRows, raceRows, type RaceRow } from './race-rows'
import type { Track } from './types'

interface Section { start: number; end: number }
export interface ForkSection extends Section { fastSide: -1 | 1 }
interface Course {
  forks: readonly ForkSection[]
  jumps: readonly Section[]
  fords: readonly Section[]
  loops: readonly Section[]
}

// Festival installations come from the course card, in lap order. A card
// that lists its forks keeps them; otherwise each left or right item row
// opens a fork 72 m either side of the row.
const empty: Course = {forks:[],jumps:[],fords:[],loops:[]}
const layouts = new WeakMap<Track['at'], Course>()
const section = ({start, span}: CoursePiece): Section => ({start, end:start+span})

export function rowForks(rows: readonly RaceRow[]): ForkSection[] {
  const forks: ForkSection[] = []
  for (const {line,distance} of rows) {
    if (line==='left' || line==='right') {
      forks.push({start:distance-72, end:distance+72, fastSide:line==='left' ? -1 : 1})
    }
  }
  return forks
}

// The forks of any card on a lap of the given length, raced or not.
export function cardForks(card: Pick<CourseCard, 'rows' | 'forks'>, length: number): ForkSection[] {
  return card.forks ? card.forks.map(({start, end, fastSide}) => ({start, end, fastSide})) : rowForks(cardRows(card.rows, length))
}

export function raceStunts(track: Track): Course {
  const known = layouts.get(track.at)
  if (known) return known
  const card = courseCard(track)
  const rows = card ? raceRows(track) : []
  if (!card || !rows.length) return empty
  const forks = card.forks ? cardForks(card, track.length) : rowForks(rows)
  const of = (kind: CoursePiece['kind']) => card.pieces.filter(p => p.kind===kind).map(section)
  const layout = {forks, jumps:of('air'), fords:of('ford'), loops:of('orbit')}
  layouts.set(track.at, layout)
  return layout
}
