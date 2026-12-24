import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { localGridSize, Race } from '../src/race'
import { driveBack, keepRace, keptKey, takeRace, type RaceParts } from '../src/race-resume'
import { RaceTape, type Twin } from '../src/show/tape'
import { SplitRace } from '../src/split-race'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

const own = cars.find(c => c.id === 'cx30')!, other = cars.find(c => c.id === 'massey')!, track = racingTracks[0]
const parts: RaceParts = { track: track.id, car: own.id, driver: 'aron', level: 'rookie', assisted: true, manual: false, seed: 4711, sky: 'aurora' }
function grid(two: boolean, seed = parts.seed): Twin {
  const first = new Race(track, own, makeTune(own), false, 'rookie', 0, true, undefined, undefined, false, localGridSize)
  first.items.setSeed(seed)
  first.seedGrid(seed)
  if (!two) return { first, step: a => first.step(1 / 120, a) }
  const pair = new SplitRace(first, makeTune(other))
  return { first, second: pair.second, step: (a, b) => pair.step(1 / 120, a, b!) }
}
// Two hands that never rest: every tenth of a second a stick stands somewhere else.
const hands = (tick: number, seat: number): Drive => {
  const t = Math.floor(tick / 12) / 10, wave = Math.sin(t * .8 + seat)
  return { steer: wave * .13, throttle: wave > -.95 ? 1 : .3, brake: 0, clutch: 0, boost: Math.sin(t * .3 + seat) > .6, handbrake: wave > .97, item: tick % 300 === 7, shiftUp: false, shiftDown: false, reset: tick === 5000,
    ...(tick % 900 === 0 && { itemNext: true }) }
}
const box = () => {
  const held = new Map<string, string>()
  return { held, getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => { held.set(k, v) }, removeItem: (k: string) => { held.delete(k) } }
}
const state = (r: Race) => JSON.stringify([r.time, r.racers.map(x => [x.distance, x.lateral, x.speed, x.yaw, x.reaction]), r.items.states.map(s => [s.held, s.turbo]), r.nitro])

for (const two of [false, true]) test((two ? 'a race for two' : 'a race') + ' that lost its picture goes on where it was', async () => {
  const live = grid(two), tape = new RaceTape(live.first, () => grid(two)), storage = box(), seconds = 95
  const drive = (into: Twin, from: number, to: number, film?: RaceTape) => {
    for (let k = from; k < to; k++) {
      const a = hands(k, 1), b = two ? hands(k, 4) : undefined
      into.step(a, b)
      film?.record(a, b)
    }
  }
  drive(live, 0, 120 * seconds, tape)
  assert.ok(keepRace(storage, parts, live.first, tape))
  // Two seats for eight minutes still fit into the five million letters of a page.
  const letters = storage.held.get(keptKey)!.length
  assert.ok(letters / seconds * 480 < 4.5e6, letters + ' letters')

  const kept = takeRace(storage)!
  assert.equal(takeRace(storage), undefined, 'handed out once')
  assert.equal(kept.ticks, 120 * seconds)
  assert.equal(kept.level, 'rookie')
  const next = grid(two), film = new RaceTape(next.first, () => grid(two)), t0 = performance.now()
  let breaths = 0
  assert.ok(await driveBack(kept, next.first, (a, b) => { next.step(a, b); film.record(a, b) }, async () => { breaths++; return true }))
  console.log((performance.now() - t0).toFixed(0) + ' ms for ' + seconds + ' s, ' + breaths + ' breaths, ' + letters + ' letters')
  assert.equal(state(next.first), state(live.first))
  assert.deepEqual(film.pack(), tape.pack())
  assert.equal(film.moments.length, tape.moments.length)
  // And from there it is one race.
  drive(live, 120 * seconds, 120 * (seconds + 10))
  drive(next, 120 * seconds, 120 * (seconds + 10))
  assert.equal(state(next.first), state(live.first))

  // Another grid is not the same race, and whoever leaves the loading screen is not kept waiting.
  const stranger = grid(two, 12)
  assert.equal(await driveBack(kept, stranger.first, stranger.step, async () => true), false)
  const left = grid(two)
  assert.equal(await driveBack(kept, left.first, left.step, async () => false), false)
  assert.ok(left.first.time < seconds - 5)
})

test('no room, no storage and a broken note leave the menu', () => {
  const live = grid(false), tape = new RaceTape(live.first, () => grid(false))
  assert.equal(keepRace({ setItem() { throw new Error('full') } }, parts, live.first, tape), false)
  assert.equal(takeRace({ getItem() { throw new Error('blocked') }, removeItem() {} }), undefined)
  const storage = box()
  storage.setItem(keptKey, '{"track":')
  assert.equal(takeRace(storage), undefined)
  assert.equal(storage.held.size, 0)
})
