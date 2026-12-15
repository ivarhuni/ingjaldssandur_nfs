import { strict as assert } from 'node:assert'
import test from 'node:test'
import { InstancedMesh, LOD, Matrix4, PerspectiveCamera } from 'three'
import { riverbank } from '../src/riverbank'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

test('Áin detail follows the banks without crossing farmyards or the road', () => {
  const track = tracks.find(t => t.id === 'villingadalur')!
  const land = terrainFor(track)
  const bank = riverbank(track,'sunset')
  bank.updateMatrixWorld()
  const matrix = new Matrix4()
  let calls = 0, triangles = 0, objects = 0, contacts = 0
  bank.traverse(node => {
    if (!(node instanceof InstancedMesh)) return
    calls++
    const geometry = node.geometry
    triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3 * node.count
    if (node.material.transparent) {
      contacts += node.count
      return
    }
    objects += node.count
    for (let i = 0; i < node.count; i++) {
      node.getMatrixAt(i,matrix)
      matrix.premultiply(node.matrixWorld)
      const [x,y,z] = matrix.elements.slice(12,15)
      assert.ok(Math.abs(y - land.height(x,z)) < .001)
      assert.ok(!land.inYard(x,z) && land.distance(x,z) > track.width / 2 + 6)
      assert.ok(land.riverDistance(x,z) < 24)
      if (node.name.endsWith('sedge')) assert.ok(!land.wet(x,z))
    }
  })
  assert.ok(objects > 0)
  assert.equal(contacts,objects)
  assert.ok(calls <= 3 && triangles < 36_000)
  const lod = bank.children[0]
  assert.ok(lod instanceof LOD)
  const camera = new PerspectiveCamera()
  camera.position.set(650,15,0)
  camera.updateMatrixWorld()
  lod.update(camera)
  assert.equal(lod.getCurrentLevel(),1)
  assert.equal(riverbank(tracks.find(t => t.id === 'hraun')!, 'day').children.length,0)
})
