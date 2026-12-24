import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

type Difficulty = Race['difficulty']

// A small child holds the gas and never steers. Without help the car then runs
// wide in every bend, and the ground out there decides his race: it slows him,
// it does not stop him, and it never slows whoever chose the heath himself.

const dt = 1 / 120
const gas: Drive = { steer: 0, throttle: 1, brake: 0, boost: true, handbrake: false, clutch: 0, shiftUp: false, shiftDown: false, reset: false }
const start = (id: string, level: Difficulty, assisted = false, car = cars.find(c => c.id === 'cx30')!) => {
  const race = new Race(racingTracks.find(t => t.id === id)!, car, { ...makeTune(car), kit: 'street' }, false, level, 0, assisted)
  race.countdown = 0
  race.seedGrid(624)
  race.items.setSeed(624)
  return race
}

test('nobody crawls along the fence of a long bend, and the harder field pays more there', () => {
  const slowest = (['rookie', 'club'] as const).map(level => {
    const race = start('airport', level), p = race.player
    let least = Infinity
    while (p.distance < 2100 && race.time < 90) {
      race.step(dt, gas)
      if (p.distance > 1500) least = Math.min(least, p.speed * 3.6)
    }
    assert.ok(p.distance >= 2100, level)
    return least
  })
  assert.ok(slowest[0] > 80, 'Rookie: ' + slowest[0].toFixed())
  assert.ok(slowest[1] > 55, 'Club: ' + slowest[1].toFixed())
  assert.ok(slowest[0] > slowest[1])
})

test('the ground asks more the harder a bend throws him out, and nothing of whoever chose the heath', () => {
  const ground = (level: Difficulty, assisted = false) => {
    const race = start('hals', level, assisted), p = race.player   // a circuit whose ground is neither softened nor firmed
    Object.assign(p, { speed: 50, lateral: p.limit + 1 })
    return race as unknown as { plough(bend: number, field: number, inside: boolean): number, heath: { away: number } }
  }
  const club = ground('club'), wide = -.006, straight = 0, cut = .006
  assert.ok(club.plough(straight, 0, false) < .2, 'the straight')
  assert.ok(club.plough(wide, 0, false) > .7, 'wide in a bend')
  assert.equal(club.plough(cut, 0, false), 1, 'the inside of a bend is never a short cut')
  assert.equal(club.plough(wide, 1, false), club.plough(wide, 0, false), 'he slid out into the heath')
  assert.equal(club.plough(straight, 1, false), 0)
  club.heath.away = 1
  assert.equal(club.plough(wide, 1, false), 0, 'he wanted to be there')
  assert.equal(ground('rookie').plough(wide, 0, false), club.plough(wide, 0, false) / 2)
  for (const field of [0, .4, 1]) assert.equal(ground('rookie', true).plough(wide, field, false), 1 - field, 'with help it is as it was')
})

// Whole races on every circuit take minutes: only when asked for.
test('without the wheel: between second and eighth on Rookie, hardly a win on Club, none on Pro', { skip: !process.env.SANDUR_RACE_SWEEP }, () => {
  for (const track of racingTracks) for (const level of ['rookie', 'club', 'pro'] as const) {
    const places = cars.map(car => {
      const race = start(track.id, level, false, car)
      race.countdown = 3
      while (race.player.finished === null && race.time < 600) race.step(dt, gas)
      return race.position
    })
    const mean = places.reduce((sum, place) => sum + place, 0) / places.length, wins = places.filter(place => place === 1).length
    const told = track.id + ' ' + level + ': ' + places.join(' ')
    if (level === 'rookie') assert.ok(mean >= 2 && mean <= 8 && wins <= places.length / 3, told)
    else assert.ok(wins <= (level === 'club' ? places.length / 6 : 0), told)
  }
})
