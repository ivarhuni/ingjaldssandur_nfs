import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars as garage } from '../src/cars'
import type { Race } from '../src/race'
import { Finale } from '../src/show/finale'
import { ShowArt } from '../src/show/show-art'
import { skyDirection } from '../src/sky'
import { racingTracks } from '../src/tracks'
import type { VehicleModel } from '../src/types'

const ringed = racingTracks.find(t => t.id === 'brekka')!
type Fake = { distance: number, lateral: number, speed: number, finished: number | null, car: { id: string }, halfLength: number, [k: string]: unknown }
const fake = (track = ringed, n = 6) => {
  const racers: Fake[] = Array.from({ length: n }, (_, i) => ({ distance: 900 - i * 30, lateral: 0, speed: 50, sideSpeed: 0, finished: null, car: garage.find(c => c.id === 'cx30')!, halfLength: 2.23, halfWidth: .9 }))
  const race = { track, racers, player: racers[0], items: { events: [] as unknown[] }, time: 60, countdown: 0, position: 1 }
  return { race: race as unknown as Race, racers, events: race.items.events, run(seconds: number) { race.time += seconds; for (const r of racers) r.distance += r.speed * seconds } }
}
test('the photograph of the line stands still with the winner on it, and shows who was second', () => {
  const track = ringed, goal = track.length * track.laps, sun = skyDirection(track, 'day')
  for (const gap of [1.8, -1.8]) {
    const it = fake(track, 12)
    it.racers.forEach((r, i) => { r.distance = goal + .3 - i * 14; r.lateral = i % 2 ? 2 : -2 })
    it.racers[1].distance = it.racers[0].distance - gap
    it.racers[0].finished = 100
    if (gap < 0) it.racers[1].finished = 99.96
    const before = JSON.stringify(it.racers.map(r => [r.distance, r.lateral, r.speed])), art = new ShowArt(track, 'day', false)
    const cars = it.racers.map(() => ({ root: new T.Group(), axles: { rear: 1.3, radius: .33 }, lamps: { halfWidth: .8, emission: new T.Vector4(0, 1, 0, 0) } }) as unknown as VehicleModel)
    const show = new Finale({ race: it.race, own: [0], height: () => 0, sun, art }), cam = new T.PerspectiveCamera(50, 1.6)
    assert.deepEqual(show.tight, gap > 0 ? [0, 1] : [1, 0])
    let snaps = 0, still = 0, marked = 0
    while (show.scene === 'line') {
      show.step(1 / 60)
      if (show.scene !== 'line') break
      show.state.racers.forEach((r, i) => { const f = track.at(r.distance); cars[i].root.position.copy(f.position).addScaledVector(f.right, r.lateral) })
      show.pose(cars)
      show.aim(cam, 1 / 60)
      if (show.cues.includes('snap')) {
        snaps++
        const first = show.state.racers[show.tight![0]]
        assert.ok(Math.abs(first.distance + first.halfLength - goal) < .05, 'the winner\'s nose is on the line')
      }
      if (show.rate === 0) still += 1 / 60
      if (show.marks.length === 2) {
        marked++
        const [a, b] = show.marks
        assert.deepEqual([a.place, b.place], [1, 2])
      }
    }
    assert.equal(snaps, 1)
    assert.ok(still > .5 && still < .75, String(still))
    assert.ok(marked > 40)
    assert.equal(show.marks.length, 0)
    assert.equal(JSON.stringify(it.racers.map(r => [r.distance, r.lateral, r.speed])), before)
    art.reset()
  }
})
