import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { makeSpray } from '../src/spray'
import { makeTrackFrame, tracks } from '../src/tracks'
import type { Track } from '../src/types'

test('in-place route frames match fresh samples at crests, grid slots and lap seams', () => {
  const out = makeTrackFrame()
  const { position, forward, right } = out
  for (const track of tracks) {
    const distances = [-3 * track.length, -17, -.001, 0, .001, track.length, 2 * track.length + .1]
    for (let i = 1; i < 128; i++) distances.push(track.length * i / 128)
    for (const distance of distances) {
      position.setScalar(NaN)
      forward.setScalar(NaN)
      right.setScalar(NaN)
      out.curvature = NaN
      const sample = track.at(distance, out)
      assert.equal(sample, out)
      assert.equal(sample.position, position)
      assert.equal(sample.forward, forward)
      assert.equal(sample.right, right)
      assert.deepEqual(sample, track.at(distance))
    }
  }
})

test('driver, rival and lookahead frames can coexist without sharing any vectors', () => {
  const [a, b] = tracks
  const driver = a.at(12, makeTrackFrame())
  const rival = a.at(12)
  const lookahead = a.at(12, makeTrackFrame())
  driver.position.addScaledVector(driver.right, 2.7)
  driver.forward.negate()
  driver.right.negate()
  driver.curvature = 1
  assert.deepEqual(rival, a.at(12))
  assert.deepEqual(lookahead, rival)
  b.at(42, lookahead)
  assert.deepEqual(rival, a.at(12))
  assert.deepEqual(lookahead, b.at(42))
  assert.notDeepEqual(driver, rival)
})

test('four-car spray reuses one frame for setup and live sampling', () => {
  const source = tracks[0]
  const samples = new Set()
  const track: Track = {
    ...source,
    at(distance, out) {
      const frame = source.at(distance, out)
      samples.add(frame)
      return frame
    },
  }
  const race = new Race(track, cars[0], makeTune(cars[0]), false, 'club')
  assert.equal(samples.size, 1, 'grade and bend lookup tables')
  samples.clear()
  const spray = makeSpray(track)
  race.countdown = 0
  for (let i = 0; i < 120; i++) {
    for (const driver of race.racers) {
      driver.speed = 36
      driver.distance += driver.speed / 120
    }
    spray.update(1 / 120, race)
  }
  assert.equal(samples.size, 1)
})
