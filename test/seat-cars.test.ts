import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { climbCar, freeCar, pointCar, walkCar } from '../src/seat-cars'

test('whoever joins gets the car he wishes for, or a free one', () => {
  const [first, second, third] = cars
  assert.equal(freeCar([first], third.id), third)
  assert.equal(freeCar([first, third], third.id, second.id), second)
  assert.equal(freeCar([first], first.id, 'no-such-car', undefined), second)
  assert.equal(freeCar([], first.id), first)
  for (const mine of cars) assert.notEqual(freeCar([mine], mine.id), mine)
})

test('walking steps over the car of the other seat, both ways round the list, and comes back the same way', () => {
  for (const other of cars) for (const step of [-1, 1] as const) {
    const start = cars.find(car => car !== other)!, seen = [start]
    for (let car = walkCar(start, step, [start, other]); car !== start; car = walkCar(car, step, [car, other])) {
      assert.notEqual(car, other)
      assert.equal(walkCar(car, step === 1 ? -1 : 1, [other]), seen.at(-1))
      seen.push(car)
      assert.ok(seen.length <= cars.length)
    }
    assert.equal(seen.length, cars.length - 1)
  }
  assert.equal(walkCar(cars[0], 1, cars), cars[0], 'nowhere to go')
})

test('the grid steps over it too, and a click on it takes nothing', () => {
  const columns = 8, at = (line: number, column: number) => cars[line * columns + column]
  assert.equal(cars.length, 2 * columns)
  assert.equal(climbCar(at(0, 3), 1, [], columns), at(1, 3))
  assert.equal(climbCar(at(0, 3), 1, [at(1, 3)], columns), at(1, 2))
  assert.equal(climbCar(at(1, 0), -1, [at(0, 0)], columns), at(0, 1))
  assert.equal(climbCar(at(0, 3), -1, [], columns), undefined)
  assert.equal(climbCar(at(1, 3), 1, [], columns), undefined)
  assert.equal(pointCar(at(0, 1), at(0, 0), [at(0, 1)]), undefined)
  assert.equal(pointCar(at(0, 0), at(0, 0), [at(0, 0), at(0, 1)]), at(0, 0))
})
