import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { makeStoryVehicle } from '../src/story-machinery'

const car=cars.find(c=>c.id==='massey')!

test('only the feed cart exposes the axle and its dimensions match the mounted tyres',()=>{
  const rig=makeStoryVehicle(car,makeTune(car),'feed')
  assert.ok(rig.feedAxle)
  const {pivot,x,radius,width}=rig.feedAxle
  assert.deepEqual([x,radius,width],[1.11,.395,.25])
  assert.deepEqual(pivot.position.toArray(),[0,radius,3.002])
  const wheels=rig.root.getObjectByName('Trailer wheels')
  assert.ok(wheels instanceof T.Mesh && wheels.parent===pivot)
  const vertices=wheels.geometry.getAttribute('position')
  for(const side of [-1,1]) {
    let inner=Infinity,outer=-Infinity
    for(let i=0;i<vertices.count;i++) {
      // The tread that presses on the ground, without the bulge of the walls and the hub.
      if(Math.hypot(vertices.getY(i),vertices.getZ(i))<.38)continue
      const offset=vertices.getX(i)*side
      if(offset<0)continue
      inner=Math.min(inner,offset)
      outer=Math.max(outer,offset)
    }
    assert.ok(Math.abs((inner+outer)/2-x)<1e-4 && Math.abs(outer-inner-width)<.01,`${inner} to ${outer}`)
  }
  for(const tool of ['haul','wood','wrapper','baler','rake','mower','none','snowmobile'] as const) {
    assert.equal(makeStoryVehicle(car,makeTune(car),tool).feedAxle,undefined,tool)
  }
})

test('feed contacts pivot on the hitch over a slope without inheriting wheel spin',()=>{
  const ground=(_x:number,z:number)=>.09*Math.max(0,z-2.11)
  const rig=makeStoryVehicle(car,makeTune(car),'feed',ground)
  const {pivot,x,radius}=rig.feedAxle!
  const wheels=rig.root.getObjectByName('Trailer wheels')!
  rig.root.position.y=.023
  const contact=(side:number)=>pivot.localToWorld(new T.Vector3(side*x,-radius,0))
  const rest=contact(1)
  rig.update(.2,6,.75,false,false)
  assert.ok(Math.abs(wheels.rotation.x+1.2/radius)<1e-6)
  assert.equal(pivot.rotation.x,0)
  const right=contact(1),left=contact(-1)
  assert.ok(right.x>rest.x+.3 && right.z<left.z)
  assert.ok(Math.abs(right.distanceTo(left)-2*x)<1e-6)
  const center=left.lerp(right,.5)
  assert.ok(Math.abs(center.y-ground(center.x,center.z)-.023)<.01)
  rig.update(0,8,-1,false,false)
  assert.ok(contact(1).distanceTo(right)<1e-6)
  rig.update(.5,-6,1,false,false)
  assert.ok(contact(1).x<rest.x)
  rig.resetMotion!()
  assert.ok(contact(1).distanceTo(rest)<1e-6)
  assert.equal(wheels.rotation.x,0)
})
