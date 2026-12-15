import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PerspectiveCamera, ShaderMaterial, Vector3, Vector4,
} from 'three'
import { makeRain } from '../src/rain'
import type { Vehicle } from '../src/types'

function vehicle(): Vehicle {
  const root = new Group(), frame = new Group()
  root.add(frame)
  return {
    root, update() {},
    lamps: {
      frame, front: [.6,.85,-2], rear: [.72,.81,2], exhaust: [.56,.23,2.2],
      paint: new Color('#9a1013'), emission: new Vector4(0,0,0,0), halfWidth: .93, boosting: false, brake: false,
    },
  }
}

function field() {
  const { root, update } = makeRain()
  assert.equal(root.children.length, 1)
  const mesh = root.children[0]
  assert.ok(mesh instanceof Mesh && mesh.geometry instanceof InstancedBufferGeometry)
  assert.ok(mesh.material instanceof ShaderMaterial)
  const { geometry, material } = mesh
  return { update, geometry, material, uniforms: material.uniforms, camera: new PerspectiveCamera() }
}

test('rain catches moving lamps, including the bumper camera, and forgets obscured rivals', () => {
  const { camera, update, uniforms } = field()
  const car = vehicle(), rival = vehicle()
  car.root.position.set(525,138,-639)
  car.root.rotation.set(.14,1.25,0)
  car.lamps.frame.position.set(.03,.005,.01)
  car.lamps.frame.rotation.set(-.014,0,.012)
  car.root.visible = false
  rival.lamps.brake = true
  rival.lamps.emission.x = 1
  update(camera,[car,rival],-2.75,0,true,false)
  const [x,y,z,span] = uniforms.nose.value[0].toArray()
  const expected = car.lamps.frame.localToWorld(new Vector3(0,.85,-2))
  assert.ok(expected.distanceTo(new Vector3(x,y,z)) < 1e-8)
  assert.equal(span,.6)
  assert.equal(uniforms.tail.value[0].w,0)
  assert.equal(uniforms.tail.value[1].w,1)
  assert.ok(uniforms.direction.value[0].distanceTo(
    new Vector3(0,0,-1).transformDirection(car.lamps.frame.matrixWorld)) < 1e-8)
  rival.root.visible = false
  car.root.visible = true
  update(camera,[car,rival],0,0,true,false)
  assert.ok(uniforms.tail.value[0].w > 0)
  assert.equal(uniforms.nose.value[1].w,0)
  assert.equal(uniforms.tail.value[1].w,0)
  update(camera,[],0,0,true,false)
  assert.equal(uniforms.nose.value[0].w,0)
})

test('camera travel affects streak direction without carrying a fast pan through a cut or seek', () => {
  const { camera, update, uniforms } = field()
  const cars = [vehicle()]
  update(camera,cars,4,42,true,false)
  camera.position.set(.1,0,-.7)
  update(camera,cars,4 + 1/60,42,true,false)
  const travel = uniforms.tracking.value.clone()
  assert.ok(travel.x > 0 && travel.x <= 6.01 && Math.abs(travel.z + 42) < 1e-8)
  update(camera,cars,4 + 1/60,42,true,false)
  assert.deepEqual(uniforms.tracking.value,travel)
  camera.position.set(0,10,85)
  camera.rotation.y = Math.PI
  update(camera,cars,4 + 2/60,42,true,false)
  assert.ok(uniforms.tracking.value.distanceTo(new Vector3(0,0,-42)) < 1e-8)
  update(camera,cars,-3,0,true,false)
  assert.equal(uniforms.seconds.value,-3)
  assert.equal(uniforms.tracking.value.length(),0)
})

test('one depth-tested field scales down in place for performance and reduced motion', () => {
  const { camera, update, geometry, material, uniforms } = field()
  const seed = geometry.getAttribute('seed')
  assert.ok(seed instanceof InstancedBufferAttribute)
  assert.ok(material.depthTest && !material.depthWrite && material.transparent)
  assert.equal(geometry.index?.count,6)
  const full = geometry.instanceCount
  assert.ok(full > 0 && full <= seed.count)
  update(camera,[],9,58,true,true)
  assert.equal(geometry.instanceCount,full / 2)
  update(camera,[],9,58,false,false)
  const reduced = geometry.instanceCount
  assert.ok(reduced > 0 && reduced < full)
  assert.equal(uniforms.tracking.value.length(),0)
  assert.equal(uniforms.motion.value,0)
  update(camera,[],9,58,false,true)
  assert.equal(geometry.instanceCount,reduced / 2)
  update(camera,[],9,58,true,false)
  assert.equal(geometry.instanceCount,full)
  assert.equal(geometry.getAttribute('seed'),seed)
  assert.equal(seed.version,0)
  assert.deepEqual(field().geometry.getAttribute('seed').array,seed.array)
})
