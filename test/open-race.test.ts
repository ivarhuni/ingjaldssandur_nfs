import assert from 'node:assert/strict'
import test from 'node:test'
import { runwayFraction } from '../src/airstrip'
import { cars, makeTune } from '../src/cars'
import { splitRivals } from '../src/cup'
import { ride, rideShoulder, rideTime } from '../src/item-ride'
import { stuntDivide, withOpenSides } from '../src/open-track'
import { extraRoom } from '../src/open-verges'
import { Race } from '../src/race'
import { raceStunts } from '../src/race-stunts'
import { roughPlan } from '../src/rough-plan'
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

// Where a straight run of ground begins.
function clear(track: Track, length: number, ...sides: (-1 | 1)[]) {
  for (let d = 60; d < track.length - 400; d += 5) {
    let ok = true
    for (let a = 0; a < length && ok; a += 5) ok = sides.every(side => extraRoom(track, d + a, side) > 6) &&
      !stuntDivide(track, d + a) && Math.abs(track.at(d + a).curvature) < .003 && !raceStunts(track).forks.some(f => d + a > f.start - 5 && d + a < f.end)
    if (ok) return d
  }
}

test('both banks of every circuit can be driven from the road and taper back under full steering', () => {
  for (const t of racingTracks) for (const side of [-1, 1] as const) {
    const { from } = widest(t, side)
    const input = { ...gas, steer: side }
    for (const assisted of [false, true]) {
      const label = t.id + ' ' + side + (assisted ? ' assisted' : '')
      // The help picks a lane at a fork and drifts round a bend first.
      const at = assisted ? clear(t, 60, side) ?? from : from
      const race = start(t, at, assisted), p = race.player
      let farthest = 0, to = at + 5
      while (extraRoom(t, to, side)) to++
      while (p.distance < to && race.time < 90) {
        const last = p.lateral
        race.step(dt, input)
        const outside = Math.abs(p.lateral) - p.limit
        farthest = Math.max(farthest, side * p.lateral - p.limit)
        assert.ok(outside <= extraRoom(t, p.distance, p.lateral < 0 ? -1 : 1) + 1e-8, label)
        // Nothing ever warps a car sideways. Only the island of a fork takes a car standing on its tip.
        assert.ok(p.branch || Math.abs(p.lateral - last) <= dt * (.95 * p.speed + 1), label)
        assert.ok(Math.abs(p.sideSpeed) <= .95 * p.speed + 1e-7, label)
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
  for (let i = 0; i < 9 / dt; i++) {
    closed.step(dt, gas)
    open.step(dt, gas)
    assert.equal(open.player.distance, closed.player.distance)
    assert.equal(open.player.lateral, closed.player.lateral)
  }
})

test('a held stick takes a helped child out within a second, and the shoes lead him along and home', () => {
  for (const track of racingTracks) {
    const side = clear(track, 60, -1) ? -1 : 1, at = clear(track, 60, side)
    assert.ok(at, track.id)
    const race = start(track, at, true), p = race.player
    p.speed = 34
    race.gear = 4
    let gone = -1, home = -1, slowest = Infinity
    for (let t = 0; t < 70 && home < 0; t += dt) {
      race.step(dt, gone < 0 ? { ...gas, steer: side } : gas)
      if (gone < 0 && side * p.lateral > p.limit + 1.5) gone = t
      if (gone >= 0) slowest = Math.min(slowest, p.speed)
      if (gone >= 0 && t > gone + .5 && Math.abs(p.lateral) < p.limit) home = t
    }
    assert.ok(gone > 0 && gone < 1.05, track.id + ' out after ' + gone)
    // Nobody steers, and still something happens out there until the ground ends.
    assert.ok(home > gone + 1.5, track.id + ' home after ' + home)
    assert.ok(race.rough!.serial >= 2, track.id + ' touched ' + race.rough!.serial)
    assert.ok(slowest > .6 * 34, track.id + ' slowed to ' + slowest)
  }
})

test('taps move a helped car about on the road and never throw it out', () => {
  for (const track of racingTracks) for (const side of [-1, 1] as const) {
    const race = start(track, widest(track, side).from, true), p = race.player
    p.speed = 30
    race.gear = 4
    for (let n = 0; n < 8 / dt; n++) {
      race.step(dt, { ...gas, steer: n % 40 < 16 ? side : 0 })
      assert.ok(Math.abs(p.lateral) < p.limit + 1.6, track.id + ' ' + side + ' ' + p.lateral)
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
  assert.ok(grass.player.speed > 9 && grass.player.speed < road.player.speed + .5)
  // The heath fills the bottle at least as fast as the road.
  assert.ok(grass.nitro >= road.nitro && road.nitro > .25)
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
  while (p.distance < to && race.time < 60) {
    const before = p.lateral
    race.step(dt, input)
    assert.ok(Math.abs(p.lateral - before) <= dt * (.95 * p.speed + 1))
    assert.ok(Math.abs(p.sideSpeed) <= .95 * p.speed + 1e-7)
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
  const track = racingTracks.find(t => clear(t, 130, -1, 1))!
  const split = pair(track), a = split.first.player, b = split.second.player
  const from = clear(track, 130, -1, 1)!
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
    assert.ok(Math.abs(rider.lateral - last) <= .75 * rider.speed * dt + .001)
  }
  assert.ok(Math.abs(rider.lateral) <= rider.limit - rideShoulder + .05)
}))

test('every person gets the extra room, also alone against the clock', () => {
  const track = withOpenSides(astun, true), { peak } = widest(track, -1)
  const local = new Race(track, car, makeTune(car), false, 'pro')
  const timed = new Race(track, car, makeTune(car), false, 'club', 1)
  for (const p of [...local.racers, timed.player]) p.distance = peak
  assert.ok(local.player.openEdge(-1))
  assert.ok(local.racers.slice(1).every(d => d.openEdge(-1) === undefined))
  assert.ok(timed.player.openEdge(-1))
  // Also in a LAN race: the host keeps one heath for everybody.
  local.bindNetworkItems(local.items, 0)
  assert.ok(local.player.openEdge(-1))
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

test('the stone of the elves is never touched and gives one present into a free pocket', () => {
  let stones = 0
  for (const track of racingTracks) {
    const stone = roughPlan(track, false).toys.find(t => t.kind === 'elfstone')
    if (!stone) continue
    stones++
    const race = start(track, stone.s - 36), p = race.player, side = Math.sign(stone.x)
    p.lateral = stone.x - side * .6
    p.speed = 36
    race.gear = 4
    race.heath.away = side as -1 | 1
    let nearest = Infinity
    for (let n = 0; n < 3 / dt; n++) {
      race.step(dt, gas)
      if (Math.abs(p.distance - stone.s) < 2.4) nearest = Math.min(nearest, Math.abs(p.lateral - stone.x))
    }
    assert.ok(nearest > 2.5 + p.halfWidth * .8, track.id + ' passed at ' + nearest)
    assert.equal(race.items.player.rack.length, 1, track.id)
  }
  assert.ok(stones >= 8)
})
