import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { descentDrives } from '../src/descent-drives'
import { isIcelandic, setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { RoamDiscoveries, roamFindName, roamFinds, roamZones } from '../src/roam-discoveries'
import { RoamDrive, roamStart } from '../src/roam-drive'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const land=terrainFor(road624)
const treasures=roamFinds.filter(f=>f.kind==='treasure')
const travel=(p:{x:number,z:number})=>({x:p.x,z:p.z,nitro:0,recovered:false})
function savedTrip() {
  const slots=new Map<string,string>()
  const open=()=>new RoamDiscoveries(()=>({
    getItem:k=>slots.get(k)??null,
    setItem:(k,v)=>{slots.set(k,v)},
  }))
  return {open,slots}
}

test('every Free Roam prize has room to approach without touching houses, water or another trigger',()=>{
  assert.equal(new Set(roamFinds.map(f=>f.id)).size,roamFinds.length)
  assert.ok(roamZones.length>=7)
  for(const zone of roamZones)assert.equal(treasures.filter(t=>t.zone===zone.id).length,1)
  for(const f of roamFinds) {
    assert.ok(roamZones.some(zone=>zone.id===f.zone))
    assert.ok(!land.inYard(f.x,f.z,f.radius),f.id)
    for(let i=-f.radius;i<=f.radius;i++)for(let j=-f.radius;j<=f.radius;j++) {
      if(i*i+j*j<=f.radius**2)assert.ok(!land.wet(f.x+i,f.z+j),f.id)
    }
    for(const p of roamFinds)if(p!==f)assert.ok(Math.hypot(f.x-p.x,f.z-p.z)>f.radius+p.radius,f.id)
  }
})

test('the meadow approaches to the treasures connect to the public road on dry ground',()=>{
  // The through road and its bridge are exercised by free-drive and valley-drive.
  function spur(zone:string,station:number,...points:number[][]) {
    const start=road624.at(station).position
    const goal=treasures.find(f=>f.zone===zone)!
    let x=start.x,z=start.z
    for(const [a,b] of [...points,[goal.x,goal.z]]) {
      const steps=Math.ceil(Math.hypot(a-x,b-z))
      for(let i=0;i<=steps;i++) {
        const u=x+(a-x)*i/steps,v=z+(b-z)*i/steps
        assert.ok(!land.inYard(u,v) && !land.wet(u,v),zone)
      }
      x=a;z=b
    }
  }
  spur('brekka',5980,[141,220],[115,92])
  spur('hraun',6230,...descentDrives[0].points.slice(1,-1),[64,688],[82,700])
  spur('alfadalur',7000)
  spur('vonarland',7300,[-687,-769])
  spur('astun',7800,[-635,-1262])
  spur('airport',8200)
  spur('saebol',8910,[-695,-2397],[-754,-2408],[-831,-2420])
})

test('just accelerating from Brekka reveals a ride, a star and the first treasure off the road',()=>{
  const gas:Drive={throttle:1,steer:0,brake:0,clutch:0,handbrake:false,boost:false,
    shiftUp:false,shiftDown:false,reset:false}
  for(const car of cars) {
    const run=new RoamDrive(land,car,makeTune(car))
    const game=savedTrip().open(),events:string[]=[]
    for(let i=0;i<300 && !game.count;i++) {
      run.update(1/30,gas)
      const hit=game.update(1/30,run)
      if(hit)events.push(hit.kind)
    }
    assert.deepEqual(events,['quad','star','treasure'],car.id)
    assert.ok(game.unlocked('quad') && !game.unlocked('six') && land.roadEdge(run.x,run.z)>12)
  }
})

test('treasures and first ride discoveries persist independently of races, story and renewable rewards',()=>{
  const {open,slots}=savedTrip(), game=open()
  assert.equal(game.nearest(roamStart.x,roamStart.z)?.zone,'brekka')
  for(const f of roamFinds) {
    assert.equal(game.update(.1,travel(f)),f)
    assert.equal(game.update(.1,travel(f)),undefined)
  }
  assert.deepEqual([...slots.keys()],['sandur.roam.discoveries.v1'])
  const again=open()
  assert.equal(again.count,again.total)
  assert.equal(again.total,roamZones.length)
  assert.equal(again.nearest(0,0),undefined)
  assert.ok(again.unlocked('quad') && again.unlocked('six'))
  assert.equal(again.streak,0)
  for(const f of roamFinds) {
    assert.equal(again.available(f),f.kind!=='treasure')
    if(f.kind!=='nitro' && f.kind!=='star')assert.equal(again.update(.1,travel(f)),undefined)
  }
})

test('stars build a streak, nitro refills the bottle and neither can be collected repeatedly while parked',()=>{
  const game=savedTrip().open(), star=roamFinds.find(f=>f.kind==='star')!
  const tank=roamFinds.find(f=>f.kind==='nitro')!
  const car=travel(star)
  assert.equal(game.update(.1,car),star)
  assert.equal(car.nitro,.25)
  assert.equal(game.update(16,car),undefined)
  assert.ok(!game.available(star))
  Object.assign(car,{x:tank.x,z:tank.z})
  assert.equal(game.update(.1,car),tank)
  assert.equal(car.nitro,1)
  assert.equal(game.update(.1,travel(star)),star)
  assert.equal(game.streak,2)
  game.update(21,travel(roamStart))
  assert.equal(game.streak,0)
  assert.ok(game.available(star) && game.available(tank))
  assert.equal(game.count,0)
})

test('swept through a star at speed counts, recovery and paused frames do not',()=>{
  const game=savedTrip().open(), star=roamFinds.find(f=>f.kind==='star')!
  const car={...travel(star),x:star.x-10,z:star.z+star.radius-1}
  assert.equal(game.update(.1,car),undefined)
  car.x+=20
  car.recovered=true
  assert.equal(game.update(.1,car),undefined)
  car.recovered=false
  assert.equal(game.update(0,car),undefined)
  car.x-=20
  assert.equal(game.update(.1,car),star)
})

test('corrupt or blocked storage keeps discoveries playable and reward names follow the current language',()=>{
  for(const text of ['{','{}','["unknown","quad",null,"brekka-star-0"]']) {
    const game=new RoamDiscoveries(()=>({getItem:()=>text,setItem:()=>{throw Error()}}))
    assert.equal(game.count,0)
    assert.ok(!game.unlocked('quad'))
    assert.equal(game.update(.1,travel(treasures[0])),treasures[0])
    assert.equal(game.count,1)
  }
  const previous=isIcelandic()?'is':'en'
  try {
    setLanguage('is')
    const names=roamFinds.map(roamFindName)
    assert.equal(new Set(treasures.map(roamFindName)).size,roamZones.length)
    setLanguage('en')
    for(const [i,f] of roamFinds.entries())assert.notEqual(roamFindName(f),names[i])
  } finally {setLanguage(previous)}
})
