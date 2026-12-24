import assert from 'node:assert/strict'
import test from 'node:test'
import { SideGlass } from '../src/cockpit/side-glass'
import { spots, strokeTime, Weathering, type Weather } from '../src/cockpit/weathering'

// The left half of the glass is within reach of the blades.
const glass = () => new Weathering(1.3, .6, x => x < 0)
const dry: Weather = { wet: 0, time: 0, speed: 45 }
function run(w: Weathering, seconds: number, weather: Weather) {
  let strokes = 0
  for (let t = 0; t < seconds; t += 1/60) { const before = w.phase; w.update(1/60, weather); if (before >= 0 && (w.phase < 0 || w.phase < before)) strokes++ }
  return strokes
}

test('a clean dry road leaves the glass and the wipers alone', () => {
  const w = glass(), before = w.outside
  assert.equal(run(w, 60, dry), 0)
  assert.ok(Math.abs(w.outside - before) < .01)
})

test('a rough road clouds the glass until the driver wipes a clean arc', () => {
  const w = glass()
  assert.equal(run(w, 20, { ...dry, rough: 1 }), 0)
  const cloudy = w.inside
  assert.ok(cloudy > .3)
  assert.equal(run(w, 18, { ...dry, rough: 1 }), 2)
  assert.ok(w.inside < cloudy && w.outside > .8, `${w.inside} inside, ${w.outside} outside`)
  assert.equal(w.phase, -1)
  assert.ok(w.rested > 1 && w.rested < 16)
})

test('a hard landing throws mud on the glass, and two strokes take it off where they reach', () => {
  const w = glass()
  w.update(1/60, { ...dry, slam: 3 })
  assert.equal(w.mud.filter(m => m.w > 0).length, 0)
  for (let i = 0; i < 4; i++) w.update(1/60, { ...dry, slam: 9 })
  assert.equal(w.mud.filter(m => m.w > 0).length, spots)
  for (const m of w.mud) assert.ok(Math.abs(m.x) < .65 && m.y > 0 && m.y < .6 && Math.abs(m.x + .26*1.3) >= .099, 'on the glass, not before the eyes')
  assert.equal(run(w, 4.5, dry), 2)
  assert.ok(w.mud.every(m => m.w === 0 || m.x >= 0))
  run(w, 25, dry)
  assert.ok(w.mud.every(m => m.w === 0), 'the rest dries and falls off')
})

test('rain wipes without a pause, a drizzle and snow now and then', () => {
  assert.ok(Math.abs(run(glass(), 20, { ...dry, wet: 1 }) - 20/strokeTime) <= 1)
  const light = run(glass(), 20, { ...dry, wet: .2 }), snow = run(glass(), 20, { ...dry, cold: true })
  assert.ok(light > 3 && light < 8, String(light))
  assert.ok(snow >= 2 && snow <= 3, String(snow))
  const w = glass()
  run(w, 10, { ...dry, wet: 1 }); run(w, 3, dry)
  assert.equal(w.phase, -1, 'and rests when it is over')
  assert.ok(w.outside < .15)
})

test('a new race starts with the same glass, and a paused one does not move', () => {
  const w = glass()
  run(w, 50, { ...dry, rough: 1, slam: 8 })
  w.reset()
  const { outside, inside, phase, since, rested } = glass()
  assert.deepEqual({ outside: w.outside, inside: w.inside, phase: w.phase, since: w.since, rested: w.rested }, { outside, inside, phase, since, rested })
  assert.ok(w.mud.every(m => m.w === 0))
  run(w, 2.6, { ...dry, wet: 1 })
  const at = [w.phase, w.since, w.outside]
  for (let i = 0; i < 100; i++) w.update(0, { ...dry, wet: 1 })
  assert.deepEqual([w.phase, w.since, w.outside], at)
})

test('the side windows are only drawn when something is on them', () => {
  const side = new SideGlass([[[-.7, .9, -.4], [-.7, .9, .5], [-.6, 1.3, .5], [-.6, 1.3, 0]]])
  side.update(1/60, dry)
  assert.ok(!side.mesh.visible)
  side.update(1/60, { ...dry, wet: .3 })
  assert.ok(side.mesh.visible)
  side.update(1/60, { ...dry, cold: true })
  assert.ok(side.mesh.visible)
})
