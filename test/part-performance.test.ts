import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { compounds, nitrousSystems, spoilers } from '../src/parts'
import { kits, performance } from '../src/performance'
import { Race } from '../src/race'
import { road624 } from '../src/road-624'
import { tracks } from '../src/tracks'
import type { Drive, Track, Tune } from '../src/types'

const dt = 1 / 120
const car = cars[0]
const coast: Drive = {
  steer: 0, throttle: 0, brake: 0, clutch: 0, handbrake: false, boost: false,
  shiftUp: false, shiftDown: false, reset: false,
}
const full = { ...coast, throttle: 1, boost: true }
const straight: Track = {
  ...tracks[0], length: 4000, width: 14, laps: 1,
  at: s => ({
    position: new Vector3(0, 0, -s), forward: new Vector3(0, 0, -1),
    right: new Vector3(1, 0, 0), curvature: 0,
  }),
}

function rolling(parts: Partial<Tune>, assisted = false, track = straight) {
  const race = new Race(track, car, { ...makeTune(car), ...parts }, false, 'rookie', 1, assisted)
  race.countdown = 0
  race.player.lateral = 0
  race.player.speed = 40
  race.gear = 6
  return race
}

function drive(race: Race, seconds: number, input: Drive) {
  for (let i = 0; i < Math.round(seconds / dt); i++) race.step(dt, input)
}

test('the original three setups keep their multipliers and standard bottle for every car', () => {
  for (const model of cars) for (const kit of Object.keys(kits) as Tune['kit'][]) {
    const tune = { ...makeTune(model), kit }
    const spec = performance(tune)
    assert.deepEqual(spec, { ...kits[kit], boost: { thrust: 8.5, drain: .215, refill: .035, slide: .21, top: 1.16 } })
    assert.deepEqual(performance({ ...tune, rim: 'mesh', finish: 'bronze', neon: false }), spec)
  }
})

test('every setup, spoiler, compound and bottle combination stays within the handling envelope', () => {
  for (const kit of Object.keys(kits) as Tune['kit'][]) for (const spoiler of [...spoilers, 'off'] as const) {
    for (const tyres of compounds) for (const nitrous of nitrousSystems) {
      const spec = performance({ ...makeTune(car), kit, tyres, nitrous,
        wing: spoiler !== 'off', spoiler: spoiler === 'off' ? 'gt' : spoiler })
      const { boost } = spec
      assert.equal(spec.power, kits[kit].power)
      assert.ok(spec.top > .95 && spec.top < 1.08)
      assert.ok(spec.grip > .82 && spec.grip < 1.31)
      assert.ok(spec.gravel >= .4 && spec.gravel <= 1.4)
      assert.ok(spec.grip * (1 - .26 * spec.gravel) > .55)
      assert.ok(boost.thrust / boost.drain > 38 && boost.thrust / boost.drain <= 40)
      assert.ok(boost.refill > 0 && boost.slide > 0 && boost.top <= 1.18)
    }
  }
})

test('the four nitrous systems deliver the indicated kick, top speed, duration and recharge', () => {
  const kicks = new Map<Tune['nitrous'], number>()
  for (const nitrous of nitrousSystems) {
    const r = rolling({ nitrous })
    const { boost } = r.spec
    const top = car.topSpeed / 3.6
    r.player.speed = top
    drive(r, .25, full)
    kicks.set(nitrous, r.player.speed)
    drive(r, 2.5, full)
    assert.ok(Math.abs(r.player.speed - top * boost.top) < .15, nitrous)
    while (r.nitro > 0 && r.time < 8) r.step(dt, full)
    assert.equal(r.nitro, 0)
    assert.ok(Math.abs(r.time - 1 / boost.drain) <= dt + 1e-8)
    drive(r, 1, full)
    assert.equal(r.player.boost, false)
    assert.ok(Math.abs(r.nitro - boost.refill) < 1e-8)
    r.nitro = .999
    drive(r, .25, { ...coast, throttle: 1 })
    assert.equal(r.nitro, 1)
  }
  assert.ok(kicks.get('shot')! > kicks.get('single')! && kicks.get('single')! > kicks.get('twin')!)
  assert.equal(kicks.get('single'), kicks.get('drift'))
})

test('drift feed trades passive refill for a much faster refill in a controlled slide', () => {
  function refill(nitrous: Tune['nitrous'], slide: boolean) {
    const r = rolling({ nitrous })
    r.nitro = 0
    drive(r, .5, slide ? { ...coast, handbrake: true, steer: .65 } : coast)
    assert.equal(r.drifting, slide)
    return r.nitro
  }
  assert.ok(refill('drift', false) < .5 * refill('single', false))
  assert.ok(refill('drift', true) > 1.4 * refill('single', true))
})

test('slicks turn harder on the racing line, gravel tyres pull away on the shoulder', () => {
  for (const kit of Object.keys(kits) as Tune['kit'][]) {
    for (const shoulder of [false, true]) {
      const [standard, gravel, slick] = (['standard', 'gravel', 'slick'] as const).map(tyres => {
        const r = rolling({ kit, tyres })
        if (shoulder) r.player.lateral = r.player.limit
        r.step(dt, { ...coast, steer: -1 })
        return r.player
      })
      if (shoulder) {
        assert.ok(gravel.speed > standard.speed && standard.speed > slick.speed)
        assert.ok(gravel.sideSpeed < standard.sideSpeed && standard.sideSpeed < slick.sideSpeed)
      } else {
        assert.ok(slick.sideSpeed < standard.sideSpeed && standard.sideSpeed < gravel.sideSpeed)
      }
    }
  }
})

test('the turbo still spools up with custom parts fitted, and the change leaves rival pace alone', () => {
  const parts = { spoiler: 'gt', tyres: 'slick', nitrous: 'shot' } as const
  const street = rolling(parts)
  const turbo = rolling({ ...parts, kit: 'turbo' })
  for (const r of [street, turbo]) r.step(dt, { ...coast, throttle: 1 })
  assert.ok(street.player.speed > turbo.player.speed)
  for (const r of [street, turbo]) drive(r, 2, { ...coast, throttle: 1 })
  assert.ok(street.player.speed < turbo.player.speed)

  const stock = new Race(straight, car, makeTune(car), false, 'pro')
  const custom = new Race(straight, car, { ...makeTune(car), ...parts, kit: 'turbo' }, false, 'pro')
  for (const r of [stock, custom]) drive(r, 12, coast)
  assert.deepEqual(stock.racers.slice(1), custom.racers.slice(1))
})

test('removing a wing cancels the previous spoiler, with a higher top speed and less corner grip', () => {
  const options = [{ wing: false, spoiler: 'gt' }, { spoiler: 'lip' }, { spoiler: 'blade' }, { spoiler: 'gt' }] as const
  const results = options.map(parts => {
    const r = rolling(parts)
    drive(r, 12, { ...coast, throttle: 1 })
    const speed = r.player.speed
    r.player.speed = 40
    drive(r, .3, { ...coast, steer: 1 })
    return { speed, lateral: r.player.lateral }
  })
  for (let i = 1; i < results.length; i++) {
    assert.ok(results[i - 1].speed > results[i].speed)
    assert.ok(results[i - 1].lateral < results[i].lateral)
  }
})

test('corner assist plans for the fitted parts and brings extreme builds down Road 624', () => {
  const bend: Track = { ...straight, at: s => ({ ...straight.at(s), curvature: 1 / 100 }) }
  const bare = rolling({ wing: false, tyres: 'gravel' }, true, bend)
  const gt = rolling({ spoiler: 'gt', tyres: 'slick' }, true, bend)
  for (const r of [bare, gt]) {
    r.player.speed = 29
    r.step(dt, full)
  }
  assert.ok(bare.assistBraking > gt.assistBraking)
  for (const model of [car, cars.find(c => c.id === 'massey-max')!]) {
    for (const parts of [
      { kit: 'turbo', wing: false, tyres: 'gravel', nitrous: 'shot' },
      { kit: 'rally', spoiler: 'gt', tyres: 'slick', nitrous: 'twin' },
    ] as const) {
      const r = new Race(road624, model, { ...makeTune(model), ...parts }, false, 'rookie', 0, true)
      while (r.player.finished === null && r.time < 320) r.step(dt, full)
      assert.ok(r.player.finished, model.id + ' ' + parts.kit)
    }
  }
})
