import assert from 'node:assert/strict'
import test from 'node:test'
import { Attitude } from '../src/attitude'
import { cars } from '../src/cars'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Racer } from '../src/types'

const track = racingTracks.find(t => t.id === 'brekka')!
const racer = (over:Partial<Racer & {sideSpeed:number}>) => Object.freeze({car:cars.find(c => c.id === 'cx30')!, distance:600, lateral:0, speed:36, steer:0, yaw:0, sideSpeed:0, brake:false, boost:false, ...over}) as unknown as Racer
const bend = (curvature:number) => Object.assign(makeTrackFrame(), {curvature})
const hold = (r:Racer, curvature:number, room:number, seconds = 1.5) => {
  const a = new Attitude(), frame = bend(curvature)
  let most = 0
  for (let i = 0; i < seconds * 60; i++) { a.update(1 / 60, r, track, frame, room, 0, false, .77, 1.3, 1.33); most = Math.max(most, Math.abs(a.yaw)) }
  return {a, most}
}

test('in a slide the tail hangs out further, and the front wheels point back at the road', () => {
  const {a} = hold(racer({yaw:.36, steer:1}), .016, 8)
  assert.ok(a.slide > .95)
  assert.ok(a.yaw > .15, 'more angle than the simulation has')
  assert.ok(a.lock < -.2, 'opposite lock')
  const {a:clean} = hold(racer({steer:.5}), .008, 8)
  assert.equal(clean.slide, 0)
  assert.ok(clean.lock > 0, 'and into the bend when nothing slides')
})

test('the tail never swings into what stands beside it', () => {
  const r = racer({yaw:.36, steer:1})
  const free = hold(r, .016, 8).most, tight = hold(r, .016, .1).most
  assert.ok(tight < 1e-9 && free > .15, tight + ' ' + free)
})

test('drawing a slide, a jump and a landing leaves the racer as it was, and says once how hard it landed', () => {
  // A frozen racer throws on the first write.
  const r = racer({yaw:.3, steer:.8}), a = new Attitude(), frame = bend(.01)
  let slams = 0, worst = 0
  for (let i = 0; i < 120; i++) {
    const t = i / 60, lift = Math.max(0, 6 * t - 5 * t * t), air = lift > 0
    a.update(1 / 60, r, track, frame, 5, lift, air, .77, 1.3, 1.33)
    if (a.load.slam) { slams++; worst = a.load.slam }
    if (air) assert.equal(a.load.across, 0)
  }
  assert.equal(slams, 1)
  assert.ok(worst > 5 && worst < 6.5, 'falls at six metres a second: ' + worst)
})
