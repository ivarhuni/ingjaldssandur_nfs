import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { CalmLens, type Sight } from '../src/calm-lens'
import { EarthField } from '../src/earth-field'
import { armGap, biteSight, eyeHigh, gapTo, heapSight, type Sweep } from '../src/roadworks-sights'

const flat = () => 0
test('the lens in the front row stands out of the way of the arm, over the ground, and sees the teeth', () => {
  const arm: Sweep = { x: 0, z: 0, far: 8.75, from: -1.1, to: 1.95 }, stand = new T.Vector3()
  for (const hill of [flat, (x: number, z: number) => 1.6 * Math.max(0, 1 - Math.hypot(x - 1, z + 10) / 4)]) for (const look of [-.4, 0, .5]) for (const r of [5.5, 7, 8.6]) {
    const bite = { x: Math.sin(look) * r, z: -Math.cos(look) * r, look }, { eye } = biteSight(hill, arm, stand, bite, -1), name = look + ' ' + r
    assert.ok(gapTo(arm, eye) >= armGap - 1e-6, name + ': the arm comes as near as ' + gapTo(arm, eye).toFixed(2))
    assert.ok(eye.y >= hill(eye.x, eye.z) + eyeHigh - 1e-6, name + ': it stands ' + eye.y.toFixed(2))
    for (let u = .15; u < .95; u += .1) assert.ok(hill(bite.x + (eye.x - bite.x) * u, bite.z + (eye.z - bite.z) * u) < hill(bite.x, bite.z) + (eye.y - hill(bite.x, bite.z)) * u + .02, name + ': a hump lies before the teeth')
  }
  const { eye } = heapSight(flat, { x: 3, z: 4 }, .7, -1)
  assert.ok(Math.abs(Math.hypot(eye.x - 3, eye.z - 4) - 5) < .1, 'five metres from the heap')
})
test('on its way the lens turns like a head: never faster than one can follow, never through the ground', () => {
  const at = (x: number, y: number, z: number, tx: number, ty: number, tz: number, travel: number): Sight => ({ eye: new T.Vector3(x, y, z), aim: new T.Vector3(tx, ty, tz), fov: 45, travel })
  const hill = (x: number) => 1.4 * Math.max(0, 1 - Math.abs(x - 6) / 5), dt = 1 / 60, was = new T.Vector3(), now = new T.Vector3()
  // To the side, to the other side of what it looks at, and eighty metres along a road.
  for (const [from, to] of [[at(0, 1.2, 0, 4, .5, -6, 1), at(12, 1.2, -2, 4, .5, -6, 2.6)], [at(0, 6, 0, 0, 1, -12, 1), at(0, 6, -24, 0, 1, -12, 4)], [at(0, 1.3, 0, 0, 1, 6, 1), at(4, 7, -80, 0, 0, -92, 3.4)]]) {
    const lens = new CalmLens(from, hill)
    lens.go(to)
    let most = 0
    for (let t = 0; t < 4.2; t += dt) {
      was.subVectors(lens.aim, lens.eye).normalize()
      lens.update(dt)
      now.subVectors(lens.aim, lens.eye).normalize()
      most = Math.max(most, was.angleTo(now) / dt * 180 / Math.PI)
      assert.ok(lens.eye.y > hill(lens.eye.x) + .8, 'it goes through the ground')
    }
    assert.ok(lens.eye.distanceTo(to.eye) < 1e-6 && lens.aim.distanceTo(to.aim) < 1e-6)
    assert.ok(most < 150, 'it turns ' + most.toFixed(0) + ' degrees a second')
  }
})
test('the walls of a pit are read from the surface that was laid out', () => {
  const field = new EarthField({ long: 8, wide: 8, cell: .1, x: 0, z: 0, fx: 1, fz: 0, ground: flat })
  field.shape((_u, _v, _k, out) => { out.loose = 2; out.gone = 0; out.was = .5; out.mix[1] = 1; return true })
  const k = field.index(4, 4)
  assert.ok(Math.abs(field.laid[k] - 2.5) < 1e-6)
  // Two metres down in it lies the clay, and the bucket brings it up.
  field.cut(3.6, 4, 1, 4.4, 4, 1, 1)
  const got = field.cut(3.6, 4, .4, 4.4, 4, .4, 1)
  assert.ok(got.mix[2] > .05, 'clay ' + got.mix[2].toFixed(2))
  field.reset()
  assert.equal(field.laid[k], 0)
})
