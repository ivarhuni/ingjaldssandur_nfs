import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { EarthField } from '../src/earth-field'
import { Flotsam } from '../src/earth-flotsam'
import { EarthWater } from '../src/earth-water'

const slope = () => new EarthField({ long: 24, wide: 24, cell: .1, x: 0, z: 0, fx: 1, fz: 0, ground: (_x, z) => z * .06 })

test('water runs downhill, fills a hollow, and none of it is lost', () => {
  const field = slope()
  // A pit across the slope with a bank below it.
  field.shape((u, v, _k, out) => { const pit = Math.hypot((u - 12) / 4, (v - 14) / 2); if (pit > 1) return false; out.gone = .8 * (1 - pit * pit); out.loose = 0; out.wet = .2; return true })
  const water = new EarthWater(field, { u: 2, v: 2, long: 20, wide: 20 })
  water.springs.push({ x: 12, z: 14.5, rate: .8 })
  const t = performance.now()
  for (let i = 0; i < 900; i++) water.step(1 / 60)
  const ms = (performance.now() - t) / 900
  assert.ok(water.deep(12, 14) > .5, 'the hollow is full: ' + water.deep(12, 14).toFixed(2))
  // The spring stops, and it comes to rest.
  water.springs[0].rate = 0
  for (let i = 0; i < 700; i++) water.step(1 / 60)
  assert.ok(Math.abs(water.level(11, 14) - water.level(13, 14)) < .04, 'and level: ' + [11, 12, 13].map(x => water.level(x, 14).toFixed(3)).join(' '))
  assert.ok(Math.abs(water.volume + water.gone - 15 * .8) < .1, 'poured 12, have ' + (water.volume + water.gone).toFixed(3))
  assert.ok(ms < 8, ms.toFixed(2) + ' ms a frame')
  console.log(JSON.stringify({ ms: +ms.toFixed(2), volume: +water.volume.toFixed(2), gone: +water.gone.toFixed(2) }))
})
test('it wears a gully through a bank of loose earth, and the earth lies further down', () => {
  const field = new EarthField({ long: 24, wide: 24, cell: .1, x: 0, z: 0, fx: 1, fz: 0, ground: (x, z) => z * .12 + .012 * (x - 12) ** 2 })
  field.shape((u, v, _k, out) => {
    const bank = Math.abs(v - 11), pit = Math.hypot((u - 12) / 4, (v - 14.5) / 2)
    if (bank < 1.6) { out.loose = .9 * (1 - (bank / 1.6) ** 2) - .12 * Math.exp(-((u - 12) ** 2)); out.mix[1] = 1; out.wet = .3; return true }
    if (pit < 1) { out.gone = .4 * (1 - pit * pit); out.loose = 0; return true }
    return false
  })
  let before = 0, after = 0
  for (const x of field.loose) before += x
  const top = field.height(12, 11), water = new EarthWater(field, { u: 1, v: 1, long: 22, wide: 22 })
  water.springs.push({ x: 12, z: 16, rate: .9 })
  for (let i = 0; i < 1500; i++) { water.step(1 / 60); field.settle(1); field.dirty.x0 = 0; field.dirty.x1 = field.nx - 1; field.dirty.z0 = 0; field.dirty.z1 = field.nz - 1 }
  assert.ok(field.height(12, 11) < top - .2, 'the bank went from ' + top.toFixed(2) + ' to ' + field.height(12, 11).toFixed(2))
  for (const x of field.loose) after += x
  assert.ok(after > before * .8)
})
test('a pipe takes it through', () => {
  const field = slope(), water = new EarthWater(field, { u: 1, v: 1, long: 22, wide: 22 })
  field.shape((u, v, _k, out) => { const pit = Math.hypot((u - 12) / 3, (v - 14) / 2); if (pit > 1) return false; out.gone = 1 * (1 - pit * pit); return true })
  water.pipes.push({ from: new T.Vector3(12, field.height(12, 14) + .1, 14), to: new T.Vector3(12, .3, 8), wide: .8, open: true, flow: 0 })
  water.springs.push({ x: 12, z: 15, rate: .3 })
  field.dirty.x0 = 0; field.dirty.x1 = field.nx - 1; field.dirty.z0 = 0; field.dirty.z1 = field.nz - 1
  for (let i = 0; i < 1200; i++) water.step(1 / 60)
  assert.ok(Math.abs(water.pipes[0].flow - .3) < .06, 'what comes in goes out ' + water.pipes[0].flow.toFixed(2))
})
test('clods of peat come out of the pipe, go along with the water, and lie on its ground or leave with it', () => {
  // A bed that falls to the left, and a pipe that ends half a metre over it.
  const field = new EarthField({ long: 24, wide: 24, cell: .1, x: 0, z: 0, fx: 1, fz: 0, ground: (x, z) => z * .03 + .12 * (x - 12) ** 2 }), water = new EarthWater(field, { u: 1, v: 1, long: 22, wide: 22 }), ground = (x: number, z: number) => field.height(x, z), peat = new Flotsam(water, ground)
  const mouth = new T.Vector3(12, field.height(12, 15) + .6, 15), at = new T.Matrix4(), p = new T.Vector3()
  let far = 15, most = 0
  for (let i = 0; i < 1500; i++) {
    water.pour(12, 14, i < 700 ? .4 / 60 : 0)
    water.step(1 / 60)
    if (i > 60 && i < 360) peat.bring(1 / 60, 6, mouth, mouth.y - .2, .3, 0, -2)
    peat.update(1 / 60)
    most = Math.max(most, peat.many)
    for (let k = 0; k < peat.many; k++) { peat.mesh.getMatrixAt(k, at); p.setFromMatrixPosition(at); far = Math.min(far, p.z); assert.ok(p.y > ground(p.x, p.z) - .06, 'one is under the ground') }
  }
  assert.ok(most > 20 && far < 8, most + ' of them, as far as ' + far.toFixed(1))
  // The water has gone: nothing hangs in the air.
  for (let k = 0; k < peat.many; k++) { peat.mesh.getMatrixAt(k, at); p.setFromMatrixPosition(at); assert.ok(p.y < Math.max(ground(p.x, p.z), water.level(p.x, p.z)) + .08, 'one hangs in the air') }
  peat.clear()
  assert.equal(peat.mesh.count, 0)
})
