// G1: every course rule for one circuit (decision 7.2 in
// .studio/t3/tracks/decision.md), on list A alone and on the full list.
// Usage: npx tsx scripts/check-course.ts <id> [--v4|--v5] [--pending] [--lap]
//   --v4, --v5  the card to check; the newest card by default
//   --pending   list pieces of unbuilt kinds as pending (track step a)
//   --lap       also run G3 and the host half of G4; the switch must race
//               the same card: SANDUR_COURSES=5 npx tsx scripts/check-course.ts <id> --v5 --lap
import { courseCard } from '../src/course-cards'
import { checkCourse, formatCourseReport, type Generation } from '../src/course-rules'
import { courseGenerations } from '../src/family-circuits'
import { racingTracks } from '../src/tracks'
import { longLapOne, runHostLap, runLap, twoLapCeiling } from '../test/course-harness'

const args = process.argv.slice(2)
const id = args.find(a => !a.startsWith('--'))
const file = id ? courseGenerations[id] : undefined
if (!id || !file) {
  console.error('Usage: npx tsx scripts/check-course.ts <id> [--v4|--v5] [--pending] [--lap]\nCircuits: ' + Object.keys(courseGenerations).join(', '))
  process.exit(2)
}
const generation: Generation = args.includes('--v4') ? 4 : args.includes('--v5') ? 5 : file.v5 ? 5 : 4
const card = generation === 5 ? file.v5 : file.v4
if (!card) {
  console.error(id + ' has no v5 card yet')
  process.exit(2)
}
let ok = true
for (const list of ['A', 'all'] as const) {
  const report = checkCourse(card, {generation, list, allowPending: args.includes('--pending')})
  console.log(formatCourseReport(report))
  ok &&= report.ok
}
if (args.includes('--lap')) {
  const track = racingTracks.find(t => t.id === id)!
  if (courseCard(track) !== card) {
    console.error('The game races another card of ' + id + '. Set SANDUR_COURSES=' + generation + '.')
    process.exit(2)
  }
  const lap = runLap(track)
  const host = runHostLap(track)
  const s = (v: number | null) => v === null ? 'none' : v.toFixed(1) + ' s'
  console.log('G3: lap one ' + s(lap.lapOne) + (generation === 5 ? ' (long-layout table ' + longLapOne[id] + ' s)' : '') +
    ', two laps ' + s(lap.twoLaps) + ' (ceiling ' + twoLapCeiling + ' s), slowest car ' + lap.slowestLaps.toFixed(2) + ' laps')
  console.log('    carry dips ' + lap.carryDips.length + ', stalls ' + lap.stalls.length + ', ticks at the lateral limit ' + lap.edgeTicks)
  for (const d of lap.planDips) console.log('    ' + d.plan + ' plans ' + d.deficit.toFixed(1) + ' m/s under the floor ' + d.after + ' m after ' + d.piece)
  for (const line of [...lap.carryDips, ...lap.stalls]) console.log('    ' + line)
  const late = host.finished.filter(f => f === null).length
  console.log('G4 host: ' + (host.finished.length - late) + '/' + host.finished.length + ' seats home at tick ' + host.tick + ' of ' + host.deadline + ', largest snapshot ' + host.largest + ' bytes')
  // Today's cards brake under the floor after some ramps; test/course-laps.test.ts grandfathers them.
  ok &&= lap.slowestLaps >= 1 && !lap.carryDips.length && !lap.stalls.length && !lap.edgeTicks && late === 0 &&
    lap.twoLaps !== null && lap.twoLaps <= twoLapCeiling && (generation === 4 || !lap.planDips.length)
}
process.exit(ok ? 0 : 1)
