import assert from 'node:assert/strict'
import test from 'node:test'
import { wakeUniforms, Wakes } from '../src/water/wakes'

test('whatever swims draws a V behind it, the stream carries it off, and the river is still again', () => {
  const w = new Wakes(0, 0, -.42, (_, z) => Math.abs(z) < 6)
  assert.ok(wakeUniforms.wakeAt.value.z > 0, 'the river knows where it lies')
  const swim = (seconds: number, at?: (t: number) => number) => { for (let t = 0; t < seconds; t += 1 / 60) { if (at) w.hull(0, at(t), 0, -1, .56, .23, .075, 1 / 60); w.update(1 / 60) } }
  swim(3.6, t => 4.5 - 2.1 * t)
  const nose = 4.5 - 2.1 * 3.6
  /** How far out to each side the crest of the wake stands, so many metres behind. */
  const crest = (back: number) => [-1, 1].map(side => {
    let best = 0, out = 0
    for (let x = .15; x < 4; x += .06) { const h = Math.abs(w.at(side * x - .42 * back / 2.1, nose + back)); if (h > best) { best = h; out = x } }
    return [out, best]
  })
  const near = crest(1.6), far = crest(4)
  console.log('the V: 1.6 m behind', near.map(([o, h]) => o.toFixed(2) + ' m out, ' + (h * 1000).toFixed(0) + ' mm'), '4 m behind', far.map(([o, h]) => o.toFixed(2) + ' m out, ' + (h * 1000).toFixed(0) + ' mm'))
  for (const i of [0, 1]) {
    assert.ok(far[i][0] > near[i][0] + .4, 'it opens')
    assert.ok(near[i][1] > .004 && near[i][1] < .12, 'one sees it, and it is no wall: ' + near[i][1])
  }
  assert.equal(w.at(0, 6.6), 0, 'nothing runs up the bank')
  w.drop(1, 1, .42, 1.5)
  swim(.4)
  let ring = 0
  for (let x = 0; x < 2; x += .06) ring = Math.max(ring, Math.abs(w.at(x, 1)))
  assert.ok(ring > .01 && ring < .3, 'a ring runs out: ' + ring)
  swim(25)
  for (let x = -6; x < 6; x += .5) for (let z = -5; z < 5; z += .5) assert.equal(w.at(x, z), 0)
  w.dispose()
  assert.equal(wakeUniforms.wakeAt.value.z, 0)
})
