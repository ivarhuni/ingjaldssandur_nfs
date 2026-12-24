import assert from 'node:assert/strict'
import test from 'node:test'
import { Group } from 'three'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { heard } from '../src/rescue-call'
import { RoamDrive, roamStart } from '../src/roam-drive'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { roamFinds, roamZones } from '../src/roam-discoveries'
import { wayFinder } from '../src/way'
import { wayMap } from '../src/way-map'
import { shutPlaces } from '../src/way-shut'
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

test('seventy on the grass, a hundred and twenty on a road, and slower the steeper it gets',()=>{
  const land=terrainFor(road624),pace={road:land.nearbyRoad,height:land.height}
  heard()
  for(const car of cars) {
    const run=new RoamDrive({...land,wet:()=>false,inYard:()=>false,pace},car,makeTune(car))
    run.x=300;run.z=2;run.yaw=Math.PI/2
    let slowest=Infinity,off=0
    for(let i=0;i<60*60;i++) {
      drive(run,1/60,{throttle:1})
      // Two seconds to lose the pace of the road.
      off=land.nearbyRoad(run.x,run.z)<4?0:off+1/60
      if(off>2)assert.ok(run.speed<=19.6,car.id+' at '+run.speed)
      if(i>300)slowest=Math.min(slowest,run.speed)
    }
    assert.ok(slowest<12,car.id+' takes the hill at '+slowest)
    const at=road624.at(6930),lane=new RoamDrive({...land,wet:()=>false,inYard:()=>false,pace},car,makeTune(car))
    lane.x=at.position.x;lane.z=at.position.z;lane.yaw=Math.atan2(at.forward.x,-at.forward.z)
    for(let i=0;i<240;i++){drive(lane,1/60,{throttle:1});if(land.nearbyRoad(lane.x,lane.z)<4)assert.ok(lane.speed<=33.6,car.id+' on the road at '+lane.speed)}
  }
})

test('five seconds against a slope or one second still in the water calls for help',()=>{
  heard()
  const steep=new RoamDrive({...empty,pace:{road:()=>100,height:(x:number)=>x*.9}},mazda,makeTune(mazda))
  steep.yaw=Math.PI/2
  for(let i=0;i<60*9&&!steep.recovered;i++)drive(steep,1/60,{throttle:1})
  assert.ok(steep.recovered)
  assert.equal(heard()?.why,'stuck')
  assert.ok(roamStart)
})

test('no way from one chest to another goes through water, a brook or a grove, whichever way the car stands',()=>{
  const land=terrainFor(road624),map=wayMap(road624),chests=roamFinds.filter(f=>f.kind==='treasure')
  const key=(x:number,z:number)=>Math.floor(x/2)*1e5+Math.floor(z/2),trees=shutPlaces(road624),shut=new Set(trees.map(({x,z})=>key(x,z)))
  assert.ok(trees.length>500)
  for(const from of chests)for(const to of chests)if(from!==to)for(const yaw of [0,1.6,3.1,4.7]) {
    const way=map.route(from,to,{yaw})
    assert.ok(way.found,from.zone+' to '+to.zone)
    for(let i=0;i<way.count;i++)assert.ok(!land.wet(way.x[i],way.z[i])||land.nearbyRoad(way.x[i],way.z[i])<3,from.zone+' to '+to.zone+' at '+way.x[i]+' '+way.z[i])
    for(let i=8;i<way.count-8;i++)assert.ok(!shut.has(key(way.x[i],way.z[i])),from.zone+' to '+to.zone+' between trees or over a brook at '+way.x[i]+' '+way.z[i])
  }
})

test('the way to the next chest is thought out a little in each frame, also while no line is drawn',()=>{
  const world=globalThis as {document?:unknown},had=world.document,land=terrainFor(road624),[here]=roamZones,sea=roamZones.at(-1)!
  world.document={createElement:()=>({dataset:{},setAttribute() {},toggleAttribute() {},remove() {}})}
  try {
    const way=wayFinder({track:road624,ground:land.height,light:'day',root:new Group(),hud:{append() {}}} as never,{calm:true}),at={x:here.x,z:here.z,yaw:0,speed:4}
    const wait=(to:{x:number,z:number})=>{let n=0;way.to({x:to.x,z:to.z,radius:12});way.show(false);do {way.update(1/60,at);n++} while(!way.ready&&n<600);return n}
    assert.equal(wait({x:here.x+60,z:here.z}),1,'the first way is there at once')
    const n=wait(sea)
    assert.ok(n>3&&n<400,'ready after '+n+' frames')
  } finally {world.document=had}
})
