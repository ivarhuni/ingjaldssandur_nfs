import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeScenery } from '../src/scenery'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

test('Háls keeps the road and shoulders clear along both far legs', () => {
  const track = tracks.find(t => t.id === 'hals')!
  const land = terrainFor(track)
  for (let d = 0; d < track.length; d += 4) {
    const { position, right } = track.at(d)
    for (const side of [-1, 0, 1]) {
      const offset = side * track.width / 2
      const height = land.height(position.x + offset * right.x, position.z + offset * right.z)
      assert.ok(height < position.y - .01, 'terrain through road at ' + d)
    }
  }
  // The northern leg looks out over the bay. The old land mesh stopped
  // hundreds of metres short of the beach, leaving a strip of sky below it.
  let north = Infinity
  for (let i = 2; i < land.positions.length; i += 3) north = Math.min(north, land.positions[i])
  for (let i = 2; i < land.positions.length; i += 3) {
    if (land.positions[i] === north) assert.ok(land.positions[i - 1] < land.water)
  }
  const farms = makeScenery(track,'day')
  assert.ok(farms.getObjectByName('Sæból · church-side house'))
  const church = farms.getObjectByName('Sæbólskirkja · concrete and glazing')
  assert.ok(church instanceof T.Mesh)
  const distant = farms.getObjectByName('Distant ' + church.name)
  assert.ok(distant instanceof T.Mesh)
  assert.equal(distant.geometry,church.geometry)
  assert.equal(distant.material,church.material)
})
