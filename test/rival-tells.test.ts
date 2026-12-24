import assert from 'node:assert/strict'
import test from 'node:test'
import { races, type RaceRow } from '../scripts/race-log'
import { cars, makeTune } from '../src/cars'
import { Cup, cupLaps, defaultCup } from '../src/cup'
import { drivers } from '../src/driver-roster'
import { Race } from '../src/race'
import { parts } from '../src/race-cast'
import { callOf, hornBeat } from '../src/rival-calls'
import type { MindEvent, RivalMinds } from '../src/rival-minds'
import { twice } from '../src/rival-signs'
import { recipes } from '../src/scene-foley'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

const pedal: Drive = { throttle: 1, steer: 0, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false }
const course = (id: string) => racingTracks.find(t => t.id === id)!
const start = (id: string, seed: number) => {
  const race = new Race(course(id), cars[0], makeTune(cars[0]), false, 'rookie', 0, true, undefined, undefined, false, undefined, 'aron')
  race.items.setSeed(seed)
  race.seedGrid(seed)
  return race
}

test('the face stays until the longest horn is over, and its waves never run backwards', () => {
  for (const { id } of drivers) {
    const { ms, frames } = hornBeat(parts[id].horn.blasts)
    assert.ok(ms >= 1500 && ms < 2000, id + ' ' + ms)
    // A browser throws at keyframes out of order, and the race stops with it.
    for (let i = 1; i < frames.length; i++) assert.ok(frames[i].offset >= frames[i - 1].offset && frames[i].offset <= 1, id + ' frame ' + i)
    assert.equal(frames.filter(f => f.opacity === 1).length, 2 * parts[id].horn.blasts.length)
  }
})

test('whoever closes the door shows it for more than half a second first', () => {
  const race = start('brekka', 624), minds = race.minds!, shown = new Map<number, number>(), was = new Map<number, number>()
  let doors = 0, flicks = 0
  while (race.time < 120 && race.player.finished === null) {
    race.step(1 / 120, pedal)
    for (const { slot } of minds.minds) {
      const mind = minds.of(slot)!, before = was.get(slot) ?? 0
      if (mind.covering > 0 && before <= 0) { doors++; assert.ok(shown.get(slot)! > .55, parts && mind.sheet.id + ' gave ' + shown.get(slot)) }
      if (mind.flick) { flicks++; assert.ok(race.racers[slot].brake || race.racers[slot].heath || race.racers[slot].finished !== null, 'the brake lamps are on') }
      shown.set(slot, mind.turning && mind.covering <= 0 ? (shown.get(slot) ?? 0) + 1 / 120 : mind.turning ? shown.get(slot)! : 0)
      was.set(slot, mind.covering)
    }
  }
  assert.ok(doors > 5 && flicks > 60, doors + ' doors')
})

test('a race has its plays: two who fight it out, a grandfather who waves, half the field on either side of a fork', async () => {
  const rows = await races({ tracks: racingTracks.map(t => t.id), hands: ['pedal'], seeds: [624], options: {} }, 4)
  const share = (kind: string) => rows.filter(r => Object.values(r.did).some(d => d[kind])).length / rows.length
  assert.ok(share('quarrel') >= .8, 'quarrels in ' + share('quarrel'))
  assert.ok(share('wave') >= .8, 'waves in ' + share('wave'))
  const forks = rows.filter((r): r is RaceRow & { quick: number } => r.quick !== undefined), quick = forks.reduce((n, r) => n + r.quick, 0) / forks.length
  assert.ok(quick > .4 && quick < .6, 'the quick side for ' + quick)
})

test('a call goes to the one it is meant for, on the side it comes from', () => {
  const race = start('brekka', 3), minds = race.minds!, slot = minds.minds.find(m => m.sheet.id === 'halli')?.slot ?? 3
  const me = race.racers[0], him = race.racers[slot]
  me.distance = 900; me.lateral = 0
  him.distance = 880; him.lateral = 3
  const e = (kind: MindEvent['kind'], on = 0): MindEvent => ({ id: 1, kind, racer: slot, on, time: 0 })
  const call = callOf(e('tow'), race, minds, 0)!
  assert.deepEqual([call.who, call.why, call.edge, call.horn], [minds.of(slot)!.sheet.id, 'tow', 'back-right', false])
  assert.equal(callOf(e('tow', 4), race, minds, 0), undefined, 'somebody else is being towed')
  him.distance = 905; him.lateral = -3
  assert.equal(callOf(e('greet'), race, minds, 0)!.edge, 'left')
  assert.equal(callOf(e('greet', 5), race, minds, 0)!.face, false, 'heard, but not for you')
  him.distance = 1100
  assert.equal(callOf(e('greet'), race, minds, 0), undefined, 'too far away')
  assert.equal(callOf(e('cover'), race, minds, 0), undefined)
})

test('everybody has a horn of his own', () => {
  const said = new Set(drivers.map(({ id }) => { const { horn, blasts, pitch = 1 } = parts[id].horn; return [horn, blasts.map(b => b < .3 ? '.' : '-').join(''), pitch].join(' ') }))
  assert.equal(said.size, drivers.length)
  for (const { id } of drivers) assert.ok(recipes[`call-${id}`], id)
  assert.deepEqual([-.1, 0, .05, .2, .3, .5].map(t => twice(t, .13, .11)), [false, true, true, false, true, false])
})

test('the leader of a Cup is the one to catch, and a grudge lasts until the next round', () => {
  const cup = new Cup(cars[0], defaultCup(), 'club', false, undefined, undefined, 'aron')
  assert.equal(cup.before, undefined)
  const racers = [cars[0], ...cup.rivals].map((car, i) => ({ car, distance: cup.track.length * cupLaps + 40 - i, finished: 200 + (i === 5 ? -9 : i) as number | null }))
  cup.record({ track: cup.raceTrack, player: racers[0], racers, minds: { cross: 7 } })
  assert.equal(cup.before, undefined, 'not before the next round has begun')
  const saved = Cup.restore(cup.serialize()!)!
  cup.next()
  assert.deepEqual(cup.before, { hare: 5, grudge: 7 })
  assert.deepEqual(saved.before, cup.before)
  // A save from before this has points and people, and nobody is cross.
  const old = JSON.parse(cup.serialize()!)
  delete old.grudges
  assert.deepEqual(Cup.restore(JSON.stringify(old))!.before, { hare: 5, grudge: undefined })

  const race = new Race(cup.raceTrack, cars[0], makeTune(cars[0]), false, 'club', 0, false, cup.rivals, undefined, false, undefined, 'aron')
  race.before = cup.before
  race.seedGrid(11)
  assert.equal(race.minds!.of(5)!.role.name, 'hare')
  const minds = race.minds as RivalMinds
  let told: MindEvent | undefined
  while (race.time < 30 && !told) { race.step(1 / 120, pedal); told = minds.events.find(e => e.kind === 'grudge' && e.racer === 7 && e.on === 0) }
  assert.ok(told || !minds.of(7)!.sheet.temper, 'he comes for his due')
})
