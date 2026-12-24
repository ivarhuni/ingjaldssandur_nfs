import assert from 'node:assert/strict'
import test from 'node:test'
import { Object3D, Vector3 } from 'three'
import { flightLift, flightOf, flightPoses } from '../src/item-flight'
import { HitLens, hitLens } from '../src/item-hit-lens'
import type { ReactionMark } from '../src/reaction-pose'

// The chase lens as the race places it: behind the car on its road, a little above.
function fly(mark: ReactionMark, chase: { back: number, up: number }) {
  const lens = new HitLens(), car = new Object3D(), eye = new Vector3(), target = new Vector3()
  const forward = new Vector3(0, 0, 1), right = new Vector3(1, 0, 0), seen: { at: number, up: number, far: number }[] = []
  const flight = flightOf(mark)!
  for (let at = 0; at < flight.length; at += 1 / 60) {
    const road = 40 * at
    car.position.set(0, flightLift(mark, at), road)
    eye.set(0, chase.up, road - chase.back)
    target.set(0, .8, road + 6)
    lens.place(1 / 60, mark, at, car, 0, eye, target, forward, right, false)
    seen.push({at, up: eye.y - car.position.y, far: Math.hypot(eye.x - car.position.x, eye.z - car.position.z)})
  }
  return {flight, seen}
}

test('through a whole flight the lens is close behind the thrown car and above it', () => {
  for (const pose of flightPoses) for (const soft of [true, false]) for (const chase of [{back: 6.4, up: 2.4}, {back: 15, up: .6}]) {
    const {flight, seen} = fly({kind: 'flip', pose, soft, side: 1, power: 1, seed: 40}, chase)
    // A quarter of a second to get there: it glides, it does not cut.
    for (const {at, up, far} of seen.filter(s => s.at > .25 && s.at < flight.air)) {
      const where = `${pose} ${soft ? 'soft' : 'hard'} at ${at.toFixed(2)} s`
      assert.ok(up > hitLens.above[0] - .75 && up < hitLens.above[1] + .3, `${where}: ${up.toFixed(2)} m above`)
      assert.ok(far < hitLens.behind + (chase.back > 12 ? 1.6 : .1), `${where}: ${far.toFixed(2)} m behind`)
    }
  }
})

test('the lens does not jump when the flight begins or ends', () => {
  for (const pose of flightPoses) {
    const {seen} = fly({kind: 'flip', pose, soft: false, side: -1, power: 1.3, seed: 7}, {back: 6.4, up: 2.4})
    for (let i = 1; i < seen.length; i++)
      assert.ok(Math.abs(seen[i].up - seen[i - 1].up) < .45 && Math.abs(seen[i].far - seen[i - 1].far) < .45, `${pose} at ${seen[i].at.toFixed(2)} s`)
  }
})

test('a car that is not thrown keeps its chase lens', () => {
  const lens = new HitLens(), car = new Object3D(), eye = new Vector3(0, .6, -15), target = new Vector3(0, .8, 6)
  assert.equal(lens.place(1 / 60, null, 0, car, 0, eye, target, new Vector3(0, 0, 1), new Vector3(1, 0, 0), false), 0)
  assert.deepEqual(eye.toArray(), [0, .6, -15])
})
