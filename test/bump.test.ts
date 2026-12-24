import assert from 'node:assert/strict'
import test from 'node:test'
import { bump, shovePays, type BumpSeat } from '../src/bump'
import { cars, makeTune } from '../src/cars'
import type { Shell } from '../src/contact'
import { CircuitHost } from '../src/network-circuit-sim'
import { Race } from '../src/race'
import { rules } from '../src/rules'
import { racingTracks } from '../src/tracks'
import type { Car, Drive } from '../src/types'

const drive:Drive = {throttle:1, brake:0, steer:0, handbrake:false, clutch:0, boost:false, shiftUp:false, shiftDown:false, reset:false}
const shell = (id:Car['id'], over:Partial<Shell> = {}):Shell => ({car:cars.find(c => c.id === id)!, halfWidth:.95, halfLength:2.2, wind:1, distance:0, lateral:0, speed:40, sideSpeed:0, steer:0, spin:0, spinRate:0, sore:0, pushed:0, dizzy:0, shoved:0, contain:x => Math.max(-6, Math.min(6, x)), ...over})
const seat = (player:Shell, charged = false):BumpSeat => ({player, assisted:false, charged, nitro:.2, shove:{count:0, age:Infinity, perfect:false}, knocked() {}})
const track = racingTracks.find(t => t.id === 'brekka')!

test('a good shove fills the bottle a little, one at the right moment a lot, and rubbing on earns nothing', () => {
  const earns = (charged:boolean, speed = 48) => {
    const me = shell('cx30', {speed}), him = shell('cx30'), mine = seat(me, charged)
    for (let i = 0; i < 60; i++) bump(me, him, -4.2, 1.8, .1, 1 / 120, c => c === me ? mine : undefined, () => {})
    assert.equal(mine.shove.count, speed > 44 ? 1 : 0)
    return mine.nitro - .2
  }
  assert.ok(Math.abs(earns(false) - shovePays.good) < 1e-9)
  assert.ok(Math.abs(earns(true) - shovePays.perfect) < 1e-9)
  assert.equal(earns(true, 41), 0)
})

test('it does not matter who of the two is the first, for the push or for the prize', () => {
  const go = (turned:boolean) => {
    const me = shell('volvo', {speed:50, lateral:.3}), him = shell('corolla'), mine = seat(me), his = seat(him), of = (c:Shell) => c === me ? mine : his
    if (turned) bump(him, me, 4.2, 1.6, .1, 1 / 120, of, () => {})
    else bump(me, him, -4.2, 1.6, .1, 1 / 120, of, () => {})
    return [me.speed, him.speed, me.sideSpeed, him.sideSpeed, mine.nitro, his.nitro]
  }
  assert.deepEqual(go(true), go(false))
})

/** A whole field for so many seconds: where everybody is, and how often they touched. */
function field(contact:1 | 2, seconds:number, seed = 7) {
  const before = rules.contact
  rules.contact = contact
  try {
    const car = cars.find(c => c.id === 'cx30')!, race = new Race(track, car, makeTune(car), false, 'club')
    race.seedGrid(seed)
    race.countdown = 0
    let touches = 0, whirls = 0
    race.touches = (_a, _b, t) => { if (t.hit > 1.5) touches++; if (t.whirl) whirls++ }
    for (let i = 0; i < seconds * 120; i++) race.step(1 / 120, {...drive, boost:i % 900 < 200})
    // The others only: nobody steers the first car here.
    const at = race.racers.slice(1).map(r => r.distance)
    assert.ok(race.racers.every(r => Number.isFinite(r.speed) && Number.isFinite(r.lateral) && r.speed >= 0))
    return {at, touches, whirls, mean:at.reduce((sum, x) => sum + x) / at.length, spread:Math.max(...at) - Math.min(...at), slowest:Math.min(...at)}
  } finally { rules.contact = before }
}

test('the field stays together: bumping costs nobody the race', () => {
  // Six grids together: since a hit is a flight and the box holds the ten farm items, one unlucky car alone can fall two hundred metres back.
  const grids = [1, 2, 3, 4, 5, 7], over = (contact:1 | 2) => {
    const runs = grids.map(seed => field(contact, 60, seed)), mean = (of:(run:typeof runs[number]) => number) => runs.reduce((sum, run) => sum + of(run), 0) / runs.length
    return {touches:Math.min(...runs.map(r => r.touches)), mean:mean(r => r.mean), spread:mean(r => r.spread), slowest:mean(r => r.slowest)}
  }
  const old = over(1), now = over(2)
  assert.ok(now.touches > 0, 'they do touch on every grid')
  assert.ok(now.spread < old.spread * 1.25 + 40, now.spread + ' against ' + old.spread)
  // One rocket more or less moves a single car by a hundred metres; the field as a whole stays where it was.
  assert.ok(now.mean > old.mean * .98, now.mean + ' against ' + old.mean)
  assert.ok(now.slowest > old.slowest * .95, now.slowest + ' against ' + old.slowest)
})

test('the same race twice is the same race', () => assert.deepEqual(field(2, 25), field(2, 25)))

test('the host of a network game bumps by the same rules', () => {
  const host = new CircuitHost(track, [cars.find(c => c.id === 'massey')!, cars.find(c => c.id === 'lundi')!], [false, false])
  const input = {...drive}
  for (let i = 0; i < 60 * 6; i++) host.advance(1 / 60, [input, input], [true, true])
  const [big, small] = host.drivers
  // Put one behind the other, much faster.
  small.player.distance = big.player.distance + 5; small.player.lateral = big.player.lateral
  small.player.speed = 30; big.player.speed = 44; big.player.sideSpeed = small.player.sideSpeed = 0
  let turned = false
  for (let i = 0; i < 30; i++) { host.advance(1 / 60, [input, input], [true, true]); turned ||= small.player.reaction?.pose === 'spin' }
  assert.ok(big.shove.count === 1 && small.shove.count === 0)
  assert.ok(turned, 'the small one goes once round')
  assert.ok(small.player.speed > 32)
})
