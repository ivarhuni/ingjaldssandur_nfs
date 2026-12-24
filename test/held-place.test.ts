import assert from 'node:assert/strict'
import test from 'node:test'
import { HeldPlace, placeCalm, placeHold, placeQuick } from '../src/hud-place'

// Sixty pictures a second of one place after another.
const run = (held: HeldPlace, from: number, seconds: number, place: (t: number) => number) => {
  const shown: number[] = []
  for (let t = from; t < from + seconds; t += 1 / 60) shown.push(held.read(place(t - from), t, false))
  return shown
}

test('a single pass on an open road shows almost at once', () => {
  const held = new HeldPlace()
  assert.equal(held.read(6, 0, true), 6)
  const shown = run(held, 10, 1, () => 5)
  const first = shown.indexOf(5) / 60
  assert.ok(first >= placeQuick - .02 && first <= placeQuick + .05, String(first))
})

test('a pack that trades places every half second does not make the figure flicker', () => {
  const held = new HeldPlace()
  held.read(4, 0, true)
  const shown = run(held, 10, 6, t => t < .4 ? 3 : Math.floor(t / .5) % 2 ? 4 : 3)
  assert.equal(shown.filter((place, i) => i && place !== shown[i - 1]).length, 1, 'only the first pass is shown')
  const calm = run(held, 16, 2, () => 4)
  assert.equal(calm.at(-1), 4)
  assert.ok(placeHold < placeCalm)
})

test('the grid, the line and a new race are never held back', () => {
  const held = new HeldPlace()
  held.read(12, 50, false)
  assert.equal(held.read(3, 50.1, true), 3)
  assert.equal(held.read(9, 0, false), 9, 'time starts again after a retry')
})
