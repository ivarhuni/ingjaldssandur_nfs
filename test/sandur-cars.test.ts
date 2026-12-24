import assert from 'node:assert/strict'
import test from 'node:test'
import { engineSpec } from '../src/audio'
import { brandBadge } from '../src/brand-badge'
import { cars, hasTallCab, isTractor, makeTune } from '../src/cars'
import { options, paintSample } from '../src/garage'
import type { DriverId } from '../src/driver-roster'
import { CircuitHost } from '../src/network-circuit-sim'
import { plateNames } from '../src/plates'
import { readProfile } from '../src/profile'
import { Race } from '../src/race'
import { roadRim } from '../src/road-rims'
import { rearFootprints } from '../src/spray'
import { racingTracks, tracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

const lundi=cars.find(c=>c.id==='lundi')!,toggi=cars.find(c=>c.id==='toggi')!

test('the two Sandur builds keep separate garage saves, plates, castings and voices',()=>{
  assert.deepEqual([lundi,toggi].map(c=>[c.make,c.model,c.year,c.paint,c.accent,c.topSpeed]),[
    ['Sandur','Lundi',2026,'#19bbe5','#ff6823',235],
    ['Sandur','Toggi',1977,'#ffb720','#00616b',211],
  ])
  assert.deepEqual([plateNames.lundi,plateNames.toggi],['Aron Máni','Jói Afi'])
  assert.deepEqual([lundi,toggi].map(hasTallCab),[false,true])
  assert.deepEqual([lundi,toggi].map(c=>engineSpec(c.id).pulses.length),[3,6])
  assert.deepEqual([lundi,toggi].map(c=>roadRim(c.id)?.lugs),[5,8])
  assert.equal(brandBadge(lundi),brandBadge(toggi))
  assert.match(brandBadge(lundi),/<path /)
  for(const car of [lundi,toggi]) {
    assert.ok(!isTractor(car))
    assert.deepEqual(options(car,'cab'),[])
    assert.doesNotMatch(paintSample(car.paint)+paintSample(car.accent),/Factory|Upprunalegur/)
    const p=readProfile(JSON.stringify({car:car.id,tunes:{[car.id]:{kit:'rally',finish:'bronze'}}}))
    assert.equal(p.car,car.id)
    assert.deepEqual(p.tunes[car.id],{...makeTune(car),kit:'rally',finish:'bronze'})
  }
})

test('both Sandur vehicles can share a LAN grid and throw gravel from the actual rear tyre centres',()=>{
  const host=new CircuitHost(racingTracks[0],[lundi,toggi])
  assert.deepEqual(host.drivers.map(r=>r.player.car.id),['lundi','toggi'])
  for(const car of [lundi,toggi]) {
    const {axles}=makeVehicle(car,makeTune(car))
    const [rear,x,width]=rearFootprints[car.id]
    assert.equal(axles.rear,rear)
    assert.ok(axles.rearTyre)
    assert.ok(Math.abs(axles.rearTyre.x-x)<1e-6)
    assert.equal(axles.rearTyre.width,width)
  }
})

test('assisted Brekka starts with the people who own the machines, and the new builds can start a full grid',()=>{
  const race=(car:typeof lundi)=>new Race(racingTracks[0],car,makeTune(car),false,'rookie',0,true)
  assert.deepEqual(race(cars[0]).racers.map(r=>r.car.id),[
    'cx30','legacy01','volvo','corolla','legacy03','massey','rover',
    'massey-rally','massey-super','lancer','motorbike','massey-rod',
  ])
  for(const car of [lundi,toggi]) {
    const start=race(car)
    assert.equal(start.player.car,car)
    assert.equal(new Set(start.racers.map(r=>r.car.id)).size,12)
  }
})

test('scenic grids keep their original rivals, and on full grids the new cars are lent to whoever finds his own taken',()=>{
  const start=(routes:typeof tracks,site:string,id:string,driver?:DriverId)=>{
    const track=routes.find(t=>t.id===site)!,car=cars.find(c=>c.id===id)!
    return new Race(track,car,makeTune(car),false,'pro',0,false,undefined,undefined,false,undefined,driver)
  }
  const grid=(...at:Parameters<typeof start>)=>start(...at).racers.map(r=>r.car.id)
  assert.deepEqual(grid(tracks,'saebol','massey-rally'),['massey-rally','massey-super','legacy01','corolla'])
  assert.deepEqual(grid(tracks,'saebol-3','cx3'),['cx3','massey-max','motorbike','cx30'])
  assert.ok(grid(tracks,'saebol','lundi').includes('toggi'))
  assert.ok(grid(tracks,'saebol','toggi').includes('lundi'))
  // Aron took the CX-3, so Halla comes in the yellow truck. She took his CX-30, so he comes in the puffin.
  for(const [car,driver,who,lent] of [['cx3','aron','halla','toggi'],['cx30','halla','aron','lundi']] as const) {
    const race=start(racingTracks,'saebol',car,driver),seat=race.crew.indexOf(who)
    assert.equal(race.racers.length,12)
    assert.equal(race.racers[seat]?.car.id,lent)
  }
})
