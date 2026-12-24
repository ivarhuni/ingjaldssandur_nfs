import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { drivers, type DriverId } from '../src/driver-roster'
import { castDone, castGrid, castTurn, crewOf, homes, markOf, parts, quarrels } from '../src/race-cast'
import { racingTracks } from '../src/tracks'

const car = (id: string) => cars.find(c => c.id === id)!
const fresh = () => { castTurn.n = 0; castTurn.rests = [] }
// Whom the menus can put on the sofa, in what.
const sofas: readonly { humans: DriverId[], rides: string[] }[] = [
  { humans: ['aron'], rides: ['cx30'] }, { humans: ['aron'], rides: ['massey'] }, { humans: ['joi'], rides: ['cx30'] },
  { humans: ['logi'], rides: ['lancer'] }, { humans: ['halla'], rides: ['volvo'] }, { humans: ['aron', 'joi'], rides: ['cx30', 'massey'] },
  { humans: ['aron', 'logi'], rides: ['toggi', 'massey-max'] },
]

test('every course meets its own neighbour, afi and a pair that quarrels, and no machine twice', () => {
  for (const { humans, rides } of sofas) for (const specialists of [0, 1, 2]) {
    fresh()
    for (let turn = 0; turn < 24; turn++) {
      const { id } = racingTracks[(turn * 5) % racingTracks.length], own = rides.map(car)
      const field = [...own, ...castGrid({ humans, rides: own, tracks: [id], specialists })], crew = crewOf(field, humans)
      const where = humans + ' in ' + rides + ' on ' + id + ', race ' + turn + ': ' + crew
      assert.equal(field.length, 12, where)
      assert.equal(new Set(field).size, 12, where)
      assert.equal(new Set(crew).size, 12, where)
      assert.deepEqual(crew.slice(0, humans.length), humans, where)
      for (const who of [homes[id], 'aron', 'joi'] as const) assert.ok(crew.includes(who), who + ' is missing: ' + where)
      assert.ok(quarrels.some(pair => pair.every(who => crew.includes(who))), 'nobody quarrels: ' + where)
      // Everybody drives his own machine unless somebody on the sofa took it.
      crew.forEach((who, seat) => { if (seat >= humans.length && !rides.includes(parts[who].ride)) assert.equal(field[seat].id, parts[who].ride, who + ': ' + where) })
      castDone(crew)
    }
  }
})

test('everybody else starts in at least two of three races', () => {
  for (const { humans, rides } of sofas) {
    fresh()
    const starts: DriverId[][] = []
    for (let turn = 0; turn < 24; turn++) {
      const own = rides.map(car), { id } = racingTracks[(turn * 7) % racingTracks.length]
      const crew = crewOf([...own, ...castGrid({ humans, rides: own, tracks: [id] })], humans)
      starts.push(crew)
      castDone(crew)
    }
    for (const { id } of drivers) {
      // Logi and Mummi share the one Lancer.
      if (parts[id].ride === 'lancer') { assert.ok(starts.some(crew => crew.includes(id)), id); continue }
      for (let i = 2; i < starts.length; i++) assert.ok(starts.slice(i - 2, i + 1).filter(crew => crew.includes(id)).length >= 2, humans + ': ' + id + ' stayed away twice by race ' + i)
    }
  }
})

test('the same choice gives the same grid until the race has started', () => {
  fresh()
  const ask = () => castGrid({ humans: ['aron'], rides: [car('cx30')], tracks: ['hals'] }).map(c => c.id)
  const first = ask()
  assert.deepEqual(ask(), first)
  castDone(crewOf([car('cx30'), ...first.map(car)], ['aron']))
  assert.notDeepEqual(ask(), first)
})

test('every machine has two colours of its own, and no two at the rear are alike', () => {
  const marks = drivers.filter(d => d.id !== 'logi').map(d => markOf(car(parts[d.id].ride)))
  assert.equal(new Set(marks.map(m => m.body + m.second)).size, marks.length)
  for (const c of cars) assert.match(markOf(c).second, /^#[0-9a-f]{6}$/)
})
