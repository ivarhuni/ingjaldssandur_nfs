import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Uniform } from 'three'
import { road624 } from '../src/road-624'
import { roadStations, roadSurface } from '../src/road-surface'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const brekka = tracks.find(t => t.id === 'brekka')!

test('the Brekka road skirts open at the same places as a full river search', () => {
  const land = terrainFor(brekka)
  const { geometry, material } = roadSurface(brekka, new Uniform(0), 'aurora')
  const { position } = geometry.attributes
  const { segments } = roadStations(brekka)
  const columns = position.count / (segments + 1)
  let openings = 0
  for (let i = 0; i <= segments; ++i) {
    const { position: p, right } = brekka.at(brekka.length * i / segments)
    for (const side of [-1, 1]) {
      const x = side * (brekka.width / 2 + 2)
      const open = land.riverDistance(p.x + x * right.x, p.z + x * right.z) < 9.3
      if (open) ++openings
      const index = i * columns + (side < 0 ? 0 : columns - 1)
      assert.equal(position.getY(index), Math.fround(p.y - (open ? .54 : 2.5)))
    }
  }
  assert.ok(openings > 0 && openings < 2 * (segments + 1))
  geometry.dispose()
  material.map?.dispose()
  material.dispose()
})

test('packed road normals match Three on a circuit, the gravel shoulders and the bridge', () => {
  for (const track of [brekka, road624]) {
    const { geometry, material } = roadSurface(track, new Uniform(0), 'aurora')
    const packed = geometry.getAttribute('normal')
    geometry.deleteAttribute('normal')
    geometry.computeVertexNormals()
    assert.deepEqual(packed.array, geometry.getAttribute('normal').array, track.id)
    geometry.dispose()
    material.map?.dispose()
    material.dispose()
  }
})

test('grain is deterministic across scenes and survives disposal of the previous road', () => {
  const first = roadSurface(road624, new Uniform(0), 'aurora')
  const original = first.material.map
  assert.ok(original instanceof DataTexture)
  const pixels = original.image.data
  original.dispose()
  first.material.dispose()
  first.geometry.dispose()

  const next = roadSurface(road624, new Uniform(3), 'day')
  const map = next.material.map
  assert.ok(map instanceof DataTexture)
  assert.notEqual(map, original)
  assert.notEqual(map.image.data.buffer, pixels.buffer)
  assert.deepEqual(map.image.data, pixels)
  map.dispose()
  next.material.dispose()
  next.geometry.dispose()
})
