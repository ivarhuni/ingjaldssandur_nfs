import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { airstrip } from '../src/airstrip'
import { NitroWait } from '../src/nitro-wait'
import { Race, kits } from '../src/race'
import { cars, isTractor, makeTune } from '../src/cars'
import { Cup } from '../src/cup'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'
import type { Drive, Track, Tune } from '../src/types'
import { sweepTracks } from './course-harness'

const dt = 1 / 120
const neutral: Drive = {
  steer: 0, throttle: 0, brake: 0, clutch: 0, boost: false, handbrake: false,
  shiftUp: false, shiftDown: false, reset: false,
}
const car = cars.find(c => c.id === 'lancer')!
const airport = tracks.find(t => t.id === 'airport')!
const straight: Track = {
  ...tracks[0], length: 4000, width: 14, laps: 2,
  at: distance => ({
    position: new Vector3(0, 0, -distance), forward: new Vector3(0, 0, -1),
    right: new Vector3(1, 0, 0), curvature: 0,
  }),
}

function drive(race: Race, seconds: number, controls: Partial<Drive> = {}) {
  const input = { ...neutral, ...controls }
  for (let i = 0; i < Math.round(seconds / dt); i++) race.step(dt, input)
}

function clearRoad(kit: Tune['kit'] = 'street', manual = false, track = straight) {
  const race = new Race(track, car, { ...makeTune(car), kit }, manual, 'club')
  // Run the mechanical tests with clear road.
  for (const rival of race.racers.slice(1)) rival.distance -= 1500
  drive(race, 3)
  race.player.lateral = 0
  return race
}

test('countdown permits revs, keeps four distinct cars on the grid and starts the clock on green', () => {
  const race = new Race(tracks[0], car, makeTune(car), false, 'rookie')
  assert.equal(race.countdown, 3)
  assert.equal(race.position, 4)
  assert.equal(race.lap, 1)
  assert.equal(race.racers[0], race.player)
  assert.equal(race.boostRequested, undefined)
  assert.equal(new Set(race.racers.map(d => d.car.id)).size, 4)
  assert.equal(race.racers.slice(1).filter(d => isTractor(d.car)).length, 1)
  const grid = race.racers.map(d => d.distance)
  drive(race, 3, { throttle: 1, boost: true })
  assert.equal(race.boostRequested, true)
  assert.equal(race.player.boost, false)
  assert.equal(race.countdown, 0)
  assert.equal(race.time, 0)
  assert.deepEqual(race.racers.map(d => d.distance), grid)
  assert.ok(race.rpm > 5000)
  assert.equal(race.nitro, 1)
  drive(race, 1, { throttle: 1 })
  assert.equal(race.boostRequested, false)
  assert.ok(Math.abs(race.time - 1) < 1e-8)
  assert.ok(race.racers.every((d, i) => d.distance > grid[i]))
})

test('the race seed mirrors local starting sides and rival lines, once, before green', () => {
  for (const assisted of [false, true]) {
    const start = () => new Race(straight, car, makeTune(car), false, 'rookie', 0, assisted)
    const original = start(), mirror = start()
    // Another seed deals the drivers other parts. This is about their lanes.
    original.minds = mirror.minds = undefined
    const lanes = (race: Race) => race.racers.map(d => d.lateral)
    const grid = lanes(original)
    assert.deepEqual(grid, [2.7, -2.7, 2.7, -2.7])
    mirror.seedGrid(13)
    mirror.seedGrid(13)
    assert.deepEqual(lanes(mirror), grid.map(x => -x))
    mirror.seedGrid(624)
    assert.deepEqual(lanes(mirror), grid)
    mirror.seedGrid(1337)
    drive(original, 3.55, { throttle: 1 })
    drive(mirror, 3.55, { throttle: 1 })
    // On flat, straight road with no pickup in sight, the rival lines
    // should remain mirrored as the field leaves its grid boxes.
    assert.notDeepEqual(lanes(original), grid)
    assert.deepEqual(lanes(mirror), lanes(original).map(x => -x))
    const live = lanes(mirror)
    mirror.seedGrid(624)
    assert.deepEqual(lanes(mirror), live)
  }
})

test('seeded local grids leave the mountain, time trials and network seats alone', () => {
  const online = new Race(straight, car, makeTune(car), false, 'rookie')
  online.bindNetworkItems(online.items, 0)
  const modes = [online, new Race(road624, car, makeTune(car), false, 'rookie'),
    new Race(straight, car, makeTune(car), false, 'rookie', 1),
    new Race(straight, car, makeTune(car), false, 'rookie', 2)]
  for (const race of modes) {
    const before = race.racers.map(d => d.lateral)
    race.seedGrid(1337)
    assert.deepEqual(race.racers.map(d => d.lateral), before)
  }
})

test('every Pro seed keeps the same drift specialist across grid sides and retries', () => {
  const race = new Race(straight, car, makeTune(car), false, 'pro')
  assert.equal(race.proDrifterSlot, 1)
  for (const seed of [0, 1, 2, 3, 4, 5, 6, 13, 624, 1337]) {
    race.seedGrid(seed)
    race.seedGrid(seed)
    assert.equal(race.proDrifterSlot, 1)
    assert.equal(Math.sign(race.player.lateral), seed % 2 ? -1 : 1)
    assert.equal(race.proDrift, undefined)
  }
  drive(race, 3.5)
  race.seedGrid(624)
  assert.equal(race.proDrifterSlot, 1)
  const retry = new Race(straight, car, makeTune(car), false, 'pro')
  retry.seedGrid(1337)
  drive(retry, 3.5)
  assert.deepEqual(retry.racers, race.racers)

  const online = new Race(straight, car, makeTune(car), false, 'pro')
  online.bindNetworkItems(online.items, 0)
  for (const other of [online, new Race(road624, car, makeTune(car), false, 'pro'),
      new Race(straight, car, makeTune(car), false, 'pro', 1),
      new Race(straight, car, makeTune(car), false, 'club'),
      new Race(straight, car, makeTune(car), false, 'rookie', 0, true)]) {
    other.seedGrid(4)
    assert.equal(other.proDrifterSlot, 0)
  }
})

test('the Pro specialist charges a drift and boosts on release using the shared road', () => {
  for (const seed of [4, 624]) {
    const race = new Race(tracks[0], cars[0], makeTune(cars[0]), false, 'pro')
    race.items.setSeed(seed)
    race.seedGrid(seed)
    const specialist = race.racers[race.proDrifterSlot]
    let hopped = false, tier = 0, fired = false
    for (let i = 0; i < 60 / dt; i++) {
      race.step(dt, neutral)
      const state = race.proDrift
      if (!state) continue
      hopped ||= state.hop > 0
      if (state.miniTurbo > 0) {
        assert.ok(hopped && tier > 0)
        assert.equal(state.miniTurboTier, tier)
        assert.equal(state.driftTier, 0)
        assert.ok(specialist.boost)
        fired = true
        break
      }
      tier = state.driftTier
    }
    assert.ok(fired)
    assert.equal(race.miniTurbo, 0)
  }
})

test('only a Pro Cup roster puts a second drift specialist on the grid', () => {
  const car = cars[0]
  const cup = new Cup(car, undefined, 'pro')
  const grid = new Race(cup.raceTrack, car, makeTune(car), false, 'pro', 0, false, cup.rivals)
  const ordinary = new Race(cup.raceTrack, car, makeTune(car), false, 'pro')
  const club = new Race(cup.raceTrack, car, makeTune(car), false, 'club', 0, false, cup.rivals)
  for (const race of [ordinary, club]) {
    drive(race, 5)
    assert.equal(race.cupDrift, undefined)
  }
  assert.ok(ordinary.proDrift)
  assert.equal(club.proDrift, undefined)
  let first = false, second = false
  for (let i = 0; i < 60 / dt && !(first && second); i++) {
    grid.step(dt, neutral)
    // A strip or a turbo item can postpone either specialist’s release.
    // Require both drivers to put real thrust down before the deadline.
    if (grid.proDrift?.miniTurbo && grid.racers[1].boost) first = true
    if (grid.cupDrift?.miniTurbo && grid.racers[2].boost) second = true
  }
  assert.ok(first && second)
  assert.notEqual(grid.proDrift, grid.cupDrift)
  assert.equal(grid.miniTurbo, 0)
  assert.equal(grid.lap, 1)
})

test('champion is opt-in and only applies to a three-lap Pro Cup roster', () => {
  const cup = new Cup(car, undefined, 'pro')
  const run = (level: 'pro'|'club'|'rookie', roster: boolean, laps: number, champion?: boolean) => {
    const race = new Race({ ...cup.raceTrack, laps }, car, makeTune(car), false, level, 0, false,
      roster ? cup.rivals : undefined, undefined, champion)
    race.items.setSeed(624)
    race.seedGrid(624)
    drive(race, 18)
    return race.racers
  }
  const ordinary = run('pro', true, 3)
  assert.deepEqual(ordinary, run('pro', true, 3, false))
  assert.deepEqual(run('pro', false, 3), run('pro', false, 3, true))
  assert.deepEqual(run('pro', true, 2), run('pro', true, 2, true))
  for (const level of ['rookie', 'club'] as const) {
    assert.deepEqual(run(level, true, 3), run(level, true, 3, true))
  }
  const rematch = run('pro', true, 3, true)
  assert.deepEqual(rematch, run('pro', true, 3, true))
  assert.deepEqual(rematch[1].car, ordinary[1].car)
  assert.equal(rematch[1].boostTop, ordinary[1].boostTop)
  assert.notEqual(rematch[1].distance, ordinary[1].distance)
})

test('the champion earns drift boosts on the same road and has no remote pace response', () => {
  const cup = new Cup(car, undefined, 'pro')
  const run = (distance: number) => {
    const race = new Race(cup.raceTrack, car, makeTune(car), false, 'pro', 0, false,
      cup.rivals, undefined, true)
    // Isolate steering from the separate, position-based item lottery.
    race.items.step = () => {}
    race.player.distance = distance
    race.items.setSeed(624)
    race.seedGrid(624)
    let hop = false, charge = false, burst = false
    for (let tick = 0; tick < 120 * 25; tick++) {
      race.step(dt, neutral)
      if (race.proDrift?.hop) hop = true
      if (hop && race.proDrift?.driftTier) charge = true
      if (charge && race.proDrift?.miniTurbo) burst = true
    }
    assert.ok(hop && charge && burst)
    return race.racers[1]
  }
  assert.deepEqual(run(2400), run(-2400))
})

test('the champion brakes only for nearby slower traffic in its own line', () => {
  const cup = new Cup(car, undefined, 'pro')
  const run = (gap: number, offset = 0, speed = 10, approach = 14) => {
    const race = new Race({ ...straight, laps: 3 }, car, makeTune(car), false, 'pro',
      0, false, cup.rivals, undefined, true)
    race.countdown = 0
    race.time = 1
    const leader = race.racers[1]
    leader.distance = 40
    leader.speed = approach
    leader.lateral = 0
    race.player.distance = leader.distance + gap
    race.player.speed = speed
    race.player.lateral = offset
    race.step(dt, neutral)
    return leader
  }
  const near = run(6), clear = run(6.1)
  assert.ok(near.brake && !near.boost && near.speed < clear.speed)
  assert.equal(near.steer, clear.steer)
  assert.equal(clear.brake, false)
  assert.equal(run(6, 3).brake, false)
  assert.equal(run(6, 0, 16).brake, false)
  assert.equal(run(-6).brake, false)
  assert.equal(run(28, 0, 20, 46).brake, true)
  assert.equal(run(28, 0, 44, 46).brake, false)
  assert.equal(run(58, 0, 20, 46).brake, false)
})

test('only a Pro+ Turbo road vehicle partially matches the front rival at the grid', () => {
  const cup = new Cup(car, undefined, 'pro')
  const run = (kit: Tune['kit'], champion: boolean, roster = true) =>
    new Race(cup.raceTrack, car, { ...makeTune(car), kit }, false, 'pro', 0, false,
      roster ? cup.rivals : undefined, undefined, champion)
  const ordinary = run('turbo', false)
  const rematch = run('turbo', true)
  assert.deepEqual(rematch.player, ordinary.player)
  assert.deepEqual(rematch.racers.slice(2), ordinary.racers.slice(2))
  const base = ordinary.racers[1].boostTop
  assert.ok(rematch.racers[1].boostTop > base && rematch.racers[1].boostTop < base * kits.turbo.top)
  assert.deepEqual(run('turbo', false, false).racers, run('turbo', true, false).racers)
  for (const kit of ['street', 'rally'] as const) {
    assert.deepEqual(run(kit, false).racers, run(kit, true).racers)
  }
})

test('Pro+ leaves the whole Turbo upgrade available to every Massey', () => {
  for (const tractor of cars.filter(isTractor)) {
    const cup = new Cup(tractor, undefined, 'pro')
    const race = (champion: boolean) => new Race(cup.raceTrack,tractor,{...makeTune(tractor),kit:'turbo'},
      false,'pro',0,false,cup.rivals,undefined,champion)
    assert.deepEqual(race(true).racers,race(false).racers)
  }
})

test('an out-of-reach player cannot change the Pro drift pilot’s speed plan', () => {
  for (const seed of [4, 624]) {
    const start = (distance: number) => {
      const race = new Race(straight, car, makeTune(car), false, 'pro')
      race.seedGrid(seed)
      race.player.distance = distance
      drive(race, 7)
      return race.racers[race.proDrifterSlot]
    }
    const ahead = start(400), behind = start(-400)
    assert.ok(ahead.distance > 0 && ahead.distance < 255)
    assert.deepEqual(ahead, behind)
  }
})

test('manual clutch disengages drive, gear limits hold, downshifts cannot over-rev', () => {
  const race = clearRoad('street', true)
  drive(race, 1, { throttle: 1, clutch: 1 })
  assert.equal(race.player.speed, 0)
  assert.ok(race.rpm > 7000)
  drive(race, 8, { throttle: 1 })
  const first = race.player.speed
  assert.equal(race.gear, 1)
  assert.ok(Math.abs(first - car.topSpeed / 3.6 * .24) < .2)
  drive(race, dt, { throttle: 1, clutch: 1, shiftUp: true })
  drive(race, 1, { throttle: 1 })
  assert.equal(race.gear, 2)
  assert.ok(race.player.speed > first + 1)
  drive(race, dt, { shiftDown: true })
  assert.equal(race.gear, 2)
  drive(race, 3, { brake: 1 })
  drive(race, dt, { shiftDown: true })
  assert.equal(race.gear, 1)
  assert.equal(race.player.speed, 0)
})

test('held nitro waits for the first powered tick after a manual or automatic shift', () => {
  for (const manual of [true, false]) {
    const race = clearRoad('street', manual)
    race.nitro = .5
    const wait = new NitroWait()
    race.player.speed = manual ? 10 : 16
    const cut = manual ? .26 : .13
    const gas = { ...neutral, throttle: 1, boost: true }
    for (let i = 0; i < Math.ceil(cut / dt); i++) {
      race.step(dt, { ...gas, shiftUp: manual && i === 0 })
      wait.update(race, dt)
      assert.equal(race.gear, 2)
      assert.equal(race.player.boost, false)
      assert.equal(race.nitro, .5)
    }
    assert.equal(wait.pending, cut >= .19)
    const speed = race.player.speed
    race.step(dt, gas)
    wait.update(race, dt)
    assert.equal(wait.pending, false)
    assert.ok(race.player.boost && race.nitro < .5 && race.player.speed > speed)
  }
})

test('a shift cannot recharge a partial bottle until power returns', () => {
  for (const manual of [true, false]) {
    const race = clearRoad('street', manual)
    race.nitro = .5
    race.player.speed = manual ? 10 : 16
    race.step(dt, { ...neutral, throttle:1, shiftUp:manual })
    assert.equal(race.gear, 2)
    drive(race, .1, { throttle:1 })
    assert.equal(race.nitro, .5)
    drive(race, .2, { throttle:1 })
    assert.ok(race.nitro > .5)
  }
})

test('a clutch downshift preserves the remaining Road 624 bank impact cut', () => {
  const afterImpact = (shiftDown: boolean) => {
    const race = clearRoad('street', true, road624)
    race.gear = 4
    Object.assign(race.player, { lateral: race.player.limit, sideSpeed: 8, speed: 30 })
    drive(race, dt)
    assert.ok(race.impact > .9)
    drive(race, dt, { clutch: 1, shiftDown })
    assert.equal(race.gear, shiftDown ? 3 : 4)
    drive(race, .2, { throttle: 1 })
    return race.player.speed
  }
  assert.equal(afterImpact(true), afterImpact(false))
})

test('a clutch upshift preserves the remaining recovery cut', () => {
  const race = clearRoad('street', true)
  race.player.speed = 20
  drive(race, dt, { reset: true })
  const speed = race.player.speed
  drive(race, dt, { clutch: 1, shiftUp: true })
  assert.equal(race.gear, 2)
  drive(race, .3, { throttle: 1 })
  assert.ok(race.player.speed < speed)
  drive(race, .1, { throttle: 1 })
  assert.ok(race.player.speed > speed)
})

test('rivals reserve nitro for acceleration and coast past the finish line', () => {
  const race = new Race(straight, car, makeTune(car), false, 'club')
  drive(race, 6.5)
  assert.ok(race.racers.slice(1).some(d => d.boost && !d.brake))
  const first = race.racers[1]
  const line = straight.length * straight.laps
  first.distance = line - .05
  drive(race, dt)
  const result = first.finished
  assert.ok(result !== null)
  drive(race, 1)
  assert.ok(first.distance > line && !first.boost)
  assert.equal(first.finished, result)
})

test('automatic box uses all six gears and turbo wins the long straight', () => {
  const rally = clearRoad('rally')
  const street = clearRoad()
  const turbo = clearRoad('turbo')
  for (const race of [rally, street, turbo]) {
    drive(race, 30, { throttle: 1 })
    assert.equal(race.gear, 6)
    assert.ok(race.rpm <= 7200)
  }
  assert.ok(turbo.player.speed > street.player.speed)
  assert.ok(street.player.speed > rally.player.speed)
  assert.ok(Math.abs(street.player.speed - car.topSpeed / 3.6) < .2)
})

test('a sudden stop in sixth needs only one automatic shift, even during an upshift', () => {
  for (const shifting of [false, true]) {
    const race = clearRoad()
    race.gear = shifting ? 5 : 6
    race.player.speed = 55
    drive(race, dt, { throttle: 1 })
    assert.equal(race.gear, 6)
    race.player.speed = 0
    drive(race, dt, { throttle: 1 })
    assert.equal(race.gear, 1)
    drive(race, 16 * dt, { throttle: 1 })
    assert.ok(race.player.speed > 0)
  }
})

test('running into a parked car at top speed takes five metres a second, leaves the drive alone and leads the car round', () => {
  const race = clearRoad()
  const p = race.player
  race.gear = 6
  Object.assign(p, { speed: 61, lateral: 2.7 })
  Object.assign(race.racers[1], { distance: p.distance + 4.4, lateral: p.lateral, speed: 0 })
  drive(race, dt, { throttle: 1 })
  const after = p.speed
  assert.ok(race.impact > .4 && after > 61 - 5.3 && after < 56.5)
  assert.ok(race.racers[1].speed > 2, 'and he is pushed along')
  drive(race, .5, { throttle: 1 })
  assert.equal(race.gear, 6)
  assert.ok(p.speed > after - 1)
  assert.ok(Math.abs(p.lateral - 2.7) > 2 && p.distance > race.racers[1].distance + 4, 'past him within half a second')
})

test('pause menu gearbox switches preserve manual shifts and outstanding power cuts', () => {
  const race = clearRoad('street', true)
  race.gear = 6
  race.player.speed = 19
  drive(race, dt, { shiftDown: true })
  assert.equal(race.gear, 5)
  const speed = race.player.speed
  race.setManual(false)
  assert.equal(race.manual, false)
  assert.equal(race.gear, 5)
  assert.equal(race.player.speed, speed)
  drive(race, dt, { throttle: 1 })
  assert.equal(race.gear, 2)
  race.setManual(true)
  assert.equal(race.manual, true)
  drive(race, .15, { throttle: 1 })
  assert.ok(race.player.speed < speed)
  drive(race, .3, { throttle: 1 })
  assert.ok(race.player.speed > speed)
  assert.equal(race.gear, 2)
})

test('rally can hold a tighter line than turbo at the same corner entry speed', () => {
  const turn: Track = {
    ...straight,
    at: distance => ({ ...straight.at(distance), curvature: 1 / 65 }),
  }
  const rally = clearRoad('rally', false, turn)
  const turbo = clearRoad('turbo', false, turn)
  for (const race of [rally, turbo]) {
    race.player.speed = 50
    race.player.steer = 1
    race.gear = 6
    drive(race, 1.5, { steer: 1, throttle: .3 })
  }
  assert.ok(rally.player.lateral > 0)
  assert.ok(turbo.player.lateral < 0)
})

test('nitro depletes, recovers on clean road and recharges faster in a slide', () => {
  const race = clearRoad()
  const baseline = clearRoad()
  drive(race, 3.8, { throttle: 1, boost: true })
  drive(baseline, 3.8, { throttle: 1 })
  assert.ok(race.player.speed > baseline.player.speed)
  assert.equal(race.player.boost, true)
  drive(race, 2.2, { throttle: 1, boost: true })
  assert.equal(race.player.boost, false)
  assert.ok(race.nitro < .1 && race.nitro >= 0)
  const empty = race.nitro
  drive(race, .5)
  const gain = race.nitro - empty
  assert.ok(gain > 0)
  const before = race.nitro
  drive(race, .5, { handbrake: true, steer: 1 })
  assert.ok(race.drifting && race.player.brake)
  assert.ok(race.nitro - before > 2 * gain)
  assert.ok(race.player.yaw > 0 && race.player.lateral > 0)
})

test('rail impacts slow the car, then recovery recentres without advancing a lap', () => {
  const race = clearRoad()
  drive(race, 8, { throttle: 1 })
  const speed = race.player.speed
  for (let i = 0; i < 500 && !race.impact; i++) drive(race, dt, { steer: -1 })
  assert.ok(race.player.lateral < -straight.width / 2)
  assert.ok(race.player.lateral >= -straight.width / 2 - .2)
  assert.ok(race.player.speed < speed && race.impact > .5 && race.impact <= 1)
  const distance = race.player.distance
  drive(race, dt, { reset: true })
  assert.equal(race.player.lateral, 0)
  assert.ok(Math.abs(race.player.distance - distance) <= 10 * dt + 1e-8)
  assert.equal(race.lap, 1)
  drive(race, 1)
  assert.ok(race.impact < .01)
})

test('recovery avoids a closing rival across the lap seam during the power cut', () => {
  const race = clearRoad()
  Object.assign(race.player, { distance: 1, lateral: race.player.limit, speed: 45 })
  Object.assign(race.racers[1], { distance: straight.length - 4.05, lateral: 0, speed: 65 })
  drive(race, dt, { reset: true })
  assert.equal(Math.abs(race.player.lateral), 2.6)
  drive(race, .2)
  assert.equal(race.impact, 0)
  assert.ok(race.player.speed <= 10)
})

test('an obstructed recovery leaves the player driving normally with no deferred reset', () => {
  const race = clearRoad()
  const baseline = clearRoad()
  for (const r of [race, baseline]) {
    r.player.speed = 50
    r.player.lateral = r.player.limit
    r.gear = 6
  }
  race.racers.slice(1).forEach((other, i) => {
    Object.assign(other, { distance: race.player.distance, lateral: [-3.9, 0, 3.6][i] })
  })
  drive(race, dt, { reset: true, throttle: 1 })
  drive(race, .2, { throttle: 1 })
  drive(baseline, dt + .2, { throttle: 1 })
  assert.equal(race.gear, baseline.gear)
  assert.deepEqual(race.player, baseline.player)
})

test('the entire field gets the full runway width through the gate on both laps', () => {
  const race = new Race(airport, car, makeTune(car), false, 'club')
  const end = airstrip.length - airstrip.start
  for (const driver of race.racers) {
    for (const lap of [0, 1]) {
      const edgeAt = (s: number) => {
        driver.distance = lap * airport.length + s
        return driver.limit + driver.halfWidth
      }
      const road = edgeAt(-airstrip.start)
      assert.ok(Math.abs(road - (airport.width / 2 + 1.19)) < 1e-8)
      assert.ok(edgeAt(-17) > road)
      for (const d of [0, 150, 400, end - 75]) {
        assert.ok(Math.abs(edgeAt(d) - airstrip.width / 2) < 1e-8)
      }
      assert.ok(Math.abs(edgeAt(end + 80) - road) < 1e-8)
      for (let m = 1; m <= 75; m++) {
        const change = edgeAt(end - m) - edgeAt(end - m + 1)
        assert.ok(change >= 0 && change < .067)
      }
    }
  }
})

test('wide runway lines have full traction, and rivals can drive beyond the normal shoulders', () => {
  const centre = clearRoad('street', false, airport)
  const wide = clearRoad('street', false, airport)
  for (const race of [centre, wide]) {
    race.time = 5
    race.gear = 6
    Object.assign(race.player, { distance: 150, speed: 58 })
  }
  wide.player.lateral = 10.6
  wide.racers.slice(1).forEach((d, i) => {
    Object.assign(d, { distance: 250 + 70 * i, speed: 58, lateral: i === 1 ? 10 : -10 })
  })
  for (const race of [centre, wide]) drive(race, .2, { throttle: 1 })
  assert.equal(wide.player.speed, centre.player.speed)
  assert.equal(wide.impact, 0)
  for (const d of wide.racers) assert.ok(Math.abs(d.lateral) > 9 && Math.abs(d.lateral) <= d.limit)
})

test('the exit taper guides a wide car back to road width without a sudden collision', () => {
  const race = clearRoad('street', false, airport)
  const end = airstrip.length - airstrip.start
  race.gear = 6
  Object.assign(race.player, { distance: end - 75, speed: 65, lateral: 10.8 })
  for (let i = 0; i < 300 && race.player.distance < end; i++) {
    const previous = race.player.lateral
    drive(race, dt, { throttle: 1 })
    assert.ok(Math.abs(race.player.lateral - previous) < .05)
    assert.ok(race.player.lateral <= race.player.limit)
  }
  assert.ok(race.player.distance >= end)
  assert.ok(race.player.lateral <= airport.width / 2 + .2)
  assert.ok(race.impact < .01)
})

test('a wide approach through the gate records laps and finish in both outside lanes', () => {
  for (const side of [-1, 1]) {
    const race = clearRoad('street', false, airport)
    for (const lap of [1, 2]) {
      race.gear = 6
      Object.assign(race.player, { distance: airport.length * lap - 12, speed: 55, lateral: side * 10 })
      drive(race, .35, { throttle: 1 })
      assert.equal(race.lapTimes.length, lap)
      assert.equal(race.impact, 0)
      assert.ok(side * race.player.lateral > 9.99)
    }
    assert.equal(race.player.finished, race.time)
  }
})

test('rear contact across the lap seam transfers speed without passing through a rival', () => {
  const race = clearRoad()
  const other = race.racers[1]
  Object.assign(race.player, { distance: straight.length - 1, speed: 30 })
  Object.assign(other, { distance: 3.2, lateral: 0, speed: 10 })
  drive(race, dt)
  assert.ok(race.player.speed < 25 && other.speed > 12.5)
  assert.ok(race.impact > 0)
  assert.ok(other.distance + straight.length - race.player.distance > 4)
})

test('interpolated laps sum to a frozen finish time and results keep finish order', () => {
  const race = clearRoad()
  race.player.distance = straight.length - .1
  race.player.speed = 30
  drive(race, dt)
  assert.equal(race.lap, 2)
  assert.ok(race.lapTimes[0] > 0 && race.lapTimes[0] < dt)
  drive(race, 1)
  race.racers[1].finished = .9
  race.player.distance = straight.length * 2 - .1
  drive(race, dt)
  assert.equal(race.lap, 2)
  assert.equal(race.position, 2)
  assert.equal(race.lapTimes.length, 2)
  assert.ok(Math.abs(race.lapTimes[0] + race.lapTimes[1] - race.time) < 1e-8)
  const finish = race.player.finished
  assert.equal(finish, race.time)
  drive(race, 1, { throttle: 1, reset: true })
  assert.equal(race.time, finish)
  assert.equal(race.player.distance, 2 * straight.length)
})

test('a player cannot win by holding the accelerator and AI pace increases with difficulty', () => {
  // The ground beside the road takes half as much from him on Rookie, so he comes round sooner there, and the field, which
  // measures itself by him, with him. What rises with the level is how far the best of them is ahead of the same hands.
  const winners: number[] = []
  let ahead = 0
  for (const level of ['rookie', 'club', 'pro'] as const) {
    const race = new Race(tracks[0], car, makeTune(car), false, level)
    holdToFinish(race, false)
    assert.ok(race.racers.every(d => d.finished !== null))
    assert.equal(race.position, 4)
    const winner = Math.min(...race.racers.map(d => d.finished!)), lead = race.player.finished! - winner
    assert.ok(lead > ahead * 1.5, level + ': ' + lead + ' s ahead, after ' + ahead)
    ahead = lead
    winners.push(winner)
  }
  assert.ok(winners[2] < Math.min(winners[0], winners[1]) - 60, 'on Pro somebody drives his own race: ' + winners)
})

// The slow way around runs almost continuously in the grass. Budget by
// metres rather than imposing a deadline tied to the old short courses.
function holdToFinish(race: Race, boost: boolean) {
  const input = { ...neutral, throttle:1, boost }
  const budget = race.track.length * race.track.laps / 9 + 30
  for (let i=0; i<budget/dt && race.player.finished===null; i++) race.step(dt,input)
}

function driveCourse(track: Track, starter = cars[0], kit: Tune['kit'] = 'street', level: 'rookie' | 'pro' = 'rookie', seed?: number) {
  const race = new Race(track, starter, { ...makeTune(starter), kit }, false, level)
  if (seed !== undefined) race.items.setSeed(seed)
  const player = race.player
  const turn = kits[kit].grip * starter.grip * 22
  drive(race, 3)
  for (let i = 0; i < track.length * track.laps / 2 && player.finished === null; i++) {
    const bend = track.at(player.distance + player.speed * .18).curvature
    // Aim for the inside of the bend, with keyboard taps to arrest sideways motion.
    const apex = Math.max(-1.7, Math.min(1.7, bend * 170))
    let speedLimit = Infinity
    for (let ahead = 0; ahead < 140; ahead += 7) {
      const curve = Math.abs(track.at(player.distance + ahead + 3).curvature)
      speedLimit = Math.min(speedLimit, Math.sqrt(turn / .64 / curve + 26 * ahead))
    }
    const braking = player.speed > speedLimit
    const aim = !braking && speedLimit > player.speed + 2
      ? race.items.line(0, player.distance, player.lateral, apex) : apex
    const steering = .64 * bend * player.speed ** 2 / turn + .2 * (aim - player.lateral) - .115 * player.sideSpeed
    drive(race, .1, {
      steer: Math.abs(steering) > .48 ? Math.sign(steering) : 0,
      brake: Number(braking), throttle: Number(!braking),
      boost: player.speed > 15 && speedLimit > player.speed + 5,
      item: !!race.items.player.held && !race.items.player.rolling,
    })
  }
  return race
}

for (const track of [...tracks,...racingTracks]) {
  const size = racingTracks.includes(track) ? 12 : 4
  test(`${track.name} is winnable on a ${size}-car grid in the stock starter with digital controls at 10 Hz`, () => {
    // The field stays close to whoever drives, so one race is won and the next
    // one lost by a bumper. A course is winnable if one of seven races is: on
    // Sæból 1, Guðni's own road, it was three of ten.
    let race = driveCourse(track)
    for (const seed of [624, 625, 626, 627, 628, 629]) {
      assert.equal(race.racers.length, size)
      assert.ok(race.player.finished !== null)
      assert.equal(race.lapTimes.length, track.laps)
      if (race.position === 1) break
      race = driveCourse(track, cars[0], 'street', 'rookie', seed)
    }
    assert.equal(race.position, 1)
  })
}

// Optional tuning run across every route, build and difficulty. Keep routine
// CI fast while allowing the balance checks to be repeated after map edits.
if (process.env.SANDUR_RACE_SWEEP === '1') {
  const proSeeds = [624, 625]
  for (const track of sweepTracks(tracks)) {
    test(`${track.name} vehicle and difficulty sweep`, () => {
      const best = { street: 0, turbo: 0, rally: 0 }
      const places = [[0, 0, 0, 0], [0, 0, 0, 0]]
      const unsteered = { rookie: 0, club: 0, pro: 0 }
      // Wins that needed an alternate seed, so drift shows before I12.
      const rescued: string[] = []
      for (const vehicle of cars) {
        let rookie = false, pro = false
        let fastest = Infinity, winner: Tune['kit'] = 'street'
        for (const kit of ['street', 'turbo', 'rally'] as const) {
          for (const level of ['rookie', 'club', 'pro'] as const) {
            for (const boost of [false, true]) {
              const race = new Race(track, vehicle, { ...makeTune(vehicle), kit }, false, level)
              holdToFinish(race, boost)
              assert.notEqual(race.player.finished, null)
              if (race.position === 1) unsteered[level]++
              places[Number(boost)][race.position - 1]++
            }
          }
          const a = driveCourse(track, vehicle, kit, 'rookie')
          const b = driveCourse(track, vehicle, kit, 'pro')
          assert.ok(a.player.finished !== null && b.player.finished !== null)
          rookie ||= a.position === 1
          pro ||= b.position === 1
          const time = Number(b.time.toFixed(1))
          if (time < fastest) { fastest = time; winner = kit }
        }
        // The check asks whether the vehicle can win Rookie and Pro. Item
        // hits are chance by design, so one seed is not evidence: after
        // today's default item seed, try two fixed others with every kit.
        for (const level of ['rookie', 'pro'] as const) for (const seed of proSeeds) {
          if (level === 'pro' ? pro : rookie) break
          for (const kit of ['street', 'turbo', 'rally'] as const) {
            const run = driveCourse(track, vehicle, kit, level, seed)
            assert.notEqual(run.player.finished, null)
            if (run.position !== 1) continue
            rescued.push(`${vehicle.id} ${level} ${kit}@${seed}`)
            if (level === 'pro') pro = true
            else rookie = true
            break
          }
        }
        assert.ok(rookie && pro, `${vehicle.id} needs a pace check`)
        best[winner]++
      }
      // Rookie and Club are folded around whoever drives, so that the pedal
      // alone wins races (test/rival-laws.test.ts holds how often). Pro is
      // for those who steer: at most one lucky race in a hundred.
      assert.ok(unsteered.pro <= 1, 'won Pro ' + unsteered.pro + ' times without steering')
      console.log(track.id, { best, throttle: places[0], boost: places[1], unsteered, rescued })
    })
  }
}

test('a parked driver cannot pin the Pro+ champion on the starting straight', () => {
  const cup = new Cup(cars[0], undefined, 'pro')
  for (const x of [-1.3, 0, 2.7]) {
    const race = new Race({...straight, laps:3}, cup.player, makeTune(cup.player), false,
      'pro', 0, false, cup.rivals, undefined, true)
    race.items.step = () => {}
    race.countdown = 0
    race.player.distance = 40
    race.player.lateral = x
    race.racers[2].distance = -600
    race.racers[3].distance = -700
    drive(race,12,{brake:1})
    assert.ok(race.player.distance<46)
    assert.ok(race.racers[1].distance>200)
  }
})

test('the champion passes a 5 m/s obstruction without pushing it', () => {
  const cup = new Cup(cars[0], undefined, 'pro')
  for (const offset of [-1.3, 0, 2.7]) {
    const race = new Race({ ...straight, laps: 3 }, cup.player, makeTune(cup.player), false,
      'pro', 0, false, cup.rivals, undefined, true)
    race.items.step = () => {}
    race.countdown = 0
    race.player.distance = 40
    race.player.lateral = offset
    race.racers[2].distance = -600
    race.racers[3].distance = -700
    for (let tick = 0; tick < 12 * 120; tick++) {
      race.player.speed = 5
      race.step(dt, neutral)
      assert.equal(race.impact, 0)
    }
    assert.ok(Math.abs(race.player.distance - 100) < .5)
    assert.ok(race.racers[1].distance > 300)
  }
})

test('a spin locks the driver out for 0.55 s and a flip for 0.9 s, never an assisted driver',()=>{
  for(const [kind,lock] of [['spin',.55],['flip',.9]] as const)for(const soft of [false,true]){
    // Two identical cars take the same reaction. One driver holds full
    // throttle and steering, the other lets go. While the input is ignored
    // the two cannot differ.
    const [pushing, idle] = [clearRoad(), clearRoad()]
    for (const race of [pushing, idle]) {
      race.player.speed = 25
      race.items.player.reaction = {kind, pose: kind==='flip' ? 'barrelRoll' : 'spin', soft}
      race.items.player.react = 0
    }
    let same = 0, clamped = true
    for (let t = 0; t < 1.2; t += dt) {
      pushing.step(dt, {...neutral, throttle: 1, steer: 1})
      idle.step(dt, neutral)
      const p = pushing.player
      if (same === t && p.speed === idle.player.speed && p.lateral === idle.player.lateral) same += dt
      if (Math.abs(p.yaw) > .06 + (p.limit - Math.abs(p.lateral)) * .43 + 1e-9) clamped = false
    }
    assert.ok(clamped, 'the yaw clamp still holds')
    if (soft) assert.equal(same, 0, kind + ' assisted')
    else assert.ok(Math.abs(same - lock) < 1.5 * dt, kind + ' ' + same)
    // Control is back: the car answers the stick and the pedal again.
    assert.ok(pushing.player.steer > .5 && pushing.throttle === 1)
  }
})
