import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Cup, cupLaps, splitRivals } from '../src/cup'
import type { DriverId } from '../src/driver-roster'
import { NextRaces, nextCourse, nextRace, type Menu } from '../src/next-race'
import { readProfile } from '../src/profile'
import { Race } from '../src/race'
import { castDone, castTurn } from '../src/race-cast'
import { SplitRace } from '../src/split-race'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
const p = readProfile(null), levels = ['rookie', 'club', 'pro'] as const
const car = cars[0], second = cars.find(c => c.id === 'volvo')!, driver: DriverId = 'aron', guest: DriverId = 'betty'
const pair = { source: 'map', car: second, card: { plate: 'Betty', id: guest } }
type Level = typeof levels[number]

// The race as grid() of src/main.ts makes it.
function start(track: Track, level: Level, two: boolean, cup?: Cup) {
  const grid = cup?.rivals ?? (two ? splitRivals(car, second, track, level, driver, guest) : undefined)
  const race = new Race(cup?.raceTrack ?? track, car, makeTune(car), false, level, 0, p.assist, grid, undefined, cup?.champion, undefined, driver)
  if (two) new SplitRace(race, makeTune(second), guest)
  return race
}
const page = (race: Race, track: Track, level: Level, two: boolean, more: Partial<Menu> = {}): Menu => ({ screen: 'finish', from: 'home', track, car,
  plate: 'Ásta', driver, p: { ...p, level }, rounds: racingTracks.slice(0, 3), pair: two ? pair : undefined, passMode: false,
  crew: race.minds && race.crew, saved: () => undefined, ...more })
// Leaving a race for another course gives the next cast its turn (leaveRace).
const leave = (race: Race) => { if (race.minds) castDone(race.crew) }
const seats = (race: Race) => race.racers.map(({ car }, i) => race.crew[i] + ' in ' + car.id)

for (const two of [false, true]) test('what waits on the results of a quick race is what the lit button starts: ' + (two ? 'two players' : 'one player'), () => {
  for (const level of levels) {
    let track = racingTracks[0], race = start(track, level, two)
    // Round all the courses and on, so that the turns and those who rest count too.
    for (let i = 0; i < racingTracks.length + 2; i++) {
      const next = nextRace(page(race, track, level, two)), was = track.id
      // One player goes on to the next course. Two go once more on the same.
      if (!two) { track = nextCourse(track); leave(race) }
      race = start(track, level, two)
      assert.equal(next.track, track, was + ': another course waits')
      assert.deepEqual(next.cars.map((c, seat) => next.crew![seat] + ' in ' + c.id), seats(race), was + ': another grid waits')
      assert.equal(next.competitive, race.items.competitive)
      // The next course for two players comes from the map.
      if (two) { leave(race); track = nextCourse(track); race = start(track, level, two) }
    }
  }
})

test('the page lights the button that the plan is made for, and both ask for the same course', () => {
  const results = main.slice(main.indexOf('function results(r:Race'), main.indexOf('function confirmDeparture'))
  const quick = results.slice(results.lastIndexOf("render('finish'"))
  assert.match(quick, /raceCard\('next',.*,nextCourse\(track\)\)/)
  assert.match(quick, /:''\}`,'next'\)/, 'another button is lit after a race for one')
  assert.match(main, /case 'next':track=nextCourse\(track\);save\(\);start\(\);return/)
  assert.match(results, /const next=cup&&!cup\.complete\?'cup-next':cup\?'split-again':'restart'/, 'another button is lit after a race for two')
  assert.match(main, /if\(race\?\.minds\)castDone\(race\.crew\)/)
  assert.match(main, /crew:race\?\.minds&&race\.crew/)
  assert.deepEqual(new Set(racingTracks.map(nextCourse)), new Set(racingTracks))
})

test('Again keeps what is half made of the next course, and home lets it go', () => {
  const track = racingTracks[3], race = start(track, 'club', false), ahead = new NextRaces()
  const next = ahead.look(page(race, track, 'club', false))
  for (const focus of ['restart', 'next', 'map']) assert.equal(ahead.look(page(race, track, 'club', false, { focus })), next)
  leave(race)
  const home = ahead.look(page(race, track, 'club', false, { screen: 'home', crew: undefined }))
  assert.equal(home.track, track)
  assert.deepEqual(home.cars.map(c => c.id), start(track, 'club', false).racers.map(r => r.car.id))
  assert.equal(ahead.look(page(race, racingTracks[5], 'club', false, { screen: 'home', focus: 'cup' })), home)
})

test('the results of a Cup prepare its next round, and after the last the button that is lit', () => {
  const rounds = racingTracks.slice(2, 5)
  for (const two of [false, true]) {
    const cup: Cup = new Cup(car, rounds, 'pro', false, two ? second : undefined, two ? guest : undefined, driver)
    let race = start(cup.track, 'pro', two, cup)
    const cupPage = (series: Cup, focus?: string) => page(race, series.track, 'pro', two, { cup: series, rounds, focus, pair: two ? { ...pair, source: 'cup' } : undefined })
    for (let round = 0; round < 3; round++) {
      for (const [seat, racer] of race.racers.entries()) { racer.distance = cup.track.length * cupLaps + 20 - seat; racer.finished = 100 + seat }
      cup.record(race)
      if (cup.complete) break
      const next = nextRace(cupPage(cup))
      leave(race)
      assert.ok(cup.next())
      race = start(cup.track, 'pro', two, cup)
      assert.equal(next.track, cup.track)
      assert.deepEqual(next.cars.map((c, seat) => next.crew![seat] + ' in ' + c.id), seats(race))
    }
    // 'cup-again' and 'split-again': a new draw. 'cup-harder': the same people.
    const again: Cup = new Cup(car, rounds, 'pro', false, two ? second : undefined, two ? guest : undefined, driver)
    const plan = (series: Cup, focus?: string) => nextRace(cupPage(series, focus)), ids = (series: Cup) => [series.player, ...series.rivals]
    assert.equal(plan(cup).track, again.track)
    assert.deepEqual(plan(cup).cars, ids(again))
    if (two) continue
    assert.notDeepEqual(ids(again), ids(cup), 'nothing to tell the two buttons apart by')
    const harder = cup.rematch('pro')!
    assert.deepEqual(plan(cup, 'cup-harder').cars, ids(harder))
    // After the rematch that button is lit first.
    for (let round = 0; round < 3; round++) {
      race = start(harder.track, 'pro', false, harder)
      for (const [seat, racer] of race.racers.entries()) { racer.distance = harder.track.length * cupLaps + 20 - seat; racer.finished = 100 + seat }
      harder.record(race)
      harder.next()
    }
    assert.ok(harder.complete && harder.champion)
    assert.deepEqual(plan(harder).cars, ids(harder.rematch('pro')!))
    assert.deepEqual(plan(harder, 'cup-again').cars, ids(new Cup(car, rounds, 'pro', false, undefined, undefined, driver)))
  }
  assert.ok(castTurn.n > 0)
})
