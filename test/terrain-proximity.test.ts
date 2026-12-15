import assert from 'node:assert/strict'
import test from 'node:test'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const saebol = tracks.find(track => track.id === 'saebol')!

for (const track of [saebol, road624]) {
  test(track.id + ' terrain shares one vertex at each horizontal coordinate', () => {
    const { positions, indices } = terrainFor(track)
    const seen = new Set<number>()
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], z = positions[i + 2]
      seen.add(x * 65536 + z)
    }
    assert.equal(seen.size, positions.length / 3)
    for (let i = 0; i < indices.length; i += 6) {
      const a = indices[i] * 3, b = indices[i + 1] * 3
      const c = indices[i + 2] * 3, d = indices[i + 4] * 3
      assert.equal(positions[a], positions[b])
      assert.equal(positions[c], positions[d])
      assert.equal(positions[a+2], positions[c+2])
      assert.equal(positions[b+2], positions[d+2])
    }
  })
}

test('Sæból road and water queries agree with a full scan inside and beyond the search bins', () => {
  const land = terrainFor(saebol)
  const n = Math.ceil(saebol.length / 4)
  const road = Array.from({ length: n + 1 }, (_, i) => saebol.at(i * saebol.length / n).position)
  const water = land.streams.map(s => s.points)
  function distance(x: number, z: number, paths: { x: number, z: number }[][]) {
    let best = Infinity
    for (const points of paths) for (let i = 1; i < points.length; i++) {
      const a = points[i-1], b = points[i]
      const dx = b.x - a.x, dz = b.z - a.z
      const u = x - a.x, v = z - a.z
      const t = Math.min(1, Math.max(0, (u * dx + v * dz) * (1 / (dx * dx + dz * dz))))
      best = Math.min(best, (u - t * dx) ** 2 + (v - t * dz) ** 2)
    }
    return Math.sqrt(best)
  }
  for (let i = 0; i < 180; i++) {
    const { position, right } = saebol.at(i * saebol.length / 180)
    const offset = [0, 23.5, -65, 138, -1200][i % 5]
    const { x, z } = position.addScaledVector(right, offset)
    const route = distance(x, z, [road])
    const river = distance(x, z, water)
    assert.equal(land.distance(x, z), route)
    assert.equal(land.riverDistance(x, z), river)
    assert.equal(Math.min(64, land.nearbyRoad(x, z)), Math.min(64, route))
    assert.equal(Math.min(45, land.nearbyRiver(x, z)), Math.min(45, river))
  }
})
