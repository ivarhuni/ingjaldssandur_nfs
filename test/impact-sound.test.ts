import assert from 'node:assert/strict'
import test from 'node:test'
import { impacts } from '../src/impact-events'
import { playImpactsThrough } from '../src/impact-sound'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'

type Played = [kind: string, intensity: number, pan: number, distance: number]

function soundtrack() {
  const played: Played[] = []
  return {played, playImpact(kind: string, intensity: number, position: {pan?: number, distance?: number} = {}) {
    played.push([kind, intensity, position.pan ?? 0, position.distance ?? 0])
    return true
  }}
}

test('a bazooka-style hit plays one boom through the soundtrack at the hit, and silent emits stay silent', () => {
  const car = cars[0], track = racingTracks[0]
  const race = new Race(track, car, makeTune(car), false, 'club')
  race.countdown = 0
  const fx = new TrackPowers(track, 'day')
  const audio = soundtrack()
  const unbind = playImpactsThrough(audio)
  try {
    const at = race.player.distance + 18
    const f = track.at(at)
    impacts.listen(f.position.x, f.position.y, f.position.z, 1, 0, 0)
    race.items.events.push(
      {id: 911, kind: 'hit', racer: 3, owner: 0, item: 'bale', reaction: 'flip', distance: at, lateral: 0, age: 0},
      {id: 912, kind: 'hit', racer: 0, owner: 3, item: 'tyre', reaction: 'spin', distance: race.player.distance, lateral: 0, age: 0})
    for (let i = 0; i < 3; i++) fx.update(race, race, true)
    const booms = audio.played.filter(([kind]) => kind === 'boom')
    assert.equal(booms.length, 2)
    for (const [, intensity, pan, distance] of booms) {
      assert.ok(Math.abs(intensity - .85) < 1e-9)
      assert.ok(Math.abs(pan) <= 1 && Number.isFinite(distance))
    }
    assert.ok(booms[0][3] < 5, 'the boom is placed at the hit, near this listener: ' + booms[0][3])
    // The own reaction shake and the punch-only kick are picture only.
    assert.ok(audio.played.every(([kind]) => kind === 'boom'))
  } finally { unbind() }
  assert.equal(impacts.sound, undefined)
  impacts.emit({kind: 'boom', intensity: 1})
  assert.equal(audio.played.filter(([kind]) => kind === 'boom').length, 2)
})

test('what was hit travels with the event, so steel, hay and water each get their own recipe', () => {
  const heard: (string | undefined)[] = []
  const unbind = playImpactsThrough({playImpact: (_kind, _intensity, position) => { heard.push(position?.material); return true }})
  try {
    for (const cause of ['car', 'fence', 'break', 'steel', 'bale', 'tyre', 'water', 'snow', undefined] as const)
      impacts.emit({kind: 'crash', intensity: .7, cause})
  } finally { unbind() }
  // Something broken is a fence, and a solid wall keeps the plain crash.
  assert.deepEqual(heard, ['car', 'fence', 'fence', 'steel', 'hay', 'tyre', 'water', 'snow', undefined])
})
