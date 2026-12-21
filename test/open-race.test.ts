import assert from 'node:assert/strict'
import test from 'node:test'
import { runwayFraction } from '../src/airstrip'
import { cars, makeTune } from '../src/cars'
import { courseGeneration } from '../src/course-cards'
import { splitRivals } from '../src/cup'
import { ride, rideShoulder, rideTime } from '../src/item-ride'
import { withOpenSides } from '../src/open-track'
import { extraRoom } from '../src/open-verges'
import { Race } from '../src/race'
import { SplitRace } from '../src/split-race'
import { racingTracks } from '../src/tracks'
import type { Drive, Track } from '../src/types'
import { onRoster } from './item-roster'

const dt = 1 / 120
const gas: Drive = {
  steer: 0, throttle: 1, brake: 0, boost: false, handbrake: false, clutch: 0,
  shiftUp: false, shiftDown: false, reset: false,
}
const car = cars[0], astun = racingTracks.find(t => t.id === 'astun')!

function start(track: Track, distance: number, assisted = false, open = true) {
  const race = new Race(withOpenSides(track, open), car, makeTune(car), false, assisted ? 'rookie' : 'club', 0, assisted)
  race.countdown = 0
  race.gear = 2
  Object.assign(race.player, { distance, lateral: 0, speed: 18 })
  // Keep the line clear for measurements of steering and momentum alone.
  for (const d of race.racers.slice(1)) d.finished = 0
  return race
}

// Use the raced profile, including when the longer course switch is set.
function widest(track: Track, side: -1 | 1) {
  let peak = 0, width = 0
  for (let d = 0; d < track.length; d += 2) {
    const w = extraRoom(track, d, side)
    if (w > width) { peak = d; width = w }
  }
  assert.ok(width > 15, track.id)
  let from = peak, to = peak
  while (from > peak - 150 && extraRoom(track, from, side)) from--
  while (to < track.length && extraRoom(track, to, side)) to++
  return { from, peak, to }
}

test('both banks of every circuit can be driven from the road and taper back under full steering', () => {
  for (const t of racingTracks) for (const side of [-1, 1] as const) {
    const { from, to } = widest(t, side)
    const input = { ...gas, steer: side }
    for (const assisted of [false, true]) {
      const label = t.id + ' ' + side + (assisted ? ' assisted' : '')
      const race = start(t, from, assisted), p = race.player
      let farthest = 0
      while (p.distance < to && race.time < 30) {
        const last = p.lateral
        race.step(dt, input)
        const outside = Math.abs(p.lateral) - p.limit
        farthest = Math.max(farthest, side * p.lateral - p.limit)
        assert.ok(outside <= extraRoom(t, p.distance, p.lateral < 0 ? -1 : 1) + 1e-8, label)
        assert.ok(Math.abs(p.lateral - last - dt * p.sideSpeed) < 1e-7, label)
        assert.ok(Math.abs(p.sideSpeed) <= .42 * p.speed + 1e-7, label)
        if (outside > 2) assert.ok(race.grass > .9 && p.speed > 10, label)
      }
      assert.ok(farthest > (assisted ? 6 : 14), label + ' reached ' + farthest)
      assert.ok(p.distance >= to && Math.abs(p.lateral) <= p.limit, label)
      assert.equal(race.impact, 0, label)
    }
  }
})

test('pedal-only aid holds the ordinary line and releasing a deliberate turn brings the driver home', () => {
  const { from } = widest(astun, -1)
  const closed = start(astun, from, true, false), open = start(astun, from, true)
  const free = start(astun, from, true), left = { ...gas, steer: -1 }
  let released = false
  for (let i = 0; i < 9 / dt; i++) {
    closed.step(dt, gas)
    open.step(dt, gas)
    assert.equal(open.player.distance, closed.player.distance)
    assert.equal(open.player.lateral, closed.player.lateral)
    free.step(dt, released ? gas : left)
    if (-free.player.lateral > free.player.limit + 9) released = true
  }
  assert.ok(released && Math.abs(free.player.lateral) < free.player.limit - 2)
  assert.equal(free.impact, 0)
})

if (courseGeneration === 4) test('corner assist lets a held turn enter short fields but resists taps', () => {
  for (const [id, side, from, end] of [
    ['vonarland', 1, 893.75, 961.75],
    ['airport', -1, 1523.25, 1600],
    ['airport', 1, 1523.25, 1600],
  ] as const) {
    const track = racingTracks.find(t => t.id === id)!
    for (const mode of ['hold', 'approach', 'abort', 'taps'] as const) {
      const approach = mode === 'approach' || mode === 'abort'
      const race = start(track, approach ? from - 28 : from, true)
      const p = race.player, label = id + ' ' + side + ' ' + mode
      p.lateral = side * p.limit * .47
      let peak = 0, outside = 0
      for (let n = 0; p.distance < end + 12 && n < 10 / dt; n++) {
        const last = p.lateral, speed = p.sideSpeed
        const lift = mode === 'taps' ? n % 20 >= 16 : mode === 'abort' && p.distance > from - 4
        race.step(dt, { ...gas, steer: lift ? 0 : side })
        const beyond = side * p.lateral - p.limit
        peak = Math.max(peak, beyond)
        if (beyond > 2) outside += dt
        assert.ok(beyond <= extraRoom(track, p.distance, side) + 1e-8, label)
        assert.ok(Math.abs(p.lateral - last - p.sideSpeed * dt) < 1e-7, label)
        assert.ok(Math.abs(p.sideSpeed - speed) < .55, label)
        assert.equal(race.impact, 0, label)
      }
      if (mode === 'taps' || mode === 'abort') assert.ok(peak < 2, label)
      else assert.ok(peak > 2.5 && outside > .5, label)
      assert.ok(p.distance >= end && Math.abs(p.lateral) < p.limit, label)
    }
  }
})

test('the runway stays firm right to its edge and the grass beyond can be driven from rest', () => {
  const t = racingTracks.find(track => track.id === 'airport')!
  let d = 0
  while (d < t.length && (runwayFraction(t, d) < 1 || extraRoom(t, d, 1) < 10)) d++
  assert.ok(d < t.length)
  const road = start(t, d), grass = start(t, d)
  for (const race of [road, grass]) {
    race.gear = 1
    race.player.speed = 0
    race.player.lateral = race.player.limit + (race === road ? -.1 : 4)
    race.nitro = .25
    for (let n = 0; n < 2 / dt; n++) race.step(dt, gas)
  }
  assert.equal(road.grass, 0)
  assert.equal(grass.grass, 1)
  assert.ok(grass.player.speed > 9 && grass.player.speed < road.player.speed)
  assert.ok(road.nitro > grass.nitro)
  assert.equal(grass.nitro, .25)
})

test('an inside field cannot multiply progress past the best road arc', () => {
  for (const t of racingTracks) for (let d = 60; d < t.length; d += 4) {
    const bend = t.at(d).curvature, side = bend < 0 ? -1 : 1
    if (Math.abs(bend) < .004 || extraRoom(t, d, side) < 15) continue
    const near = start(t, d), far = start(t, d)
    for (const race of [near, far]) {
      race.player.lateral = side * (race.player.limit + (race === near ? .1 : 9))
      race.step(dt, gas)
    }
    assert.equal(near.player.speed, far.player.speed)
    assert.equal(near.player.distance, far.player.distance)
    return
  }
  assert.fail('No open inside bend found')
})

test('a stopped car stays put and a fast car pays for the closing bank in lateral velocity', () => {
  const { peak, to } = widest(astun, -1)
  const race = start(astun, peak), p = race.player
  const at = p.lateral = -(p.limit + extraRoom(astun, peak, -1) - .1)
  p.speed = 0
  race.step(dt, { ...gas, throttle: 0 })
  assert.equal(p.lateral, at)
  assert.equal(p.distance, peak)
  p.speed = 85
  race.gear = 6
  const input = { ...gas, steer: -1, boost: true }
  let fastestReturn = 0
  while (p.distance < to && race.time < 10) {
    const before = p.lateral
    race.step(dt, input)
    assert.ok(Math.abs(p.lateral - before - p.sideSpeed * dt) < 1e-7)
    assert.ok(Math.abs(p.sideSpeed) <= .42 * p.speed + 1e-7)
    fastestReturn = Math.max(fastestReturn, p.sideSpeed)
  }
  assert.ok(fastestReturn > 8 && p.distance >= to)
  assert.equal(race.impact, 0)
})

function pair(circuit = astun) {
  const other = cars.find(c => c.id === 'massey')!, track = withOpenSides(circuit, true)
  const first = new Race(track, car, makeTune(car), false, 'club', 0, false, splitRivals(car, other, track))
  first.countdown = 0
  const split = new SplitRace(first, makeTune(other))
  first.gear = split.second.gear = 2
  const { peak } = widest(track, -1)
  for (const p of first.racers.slice(0, 2)) Object.assign(p, { distance: peak, lateral: -21, speed: 15 })
  for (const p of first.racers.slice(2)) p.finished = 0
  return split
}

test('the second driver can take the opposite field, then steer back independently', () => {
  const track = racingTracks.find(t => t.id === 'saebol-3')!
  const split = pair(track), a = split.first.player, b = split.second.player
  const { from } = widest(track, -1)
  Object.assign(a, { distance: from, lateral: -2 })
  Object.assign(b, { distance: from, lateral: 2 })
  const left = { ...gas, steer: -1 }, right = { ...gas, steer: 1 }
  for (let n = 0; n < 3 / dt; n++) split.step(dt, left, right)
  assert.ok(-a.lateral > a.limit + 6 && b.lateral > b.limit + 6)
  const last = b.lateral
  for (let n = 0; n < 2 / dt; n++) split.step(dt, left, left)
  assert.ok(b.lateral < last - 9 && -a.lateral > a.limit + 6)
  assert.equal(split.first.impact, 0)
  assert.equal(split.second.impact, 0)
})

test('two seats rub doors in the same field and a reset avoids the occupied road lane', () => {
  const split = pair(), a = split.first.player, b = split.second.player
  b.lateral = -19
  b.sideSpeed = -2
  split.step(dt, gas, gas)
  assert.ok(a.lateral < -21 && b.lateral > -19)
  assert.equal(split.second.impactKind, 'car')
  assert.ok(split.first.impact > 0 && split.second.impact > 0)
  a.lateral = a.sideSpeed = 0
  const d = b.distance
  split.step(dt, gas, { ...gas, reset: true })
  assert.ok(Math.abs(b.lateral) + .01 >= a.halfWidth + b.halfWidth)
  assert.ok(Math.abs(b.lateral) < b.limit - 1 && b.distance - d < 10 * dt * 1.2)
  assert.ok(split.second.powerCut && !split.first.powerCut)
})

test('a rocket starting in the field steers back and a bounced seat stays in its field', () => onRoster([ride], [], () => {
  const split = pair(), { first, second } = split
  const passenger = first.player, rider = second.player
  passenger.lateral--
  Object.assign(second.items.player, { active: 'ride', activeLeft: rideTime })
  // Run the touch separately from body contact to see the actual shove.
  for (let n = 0; n < .4 / dt; n++) first.items.step(dt, gas, gas)
  assert.ok(passenger.lateral < -23 && passenger.lateral > -26)
  assert.equal(rider.lateral, -21)
  passenger.distance -= 80
  for (let n = 0; n < 2.5 / dt; n++) {
    const last = rider.lateral
    split.step(dt, gas, gas)
    assert.ok(Math.abs(rider.lateral - last) <= .42 * rider.speed * dt + .001)
  }
  assert.ok(Math.abs(rider.lateral) <= rider.limit - rideShoulder + .05)
}))

test('only the local racing seats get the extra room', () => {
  const track = withOpenSides(astun, true), { peak } = widest(track, -1)
  const local = new Race(track, car, makeTune(car), false, 'pro')
  const timed = new Race(track, car, makeTune(car), false, 'club', 1)
  for (const p of [...local.racers, timed.player]) p.distance = peak
  assert.ok(local.player.openEdge(-1))
  assert.ok(local.racers.slice(1).every(d => d.openEdge(-1) === undefined))
  assert.equal(timed.player.openEdge(-1), undefined)
  local.bindNetworkItems(local.items, 0)
  assert.equal(local.player.openEdge(-1), undefined)
})

for (const kind of ['bazooka','homing','mine'] as const) {
  test(`${kind} launches from the grass and can reach the second driver in the same field`, () => {
    const split = pair(), { first, second } = split
    const { peak } = widest(astun, -1)
    const lane = -Math.min(38, ...Array.from({length: 100}, (_, n) => extraRoom(astun, peak - 30 + n, -1) + 5))
    assert.ok(lane < -16)
    Object.assign(first.player, { distance: peak - 30, lateral: lane, speed: 22 })
    Object.assign(second.player, { distance: peak - 5, lateral: lane, speed: 22 })
    first.gear = second.gear = 3
    first.items.player.held = kind
    split.step(dt, { ...gas, item: true }, gas)
    let seen = false
    for (let n = 0; n < 2 / dt; n++) {
      split.step(dt, gas, gas)
      const shot = first.items.shots.find(s => s.owner === 0)
      if (shot && (!seen || kind === 'mine')) {
        assert.ok(Math.abs(shot.lateral - lane) < 1, `${kind} moved from ${lane} to ${shot.lateral}`)
        seen = true
      }
      if (second.player.reaction || second.items.player.hit > 0 || second.items.player.slow > 0) {
        assert.ok(seen)
        return
      }
    }
    assert.fail(`${kind} did not reach the other driver`)
  })
}

test('each open circuit has a reachable pair of cogs in the grass, outside the normal racing line', () => {
  for (const track of racingTracks) {
    const race = start(track, 0), standard = start(track, 0, false, false)
    const prizes = race.items.gates.filter(g => g.field)
    assert.equal(prizes.length, 1, track.id)
    const [cog] = prizes
    assert.deepEqual(race.items.gates.filter(g => !g.field), standard.items.gates)
    assert.ok(cog.twin && cog.kind === 'crate')
    const p = race.player
    for (const at of [-12, 0, 12]) {
      p.distance = cog.distance + at
      assert.ok(Math.abs(cog.lateral) > p.limit + 3, track.id)
      assert.ok(Math.abs(cog.lateral) + 2 < p.openEdge(cog.lateral)!, track.id)
    }
    p.distance = cog.distance
    p.lateral = cog.lateral
    race.items.step(dt, gas)
    assert.equal(race.items.player.rack.length, 2, track.id)
    assert.ok(race.items.collected(cog))
    race.items.step(dt, gas)
    assert.equal(race.items.player.rack.length, 2, 'no repeat while stopped')
  }
})

test('neither a road magnet nor an opponent aims for the pair in the grass', () => {
  for (const track of racingTracks) {
    const open = start(track, 0), road = start(track, 0, false, false)
    const field = open.items.gates.find(g => g.field)!
    for (const race of [open, road]) {
      race.player.distance = field.distance - 8
      race.player.lateral = Math.sign(field.lateral) * (race.player.limit - .1)
      race.items.player.magnet = 1
      race.items.step(dt, gas)
    }
    assert.equal(open.items.line(1, field.distance - 5, 0, 0), road.items.line(1, field.distance - 5, 0, 0))
    assert.ok(!open.items.collected(field))
    assert.equal(open.items.player.rack.length, road.items.player.rack.length)
  }
})
