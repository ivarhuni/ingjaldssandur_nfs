import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Mesh, ShaderMaterial } from 'three'
import { foreshore } from '../src/foreshore'
import { terrainFor } from '../src/terrain-height'
import { rivers, ain } from '../src/terrain-hydrography'
import { tracks } from '../src/tracks'
import { viewpoints } from '../src/viewpoints'
import { strays } from '../src/water/course'
import { makeWorld, updateWorld } from '../src/world'

const coast = tracks.filter(t => t.id.startsWith('saebol'))

for (const track of coast) {
  test(track.name + ' has a continuous intertidal slope and an open river mouth', () => {
    const land = terrainFor(track)
    // Sample the main sand polygon west of the channel at the same WGS84
    // longitudes regardless of where this circuit sets its local origin.
    for (const lon of [-23.708, -23.7038, -23.701, -23.698, -23.696, -23.694]) {
      const x = (lon - track.lon) * 45400
      const tide = land.shoreline(x)
      for (const inland of [0, 14, 32]) {
        assert.ok(Math.abs(land.height(x, tide + inland) - inland * .046) < .08)
      }
    }

    const {points, width} = land.streams[rivers.indexOf(ain)]
    const pin = points[0]
    assert.ok(pin.z < land.shoreline(pin.x) - 10)
    // No ridges poking through the sea on either side of the outlet.
    for (let dx = -19; dx <= 19; dx++) {
      const x = pin.x + dx
      assert.ok(land.height(x, land.shoreline(x) - 10) < 0)
    }
    for (let i = 1; i <= 45; i++) {
      const a = points[i-1], b = points[i]
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) <= 6.01)
      assert.ok(land.height(b.x, b.z) < b.y)
      assert.ok(a.y <= b.y)
    }
    // The original survey joins still fall inside the rounded channel (water/course.ts): width is half of it.
    for (const [lon,lat] of ain.slice(0, 8)) {
      const distance = land.riverDistance((lon - track.lon) * 45400, (track.lat - lat) * 111500)
      assert.ok(distance <= strays * width + .01)
    }
  })

  test(track.name + ' keeps scattered wrack and shingle above the surf and clear of the road', () => {
    const land = terrainFor(track)
    const parts = foreshore(land, 'day')
    let vertices = 0
    for (const part of parts) {
      part.updateMatrixWorld()
      part.traverse(node => {
        if (!(node instanceof Mesh)) return
        const pos = node.geometry.getAttribute('position')
        vertices += pos.count
        for (let i = 0; i < pos.count; i += 13) {
          const x = pos.getX(i) + node.matrixWorld.elements[12]
          const z = pos.getZ(i) + node.matrixWorld.elements[14]
          assert.ok(Number.isFinite(x + pos.getY(i) + z))
          assert.ok(!land.wet(x, z) && !land.inYard(x, z))
          assert.ok(land.distance(x, z) > track.width / 2 + 5)
        }
      })
    }
    assert.ok(vertices > 0)
  })
}

test('the strand, water and river share a pause-safe clock and one noise texture', () => {
  const track = tracks.find(t => t.id === 'saebol')!
  const land = terrainFor(track)
  const world = makeWorld(track)
  const materials = new Set<ShaderMaterial>()
  world.traverse(node => {
    if (node instanceof Mesh && node.material instanceof ShaderMaterial && node.material.uniforms.noiseMap) {
      materials.add(node.material)
    }
  })
  assert.equal(materials.size, 2)
  assert.equal(new Set([...materials].map(m => m.uniforms.noiseMap.value)).size, 1)
  for (const material of materials) assert.equal(material.uniforms.time, land.time)
  updateWorld(world, 1/60)
  for (const dt of [0, -1, NaN, Infinity]) updateWorld(world, dt)
  assert.equal(land.time.value, 1/60)
  updateWorld(world, 5)
  assert.equal(land.time.value, 1/60 + .1)

  const shots = viewpoints(track)
  const shore = shots.find(s => s.name === 'At the waterline')!.position
  const mouth = shots.find(s => s.name === 'Áin meets the sea')!.position
  assert.ok(shore.z - land.shoreline(shore.x) > 6 && shore.z - land.shoreline(shore.x) < 9)
  assert.ok(shore.y > 1.7 && shore.y < 3)
  assert.ok(mouth.z < land.shoreline(mouth.x) && mouth.y > 40)
})
