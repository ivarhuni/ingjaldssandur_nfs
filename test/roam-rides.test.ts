import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedMesh, Matrix4, Vector3 } from 'three'
import { Soundtrack } from '../src/audio'
import { cars, makeTune } from '../src/cars'
import { FieldLights } from '../src/field-lights'
import { drivingSurface, fieldMotor } from '../src/field-session'
import { performance } from '../src/performance'
import { gears, type Race } from '../src/race'
import { road624 } from '../src/road-624'
import { RoamRides, rideStations } from '../src/roam-rides'
import { terrainFor } from '../src/terrain-height'
import { lensCentre } from '../src/vehicle-light'
import type { Drive, VehicleModel } from '../src/types'

const idle:Drive={throttle:0,brake:0,steer:0,handbrake:false,boost:false,
  clutch:0,shiftUp:false,shiftDown:false,reset:false,item:false}
const item={...idle,item:true}
const ground=drivingSurface(road624)
function setup(car=cars[0]){
  const root=new Group(),fleet:VehicleModel[]=[],notes:number[]=[]
  const rides=new RoamRides({root,track:road624,car,ground,tune:makeTune,driverHero:()=>'aron',
    prepareVehicle:model=>fleet.push(model),chime:n=>notes.push(n)})
  return {rides,root,fleet,notes}
}

test('two unoccupied rides park on dry ground and show only within local range',()=>{
  const {rides,root,fleet}=setup()
  assert.deepEqual(rideStations.map(s=>s.id).sort(),['quad','six'])
  assert.equal(root.children.length,3)
  assert.equal(fleet.length,3)
  const land=terrainFor(road624)
  for(const site of rideStations){
    const parked=root.getObjectByName(site.id==='quad'?'Eldur · 4×4':'Eldur · 6×6')!
    const p=parked.position.clone()
    assert.ok(!land.wet(p.x,p.z)&&!land.inYard(p.x,p.z))
    assert.ok(Math.abs(ground(p.x,p.z)-p.y)<.1)
    assert.equal(parked.visible,site.id==='quad')
    assert.equal(parked.getObjectsByProperty('name','Snow helmet').length,2)
    for(const helmet of parked.getObjectsByProperty('name','Snow helmet'))assert.equal(helmet.parent!.visible,false)
    rides.run.x=site.x;rides.run.z=site.z
    rides.update(1/60,idle)
    assert.ok(parked.visible)
    assert.equal(rides.nearby?.id,site.id)
    assert.equal(rides.offer,site.id)
    rides.run.x=p.x;rides.run.z=p.z
    rides.update(1/60,idle)
    assert.equal(parked.visible,false,'do not draw the parked bike inside a passing vehicle')
    rides.run.x=8;rides.run.z=2
    rides.update(1/60,idle)
  }
})

test('slow fresh presses switch rigs and return the original model in place without free boost',()=>{
  const {rides,notes,fleet}=setup(cars.find(car=>car.id==='massey')!)
  const original=rides.model
  for(const site of rideStations){
    const {run}=rides
    run.x=site.x;run.z=site.z;run.yaw=-1.28;run.nitro=.2
    original.root.position.set(run.x,ground(run.x,run.z),run.z)
    original.root.rotation.y=1.28
    for(let i=0;i<4;i++)assert.equal(rides.update(.02,item),false)
    rides.update(.02,idle)
    const charge=run.nitro
    assert.equal(rides.update(.02,item),true)
    assert.equal(rides.ride,site.id)
    assert.equal(original.root.visible,false)
    assert.equal(rides.run.nitro,charge)
    assert.equal(rides.run.yaw,-1.28)
    assert.ok(rides.model.root.position.equals(original.root.position))
    assert.ok(rides.model.root.quaternion.equals(original.root.quaternion))
    const borrowed=rides.model
    for(const helmet of borrowed.root.getObjectsByProperty('name','Snow helmet'))assert.ok(helmet.parent!.visible)
    assert.equal(rides.update(.02,item),false)
    rides.run.x=8;rides.run.z=2
    rides.update(.02,idle)
    assert.equal(rides.nearby,undefined)
    assert.equal(rides.offer,'car')
    assert.equal(rides.update(.02,item),true)
    assert.equal(rides.model,original)
    assert.ok(original.root.visible)
    assert.deepEqual([rides.run.x,rides.run.z,rides.run.yaw],[8,2,-1.28])
    for(const helmet of borrowed.root.getObjectsByProperty('name','Snow helmet'))assert.equal(helmet.parent!.visible,false)
  }
  assert.equal(fleet.length,3,'switches reuse the prepared models')
  assert.equal(notes.length,4)
})

test('fast passes, approach holds and recovery do not borrow a vehicle',()=>{
  const {rides}=setup()
  const site=rideStations[0]
  rides.run.x=site.x;rides.run.z=site.z
  rides.update(.02,idle)
  for(const speed of [-2.1,2.1]){
    rides.run.speed=speed
    assert.equal(rides.offer,undefined)
    assert.equal(rides.update(.02,item),false)
    rides.run.speed=0
    assert.equal(rides.update(.02,item),false)
    rides.update(.02,idle)
  }
  assert.equal(rides.update(.02,{...item,reset:true}),false)
  assert.ok(rides.run.recovered)
  assert.equal(rides.ride,'car')
})

test('field audio follows both loans and the returning car without restarting between frames',()=>{
  const original=cars.find(c=>c.id==='massey')!, originalTune=makeTune(original)
  const bike=cars.find(c=>c.id==='motorbike')!, trailTune=makeTune(bike)
  const rides=new RoamRides({root:new Group(),track:road624,car:original,ground,
    tune:car=>car===original?originalTune:trailTune})
  const audio=new Soundtrack()
  let current!:Race
  audio.update=(_dt,race,onCourse)=>{
    assert.equal(onCourse,false)
    current=race
  }
  const motor=fieldMotor(audio,road624,original,originalTune)
  // A speed just above the quad's final upshift and below the six-wheeler's.
  const spec=performance(trailTune)
  const speed=23*spec.top*spec.boost.top*gears[4]*.94
  function drive() {
    motor(1/60,speed,1,false,0,false,rides.car,rides.tune)
    const first=current
    assert.equal(first.player.car,rides.car)
    assert.equal(first.countdown,0)
    const distance=first.player.distance
    motor(1/60,speed,1,false,0,false,rides.car,rides.tune)
    assert.equal(current,first)
    assert.ok(current.player.distance>distance)
    return first
  }
  let home=drive()
  for(const site of rideStations) {
    rides.run.x=site.x
    rides.run.z=site.z
    assert.ok(rides.swap())
    assert.equal(rides.tune,trailTune)
    const loan=drive()
    assert.notEqual(loan,home)
    assert.equal(loan.player.car.id,bike.id)
    assert.equal(loan.gear,site.id==='quad'?6:5)
    assert.ok(rides.swap())
    assert.equal(rides.tune,originalTune)
    home=drive()
    assert.notEqual(home,loan)
    assert.equal(home.player.car,original)
  }
})

test('a motorbike owner hears the borrowed gearing even with the same engine ID and tuning',()=>{
  const bike=cars.find(c=>c.id==='motorbike')!, tune=makeTune(bike)
  const rides=new RoamRides({root:new Group(),track:road624,car:bike,ground,tune:()=>tune})
  const audio=new Soundtrack()
  let current!:Race
  audio.update=(_dt,race)=>{current=race}
  const motor=fieldMotor(audio,road624,bike,tune)
  motor(.1,17,1,false,0,false)
  const original=current
  const station=rideStations[0]
  rides.run.x=station.x
  rides.run.z=station.z
  assert.ok(rides.swap())
  motor(.1,17,1,false,0,false,rides.car,rides.tune)
  assert.equal(current.player.car,rides.car)
  assert.ok(current.gear>original.gear)
  assert.ok(rides.swap())
  motor(.1,17,1,false,0,false,rides.car,rides.tune)
  assert.equal(current.player.car,bike)
  assert.equal(current.gear,original.gear)
})

test('loaned rigs drive with their trail gearing, rolling wheels, brake lights and moving lenses',()=>{
  const {rides,fleet}=setup()
  const lights=new FieldLights()
  for(const site of rideStations){
    rides.run.x=site.x;rides.run.z=site.z
    rides.run.yaw=Math.PI/2
    assert.equal(rides.swap(),true)
    const {model,run}=rides
    const axle=model.root.getObjectByName('Trail tyres') as InstancedMesh
    assert.equal(axle.count,site.id==='quad'?4:6)
    const before=new Matrix4(),after=new Matrix4()
    axle.getMatrixAt(0,before)
    const drive={...idle,throttle:1,steer:.1}
    for(let i=0;i<60;i++)rides.update(1/60,drive)
    assert.ok(Math.abs(run.speed-(site.id==='quad'?10.4:7.2))<.01)
    assert.ok(run.x>site.x+2&&run.yaw>Math.PI/2)
    model.root.position.set(run.x,ground(run.x,run.z),run.z)
    model.root.rotation.y=-run.yaw
    model.update(.1,run.speed,run.steer,true,false)
    axle.getMatrixAt(0,after)
    assert.ok(!before.equals(after))
    assert.ok(model.lamps.brake&&model.lamps.emission.x>0)
    assert.ok(model.root.getObjectByName('Trail headlights'))
    const lens=lensCentre(new Vector3(),model,model.lamps.front)
    assert.ok(lens.x>run.x&&lens.y>model.root.position.y)
    lights.follow(model,fleet)
    assert.equal(lights.nearby[0],model)
    run.speed=0
    assert.equal(rides.swap(),true)
  }
})
