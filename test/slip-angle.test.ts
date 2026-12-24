import assert from 'node:assert/strict'
import test from 'node:test'
import { SlipAngle, footings, type Footing, type Hands } from '../src/slip-angle'

const deg = Math.PI / 180
const hands = (over:Partial<Hands> = {}):Hands => ({speed:38, steer:.45, throttle:1, brake:0, handbrake:true, across:22, asked:1, assisted:false, ...over})
const hold = (h:Hands, f:Footing, seconds:number, slip = new SlipAngle()) => {
  for (let i = 0; i < seconds * 120; i++) slip.step(1 / 120, h, f)
  return slip
}

test('on every surface a slide that is steered for the road rests in the window that pays, and full lock falls out of it', () => {
  for (const [name, f] of Object.entries(footings)) {
    const held = hold(hands(), f, 1.5), forced = hold(hands({steer:1}), f, 1.5)
    assert.ok(held.sweet > .9, name + ' ' + held.angle / deg)
    assert.ok(forced.sweet < .35, name + ' ' + forced.angle / deg)
    assert.ok(held.grip > forced.grip - .001 && held.drag < forced.drag, name)
  }
})

test('the runway answers first and the snow last', () => {
  const quick = (f:Footing) => {
    const slip = new SlipAngle()
    let t = 0
    while (slip.angle < .8 * f.rest * deg && t < 3) { slip.step(1 / 120, hands(), f); t += 1 / 120 }
    return t
  }
  assert.ok(quick(footings.asphalt) < quick(footings.gravel))
  assert.ok(quick(footings.gravel) < quick(footings.snow))
})

test('a tail that went too far comes back on opposite lock and not by itself', () => {
  const lost = () => { const s = hold(hands(), footings.gravel, .5); s.angle = 52 * deg; s.rate = 0; return s }
  const left = hold(hands({steer:.8}), footings.gravel, .4, lost()), caught = hold(hands({steer:-.8}), footings.gravel, .4, lost())
  assert.ok(caught.angle < 34 * deg && left.angle > caught.angle + 6 * deg, left.angle / deg + ' ' + caught.angle / deg)
})

test('a helped driver is held inside the window with the wheel on the stop, and lifting off never throws the tail', () => {
  let most = 0
  const slip = new SlipAngle()
  for (let i = 0; i < 360; i++) { slip.step(1 / 120, hands({steer:1, assisted:true}), footings.gravel); most = Math.max(most, slip.angle) }
  assert.ok(most < 35 * deg && slip.over === 0, String(most / deg))
  const roll = new SlipAngle(), lift = (assisted:boolean) => {
    roll.clear()
    hold(hands({asked:0, handbrake:false, steer:.8, assisted}), footings.gravel, .5, roll)
    hold(hands({asked:0, handbrake:false, steer:.8, throttle:0, assisted}), footings.gravel, .15, roll)
    return roll.by
  }
  assert.equal(lift(true), 'none')
  assert.equal(lift(false), 'lift')
})

test('let go, and the tail is home within half a second without swinging far to the other side', () => {
  const slip = hold(hands(), footings.gravel, 1)
  let under = 0
  for (let i = 0; i < 60; i++) { slip.step(1 / 120, hands({handbrake:false, asked:0, steer:0, across:6}), footings.gravel); under = Math.min(under, slip.angle) }
  assert.equal(slip.side, 0)
  assert.ok(Math.abs(slip.angle) < 4 * deg && under > -5 * deg, slip.angle / deg + ' ' + under / deg)
})
