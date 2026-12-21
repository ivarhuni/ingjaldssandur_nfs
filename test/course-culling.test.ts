import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { trimCourseDraw } from '../src/course-culling'
import { roadSurface } from '../src/road-surface'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { makeWorld } from '../src/world'

test('mixed-detail tiles meet continuously on the airfield approach', () => {
  const { height } = terrainFor(tracks.find(t => t.id === 'airport')!)
  for (let edge = -512; edge <= 512; edge += 64) {
    for (let z = -1280; z < 1280; z += 2) {
      assert.ok(Math.abs(height(edge - 1e-7,z) - height(edge + 1e-7,z)) < .0001)
    }
  }
})

test('camera trimming retains every visible sample and resets between views', () => {
  const track = tracks.find(t => t.id === 'brekka')!
  const road = roadSurface(track, new T.Uniform(0), 'day')
  const terrain = makeWorld(track, 'day').children.slice(0, terrainFor(track).sections.length)
  // Every sector must follow occluding solids and still precede the sky.
  for (const tile of terrain) {
    assert.ok(tile instanceof T.Mesh)
    assert.equal(tile.material.depthFunc,T.LessDepth)
    assert.ok(tile.renderOrder > road.renderOrder)
    assert.ok(tile.renderOrder < 10_000)
  }
  const camera = new T.PerspectiveCamera(66,16/9,.1,1800)
  const clip = new T.Matrix4(), frustum = new T.Frustum(), point = new T.Vector3()
  let roadCut = false, groundCut = false
  for (const d of [0, track.length / 3, track.length * .6, track.length - 30]) {
    const { position, forward } = track.at(d)
    camera.position.copy(position).addScaledVector(forward,-7)
    camera.position.y += 3
    camera.lookAt(position.addScaledVector(forward,10))
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for (const mesh of [road, ...terrain]) {
      assert.ok(mesh instanceof T.Mesh)
      const { index, attributes, drawRange } = mesh.geometry
      Reflect.apply(mesh.onBeforeRender, mesh, [null, null, camera])
      const { start, count } = drawRange
      if (count > 0 && count < index.count) {
        if (mesh === road) roadCut = true
        else groundCut = true
      }
      // Sample the skipped triangles independently of the bounding boxes.
      for (let i = 0; i < index.count; i += 17) {
        if (i >= start && i < start + count) continue
        point.fromBufferAttribute(attributes.position, index.getX(i))
        assert.ok(!frustum.containsPoint(point), mesh.name + ' lost a visible point at ' + d)
      }
      Reflect.apply(mesh.onAfterRender, mesh, [])
      assert.equal(drawRange.start,0)
      assert.equal(drawRange.count,Infinity)
    }
  }
  assert.ok(roadCut && groundCut)
})

test('switchback trimming follows camera swaps, projection changes and moving tiles', () => {
  const front = new T.PerspectiveCamera(60,1,.1,100), rear = front.clone()
  rear.rotateY(Math.PI)
  rear.updateMatrixWorld()
  const box = (x: number, z: number) => new T.Box3().setFromCenterAndSize(
    new T.Vector3(x,0,z), new T.Vector3(.1,.1,.1))
  const bend = new T.Mesh(), tile = new T.Mesh()
  // A short final block, two visible legs separated by a hidden one.
  bend.geometry.setIndex(Array(27).fill(0))
  trimCourseDraw(bend, [box(5,-5),box(0,-5),box(0,5),box(1,-5),box(-5,-5)], 6)
  tile.geometry.setIndex([0,1,2])
  trimCourseDraw(tile, [box(0,-5)], 6)

  function check(mesh: T.Mesh, camera: T.Camera, start: number, count: number) {
    Reflect.apply(mesh.onBeforeRender, mesh, [null,null,camera])
    assert.deepEqual(mesh.geometry.drawRange, {start,count})
    Reflect.apply(mesh.onAfterRender, mesh, [])
    assert.deepEqual(mesh.geometry.drawRange, {start:0,count:Infinity})
  }
  check(bend,front,6,18)
  check(tile,front,0,3)
  check(bend,rear,12,6)
  check(bend,front,6,18)
  front.aspect = 2
  front.updateProjectionMatrix()
  check(bend,front,0,27)
  tile.matrixWorld.makeTranslation(20,0,0)
  check(tile,front,3,0)
  check(bend,front,0,27)
  front.position.x = 10
  front.updateMatrixWorld()
  check(bend,front,0,6)
  // Same numeric projection, different near-plane convention.
  tile.matrixWorld.makeTranslation(10,0,4.87)
  check(tile,front,0,3)
  front.coordinateSystem = T.WebGPUCoordinateSystem
  check(tile,front,3,0)
})
