import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { performance } from '../src/performance'
import { Race } from '../src/race'
import { Motion } from '../src/replay'
import { patience, still, SplitRace } from '../src/split-race'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { onTodaysDeck } from './item-roster'

const dt = 1 / 120
const idle: Drive = {
  steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false, clutch: 0,
  shiftUp: false, shiftDown: false, reset: false,
}
const gas = { ...idle, throttle: 1 }
const track = racingTracks.find(t => t.id === 'brekka')!
const rivals = cars.slice(1, 12)
const tune = { ...makeTune(rivals[0]), kit: 'turbo' as const, nitrous: 'shot' as const }

function start(assisted = true, level: 'rookie' | 'club' | 'pro' = 'rookie', seed = 624) {
  const first = new Race(track, cars[0], makeTune(cars[0]), false, level, 0, assisted, rivals)
  first.seedGrid(seed)
  first.items.setSeed(seed)
  return new SplitRace(first, tune)
}

test('both cameras see the same seeded grid and their own car, tune and inventory first', () => {
  const { first, second } = start()
  assert.equal(first.racers.length, 12)
  assert.equal(new Set(first.racers).size, 12)
  assert.deepEqual(first.racers.map(d => d.car), [cars[0], ...rivals])
  assert.deepEqual(second.spec, performance(tune))
  assert.equal(second.player.boostTop, rivals[0].topSpeed / 3.6 * second.spec.top * second.spec.boost.top)
  assert.equal(first.position, 12)
  assert.equal(second.position, 11)
  const flipped = start(true, 'rookie', 625)
  for (const [i, driver] of first.racers.entries()) {
    const slot = i < 2 ? 1 - i : i
    assert.equal(second.racers[slot], driver)
    assert.equal(first.items.states[i], second.items.states[slot])
    assert.equal(flipped.first.racers[i].lateral, -driver.lateral)
    for (const other of first.racers.slice(0, i)) {
      assert.ok(Math.abs(driver.distance - other.distance) > driver.halfLength + other.halfLength ||
        Math.abs(driver.lateral - other.lateral) > driver.halfWidth + other.halfWidth)
    }
  }
})

test('two local pedals and slides stay independent through countdown, interpolation and contact', () => {
  const split = start(false, 'pro')
  const { first, second } = split
  for (let n = 0; n < 360; n++) split.step(dt, idle, gas)
  assert.equal(first.time, 0)
  assert.equal(second.time, 0)
  assert.ok(first.rpm < second.rpm)
  assert.equal(first.proDrifterSlot, 2)
  for (let n = 0; n < 180; n++) split.step(dt, idle, gas)
  assert.equal(first.player.speed, 0)
  assert.ok(second.player.speed > 9)
  const a = new Motion(first), b = new Motion(second)
  a.beforeTick()
  b.beforeTick()
  split.step(dt, idle, { ...gas, steer: 1, handbrake: true })
  assert.ok(second.hop > 0 && !first.hop)
  assert.equal(a.view(.5).racers[1].distance, b.view(.5).player.distance)
  assert.equal(b.view(.5).racers[1].distance, a.view(.5).player.distance)
  Object.assign(first.player, { distance: 110, lateral: 0, speed: 2 })
  Object.assign(second.player, { distance: 106, lateral: 0, speed: 20 })
  split.step(dt, idle, idle)
  assert.ok(first.impact > 0 && second.impact === first.impact)
  // A touch hands speed over, and never takes more than 5.2 m/s from anybody (src/contact.ts).
  assert.ok(first.player.speed > 6 && second.player.speed < 15.5 && second.player.speed > 14.5)
  assert.equal(second.impactKind, 'car')
})

test('local inventories share each pickup once and remap shots, targets, queues and events', () => onTodaysDeck(() => {
  const split = start(false, 'club')
  const { first, second } = split
  first.countdown = second.countdown = 0
  const gate = first.items.gates.find(g => g.kind === 'crate')!
  Object.assign(second.player, { distance: gate.distance, lateral: gate.lateral })
  split.step(dt, idle, idle)
  assert.ok(second.items.player.held)
  assert.ok(second.items.collected(gate) && !first.items.collected(gate))
  assert.equal(second.items.events.at(-1)?.racer, 0)
  assert.equal(first.items.events.at(-1)?.racer, 1)
  Object.assign(first.player, { distance: gate.distance + 80, lateral: gate.lateral })
  Object.assign(second.items.player, { held: 'bale', rolling: dt * 2 })
  first.items.player.held = 'shield'
  split.step(dt, idle, { ...idle, item: true })
  assert.ok(second.items.itemQueued && !first.items.itemQueued)
  assert.equal(second.items.player.rolling, dt)
  split.step(dt, idle, idle)
  assert.equal(second.items.player.held, null)
  assert.equal(first.items.player.held, 'shield')
  assert.equal(first.items.shots.length, 1)
  assert.equal(second.items.shots.length, 1)
  assert.equal(first.items.shots[0].owner, 1)
  assert.equal(first.items.shots[0].target, 0)
  assert.equal(second.items.shots[0].owner, 0)
  assert.equal(second.items.shots[0].target, 1)
  assert.equal(second.items.events.filter(e => e.kind === 'use' && !e.racer).length, 1)
  split.step(dt, { ...gas, item: true }, idle)
  assert.ok(first.items.player.shield > 0)
  assert.equal(second.items.states[1].shield, first.items.player.shield)
}))

test('the same tick honors both item presses, rear aim and autonomous AI use exactly once', () => onTodaysDeck(() => {
  const split = start(false, 'club')
  const { first, second } = split
  // Without the breath between two prizes that the field grants a person.
  first.items.minds = undefined
  first.countdown = second.countdown = 0
  Object.assign(first.player, { distance: 80, speed: 20 })
  Object.assign(second.player, { distance: 140, speed: 20 })
  first.items.player.held = 'shield'
  second.items.player.held = 'tyre'
  first.racers[2].speed = 20
  first.items.states[2].held = 'turbo'
  split.step(dt, { ...gas, item: true }, { ...gas, item: true, itemBack: true })
  assert.deepEqual(first.items.events.filter(e => e.kind === 'use').map(e => e.racer), [0, 1, 2])
  assert.deepEqual(second.items.events.filter(e => e.kind === 'use').map(e => e.racer), [1, 0, 2])
  assert.ok(first.items.player.shield > 0 && first.items.states[2].turbo > 0)
  assert.ok(second.items.shots[0].speed < 0 && second.items.shots[0].target === -1)
  assert.equal(second.items.shots[0].owner, 0)
  assert.equal(first.items.shots[0].owner, 1)
  split.step(dt, gas, gas)
  assert.equal(first.items.events.filter(e => e.kind === 'use').length, 3)
  assert.equal(second.items.events[0].age, dt)
}))

test('both local Rookie drivers get surprise protection, but the AI still takes the hit', () => {
  const split = start()
  const { first, second } = split
  first.countdown = second.countdown = 0
  for (const i of [0, 1, 2]) {
    const distance = 45 + i * 20
    Object.assign(first.racers[i], { distance, lateral: 0, speed: 25 })
    first.items.shots.push({ kind: 'oil', distance, lateral: 0, speed: 0,
      owner: 3, target: -1, sideSpeed: 0, life: 2 })
  }
  split.step(dt, gas, gas)
  for (const view of [first, second]) {
    assert.ok(view.items.events.some(e => e.racer === 0 && e.deflected && e.owner === 3))
    assert.equal(view.items.player.hit, 0)
    assert.ok(view.items.states[2].hit > 0)
  }
})

test('Recover respects the other driver, and only the selected seat loses its drift', () => {
  const split = start(false)
  const { first, second } = split
  first.countdown = second.countdown = 0
  Object.assign(first.player, { distance: 110, lateral: 0, speed: 14 })
  Object.assign(second.player, { distance: 110, lateral: 5, speed: 18 })
  split.step(dt, { ...gas, handbrake: true, steer: 1 }, { ...gas, handbrake: true, steer: -1 })
  assert.ok(first.hop && second.hop)
  split.step(dt, { ...gas, handbrake: true }, { ...gas, reset: true })
  assert.ok(first.hop && !second.hop)
  assert.ok(Math.abs(second.player.lateral - first.player.lateral) > first.player.halfWidth + second.player.halfWidth)
  assert.ok(second.player.speed < 10 && first.player.speed > 13)
})

test('either child may wait at the grid until the other finishes, then drive every lap', () => {
  for (const firstWaits of [true, false]) {
    const split = start()
    const { first, second } = split
    const [waiting, early] = firstWaits ? [first, second] : [second, first]
    const initial = waiting.player.distance
    for (let n = 0; n < 120 * 400 && early.player.finished === null; n++)
      split.step(dt, firstWaits ? idle : gas, firstWaits ? gas : idle)
    assert.notEqual(early.player.finished, null)
    assert.equal(waiting.player.finished, null)
    assert.equal(waiting.player.distance, initial)
    assert.equal(early.player.speed, 0)
    assert.equal(early.player.boost, false)
    assert.equal(waiting.lapTimes.length, 0)
    assert.equal(split.done, false)
    const finish = early.time, position = early.position
    for (let n = 0; n < 120 * 400 && !split.done; n++) split.step(dt, gas, gas)
    assert.ok(split.done)
    assert.equal(early.time, finish)
    assert.equal(early.position, position)
    assert.ok(waiting.time > finish + 100)
    assert.equal(waiting.position, 12)
    for (const race of [first, second]) {
      assert.equal(race.player.finished, race.time)
      assert.equal(race.lapTimes.length, track.laps)
      assert.ok(Math.abs(race.lapTimes.reduce((total, lap) => total + lap, 0) - race.time) < 1e-8)
      assert.equal(race.player.distance, track.laps * track.length)
    }
    const times = [first.time, second.time]
    split.step(dt, { ...gas, reset: true }, { ...gas, reset: true })
    assert.deepEqual([first.time, second.time], times)
  }
})

test('both cameras interpolate the active driver after the other finishes',()=>{
  for(const p1Done of [true,false]) {
    const split=start()
    const {first,second}=split
    const winner=p1Done?first:second, remaining=p1Done?second:first
    const top=new Motion(first,true),bottom=new Motion(second,true)
    for(let n=0;n<120*400 && winner.player.finished===null;n++)
      split.step(dt,p1Done?gas:idle,p1Done?idle:gas)
    for(let n=0;n<180;n++)split.step(dt,gas,gas)
    assert.ok(winner.player.finished!==null)
    const before=remaining.player.distance
    top.beforeTick()
    bottom.beforeTick()
    split.step(dt,gas,gas)
    const after=remaining.player.distance
    assert.ok(after>before)
    for(const alpha of [.1,.5,.9]) {
      const a=top.view(alpha),b=bottom.view(alpha)
      assert.equal(a.racers[1].distance,b.player.distance)
      assert.equal(b.racers[1].distance,a.player.distance)
      const rendered=(p1Done?b:a).player.distance
      assert.ok(rendered>before && rendered<after)
    }
  }
})

for (const away of [0, 1] as const) test('one is home and nobody holds pad ' + (away + 1) + ': ten seconds pass, a bar runs down for ten more, and the race is over', () => {
  const split = start(false, 'club'), { first, second } = split, seats = [first, second], home = seats[1 - away], out = seats[away]
  first.countdown = 0
  Object.assign(home.player, { distance: track.length * track.laps - 60, speed: 40 })
  const step = (drive: Drive) => split.step(dt, away ? gas : drive, away ? drive : gas)
  while (home.player.finished === null) step(idle)
  assert.equal(split.waiting, 1)
  for (let n = 0; n < 60 / dt && split.waiting > .4; n++) step(idle)
  assert.ok(!split.done && split.waiting <= .4)
  // He comes back and drives on: nobody hurries him, however long it takes.
  for (let n = 0; n < 40 / dt; n++) step({ ...idle, throttle: .5 })
  assert.equal(split.waiting, 1)
  assert.ok(!split.done && out.player.distance > 100)
  let waited = 0
  while (!split.done && waited < 200) { step(idle); if (split.waiting < 1) waited += dt }
  assert.ok(Math.abs(waited - (patience - still)) < .1 && patience === 20, String(waited))
  assert.equal(split.waiting < .001, true)
  assert.equal(out.player.finished, null)
  const { time } = second
  step(gas)
  assert.equal(second.time, time, 'it stands still')
})
