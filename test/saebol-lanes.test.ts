import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { InstancedMesh, LOD, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { road624 } from '../src/road-624'
import { saebolLanes, saebolVergeMask } from '../src/saebol-lanes'
import { terrainFor } from '../src/terrain-height'
import { verge } from '../src/terrain-verge'
import { tracks } from '../src/tracks'

test('the five Sæból approaches share a bounded lane print on the exact terrain facets', () => {
  const approaches = ['saebol','saebol-1','saebol-3','airport','road-624']
  const local = tracks.find(t=>t.id==='saebol')!
  let shared: Uint8Array | undefined
  for (const track of [...tracks,road624]) {
    const lod = saebolLanes(track,'day')
    if (!approaches.includes(track.id)) {
      assert.equal(lod,undefined)
      continue
    }
    assert.ok(lod instanceof LOD)
    const [patch,empty] = lod.children
    assert.ok(patch instanceof Mesh && !(empty instanceof Mesh))
    assert.ok(!patch.castShadow && patch.material.transparent && !patch.material.depthWrite)
    const texture = patch.material.uniforms.wear.value
    assert.ok(texture.generateMipmaps && texture.image.data.byteLength < 550000)
    shared ??= texture.image.data
    assert.equal(texture.image.data,shared)
    const land = terrainFor(track)
    const dx = (local.lon-track.lon)*45400, dz = (track.lat-local.lat)*111500
    const { position, yard } = patch.geometry.attributes, index = patch.geometry.index
    assert.ok(index.count > 0 && index.count <= 3300*3)
    const v = new Vector3(), centre = new Vector3()
    lod.updateMatrixWorld()
    for (let i = 0; i < position.count; ++i) {
      v.fromBufferAttribute(position,i).applyMatrix4(patch.matrixWorld)
      assert.ok(land.nearbyRoad(v.x,v.z) > track.width/2+3 && land.nearbyRiver(v.x,v.z)>12)
      assert.ok(!land.wet(v.x,v.z) && v.y>10)
      if (land.inYard(v.x,v.z)) assert.equal(yard.getZ(i),0)
      assert.ok(Math.hypot(v.x-dx-yard.getX(i),v.z-dz-yard.getY(i))<.0001)
    }
    for (let i = 0; i < index.count; i += 3) {
      centre.set(0,0,0)
      for (let j = i; j < i+3; ++j) centre.add(v.fromBufferAttribute(position,index.getX(j)))
      centre.multiplyScalar(1/3).applyMatrix4(patch.matrixWorld)
      assert.ok(Math.abs(centre.y-land.height(centre.x,centre.z))<.00001)
    }
    const camera = new PerspectiveCamera()
    camera.position.copy(lod.position)
    camera.updateMatrixWorld()
    lod.update(camera)
    assert.ok(patch.visible)
    camera.position.z += 760
    camera.updateMatrixWorld()
    lod.update(camera)
    assert.ok(!patch.visible)
  }
})

test('Sæból 1 keeps the farm lanes clear without moving or recolouring other verge instances', () => {
  const track = tracks.find(t=>t.id==='saebol-1')!
  const land = terrainFor(track), mask = saebolVergeMask(track)!
  const dx = (-23.7049-track.lon)*45400, dz = (track.lat-66.0572)*111500
  for (const [x,z] of [[-188,38],[-40,18],[-17,-22],[-8,-1],[-8,150],[-43,145],[23,89]])
    assert.ok(mask(x+dx,z+dz))
  for (const [x,z] of [[0,19],[57,-17],[-45,-65],[-1,159],[-174,37],[170,100]])
    assert.ok(!mask(x+dx,z+dz))
  // Same origin, seed, route and ground. Bypass only the Sæból 1 belt exclusion.
  function signature(reference: boolean) {
    const source = reference ? {...land,track:{...track,id:'saebol'}} : land
    const hash = createHash('sha256')
    let excluded = 0
    for (const group of verge(source,land.time,'day')) group.traverse(node=>{
      if (!(node instanceof InstancedMesh)) return
      hash.update(node.name)
      const poses = node.instanceMatrix.array, colours = node.instanceColor?.array
      for (let i = 0; i < node.count; ++i) {
        if (node.name==='Sedge and meadow grasses' && mask(poses[i*16+12],poses[i*16+14])) {
          ++excluded
          continue
        }
        hash.update(poses.subarray(i*16,i*16+16))
        if (colours) hash.update(colours.subarray(i*3,i*3+3))
      }
    })
    return { digest:hash.digest('hex'), excluded }
  }
  const before = signature(true), after = signature(false)
  assert.ok(before.excluded>0)
  assert.equal(after.excluded,0)
  assert.equal(before.digest,after.digest)
})
