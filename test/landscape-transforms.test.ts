import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, LOD, Matrix4, Mesh, PerspectiveCamera, Scene } from 'three'
import { makeScenery } from '../src/scenery'
import { racingTracks } from '../src/tracks'
import { anchorLandscape, makeWorld, updateWorld } from '../src/world'

test('the static landscape rests between frames while the flypast, LOD and driver keep moving', t => {
  const runway = racingTracks.find(track => track.id === 'airport')!
  const world = makeWorld(runway, 'day')
  const farm = makeScenery(runway, 'day')
  const plane = world.getObjectByName('Double wings and streaming ribbons') as Mesh
  const scene = new Scene(), car = new Group()
  scene.add(world, farm, car)
  const lod = world.children.find(node => node instanceof LOD) as LOD
  const camera = new PerspectiveCamera()
  // Capture the exact transforms Three would compute with automatic updates.
  const reference = new Map<Mesh, Matrix4>()
  scene.updateMatrixWorld()
  scene.traverse(node => {
    if (node instanceof Mesh) reference.set(node, node.matrixWorld.clone())
  })
  anchorLandscape(scene, world, farm)
  scene.updateMatrixWorld()
  for (const [mesh, transform] of reference) assert.deepEqual(mesh.matrixWorld, transform)
  const still = [world.children[0], farm.children[0], lod, ...lod.children].map(node => ({
    compose: t.mock.method(node.matrix, 'compose'),
    multiply: t.mock.method(node.matrixWorld, 'multiplyMatrices'),
  }))
  car.position.x = 5
  updateWorld(world, .1)
  scene.updateMatrixWorld()
  for (const {compose,multiply} of still) {
    assert.equal(compose.mock.callCount(), 0)
    assert.equal(multiply.mock.callCount(), 0)
  }
  assert.equal(car.matrixWorld.elements[12], 5)
  assert.notDeepEqual(plane.matrixWorld, reference.get(plane))
  camera.position.setFromMatrixPosition(lod.matrixWorld)
  camera.updateMatrixWorld()
  lod.update(camera)
  assert.equal(lod.getCurrentLevel(), 0)
  camera.position.x += 5000
  camera.updateMatrixWorld()
  lod.update(camera)
  assert.ok(lod.getCurrentLevel() > 0)
  // A later explicit parent transform must still reach the locked children.
  scene.position.y = 8
  scene.updateMatrix()
  scene.updateMatrixWorld()
  for (const {multiply} of still) assert.equal(multiply.mock.callCount(), 1)
})
