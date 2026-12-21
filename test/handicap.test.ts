import assert from 'node:assert/strict'
import test from 'node:test'
import rules from '../desktop/lan-rules.json'
import { cars, makeTune } from '../src/cars'
import { splitRivals } from '../src/cup'
import { driverSpec } from '../src/driver-stats'
import {
  handicapFactor, handicapKey, handicapLabel, handicapName, handicapOf, handicapSpec, handicapSteps, keepsRecords,
  nextHandicap, parseHandicaps, readHandicaps, validHandicap, withHandicap, writeHandicaps, type Handicap,
} from '../src/handicap'
import { setLanguage } from '../src/i18n'
import { rideTop } from '../src/item-ride'
import { CircuitHost, CircuitPlayback } from '../src/network-circuit-sim'
import { performance } from '../src/performance'
import { localGridSize, Race } from '../src/race'
import { road624 } from '../src/road-624'
import { SplitRace } from '../src/split-race'
import { racingTracks, tracks } from '../src/tracks'
import type { Drive, Track } from '../src/types'
import { heldAccelerator, runLap } from './course-harness'
import { benchCar, boostLength, cornerSpeed, drive, fenceLoss, sprint, tick, topSpeed } from './handicap-bench'

const boosted = handicapSteps.filter(step => step > 0)
const brekka = racingTracks.find(t => t.id === 'brekka')!
const car = cars[0]
const near = (value: number, want: number, share: number, why: string) =>
  assert.ok(Math.abs(value / want - 1) <= share, why + ': ' + value + ' against ' + want)
const raced = (step: Handicap, options: { assisted?: boolean, track?: Track, level?: 'rookie' | 'club' | 'pro', slot?: 0 | 1 | 2 } = {}) =>
  new Race(options.track ?? brekka, car, makeTune(car), false, options.level ?? 'rookie', options.slot ?? 0, options.assisted ?? true,
    undefined, undefined, false, localGridSize, 'aron', step)

test('a tailwind comes in steps of ten percent up to fifty, with one warm word in each language', () => {
  assert.deepEqual(handicapSteps, [0, 10, 20, 30, 40, 50])
  for (const bad of [5, 60, -10, '10', null, undefined, NaN, true]) assert.equal(validHandicap(bad), false, String(bad))
  setLanguage('is')
  assert.equal(handicapName(), 'Meðbyr')
  setLanguage('en')
  assert.equal(handicapName(), 'Tailwind')
  assert.deepEqual(handicapSteps.map(handicapLabel), ['0%', '+10%', '+20%', '+30%', '+40%', '+50%'])
})

test('right climbs one star at a time and comes round to none; left never goes below none', () => {
  const climb: Handicap[] = [0]
  for (let i = 0; i < 6; i++) climb.push(nextHandicap(climb.at(-1)!, 1))
  assert.deepEqual(climb, [0, 10, 20, 30, 40, 50, 0])
  let step: Handicap = 50
  for (let i = 0; i < 9; i++) step = nextHandicap(step, -1)
  assert.equal(step, 0)
})

test('without a tailwind the sheet is the same object and the race is the same race', () => {
  const stock = performance(makeTune(car))
  assert.equal(handicapSpec(stock, 0), stock)
  assert.equal(handicapSpec(driverSpec(stock, 'aron'), 0), stock)
  const run = (...step: [] | [Handicap]) => {
    const race = new Race(brekka, car, makeTune(car), false, 'rookie', 0, true, undefined, undefined, false, localGridSize, 'halli', ...step)
    for (let i = 0; i < 120 * 40; i++) race.step(tick, { ...heldAccelerator, boost: i % 900 > 700, steer: i % 400 > 350 ? 1 : 0 })
    return JSON.stringify(race.racers.map(r => [r.distance, r.lateral, r.speed, r.sideSpeed]))
  }
  assert.equal(run(0), run())
})

test('every step is a true ten percent of each of the five stats', t => {
  const measure = (step: Handicap) => ({ top: topSpeed(step), sprint: sprint(step), corner: cornerSpeed(step), boost: boostLength(step), knock: fenceLoss(step) })
  const stock = measure(0)
  t.diagnostic('step   top km/h   0-100 s   corner km/h   boost s   fence loss %')
  for (const step of handicapSteps) {
    const m = handicapFactor(step), got = measure(step), why = '+' + step
    t.diagnostic([why.padEnd(5), got.top.toFixed(1), got.sprint.toFixed(2), got.corner.toFixed(1), got.boost.toFixed(2), got.knock.toFixed(1)].join('   '))
    near(got.top, stock.top * m, .003, why + ' top')
    near(got.corner, stock.corner * m, .01, why + ' corner')
    near(got.boost, stock.boost * m, .004, why + ' boost')
    near(got.knock, stock.knock / m, .006, why + ' knock')
    // The engine pushes m times as hard. A longer first and second gear can
    // save one gear change before 100, so the sprint may gain a little more.
    assert.ok(got.sprint <= stock.sprint / m + tick && got.sprint >= stock.sprint / m * .93, why + ' sprint ' + got.sprint)
  }
})

test('every car feels the same ten percent', () => {
  for (const model of cars) {
    near(topSpeed(10, model), topSpeed(0, model) * 1.1, .003, model.id + ' top')
    near(cornerSpeed(10, model), cornerSpeed(0, model) * 1.1, .012, model.id + ' corner')
    near(boostLength(10, model), boostLength(0, model) * 1.1, .004, model.id + ' boost')
    near(fenceLoss(10, model), fenceLoss(0, model) / 1.1, .006, model.id + ' knock')
  }
})

test('brakes keep up with the faster car, and filling the bottle takes as long as before', () => {
  const stop = (step: Handicap) => {
    const race = benchCar(step)
    race.player.speed = 40 * handicapFactor(step)
    let time = 0
    while (race.player.speed > .5) { race.step(tick, { ...drive, throttle: 0, brake: 1 }); time += tick }
    return time
  }
  near(stop(50), stop(0), .03, 'stopping time')
  const stock = performance(makeTune(car)), full = handicapSpec(stock, 50)
  assert.equal(full.boost.refill, stock.boost.refill)
  assert.equal(full.boost.slide, stock.boost.slide)
  assert.equal(full.boost.thrust, stock.boost.thrust)
  assert.equal(full.gravel, stock.gravel)
})

test('a car bump and a rocket ride scale with the boosted car alone', () => {
  // The faster car runs into the slower one from behind.
  const bump = (steps: Handicap[]) => {
    const host = new CircuitHost(brekka, [car, car], [false, false], 624, steps)
    while (host.drivers[0].countdown > 0) host.advance(tick, [undefined, undefined], [true, true])
    const [a, b] = host.drivers.map(d => d.player)
    a.distance = 300; b.distance = 304; a.lateral = b.lateral = 0; a.speed = 40; b.speed = 20
    host.advance(tick, [{ ...drive, throttle: 0 }, { ...drive, throttle: 0 }], [true, true])
    return { rear: 40 - a.speed, front: b.speed - 20 }
  }
  const stock = bump([0, 0]), rear = bump([50, 0]), front = bump([0, 50])
  assert.ok(stock.rear > 5 && stock.front > 2, JSON.stringify(stock))
  near(rear.rear, stock.rear / 1.5, .06, 'the boosted car loses less')
  near(rear.front, stock.front, .06, 'the plain car is pushed as before')
  near(front.front, stock.front / 1.5, .1, 'the boosted car is pushed less')
  for (const step of handicapSteps) {
    const top = raced(step).player.boostTop
    assert.ok(rideTop(top, handicapFactor(step)) > top, 'the rocket outruns its own car at +' + step)
  }
  assert.equal(rideTop(80), 96)
  assert.equal(rideTop(90), 100)
})

interface Internals {
  readonly safeSpeed: Float32Array
  readonly turnSpeed: Float32Array
  readonly opponents: readonly { readonly top: number, readonly power: number, readonly speeds: Float32Array, readonly nearby?: Float32Array }[]
}
const inside = (race: Race) => race as unknown as Internals

test('corner assist plans for the faster car and the rivals never adapt', () => {
  for (const level of ['rookie', 'club', 'pro'] as const) {
    const plain = inside(raced(0, { level }))
    for (const step of boosted) {
      const fast = inside(raced(step, { level }))
      assert.deepEqual(fast.opponents.map(o => [o.top, o.power, o.speeds, o.nearby]),
        plain.opponents.map(o => [o.top, o.power, o.speeds, o.nearby]), level + ' +' + step)
      const m = handicapFactor(step)
      for (const plan of ['safeSpeed', 'turnSpeed'] as const) for (const [i, v] of fast[plan].entries()) {
        assert.ok(v >= plain[plan][i] - 1e-3 && v <= plain[plan][i] * m + 1e-3, plan + ' at ' + i)
      }
    }
  }
})

test('a small child on the accelerator laps every course at every step without touching a fence or stalling in a set piece', () => {
  for (const track of racingTracks) {
    let before = Infinity
    for (const step of [0, 10, 30, 50] as const) {
      const lap = runLap(track, step), why = track.id + ' +' + step
      assert.equal(lap.edgeTicks, 0, why)
      assert.deepEqual(lap.carryDips, [], why)
      assert.deepEqual(lap.stalls, [], why)
      assert.ok(lap.twoLaps !== null && lap.twoLaps < before, why + ': ' + lap.twoLaps)
      before = lap.twoLaps
    }
  }
})

test('624 carries a boosted child down to the finish on the accelerator', () => {
  let before = Infinity
  for (const step of handicapSteps) {
    const race = raced(step, { track: road624 })
    while (race.player.finished === null && race.time < 600) race.step(tick, heldAccelerator)
    assert.ok(race.player.finished !== null && race.player.finished < before, '+' + step + ': ' + race.player.finished)
    before = race.player.finished!
  }
})

test('split screen, pass and play and a LAN host give each seat its own step', () => {
  const other = cars.find(c => c.id === 'legacy01')!
  const first = new Race(brekka, car, makeTune(car), false, 'rookie', 0, true, splitRivals(car, other, brekka), undefined, false,
    localGridSize, 'aron', 20)
  const split = new SplitRace(first, makeTune(other), 'joi', 50)
  assert.deepEqual([split.first.handicap, split.second.handicap], [20, 50])
  assert.equal(split.second.spec.wind, 1.5)
  assert.equal(split.first.racers[1], split.second.player)
  assert.deepEqual([1, 2].map(slot => raced(slot === 1 ? 0 : 40, { slot: slot as 1 | 2 }).handicap), [0, 40])

  const steps: Handicap[] = [0, 50, 10]
  const host = new CircuitHost(brekka, [car, other, car], [true, true, true], 624, steps)
  assert.deepEqual(host.drivers.map(d => d.handicap), steps)
  const view = new CircuitPlayback(brekka, [car, other, car], 1, true, steps)
  assert.equal(view.handicap, 50)
  assert.equal(view.player.boostTop, host.drivers[1].player.boostTop)
  assert.equal(new CircuitHost(brekka, [car, other]).drivers[1].handicap, 0)
  // A guest accepts the fastest boosted car there is, flat out on a rocket.
  const surtur = cars.reduce((a, b) => a.topSpeed > b.topSpeed ? a : b)
  const fast = new CircuitHost(brekka, [car, surtur], [true, true], 624, [0, 50])
  const guest = new CircuitPlayback(brekka, [car, surtur], 0, true, [0, 50])
  fast.drivers[1].player.speed = rideTop(fast.drivers[1].player.boostTop, 1.5)
  const frame = fast.snapshot()
  guest.accept(frame)
  assert.equal(guest.latest, frame, 'speed ' + frame.seats[1].speed)
})

test('a boosted race keeps no records; a plain one does', () => {
  assert.equal(keepsRecords(raced(0)), true)
  for (const step of boosted) assert.equal(keepsRecords(raced(step)), false)
})

test('steps are saved per driver in their own key, and junk drives the plain car', () => {
  const data = new Map<string, string>([['sandur.driver.v1', '{"id":"joi","plate":"Áin 624"}']])
  const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
  let saved = readHandicaps(() => store)
  assert.deepEqual(saved, {})
  saved = withHandicap(withHandicap(saved, 'aron', 30), 'joi', 10)
  assert.equal(writeHandicaps(() => store, saved), true)
  assert.deepEqual([...data.keys()], ['sandur.driver.v1', handicapKey])
  assert.equal(data.get('sandur.driver.v1'), '{"id":"joi","plate":"Áin 624"}')
  assert.deepEqual(readHandicaps(() => store), { aron: 30, joi: 10 })
  assert.equal(handicapOf(saved, 'aron'), 30)
  assert.equal(handicapOf(saved, 'halli'), 0)
  assert.equal(handicapOf(saved, 'constructor'), 0)
  assert.deepEqual(withHandicap(saved, 'aron', 0), { joi: 10 })
  for (const junk of ['', '{', '[30]', '7', 'null', '{"aron":15,"joi":"20","x y":10,"halli":-10,"__proto__":50}'])
    assert.deepEqual(parseHandicaps(junk), {}, junk)
  const broken = () => { throw new Error('storage is off') }
  assert.deepEqual(readHandicaps(broken), {})
  assert.equal(writeHandicaps(broken, saved), false)
})

test('the LAN rules carry the same steps and the new version', () => {
  assert.equal(rules.version, 8)
  assert.deepEqual(rules.handicap, [...handicapSteps])
})

test('every valley route also comes home at full tailwind, with and without help', () => {
  for (const track of tracks) for (const assisted of [true, false]) {
    const race = raced(50, { track: { ...track, laps: 1 }, assisted })
    const input: Drive = { ...heldAccelerator }
    while (race.player.finished === null && race.time < track.length / 9 + 60) race.step(tick, input)
    assert.ok(race.player.finished !== null, track.id + ' ' + assisted)
  }
})
