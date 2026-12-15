import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { cars,makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'
import { FieldLights } from '../src/field-lights'
import { makeRain } from '../src/rain'
import { lensCentre } from '../src/vehicle-light'
import { PackLights } from '../src/pack-light'

test('the field keeps the current lead and its nearest three visible neighbours from eight entrants',()=>{
  const fleet=new FieldLights()
  const models=cars.slice(0,8).map(c=>makeVehicle(c,makeTune(c)))
  const stage=new Group(), pad=new Group()
  stage.add(pad)
  stage.position.set(32,1,88)
  pad.position.set(135,42,-811)
  for(const [i,car] of models.entries()) {
    pad.add(car.root)
    car.root.position.set(0,0,-[6,4,14,5,13,10,2,0][i])
  }
  models[6].root.visible=false
  fleet.follow(models[7],models)
  assert.deepEqual(fleet.nearby.map(c=>models.indexOf(c)),[7,1,3,0])
  assert.deepEqual(fleet.world.toArray(),[167,43,-723])
  const rain=makeRain(),camera=new PerspectiveCamera()
  const lights=new PackLights('rain')
  const uniforms=models.map(m=>lights.fit(m.root))
  rain.update(camera,fleet.nearby,1,0,true,false,fleet.origin)
  lights.update(fleet.nearby,fleet.origin)
  for (let i=0;i<4;i++) {
    const m=fleet.nearby[i]
    const p=lensCentre(new Vector3(),m,m.lamps.front).add(fleet.origin)
    const b=rain.beams.front.value[i]
    assert.ok(p.distanceTo(new Vector3(b.x,b.y,b.z))<1e-8)
  }
  const origin=uniforms[1].packLamp.value
  assert.ok(origin.w>0)
  const lead=rain.beams.front.value[0]
  assert.deepEqual(origin.toArray().slice(0,3),lead.toArray().slice(0,3))
  for(const m of models)m.root.visible=false
  models[6].root.visible=true
  fleet.follow(models[6],models)
  assert.equal(fleet.nearby.length,1)
  rain.update(camera,fleet.nearby,2,-4,true,false,fleet.origin)
  lights.update(fleet.nearby,fleet.origin)
  assert.equal(origin.w,0)
  assert.deepEqual(rain.beams.front.value.map(p=>p.w>0),[true,false,false,false])
})

test('swapping to a loaned 135 leaves no inactive vehicle throwing light into the rain',()=>{
  const camera=new PerspectiveCamera()
  const fleet=new FieldLights(),rain=makeRain()
  const group=cars.filter(c=>c.id==='cx30'||c.id==='massey').map(c=>makeVehicle(c,makeTune(c)))
  for(const i of [0,1,0]) {
    group.forEach((c,j)=>{c.root.visible=j===i})
    fleet.follow(group[i],group)
    rain.update(camera,fleet.nearby,i,0,true,false,fleet.origin)
    assert.equal(fleet.nearby[0],group[i])
    assert.equal(fleet.nearby.length,1)
    assert.equal(rain.beams.front.value[0].w,group[i].lamps.front[0])
  }
})
