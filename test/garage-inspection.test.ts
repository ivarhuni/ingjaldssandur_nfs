import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { GarageInspection } from '../src/garage-inspection'
import { makeVehicle } from '../src/vehicle'
import { makeWorkshop } from '../src/workshop'

function preview(id:string) {
  const car=cars.find(car=>car.id===id)!
  const model=makeVehicle(car,makeTune(car))
  model.root.userData.tractor=isTractor(car)
  model.root.userData.bike=car.id==='motorbike'
  const inspection=new GarageInspection()
  function step(frames:number) {
    for(let i=0;i<frames;i++) inspection.update(model,1/60,true)
    return inspection.update(model,0,true)
  }
  return {model,inspection,step}
}

test('Hlaða has a parked tractor, a single concrete floor and two shared lights',()=>{
  const room=makeWorkshop(new GarageInspection().lamp)
  assert.ok(room.getObjectByName('Hlaða · Massey Ferguson'))
  assert.equal(room.getObjectsByProperty('name','Power-floated concrete').length,1)
  let lights=0,halos=0
  room.traverse(item=>{
    if(item instanceof T.Light) lights++
    if(!(item instanceof T.Mesh)) return
    if(item.material.name==='filament spill') {
      const count=item.geometry.attributes.filament
      for(let i=0;i<count.count;i+=4) halos+=count.getX(i)
    }
    item.geometry.computeBoundingSphere()
    assert.ok(Number.isFinite(item.geometry.boundingSphere.radius))
  })
  assert.equal(lights,2)
  assert.ok(halos>75)
})

test('rim inspection spins the real axle, changes angles for tread and settles on orbit',()=>{
  for(const [id,name] of [['cx30','cx30 wheel'],['massey','Chevron wheel'],['motorbike','Front wheel']]) {
    const {model,inspection,step}=preview(id)
    const wheel=model.root.getObjectByName(name)!
    assert.ok(wheel,name)
    inspection.select('rim')
    const rim=step(45)!
    const phase=wheel.rotation.x
    assert.ok(Math.abs(phase)>.5)
    assert.equal(step(0)!.angle,rim.angle)
    assert.equal(wheel.rotation.x,phase)
    inspection.select('finish')
    const light=inspection.lamp.position.clone()
    assert.notEqual(step(50)!.angle,rim.angle)
    assert.ok(light.distanceTo(inspection.lamp.position)>.5)
    inspection.select('tyres')
    assert.ok(Math.abs(step(43)!.angle-rim.angle)>.4)
    assert.notEqual(wheel.rotation.x,phase)
    inspection.select('')
    assert.equal(step(90),undefined)
    const stopped=wheel.rotation.x
    step(30)
    assert.equal(wheel.rotation.x,stopped)
    assert.equal(model.root.position.length(),0)
  }
})

test('cab and wing inspect different heights and nitrous waits for the camera before firing once',()=>{
  const {model,inspection,step}=preview('massey-max')
  inspection.select('cab')
  const cab=step(30)!
  inspection.select('spoiler')
  const wing=step(30)!
  assert.ok(wing.y>cab.y)
  assert.ok(wing.z>cab.z)
  model.root.userData.lowDeck=true
  inspection.select('spoiler')
  assert.ok(step(30)!.y<cab.y)
  inspection.select('nitrous',.5)
  step(10)
  assert.equal(model.lamps.boosting,false)
  step(22)
  assert.equal(model.lamps.boosting,true)
  assert.ok(model.lamps.emission.z>0)
  step(70)
  assert.equal(model.lamps.boosting,false)
  assert.equal(model.lamps.emission.z,0)
  assert.equal(model.lamps.emission.w,0)
})

test('the four main adjustments show stance, paint, side graphics and sill lighting',()=>{
  const {model,inspection,step}=preview('cx30')
  inspection.select('kit')
  const kit=step(30)!
  inspection.select('paint')
  const paint=step(30)!
  const start=inspection.lamp.position.clone()
  step(108)
  assert.ok(inspection.lamp.position.distanceTo(start)>2)
  inspection.select('accent')
  const accent=step(30)!
  inspection.select('neon')
  const neon=step(30)!
  assert.ok(paint.zoom<kit.zoom)
  assert.ok(Math.abs(accent.angle-paint.angle)>.5)
  assert.ok(neon.y<accent.y)
  assert.equal(model.lamps.boosting,false)
})
