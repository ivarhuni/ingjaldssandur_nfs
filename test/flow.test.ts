import assert from 'node:assert/strict'
import test from 'node:test'
import { EASE_IN, EASE_OUT, POP, SPRING, flows, springEasing } from '../src/flow'

const stops = (curve: string) => curve.slice('linear('.length, -1).split(',').map(Number)

test('the spring settles at 1 and never leaves 0 to 1.2', () => {
  const values = stops(SPRING)
  assert.equal(values.length, 29)
  assert.equal(values[0], 0)
  assert.equal(values.at(-1), 1)
  for (const v of values) assert.ok(v >= 0 && v <= 1.2, String(v))
  // It overshoots a little, as the slab's spring should, and comes back.
  assert.ok(Math.max(...values) > 1)
  assert.ok(Math.abs(values.at(-2)! - 1) < .03)
  for (const damping of [.5, .62, .8]) for (const v of stops(springEasing(damping))) assert.ok(v >= 0 && v <= 1.2)
})

test('the motion tokens are the decision\'s (7.1)', () => {
  assert.equal(EASE_OUT, 'cubic-bezier(.16,1,.3,1)')
  assert.equal(EASE_IN, 'cubic-bezier(.5,0,.75,0)')
  assert.equal(POP, 'cubic-bezier(.3,1.45,.55,1)')
})

test('screens flow into each other only inside the front end', () => {
  const front = ['home', 'players', 'cup', 'events', 'settings', 'graphics', 'controls', 'playlist', 'credits', 'language',
    'lan', 'garage', 'map', 'trial', 'activity', 'story-setup', 'story-atlas', 'shelf', 'driver', 'split', 'tour']
  for (const from of front) for (const to of front) assert.equal(flows(from, to), from !== to, from + ' to ' + to)
  // Race start, pause, resume and results stay instant.
  for (const instant of ['loading', 'race', 'pause', 'finish', 'field', 'field-pause', 'field-finish', 'photo', 'recovery']) {
    for (const other of ['home', 'settings', instant]) {
      assert.equal(flows(instant, other), false, instant + ' to ' + other)
      assert.equal(flows(other, instant), false, other + ' to ' + instant)
    }
  }
})
