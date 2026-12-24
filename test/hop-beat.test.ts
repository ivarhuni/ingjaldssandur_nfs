import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { callsHops, hopBeat, tagsHops } from '../src/hop-beat'
import { Race } from '../src/race'
import type { Studio } from '../src/sound-studio'
import { racingTracks } from '../src/tracks'
import { TrickSound } from '../src/trick-sound'
import type { Drive } from '../src/types'

const car = cars[0], dt = 1 / 120
const gas: Drive = {throttle: 1, brake: 0, steer: 0, handbrake: false, boost: false, reset: false, shiftDown: false, shiftUp: false, clutch: 0}
const circuit = (id: string) => racingTracks.find(t => t.id === id)!

// On the lane, a good two seconds before the strip.
function approach(id: string, strip: number, level: 'rookie' | 'club' = 'rookie') {
  const r = new Race(circuit(id), car, makeTune(car), false, level, 1, level === 'rookie')
  const hop = r.padHop!
  Object.assign(r, {countdown: 0, nitro: .25, gear: 4})
  const strips = r.items.gates.filter(g => g.kind === 'pad').filter((_, i) => !(i % 3))
  const gate = strips[strip]
  Object.assign(r.player, {distance: gate.distance - gate.length / 2 - 45 * 2.2, lateral: gate.lateral, speed: 45})
  while (hop.target !== gate) r.step(dt, gas)
  return {r, gate}
}

test('Flugvöllur calls the hop before the big loop and the one after the first ramp: three dots, three knocks, one key', () => {
  for (const strip of [0, 1]) for (const level of ['rookie', 'club'] as const) {
    const {r, gate} = approach('airport', strip, level), sound = new TrickSound()
    const knocks: {hz: number, at: number}[] = []
    const studio = {ctx: {currentTime: 0}, cues: {}, note: (_o: unknown, at: number, wave: string, hz: number) => wave === 'triangle' && knocks.push({hz, at})}
    let now = 0, pressed = 0
    for (let i = 0; i < 500 && !pressed; i++) {
      r.player.lateral = gate.lateral
      r.step(dt, gas)
      const beat = hopBeat(r)!
      studio.ctx.currentTime = r.time
      sound.step(beat, studio as unknown as Studio, true)
      if (beat.phase === 'now' && !now) now = r.time
      if (beat.phase !== 'away' && beat.until <= 0) pressed = r.time
    }
    assert.equal(knocks.length, 3, `strip ${strip}, ${level}`)
    for (const [a, b] of [[0, 1], [1, 2]]) {
      const gap = knocks[b].at - knocks[a].at
      assert.ok(gap > .3 && gap < .75, `${gap.toFixed(2)} s between two knocks`)
    }
    assert.ok(now > 0 && pressed > 0 && pressed - knocks[0].at < 1.9)
    // The press on the fourth beat is the hop, and the sign goes with it.
    for (let i = 0; i < 6; i++) r.step(dt, {...gas, handbrake: true})
    r.player.lateral = gate.lateral
    assert.equal(hopBeat(r)!.phase, 'away')
    let won = false
    for (let i = 0; i < 120; i++) { r.step(dt, gas); won ||= r.padHop!.flash === 1 }
    assert.ok(won, `the hop at ${Math.round(gate.distance)} m counts`)
    assert.equal(knocks.length, 3)
  }
})

test('nothing is asked beside the lane, at the third strip or on a circuit with no such call', () => {
  const beside = approach('airport', 0).r
  beside.player.lateral = 9
  const third = approach('airport', 2).r
  for (const r of [beside, third]) for (let i = 0; i < 240; i++) {
    if (r === beside) r.player.lateral = 9
    r.step(dt, gas)
    assert.equal(hopBeat(r)!.phase, 'away')
    assert.equal(hopBeat(r)!.bars, 0)
  }
  for (const track of racingTracks) assert.equal(callsHops(track), track.id === 'airport')
  assert.equal(hopBeat(approach('hals', 0).r), undefined)
})

test('the small tag is for nobody who starts out, and never beside the great key', () => {
  assert.equal(tagsHops({track: circuit('hals'), difficulty: 'rookie'}), false)
  assert.equal(tagsHops({track: circuit('hals'), difficulty: 'club'}), true)
  assert.equal(tagsHops({track: circuit('airport'), difficulty: 'club'}), false)
})
