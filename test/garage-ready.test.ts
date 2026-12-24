import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { buildOf, order, ring } from '../src/garage-ready'

test('the ring names every other vehicle once, the nearest first', () => {
  for (const at of [0, 5, cars.length - 1]) {
    const near = ring(cars, at)
    assert.equal(new Set(near).size, cars.length - 1)
    assert.ok(!near.includes(cars[at]))
    assert.equal(near[0], cars[(at + 1) % cars.length])
    assert.equal(near[1], cars[(at + cars.length - 1) % cars.length])
  }
  assert.deepEqual(ring(['a'], 0), [])
  assert.deepEqual(ring(['a', 'b'], 0), ['b'])
})

test('one vehicle of every other build goes first, and none is forgotten', () => {
  const here = cars.findIndex(car => car.id === 'cx30'), near = ring(cars, here), queue = order(near, buildOf, buildOf(cars[here]))
  assert.equal(queue.length, near.length)
  assert.equal(new Set(queue).size, near.length)
  assert.deepEqual(new Set(queue.slice(0, 5).map(buildOf)), new Set(['massey', 'motorbike', 'lundi', 'toggi', 'rover']))
})
