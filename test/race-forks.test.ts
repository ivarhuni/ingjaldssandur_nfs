import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { CircuitHost, CircuitPlayback } from '../src/network-circuit-sim'
import { Race } from '../src/race'
import { forkMedian } from '../src/race-forks'
import { isAirborne } from '../src/race-jumps'
import { inRaceLoop } from '../src/race-loops'
import { raceStunts } from '../src/race-stunts'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

const dt = 1 / 120
const gas: Drive = {
  steer: 0, throttle: 1, brake: 0, handbrake: false, boost: false,
  reset: false, clutch: 0, shiftUp: false, shiftDown: false,
}
const [brekka] = racingTracks
const {forks, loops, jumps} = raceStunts(brekka)
const fleet = [cars[0], cars.find(c => c.id === 'massey')!, cars.find(c => c.id === 'motorbike')!]

test('a short steering input from the centre picks either branch and the assisted driver earns that reward', () => {
  for (const [i, track] of racingTracks.entries()) for (const fork of raceStunts(track).forks) {
    const car = fleet[i % fleet.length]
    for (const assisted of [true, false]) for (const side of [-1, 1]) {
      const race = new Race(track, car, makeTune(car), false, 'club', 0, assisted)
      for (const rival of race.racers.slice(1)) rival.finished = 1
      race.countdown = 0
      race.gear = 4
      const p = race.player
      Object.assign(p, {distance:fork.start, lateral:0, speed:i % 2 ? 65 : 38})
      const events: string[] = []
      for (let n = 0; p.distance < fork.end && n < 1200; n++) {
        const before = p.lateral
        race.step(dt, p.distance < fork.start + 14 ? {...gas, steer:side} : gas)
        assert.ok(Math.abs(p.lateral - before) < .15, track.id)
        const width = forkMedian(fork, p.distance)
        if (width > 0) assert.ok(side * p.lateral >= width + p.halfWidth, track.id)
        for (const e of race.items.events) if (!e.age && e.kind !== 'reveal') events.push(e.kind)
      }
      assert.ok(p.distance >= fork.end && !p.branch, track.id)
      if (assisted) assert.deepEqual(events, [side === fork.fastSide ? 'pad' : 'pickup'], track.id)
    }
  }
})

test('countersteering and reset cannot cross the island but the same control crosses after the merge', () => {
  const car = fleet[1]
  for (const side of [-1, 1]) {
    const race = new Race(brekka, car, makeTune(car), false, 'club', 1)
    race.countdown = 0
    const p = race.player, fork = forks[0]
    Object.assign(p, {distance:fork.start + 42, lateral:side * 3, speed:28})
    for (let n = 0; n < 1400 && p.distance < fork.end + 35; n++) {
      race.step(dt, {...gas, steer:-side, reset:n === 30})
      const width = forkMedian(fork, p.distance)
      if (width > 0) assert.ok(side * p.lateral >= width + p.halfWidth)
    }
    assert.ok(p.distance >= fork.end && p.lateral * side < 0)
  }
})

test('a magnet cannot take a cog through the island even when wide of the strip', () => {
  const car = fleet[0]
  const {items, player} = new Race(brekka, car, makeTune(car), false, 'club')
  const fork = forks[0], row = (fork.start + fork.end) / 2
  player.distance = row - 23
  player.lateral = fork.fastSide * 8
  items.player.magnet = 8
  items.step(dt, gas)
  assert.equal(items.player.held, null)
  player.lateral = fork.fastSide * 4.8
  player.distance += 10
  items.step(dt, gas)
  assert.ok(items.riddenPad)
  player.distance = brekka.length + row - 23
  player.lateral *= -1
  items.step(dt, gas)
  assert.ok(items.player.held)
  assert.equal(items.riddenPad, undefined)
})

test('the twelve-car field takes both lines and clears the median on either grid orientation', () => {
  for (const [seed, level] of [[624,'rookie'], [625,'pro']] as const) {
    const race = new Race(brekka, fleet[0], makeTune(fleet[0]), false, level, 0, true)
    race.seedGrid(seed)
    const chosen = new Map<number, number>()
    for (let i = 0; i < 55 * 120 && race.racers.some(p => p.distance < forks[0].end); i++) {
      race.step(dt, gas)
      for (const [slot, d] of race.racers.entries()) {
        const width = forkMedian(forks[0], d.distance)
        if (!width) continue
        if (!chosen.has(slot)) chosen.set(slot, Math.sign(d.lateral))
        const body = d.halfWidth + d.halfLength * Math.abs(Math.sin(d.yaw))
        assert.ok(chosen.get(slot)! * d.lateral >= body + width - 1e-8)
      }
    }
    assert.equal(chosen.size, 12)
    assert.equal(new Set(chosen.values()).size, 2)
  }
})

test('a Massey stopped halfway down either branch leaves a route through for all eleven rivals', () => {
  const car = fleet[1], brake = {...gas, throttle:0, brake:1}
  for (const [track, level, side] of [[brekka,'pro',-1], [racingTracks[7],'rookie',1]] as const) {
    const race = new Race(track, car, makeTune(car), false, level, 0, true)
    race.seedGrid(624)
    race.items.setSeed(624)
    race.countdown = 0
    const fork = raceStunts(track).forks[0]
    Object.assign(race.player, {distance:(fork.start + fork.end) / 2, lateral:side * 4.8})
    const clear = () => race.racers.slice(1).every(d => d.distance > fork.end)
    for (let i = 0; i < 60 * 120 && !clear(); i++) race.step(dt, brake)
    assert.ok(clear() && race.player.distance < fork.end - 30, track.id)
  }
})

test('LAN contact and a guest reset stay in the selected lane in the host and guest views', () => {
  const host = new CircuitHost(brekka, fleet.slice(0,2), [false,false])
  const guest = new CircuitPlayback(brekka, fleet.slice(0,2), 1, false)
  const online = [true,true], fork = forks[0]
  for (let i = 0; i < 24; i++) host.advance(.125, [gas,gas], online)
  const [a,b] = host.drivers.map(r => r.player)
  for (const p of [a,b]) Object.assign(p, {distance:fork.start + 49, speed:23, lateral:p === a ? 3.2 : 2.3})
  host.advance(dt, [gas, gas], online)
  assert.ok(b.lateral >= b.halfWidth + forkMedian(fork,b.distance))
  a.distance += 12
  host.advance(dt, [gas, {...gas,reset:true}], online)
  assert.ok(b.speed <= 10 && b.lateral >= b.halfWidth + forkMedian(fork,b.distance))
  assert.ok(guest.accept(host.snapshot()))
  guest.sample(dt)
  assert.ok(Math.abs(guest.player.lateral - b.lateral) < .001)
})

test('a slow driver under full brakes clears a loop or a jump and can stop again on the road', () => {
  const car = fleet[0], brake = {...gas, throttle:0, brake:1}
  for (const [section, active] of [[loops[0],inRaceLoop], [jumps[0],isAirborne]] as const) {
    const race = new Race(brekka, car, makeTune(car), false, 'rookie', 1, true)
    race.countdown = 0
    const p = race.player
    p.distance = (section.start + section.end) / 2
    assert.ok(active(brekka,p.distance))
    for (let n = 0; n < 12 * 120 && active(brekka,p.distance); n++) {
      const before = p.distance, speed = p.speed
      race.step(dt, brake)
      assert.ok(p.distance > before && p.speed - speed <= .11)
    }
    assert.ok(!active(brekka,p.distance) && p.speed > 18)
    for (let n = 0; n < 3 * 120; n++) race.step(dt, brake)
    assert.equal(p.speed, 0)
  }
})
