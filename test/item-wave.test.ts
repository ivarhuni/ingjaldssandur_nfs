import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { TrackPowers } from '../src/track-powers'
import { makeVehicle } from '../src/vehicle'
import { RaceItems } from '../src/race-items'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { balebomb } from '../src/item-balebomb'
import { balebombShow } from '../src/item-balebomb-show'
import { jet } from '../src/item-jet'
import { jetShow } from '../src/item-jet-show'
import { turbo } from '../src/item-turbo'
import { turboShow } from '../src/item-turbo-show'
import { wave } from '../src/item-wave'
import { waveShow } from '../src/item-wave-show'
import { onRoster } from './item-roster'

const saebol=racingTracks.find(t=>t.id==='saebol')!
const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const driver=(distance:number,lateral=0,speed=36)=>({distance,lateral,speed,finished:null})
// Only this slice's weapons and shows, whatever else the rosters hold.
const on=<T>(run:()=>T)=>onRoster([balebomb,wave,jet,turbo],[balebombShow,waveShow,jetShow,turboShow],run)
// Steps the race and moves each car on at its own speed.
function drive(items:RaceItems, racers:{distance:number,speed:number}[], seconds:number, first:Drive=go) {
  for(let tick=0;tick<Math.round(seconds/dt);tick++){
    items.step(dt,tick ? go : first)
    for(const racer of racers)racer.distance+=racer.speed*dt
  }
}
const hits=(items:RaceItems, racer:number, seen:Set<number>)=>{
  for(const e of items.events)if(e.kind==='hit' && e.racer===racer)seen.add(e.id)
  return seen
}


test('Alda surfs a 2.5 s boost with no magnet and replaces today\'s wave on Sæból',()=>on(()=>{
  const racers=[driver(160,0,40)]
  const items=new RaceItems(saebol,racers)
  assert.ok(items.availableKinds.includes('wave'))
  items.states[0].held='wave'
  items.step(dt,press)
  const s=items.states[0]
  assert.ok(s.turbo>2.49 && s.turbo<=2.5,String(s.turbo))
  assert.equal(items.turboDuration,2.5)
  assert.equal(s.magnet,0)
  assert.equal(s.active,'wave')
  assert.ok(s.activeLeft>2.49)
}))

test('the crest bounces a car it touches once per use and never spins it',()=>on(()=>{
  const racers=[driver(160,0,40),driver(161,3,40),driver(161,-7,40)]
  const items=new RaceItems(saebol,racers)
  items.states[0].held='wave'
  const seen=new Set<number>(), splashes=new Set<number>()
  drive(items,racers,dt,press)
  for(let tick=0;tick<300;tick++){
    drive(items,racers,dt)
    hits(items,1,seen)
    for(const e of items.events)if(e.kind==='blast' && e.item==='wave')splashes.add(e.id)
    assert.notEqual(items.states[1].reaction?.kind,'spin')
  }
  assert.equal(seen.size,1)
  assert.equal(splashes.size,1)
  assert.equal(hits(items,2,new Set()).size,0)
  assert.equal(items.states[2].reaction,null)
  // Shoved away from the surfer.
  assert.ok(racers[1].lateral>3.9,String(racers[1].lateral))
}))

test('an assisted driver in the crest bounces too, never locked',()=>on(()=>{
  const racers=[driver(160,0,40),driver(161,-2.5,40)]
  const items=new RaceItems(saebol,racers,'club',true,[false,true])
  items.states[0].held='wave'
  drive(items,racers,dt,press)
  drive(items,racers,dt*3)
  const hit=items.events.find(e=>e.kind==='hit' && e.racer===1)
  assert.equal(hit?.reaction,'bounce')
  assert.equal(items.states[1].reaction?.soft,true)
}))

test('a car past the bow or behind the tail stays dry; the next use can shove again',()=>on(()=>{
  // The surfer speeds up: the car ahead pulls away faster, the one behind drops back.
  const racers=[driver(160,0,40),driver(170,0,95),driver(154,0,20),driver(160,2,40)]
  const items=new RaceItems(saebol,racers)
  items.states[0].held='wave'
  const seen=[new Set<number>(),new Set<number>(),new Set<number>(),new Set<number>()]
  drive(items,racers,dt,press)
  for(let tick=0;tick<120;tick++){drive(items,racers,dt);for(const j of [1,2,3])hits(items,j,seen[j])}
  assert.equal(seen[1].size,0)
  assert.equal(seen[2].size,0)
  assert.equal(seen[3].size,1)
  drive(items,racers,2)
  racers[3].distance=racers[0].distance
  racers[3].lateral=2
  items.states[3].immune=0
  items.states[0].held='wave'
  drive(items,racers,dt,press)
  for(let tick=0;tick<3;tick++){drive(items,racers,dt);hits(items,3,seen[3])}
  assert.equal(seen[3].size,2)
}))

test('the board rides the roof while held, and the crest shows only while Alda runs',()=>on(()=>{
  const fx=new TrackPowers(saebol,'day')
  const race=new Race(saebol,cars[0],makeTune(cars[0]),false,'club')
  race.countdown=0
  const roots=race.racers.map(r=>makeVehicle(r.car,makeTune(r.car)).root)
  fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
  fx.update(race,race,true,true)
  const frames=()=>{for(let i=0;i<2;i++){race.time+=1/60;fx.update(race,race,true)}}
  const holder=fx.root.children.find(node=>node.name.startsWith('Weapon mounts'))!
  const mount=holder.children.find(node=>node.name==='wave mount')!
  const shown=()=>{
    const lit:boolean[]=[]
    mount.traverse(node=>{if(["Wave crest"].includes(node.name))lit.push(node.visible)})
    return lit
  }
  Object.assign(race.items.states[0],{held:'wave',rolling:0})
  frames()
  assert.ok(holder.visible && mount.visible)
  assert.ok(shown().length>=1 && shown().every(on=>!on),String(shown()))
  Object.assign(race.items.states[0],{held:null,active:'wave',activeLeft:1.5})
  frames()
  assert.ok(mount.visible && shown().every(on=>on),String(shown()))
  Object.assign(race.items.states[0],{active:null,activeLeft:0})
  frames()
  assert.ok(shown().every(on=>!on),'the crest falls at once')
  // The rack folds away within a second.
  for(let i=0;i<30;i++)frames()
  assert.ok(!holder.visible)
}))
