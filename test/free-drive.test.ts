import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { RoamDrive, roamStart } from '../src/roam-drive'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const empty={wet:()=>false,inYard:()=>false}
const mazda=cars[0]
function drive(run:RoamDrive,seconds:number,controls:Partial<Drive>,hz=60) {
  const input:Drive={throttle:0,brake:0,steer:0,boost:false,reset:false,clutch:0,
    shiftDown:false,shiftUp:false,handbrake:false,...controls}
  for(let i=0;i<seconds*hz;i++) run.update(1/hz,input)
}

test('all garage builds leave Brekka under their own power',()=>{
  const land=terrainFor(road624)
  assert.ok(!land.wet(roamStart.x,roamStart.z) && !land.inYard(roamStart.x,roamStart.z))
  for(const car of cars) {
    const run=new RoamDrive(land,car,makeTune(car))
    assert.deepEqual({x:run.x,z:run.z},roamStart)
    drive(run,1,{throttle:1})
    assert.ok(Math.abs(run.speed-car.acceleration)<.001,car.id)
    assert.ok(run.x>roamStart.x+3)
    drive(run,1,{handbrake:true})
    assert.equal(run.speed,0)
    drive(run,.2,{brake:1})
    assert.equal(run.speed,0)
    drive(run,1,{brake:1})
    assert.ok(run.speed<0)
  }
})

test('steering is free in both directions and independent of frame cadence',()=>{
  for(const hz of [30,60,120]) {
    const left=new RoamDrive(empty,mazda,makeTune(mazda))
    const right=new RoamDrive(empty,mazda,makeTune(mazda))
    drive(left,2,{throttle:1,steer:-.27},hz)
    drive(right,2,{throttle:1,steer:.27},hz)
    assert.ok(left.z<roamStart.z-1 && right.z>roamStart.z+1)
    assert.ok(Math.abs(left.x-right.x)<.001)
    assert.ok(Math.abs(left.speed-2*mazda.acceleration)<.001)
  }
})

test('nitro follows the selected bottle, empties and recharges off boost',()=>{
  const shot=new RoamDrive(empty,mazda,{...makeTune(mazda),nitrous:'shot'})
  const twin=new RoamDrive(empty,mazda,{...makeTune(mazda),nitrous:'twin'})
  for(const run of [shot,twin])drive(run,2,{throttle:1,boost:true})
  assert.ok(shot.speed>twin.speed && shot.nitro<twin.nitro)
  drive(shot,2,{throttle:1,boost:true})
  assert.ok(!shot.boosting && shot.nitro<.1)
  const remaining=shot.nitro
  drive(shot,2,{throttle:1})
  assert.ok(shot.nitro>remaining)
})

test('the bridge carries a free driver over Áin, reset returns to dry 624',()=>{
  const land=terrainFor(road624)
  const run=new RoamDrive(land,mazda,makeTune(mazda))
  const entry=road624.at(bridge-10)
  run.x=entry.position.x
  run.z=entry.position.z
  run.yaw=Math.atan2(entry.forward.x,-entry.forward.z)
  run.speed=10
  drive(run,1.3,{throttle:1})
  assert.ok(run.speed>20)
  assert.ok(Math.hypot(run.x-road624.at(bridge+11).position.x,run.z-road624.at(bridge+11).position.z)<1)
  drive(run,1/60,{reset:true})
  assert.equal(run.speed,0)
  assert.ok(run.recovered && !land.wet(run.x,run.z) && land.nearbyRoad(run.x,run.z)<.1)
  assert.ok(Math.hypot(run.x-entry.position.x,run.z-entry.position.z)<75)
})

test('driving into a blocked yard never enters it and recovers automatically',()=>{
  const obstruction={wet:()=>false,inYard:(x:number,z:number)=>x>roamStart.x+1 && Math.abs(z)<10}
  const run=new RoamDrive(obstruction,mazda,makeTune(mazda))
  for(let i=0;i<120 && !run.recovered;i++) {
    drive(run,1/60,{throttle:1})
    assert.ok(!obstruction.inYard(run.x,run.z))
  }
  assert.ok(run.recovered)
  assert.equal(run.speed,0)
})
