import assert from 'node:assert/strict'
import test from 'node:test'
import { racingPanels } from '../src/body-stripes'
import { cars, hasBolt, makeTune } from '../src/cars'
import { bodyRail, boltStrip } from '../src/garage'
import { buildKey } from '../src/garage-ready'
import { changeOf } from '../src/garage-show'
import { setLanguage } from '../src/i18n'
import { performance } from '../src/performance'
import { liveryColors, palette, readProfile } from '../src/profile'
import type { Car, Tune } from '../src/types'

const mazda = cars[0]

/** Everything the painter does to the sheet, in order. The browser's paths are only their own text here. */
function drawn(car: Car, tune: Tune) {
  const log: unknown[] = [], was = globalThis.Path2D
  globalThis.Path2D = class { constructor(readonly d: string) {} toJSON() { return this.d } } as unknown as typeof Path2D
  const c = new Proxy({}, {
    set: (_, key, value) => { log.push([key, value]); return true },
    get: (_, key) => (...args: unknown[]) => {
      log.push([key, ...args])
      if (key === 'createLinearGradient') return { addColorStop: (...stop: unknown[]) => log.push(stop) }
      if (key === 'measureText') return { width: 100 }
    },
  }) as unknown as CanvasRenderingContext2D
  try { racingPanels(c, car, tune, '30', tune.accent) } finally { globalThis.Path2D = was }
  return JSON.stringify(log)
}

test('the lightning is off for everybody at first, and only the CX-30 has it', () => {
  assert.deepEqual(cars.filter(hasBolt).map(c => c.id), ['cx30'])
  assert.equal(makeTune(mazda).bolt, false)
  for (const car of cars.slice(1)) assert.ok(!('bolt' in makeTune(car)), car.id)
})

test('switched off the sheet is painted as before, and no other car can wear it', () => {
  const { bolt, ...old } = makeTune(mazda)
  assert.equal(drawn(mazda, { ...old, bolt }), drawn(mazda, old))
  assert.notEqual(drawn(mazda, { ...old, bolt: true }), drawn(mazda, old))
  for (const car of cars.slice(1)) assert.equal(drawn(car, { ...makeTune(car), bolt: true }), drawn(car, makeTune(car)), car.id)
})

test('it is painted on both sides in every paint and accent, and the number stays', () => {
  for (const paint of [mazda.paint, ...palette]) for (const accent of liveryColors(mazda)) {
    const sheet = drawn(mazda, { ...makeTune(mazda), paint, accent, bolt: true })
    assert.equal(sheet.split('["fillText","30"').length - 1, 2)
    assert.equal(sheet.split('M1448 24').length - 1, 4, 'edge and silver, left and right')
    assert.ok(sheet.includes(JSON.stringify(['strokeStyle', accent])))
  }
})

test('the save keeps it, an old save has none and a broken one is not believed', () => {
  const p = readProfile(null)
  assert.equal(p.tunes.cx30.bolt, false)
  p.tunes.cx30.bolt = true
  assert.deepEqual(readProfile(JSON.stringify(p)).tunes, p.tunes)
  // A save from 1.7.0 knows nothing of it and loses nothing.
  const old = JSON.parse(JSON.stringify(p))
  delete old.tunes.cx30.bolt
  old.tunes.cx30.paint = palette[4]
  assert.deepEqual(readProfile(JSON.stringify(old)).tunes.cx30, { ...p.tunes.cx30, bolt: false, paint: palette[4] })
  for (const bolt of [1, 'true', null, {}, [true]]) {
    old.tunes.cx30.bolt = bolt
    assert.equal(readProfile(JSON.stringify(old)).tunes.cx30.bolt, false)
  }
  old.tunes.volvo.bolt = true
  assert.ok(!('bolt' in readProfile(JSON.stringify(old)).tunes.volvo))
})

test('the garage builds the car again when it is pressed, and says what is new', () => {
  const off = makeTune(mazda), on = { ...off, bolt: true }
  assert.notEqual(buildKey(mazda, on), buildKey(mazda, off))
  const { bolt: _, ...old } = off
  assert.equal(buildKey(mazda, old), buildKey(mazda, off))
  assert.equal(changeOf(off, on), 'bolt')
  assert.equal(changeOf(on, off), 'bolt')
  assert.deepEqual(performance(on), performance(off))
})

test('its tile stands below the livery and shows the flank as it is, one tap on the other one', t => {
  t.after(() => setLanguage('en'))
  for (const [language, name, yes, no] of [['is', 'Elding', 'Á', 'Af'], ['en', 'Lightning', 'On', 'Off']] as const) {
    setLanguage(language)
    const acts = (car: Car) => [...bodyRail(car, makeTune(car)).matchAll(/data-act="(\w+)"/g)].map(m => m[1])
    assert.deepEqual(acts(mazda), ['kit', 'paint', 'accent', 'bolt', 'neon'])
    for (const car of cars.slice(1)) assert.ok(!acts(car).includes('bolt'), car.id)
    const pictures = [false, true].map(bolt => {
      const tune = { ...makeTune(mazda), bolt }, rail = bodyRail(mazda, tune), strip = boltStrip(tune)
      assert.ok(rail.includes('aria-label="' + name + ' · ' + (bolt ? yes : no) + '"'))
      assert.equal(strip.match(/aria-pressed="true"/g)?.length, 1)
      assert.match(strip, /data-delta="0"[^>]+aria-pressed="true"/)
      assert.match(strip, /data-delta="1"[^>]+aria-pressed="false"/)
      return rail.match(/data-act="bolt"[^]*?<\/svg>/)![0].match(/<svg[^]*/)![0]
    })
    assert.notEqual(pictures[0], pictures[1])
  }
})
