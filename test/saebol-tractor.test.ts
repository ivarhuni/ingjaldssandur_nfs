import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { parkedTractor } from '../src/saebol-tractor'

function build(yaw = 0, height = (_x: number, _z: number) => 0) {
  const kit = new FarmKit(height, 'day')
  // Ground is sampled independently of a raised adjacent building foundation.
  const frame = kit.world.at(21,17,-9,yaw)
  parkedTractor(frame)
  const root = kit.finish()
  root.updateMatrixWorld(true)
  const tractor = root.getObjectByName('Sæból · parked tractor')
  const shade = root.getObjectByName('Farm contact shadows')
  assert.ok(tractor instanceof T.Mesh && tractor.material instanceof T.MeshLambertMaterial)
  assert.ok(shade instanceof T.Mesh)
  return {root, tractor, shade, frame}
}

test('one opaque mesh and the existing farm shadow batch stay under 3k triangles together', () => {
  const { root, tractor, shade } = build()
  assert.equal(root.children.length,2)
  assert.equal(tractor.material.transparent,false)
  assert.equal(tractor.material.userData.castShadow,false)
  assert.equal(tractor.geometry.groups.length,0)
  assert.ok((tractor.geometry.index.count + shade.geometry.index.count) / 3 < 3000)
  assert.ok(tractor.parent instanceof T.LOD)
  const lod = tractor.parent
  assert.equal(lod.levels.length,2)
  assert.equal(lod.getObjectForDistance(100),tractor)
  assert.ok(!(lod.getObjectForDistance(220) instanceof T.Mesh))
  const bounds = new T.Box3().setFromObject(tractor)
  const size = bounds.getSize(new T.Vector3())
  assert.ok(size.x > 2 && size.x < 2.3 && size.z > 3.7 && size.z < 4)
  assert.ok(bounds.min.y < 0 && bounds.min.y > -.03 && bounds.max.y < 2.8)
})

test('a rotated tractor rests on all four patches of uneven ground, with the bonnet facing +Z', () => {
  const height = (x: number,z: number) => 2 + .086*x - .034*z + .012*Math.sin(3*x+z)
  for (const yaw of [0,.71,Math.PI/2,-2.7]) {
    const {tractor, frame} = build(yaw,height)
    const position = tractor.geometry.getAttribute('position')
    const point = new T.Vector3()
    const contact = [Infinity,Infinity,Infinity,Infinity]
    let bonnet = 0
    for (let i=0;i<position.count;i++) {
      point.fromBufferAttribute(position,i).applyMatrix4(tractor.matrixWorld)
      const dx = point.x-frame.origin.x, dz = point.z-frame.origin.z
      const x = Math.cos(yaw)*dx - Math.sin(yaw)*dz
      const z = Math.sin(yaw)*dx + Math.cos(yaw)*dz
      const h = point.y - height(point.x,point.z)
      assert.ok(Number.isFinite(h) && h > -.052)
      if (Math.abs(x) > .56 && Math.abs(z) > .68) {
        const index = (x>0 ? 2 : 0) + (z>0 ? 1 : 0)
        contact[index] = Math.min(contact[index],h)
      }
      if (z>1.59 && h>1.43) {
        const color = tractor.geometry.getAttribute('color')
        if (color.getX(i) > .2 && color.getX(i) > 3*color.getY(i)) bonnet++
      }
    }
    assert.ok(contact.every(d=>d<.022))
    assert.ok(bonnet>0)
  }
})

test('the yard tractor carries an upright family plate facing away from the bonnet', () => {
  const {tractor,frame} = build()
  const {position,uv} = tractor.geometry.attributes
  let corners=0
  for(let i=0;i<uv.count;i++) {
    const u=uv.getX(i), v=uv.getY(i)
    if(u>.5 || v<.36 || v>.5) continue
    assert.ok(position.getZ(i)-frame.origin.z < -1.69)
    assert.equal(position.getX(i)>frame.origin.x,u<.25)
    assert.equal(position.getY(i)>1.25,v>109/256)
    corners++
  }
  assert.equal(corners,4)
})

test('stage cleanup can release the map without detaching pixels from the next yard', () => {
  const a = build().tractor.material.map
  const b = build().tractor.material.map
  assert.ok(a instanceof T.DataTexture && b instanceof T.DataTexture)
  assert.notEqual(a,b)
  assert.equal(a.image.data,b.image.data)
  a.dispose()
  a.source = new T.Source(null)
  assert.equal(b.image.data.length,256*256*4)
  assert.ok(b.generateMipmaps)
})
