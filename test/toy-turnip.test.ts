import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { withOpenSides } from '../src/open-track'
import { extraRoom, vergeEdge } from '../src/open-verges'
import type { SceneState } from '../src/replay'
import { roughPlan } from '../src/rough-plan'
import { HeathToys } from '../src/toy-heath'
import { deliverToys, toyModel } from '../src/toy-models'
import { turnipSpot } from '../src/toy-turnip'
import { racingTracks } from '../src/tracks'

test('a golden turnip grows on every course, on open ground, clear of everything else', () => {
  let some = 0
  for (const t of racingTracks) {
    const track = withOpenSides(t, true), plan = roughPlan(track, false), spot = turnipSpot(track, plan)
    if (!spot) continue
    some++
    const side = spot.x < 0 ? -1 : 1
    assert.ok(extraRoom(track, spot.s, side) >= 7, t.id)
    assert.ok(Math.abs(spot.x) < vergeEdge(track, spot.s, side) - 1, t.id + ' lies where a car can go')
    // It stands there in the snow too, where some things are wider.
    for (const season of [false, true]) for (const o of roughPlan(track, season).toys) if (o.kind !== 'post') {
      const along = Math.abs(o.s - spot.s), gap = Math.hypot(Math.max(0, Math.min(along, track.length - along) - o.length / 2), Math.max(0, Math.abs(o.x - spot.x) - o.width / 2))
      assert.ok(gap >= (season ? 1.5 : 3), t.id + ' ' + o.kind)
    }
  }
  assert.equal(some, racingTracks.length)
})

test('whoever drives over it pulls it up once, and it stands again after a restart', () => {
  const bytes = readFileSync(new URL('../public/toys/heath.toys', import.meta.url))
  deliverToys(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  assert.ok(toyModel('turnip'))
  const track = withOpenSides(racingTracks.find(t => t.id === 'brekka')!, true), heath = new HeathToys(track, 'day', false), turnip = heath.turnip!
  const root = { position: { x: turnip.x, y: turnip.y, z: turnip.z + 40 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, visible: true }
  const race = { time: 0, racers: [{ distance: 0, lateral: 0, speed: 30, yaw: 0, car: { id: 'cx30' } }] } as unknown as SceneState
  const told: number[] = []
  turnip.found = seat => told.push(seat)
  const drive = (frames: number) => { for (let i = 0; i < frames; i++) { root.position.z -= .5; heath.update(1 / 60, race, [{ root }] as never, undefined, 1) } }
  drive(40)
  assert.deepEqual(told, [])
  drive(400)
  assert.deepEqual(told, [0])
  assert.equal(turnip.seat, 0)
  heath.reset()
  assert.equal(turnip.seat, -1)
  root.position.z = turnip.z + 20
  drive(60)
  assert.deepEqual(told, [0, 0])
})
