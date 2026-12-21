import { courseCard } from '../src/course-cards'
import { cars, makeTune } from '../src/cars'
import { courseGeneration } from '../src/family-circuits'
import { handicapFactor, handicapSteps, type Handicap } from '../src/handicap'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'
import type { Drive, Track } from '../src/types'
import { heldAccelerator, runLap } from '../test/course-harness'

// Drives every course at every Tailwind step and prints what went wrong.
//   SANDUR_COURSES=5 npx tsx scripts/sweep-handicap.ts [step ...]
// Four drivers: a small child on the accelerator, the same with the boost
// and a full lock held the wrong way, an expert without help, and an expert
// with the boost. A fault is a stall or a dropped carry inside a set piece,
// a child's car at the fence without steering, or a race without a finish.
const steps = process.argv.length > 2 ? process.argv.slice(2).map(Number) as Handicap[] : handicapSteps
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
let faults = 0
const fault = (text: string) => { faults++; console.log('FAULT ' + text) }

function race(track: Track, step: Handicap, assisted: boolean, pilot: (race: Race) => Drive, car = cars[0]) {
  const race = new Race({ ...track, laps: track === road624 ? 1 : 2 }, car, makeTune(car), false, 'rookie', 1, assisted,
    undefined, undefined, false, undefined, undefined, step)
  const p = race.player
  const pieces = courseCard(track)?.pieces ?? []
  let fence = 0, slow = '', held = false, fastest = 0
  const limit = track.length * 2 / 9 + 60
  while (p.finished === null && race.time < limit) {
    race.step(1 / 120, pilot(race))
    if (!Number.isFinite(p.speed + p.lateral + p.distance)) return { time: null, fence, slow: 'not a number', fastest }
    if (race.countdown > 0) continue
    fastest = Math.max(fastest, p.speed)
    const at = Math.abs(p.lateral) >= p.limit
    if (at && !held) fence++
    held = at
    if (race.time > 10 && p.speed < 5 && !slow) {
      const s = p.distance % track.length
      const piece = pieces.find(q => s >= q.start && s <= q.start + q.span)
      if (piece) slow = piece.id
    }
  }
  return { time: p.finished, fence, slow, fastest }
}

const bends = new Map<Track, Float64Array>()
function bendsOf(track: Track) {
  let data = bends.get(track)
  if (!data) bends.set(track, data = Float64Array.from({ length: Math.ceil(track.length) + 1 }, (_, d) => track.at(d).curvature))
  return data
}

// The analog expert of test/driver-stats.test.ts. It knows how fast the
// boosted car may take a bend, like a person who has learnt it.
function expert(track: Track, boost: boolean) {
  const data = bendsOf(track), descent = track === road624
  const bend = (d: number) => data[descent ? clamp(Math.round(d), 0, data.length - 1) : Math.round(((d % track.length) + track.length) % track.length)]
  return (race: Race): Drive => {
    const p = race.player, wind = handicapFactor(race.handicap)
    const turn = p.car.grip * race.spec.grip * (descent ? 20 : 30), pull = (descent ? .56 : .89) / wind
    const here = bend(p.distance + p.speed * .18)
    let limit = Infinity
    for (let a = 0; a < 140 * wind; a += 7)
      limit = Math.min(limit, Math.sqrt((descent ? .8 : 1) * turn / pull / Math.max(1e-6, Math.abs(bend(p.distance + a + 3))) + (descent ? 20 : 26) * wind * a))
    const braking = p.speed > limit
    const aim = clamp(here * (descent ? 72 : 170), -1.7, 1.7)
    const steer = pull * here * p.speed ** 2 / turn + .2 * (aim - p.lateral) - .115 * p.sideSpeed
    return { ...heldAccelerator, steer: clamp(steer, -1, 1), throttle: Number(!braking), brake: Number(braking),
      boost: boost && p.speed > 15 && limit > p.speed + 5 }
  }
}

const courses = [...racingTracks, ...tracks]
for (const track of courses) {
  for (const step of steps) {
    const label = (racingTracks.includes(track) ? '' : 'valley ') + track.id + ' +' + step
    const child = runLap(track, step)
    for (const dip of child.carryDips) fault(label + ' carry ' + dip)
    for (const stall of child.stalls) fault(label + ' stall ' + stall)
    if (child.edgeTicks) fault(label + ' the held accelerator touched the fence for ' + child.edgeTicks + ' ticks')
    const worst = child.planDips.filter(d => d.plan === 'assist').reduce((n, d) => Math.max(n, d.deficit), 0)
    const lock = race(track, step, true, () => ({ ...heldAccelerator, steer: 1, boost: true }))
    const clean = race(track, step, false, expert(track, false)), fast = race(track, step, false, expert(track, true))
    for (const [name, run] of Object.entries({ lock, clean, fast })) {
      if (run.time === null) fault(label + ' ' + name + ' never finished')
      if (run.slow) fault(label + ' ' + name + ' stalled in ' + run.slow)
    }
    if (child.twoLaps === null) fault(label + ' the child never finished')
    console.log(label.padEnd(25) + [child.twoLaps, lock.time, clean.time, fast.time].map(t => (t?.toFixed(1) ?? '-').padStart(8)).join('') +
      '  fence ' + [child.edgeTicks, lock.fence, clean.fence, fast.fence].join('/') + '  top ' + (fast.fastest * 3.6).toFixed(0) +
      '  assist dip ' + worst.toFixed(2))
  }
}
for (const step of steps) {
  const runs = [
    race(road624, step, true, () => heldAccelerator),
    race(road624, step, true, () => ({ ...heldAccelerator, boost: true, steer: 1 })),
    race(road624, step, false, expert(road624, false)),
    race(road624, step, false, expert(road624, true)),
  ]
  runs.forEach((r, i) => { if (r.time === null) fault('road624 +' + step + ' driver ' + i + ' never finished') })
  console.log(('road624 +' + step).padEnd(25) + runs.map(t => (t.time?.toFixed(1) ?? '-').padStart(8)).join('') +
    '  fence ' + runs.map(r => r.fence).join('/') + '  top ' + (runs[3].fastest * 3.6).toFixed(0) + '  length ' + road624.length)
}
console.log('generation ' + courseGeneration + ', ' + courses.length + ' courses, steps ' + steps.join(' ') + ', faults ' + faults)
process.exitCode = faults ? 1 : 0
