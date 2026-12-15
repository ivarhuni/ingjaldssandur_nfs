import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { fence, fencePost, fenceTimber } from '../src/farm-fence'

test('split timber faces point outwards and the grain has mipmaps for driving', () => {
  const post = fencePost()
  const {position, normal, uv} = post.attributes
  assert.ok(post.index!.count <= 10 * 3)
  for (let i = 0; i < position.count; i++) {
    const n = new T.Vector3().fromBufferAttribute(normal,i)
    const p = new T.Vector3().fromBufferAttribute(position,i)
    assert.ok(n.dot(p) > .4)
    assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1)
  }
  const map = fenceTimber()
  assert.equal(map.generateMipmaps,true)
  assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
  assert.ok(map.image.data.byteLength <= 128 * 1024)
})

test('field wire meets at each post on a bend and breaks at an opening', () => {
  const kit = new FarmKit((x,z) => x*.12 + z*.08,'day')
  const a = kit.world.ground(0,0)
  const b = kit.world.ground(4,1,.2)
  const c = kit.world.ground(7.5,3,.45)
  fence(a,null,false)
  fence(b,a,false)
  fence(c,b,false)
  fence(kit.world.ground(15,9),null,true)
  const group = kit.finish()
  const wires = group.getObjectByName('Farms · box') as T.InstancedMesh
  assert.equal(wires.count,6)
  const pose = new T.Matrix4()
  for (const [i,h] of [.39,.72,1.055].entries()) {
    wires.getMatrixAt(i,pose)
    const end = new T.Vector3(0,.5,0).applyMatrix4(pose)
    wires.getMatrixAt(i+3,pose)
    const start = new T.Vector3(0,-.5,0).applyMatrix4(pose)
    assert.ok(start.distanceTo(end) < .00001)
    assert.ok(end.distanceTo(b.point(0,h,0)) < .02)
  }
  assert.equal(group.getObjectByName('Farm contact shadows'),undefined)
})

test('a sloping meadow with a gate uses three batches and stays within the original post clearances', () => {
  const kit = new FarmKit((x,z) => .075*z - .01*x,'sunset')
  const frames = Array.from({length:31},(_,i) => kit.world.ground(0,i*4.12))
  frames.forEach((p,i) => fence(p,frames[i-1] ?? null,i === 12))
  const group = kit.finish()
  assert.equal(group.children.length,3)
  const posts = group.getObjectByName('Farms · post') as T.InstancedMesh
  const bars = group.getObjectByName('Farms · box') as T.InstancedMesh
  const shade = group.getObjectByName('Farm contact shadows') as T.Mesh
  const triangles = (posts.count*posts.geometry.index!.count + bars.count*bars.geometry.index!.count + shade.geometry.index!.count)/3
  assert.ok(triangles <= 1700)
  const stations = new Set<number>(), gate = new Set<number>()
  const pose = new T.Matrix4()
  for (let i = 0; i < posts.count; i++) {
    posts.getMatrixAt(i,pose)
    const center = new T.Vector3().setFromMatrixPosition(pose)
    const index = Math.round(center.z/4.12)
    assert.ok(center.distanceTo(frames[index].point(0,.49,0)) < .00001)
    const foot = new T.Vector3(0,-.5,0).applyMatrix4(pose)
    assert.ok(foot.y < kit.height(foot.x,foot.z) - .15)
    const size = new T.Vector3().setFromMatrixScale(pose)
    assert.ok(size.x <= .221 && size.y <= 1.851)
    if (size.x > .1251) gate.add(index)
    stations.add(index)
  }
  assert.equal(stations.size,frames.length)
  assert.deepEqual(gate,new Set([11,12]))
})
