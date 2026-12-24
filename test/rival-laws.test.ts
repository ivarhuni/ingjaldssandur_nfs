import assert from 'node:assert/strict'
import test from 'node:test'
import { drive, races, type HandName, type RaceOptions, type RaceRow } from '../scripts/race-log'
import { racingTracks } from '../src/tracks'

// The laws of the field, over whole races on every course: distances are folded
// around the people on the sofa, the order is earned. One grid each in the usual
// run, three with SANDUR_RACE_SWEEP=1. When one of these fails after a change to
// the driving, fit the field again: npx tsx scripts/race-log.ts --fit club
const sweep = process.env.SANDUR_RACE_SWEEP === '1'
const seeds = sweep ? [624, 625, 626] : [624], tracks = racingTracks.map(t => t.id)
const kept = new Map<string, Promise<RaceRow[]>>()
function run(hand: HandName, options: RaceOptions = {}, on = tracks, grids = seeds) {
  const key = JSON.stringify([hand, options, on, grids])
  if (!kept.has(key)) kept.set(key, races({ tracks: on, hands: [hand], seeds: grids, options }, 4))
  return kept.get(key)!
}
const mean = (rows: readonly RaceRow[], f: (r: RaceRow) => number) => rows.reduce((n, r) => n + f(r), 0) / rows.length
const people: readonly HandName[] = sweep ? ['pedal', 'child', 'afi', 'rookie', 'club', 'pro'] : ['pedal', 'child', 'club']

test('nobody with help comes home below fourth, and the pedal alone wins races', async () => {
  for (const hand of ['pedal', 'child'] as const) {
    const rows = await run(hand)
    for (const r of rows) assert.ok(r.place <= (hand === 'pedal' ? 4 : 5), hand + ' was ' + r.place + 'th on ' + r.track + ' ' + r.seed)
    const wins = rows.filter(r => r.place === 1).length / rows.length
    assert.ok(wins >= .4 && wins <= .95, hand + ' won ' + (wins * 100).toFixed(0) + ' percent')
  }
})

test('the same hands in a slower car never get a better average place', async () => {
  // Three grids always: since a hit is a flight through the air, one unlucky race of eleven weighs more than four percent of speed.
  const grids = [624, 625, 626]
  for (const hand of sweep ? ['child', 'club', 'pro'] as const : ['club'] as const) {
    const fair = mean(await run(hand, {}, tracks, grids), r => r.place), slow = mean(await run(hand, { slow: .04 }, tracks, grids), r => r.place)
    assert.ok(slow >= fair, hand + ' was ' + slow.toFixed(2) + ' in the slow car and ' + fair.toFixed(2) + ' in the good one')
  }
})

test('nobody sees a rubber band, and there is none on the last stretch', async () => {
  for (const hand of people) {
    const rows = await run(hand)
    assert.ok(mean(rows, r => r.hidden) < .01, hand + ' could see one for ' + mean(rows, r => r.hidden))
    for (const r of rows) assert.ok(r.lateHidden < .001, hand + ' on ' + r.track + ' saw help at the line')
  }
})

test('there is somebody to race from the first bend to the last', async () => {
  for (const hand of people) {
    // Three grids for the one without help: from grid to grid he is alone for 2.6 to 6.5 percent of a race.
    const rows = await run(hand, {}, tracks, hand === 'club' ? [624, 625, 626] : seeds)
    assert.ok(mean(rows, r => r.alone) < .06, hand + ' was alone ' + mean(rows, r => r.alone))
    assert.ok(mean(rows, r => r.empty) < .25, hand + ' had empty stretches ' + mean(rows, r => r.empty))
    assert.ok(mean(rows, r => r.changes) > 6, hand + ' changed places ' + mean(rows, r => r.changes))
  }
})

test('three cars close in front of a person are a rare sight', async () => {
  for (const hand of people) assert.ok(mean(await run(hand), r => r.crowd) < .07, hand + ' stood behind a wall of cars')
})

test('somebody stays near a child who plays in the heath', async () => {
  // Three grids always, as above: one race in thirty is unlucky, and with a single grid that one alone would speak for a circuit.
  const rows = await run('wanderer', {}, sweep ? tracks : ['brekka', 'hals', 'saebol'], [624, 625, 626])
  for (const r of rows) assert.ok(r.heath.seconds > 5, r.track + ': ' + r.heath.seconds + ' s in the heath')
  assert.ok(mean(rows, r => r.heath.near) > .93, 'near for ' + mean(rows, r => r.heath.near))
  // Three quarters of an hour of racing in the heath: third on average, and one race in thirty ends below sixth.
  // Nine races can only count whole ones: one of them may, and nobody is ever among the last four.
  const late = rows.filter(r => r.place > 6)
  assert.ok(mean(rows, r => r.place) < 4 && late.length <= Math.max(1, rows.length * .07), late.map(r => r.track + ' ' + r.place).join())
  assert.ok(rows.every(r => r.place <= 8), rows.map(r => r.track + ' ' + r.place).join())
})

test('the same seed is the same race', () => {
  const a = drive('astun', 'child', 7), b = drive('astun', 'child', 7), c = drive('astun', 'child', 8)
  assert.deepEqual(b, a)
  assert.notDeepEqual(c.places, a.places)
})

test('two on one sofa stay in each other’s sight', async () => {
  const rows = await races({ tracks: sweep ? tracks : ['brekka', 'hals', 'saebol'], hands: ['child+afi'], seeds, options: {} }, 3)
  assert.ok(mean(rows, r => r.mate!.near) > .8, 'within 60 m for ' + mean(rows, r => r.mate!.near))
  for (const r of rows) assert.ok(r.mate!.home! < 160, r.track + ' ' + r.mate!.home + ' m at the line')
})
