import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EarthField } from '../src/earth-field'
import { sitePlan } from '../src/earth-site'
import { road624 } from '../src/road-624'
import { halfRoad, layRoad, pond, roadTarget, stretch, trench, trenchFloor, type Stage } from '../src/roadworks-lay'
import { roadAcross, slideMiddle, slideSite } from '../src/roadworks-slide'

const field = new EarthField(sitePlan(road624, slideSite)), at = (u: number, v: number) => field.height(field.worldX(u, v), field.worldZ(u, v)), old = (u: number, v: number) => field.old(field.worldX(u, v), field.worldZ(u, v))
const middle = old(slideMiddle, roadAcross)

test('the slide lies over the road, and every stage after it leaves the road the next machine needs', () => {
  layRoad(field, 0)
  assert.ok(at(slideMiddle, roadAcross) - middle > 1.2, 'the road is gone')
  for (const stage of [1, 2, 3, 4, 5, 6] as Stage[]) {
    layRoad(field, stage)
    const open = at(trench.u, roadAcross) - middle
    if (stage < 3) assert.ok(Math.abs(open - trenchFloor(roadAcross)) < .06, stage + ' the trench is open: ' + open.toFixed(2))
    else assert.ok(open > -.2, stage + ' stone lies over the pipe: ' + open.toFixed(2))
    for (const h of field.h) assert.ok(Number.isFinite(h))
  }
})
test('the finished road is as high as the dozer was told, and hard', () => {
  layRoad(field, 6)
  for (let u = stretch.from + 1.5; u < stretch.to - 1.5; u += 1.3) for (let v = roadAcross - halfRoad + .8; v < roadAcross + halfRoad - .6; v += .9) {
    const k = field.index(field.worldX(u, v), field.worldZ(u, v))
    assert.ok(Math.abs(field.h[k] - roadTarget(field, u, v)) < .05, u.toFixed(1) + ' ' + v.toFixed(1) + ': ' + (field.h[k] - roadTarget(field, u, v)).toFixed(3))
    assert.equal(field.state[4 * k], 255)
  }
})
test('the heaps hold about what the road needs', () => {
  const inRoad = (stage: Stage) => { layRoad(field, stage); let have = 0; for (let v = roadAcross - halfRoad; v < roadAcross + halfRoad; v += .1) for (let u = stretch.from; u < stretch.to; u += .1) { const k = field.index(field.worldX(u, v), field.worldZ(u, v)); have += (field.h[k] - field.natural[k]) * .01 } return have }
  const heaps = inRoad(4), road = inRoad(6)
  assert.ok(heaps > road * .75 && heaps < road * 1.9, 'heaps ' + heaps.toFixed(1) + ' m³, road ' + road.toFixed(1) + ' m³')
})
test('the pond is held back until somebody digs', () => {
  layRoad(field, 1)
  const deep = at(pond.u, pond.v) - middle, bank = at(pond.u, pond.bank) - middle
  assert.ok(deep < -.5, deep.toFixed(2)); assert.ok(bank > .1, bank.toFixed(2))
})
