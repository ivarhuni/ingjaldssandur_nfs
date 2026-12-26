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

test('a lens that looks elsewhere draws no toy of a car on the signs, and one that looks at it does', () => {
  const { first, second } = pair(), place = trickPlaces(track)[0]
  const signs = new TrickSigns(track, 'day', false, roots(first).slice(0, 2).map((root, i) => ({ root, tall: hasTallCab(first.racers[i].car) })))
  const lens = new T.PerspectiveCamera(60, 1, .3, 900), view = new T.Frustum(), toys: T.Mesh[] = []
  Object.assign(first.player, { distance: place.spec.start - 60, lateral: 0 })
  signs.root.traverse(o => { if (o.name === 'The very car') toys.push(o as T.Mesh) })
  assert.ok(toys.length >= 2)
  for (let k = 0; k < 200; k++) {
    signs.update(1 / 20, first, second, true)
    signs.root.updateMatrixWorld()
    for (const toy of toys) {
      const middle = new T.Vector3().setFromMatrixPosition(toy.matrixWorld)
      for (const away of [false, true]) {
        lens.position.copy(middle).add(new T.Vector3(0, 2, 30))
        lens.lookAt(away ? middle.clone().setZ(middle.z + 90) : middle)
        lens.updateMatrixWorld()
        view.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse))
        assert.equal(!toy.frustumCulled || view.intersectsObject(toy), !away)
      }
      // The ball it is judged by holds all of it, however it turns.
      if (k % 40) continue
      const ball = toy.geometry.boundingSphere!.clone().applyMatrix4(toy.matrixWorld), at = toy.geometry.attributes.position, v = new T.Vector3()
      for (let i = 0; i < at.count; i += 7) assert.ok(ball.distanceToPoint(v.fromBufferAttribute(at as T.BufferAttribute, i).applyMatrix4(toy.matrixWorld)) < .001)
    }
  }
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
