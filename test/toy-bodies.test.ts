import assert from 'node:assert/strict'
import test from 'node:test'
import { rememberedGround, Shape, State, ToyBodies } from '../src/toy-bodies'

const plank = { shape: Shape.Box, hx: .8, hy: .07, hz: .02, bounce: .34, grip: .55, drag: .22 } as const
const bale = { shape: Shape.Drum, hx: .675, hy: .675, hz: .6, bounce: .5, grip: .62, drag: .04, roll: .34 } as const
const run = (b: ToyBodies, seconds: number) => { for (let i = 0; i < seconds * 60; i++) b.step(1 / 60) }

test('a plank that flies comes to rest flat on the ground and falls asleep', () => {
  const b = new ToyBodies(4, () => 2), i = b.add(plank)
  b.place(i, 0, 3, 0, 0, 0, 0, 1)
  b.go(i, 12, 6, 1, 3, 5, -7)
  run(b, 12)
  assert.equal(b.state[i], State.Asleep)
  assert.ok(b.y(i) > 2 && b.y(i) < 2.16, 'lies on the ground, at ' + b.y(i))
  assert.ok(b.x(i) > 3, 'went the way it was sent')
})

test('a bale rolls down a hill and lies still where the hill ends', () => {
  const b = new ToyBodies(4, rememberedGround(x => x < 0 ? -.22 * x : 0)), i = b.add(bale)
  b.place(i, -30, 6.6 + .8, 0, 0, 0, 0, 1)
  b.go(i, 1, 0, 0, 0, 0, -1)
  run(b, 40)
  assert.ok(b.x(i) > -4, 'rolled down to ' + b.x(i))
  assert.equal(b.state[i], State.Asleep)
  assert.ok(Math.abs(b.y(i) - .675) < .12, 'lies on its side or its end at ' + b.y(i))
})

test('a car shoves what lies in its way and nothing ends inside it', () => {
  const b = new ToyBodies(4, () => 0), i = b.add(bale), car = { x: -20, y: 0, z: 0, fx: 1, fz: 0, vx: 25, vz: 0, wide: .92, long: 2.15, high: 1.45 }
  b.place(i, 0, .675, .2, 0, 0, 0, 1)
  b.go(i, 0, 0, 0, 0, 0, 0)
  b.cars[0] = car; b.carCount = 1
  for (let k = 0; k < 120; k++) {
    car.x += 25 / 60
    b.step(1 / 60)
    const inside = Math.abs(b.x(i) - car.x) < car.long - .1 && Math.abs(b.z(i)) < car.wide - .1 && b.y(i) < car.high - .3
    assert.ok(!inside, 'frame ' + k)
  }
  assert.ok(b.x(i) > 2)
})

test('it forgets the oldest piece when there is no room, and is empty after a reset', () => {
  const b = new ToyBodies(3, () => 0), first = b.add(plank)
  b.add(plank); b.add(plank)
  assert.equal(b.add(plank), first)
  b.reset()
  assert.ok(b.state.every(s => s === State.Free))
})
