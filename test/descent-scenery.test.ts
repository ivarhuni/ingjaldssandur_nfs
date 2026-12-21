import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Group, InstancedMesh, LOD, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { activateGraphics } from '../src/graphics'
import { bridge } from '../src/descent'
import { passRocks } from '../src/descent-scenery'
import { road624 } from '../src/road-624'
import { makeScenery } from '../src/scenery'
import { terrainFor } from '../src/terrain-height'
import { surfaceTexture } from '../src/terrain-material'
import { verge } from '../src/terrain-verge'

function atStation(group: Group, d: number) {
  const camera = new PerspectiveCamera()
  camera.position.copy(road624.at(d).position)
  camera.updateMatrixWorld()
  let draws = 0, triangles = 0
  group.traverseVisible(node => {
    if (node instanceof LOD) node.update(camera)
    if (!(node instanceof Mesh)) return
    ++draws
    const geo = node.geometry
    triangles += (geo.index?.count ?? geo.attributes.position.count) / 3 * (node instanceof InstancedMesh ? node.count : 1)
  })
  return { draws, triangles }
}

test('Road 624 keeps farms in the valley and clears the Áin crossing', () => {
  const farms = makeScenery(road624,'day')
  farms.updateMatrixWorld()
  const deck = road624.at(bridge).position
  const pose = new Matrix4(), origin = new Vector3()
  let walls = 0, poles = 0, ruins = 0
  farms.traverse(node => {
    if (!(node instanceof InstancedMesh) || !node.name.startsWith('Farms · ')) return
    for (let i = 0; i < node.count; i++) {
      node.getMatrixAt(i,pose)
      origin.setFromMatrixPosition(pose).applyMatrix4(node.matrixWorld)
      // Háls retains its low footprint. There are no roadside fences,
      // bales, sheep, poles or standing farmhouses on the high pass.
      if (origin.z > 1200) {
        assert.equal(node.name, 'Farms · rock')
        ++ruins
      }
      if (node.name === 'Farms · box') ++walls
      if (node.name === 'Farms · drum' && pose.elements[5] > 7) ++poles
      assert.ok(origin.distanceTo(deck) > 70)
    }
  })
  assert.ok(walls > 200 && poles > 0 && ruins > 0)
  // The only structure drawn up here is Guðnabúð and its contact shadow. All
  // the glass of the valley's signs is one draw, with the hut's own beacon.
  const hut = farms.getObjectByName('Sandsheiði · Neyðarskýli')
  assert.ok(hut instanceof LOD)
  assert.equal(atStation(farms,0).draws,3)
  hut.visible = false
  assert.equal(atStation(farms,0).draws,1)
  hut.visible = true
  assert.equal(atStation(farms,600).draws,1)
  const valley = atStation(farms,6400)
  assert.ok(valley.draws > 0 && valley.triangles < 100000)
})

for (const quality of ['low','high'] as const) test(`pass stones clear both legs of every hairpin and cull before the valley on ${quality}`, t => {
  activateGraphics({quality})
  t.after(() => activateGraphics({quality:'low'}))
  const land = terrainFor(road624)
  const rocks = new Group().add(...passRocks(land,surfaceTexture()))
  rocks.updateMatrixWorld()
  const pose = new Matrix4(), point = new Vector3()
  const shelter=road624.at(37)
  const hut=shelter.position.addScaledVector(shelter.right,-8.3)
  let top = 0, middle = 0
  rocks.traverse(node => {
    if (!(node instanceof InstancedMesh)) return
    // Only the hero tier adds a ring of chipped faces around the crown.
    assert.equal(node.geometry.attributes.position.count / 3,quality === 'high' ? 49 : 35)
    for (let i = 0; i < node.count; i++) {
      node.getMatrixAt(i,pose)
      point.setFromMatrixPosition(pose).applyMatrix4(node.matrixWorld)
      const size = pose.getMaxScaleOnAxis()
      assert.ok(land.distance(point.x,point.z) - size * 1.3 > 6)
      assert.ok(Math.hypot(point.x-hut.x,point.z-hut.z) - size*1.3 > 3, "Guðnabúð needs clear ground")
      assert.ok(!land.wet(point.x,point.z) && !land.inYard(point.x,point.z))
      assert.ok(Math.abs(land.height(point.x,point.z) - point.y) < size * .16)
      if (point.y > 350) ++top
      if (point.y < 240) ++middle
    }
  })
  assert.ok(top > 100 && middle > 100)
  assert.ok(atStation(rocks,1390).triangles < 85000)
  assert.equal(atStation(rocks,bridge).draws,0)
})

test('descent grasses thin out above the valley and continue past the finish', () => {
  const land = terrainFor(road624)
  const plants = new Group().add(...verge(land,land.time,'day'))
  plants.updateMatrixWorld()
  const pose = new Matrix4(), point = new Vector3()
  const end = road624.at(road624.length).position.z
  let runout = 0, midslope = 0
  plants.traverse(node => {
    if (!(node instanceof InstancedMesh) || node.name !== 'Sedge and meadow grasses') return
    assert.ok(node.count <= node.instanceMatrix.count)
    for (let i = 0; i < node.count; i++) {
      node.getMatrixAt(i,pose)
      point.setFromMatrixPosition(pose).applyMatrix4(node.matrixWorld)
      assert.ok(point.y < 368)
      if (point.y > 170) ++midslope
      if (point.z < end - 20) ++runout
    }
  })
  assert.ok(runout > 50 && midslope > 50)
  // The short-range shoulder has loose gravel in the snow. The meadow
  // cards and valley shingle still cull completely at the start.
  const edge = plants.getObjectByName('Roadside | close detail')!
  assert.ok(edge)
  plants.remove(edge)
  assert.equal(atStation(plants,0).draws,0)
})
