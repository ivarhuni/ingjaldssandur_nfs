import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { roundTheStunt, stuntDivide } from '../src/open-track'
import { passes, Race } from '../src/race'
import { trickPlaces } from '../src/race-tricks'
import { SplitRace } from '../src/split-race'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

const dt = 1 / 120, car = cars[0]
const gas: Drive = { steer: 0, throttle: 1, brake: 0, boost: false, handbrake: false, clutch: 0, shiftUp: false, shiftDown: false, reset: false }
const on = (id: string) => racingTracks.find(t => t.id === id)!
function race(id: string, assisted = false) {
  const made = new Race(on(id), car, makeTune(car), false, assisted ? 'rookie' : 'club', 0, assisted)
  made.countdown = 0
  made.seedGrid(3)
  return made
}

test('whoever drives round a great place through the heath hears and does no trick there', () => {
  for (const id of ['astun', 'brekka', 'saebol-1']) {
    const r = race(id, true), { track } = r, place = trickPlaces(track)[0], p = r.player
    for (const d of r.racers.slice(1)) d.finished = 0
    Object.assign(p, { distance: place.spec.start + 4, speed: 30, open: true })
    p.lateral = p.limit + stuntDivide(track, p.distance) + 2
    assert.ok(roundTheStunt(track, p), id)
    const out = place.out + 90
    for (let i = 0; i < 4000 && p.distance < out; i++) {
      r.step(dt, gas)
      if (roundTheStunt(track, p)) assert.equal(r.tricks!.phase, 'away', id)
      assert.ok(!p.trick && r.tricks!.push === 0, id + ' turns over in the heath at ' + p.distance)
    }
    assert.ok(p.distance >= out, id)
  }
})

test('the brake ends the throw of a trick', () => {
  const r = race('brekka'), p = r.player, place = trickPlaces(r.track)[0]
  Object.assign(p, { distance: place.out + 30, speed: 60 })
  for (const d of r.racers.slice(1)) Object.assign(d, { distance: place.out + 90, speed: 60 })
  const run = r.tricks!
  run.push = 2; run.power = 3; run.thrown = 0
  for (let i = 0; i < 60; i++) r.step(dt, { ...gas, throttle: 0, brake: 1 })
  assert.equal(run.push, 0)
  assert.ok(p.speed < 56, 'it slows: ' + p.speed)
})

test('a car that comes down on another one slides aside, and nobody pays for it', () => {
  const r = race('brekka'), [a, b] = [r.player, r.racers[1]]
  for (const d of r.racers.slice(2)) d.finished = 0
  Object.assign(a, { distance: 200, lateral: .3, speed: 50, toss: 3 })
  Object.assign(b, { distance: 200.5, lateral: 0, speed: 28 })
  r.items.states[1].immune = 9
  const before = r.nitro
  r.step(dt, { ...gas, throttle: 0 })
  assert.ok(passes({ air: 0, toss: 3, ghost: false }, b))
  let most = 0, hit = 0
  for (let i = 0; i < 55; i++) {
    const was = [a.lateral, b.lateral]
    a.toss = 0
    r.step(dt, { ...gas, throttle: 0 })
    most = Math.max(most, Math.abs(a.lateral - was[0]), Math.abs(b.lateral - was[1]))
    hit = Math.max(hit, r.impact)
  }
  assert.ok(most < .1, 'nobody jumps to the side: ' + most.toFixed(3))
  assert.equal(hit, 0)
  assert.equal(r.shove.count, 0)
  assert.ok(r.nitro <= before + .02)
})

test('rivals drive on under a car that hangs in the air, and still brake for one on the road', () => {
  const slowest = (toss: number) => {
    const r = race('brekka'), [, rival, wall] = r.racers
    for (const d of r.racers) if (d !== rival && d !== wall && d !== r.player) d.finished = 0
    Object.assign(rival, { distance: 220, lateral: 0, speed: 50 })
    let least = 99
    for (let i = 0; i < 90; i++) {
      Object.assign(wall, { distance: 250, lateral: rival.lateral, speed: 5, toss })
      r.step(dt, { ...gas, throttle: 0 })
      least = Math.min(least, rival.speed)
    }
    return least
  }
  assert.ok(slowest(4) > 44, String(slowest(4)))
  assert.ok(slowest(0) < 40, String(slowest(0)))
})

test('the heath keeps time for the child who is still driving', () => {
  const first = race('brekka', true), split = new SplitRace(first, makeTune(cars[1])), { second } = split
  second.countdown = 0
  first.player.finished = first.time = 10
  second.time = 40
  const times: number[] = []
  split.step(dt, gas, gas)
  const roll = first.rough!.roll.bind(first.rough)
  first.rough!.roll = (...a) => { times.push(a[1]); return roll(...a) }
  for (let i = 0; i < 30; i++) split.step(dt, gas, gas)
  assert.ok(times.length === 30 && times[29] > times[0] && times[0] >= 40, times.slice(0, 2).join())
})

test('a bottle held through the green light is a perfect start, with a turbo kit as well', () => {
  for (const kit of ['street', 'turbo'] as const) {
    const r = new Race(on('brekka'), car, { ...makeTune(car), kit }, false, 'club')
    for (let i = 0; i < 120 * 6; i++) r.step(dt, { ...gas, boost: r.time < 1.4 })
    assert.equal(r.perfects, 1, kit)
  }
})
