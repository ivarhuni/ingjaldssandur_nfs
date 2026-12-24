import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, hasTallCab, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { stuntDivide } from '../src/open-track'
import { Race } from '../src/race'
import { trickPlaces } from '../src/race-tricks'
import { SplitRace } from '../src/split-race'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'
import { TrickSigns } from '../src/trick-signs'
import { makeVehicle } from '../src/vehicle'

// What two drivers on one machine look at together: neither may spoil it for the other.

test.afterEach(() => activateGraphics({ quality: 'low' }))
const track = racingTracks.find(t => t.id === 'brekka')!
function pair() {
  const first = new Race(track, cars[0], makeTune(cars[0]), false, 'club')
  first.countdown = 0
  return new SplitRace(first, makeTune(cars[1]))
}
const roots = (race: Race) => race.racers.map(d => makeVehicle(d.car, makeTune(d.car)).root)

test('whoever goes round the great place through the heath lights no arch for the one on the road', () => {
  const { first, second } = pair(), place = trickPlaces(track)[0], a = first.player, b = second.player
  const signs = new TrickSigns(track, 'day', false, roots(first).slice(0, 2).map((root, i) => ({ root, tall: hasTallCab(first.racers[i].car) })))
  const arch = signs.root.getObjectByName('The flash') as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  const green = () => { signs.update(1 / 60, first, second, true); return arch.material.color.g > 1.5 * arch.material.color.r }
  const round = () => a.limit + stuntDivide(track, a.distance) + 3
  Object.assign(b, { distance: place.sweet, lateral: 0, speed: 40 })
  Object.assign(a, { distance: place.sweet - 400, lateral: 0, speed: 40 })
  assert.ok(green(), 'now, for the one who is there')
  b.distance = place.sweet - 44
  assert.ok(!green())
  a.distance = place.sweet
  assert.ok(green(), 'the first of two on the road')
  a.lateral = round()
  assert.ok(!green(), 'beside the road')
})

test('one of two is home: the fire of the other burns no faster', () => {
  activateGraphics({ quality: 'high' })
  const { first, second } = pair(), fx = new TrackPowers(track, 'day'), nitro = fx.nitro!
  fx.bindCars(roots(first).map((root, i) => ({ root, id: first.racers[i].car.id })))
  let burnt = 0
  const step = nitro.step.bind(nitro)
  nitro.step = (car, dt, ...rest) => { if (car === 1) burnt += dt; step(car, dt, ...rest) }
  const drive = (home: Race, away: Race) => {
    home.time = away.time = 100
    fx.update(first, first, true, true)
    fx.update(second, second, true, true)
    fx.update(first, first, true)
    fx.update(second, second, true)
    burnt = 0
    for (let i = 1; i <= 60; i++) {
      away.time = 100 + i / 60
      fx.update(first, first, true)
      fx.update(second, second, true)
    }
    return burnt
  }
  assert.ok(Math.abs(drive(first, second) - 1) < .02, 'seat one is home: ' + burnt)
  assert.ok(Math.abs(drive(second, first) - 1) < .02, 'seat two is home: ' + burnt)
})
