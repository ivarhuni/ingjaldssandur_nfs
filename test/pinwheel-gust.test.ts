import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { raceFestival } from '../src/race-festival'
import { racingTracks, tracks } from '../src/tracks'
import { makeWorld, rewindSun, updateWorld } from '../src/world'

const track=racingTracks.find(t=>t.id==='astun')!
const car=cars[0], tune=makeTune(car)
const peaks=[286,317,353,406]

test('only local three-lap Ástún grids get the pinwheel gust',()=>{
  const race=new Race(track,car,tune,false,'rookie')
  assert.ok(race.pinwheelGust)
  const cup=new Race({...track},car,tune,false,'pro',0,false,race.racers.slice(1).map(r=>r.car))
  assert.ok(cup.pinwheelGust)
  race.bindNetworkItems(race.items,0)
  assert.ok(!race.pinwheelGust)
  for(const t of [tracks.find(t=>t.id==='astun')!,racingTracks[0],{...track,laps:1}])
    assert.ok(!new Race(t,car,tune,false,'rookie').pinwheelGust)
  assert.ok(!new Race(track,car,tune,false,'club',1).pinwheelGust)
  assert.ok(!new Race(track,car,tune,false,'club',0,false,cars.slice(1,4)).pinwheelGust)
})

test('the larger pair open on lap two, then all four take a half turn in order on lap three',()=>{
  const fair=raceFestival(track,'day',()=>0)!
  const wheels=fair.root.getObjectsByProperty('name','Eight folded petals') as Mesh[]
  assert.equal(wheels.length,4)
  for(const [i,wheel] of wheels.entries()){
    fair.update(0)
    const size=wheel.scale.x
    for(const lap of [1,2,3]){
      const active=lap===3 || (lap===2 && (i===1 || i===2))
      for(const offset of [-30,-15,0,15,30]){
        const distance=(lap-1)*track.length+peaks[i]+offset
        fair.update(5,distance)
        const wind=wheel.rotation.z
        fair.update(5,distance,undefined,true)
        const turn=wind-wheel.rotation.z
        if(!active || offset===-30){
          assert.equal(turn,0)
          assert.equal(wheel.scale.x,size)
        } else if(offset===30){
          assert.ok(Math.abs(turn-Math.PI)<1e-9)
          assert.equal(wheel.scale.x,size)
        } else if(offset===0){
          assert.ok(Math.abs(turn-Math.PI/2)<1e-9)
          assert.ok(wheel.scale.x>size)
        } else {
          assert.ok(offset<0 ? turn>0 && turn<Math.PI/2 : turn>Math.PI/2 && turn<Math.PI)
          assert.ok(wheel.scale.x>size)
        }
      }
    }
  }
})

test('the live gust follows the displayed distance and clears on replay, reduced motion and retry',()=>{
  const race=new Race(track,car,tune,false,'rookie')
  const world=makeWorld(track,'aurora')
  const wheel=world.getObjectByName('Eight folded petals')!
  const pose=()=>[wheel.scale.x,wheel.rotation.x,wheel.rotation.z]
  const still=pose(), distance=2*track.length+peaks[0]
  updateWorld(world,.04,true,distance)
  const ambient=pose()
  updateWorld(world,0,true,distance,race)
  const gust=pose()
  assert.ok(gust[0]>ambient[0])
  updateWorld(world,0,true,distance,race)
  assert.deepEqual(pose(),gust)
  updateWorld(world,0,true,distance)
  assert.deepEqual(pose(),ambient)
  updateWorld(world,.04,false,distance,race)
  assert.deepEqual(pose(),still)
  updateWorld(world,0,true,distance,race)
  rewindSun(world)
  assert.deepEqual(pose(),still)
})
