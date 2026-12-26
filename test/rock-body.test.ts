import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { EarthField } from '../src/earth-field'
import { large, rockPhysics, Rocks } from '../src/rock-body'
import type { EarthSite } from '../src/earth-site'

function place() {
  const field = new EarthField({ long: 24, wide: 24, cell: .1, x: 100, z: 200, fx: 1, fz: 0, ground: x => 5 + .05 * (x - 100) })
  let poured = 0
  const site = { field, height: (x: number, z: number) => field.height(x, z), dust() {}, grit() {}, fall: { burst() {}, pour(_x: number, _y: number, _z: number, _a: number, _b: number, _c: number, volume: number) { poured += volume } } } as unknown as EarthSite
  return { site, poured: () => poured }
}
const run = (rocks: Rocks, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 60) rocks.update(1 / 60) }

test('three blows and a boulder goes apart, its pieces come to rest on the ground, and nothing is lost', async () => {
  await rockPhysics()
  const { site, poured } = place(), rocks = new Rocks(site, new T.Group()), p = rocks.add({ wide: 1.5, deep: 1.3, tall: 1.2, seed: 3 }, 112, 212), whole = p.volume
  rocks.update(1 / 60)
  const top = rocks.top(112, 212)
  assert.ok(top > site.height(112, 212) + .8, 'it can be felt from above ' + (top - site.height(112, 212)).toFixed(2))
  const at = new T.Vector3(112, top, 212)
  let blows = 0, broke = false
  while (!broke && blows < 30) { broke = !!rocks.strike(at)?.broke; blows++; run(rocks, .1) }
  assert.equal(blows, 3)
  assert.ok(rocks.pieces.length > 1 && rocks.pieces.length < 9, 'pieces ' + rocks.pieces.length)
  run(rocks, 5)
  for (const q of rocks.pieces) {
    assert.ok(q.v.length() < .4, 'at rest ' + q.v.length().toFixed(2))
    assert.ok(q.at.y > site.height(q.at.x, q.at.z) - .5 && q.at.y < site.height(q.at.x, q.at.z) + 2.2, 'on the ground')
  }
  // This one is as big as a car: its pieces want the hammer once more. Then each goes into a bucket, and none of the stone is gone.
  for (let n = 0; n < 40; n++) { const q = rocks.pieces.find(p => p.tough); if (!q) break; rocks.strike(at.copy(q.at), 1, 2) }
  run(rocks, 6)
  assert.ok(rocks.pieces.every(q => !q.tough && q.volume < large + .1), 'too large: ' + rocks.pieces.map(q => q.volume.toFixed(2)).join(' '))
  assert.ok(Math.abs(rocks.pieces.reduce((a, q) => a + q.volume, 0) - whole) < 1e-6)
  const last = rocks.pieces[0], litres = last.volume
  rocks.crush(last)
  assert.ok(Math.abs(poured() - litres) < 1e-9)
  // The bucket takes one and lets it go again.
  const bucket = new T.Group(), next = rocks.pieces[1]
  bucket.position.copy(next.at); bucket.updateMatrixWorld()
  assert.ok(rocks.grab(bucket, next.at, 1.2, 1.2, [new T.Vector3()]) > 0)
  bucket.position.y += 3
  run(rocks, .5)
  assert.ok(Math.abs(next.at.y - bucket.position.y) < .05)
  rocks.release(bucket)
  run(rocks, 3)
  assert.ok(next.at.y < bucket.position.y - 1.5)
  // The quickest of six tenths of a second, in the processor's own time: the clock on the wall counts the Mac's other work too.
  let ms = Infinity
  for (let i = 0; i < 6; i++) { const t = process.cpuUsage(); run(rocks, .1); const used = process.cpuUsage(t); ms = Math.min(ms, (used.user + used.system) / 6000) }
  assert.ok(ms < 12, 'a frame costs ' + ms.toFixed(2))
  rocks.dispose()
})
