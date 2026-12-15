import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { makeStoryVehicle } from '../src/story-machinery'
import { makeTrailVehicle } from '../src/trail-vehicles'

const car=cars.find(c=>c.id==='motorbike')!
const tune=makeTune(car)
const wheelPose=(wheels:T.InstancedMesh,i:number)=>{
  const m=new T.Matrix4()
  wheels.getMatrixAt(i,m)
  return m
}

test('the four and six wheelers have distinct physical wheelbases and steer only their front axle',()=>{
  for(const kind of ['quad','six'] as const) {
    const model=makeTrailVehicle(kind,car,tune)
    const tyres=model.root.getObjectByName('Trail tyres') as T.InstancedMesh
    assert.equal(tyres.count,kind==='quad'?4:6)
    const centres=new Set<number>()
    const axis=new T.Vector3()
    const start=tyres.instanceMatrix.array.slice()
    const treads=new T.Box3().setFromObject(tyres,true)
    assert.ok(Math.abs(treads.min.y)<.01)
    model.update(.04,10,.59,true,false)
    assert.ok(model.lamps.brake && !model.lamps.boosting)
    for(let i=0;i<tyres.count;i++) {
      const wheel=wheelPose(tyres,i)
      centres.add(wheel.elements[14])
      axis.setFromMatrixColumn(wheel,0)
      assert.equal(Math.abs(axis.z)>1e-5,i<2)
      assert.ok(Math.abs(wheel.determinant()-1)<1e-6)
      assert.ok(Math.abs(wheel.elements[13]-model.axles.radius)<1e-5)
    }
    assert.equal(centres.size,tyres.count/2)
    assert.notDeepEqual(tyres.instanceMatrix.array,start)
    const snapshot=tyres.instanceMatrix.array.slice()
    model.update(0,50,-1,false,true)
    assert.deepEqual(tyres.instanceMatrix.array,snapshot)
    model.resetMotion!()
    assert.deepEqual(tyres.instanceMatrix.array,start)
    assert.equal(model.lamps.brake,false)
  }
})

test('each tyre follows its own bump after the body is pitched and rolled',()=>{
  const model=makeTrailVehicle('six',car,tune,(x,z)=>x>0&&z>.25&&z<.5?.056:0)
  const tyres=model.root.getObjectByName('Trail tyres') as T.InstancedMesh
  model.root.position.y=.023
  model.update(.025,6,0,false,true)
  for(let i=0;i<6;i++){
    const clearance=wheelPose(tyres,i).elements[13]-model.axles.radius
    assert.ok(Math.abs(clearance-(i===3?.056:0))<1e-5)
  }
  assert.ok(model.lamps.boosting && !model.lamps.brake)
})

test('the utility cargo is cumulative and retained through recovery and seat swaps',()=>{
  let seat:'aron'|'joi'='joi'
  const model=makeTrailVehicle('six',car,tune,undefined,()=>seat)
  const pieces=['Spare tyre','Coil of rope','Toolbox'].map(n=>model.root.getObjectByName(n)!)
  for(const count of [0,1,2,3,2,1,0]) {
    model.setLoad(count)
    seat=seat==='joi'?'aron':'joi'
    model.resetMotion!()
    model.update(.01,4,.19,false,true)
    assert.deepEqual(pieces.map(o=>o.visible),pieces.map((_,i)=>i<count))
  }
})

test('both heroes remain helmeted, with the selected driver in front on all three outings and the winter chapter',()=>{
  for(const kind of ['quad','six','sled','winter'] as const) {
    let seat:'aron'|'joi'='joi'
    const model=kind==='winter'?makeStoryVehicle(car,tune,'snowmobile',undefined,()=>seat):
      makeTrailVehicle(kind,car,tune,undefined,()=>seat)
    const {root}=model
    const adult=root.getObjectByName('Jói')!,junior=root.getObjectByName('Aron Máni')!
    const rails=root.getObjectByName('Junior saddle and tall grab rails')!
    assert.ok(adult.getObjectByName('Snow helmet'))
    assert.ok(junior.getObjectByName('Snow helmet'))
    for(seat of ['joi','aron','joi'] as const){
      model.update(.016,7,.3,false,false)
      assert.equal(adult.position.z<junior.position.z,seat==='joi')
      assert.equal(rails.visible,seat==='aron')
      assert.equal(root.getObjectsByProperty('name','Snow helmet').length,2)
    }
  }
})
