import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { Cup } from '../src/cup'
import { CupFinishes, finishesKey } from '../src/cup-finishes'
import { cupRoutes } from '../src/cup-routes'
import type { Track } from '../src/types'

function storage(from: Record<string, string> = {}) {
  const entries = new Map(Object.entries(from))
  return { entries, getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value) } }
}
/** behind: how many of the field are home before each seat of the sofa. */
function drive(cup: Cup, behind: number[]) {
  const track = cup.raceTrack
  const racers = [cup.player, ...cup.rivals].map((car, seat) => ({ car, distance: track.length * track.laps,
    finished: seat < behind.length ? 100 + behind[seat] * 10 + seat * .5 + 5 : 100 + (seat - behind.length + 1) * 10 }))
  cup.record({ track, player: racers[0], racers })
}
function whole(route: readonly Track[], behind: number[]) {
  const cup = new Cup(cars[0], route, 'rookie', false, behind.length > 1 ? cars[1] : undefined, behind.length > 1 ? 'joi' : undefined, 'aron')
  for (let i = 0; i < 3; i++) { drive(cup, behind); cup.next() }
  assert.ok(cup.complete)
  return cup
}

test('a finished cup leaves its place and points, for one and for two apart, and the best stays', () => {
  const store = storage(), book = new CupFinishes(() => store), [takeoff, fair] = cupRoutes
  assert.ok(book.all(false).every(({ finish }) => !finish))
  const third = whole(takeoff.tracks, [2]), mine = third.standings.find(row => row.player)!
  book.record(third)
  assert.deepEqual(book.of('takeoff', false), { place: mine.place, points: mine.points })
  assert.equal(mine.place, 3)
  assert.equal(book.of('takeoff', true), undefined)
  book.record(whole(takeoff.tracks, [6]))
  assert.equal(book.of('takeoff', false)?.place, 3)
  book.record(whole(takeoff.tracks, [0]))
  assert.deepEqual(book.of('takeoff', false), { place: 1, points: 90 })
  // For two it is the better one of the sofa, whichever seat that is.
  const both = whole(fair.tracks, [5, 1]), best = both.standings.find(row => row.player)!
  book.record(both)
  assert.equal(best.seat, 1)
  assert.deepEqual(new CupFinishes(() => store).of('fair', true), { place: best.place, points: best.points })
  assert.deepEqual(new CupFinishes(() => store).all(false).filter(c => c.finish).map(c => c.id), ['takeoff'])
})

test('a cup that is not over leaves nothing, and the family\'s own rounds have a place of their own', () => {
  const store = storage(), book = new CupFinishes(() => store)
  const cup = new Cup(cars[0], cupRoutes[0].tracks)
  drive(cup, [0])
  book.record(cup)
  assert.equal(store.entries.size, 0)
  book.record(whole([...cupRoutes[0].tracks].reverse(), [0]))
  assert.equal(book.of('custom', false)?.place, 1)
  assert.ok(book.all(false).every(({ finish }) => !finish))
})

test('damaged rows are thrown away and a newer cup is carried', () => {
  const store = storage({ [finishesKey]: JSON.stringify({ '1/takeoff': { place: 0, points: 4 }, '1/fair': { place: 2, points: '70' }, '3/shell': { place: 1, points: 90 },
    '1/bridge': { place: 2, points: 70 }, '1/a-newer-cup': { place: 1, points: 80 } }) })
  const book = new CupFinishes(() => store)
  assert.deepEqual(book.all(false).filter(c => c.finish).map(c => c.id), ['bridge'])
  book.record(whole(cupRoutes[2].tracks, [0]))
  assert.deepEqual(Object.keys(JSON.parse(store.entries.get(finishesKey)!)).sort(), ['1/a-newer-cup', '1/bridge', '1/shell'])
})
