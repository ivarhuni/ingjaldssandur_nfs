import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { changePart, stats } from '../src/garage'
import { setLanguage } from '../src/i18n'
import { compounds, spoilers } from '../src/parts'
import { kits, performance } from '../src/performance'
import { Race } from '../src/race'
import { tracks } from '../src/tracks'
import type { Car, Tune } from '../src/types'

// The Garage panel lists top speed, acceleration and grip, in that order.
const figures = (html: string) => [...html.matchAll(/<b>([^ <]+)/g)].map(m => m[1])
const expected = (car: Car, spec: Pick<Race['spec'], 'top' | 'power' | 'grip'>) => [
  (car.topSpeed * spec.top).toFixed(0),
  (car.acceleration * spec.power).toFixed(1),
  (car.grip * spec.grip * 100).toFixed(0),
]

test('Garage stats show the resolved limits for every setup, spoiler, wing state and compound', () => {
  setLanguage('en')
  for (const car of cars) for (const kit of Object.keys(kits) as Tune['kit'][]) {
    for (const wing of [true, false]) for (const spoiler of spoilers) for (const tyres of compounds) {
      const tune: Tune = { ...makeTune(car), kit, wing, spoiler, tyres }
      assert.deepEqual(figures(stats(car, tune)), expected(car, performance(tune)),
        car.id + ' ' + kit + ' ' + (wing ? spoiler : 'off') + ' ' + tyres)
    }
  }
})

test('removing the wing in the Garage shows the race its higher top speed and lower grip', () => {
  setLanguage('en')
  for (const car of cars) {
    const tune = makeTune(car)
    assert.doesNotMatch(stats(car, tune), /class="(gain|loss)"/, car.id + ' factory build')
    changePart(car, tune, 'spoiler', -1)
    assert.equal(tune.wing, false, car.id)
    const panel = stats(car, tune)
    assert.deepEqual(figures(panel), expected(car, new Race(tracks[0], car, tune, false, 'club', 1).spec), car.id)
    assert.match(panel, /Top speed<span class="gain">\+\d+<\/span>/, car.id)
    assert.match(panel, /Grip<span class="loss">−\d+<\/span>/, car.id)
  }
})
