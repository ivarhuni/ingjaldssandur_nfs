import assert from 'node:assert/strict'
import test from 'node:test'
import { SprungBody, restingLoad, springsFor } from '../src/sprung-body'
import type { Car } from '../src/types'

const machines:Car['id'][] = ['cx30', 'lancer', 'rover', 'massey', 'motorbike']
const ride = (id:Car['id'], hz:number, seconds:number, push:(t:number, load:ReturnType<typeof restingLoad>) => void, see:(t:number, body:SprungBody) => void) => {
  const body = new SprungBody(springsFor(id)), load = restingLoad()
  for (let i = 0; i < Math.round(seconds * hz); i++) {
    push(i / hz, load)
    body.update(1 / hz, load)
    see((i + 1) / hz, body)
    load.slam = 0
  }
  return body
}

test('a body leans, dives and swallows a landing alike at 30, 60 and 240 frames a second', () => {
  for (const id of machines) {
    const runs = [30, 60, 240].map(hz => {
      const at:number[] = []
      ride(id, hz, 3, (t, load) => {
        load.across = t < 1.5 ? 22 : -22
        load.along = t < 1.5 ? 0 : -14
      }, (t, b) => { if (Math.abs(t * 2 - Math.round(t * 2)) < 1e-6) at.push(b.roll, b.pitch) })
      return at
    })
    for (const run of runs) run.forEach((x, i) => assert.ok(Math.abs(x - runs[2][i]) < .006, id + ' ' + x + ' against ' + runs[2][i]))
  }
})

test('every machine leans out of the bend within its limit, and the tractor arrives last and swings longest', () => {
  const peak = (id:Car['id']) => {
    let most = 0, when = 0, again = 0
    const body = ride(id, 120, 4, (_, load) => { load.across = 30 }, (t, b) => {
      if (Math.abs(b.roll) > most) { most = Math.abs(b.roll); when = t }
      if (t > 1 && t < 3) again = Math.max(again, Math.abs(b.roll))
    })
    const {lean} = springsFor(id)
    assert.ok(body.roll > 0, 'a bend to the right presses the body to the left')
    assert.ok(most <= 1.7 * lean + 1e-9)
    return {most, when, end:Math.abs(body.roll)}
  }
  const car = peak('cx30'), tractor = peak('massey'), low = peak('lancer')
  assert.ok(tractor.most > car.most && car.most > low.most)
  assert.ok(tractor.when > 1.5 * car.when, tractor.when + ' ' + car.when)
  assert.ok(car.most > 1.1 * car.end && car.most < 1.35 * car.end, 'it goes past its mark once and is caught')
})

test('a small jump stays off the stops, a big one meets them, and both are over in two seconds', () => {
  for (const [fall, stops] of [[2, false], [12, true]] as const) {
    let hit = 0, low = 0
    const body = ride('cx30', 120, 2, (t, load) => { load.slam = t === 0 ? fall : 0 }, (_, b) => { hit = Math.max(hit, b.bottomed); low = Math.min(low, b.heave) })
    assert.equal(hit > 0, stops)
    assert.ok(low < -.02 && low >= -springsFor('cx30').bump)
    assert.ok(Math.abs(body.heave) < .004 && Math.abs(body.pitch) < .004)
  }
})

test('in the air all four wheels hang, and no load moves the body', () => {
  const body = ride('rover', 60, 1, (_, load) => { load.air = true; load.wheels.fill(.05) }, () => {})
  for (const hub of body.hub) assert.ok(Math.abs(hub + springsFor('rover').droop) < .002)
  assert.ok(Math.abs(body.roll) < 1e-9)
})
