import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { saebolWest } from '../src/saebol-west'
import { parcels } from '../src/farm-parcels'
import type { SkyLight } from '../src/sky'

function house(light: SkyLight) {
  const [, , , bearing, w, d] = parcels.find(([name]) => name === 'west')!
  const kit = new FarmKit(() => 0,light)
  const f = kit.world.at(-176,11,28,(180-bearing)*Math.PI/180)
  saebolWest(f,w,d)
  const root = kit.finish()
  const skin = root.getObjectByName('Sæból 1 · yard dormer and silver gables')
  assert.ok(skin instanceof T.Mesh)
  const { position, finish } = skin.geometry.attributes
  const points: T.Vector3[] = [], windows: T.Vector3[] = []
  for (let i = 0; i < position.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(position,i).sub(f.origin).applyAxisAngle(new T.Vector3(0,1,0),-f.yaw)
    points.push(p)
    if (i%4 === 3 && finish.getX(i) === 2) {
      windows.push(new T.Box3().setFromPoints(points.slice(-4)).getCenter(new T.Vector3()))
    }
  }
  return { root, windows, points, w, d }
}

test('Sæból 1 keeps the loft and yard dormer on the photographed elevations', () => {
  const { root, windows, points, w, d } = house('day')
  assert.equal(root.getObjectByName('Farms · hip'),undefined)
  const gables = root.getObjectByName('Farms · gable')
  assert.ok(gables instanceof T.InstancedMesh && gables.count === 2)
  const yard = windows.filter(p => p.x > w/2-.3)
  const end = windows.filter(p => p.z > d/2)
  assert.equal(yard.filter(p => p.y < 3).length,5)
  assert.equal(end.filter(p => p.y < 3).length,2)
  assert.equal(yard.filter(p => p.y > 4 && Math.abs(p.z) < .5).length,1)
  assert.equal(end.filter(p => p.y > 4 && Math.abs(p.x) < 1).length,1)
  const rear = windows.filter(p => p.x < -w/2)
  assert.equal(rear.length,4)
  assert.ok(rear.every(p => p.z < 2.1 && p.z > -4.6))
  for (const p of points) {
    // Eaves and the two concrete thresholds are the outermost details.
    assert.ok(Math.abs(p.x) <= w/2+.875 && Math.abs(p.z) <= d/2+.25)
    assert.ok(p.y < 6.8)
  }
})

test('Sæból 1 shares the farm batches with one nearby finish in each sky', () => {
  for (const light of ['day','sunset','aurora','rain'] as const) {
    const { root } = house(light)
    let detail = 0, triangles = 0
    root.traverse(node => {
      if (!(node instanceof T.Mesh)) return
      if (node.geometry.hasAttribute('finish')) detail++
      const faces = (node.geometry.index?.count ?? node.geometry.attributes.position.count)/3
      triangles += faces * (node instanceof T.InstancedMesh ? node.count : 1)
    })
    assert.equal(detail,1)
    assert.equal(!!root.getObjectByName('Farms · pane'),light !== 'day')
    assert.ok(triangles <= (light === 'day' ? 2808 : 3018))
  }
})
