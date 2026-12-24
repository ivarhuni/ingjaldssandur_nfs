import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boulder, part, shardRoom } from '../src/rock-shape'

test('a boulder is pieces that fill it and fit each other', () => {
  // The processor's own time: how busy the machine is with other things says nothing about a boulder.
  const t = process.cpuUsage(), b = boulder({ wide: 1.6, deep: 1.35, tall: 1.3, seed: 4 }), ms = process.cpuUsage(t).user / 1000
  assert.ok(b.shards.length >= 10 && b.shards.length <= shardRoom, 'pieces ' + b.shards.length)
  const solid = 4 / 3 * Math.PI * 1.6 * 1.35 * 1.3
  assert.ok(b.volume > solid * .5 && b.volume < solid * 1.2, `${b.volume.toFixed(2)} of ${solid.toFixed(2)}`)
  assert.ok(b.shards.every(s => s.radius < 1.3 && s.hull.length >= 12))
  const triangles = b.geometry.index!.count / 3
  assert.ok(triangles > 6000 && triangles < 60000, 'triangles ' + triangles)
  assert.ok(ms < 1400, 'built in ' + ms.toFixed(0) + ' ms')
  // No normal is lost and every side looks out of its piece, on the whole.
  const p = b.geometry.attributes.position, n = b.geometry.attributes.normal, rock = b.geometry.attributes.rock
  let out = 0
  for (let i = 0; i < p.count; i++) { const s = b.shards[rock.getX(i)].at; if ((p.getX(i) - s.x) * n.getX(i) + (p.getY(i) - s.y) * n.getY(i) + (p.getZ(i) - s.z) * n.getZ(i) > 0) out++ }
  assert.ok(out / p.count > .97, 'faces out ' + (out / p.count).toFixed(3))
  console.log(JSON.stringify({ pieces: b.shards.length, triangles, ms: Math.round(ms), volumes: b.shards.map(s => +s.volume.toFixed(2)) }))
})
test('it parts into neighbours, and nothing is lost', () => {
  const b = boulder({ wide: 1.6, deep: 1.35, tall: 1.3, seed: 9 }), all = b.shards.map((_, i) => i), groups = part(b.shards, all, 3, b.shards[0].at)
  assert.equal(groups.length, 3)
  assert.deepEqual(groups.flat().sort((a, c) => a - c), all)
})
