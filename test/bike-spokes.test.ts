import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { armCovers } from '../src/bike-spokes'
import { makeVehicle } from '../src/vehicle'

const spec = cars.find(car => car.id === 'motorbike')!

test('an arm covers its own width all the way out, and again on every repeat', () => {
  const arms = [[.04, 0, .2, 0, .03]] as const
  for (const turn of [0, 1, 4]) {
    const at = turn * 2 * Math.PI / 5
    assert.equal(armCovers(arms, 5, .12, at), 1)
    assert.equal(armCovers(arms, 5, .12, at + .2), 0)
  }
  assert.equal(armCovers(arms, 5, .22, 0), 0)
})

test('the spokes of the motorbike stand still in the garage and give way to their own smear at speed', () => {
  const bike = makeVehicle(spec, makeTune(spec)), wheel = bike.root.getObjectByName('Front wheel')!
  const spokes = wheel.getObjectByName('Wheel and hub')!, layer = wheel.getObjectByName('Swept spokes')!
  assert.ok(spokes.visible && !layer.visible)
  for (let i = 0; i < 10; i++) bike.update(1 / 60, 40, 0, false, false)
  assert.ok(!spokes.visible && layer.visible)
  const angle = wheel.rotation.x
  bike.update(0, 40, 0, false, false)
  assert.equal(wheel.rotation.x, angle)
  bike.resetMotion!()
  assert.ok(spokes.visible && !layer.visible)
  const position = (layer as T.Mesh<T.BufferGeometry>).geometry.attributes.position
  assert.ok(position.array.every(Number.isFinite))
})
