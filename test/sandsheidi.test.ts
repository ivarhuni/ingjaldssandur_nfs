import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Mesh, Vector3 } from 'three'
import { road624 } from '../src/road-624'
import { makeScenery } from '../src/scenery'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

test('Guðnabúð sits on four feet left of the Sandsheiði start, facing arriving drivers', () => {
  const land = terrainFor(road624)
  const scene = makeScenery(road624,'aurora')
  scene.updateMatrixWorld()
  const hut = scene.getObjectByName('Guðnabúð')
  assert.ok(hut instanceof Mesh)
  const origin = hut.getWorldPosition(new Vector3())
  const { position, right } = road624.at(37)
  const offset = origin.clone().sub(position)
  assert.ok(Math.abs(offset.dot(right)+8.3) < .01)
  const front = hut.getWorldDirection(new Vector3())
  for (const d of [0,20,37]) {
    const eye = road624.at(d).position
    assert.ok(front.dot(eye.sub(origin).normalize()) > .6)
  }
  for (const x of [-1.18,1.18]) for (const z of [-1.49,1.49]) {
    const foot = hut.localToWorld(new Vector3(x,0,z))
    const ground = land.height(foot.x,foot.z)
    assert.ok(ground > foot.y-.30 && ground < foot.y+.12)
  }
  const points = hut.geometry.getAttribute('position')
  const vertex = new Vector3()
  let clearance = Infinity, top = 0
  for (let i=0; i<points.count; i++) {
    vertex.fromBufferAttribute(points,i).applyMatrix4(hut.matrixWorld)
    clearance = Math.min(clearance,land.distance(vertex.x,vertex.z)-road624.width/2)
    top = Math.max(top,vertex.y-origin.y)
  }
  assert.ok(clearance > 2, 'the roadside shoulder must stay clear')
  assert.ok(top > 3.3 && top < 3.5, 'keep the orange marker just above the roof')
  assert.ok(hut.geometry.index.count/3 < 2200)
  const brekka = tracks.find(track => track.id === 'brekka')!
  assert.equal(makeScenery(brekka,'day').getObjectByName('Guðnabúð'),undefined)
})
