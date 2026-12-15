import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3 } from 'three'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { makeWorld } from '../src/world'

// Exercise both terrain tessellations. Three computes the reference on the
// entire index buffer so section seams receive all neighbouring face normals.
for (const track of [tracks.find(t => t.id === 'hals')!, road624]) {
  test(track.id + ' terrain preserves Three.js normals and section culling bounds', () => {
    const land = terrainFor(track)
    const reference = new BufferGeometry()
    reference.setAttribute('position', new BufferAttribute(land.positions, 3))
    reference.setIndex(new BufferAttribute(land.indices, 1))
    reference.computeVertexNormals()
    const expected = reference.getAttribute('normal').array

    const world = makeWorld(track, 'day')
    const first = world.children[0] as Mesh
    const normal = first.geometry.getAttribute('normal')
    const bytes = (a: ArrayBufferView) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
    assert.ok(bytes(normal.array).equals(bytes(expected)), 'normal buffer differs from Three.js')
    const p = new Vector3()
    for (const [i, section] of land.sections.entries()) {
      const tile = world.children[i] as Mesh
      assert.equal(tile.geometry.getAttribute('position').array, land.positions)
      assert.equal(tile.geometry.getAttribute('relief').array, land.terrain)
      assert.equal(tile.geometry.getAttribute('normal'), normal)
      assert.equal(tile.geometry.index!.array, section)
      const bounds = new Box3()
      for (const index of section) bounds.expandByPoint(p.fromArray(land.positions, index * 3))
      assert.deepEqual(tile.geometry.boundingSphere, bounds.getBoundingSphere(new Sphere()))
    }

    // Lighting changes can reuse CPU data. Each render still owns its
    // geometry, upload state, material and mutable culling sphere.
    const next = makeWorld(track, 'sunset').children[0] as Mesh
    assert.notEqual(next.material, first.material)
    assert.notEqual(next.geometry, first.geometry)
    assert.notEqual(next.geometry.boundingSphere, first.geometry.boundingSphere)
    assert.deepEqual(next.geometry.boundingSphere, first.geometry.boundingSphere)
    assert.notEqual(next.geometry.getAttribute('normal'), normal)
    assert.equal(next.geometry.getAttribute('normal').array, normal.array)
  })
}
