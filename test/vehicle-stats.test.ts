import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { stats } from '../src/garage'
import { setLanguage } from '../src/i18n'
import { vehiclePips } from '../src/vehicle-stats'

// Hraði, Hröðun and Grip on a 1–5 scale across the sixteen base vehicles.
const table: Record<string, [number, number, number]> = {
  cx30: [3, 1, 3], volvo: [2, 2, 3], lancer: [3, 1, 4], legacy01: [3, 2, 4],
  legacy03: [3, 1, 4], corolla: [2, 3, 3], cx3: [2, 1, 5], rover: [2, 2, 4],
  massey: [1, 4, 3], 'massey-rally': [2, 3, 4], 'massey-rod': [3, 2, 3], 'massey-super': [4, 4, 2],
  'massey-max': [5, 5, 1], motorbike: [5, 4, 5], lundi: [3, 2, 4], toggi: [2, 3, 4],
}
const lit = (html: string) => [...html.matchAll(/<span class="pips"[^>]*>(.*?)<\/span>/g)]
  .map(m => (m[1].match(/class="pip on"/g) ?? []).length)
const figures = (html: string) => [...html.matchAll(/<b>([^ <]+)/g)].map(m => m[1])

test('every vehicle shows its real top speed, acceleration and grip as pinned pips', () => {
  assert.deepEqual(Object.keys(table).sort(), cars.map(c => c.id).sort())
  for (const car of cars) {
    const pips = vehiclePips(car)
    assert.deepEqual([pips.speed, pips.acceleration, pips.grip], table[car.id], car.id)
    for (const n of Object.values(pips)) assert.ok(Number.isInteger(n) && n >= 1 && n <= 5, car.id)
  }
  const at = (key: 'speed' | 'acceleration' | 'grip', n: number) => cars.filter(c => vehiclePips(c)[key] === n).map(c => c.id).sort()
  assert.deepEqual(at('speed', 1), ['massey'])
  assert.deepEqual(at('speed', 5), ['massey-max', 'motorbike'])
  assert.deepEqual(at('grip', 1), ['massey-max'])
  assert.deepEqual(at('grip', 5), ['cx3', 'motorbike'])
})

test('the Barn shows a pip bar after each figure without disturbing the figures', () => {
  for (const language of ['en', 'is'] as const) {
    setLanguage(language)
    for (const car of cars) {
      const html = stats(car, makeTune(car))
      assert.deepEqual(lit(html), table[car.id], car.id)
      assert.equal((html.match(/<b>/g) ?? []).length, 3, car.id)
      assert.equal(figures(html).length, 3, car.id)
      assert.doesNotMatch(html, /class="pips[^"]*(gain|loss)/)
      // The bar follows the figure inside the same metric.
      for (const metric of html.match(/<div>.*?<\/div>/g)!.slice(0, 3)) assert.match(metric, /<\/b><span class="pips"/, car.id)
    }
  }
  setLanguage('en')
})

test('parts move the figures, never the pips', () => {
  setLanguage('en')
  for (const car of cars) {
    const stock = stats(car, makeTune(car))
    const tuned = stats(car, { ...makeTune(car), kit: 'turbo', wing: false, tyres: 'slick' })
    assert.notDeepEqual(figures(tuned), figures(stock), car.id)
    assert.deepEqual(lit(tuned), lit(stock), car.id)
  }
})
