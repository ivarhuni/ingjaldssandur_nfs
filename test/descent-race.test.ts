import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { bridge, descentLength, descentWidth } from '../src/descent'
import { descentTarget, kits, Race } from '../src/race'
import { road624 } from '../src/road-624'
import type { Drive, Track, Tune } from '../src/types'
import { sweepTracks } from './course-harness'

const dt = 1 / 120
const gas: Drive = {
  steer: 0, throttle: 1, brake: 0, clutch: 0, handbrake: false,
  boost: false, shiftUp: false, shiftDown: false, reset: false,
}

test('Sandsheiði starts alone on the first station and the clock waits for green', () => {
  for (const turn of [0, 1, 2] as const) {
    const race = new Race(road624, cars[0], makeTune(cars[0]), false, 'club', turn)
    assert.deepEqual(race.racers, [race.player])
    assert.equal(race.player.lateral, 0)
    for (let i = 0; i < 360; ++i) race.step(dt, gas)
    assert.equal(race.countdown, 0)
    assert.equal(race.time, 0)
    assert.equal(race.player.distance, 0)
    race.step(dt, gas)
    assert.ok(race.player.distance > 0)
    assert.equal(race.time, dt)
  }
})

test('the final metre keeps its own grade and bend, with a sub-tick finish on horizontal distance', () => {
  const track: Track = {
    ...road624,
    at(distance, out) {
      const sample = road624.at(distance, out)
      sample.curvature = distance < 10 ? .09 : 0
      sample.forward.set(0, distance < 10 ? .2 : -.2, -Math.sqrt(.96))
      return sample
    },
  }
  const race = new Race(track, cars[0], makeTune(cars[0]), true, 'club')
  race.countdown = 0
  race.player.speed = 25
  race.player.distance = track.length - .1
  race.step(dt, { ...gas, clutch: 1, throttle: 0 })
  assert.equal(race.player.lateral, 0)
  assert.ok(race.player.speed > 25)
  const expected = .1 / (race.player.speed * Math.sqrt(.96))
  assert.ok(Math.abs(race.time - expected) < 1e-9)
  assert.deepEqual(race.lapTimes, [race.time])
  race.step(dt, { ...gas, reset: true })
  assert.equal(race.player.finished, race.time)
  assert.equal(race.player.distance, descentLength)
  assert.equal(race.lap, 1)
})

test('both ends of each chassis stay within the bridge and tapers at Áin, even steering into the edge', () => {
  for (const car of cars) for (const steer of [-1, 1]) {
    const race = new Race(road624, car, makeTune(car), false, 'pro')
    const p = race.player
    race.countdown = 0
    race.gear = 6
    p.distance = bridge - 60
    p.speed = 72
    p.lateral = steer * p.limit
    const drive = { ...gas, steer, boost: true }
    for (let tick = 0; tick < 2400 && p.distance < bridge + 60; ++tick) {
      race.step(dt, drive)
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw)
      for (const x of [-p.halfWidth, p.halfWidth]) for (const z of [-p.halfLength, p.halfLength]) {
        const d = p.distance + z * c - x * s
        assert.ok(Math.abs(p.lateral + z * s + x * c) < descentWidth(d) / 2)
      }
    }
    assert.ok(p.distance >= bridge + 60)
    p.distance = bridge
    p.lateral = steer * p.limit
    race.step(dt, { ...gas, reset: true })
    assert.equal(p.lateral, 0)
    assert.equal(p.sideSpeed, 0)
  }
})

// Use only the normal pedals and digital steering. Look ahead a few seconds
// for the tightest radius, then estimate the speed we can brake down from.
const bends = Float64Array.from({ length: descentLength + 1 }, (_, d) => road624.at(d).curvature)
function attempt(car: typeof cars[number], kit: Tune['kit'], style: 'keys' | 'gentle' | 'held' | 'held-boost') {
  const race = new Race(road624, car, { ...makeTune(car), kit }, false, 'club')
  const p = race.player
  const input = { ...gas, boost: style === 'held-boost' }
  const turn = 20 * car.grip * kits[kit].grip
  const gentle = style === 'gentle'
  const ticks = gentle ? 30 : 12
  for (let i = 0; i < 450 * 120 && p.finished === null; ++i) {
    if (i % ticks === 0 && (gentle || style === 'keys')) {
      const curve = bends[Math.round(p.distance + .12 * p.speed)] ?? 0
      const line = Math.max(-.8, Math.min(.8, curve * 72))
      const demand = .56 * curve * p.speed ** 2 / Math.max(.2, turn * Math.min(1, p.speed / 16))
      const steer = demand + .36 * (line - p.lateral) - .16 * p.sideSpeed
      input.steer = Math.abs(steer) > .34 ? Math.sign(steer) : 0
      let safe = gentle ? 42 : 100
      for (let ahead = 0; ahead < 240; ahead += 3) {
        const k = bends[Math.round(p.distance + ahead + .21 * p.speed)]
        if (!k) continue
        const squared = turn / (.56 * Math.abs(k))
        const apex = .94 * Math.min(Math.sqrt(squared), squared / 16)
        safe = Math.min(safe, Math.sqrt(apex * apex + 22 * ahead))
      }
      input.brake = Number(p.speed > safe)
      input.throttle = 1 - input.brake
      input.boost = !gentle && p.speed > 18 && safe > p.speed + 6
    }
    race.step(dt, input)
  }
  assert.equal(p.finished, race.time)
  return race.time
}

test('a cautious starter can beat Rookie, and braking before the switchbacks beats Pro', () => {
  assert.ok(descentTarget('rookie') > descentTarget('club'))
  assert.ok(descentTarget('club') > descentTarget('pro'))
  assert.ok(attempt(cars[0], 'street', 'gentle') < descentTarget('rookie'))
  assert.ok(attempt(cars[0], 'street', 'keys') < descentTarget('pro'))
  const tractor = cars.find(c => c.id === 'massey-max')!
  assert.ok(attempt(tractor, 'rally', 'held-boost') > descentTarget('rookie'))
})

if (process.env.SANDUR_RACE_SWEEP === '1' && sweepTracks([road624]).length) {
  test('all car and kit combinations can beat the targets with steering, and none win on throttle alone', () => {
    for (const car of cars) for (const kit of ['street', 'rally', 'turbo'] as const) {
      const label = car.id + ' ' + kit
      assert.ok(attempt(car, kit, 'keys') < descentTarget('pro'), label)
      assert.ok(attempt(car, kit, 'gentle') < descentTarget('rookie'), label)
      assert.ok(attempt(car, kit, 'held') > descentTarget('rookie'), label)
      assert.ok(attempt(car, kit, 'held-boost') > descentTarget('rookie'), label)
    }
  })
}
