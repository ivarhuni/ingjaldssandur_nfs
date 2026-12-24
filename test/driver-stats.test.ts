import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { splitRivals } from '../src/cup'
import { castGrid } from '../src/race-cast'
import { drivers, type DriverId } from '../src/driver-roster'
import { driverById, readDriver } from '../src/drivers'
import { LapGhost } from '../src/lap-ghost'
import { CircuitHost } from '../src/network-circuit-sim'
import {
  drawTiers, driverPace, driverSheets, driverSpec, sheetOf, statKeys, statScale, statSteps, tierSeed, type Tier,
} from '../src/driver-stats'
import { nitrousSystems } from '../src/parts'
import { kits, performance } from '../src/performance'
import { circuitRecords, ghostKey, readProfile, record } from '../src/profile'
import { localGridSize, Race } from '../src/race'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'
import type { Drive, Track, Tune } from '../src/types'

const dt = 1 / 120
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const brekka = racingTracks.find(t => t.id === 'brekka')!
const cx30 = cars.find(c => c.id === 'cx30')!
const legacy01 = cars.find(c => c.id === 'legacy01')!
const coast: Drive = {
  steer: 0, throttle: 0, brake: 0, clutch: 0, handbrake: false, boost: false,
  shiftUp: false, shiftDown: false, reset: false,
}
const ids = drivers.map(d => d.id)
const others = ids.filter(id => id !== 'aron')
const rank: Record<Tier, number> = { S: 0, A: 1, B: 2, C: 3 }
// Aron sits above Jói inside S; every other pair compares by tier.
const higher = (x: DriverId, y: DriverId) =>
  x === 'aron' ? y !== 'aron' : x === 'joi' ? y !== 'aron' && y !== 'joi' : rank[sheetOf(x).tier] < rank[sheetOf(y).tier]

// Order: Hraði, Hröðun, Grip, Nitró, Seigla. Then the multipliers of the decision table.
const table: Record<DriverId, [Tier, number[], number[]]> = {
  aron: ['S', [6, 6, 6, 6, 6], [1, 1, 1, 1, 1]],
  joi: ['S', [5, 5, 5, 5, 5], [0.99996, 0.9998, 0.9999, 0.9996, 1.0025]],
  mundi: ['A', [5, 5, 4, 4, 4], [0.99996, 0.9998, 0.9998, 0.9992, 1.0050]],
  eyrun: ['A', [4, 4, 5, 4, 5], [0.99992, 0.9996, 0.9999, 0.9992, 1.0025]],
  logi: ['A', [5, 4, 4, 5, 4], [0.99996, 0.9996, 0.9998, 0.9996, 1.0050]],
  brodir: ['A', [4, 5, 4, 5, 4], [0.99992, 0.9998, 0.9998, 0.9996, 1.0050]],
  gummi: ['B', [3, 4, 4, 3, 3], [0.99988, 0.9996, 0.9998, 0.9988, 1.0075]],
  oskar: ['B', [3, 3, 3, 4, 4], [0.99988, 0.9994, 0.9997, 0.9992, 1.0050]],
  halla: ['B', [4, 3, 4, 3, 3], [0.99992, 0.9994, 0.9998, 0.9988, 1.0075]],
  betty: ['B', [3, 4, 3, 4, 3], [0.99988, 0.9996, 0.9997, 0.9992, 1.0075]],
  gudni: ['B', [3, 4, 3, 3, 4], [0.99988, 0.9996, 0.9997, 0.9988, 1.0050]],
  sigurvins: ['C', [3, 2, 2, 3, 2], [0.99988, 0.9992, 0.9996, 0.9988, 1.0100]],
  siggi: ['C', [2, 3, 3, 2, 2], [0.99984, 0.9994, 0.9997, 0.9984, 1.0100]],
  kristjan: ['C', [3, 2, 2, 2, 3], [0.99988, 0.9992, 0.9996, 0.9984, 1.0075]],
  halli: ['C', [2, 2, 3, 2, 3], [0.99984, 0.9992, 0.9997, 0.9984, 1.0075]],
}

test('every roster driver has one pinned sheet: S is Aron and Jói, then four A, five B and four C', () => {
  assert.deepEqual(Object.keys(driverSheets).sort(), [...ids].sort())
  assert.deepEqual(statKeys, ['speed', 'acceleration', 'grip', 'nitro', 'toughness'])
  assert.equal(statScale, 1)
  assert.equal(tierSeed, 624)
  assert.deepEqual(statSteps, { speed: .00004, acceleration: .0002, grip: .0001, nitro: .0004, toughness: .0025 })
  const byTier = (tier: Tier) => ids.filter(id => driverSheets[id].tier === tier).sort()
  assert.deepEqual(byTier('S'), ['aron', 'joi'])
  assert.equal(byTier('A').length, 4)
  assert.equal(byTier('B').length, 5)
  assert.equal(byTier('C').length, 4)
  for (const id of ids) {
    const [tier, pips] = table[id]
    assert.equal(driverSheets[id].tier, tier, id)
    assert.deepEqual(statKeys.map(k => driverSheets[id].stats[k]), pips, id)
  }
})

test('the seeded draw over the roster deals the pinned A, B and C tiers in order', () => {
  const pinned = { A: ['mundi', 'eyrun', 'logi', 'brodir'], B: ['gummi', 'oskar', 'halla', 'betty', 'gudni'],
    C: ['sigurvins', 'siggi', 'kristjan', 'halli'] }
  assert.deepEqual(drawTiers(624), pinned)
  assert.deepEqual(drawTiers(), pinned)
  for (const tier of ['A', 'B', 'C'] as const) for (const id of pinned[tier]) assert.equal(driverSheets[id as DriverId].tier, tier)
  // Another seed deals another order, so the pin is the draw and not an accident.
  assert.notDeepEqual(drawTiers(625), pinned)
})

test('stats are banded by tier, so a higher tier is never below a lower one in any stat and Aron leads every stat', () => {
  const sum = (id: DriverId) => statKeys.reduce((n, k) => n + driverSheets[id].stats[k], 0)
  const count = (id: DriverId, pip: number) => statKeys.filter(k => driverSheets[id].stats[k] === pip).length
  for (const id of ids) {
    const { tier, stats } = driverSheets[id]
    const pips = statKeys.map(k => stats[k])
    if (id === 'aron') assert.deepEqual(pips, [6, 6, 6, 6, 6])
    else if (id === 'joi') assert.deepEqual(pips, [5, 5, 5, 5, 5])
    else {
      const [low, high, total] = tier === 'A' ? [4, 5, 22] : tier === 'B' ? [3, 4, 17] : [2, 3, 12]
      assert.ok(pips.every(p => p === low || p === high), id)
      assert.equal(count(id, high), 2, id)
      assert.equal(sum(id), total, id)
    }
  }
  for (const x of ids) for (const y of ids) {
    if (!higher(x, y)) continue
    for (const k of statKeys) assert.ok(driverSheets[x].stats[k] >= driverSheets[y].stats[k], x + ' ' + y + ' ' + k)
    assert.ok(sum(x) > sum(y), x + ' ' + y)
  }
  for (const id of others) for (const k of statKeys)
    assert.ok(driverSheets.aron.stats[k] > driverSheets[id].stats[k], id + ' ' + k)
})

test('Aron, no driver and an unknown id keep stock physics; everyone else is a hair below in every multiplier', () => {
  const identity = { top: 1, power: 1, grip: 1, nitro: 1, grit: 1 }
  assert.deepEqual(driverPace('aron'), identity)
  assert.deepEqual(driverPace(), identity)
  assert.deepEqual(driverPace('nobody'), identity)
  assert.equal(sheetOf('nobody'), driverSheets.aron)
  assert.equal(sheetOf(), driverSheets.aron)
  for (const id of others) {
    const pace = driverPace(id)
    const [, , want] = table[id]
    const got = [pace.top, pace.power, pace.grip, pace.nitro, pace.grit]
    got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-12, id + ' ' + i + ' ' + v))
    assert.ok(pace.top < 1 && pace.power < 1 && pace.grip < 1 && pace.nitro < 1 && pace.grit > 1, id)
    assert.ok(pace.top >= 0.99984 && pace.power >= 0.9992 && pace.grip >= 0.9996 && pace.nitro >= 0.9984 && pace.grit <= 1.01, id)
  }
})

test('the driver spec is the very stock object for Aron and a fresh five-key copy for everyone else', () => {
  for (const car of cars) for (const kit of Object.keys(kits) as Tune['kit'][]) for (const nitrous of nitrousSystems) {
    const t: Tune = { ...makeTune(car), kit, nitrous }
    const s = performance(t)
    assert.equal(driverSpec(s, 'aron'), s)
    assert.equal(driverSpec(s), s)
    assert.equal(driverSpec(s, 'nobody'), s)
    for (const id of others) {
      const d = driverSpec(s, id)
      const m = driverPace(id)
      assert.deepEqual(Object.keys(d).sort(), ['boost', 'gravel', 'grip', 'power', 'top'])
      assert.notEqual(d.boost, s.boost)
      assert.equal(d.power, s.power * m.power)
      assert.equal(d.top, s.top * m.top)
      assert.equal(d.grip, s.grip * m.grip)
      assert.equal(d.gravel, s.gravel)
      assert.deepEqual(d.boost, { ...s.boost, refill: s.boost.refill * m.nitro, slide: s.boost.slide * m.nitro })
    }
    assert.deepEqual(s, performance(t))
  }
})

test('a race resolves the seat driver into its spec and keeps stock physics without one', () => {
  for (const car of [cx30, cars.find(c => c.id === 'massey-max')!, cars.find(c => c.id === 'motorbike')!]) {
    const tune = makeTune(car)
    const stock = performance(tune)
    assert.deepEqual(new Race(brekka, car, tune, false, 'club', 1).spec, stock)
    assert.deepEqual(new Race(brekka, car, tune, false, 'club', 1, false, undefined, undefined, false, undefined, 'aron').spec, stock)
    assert.deepEqual(new Race(brekka, car, tune, false, 'club', 1, false, undefined, undefined, false, undefined, 'halli').spec,
      driverSpec(performance(tune), 'halli'))
  }
})

interface AssistInternals {
  readonly safeSpeed?: Float32Array
  readonly turnSpeed?: Float32Array
  readonly opponents: readonly { readonly top: number, readonly power: number, readonly speeds: Float32Array }[]
}

test('corner assist and the Rookie family rivals plan from the stock build for every driver', () => {
  // Who starts depends on who drives, so give everybody the same eleven.
  const grid = castGrid({ humans: ['aron'], rides: [cx30], tracks: [brekka.id] })
  const plan = (id: DriverId) => {
    const race = new Race(brekka, cx30, makeTune(cx30), false, 'rookie', 0, true, grid, undefined, false, localGridSize, id)
    const r = race as unknown as AssistInternals
    return { safe: r.safeSpeed, turn: r.turnSpeed, rivals: r.opponents.map(o => [o.top, o.power, o.speeds]) }
  }
  const aron = plan('aron')
  assert.ok(aron.safe && aron.turn && aron.rivals.length === localGridSize - 1)
  for (const id of ['halli', 'joi', 'gudni'] as const) assert.deepEqual(plan(id), aron, id)
})

test('the split-screen partner drives with their own sheet and the host keeps theirs', () => {
  const host = new Race(brekka, cx30, makeTune(cx30), false, 'rookie', 0, false, splitRivals(cx30, legacy01, brekka),
    undefined, false, localGridSize, 'aron')
  const partner = host.addLocalDriver(makeTune(legacy01), 'halli')
  assert.deepEqual(partner.spec, driverSpec(performance(makeTune(legacy01)), 'halli'))
  assert.deepEqual(host.spec, performance(makeTune(cx30)))
  const plain = new Race(brekka, cx30, makeTune(cx30), false, 'rookie', 0, false, splitRivals(cx30, legacy01, brekka))
  assert.deepEqual(plain.addLocalDriver(makeTune(legacy01)).spec, performance(makeTune(legacy01)))
})

// The analog expert of test/driver-margin.test.ts, one isolated lap.
function lap(driver: DriverId) {
  const race = new Race(brekka, cx30, makeTune(cx30), false, 'pro', 1, false, undefined, undefined, false, undefined, driver)
  const p = race.player, track = race.track
  const turn = cx30.grip * race.spec.grip * 30
  for (let i = 0; i < 120 * 300 && p.finished === null; i++) {
    const bend = track.at(p.distance + p.speed * .18).curvature
    const apex = clamp(bend * 170, -1.7, 1.7)
    let limit = Infinity
    for (let a = 0; a < 140; a += 7)
      limit = Math.min(limit, Math.sqrt(turn / .89 / Math.abs(track.at(p.distance + a + 3).curvature) + 26 * a))
    const braking = p.speed > limit
    const aim = !braking && limit > p.speed + 2 ? race.items.line(0, p.distance, p.lateral, apex) : apex
    const steer = .89 * bend * p.speed ** 2 / turn + .2 * (aim - p.lateral) - .115 * p.sideSpeed
    race.step(dt, { ...coast, steer: clamp(steer, -1, 1), throttle: Number(!braking), brake: Number(braking),
      boost: p.speed > 15 && limit > p.speed + 5 })
  }
  assert.notEqual(p.finished, null)
  return p.finished!
}

test('the same driver and inputs give a bit-identical race', () => {
  for (const id of ['halli', 'joi'] as const) assert.equal(lap(id), lap(id), id)
})

// One injected fence hit against a no-hit control at the same spot, so the
// shoulder drag of that tick is shared and only the fence loss differs.
const straight: Track = {
  ...tracks[0], length: 4000, width: 14, laps: 1,
  at: s => ({
    position: new Vector3(0, 0, -s), forward: new Vector3(0, 0, -1),
    right: new Vector3(1, 0, 0), curvature: 0,
  }),
}
function fence(id: DriverId | undefined, side: 1 | -1, outward: boolean) {
  const race = new Race(straight, cx30, makeTune(cx30), false, 'rookie', 1, false, undefined, undefined, false, undefined, id)
  race.countdown = 0
  race.gear = 4
  const p = race.player
  p.distance = 200
  p.speed = 30
  p.steer = 0
  p.lateral = side * (p.limit - .01)
  p.sideSpeed = (outward ? side : -side) * 8
  race.step(dt, coast)
  return p.speed
}
const fenceLoss = (id: DriverId | undefined, side: 1 | -1) => 1 - fence(id, side, true) / fence(id, side, false)

test('Seigla scales only the speed lost to a circuit fence, and Aron loses the least', () => {
  const aron = fenceLoss('aron', 1)
  assert.equal(fence(undefined, 1, true), fence('aron', 1, true))
  assert.ok(aron > .2 && aron < .36)
  for (const id of others) {
    assert.ok(fence(id, 1, true) < fence('aron', 1, true), id)
    assert.ok(Math.abs(fenceLoss(id, 1) / aron - driverPace(id).grit) < 1e-9, id)
    assert.equal(fenceLoss(id, -1), fenceLoss(id, 1), id)
  }
  assert.ok(Math.abs(fenceLoss('halli', 1) / aron - 1.0075) < 1e-9)
})

// Open loop: a straight road, 25 s of full throttle from a standing start.
const longStraight: Track = { ...straight, id: 'driver-stats-straight', length: 8000 }
function reach(car: typeof cars[number], id: DriverId, boost: boolean) {
  const race = new Race(longStraight, car, makeTune(car), false, 'rookie', 1, false, undefined, undefined, false, undefined, id)
  race.countdown = 0
  race.player.lateral = 0
  const input = { ...coast, throttle: 1, boost }
  for (let i = 0; i < 25 * 120; i++) race.step(dt, input)
  return race.player.distance
}

test('on a straight Aron out-drives every other driver in every vehicle, and tiers hold within 0.15 m', () => {
  for (const car of cars) for (const boost of [false, true]) {
    const d = Object.fromEntries(ids.map(id => [id, reach(car, id, boost)])) as Record<DriverId, number>
    for (const id of others) assert.ok(d.aron > d[id], car.id + ' ' + boost + ' ' + id + ' ' + (d.aron - d[id]))
    for (const x of ids) for (const y of ids)
      if (higher(x, y)) assert.ok(d[y] - d[x] <= .15, car.id + ' ' + boost + ' ' + y + ' ahead of ' + x + ' by ' + (d[y] - d[x]))
  }
})

// Records and ghosts: no sheet ever raises a physics value above stock, so
// a record falls only to driving; boards and ghosts carry no driver.
test('no sheet beats stock physics in any build, and boards and ghosts stay driver-free', () => {
  for (const car of cars) for (const kit of Object.keys(kits) as Tune['kit'][]) for (const nitrous of nitrousSystems) {
    const s = performance({ ...makeTune(car), kit, nitrous })
    for (const id of ids) {
      const d = driverSpec(s, id)
      assert.ok(d.power <= s.power && d.top <= s.top && d.grip <= s.grip, id)
      assert.ok(d.boost.refill <= s.boost.refill && d.boost.slide <= s.boost.slide, id)
      assert.deepEqual([d.gravel, d.boost.thrust, d.boost.drain, d.boost.top], [s.gravel, s.boost.thrust, s.boost.drain, s.boost.top])
      assert.ok(driverPace(id).grit >= 1, id)
    }
  }
  const p = readProfile(null)
  assert.equal(record(p, brekka, cx30, 2, 180.5), true)
  assert.equal(record(p, brekka, cx30, 1, 179.9), true)
  assert.deepEqual(Object.keys(circuitRecords(p)[brekka.id]).sort(), ['car', 'place', 'time', 'wins'])
  // Aron's pass-and-play lap leaves a ghost that Halli chases unchanged.
  const ghost = new LapGhost(brekka)
  const first = new Race(brekka, cx30, makeTune(cx30), false, 'rookie', 1, true, undefined, undefined, false, undefined, 'aron')
  const hold = { ...coast, throttle: 1 }
  for (let i = 0; i < 120 * 400 && ghost.duration === null; i++) { first.step(dt, hold); ghost.record(first) }
  assert.equal(ghost.duration, first.player.finished)
  const second = new Race(brekka, cx30, makeTune(cx30), false, 'rookie', 2, true, undefined, undefined, false, undefined, 'halli')
  assert.ok(ghost.matches(second.track))
  for (let i = 0; i < 120 * 5; i++) { second.step(dt, hold); ghost.record(second) }
  assert.equal(ghost.duration, first.player.finished)
  assert.equal(ghostKey(cx30, true), 'assist:cx30')
})

test('saved drivers load into their own sheet, and old or broken saves drive as Aron', () => {
  for (const id of ids) {
    const card = readDriver(JSON.stringify({ id, plate: driverById(id).plate }), () => true)
    assert.equal(card.id, id)
    assert.equal(sheetOf(card.id), driverSheets[id])
  }
  for (const raw of [JSON.stringify({ id: 'kolski', plate: 'Kölski' }), JSON.stringify({ id: 'nobody' }), '{', null])
    assert.deepEqual(driverPace(readDriver(raw, () => true).id), driverPace('aron'), String(raw))
  // The sheet is derived from the id at the grid: nothing new is stored.
  for (const file of ['driver-stats', 'vehicle-stats', 'stat-card'])
    assert.doesNotMatch(readFileSync(new URL('../src/' + file + '.ts', import.meta.url), 'utf8'), /localStorage|sessionStorage|indexedDB/, file)
})

test('LAN races stay on stock builds for every seat, so host and guests can never disagree', () => {
  const host = new CircuitHost(brekka, [cx30, legacy01, cars.find(c => c.id === 'massey-max')!])
  for (const race of host.drivers) {
    assert.equal(race.driverId, undefined)
    assert.deepEqual(race.spec, performance(makeTune(race.player.car)))
  }
})

// Every mode that builds a Race for a human seat, for every driver in every vehicle.
test('every driver drives every vehicle in every race mode', () => {
  const hold = { ...coast, throttle: 1, boost: true }
  const run = (race: Race, label: string) => {
    race.countdown = 0
    for (let i = 0; i < 60; i++) race.step(dt, hold)
    for (const racer of race.racers) assert.ok(Number.isFinite(racer.distance) && Number.isFinite(racer.speed), label)
    assert.ok(race.player.speed > 0, label)
  }
  for (const car of cars) {
    const tune = makeTune(car)
    const partnerCar = car.id === 'cx30' ? legacy01 : cx30
    const cupField = cars.filter(c => c.id !== car.id).slice(0, localGridSize - 1)
    for (const id of ids) {
      const want = driverSpec(performance(tune), id)
      const label = (mode: string) => car.id + ' ' + id + ' ' + mode
      const modes: [string, Race][] = [
        ['quick', new Race(brekka, car, tune, false, 'rookie', 0, true, undefined, undefined, false, localGridSize, id)],
        ['cup', new Race(brekka, car, tune, false, 'pro', 0, false, cupField, undefined, false, localGridSize, id)],
        ['pass 1', new Race(brekka, car, tune, false, 'club', 1, false, undefined, undefined, false, undefined, id)],
        ['pass 2', new Race(brekka, car, tune, false, 'club', 2, true, undefined, undefined, false, undefined, id)],
        ['descent', new Race(road624, car, tune, false, 'rookie', 0, true, undefined, undefined, false, undefined, id)],
      ]
      for (const [mode, race] of modes) {
        assert.deepEqual(race.spec, want, label(mode))
        run(race, label(mode))
      }
      const host = new Race(brekka, partnerCar, makeTune(partnerCar), false, 'rookie', 0, true,
        splitRivals(partnerCar, car, brekka), undefined, false, localGridSize, 'aron')
      const partner = host.addLocalDriver(tune, id)
      assert.deepEqual(partner.spec, want, label('split'))
      host.countdown = partner.countdown = 0
      for (let i = 0; i < 60; i++) host.step(dt, hold, hold)
      assert.ok(partner.player.speed > 0 && host.player.speed > 0, label('split'))
    }
  }
})
