import assert from 'node:assert/strict'
import test from 'node:test'
import { engineSpec } from '../src/audio'
import { cars, makeTune } from '../src/cars'
import { playImpactsThrough } from '../src/impact-sound'
import { impacts } from '../src/impact-events'
import { itemBuckets, deckFor, drawItem, type DrawSeat, type ItemLane } from '../src/item-core'
import { Race } from '../src/race'
import { RaceFoley } from '../src/racing-foley'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

// What a beginner hears in a race: what he does and what hits him, and little
// else. No sound glides, nobody calls, and what goes off far away stays there.

const track = racingTracks.find(t => t.id === 'brekka')!, car = cars.find(c => c.id === 'cx30')!, dt = 1 / 120
const gas: Drive = {steer: 0, throttle: 1, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false}

function race(seed: number) {
  const race = new Race(track, car, makeTune(car), false, 'rookie', 0, true)
  race.seedGrid(seed)
  return race
}

test('a minute of a Rookie race: at most twelve blasts within hearing, and no tone that glides', () => {
  const live = race(624), out = {} as AudioNode, notes: [from: number, length: number, to: number][] = [], cues: string[] = []
  let booms = 0
  const bed = {cancelAndHoldAtTime() {}, setTargetAtTime() {}} as unknown as AudioParam
  const foley = new RaceFoley({
    valley: {play(_to, _t, clip) { cues.push(clip) }},
    drive: {play(_to, _t, clip) { cues.push(clip) }, hold: () => ({level() {}, pitch() {}, stop() {}})},
    glass: {} as PeriodicWave, reed: {} as PeriodicWave, hits: {play() {}}, duck() {}, duckMusic() {}, burst() {},
    note(_to: AudioNode, _t: number, _voice: unknown, from: number, length: number, _level: number, _pan = 0, _attack = 0, to = from) { notes.push([from, length, to]) },
  }, out, live, true, false, false, bed, engineSpec(car.id), () => {})
  const powers = new TrackPowers(track, 'day'), stop = playImpactsThrough({playImpact: () => { booms++; return true }})
  try {
    powers.update(live, live, true, true)
    for (let i = 0; live.time < 60 && i < 120 * 70; i++) {
      // He holds the gas and the nitro now and then, and throws what he has.
      live.step(dt, {...gas, boost: i % 900 < 240, item: i % 300 === 0, handbrake: Math.abs(live.tricks?.until ?? 9) < .05})
      if (i % 2) continue
      const {position, right} = track.at(live.player.distance - 7)
      impacts.listen(position.x, position.y + 2.6, position.z, right.x, right.y, right.z)
      powers.update(live, live, true)
      foley.update(i * dt, 1 / 60)
    }
  } finally {
    stop()
    impacts.reset()
  }
  assert.ok(live.time >= 60)
  const glides = notes.filter(([from, length, to]) => Math.abs(to / from - 1) > .05 && length > .2)
  assert.deepEqual(glides, [])
  assert.ok(booms <= 12, booms + ' blasts in a minute')
  assert.ok(!cues.some(cue => /call|horn|toot|alarm|cheer/.test(cue)), [...new Set(cues)].join())
})

test('the rivals of a beginner throw at somebody at most ten times a minute', () => {
  const live = race(624), aimed = new Set(['bale', 'tyre', 'parcel', 'homing', 'bazooka', 'gatling', 'firework', 'balebomb', 'egg', 'ram', 'waffle', 'crane', 'elf', 'geyser', 'slurry', 'pack', 'mine', 'oil'])
  let seen = 0, thrown = 0
  for (let i = 0; live.time < 240 && i < 120 * 250; i++) {
    live.step(dt, {...gas, item: i % 300 === 0})
    for (const e of live.items.events) if (e.id > seen) {
      seen = e.id
      if (e.kind === 'use' && e.racer !== live.items.playerIndex && aimed.has(e.item ?? '')) thrown++
    }
  }
  assert.ok(live.time > 200)
  assert.ok(thrown > 4, 'they still play: ' + thrown)
  assert.ok(thrown / (live.time / 60) <= 10, (thrown / (live.time / 60)).toFixed(1) + ' a minute')
})

test('two hundred draws on each circuit deal no jumper and no umbrella', () => {
  const lanes: ItemLane[] = ['help', 'mix', 'attack']
  for (const id of ['brekka', 'saebol', 'hals', 'airport']) {
    const deck = deckFor(id)
    for (const bucket of itemBuckets) for (let i = 0; i < 200; i++) {
      const seat: DrawSeat = {deck, bucket, lane: lanes[i % 3], rank: 12, count: 12, behindLeader: 1000, separatedLast: true, fireworkInFlight: false}
      const kind = drawItem(seat, (i + .5) / 200)
      assert.ok(kind !== 'jumper' && kind !== 'umbrella', id + ' ' + bucket)
    }
  }
})
