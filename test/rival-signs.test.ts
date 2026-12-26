import assert from 'node:assert/strict'
import test from 'node:test'
import { Object3D } from 'three'
import type { Race } from '../src/race'
import { hushed } from '../src/ridge-fog'
import { RivalSigns } from '../src/rival-signs'
import type { VehicleModel } from '../src/types'

test('the black breath of a tractor thins out to nothing and never stands in the sky as a disc', () => {
  for (const rate of [24, 30, 60, 144]) {
    const signs = new RivalSigns(), car = { root: new Object3D(), lamps: {} } as unknown as VehicleModel
    const mind = { sheet: { id: 'oskar', greet: 0 }, turning: 0, grudge: -1, pushing: true }
    const race = { time: 0, racers: [{ distance: 0 }, { car: { id: 'massey-super' }, speed: 20 }], minds: { of: () => mind, events: [], scenes: { lineEnd: 0, carried: [0] } } }
    const { spot, tone } = signs.lamps.geometry.attributes
    let most = 0, thinnest = 1
    for (let i = 0; i < 4 * rate; i++) {
      race.time = i / rate
      mind.pushing = race.time < 2.5
      car.root.position.z = -20 * race.time
      signs.update(1 / rate, race as unknown as Race, [car, car])
      const n = signs.lamps.geometry.instanceCount
      most = Math.max(most, n)
      for (let k = 0; k < n; k++) {
        const cover = tone.getW(k)
        assert.ok(cover > 0 && cover <= .74 && Number.isFinite(tone.getX(k)), rate + ' pictures a second, ' + race.time.toFixed(2) + ' s: ' + cover)
        assert.ok(spot.getW(k) <= .42 + 2.1, 'it grows and stops')
        // The widest are the thinnest.
        if (spot.getW(k) > 2.45) thinnest = Math.min(thinnest, cover)
      }
    }
    assert.ok(most > 12 && thinnest < .06, most + ' breaths at once, the last with ' + thinnest)
    assert.equal(signs.lamps.visible, false, 'and then the air is clean')
    signs.dispose()
  }
})

test('the lamps that flash and the row on the roof are turned down with the other white lamps in the fog, the indicators are not', () => {
  const light = (white?: number) => {
    const signs = new RivalSigns(), car = { root: new Object3D(), lamps: { front: [.6, .7, -2], rear: [.6, .7, 2], frame: new Object3D(), white } } as unknown as VehicleModel
    const mind = { sheet: { id: 'halli', greet: 0 }, turning: 1, grudge: 0, pushing: false }
    const race = { time: .05, racers: [{ distance: 0 }, { car: { id: 'legacy03' }, speed: 20 }],
      minds: { of: () => mind, events: [{ id: 1, racer: 1, kind: 'even', time: 0 }], scenes: { lineEnd: 0, carried: [0] } } }
    signs.update(1 / 60, race as unknown as Race, [car, car])
    const { tone } = signs.lamps.geometry.attributes, all = Array.from({ length: signs.lamps.geometry.instanceCount }, (_, k) => tone.getY(k))
    signs.dispose()
    return all
  }
  const clear = light(), fog = light(hushed)
  assert.equal(clear.length, 2 + 2 + 4, 'an indicator at each end, two head lamps, four on the roof')
  fog.forEach((v, k) => assert.ok(Math.abs(v - clear[k] * (k < 2 ? 1 : hushed ** 2)) < 1e-5, k + ': ' + v + ' of ' + clear[k]))
  assert.ok(Math.max(...fog.slice(2)) < .3, 'no lamp of theirs is brighter than the fog')
})
