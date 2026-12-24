import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Cup } from '../src/cup'
import { localGridSize, Race } from '../src/race'
import { road624 } from '../src/road-624'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { onTodaysDeck } from './item-roster'

const dt = 1 / 120
const gas: Drive = {
  steer: 0, throttle: 1, brake: 0, boost: false, handbrake: false, clutch: 0,
  shiftUp: false, shiftDown: false, reset: false,
}
const starter = cars[0]
function start(track = racingTracks[0], car = starter, turn: 0|1|2 = 0) {
  const race = new Race(track, car, makeTune(car), false, 'rookie', turn, true, undefined, undefined, false, localGridSize)
  race.seedGrid(624)
  race.items.setSeed(624)
  return race
}

test('four staggered rows fit all circuits with a distinct model and item slot per driver', () => {
  for (const [i, car] of cars.entries()) {
    const track = racingTracks[i % racingTracks.length]
    const race = start(track, car)
    assert.equal(race.racers.length, 12)
    assert.equal(race.position, 12)
    assert.equal(new Set(race.racers).size, 12)
    assert.equal(new Set(race.items.states).size, 12)
    const models = race.racers.map(d => d.car.id)
    assert.equal(new Set(models).size, 12)
    assert.equal(models.lastIndexOf(car.id), 0)
    const grid = race.racers.map(d => d.lateral)
    for (const [slot, d] of race.racers.entries()) {
      assert.ok(d.distance < 0 && Math.abs(d.lateral) + d.halfWidth < track.width * .5)
      for (const other of race.racers.slice(0, slot)) {
        assert.ok(Math.abs(d.distance - other.distance) > d.halfLength + other.halfLength ||
          Math.abs(d.lateral - other.lateral) > d.halfWidth + other.halfWidth)
      }
    }
    race.seedGrid(625)
    assert.deepEqual(race.racers.map(d => d.lateral), grid.map(lane => -lane))
    assert.deepEqual(race.racers.map(d => d.car.id), models)
  }
})

test('Cup seats override grid size and the larger local field leaves solo drives unchanged', () => {
  const cup = new Cup(starter)
  const round = new Race(cup.raceTrack, starter, makeTune(starter), false, 'rookie', 0, true, cup.rivals)
  assert.equal(round.racers.length, 12)
  assert.deepEqual(round.racers.map(d => d.car), [starter, ...cup.rivals])
  const ordinary = new Race(racingTracks[0], starter, makeTune(starter), false, 'rookie')
  assert.equal(ordinary.racers.length, 12)
  const oversized = new Race(cup.raceTrack, starter, makeTune(starter), false, 'rookie', 0, true,
    [...cup.rivals,...cars.slice(1)])
  assert.deepEqual(oversized.racers.map(d=>d.car), [starter,...cup.rivals])
  assert.equal(oversized.items.states.length, 12)
  const saved = cup.rivals.slice(0, 3)
  const legacy = new Race(cup.raceTrack, starter, makeTune(starter), false, 'rookie', 0, true,
    saved, undefined, false, localGridSize)
  assert.deepEqual(legacy.racers.map(d => d.car), [starter, ...saved])
  for (const race of [start(road624), start(racingTracks[0], starter, 1), start(racingTracks[0], starter, 2)]) {
    assert.deepEqual(race.racers, [race.player])
    assert.equal(race.items.competitive, false)
  }
})

test('a lapping rival at the line still sees the same contact and steers through the seam', () => {
  const track = racingTracks.find(t => t.id === 'airport')!
  function cross(laps: number) {
    const race = new Race(track, starter, makeTune(starter), false, 'club')
    race.countdown = 0
    race.time = 2
    race.items.setEnabled(false)
    race.player.distance = .5
    race.player.speed = 18
    const rival = race.racers[1]
    rival.distance = laps * track.length - 3
    rival.lateral = race.player.lateral
    rival.speed = 31
    for (let i = 0; i < 24; i++) race.step(dt, gas)
    assert.ok(race.impact > 0 && rival.distance > laps * track.length)
    return race.racers
  }
  const grid = cross(0), lapping = cross(2)
  for (let i = 0; i < grid.length; i++) {
    const offset = i === 1 ? 2 * track.length : 0
    assert.ok(Math.abs(lapping[i].distance - offset - grid[i].distance) < 1e-8)
    for (const key of ['speed', 'steer', 'lateral', 'sideSpeed'] as const)
      assert.ok(Math.abs(lapping[i][key] - grid[i][key]) < 1e-8, key)
  }
})

test('the field clears the line, changes order and repeats the same launch on retry', () => {
  const race = start(), retry = start()
  let firstCog = false
  for (let i = 0; i < 18 / dt; i++) {
    race.step(dt, gas)
    retry.step(dt, gas)
    firstCog ||= race.items.events.some(e => e.racer === 0 && e.kind === 'pickup' && e.distance === 85)
  }
  assert.ok(firstCog)
  assert.ok(race.position < 12)
  assert.ok(race.racers.every(d => d.distance > 255 && d.speed > 10 && Math.abs(d.lateral) <= d.limit))
  assert.ok(race.racers.some((d, i, field) => i > 1 && d.distance > field[i - 1].distance))
  assert.deepEqual(retry.racers, race.racers)
  assert.deepEqual(retry.items.states, race.items.states)
})

test('assisted Rookie can pass the back rows from either side on the first lap', () => onTodaysDeck(() => {
  // A single seed sits on a pass or two either way at this instant, so
  // judge the typical race and bound the worst one. The people of the field
  // drive at the child's own pace and let him by one after the other: over
  // 24 seeds he is 8th to 12th after 33 seconds and 1st to 10th after 45.
  const places: number[] = []
  for (const seed of [624, 625, 626, 627, 628, 629]) {
    const race = start()
    race.seedGrid(seed)
    race.items.setSeed(seed)
    for (let i = 0; i < 45 / dt; i++) race.step(dt, gas)
    assert.ok(race.position <= 10, 'Expected at least two passes from the last row, seed ' + seed)
    assert.ok(race.racers.every(d => d.speed > 0))
    places.push(race.position)
  }
  places.sort((a, b) => a - b)
  assert.ok(places[2] <= 8 && places[3] <= 8, 'Expected four passes from the last row in a typical race: ' + places)
}))

test('a stopped driver leaves a way through for all 11 rivals, including the drift pilot', () => {
  const stopped = { ...gas, throttle: 0, brake: 1 }
  for (const [course, model, lateral, level] of [
    ['brekka', 'cx30', 0, 'rookie'],
    ['hals', 'massey', 2.5, 'rookie'],
    ['villingadalur', 'massey', -3.2, 'club'],
    ['brekka', 'cx30', -3.2, 'pro'],
  ] as const) {
    const track = racingTracks.find(t => t.id === course)!
    const car = cars.find(c => c.id === model)!
    const race = new Race(track, car, makeTune(car), false, level, 0, true, undefined, undefined, false, localGridSize)
    race.seedGrid(624)
    race.items.setSeed(624)
    race.countdown = 0
    race.player.distance = 55
    race.player.lateral = lateral
    const passed = () => race.racers.slice(1).every(d => d.distance > race.player.distance + 5)
    for (let i = 0; i < 60 / dt; i++) {
      race.step(dt, stopped)
      if (i % 120 === 0 && passed()) break
    }
    assert.ok(passed(), course + ' ' + level + ' left a queue behind the player')
    assert.ok(race.player.distance < 65, 'Rivals should go around the stopped car')
  }
})

test('a busy pickup row staggers rival throws without holding back a player or a guard', () => onTodaysDeck(() => {
  const { items } = start()
  items.minds = undefined
  for (const state of items.states) state.held = 'tyre'
  items.step(dt, gas)
  assert.equal(items.shots.length, 1)
  assert.equal(items.shots[0].owner, 1)
  const guard = items.states[11]
  guard.held = 'shield'
  guard.warning = .5
  items.step(dt, { ...gas, item: true })
  assert.ok(guard.shield > 0)
  assert.ok(items.shots.some(shot => shot.owner === 0))
  // On Rookie the field throws at a person every six seconds at most: ten aimed prizes a minute (23 December 2026).
  for (let i = 0; i < 5.7 / dt; i++) items.step(dt, gas)
  assert.equal(items.states[2].held, 'tyre')
  for (let i = 0; i < .4 / dt; i++) items.step(dt, gas)
  assert.equal(items.states[2].held, null)
  assert.equal(items.states[3].held, 'tyre')
}))

test('on assisted Brekka a novice can pass the pack, and steering beats throttle alone', () => {
  const novice = start(), passive = start()
  const input = { ...gas }
  let seed = 624, next = 0
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 500 / dt && !passive.player.finished; i++) {
    if (novice.time >= next) {
      input.steer = input.steer ? 0 : random() < .5 ? -1 : 1
      next = novice.time + (input.steer ? .12 + random() * .63 : .6 + random() * 2.3)
    }
    novice.step(dt, input)
    passive.step(dt, gas)
  }
  assert.ok(novice.player.finished && passive.player.finished && novice.time < passive.time)
  assert.ok(novice.position <= 4 && passive.position <= 4)
})
