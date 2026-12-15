import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { driftWake } from '../src/drift-course'
import { DriftRun, driftVenues } from '../src/drift-run'
import type { FieldContext } from '../src/field'
import { makeVehicle } from '../src/vehicle'

type Layer=T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
const [strip,beach]=driftVenues

function rig(venue=strip,id='cx30',motion=true) {
  const root=new T.Group()
  const car=cars.find(c=>c.id===id)!
  const vehicle=makeVehicle(car,makeTune(car))
  const run=new DriftRun(venue,car,makeTune(car))
  const ctx:FieldContext={root,car,track:venue.track,light:'rain',motion,winter:false,
    ground:()=>0,hud:{} as HTMLElement,tune:makeTune,draw(){},end(){}}
  const line={beach:venue===beach,heading:()=>0,
    at:(s:number,x:number,out=new T.Vector3())=>out.set(x,0,-s)}
  const wake=driftWake(ctx,line,vehicle,isTractor(car))
  run.yaw=run.slip=.38
  run.sliding=true
  run.speed=20
  vehicle.root.rotation.y=-run.yaw
  wake(run)
  function move(frames:number) {
    for(let i=0;i<frames;i++) {
      run.elapsed+=.05
      run.distance+=run.speed*.05
      line.at(run.distance,run.lateral,vehicle.root.position)
      wake(run)
    }
  }
  const layers=root.children.filter(c=>c.name.startsWith('Wheel effect')) as Layer[]
  if(motion) assert.deepEqual(root.children.map(c=>c.name).sort(),
    ['Drift contact patches','Wheel effect CHIP','Wheel effect CLOUD'])
  const marks=root.getObjectByName('Drift contact patches') as T.Mesh
  return {root,vehicle,run,move,layers,marks,pause:()=>wake(run),reset:()=>wake(run,true)}
}

test('Rain replaces the dry Drift plume with water from both yawed rear tyres',()=>{
  for(const id of ['cx30','massey-max']) {
    const {vehicle,run,move,layers,marks}=rig(strip,id)
    move(5)
    assert.ok(marks.geometry.drawRange.count>0)
    const tyre=vehicle.axles.rearTyre!
    const inverse=vehicle.root.quaternion.clone().invert()
    for(const layer of layers) {
      assert.ok(layer.visible)
      const {birth}=layer.geometry.attributes
      const sides=new Set<number>()
      for(let i=0;i<layer.geometry.instanceCount;i++) {
        // Return each birth to car coordinates at its own sub-frame time.
        const local=new T.Vector3(birth.getX(i),0,birth.getZ(i)+run.speed*birth.getW(i))
          .applyQuaternion(inverse)
        assert.ok(Math.abs(local.z-vehicle.axles.rear)<.0001)
        assert.ok(Math.abs(Math.abs(local.x)-tyre.x)<=tyre.width*.5+.0001)
        sides.add(Math.sign(local.x))
      }
      assert.equal(sides.size,2)
    }
  }
})

test('Wet sand carries more silt than the runway, and reduced motion keeps only the prints',()=>{
  const runway=rig(strip),sand=rig(beach),still=rig(beach,'cx30',false)
  for(const r of [runway,sand,still]) r.move(5)
  for(const {name,geometry} of runway.layers) {
    const other=sand.layers.find(l=>l.name===name)!.geometry
    assert.ok(geometry.instanceCount>0 && other.instanceCount>0)
    assert.ok(other.attributes.shade.getZ(0)>geometry.attributes.shade.getZ(0))
  }
  assert.ok(still.marks.geometry.drawRange.count>0)
  for(const layer of still.layers) assert.equal(layer.geometry.instanceCount,0)
})

test('Drift water freezes with elapsed time, reuses both pools and never spans a jump',()=>{
  const {layers,move,pause,run}=rig()
  const buffers=layers.map(l=>l.geometry.attributes.birth.array)
  move(5)
  const state=()=>layers.map(l=>[l.material.uniforms.seconds.value,l.geometry.instanceCount])
  const before=state()
  assert.ok(before.every(([time,count])=>time>0 && count>0))
  pause()
  assert.deepEqual(state(),before)
  move(120)
  for(const [i,{geometry,name}] of layers.entries()) {
    const capacity=name==='Wheel effect CLOUD'?112:288
    assert.equal(geometry.attributes.birth.array,buffers[i])
    assert.equal(geometry.attributes.birth.count,capacity)
    assert.equal(geometry.instanceCount,capacity)
  }
  run.distance+=100
  move(1)
  for(const layer of layers) assert.equal(layer.geometry.instanceCount,0)
  move(2)
  for(const layer of layers) assert.ok(layer.visible)
})

test('Recovering on the wet runway clears both fans without needing a large jump',()=>{
  const {layers,move,reset}=rig()
  move(5)
  assert.ok(layers.every(layer=>layer.visible))
  reset()
  assert.ok(layers.every(layer=>!layer.visible && layer.geometry.instanceCount===0))
  move(2)
  assert.ok(layers.every(layer=>layer.visible))
})
