import { strict as assert } from 'node:assert'
import test from 'node:test'
import { InstancedMesh, LOD, Matrix4, PerspectiveCamera } from 'three'
import { riverbank, waterline } from '../src/riverbank'
import { terrainFor } from '../src/terrain-height'
import { racingTracks, tracks } from '../src/tracks'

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

test('stones and tufts look for the bank until the ground is dry, also outside a pool', () => {
  // A bank three metres farther out than the old river was wide, and a flat that never rises out of the water.
  const found = waterline(d => .5 * (d - 10.2), 6)
  assert.ok(found !== undefined && Math.abs(found - 10.2) < .3, String(found))
  assert.equal(waterline(() => -.1, 6), undefined)
  for (const set of [tracks, racingTracks]) {
    const track = set.find(t => t.id === 'villingadalur')!, land = terrainFor(track), [{ points, width }] = land.streams
    let wide = 0, beyond = 0
    for (let i = 1; i < points.length; i++) for (const side of [-1, 1]) for (const t of [.1, .5, .9]) {
      const a = points[i - 1], b = points[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz)
      if (b.x < -368 || b.x > -248 || b.z < -70 || b.z > 148 || !l) continue
      const above = (d: number) => land.height(a.x + dx * t - dz / l * side * d, a.z + dz * t + dx / l * side * d) - (a.y + (b.y - a.y) * t + .04)
      const half = (a.width ?? width) + ((b.width ?? width) - (a.width ?? width)) * t, bank = waterline(above, half)
      if (bank === undefined) continue
      assert.ok(above(bank) >= 0 && above(bank) < .6, i + ' ' + bank + ' ' + above(bank))
      if (half > 7) wide++
      if (bank > width * 1.49) beyond++
    }
    assert.ok(wide > 20 && beyond > 5, wide + ' ' + beyond)
  }
})
