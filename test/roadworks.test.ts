import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { Roadworks, roadworksResult } from '../src/roadworks'
import { readRoadworks, roadSteps, roadworksKey, saveRoadworks } from '../src/roadworks-play'
import { noise } from '../src/roadworks-sound'
import { roadTarget, trench } from '../src/roadworks-lay'
import { roadAcross } from '../src/roadworks-slide'
import { rockPhysics } from '../src/rock-body'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'
import { digitsIn, visibleText } from './visible-text'

const book = () => { const data = new Map<string, string>(); return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } } }
const none: Drive = { throttle: 0, brake: 0, steer: 0, clutch: 0, boost: false, handbrake: false, reset: false, shiftUp: false, shiftDown: false, item: false } as Drive
const note = (line: string) => { if (process.env.ROAD_LOG) appendFileSync(process.env.ROAD_LOG, line + '\n') }
/** A page that has nothing but what the game remembers. */
function remembers<R>(run: (store: ReturnType<typeof book>) => R) {
  const store = book(), page = globalThis as { window?: unknown }
  // The physics asks the window for the time.
  page.window = { localStorage: store, performance }
  try { return run(store) } finally { delete page.window }
}
/** The same dice every time. */
function dice(seed: number) { let a = seed * 7919 + 1; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function visit(pedals?: () => readonly [boolean, boolean]) {
  dice(1)
  const ends: string[] = [], car = cars.find(c => c.id === 'rover')!
  const ctx = { root: new T.Group(), hud: {} as HTMLElement, track: road624, light: 'day', winter: false, car, tune: makeTune, ground: terrainFor(road624), pedals, draw() {}, end(summary: string) { ends.push(summary) } } as unknown as FieldContext
  return { ctx, ends, field: new Roadworks(ctx, false, () => '') }
}

test('what the game remembers of it survives a bad save, and an old one', () => {
  const store = book()
  assert.deepEqual(readRoadworks(store), { completed: false, active: false, step: 0 })
  saveRoadworks({ completed: true, active: true, step: 3 }, store)
  assert.deepEqual(readRoadworks(store), { completed: true, active: true, step: 3 })
  store.data.set(roadworksKey, '{"active":true,"step":19}')
  assert.equal(readRoadworks(store).active, false)
  // An older visit had six machines, one after the other.
  store.data.set(roadworksKey, '{"active":true,"step":5,"spot":2,"gold":3}')
  assert.deepEqual(readRoadworks(store), { completed: false, active: true, step: 4 })
  store.data.set(roadworksKey, 'nonsense')
  assert.equal(readRoadworks(store).step, 0)
  const old = book()
  old.data.set('sandur.roadworks.v1', '{"completed":true}')
  assert.equal(readRoadworks(old).completed, true)
})
test('begun anew is begun anew, also for whoever leaves before the first machine is done', async () => {
  await rockPhysics()
  remembers(store => {
    saveRoadworks({ completed: true, active: true, step: 4 }, store)
    visit().field.dispose()
    assert.deepEqual(readRoadworks(store), { completed: true, active: false, step: 0 })
  })
})
test('the page after it has no number and no star count on it', () => {
  for (const lang of ['is', 'en'] as const) {
    setLanguage(lang)
    const html = roadworksResult()
    for (const act of ['story-menu', 'story-retry', 'home']) assert.ok(html.includes('data-act="' + act + '"'))
    assert.deepEqual(digitsIn(visibleText(html)), [])
  }
  setLanguage('is')
})
test('stones and gravel have no pitch of their own', () => {
  // It once came round every 419th sample, and every scoop of gravel sang at 1031 Hz.
  const data = noise(new Float32Array(24000)), whole = data.reduce((sum, x) => sum + x * x, 0)
  for (let lag = 8; lag < 4000; lag++) {
    let same = 0
    for (let i = lag; i < data.length; i++) same += data[i] * data[i - lag]
    assert.ok(Math.abs(same) < .05 * whole, 'it repeats after ' + lag)
  }
})
/** No stone of the trench stands so high that the gravel could not lie over it. */
function roomForGravel({ works: { site: { field: f } } }: Roadworks) {
  for (let v = roadAcross - 3; v <= roadAcross + 3; v += .2) for (let u = trench.u - 2; u <= trench.u + 2; u += .2) {
    const over = f.height(f.worldX(u, v), f.worldZ(u, v)) - roadTarget(f, u, v)
    assert.ok(over < -.05, 'at ' + u.toFixed(1) + ' ' + v.toFixed(1) + ' it stands ' + over.toFixed(2) + ' over the road')
  }
}
test('W alone mends the road, step by step', { timeout: 1_800_000 }, async () => {
  await rockPhysics()
  remembers(() => {
  const { field, ends } = visit(), dt = 1 / 30, input = { ...none, throttle: 1 }, wall = performance.now()
  let t = 0, step = 0, began = 0, mark = 0, won = -1
  // Whoever leaves while the first car drives over it has mended it: the win first, and then the place is cleared.
  const { house } = field['kit'] as unknown as { house: { won?(): void } }
  house.won = () => { won = t; assert.ok(readRoadworks().active, 'the place is still there'); assert.equal(ends.length, 0) }
  while (field.phase !== 'done' && t < 600) {
    field.update(dt, input)
    t += dt
    if (t > mark) { mark += 5; note([t.toFixed(0), field.play.step, field.haul.state, 'buckets ' + field.haul.buckets, 'load ' + field.haul.lorry.load.toFixed(2), 'heaped ' + field.haul.heaped, 'at ' + field.steps[field.play.step].root.position.toArray().map(v => v.toFixed(1)).join(' '), 'speed ' + field.steps[field.play.step].speed.toFixed(2), 'wall ' + Math.round((performance.now() - wall) / 1000)].join(' ')) }
    if (field.play.step !== step) { note('--- ' + roadSteps[step] + ' ' + Math.round(t - began) + ' s'); began = t; step = field.play.step; assert.deepEqual(readRoadworks(), { completed: false, active: true, step }); if (step === 3) roomForGravel(field) }
    assert.ok(t - began < 130, roadSteps[step] + ' never ends')
  }
  note('whole ' + Math.round(t) + ' s')
  assert.equal(field.phase, 'done')
  assert.equal(ends.length, 1)
  assert.ok(won > 0 && t - won > 8 && t - won < 13, 'written ' + (t - won).toFixed(1) + ' s before the end')
  assert.ok(t > 180 && t < 240, 'it takes ' + Math.round(t) + ' s')
  assert.deepEqual(readRoadworks(), { completed: true, active: false, step: 0 })
  // Enter during play does nothing, and breaks nothing.
  field.advance()
  field.dispose()
  })
})
for (const [name, throttle, pedals] of [['with no key at all', 0, undefined], ['with two people', 1, () => [true, true] as const], ['with a second one who does nothing', 1, () => [true, false] as const]] as const) test('the road is mended ' + name, { timeout: 1_800_000 }, async () => {
  await rockPhysics()
  remembers(() => {
    const { field, ends } = visit(pedals), dt = 1 / 30, input = { ...none, throttle }
    let t = 0
    for (; field.phase !== 'done' && t < 700; t += dt) field.update(dt, input)
    assert.equal(field.phase, 'done', 'after ' + Math.round(t) + ' s it is at ' + roadSteps[field.play.step])
    assert.equal(ends.length, 1)
    field.dispose()
  })
})
test('the child drives the family car over the new road: it goes under a held key, stands without one, and they leap within two seconds of its coming', { timeout: 900_000 }, async () => {
  await rockPhysics()
  for (const pair of [false, true]) remembers(() => {
    // On the road both roll; in the car it is the second one alone who holds a key.
    let mate = false
    const { field, ends } = visit(pair ? () => [mate && f.over < 0, mate] as const : undefined), dt = 1 / 30, f = field as unknown as { over: number, u: number, pace: number, come: number, lens: { sight: unknown, there: number }, end: unknown }
    const run = (secs: number, on: boolean) => { mate = on; for (let t = 0; t < secs && field.phase !== 'done'; t += dt) field.update(dt, { ...none, throttle: on ? 1 : 0 }) }
    field.skipTo(5)
    for (let t = 0; f.over < 0 && t < 120; t += dt) run(dt / 2, true)
    assert.ok(f.over >= 0, 'the road is never rolled')
    // The key is still down from the rolling: the car stands until the lens has come to it.
    let blind = 0
    for (; f.pace < .5 && blind < 9; blind += dt) run(dt / 2, true)
    assert.ok(f.lens.sight === f.end && f.lens.there > .85, 'it drives off unseen')
    assert.ok(blind < 4, 'the hands are tied for ' + blind.toFixed(1))
    // Nobody touches anything: the car waits for a hand.
    run(5, false)
    const waits = f.u
    assert.ok(f.pace < .1 && waits > 60, 'it goes by itself, at ' + waits.toFixed(1))
    run(2.5, true)
    assert.ok(f.pace > 5 && f.u < waits - 7, 'the key does not drive it: ' + f.pace.toFixed(1))
    run(5, false)
    const rests = f.u
    assert.ok(f.pace < .1, 'let go, it rolls on')
    run(1, false)
    assert.equal(f.u, rests)
    let came = -1, t = 0
    for (; field.phase !== 'done' && t < 20; t += dt) { run(dt / 2, true); if (came < 0 && f.come > 0) came = t }
    assert.equal(ends.length, 1)
    assert.ok(t < 12 && came > 0 && t - came > .6 && t - came < 1.6, 'it comes at ' + came.toFixed(1) + ' and they leap at ' + t.toFixed(1))
    field.dispose()
  })
})
test('whoever leaves in the middle comes back to the same step, or begins anew', { timeout: 900_000 }, async () => {
  await rockPhysics()
  remembers(() => {
    for (let step = 1; step < roadSteps.length; step++) {
      // Beginning anew clears the place, so it is written after that.
      const { ctx, field: anew } = visit()
      saveRoadworks({ completed: false, active: true, step })
      const back = new Roadworks(ctx, true, () => '')
      assert.equal(anew.play.step, 0)
      assert.equal(back.play.step, step)
      const { x, z } = back.steps[step].root.position
      for (let i = 0; i < 240; i++) back.update(1 / 30, { ...none, throttle: 1 })
      assert.equal(back.play.step, step)
      assert.ok(step === 2 || Math.hypot(back.steps[step].root.position.x - x, back.steps[step].root.position.z - z) > 1, 'nothing moves in step ' + step)
      anew.dispose(); back.dispose()
    }
  })
})
test('every step can be the first', { timeout: 900_000 }, async () => {
  await rockPhysics()
  const { field } = visit(), input = { ...none, throttle: 1 }
  for (let part = field.parts; part; part--) {
    field.skipTo(part)
    assert.equal(field.play.step, part - 1)
    for (let i = 0; i < 90; i++) field.update(1 / 30, input)
    const now = field.steps[part - 1], { x, y, z } = now.root.position
    assert.equal(field.play.step, part - 1)
    assert.ok(now.root.visible && Number.isFinite(x + y + z), 'step ' + part)
    // One machine of each kind is in sight, and only those that belong there.
    assert.equal(field.haul.lorry.root.visible, part < 3)
    assert.equal(field.gravel.lorry.root.visible, part > 2)
    // The one digger is at the slide, then at the trench, and beside the road when the gravel comes.
    const digs = field.works.site.field.along(field.pipe.digger.root.position.x, field.pipe.digger.root.position.z)
    assert.ok(part < 4 ? digs > 5 && digs < 22 : digs > 17, 'the digger at ' + digs.toFixed(0))
    for (const h of field.works.site.field.h) if (!Number.isFinite(h)) assert.fail('the ground is broken in step ' + part)
  }
  field.dispose()
})
