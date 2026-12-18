import { courseCard, type CourseRows, type RowLine } from './course-cards'
import type { Track } from './types'

export interface RaceRow {
  distance: number
  line: RowLine
}

// Left and right reserve the quick branch through a pair of gentle bends.
// A split is an open row with a central strip between two cogs. A bank
// offers a wide exit past mud on the far shoulder. Each card lists its rows.

// Lap-relative stations are shared by the drivers, pickups and course art.
// Leave the grid and the last sprint of the lap free of obstacles.
export const firstRaceRow = 85
export function raceRows(track: Track): readonly RaceRow[] {
  const rows = courseCard(track)?.rows
  return rows ? cardRows(rows, track.length) : []
}

// The first of rows sorted by station at or after a lap station;
// rows.length when every row lies before it.
export function rowAfter(rows: readonly { readonly distance: number }[], at: number) {
  let low = 0, high = rows.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (rows[middle].distance < at) low = middle + 1
    else high = middle
  }
  return low
}

// The row of rows sorted by station nearest a lap station, the later of
// two at the same distance; -1 with no rows.
export function nearestRow(rows: readonly { readonly distance: number }[], at: number) {
  const next = rowAfter(rows, at)
  if (next === 0) return rows.length ? 0 : -1
  if (next === rows.length) return next - 1
  return at - rows[next - 1].distance < rows[next].distance - at ? next - 1 : next
}

// The rows of any card on a lap of the given length, raced or not. Placed
// rows keep their stations; an even grid shares one pitch.
export function cardRows(rows: CourseRows, length: number): RaceRow[] {
  if ('stations' in rows) return rows.stations.map(({distance, line}) => ({distance, line}))
  const { first, clear, lines } = rows
  const pitch = (length - first - clear) / (lines.length - 1)
  return lines.map((line, i) => ({distance: first + pitch * i, line}))
}
