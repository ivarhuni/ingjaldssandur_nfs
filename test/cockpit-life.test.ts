import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars } from '../src/cars'
import { cabinLight } from '../src/cockpit/material'
import { atRest, Head, Pendulum, feel, type Feel } from '../src/cockpit/motion'
import { digits, Prints } from '../src/cockpit/prints'
import { bottle, lampsFor, quietReading, revs, Signals, signOf, signs, slide, type Sign } from '../src/cockpit/signals'
import { toyOf } from '../src/cockpit/holder'
import { tractorDress } from '../src/cockpit/characters'
import { lookOf } from '../src/cockpit/looks'
import { itemKinds } from '../src/item-core'
import { restingLoad } from '../src/sprung-body'

// What the cabins say and how they move. How they look is judged by eye.

const lit = (over: Partial<ReturnType<typeof quietReading>>, clock = 0): Sign[] => {
  const lamps = lampsFor({ ...quietReading(), speed: 30, field: 6, place: 4, laps: 3, ...over }, clock)
  return signs.filter(s => lamps[s] > 0)
}

test('each lamp burns for one thing only, and none for nothing', () => {
  assert.deepEqual(lit({ nitro: .5 }), [])
  assert.deepEqual(lit({ nitro: 1 }), ['flame'])
  assert.deepEqual(lit({ nitro: .5, safe: true }), ['shield'])
  assert.deepEqual(lit({ nitro: .5, danger: true }), ['rocket'])
  assert.deepEqual(lit({ nitro: .5, place: 1, time: 4 }), ['crown'])
  // Nobody leads before the start, and nobody leads alone.
  assert.deepEqual(lit({ nitro: .5, place: 1, time: 0 }), [])
  assert.deepEqual(lit({ nitro: .5, place: 1, time: 4, field: 1 }), [])
  assert.deepEqual(lit({ nitro: .5, lap: 3 }), ['flag'])
  assert.deepEqual(lit({ nitro: .5, bend: -.5 }), ['left'])
  assert.deepEqual(lit({ nitro: .5, bend: .5 }), ['right'])
  assert.deepEqual(lit({ nitro: .5, wet: true }), ['drop'])
  assert.deepEqual(lit({ nitro: .5, night: 1 }), ['beam'])
})

test('a warning blinks, a state does not', () => {
  const seen = (over: Parameters<typeof lit>[0], s: Sign) => new Set(Array.from({ length: 60 }, (_, i) => lit(over, i / 60).includes(s))).size
  assert.equal(seen({ danger: true }, 'rocket'), 2)
  assert.equal(seen({ safe: true }, 'shield'), 1)
})

test('the lamps show at the start line that they work, then the rows fill with the drive', () => {
  const light = cabinLight([], new T.Vector3()), s = new Signals(light), quiet = { ...quietReading(), nitro: .5 }
  s.reset()
  for (let i = 0; i < 20; i++) s.update(1 / 60, quiet)
  for (const name of ['rocket', 'crown', 'left'] as const) assert.ok(light.signs.value[signOf(name)] > .9, name)
  for (let i = 0; i < 120; i++) s.update(1 / 60, quiet)
  for (const name of ['rocket', 'crown', 'left'] as const) assert.ok(light.signs.value[signOf(name)] < .02, name)
  assert.equal(light.bars.value[bottle].w, .5)
  assert.equal(light.bars.value[revs].w, 0)
  s.update(1 / 60, { ...quiet, rpm: quiet.redline, drift: .4, sliding: true, place: 12, gear: 5 })
  assert.equal(light.bars.value[revs].w, 1)
  assert.equal(light.bars.value[slide].w, .4)
  assert.equal(light.reels.value.x, 5)
  assert.ok(light.reels.value.y < digits.length)
  // The push that a slide has earned takes the band over until it is spent.
  s.update(1 / 60, { ...quiet, push: .7 })
  assert.equal(light.bars.value[slide].w, .7)
})

test('no two prints share a place on the sheet, and a full sheet says so', () => {
  const p = new Prints()
  if (typeof document !== 'undefined') return
  // Without a canvas the places are still dealt out.
  const all = Array.from({ length: 8 }, () => p.paint(384, 300, () => {}))
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok(a.u1 < b.u0 || b.u1 < a.u0 || a.v1 < b.v0 || b.v1 < a.v0)
  assert.throws(() => { for (let i = 0; i < 40; i++) p.paint(384, 300, () => {}) }, /full/)
  p.dispose()
})

test('every item a track can deal fits the cup as a toy with its foot on the ground', () => {
  for (const kind of itemKinds) {
    const g = toyOf(kind)
    g.computeBoundingBox()
    const { min, max } = g.boundingBox!
    assert.ok(Math.abs(min.y) < 1e-6 && max.y <= 1.001 && max.y > .2, kind + ' is ' + max.y)
    assert.ok(Math.max(-min.x, max.x) < .56, kind + ' is as wide as ' + (max.x - min.x))
    assert.equal(toyOf(kind), g)
  }
})

const drive = (over: Partial<Feel>, seconds = 2, rate = 60) => {
  const head = new Head(), f = { ...atRest(), speed: 40, ...over }
  for (let i = 0; i < seconds * rate; i++) head.update(1 / rate, f)
  return head
}

test('the head goes where the body throws it', () => {
  // Backwards is positive z, up is y, right is x.
  assert.ok(drive({ along: 12 }).at.z > .02, 'pressed into the seat')
  const braking = drive({ along: -26 })
  assert.ok(braking.at.z < -.04 && braking.at.z > -.06, 'thrown at the wheel by ' + braking.at.z)
  assert.ok(braking.nod > .015 && braking.nod < .035, 'nods ' + braking.nod)
  const bend = drive({ across: 16, bend: .5 })
  assert.ok(bend.at.x < -.025 && bend.at.x > -.05)
  // Eight to twelve degrees into the bend, never more.
  assert.ok(bend.turn > .13 && bend.turn < .21, 'looks ' + bend.turn)
  assert.ok(bend.tilt > .01)
  // The nose points into the bend: the eyes stay on the road.
  const slide = drive({ bend: .5, slip: .3 }).turn
  assert.ok(slide < bend.turn - .03 && slide > .08, 'looks ' + slide)
})

test('a landing sinks the head and the seat brings it back', () => {
  const head = new Head(), f = { ...atRest(), speed: 40 }
  let low = 0
  head.update(1 / 60, { ...f, slam: 8 })
  for (let i = 0; i < 90; i++) { head.update(1 / 60, f); low = Math.min(low, head.at.y) }
  assert.ok(low < -.02 && low >= -.061, 'sinks ' + low)
  assert.ok(Math.abs(head.at.y) < .004)
})

test('the head moves the same at 30 and at 144 frames a second', () => {
  for (const t of [.1, .3, .6]) {
    const a = drive({ along: -20, across: 9, bend: .3 }, t, 30), b = drive({ along: -20, across: 9, bend: .3 }, t, 144)
    assert.ok(a.at.distanceTo(b.at) < .0035, 'after ' + t + ' s: ' + a.at.distanceTo(b.at))
    assert.ok(Math.abs(a.turn - b.turn) < .006)
  }
})

test('gravel trembles by a centimetre, and nothing moves when motion is off', () => {
  const head = new Head()
  let most = 0
  for (let i = 0; i < 240; i++) { head.update(1 / 60, { ...atRest(), speed: 40, ground: .045 * Math.sin(i * 1.7) }); most = Math.max(most, Math.abs(head.at.y)) }
  assert.ok(most > .004 && most < .024, 'trembles ' + most)
  head.update(1 / 60, { ...atRest(), ground: .05, along: -20, still: true })
  assert.equal(head.at.length() + Math.abs(head.nod) + Math.abs(head.turn), 0)
})

test('a trinket hangs back when the car leaves, stays on its cord and comes to rest', () => {
  const g = new T.Group(), p = new Pendulum(g), f = { ...atRest(), speed: 20 }, bob = () => new T.Vector3(0, -1, 0).applyEuler(g.rotation)
  for (let i = 0; i < 300; i++) p.update(1 / 60, { ...f, along: 10 })
  assert.ok(bob().z > .2, 'towards the driver')
  for (let i = 0; i < 300; i++) p.update(1 / 60, { ...f, across: 12 })
  assert.ok(bob().x < -.2, 'to the outside of a right-hand bend')
  for (let i = 0; i < 400; i++) { p.update(1 / 30, { ...f, along: i % 7 * 20 - 60, across: 60 - i % 5 * 30, slam: i % 40 ? 0 : 14, up: -7 }); assert.ok(Math.abs(g.rotation.x) < 1 && Math.abs(g.rotation.z) < 1) }
  for (let i = 0; i < 900; i++) p.update(1 / 60, atRest())
  assert.ok(bob().y < -.995)
})

test('in the air everything floats', () => {
  const f = atRest()
  feel(f, { ...restingLoad(), air: true, lift: 2 }, 0)
  assert.ok(f.up < -5)
  feel(f, undefined, 0)
  assert.equal(f.up, 0)
})

test('no two machines are dressed alike', () => {
  const road = cars.filter(c => !c.id.startsWith('massey') && c.id !== 'motorbike'), look = road.map(c => { const { top, band, cloth, accent } = lookOf(c); return JSON.stringify([top, band, cloth, accent]) })
  assert.equal(new Set(look).size, road.length)
  const tractors = cars.filter(c => c.id.startsWith('massey')).map(c => JSON.stringify(tractorDress(c.id, 0xd72027)))
  assert.equal(new Set(tractors).size, 5)
})
