import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { TrackPowers } from '../src/track-powers'
import { makeVehicle } from '../src/vehicle'
import { itemTime, RaceItems } from '../src/race-items'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { jetTime } from '../src/item-jet'
import { balebomb } from '../src/item-balebomb'
import { balebombShow } from '../src/item-balebomb-show'
import { jet } from '../src/item-jet'
import { jetShow } from '../src/item-jet-show'
import { turbo } from '../src/item-turbo'
import { turboShow } from '../src/item-turbo-show'
import { wave } from '../src/item-wave'
import { waveShow } from '../src/item-wave-show'
import { onRoster } from './item-roster'

const airport=racingTracks.find(t=>t.id==='airport')!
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


test('Þotuhreyfill burns 3.1 s at today\'s afterburner thrust and replaces today\'s jet',()=>on(()=>{
  assert.equal(jetTime.burn,itemTime.jet)
  const racers=[driver(400,0,40)]
  const items=new RaceItems(airport,racers)
  assert.ok(items.availableKinds.includes('jet'))
  items.states[0].held='jet'
  items.step(dt,press)
  assert.equal(items.turboDuration,itemTime.jet)
  assert.equal(items.states[0].active,'jet')
  assert.ok(items.states[0].activeLeft>3.09)
}))

test('the jet wash spins a tailgater once per use and leaves cars outside the 12 by 3 m cone alone',()=>on(()=>{
  const racers=[driver(400,0,40),driver(392,0,40),driver(380,0,40),driver(392,3,40),driver(404,0,40)]
  const items=new RaceItems(airport,racers)
  items.states[0].held='jet'
  const seen=new Set<number>()
  drive(items,racers,dt,press)
  for(let tick=0;tick<300;tick++){drive(items,racers,dt);hits(items,1,seen)}
  assert.equal(seen.size,1)
  for(const other of [2,3,4])assert.equal(hits(items,other,new Set()).size,0,String(other))
}))

test('a car that enters the wash during the burn spins; an assisted driver bounces instead',()=>on(()=>{
  for(const assisted of [false,true]){
    // The jet car speeds up under its own boost; this one closes faster.
    const racers=[driver(400,0,40),driver(370,0,95)]
    const items=new RaceItems(airport,racers,'club',true,[false,assisted])
    items.states[0].held='jet'
    drive(items,racers,dt,press)
    const reactions:string[]=[]
    for(let tick=0;tick<360;tick++){
      drive(items,racers,dt)
      for(const e of items.events)if(e.kind==='hit' && e.racer===1 && !reactions.includes(e.id+' '+e.reaction))reactions.push(e.id+' '+e.reaction)
    }
    assert.equal(reactions.length,1)
    assert.ok(reactions[0].endsWith(assisted ? 'bounce' : 'spin'),reactions[0])
  }
}))

test('a tailgater held in the wash for the whole burn spins once and is never struck again',()=>on(()=>{
  const racers=[driver(400,0,40),driver(392,0,40)]
  const items=new RaceItems(airport,racers)
  items.states[0].held='jet'
  const seen=new Set<number>(), blocks=new Set<number>()
  drive(items,racers,dt,press)
  for(let tick=0;tick<400;tick++){
    drive(items,racers,dt)
    racers[1].distance=racers[0].distance-8
    racers[1].lateral=0
    hits(items,1,seen)
    for(const e of items.events)if(e.kind==='block' && e.racer===1)blocks.add(e.id)
  }
  assert.equal(seen.size,1)
  assert.equal(blocks.size,0)
}))

test('each use spins a tailgater again',()=>on(()=>{
  const racers=[driver(400,0,40),driver(392,0,40)]
  const items=new RaceItems(airport,racers)
  const seen=new Set<number>()
  for(let use=0;use<2;use++){
    items.states[0].held='jet'
    drive(items,racers,dt,press)
    for(let tick=0;tick<384;tick++){drive(items,racers,dt);hits(items,1,seen)}
    racers[1].distance=racers[0].distance-8
    racers[1].lateral=0
  }
  assert.equal(seen.size,2)
}))

test('the pods ride the roof while held, and the afterburners and wash show only while it burns',()=>on(()=>{
  const fx=new TrackPowers(airport,'day')
  const race=new Race(airport,cars[0],makeTune(cars[0]),false,'club')
  race.countdown=0
  const roots=race.racers.map(r=>makeVehicle(r.car,makeTune(r.car)).root)
  fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
  fx.update(race,race,true,true)
  const frames=(n=2)=>{for(let i=0;i<n;i++){race.time+=1/60;fx.update(race,race,true)}}
  const holder=fx.root.children.find(node=>node.name.startsWith('Weapon mounts'))!
  const mount=holder.children.find(node=>node.name==='jet mount')!
  const shown=()=>{
    const lit:boolean[]=[]
    mount.traverse(node=>{if(["Jet afterburner","Jet wash chevrons"].includes(node.name))lit.push(node.visible)})
    return lit
  }
  Object.assign(race.items.states[0],{held:'jet',rolling:0})
  frames()
  assert.ok(holder.visible && mount.visible)
  assert.ok(shown().length>=2 && shown().every(on=>!on),String(shown()))
  Object.assign(race.items.states[0],{held:null,active:'jet',activeLeft:1.5})
  frames()
  assert.ok(mount.visible && shown().every(on=>on),String(shown()))
  Object.assign(race.items.states[0],{active:null,activeLeft:0})
  // It folds itself away first.
  frames(90)
  assert.ok(!holder.visible)
}))
