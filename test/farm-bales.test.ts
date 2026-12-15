import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { farmSector } from '../src/descent-scenery'
import { makeBales } from '../src/farm-bales'
import { FarmKit } from '../src/farm-kit'
import { bale } from '../src/farm-props'

const world = new FarmKit((x,z) => 8 + x/20 - z/100,'day').world
const frames = [world.ground(-3,5,.92),world.ground(3,.3,-.61),world.ground(4,-8,3.24)]

test('one batch preserves each bale base and yaw and stays in the near farm sector', () => {
  assert.equal(makeBales([],'day').children.length,0)
  const batch = makeBales(frames,'day')
  assert.ok(batch instanceof T.InstancedMesh)
  assert.equal(batch.count,frames.length)
  assert.equal(batch.children.length,0)
  const pose = new T.Matrix4()
  frames.forEach((frame,i)=>{
    batch.getMatrixAt(i,pose)
    for(const z of [0,.74,-.74]) {
      const point = new T.Vector3(0,0,z).applyMatrix4(pose)
      assert.ok(point.distanceTo(frame.point(0,0,z)) < 1e-5)
    }
  })
  const lod = farmSector(new T.Group().add(batch))
  const camera = new T.PerspectiveCamera()
  camera.position.copy(frames[0].origin)
  camera.updateMatrixWorld()
  lod.updateMatrixWorld()
  lod.update(camera)
  assert.ok(lod.levels[0].object.visible)
  camera.position.z += 700
  camera.updateMatrixWorld()
  lod.update(camera)
  assert.ok(!lod.levels[0].object.visible)
})

test('wrapped silhouette has a soil contact, two compressed ends and a compact closed surface', () => {
  const mesh = makeBales(frames,'day')
  assert.ok(mesh instanceof T.InstancedMesh)
  const geometry = mesh.geometry as T.BufferGeometry
  const { position, normal } = geometry.attributes
  const index = geometry.index
  assert.ok(index && index.count <= 220*3)
  const edges = new Map<string,number>()
  for(let i=0;i<index.count;i+=3) {
    for(let j=0;j<3;j++) {
      const a = index.getX(i+j), b = index.getX(i+(j+1)%3)
      assert.notEqual(a,b)
      const key = [Math.min(a,b),Math.max(a,b)].join('-')
      edges.set(key,(edges.get(key) ?? 0)+1)
    }
  }
  assert.ok([...edges.values()].every(n=>n===2))
  const p = new T.Vector3(), n = new T.Vector3()
  let contacts = 0, ends = 0
  for(let i=0;i<position.count;i++) {
    p.fromBufferAttribute(position,i)
    n.fromBufferAttribute(normal,i)
    if(p.y<0) contacts++
    if(Math.hypot(p.x,p.y-.64)<.1 && Math.abs(p.z)<.73) ends++
    assert.ok(Math.abs(n.length()-1)<1e-5)
    assert.ok(n.dot(p.sub(new T.Vector3(0,.64,0)))>0)
  }
  assert.ok(contacts>=4)
  assert.equal(ends,2)
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  assert.ok(box.min.y>=-.061 && box.max.y>1.3 && box.max.y<1.38)
  assert.ok(box.max.z>.73 && box.max.z<.76 && box.min.z<-.73 && box.min.z>-.76)
})

test('changing weather sharpens the film highlights without moving or recolouring the rolls', () => {
  const dry = makeBales(frames,'day'), wet = makeBales(frames,'rain')
  assert.ok(dry instanceof T.InstancedMesh && wet instanceof T.InstancedMesh)
  assert.ok(dry.material instanceof T.MeshPhongMaterial && wet.material instanceof T.MeshPhongMaterial)
  assert.ok(wet.material.shininess > dry.material.shininess)
  assert.equal(dry.material.customProgramCacheKey(),wet.material.customProgramCacheKey())
  assert.equal(wet.material.map,null)
  assert.deepEqual(dry.instanceMatrix.array,wet.instanceMatrix.array)
  assert.deepEqual(dry.instanceColor?.array,wet.instanceColor?.array)
  assert.ok(new Set(dry.instanceColor!.array).size>3)
})

test('compression widens the lower rolls without changing their baler width or approximate volume', () => {
  const batch = makeBales(frames,'day')
  assert.ok(batch instanceof T.InstancedMesh)
  const pose = new T.Matrix4()
  const sizes = frames.map((_,i) => {
    batch.getMatrixAt(i,pose)
    const size = new T.Vector3().setFromMatrixScale(pose)
    assert.ok(Math.abs(1-size.z)<1e-6)
    assert.ok(Math.abs(1-pose.determinant())<.04)
    return size
  }).sort((a,b) => a.y-b.y)
  assert.ok(sizes[0].y+.05 < sizes[2].y)
  assert.ok(sizes[0].x > sizes[2].x)
})

test('a roll casts an oval contact shadow on sloping pasture in the same farm batch', () => {
  const kit = new FarmKit((x,z) => x*.04-z*.035,'day')
  bale(kit.world)
  const shade = kit.finish().getObjectByName('Farm contact shadows')
  assert.ok(shade instanceof T.Mesh)
  const {position,color} = shade.geometry.attributes
  assert.equal(shade.geometry.index.count,32*3)
  const box = new T.Box3().setFromObject(shade)
  const width = box.max.x, depth = box.max.z
  assert.ok(width>1 && depth>width)
  for (let i=0;i<position.count;i++) {
    const x = position.getX(i), z = position.getZ(i)
    const radius = Math.hypot(x/width,z/depth)
    assert.ok(radius<=1.00001)
    assert.ok(Math.abs(position.getY(i)-kit.height(x,z)-.025)<1e-6)
    if (radius>.99) assert.ok(color.getW(i)<.001)
    if (radius<.01) assert.ok(color.getW(i)>.7)
  }
})
