import { strict as assert } from 'node:assert'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { practiceItemKinds } from '../src/race-items'
import { onGravel } from '../src/road-kind'
import { isRacingTrack, racingTracks, tracks } from '../src/tracks'
import { Training } from '../src/training'
import { trainingGates, trainingTrack } from '../src/training-course'
import type { Drive } from '../src/types'

const dt = 1 / 120
const go: Drive = {
  throttle: 1, brake: 0, steer: 0, boost: false, clutch: 0,
  handbrake: false, shiftUp: false, shiftDown: false, reset: false,
}
const start = (car = cars[0]) => new Training(car, makeTune(car), false)

test('the gentle gravel practice loop has its own geometry outside both circuit catalogues', () => {
  assert(onGravel(trainingTrack))
  assert(!isRacingTrack(trainingTrack))
  assert(![...tracks, ...racingTracks].some(t => t.id === trainingTrack.id || t.at === trainingTrack.at))
  assert.equal(racingTracks.length, 11)
  assert(trainingTrack.width >= 20)
  for (let d = 0; d < trainingTrack.length; d += 2) {
    const frame = trainingTrack.at(d)
    assert(Math.abs(frame.forward.y) < .045)
    assert(Math.abs(frame.curvature) < 1 / 110)
  }
  assert.equal(trainingGates[0].distance, 0)
  for (const [i, gate] of trainingGates.entries()) {
    const next = trainingGates[i + 1]?.distance ?? trainingTrack.length
    assert(next - gate.distance > 100)
  }
})

test('holding one pedal repeats all item lessons without timing, contact or stolen pickups', () => {
  for (const car of cars.filter(c => ['cx30', 'massey', 'motorbike'].includes(c.id))) {
    const r = start(car)
    r.items.setSeed(678)
    assert.equal(r.countdown, 0)
    for (let i = 0; i < 1200; i++) r.step(dt, { ...go, throttle: 0 })
    assert.equal(r.player.distance, 0)
    assert.equal(r.earned.size, 0)
    for (let round = 0; round < 2; round++) {
      const uses = new Set(), hits = new Set()
      let block = false, magnet = false, pad = false
      for (let i = 0; i < 120 * 130 && r.rounds === round; i++) {
        r.step(dt, go)
        assert.equal(r.player.finished, null)
        assert.equal(r.impact, 0)
        for (const event of r.items.events) {
          if (event.age) continue
          if (event.kind === 'pickup') {
            assert.equal(event.racer, 0)
            if (event.item === 'turbo' && r.items.player.magnet && event.distance - r.player.distance > 20) magnet = true
          }
          if (event.kind === 'use' && event.racer === 0) uses.add(event.item)
          if (event.kind === 'hit' && event.owner === 0) hits.add(event.item)
          if (event.kind === 'block' && !event.deflected && !event.racer) block = true
          if (event.kind === 'pad' && !event.racer) pad = true
        }
      }
      assert.equal(r.rounds, round + 1)
      assert.equal(r.lapTimes.length, 0)
      assert.deepEqual(uses, new Set(practiceItemKinds))
      assert.deepEqual(hits, new Set(['bale', 'tyre', 'oil']))
      assert(block && magnet && pad)
      assert(!r.earned.has('camera') && !r.earned.has('reset'))
    }
  }
})

test('practice accepts real inputs, pending drift release, pad hop and queued prizes in one loop', () => {
  const r = start()
  let current = -1, began = 0, pending = false, hop = false
  for (let i = 0; i < 120 * 130 && !r.rounds; i++) {
    if (current !== r.stage) { current = r.stage; began = r.time }
    const elapsed = r.time - began
    const slide = r.lesson === 'drift' && elapsed < .8
    if (r.lesson === 'camera') r.cameraChanged()
    r.step(dt, {
      ...go,
      steer: r.lesson === 'steer' && elapsed < .3 || slide ? r.direction : 0,
      brake: r.lesson === 'brake' && elapsed < .5 ? 1 : 0,
      boost: r.lesson === 'nitro' && elapsed < 1.6,
      handbrake: slide || r.padHop?.cue === 'hop',
      item: !!r.items.player.held && !r.succeeded,
      reset: r.lesson === 'reset' && !r.succeeded,
    })
    pending ||= r.driftReleased
    hop ||= !!r.padHop?.flash
    assert(!r.automaticUse)
  }
  assert.equal(r.rounds, 1)
  assert(pending && hop)
  assert.deepEqual(r.earned, new Set(trainingGates.map(gate => gate.lesson)))
  assert.equal(start().earned.size, 0)
})

test('manual practice credits only a valid shift when Recover returns to first gear', () => {
  for (const shift of [{}, { shiftDown: true }, { shiftUp: true }]) {
    const r = new Training(cars[0], makeTune(cars[0]), true)
    r.player.distance = trainingGates.find(gate => gate.lesson === 'gear')!.distance
    r.player.speed = 15
    r.gear = 2
    r.step(dt, go)
    r.step(dt, { ...go, reset: true, ...shift })
    assert.equal(r.gear, shift.shiftUp ? 2 : 1)
    assert.equal(r.earned.has('gear'), !!shift.shiftUp)
    r.step(dt, { ...go, shiftUp: true })
    assert.ok(r.earned.has('gear'))
  }
})

test('manual practice accepts a real shift and respects the gearbox downshift limit', () => {
  const r = new Training(cars[0], makeTune(cars[0]), true, false)
  r.player.distance = trainingGates.find(gate => gate.lesson === 'gear')!.distance
  r.player.speed = 25
  r.step(dt, go)
  assert.equal(r.earned.size, 0)
  r.step(dt, { ...go, clutch: 1, shiftUp: true })
  assert(r.earned.has('gear'))
  assert(!r.canDownshift)
  r.step(dt, { ...go, shiftDown: true })
  assert.equal(r.gear, 2)
  r.player.speed = 10
  assert(r.canDownshift)
  r.step(dt, { ...go, clutch: 1, shiftDown: true })
  assert.equal(r.gear, 1)
})
