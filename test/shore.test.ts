import assert from 'node:assert/strict'
import test from 'node:test'
import type { Car } from '../src/creatures/flock'
import { Seals, skerryFor } from '../src/creatures/seals'
import { offingFor, Whale } from '../src/creatures/whale'
import { vergeEdge } from '../src/open-verges'
import { terrainFor } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'

const places = racingTracks.map(track => ({ track, land: terrainFor(track) })).map(({ track, land }) => ({ track, land, rocks: skerryFor(track, land, () => true), sea: offingFor(track, land) }))

test('the skerry lies in the water, out of reach of every car', () => {
  const have = places.filter(p => p.rocks)
  assert.ok(have.length >= 4, have.length + ' courses have seals')
  for (const { track, land, rocks } of have) {
    const { x, y, z } = rocks!
    assert.ok(land.height(x, z) < y - .3, track.id + ' has water there')
    for (let d = 0; d < track.length; d += 4) {
      const { position: p, right: r } = track.at(d), across = (x - p.x) * r.x + (z - p.z) * r.z, on = Math.hypot(x - p.x, z - p.z)
      if (on < 60 && Math.abs(on - Math.abs(across)) < .5) assert.ok(Math.abs(across) > vergeEdge(track, d, across > 0 ? 1 : -1) + 3, track.id + ' at ' + d)
    }
  }
})

test('seals look up, slide in when a car comes by, watch it from the water and lie there again after a restart', () => {
  const { rocks } = places.find(p => p.track.id === 'saebol')!, seals = new Seals(rocks!, 'day', 5)
  const start = seals.seals.map(s => [s.x, s.y, s.z, s.doing]), dry = seals.seals.filter(s => !s.swims)
  for (const s of dry) assert.ok(s.y > rocks!.y, 'on the rock')
  const run = () => {
    const c: Car = { x: 0, z: 0, vx: 0, vz: 0, speed: 50, half: 2.2, wide: .95, tall: 1.45, noseX: rocks!.ax, noseZ: rocks!.az }, seen: string[] = []
    let wet = 0
    for (let t = 0; t < 9; t += 1 / 60) {
      const d = -200 + 50 * t
      c.x = rocks!.x + rocks!.nx * 27 + rocks!.ax * d
      c.z = rocks!.z + rocks!.nz * 27 + rocks!.az * d
      seals.step(1 / 60, [c])
      if (t < 1.4) assert.ok(dry.every(s => s.doing === 'bask'), 'they lie there until it is near')
      wet = Math.max(wet, dry.filter(s => s.doing === 'under' || s.doing === 'bob').length)
      for (const s of seals.seals) if (s.doing === 'bob') assert.ok(Math.abs(s.y - rocks!.y) < 1.6)
      if (Math.abs(d) < 1) seen.push(...seals.seals.map(s => s.doing))
    }
    assert.equal(wet, dry.length, 'everybody is in the water')
    assert.ok(seen.includes('slide') || seen.includes('under'), 'and goes in while the car is there')
    return seals.seals.map(s => [s.x, s.z, s.doing])
  }
  const first = run()
  seals.reset()
  assert.deepEqual(seals.seals.map(s => [s.x, s.y, s.z, s.doing]), start)
  assert.deepEqual(run(), first, 'the same again')
  seals.dispose()
})

test('the whale comes up in deep water in front of a driver, and again after a while', () => {
  const have = places.filter(p => p.sea)
  assert.ok(have.length >= 2, have.length + ' courses look out to sea')
  for (const { track, land, sea } of have) {
    for (let l = -34; l <= 34; l += 17) assert.ok(land.height(sea!.x + l, sea!.z) < -.6, track.id)
    const whale = new Whale(sea!, 'day', track.seed), body = whale.root.children[0]
    let up = 0, was = false
    for (let t = 0; t < 40; t += 1 / 30) { whale.step(1 / 30); if (body.visible && !was) up++; was = body.visible }
    assert.ok(up >= 3, up + ' times')
    whale.reset()
    assert.equal(body.visible, false)
    whale.dispose()
  }
})
