import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Thermal, type Party } from '../src/creatures/fowl'
import { Pack } from '../src/creatures/pack'
import { birdsAway, birdsHigh, roostsOf } from '../src/creatures/roost'
import { BirdRig, wings, type Fowl } from '../src/creatures/wing'
import { terrainFor } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'

test('the birds of every course are four at most, far from the road and high over the ground, on every lap', () => {
  for (const track of racingTracks) {
    const land = terrainFor(track), parties = roostsOf(track, land, (x, z) => land.height(x, z))
    assert.ok(parties.reduce((n, p) => n + p.birds.length, 0) <= 4, track.id)
    for (const p of parties) for (let t = 0; t < 240; t += .1) {
      p.step(.1)
      if (Math.round(t * 10) % 20) continue
      for (const b of p.birds) {
        assert.ok(land.distance(b.x, b.z) - track.width / 2 > 150, track.id + ' ' + p.kind + ' ' + land.distance(b.x, b.z).toFixed(0) + ' m')
        assert.ok(b.y - land.height(p.x, p.z) > 30, track.id + ' ' + p.kind)
      }
    }
  }
  assert.ok(birdsAway > 150 && birdsHigh > 30)
})

test('a pair of birds rewinds with the race', () => {
  const p: Party = new Thermal(() => 0, 'raven', 0, 0, 20, 15, 2, 8), run = () => {
    for (let t = 0; t < 8; t += 1 / 60) p.step(1 / 60)
    return p.birds.flatMap(b => [b.x, b.y, b.z])
  }
  const first = run()
  p.reset()
  assert.deepEqual(run(), first)
  assert.ok(first.every(Number.isFinite))
})

test('the wings of every bird beat up and down and its feet stand on the ground', () => {
  for (const kind of Object.keys(wings) as Fowl[]) {
    const bytes = readFileSync(new URL('../public/animals/' + kind + '.beast', import.meta.url)), pack = new Pack(kind, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
    const rig = new BirdRig(pack, wings[kind]), into = new Float32Array(rig.count * 12), [b] = new Thermal(() => 0, 'raven', 0, 0, 20, 15, 1, 8).birds
    let low = Infinity, high = -Infinity
    Object.assign(b, { wing: 1, flap: 1, roll: 0, pitch: 0 })
    for (let i = 0; i < 240; i++) { rig.write(b, 1 / 120, () => 0, into, 0); const y = rig.joinAt('tipL')[1] - rig.joinAt('body')[1]; low = Math.min(low, y); high = Math.max(high, y) }
    assert.ok(high > .02 && low < -.02, kind + ' ' + low.toFixed(3) + ' to ' + high.toFixed(3))
    b.sit(0, 0, 0, 0, 0)
    rig.write(b, 1 / 60, () => 0, into, 0)
    for (const foot of ['footL', 'footR']) assert.ok(Math.abs(rig.joinAt(foot)[1]) < .03, kind)
    assert.ok(into.every(Number.isFinite))
  }
})
