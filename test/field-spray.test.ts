import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { road624 } from '../src/road-624'
import { fieldSpray } from '../src/field-spray'
import { cars, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'

const ground=(x:number,z:number)=>2+.05*x-.02*z
const land={stripOffset:(x:number)=>x*6,nearbyRoad:()=>1,roadEdge:()=>-2.6,wet:()=>false,inYard:()=>false}
const vehicle=(id:string)=>{
  const car=cars.find(c=>c.id===id)!
  return makeVehicle(car,makeTune(car))
}
function rig() {
  const root=new T.Group()
  const tick=fieldSpray({root,track:road624,ground,light:'rain',winter:false},land)!
  const [mist,drops]=root.children as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>[]
  const car=vehicle('cx30')
  tick(0,car,0)
  return {root,tick,mist,drops,car}
}

test('Only moving wheels throw water in rainy Free Roam',()=>{
  for(const light of ['rain','aurora','day','sunset'] as const) {
    const root=new T.Group()
    assert.equal(fieldSpray({root,track:road624,ground,light,winter:false,motion:false},land),undefined)
    if(light!=='rain') assert.equal(fieldSpray({root,track:road624,ground,light,winter:true},land),undefined)
    assert.equal(root.children.length,0)
  }
  const {tick,mist,drops,car}=rig()
  tick(.05,car,0)
  assert.ok(!mist.visible && !drops.visible)
  car.root.position.z-=2
  tick(.05,car,40)
  assert.ok(mist.visible && drops.visible)
  const age=mist.material.uniforms.seconds.value
  tick(0,car,40)
  assert.equal(age,mist.material.uniforms.seconds.value)
})

test('Water leaves each rear contact at its own ground height and takes up silt outside the runway',()=>{
  const {tick,car,drops}=rig()
  car.root.position.z=-2
  tick(.05,car,40)
  const {birth,shade}=drops.geometry.attributes
  const tyre=car.axles.rearTyre!
  const sides=new Set<number>()
  for(let i=0;i<drops.geometry.instanceCount;i++){
    const x=birth.getX(i),z=birth.getZ(i)
    sides.add(Math.sign(x))
    assert.ok(Math.abs(Math.abs(x)-tyre.x)<=tyre.width*.5)
    assert.ok(z<=car.axles.rear && z>=car.axles.rear-2)
    assert.ok(Math.abs(birth.getY(i)-ground(Math.sign(x)*tyre.x,z)-.039)<.0001)
    assert.ok(x<0?shade.getZ(i)===0:shade.getZ(i)>.9)
  }
  assert.equal(sides.size,2)
})

test('The Massey uses two fixed particle buffers beside the print ring and leaves no wake at rest',()=>{
  const {tick,drops,mist,root}=rig()
  const car=vehicle('massey')
  const data=drops.geometry.attributes.birth.array
  tick(.05,car,0)
  for(let i=0;i<120;i++) {
    car.root.position.z-=.65
    tick(.05,car,13)
  }
  assert.equal(root.children.length,3)
  assert.equal(data,drops.geometry.attributes.birth.array)
  assert.ok(mist.geometry.instanceCount>0 && mist.geometry.instanceCount<=112)
  assert.ok(drops.geometry.instanceCount>0 && drops.geometry.instanceCount<=288)
  for(let i=0;i<10;i++)tick(.05,car,0)
  assert.equal(mist.material.uniforms.sprayCount.value,1)
  assert.ok(!mist.visible && !drops.visible)
  assert.equal(drops.geometry.instanceCount,0)
})

test('Recovery, changing machine and teleporting clear both wheel histories, including in reverse',()=>{
  const {tick,car,drops,mist}=rig()
  car.root.position.z=.7
  tick(.1,car,-7)
  assert.ok(drops.visible)
  assert.ok(drops.material.uniforms.trackingVelocity.value.z>0)
  tick(.05,car,0,true)
  assert.ok(!drops.visible && !mist.visible)
  car.root.position.z=-1.3
  tick(.05,car,40)
  assert.ok(mist.visible)
  car.root.position.z=120
  tick(.05,car,40)
  assert.ok(!drops.visible && !mist.visible)
  const tractor=vehicle('massey-max')
  tractor.root.position.copy(car.root.position)
  tick(.05,tractor,7)
  assert.ok(!drops.visible)
  tractor.root.position.z-=.7
  tick(.1,tractor,7)
  assert.ok(drops.visible && mist.visible)
})

test('Even wheel travel deposits equal amounts at 20 and 120 Hz',()=>{
  const run=(fps:number)=>{
    const {tick,car,drops,mist}=rig()
    for(let i=1;i<=fps/2;i++){
      car.root.position.z=-12*i/fps
      tick(1/fps,car,12)
    }
    return [mist.geometry.instanceCount,drops.geometry.instanceCount]
  }
  const count=run(20)
  assert.ok(count.every(x=>x>0))
  assert.deepEqual(count,run(120))
})

function dryRig(light:'day'|'aurora'='day') {
  const root=new T.Group()
  const tick=fieldSpray({root,track:road624,ground,light,winter:false},land)!
  const prints=root.getObjectByName('Wheel effect PRINT') as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  const car=vehicle('cx30')
  tick(0,car,0)
  return {root,tick,prints,car}
}

test('Drift keeps its own contact patches: the sediment field adds no print layer',()=>{
  const root=new T.Group()
  fieldSpray({root,track:road624,ground,light:'rain',winter:false},{sediment:.66})
  assert.equal(root.children.length,2)
  assert.equal(root.getObjectByName('Wheel effect PRINT'),undefined)
})

test('Free Roam slides leave prints that are still there 25 s later and gone after 30 s',()=>{
  const {tick,prints,car}=dryRig()
  // Slide across the loose strip, then park.
  for(let i=1;i<=120;i++) {
    car.root.position.z=-20*i/60
    tick(1/60,car,20,false,.5)
  }
  const laid=prints.geometry.instanceCount
  assert.ok(laid>0)
  assert.ok(prints.visible)
  for(let i=0;i<25*60;i++) tick(1/60,car,0)
  assert.ok(prints.visible)
  assert.equal(prints.geometry.instanceCount,laid)
  for(let i=0;i<6*60;i++) tick(1/60,car,0)
  assert.ok(!prints.visible)
})

test('Field prints are spaced by distance at any frame rate and a recovery breaks the trail',()=>{
  const run=(fps:number)=>{
    const {tick,prints,car}=dryRig()
    for(let i=1;i<=fps;i++){
      car.root.position.z=-24*i/fps
      tick(1/fps,car,24,false,.5)
    }
    return {count:prints.geometry.instanceCount,prints,tick,car}
  }
  const slow=run(30), fast=run(240)
  assert.ok(Math.abs(slow.count-fast.count)<=2,String([slow.count,fast.count]))
  assert.ok(slow.count>.9*2*24/.45 && slow.count<=2*24/.45,String(slow.count))
  // A teleport does not draw a print across the valley.
  const {tick,prints,car}=fast
  const before=prints.geometry.instanceCount
  car.root.position.z=-300
  tick(1/60,car,24,false,.5)
  assert.equal(prints.geometry.instanceCount,before)
  const {birth,motion}=prints.geometry.attributes
  for(let i=0;i<prints.geometry.instanceCount;i++)
    assert.ok(Math.hypot(motion.getX(i)-birth.getX(i),motion.getZ(i)-birth.getZ(i))<.5)
})

test('Rolling straight on tarmac leaves no print; grass and yards never do',()=>{
  const root=new T.Group()
  const tarmac={...land,stripOffset:()=>-1}
  const tick=fieldSpray({root,track:road624,ground,light:'day',winter:false},tarmac)!
  const prints=root.getObjectByName('Wheel effect PRINT') as T.Mesh<T.InstancedBufferGeometry>
  const car=vehicle('cx30')
  tick(0,car,0)
  for(let i=1;i<=60;i++) {
    car.root.position.z=-20*i/60
    tick(1/60,car,20)
  }
  assert.equal(prints.geometry.instanceCount,0)
  for(const surface of [{...land,inYard:()=>true},{...land,roadEdge:()=>.4}]) {
    const field=new T.Group()
    const tickOff=fieldSpray({root:field,track:road624,ground,light:'day',winter:false},surface)!
    const off=vehicle('cx30')
    tickOff(0,off,0)
    for(let i=1;i<=60;i++) {
      off.root.position.z=-20*i/60
      tickOff(1/60,off,20,false,.5)
    }
    const ring=field.getObjectByName('Wheel effect PRINT') as T.Mesh<T.InstancedBufferGeometry>
    assert.equal(ring.geometry.instanceCount,0)
  }
})
