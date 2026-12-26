import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Cup, defaultCup } from '../src/cup'
import type { DriverId } from '../src/driver-roster'
import { DriverTimes, timesKey } from '../src/driver-times'
import type { Handicap } from '../src/handicap'
import { circuitRecords, readProfile, record, type CourseVersion } from '../src/profile'
import { Race } from '../src/race'
import { racingTracks } from '../src/tracks'
import { SplitRace } from '../src/split-race'

function storage(from: Record<string, string> = {}) {
  const entries = new Map(Object.entries(from))
  return { entries, getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value) }, removeItem: (key: string) => { entries.delete(key) } }
}
const [brekka] = racingTracks
const seat = (driverId: DriverId | undefined, finished: number | null, more: { assisted?: boolean, handicap?: Handicap, track?: typeof brekka, car?: string } = {}) =>
  ({ track: brekka, driverId, assisted: false, handicap: 0 as Handicap, ...more, player: { finished, car: { id: more.car ?? 'cx30' } } })
const saved = (store: ReturnType<typeof storage>) => JSON.parse(store.entries.get(timesKey) ?? '{}')

test('each driver keeps one best time for each circuit and board, and it is read back', () => {
  const store = storage(), times = new DriverTimes(() => store)
  assert.deepEqual(times.faces('brekka', false), [])
  assert.deepEqual(times.record(seat('aron', 200), seat('joi', 190, { car: 'volvo' })), ['aron', 'joi'])
  assert.deepEqual(times.record(seat('aron', 210)), [])
  assert.deepEqual(times.record(seat('aron', 195, { car: 'massey' })), ['aron'])
  times.record(seat('aron', 150, { assisted: true }))
  times.record(seat('aron', 300, { track: racingTracks[1] }))
  const back = new DriverTimes(() => store)
  assert.deepEqual(back.faces('brekka', false), [{ driver: 'joi', time: 190, car: 'volvo' }, { driver: 'aron', time: 195, car: 'massey' }])
  assert.deepEqual(back.faces('brekka', true), [{ driver: 'aron', time: 150, car: 'cx30' }])
  assert.equal(back.of(racingTracks[1].id, 'aron', false)?.time, 300)
})

test('a time with Meðbyr counts for the faces, says so, and never touches the record of the family', () => {
  const store = storage(), times = new DriverTimes(() => store)
  times.record(seat('aron', 180, { handicap: 20 }))
  assert.deepEqual(times.of('brekka', 'aron', false), { time: 180, car: 'cx30', wind: 20 })
  times.record(seat('aron', 180))
  assert.deepEqual(times.of('brekka', 'aron', false), { time: 180, car: 'cx30' }, 'the same time without help is the better one')
  times.record(seat('aron', 180, { handicap: 20 }))
  assert.equal(times.of('brekka', 'aron', false)?.wind, undefined)
})

test('whoever did not come in, sat without a name or drove another distance leaves no time', () => {
  const store = storage(), times = new DriverTimes(() => store)
  assert.deepEqual(times.record(seat('aron', null), seat('joi', 201), undefined), ['joi'])
  times.record(seat(undefined, 100), seat('aron', 0), seat('aron', NaN), seat('aron', 90, { track: { ...brekka, laps: 1 } }))
  assert.deepEqual(times.faces('brekka', false).map(f => f.driver), ['joi'])
})

test('a real race for one, a real race for two and a round of the Cup are written, a turn of Pass & play is not', () => {
  const car = cars[0], other = cars[1], tune = makeTune(car), store = storage(), times = new DriverTimes(() => store)
  const one = new Race(brekka, car, tune, false, 'rookie', 0, false, undefined, undefined, undefined, undefined, 'eyrun')
  one.player.finished = 222
  assert.deepEqual(times.record(one), ['eyrun'])
  const cup = new Cup(car, defaultCup(), 'rookie', false, other, 'joi', 'aron')
  const first = new Race(cup.raceTrack, car, tune, false, cup.level, 0, false, cup.rivals, undefined, false, undefined, 'aron', 20)
  const two = new SplitRace(first, makeTune(other), 'joi')
  first.player.finished = 211
  assert.deepEqual(times.record(first, two.second), ['aron'], 'the one still out there has no time yet')
  two.second.player.finished = 215
  assert.deepEqual(times.record(first, two.second), ['joi'])
  assert.deepEqual(times.faces(cup.track.id, false).map(f => [f.driver, f.car, f.wind]),
    [['aron', car.id, 20], ['joi', other.id, undefined], ['eyrun', car.id, undefined]])
  const turn = new Race(brekka, car, tune, false, 'rookie', 1, false, undefined, undefined, undefined, undefined, 'halla')
  turn.player.finished = 70
  assert.equal(turn.track.laps, 1)
  assert.deepEqual(times.record(turn), [])
})

test('damaged rows are thrown away one by one and the good ones stay', () => {
  const good = { time: 170, car: 'cx30' }
  const store = storage({ [timesKey]: JSON.stringify({ '5/alone/brekka/aron': good, '5/alone/brekka/joi': { time: -4, car: 'cx30' },
    '5/alone/brekka/halli': { time: '170', car: 'cx30' }, '5/alone/brekka/betty': null, '5/alone/brekka/gudni': { time: 170 },
    '5/alone/brekka/mundi': { ...good, wind: 7 }, '5/fast/brekka/logi': good, 'constructor': good, '5/alone/../x': good }) })
  const times = new DriverTimes(() => store)
  assert.deepEqual(times.faces('brekka', false), [{ driver: 'aron', ...good }])
  times.record(seat('joi', 160))
  assert.deepEqual(Object.keys(saved(store)).sort(), ['5/alone/brekka/aron', '5/alone/brekka/joi'])
  for (const raw of ['', '{', 'null', '[]', '7', '"x"']) {
    const broken = storage({ [timesKey]: raw }), book = new DriverTimes(() => broken)
    assert.deepEqual(book.faces('brekka', false), [], raw)
    book.record(seat('aron', 99))
    assert.equal(new DriverTimes(() => broken).of('brekka', 'aron', false)?.time, 99, raw)
  }
})

test('times of another layout, and of a driver or a car this build does not know, lie untouched beside today', () => {
  const row = { time: 100, car: 'a-newer-car' }
  const store = storage({ [timesKey]: JSON.stringify({ '6/alone/brekka/aron': row, '5/alone/brekka/langamma': row }) })
  const times = new DriverTimes(() => store)
  assert.deepEqual(times.faces('brekka', false), [])
  times.record(seat('aron', 200))
  assert.deepEqual(saved(store), { '6/alone/brekka/aron': row, '5/alone/brekka/langamma': row, '5/alone/brekka/aron': { time: 200, car: 'cx30' } })
  assert.equal(new DriverTimes(() => store, 6 as CourseVersion).of('brekka', 'aron', false)?.time, 100)
})

test('two open windows lose nothing, and without room the time stays for the sitting and is written later', () => {
  const store = storage(), a = new DriverTimes(() => store), b = new DriverTimes(() => store)
  a.record(seat('aron', 200))
  b.record(seat('joi', 190))
  a.record(seat('aron', 199))
  assert.deepEqual(new DriverTimes(() => store).faces('brekka', false).map(f => [f.driver, f.time]), [['joi', 190], ['aron', 199]])
  let shut = true
  const full = { ...storage(), setItem(key: string, value: string) { if (shut) throw new Error('full'); full.entries.set(key, value) } }
  const held = new DriverTimes(() => full)
  held.record(seat('aron', 180))
  assert.equal(held.of('brekka', 'aron', false)?.time, 180)
  assert.equal(full.entries.size, 0)
  shut = false
  held.record(seat('aron', 400))
  assert.equal(new DriverTimes(() => full).of('brekka', 'aron', false)?.time, 180)
  const none = new DriverTimes(() => { throw new Error('no storage') })
  assert.deepEqual(none.record(seat('aron', 180)), ['aron'])
})

test('the profile and its records are what they were: no field is added and none is changed', () => {
  const p = readProfile(null), before = JSON.stringify(p), store = storage()
  new DriverTimes(() => store).record(seat('aron', 200))
  assert.equal(JSON.stringify(p), before)
  assert.deepEqual([...store.entries.keys()], [timesKey])
  assert.ok(record(p, brekka, cars[0], 3, 200, false))
  assert.deepEqual(circuitRecords(p, false).brekka, { place: 3, time: 200, car: cars[0].id, wins: 0 })
  assert.equal(record(p, { ...brekka, laps: 1 }, cars[0], 1, 60, false), false)
})
