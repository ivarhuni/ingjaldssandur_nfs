import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Chase } from '../src/chase'
import { itemBehaviours, showsWeapon } from '../src/item-behaviours'
import { Race } from '../src/race'
import { Motion } from '../src/replay'
import { SplitRace } from '../src/split-race'
import { itemTime, RaceItems } from '../src/race-items'
import { TrackPowers } from '../src/track-powers'
import { racingTracks, tracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { makeVehicle } from '../src/vehicle'
import { turboTime } from '../src/item-turbo'
import { balebomb } from '../src/item-balebomb'
import { balebombShow } from '../src/item-balebomb-show'
import { jet } from '../src/item-jet'
import { jetShow } from '../src/item-jet-show'
import { turbo } from '../src/item-turbo'
import { turboShow } from '../src/item-turbo-show'
import { wave } from '../src/item-wave'
import { waveShow } from '../src/item-wave-show'
import { onRoster } from './item-roster'

const brekka=racingTracks.find(t=>t.id==='brekka')!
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


test('Túrbó is today\'s single 2.2 s boost, its flames lit for the boost',()=>on(()=>{
  assert.equal(turboTime.boost,itemTime.turbo)
  const racers=[driver(160,0,40),driver(170,0,40),driver(180,0,40)]
  const items=new RaceItems(brekka,racers)
  items.states[0].held='turbo'
  items.step(dt,press)
  const s=items.states[0]
  assert.ok(s.turbo>2.19 && s.turbo<=2.2)
  assert.equal(items.turboDuration,2.2)
  assert.equal(s.charges,0)
  assert.equal(s.held,null)
  assert.equal(s.active,'turbo')
  assert.ok(s.activeLeft>2.19)
}))

test('a separated last place gets the 6.5 s recovery boost and flames for all of it',()=>on(()=>{
  const racers=[driver(100,0,40),driver(300,0,40),driver(320,0,40)]
  const items=new RaceItems(brekka,racers)
  items.states[0].held='turbo'
  items.step(dt,press)
  assert.equal(items.turboDuration,turboTime.recovery)
  assert.ok(items.states[0].activeLeft>6.4)
}))

test('spending it never shortens a longer boost, and it clears mud and slip',()=>on(()=>{
  const racers=[driver(160,0,40),driver(170,0,40),driver(180,0,40)]
  const items=new RaceItems(brekka,racers)
  Object.assign(items.states[0],{held:'turbo',turbo:4,slow:1,slip:.5})
  items.step(dt,press)
  assert.ok(items.states[0].turbo>3.9)
  assert.equal(items.states[0].slow,0)
  assert.equal(items.states[0].slip,0)
}))

test('circuits run the weapon; the Training Ground keeps today\'s turbo',()=>on(()=>{
  assert.equal(itemBehaviours.get('turbo'),turbo)
  assert.notEqual(itemBehaviours.get('turbo',true),turbo)
  assert.ok(showsWeapon('turbo') && !showsWeapon('turbo',true))
  for(const t of racingTracks)assert.ok(new RaceItems(t,[driver(160)]).availableKinds.includes('turbo'),t.id)
}))

test('the bottles sit on the roof while held and light their flames while the turbo runs',()=>on(()=>{
  const fx=new TrackPowers(brekka,'day')
  const race=new Race(brekka,cars[0],makeTune(cars[0]),false,'club')
  race.countdown=0
  const roots=race.racers.map(r=>makeVehicle(r.car,makeTune(r.car)).root)
  fx.bindCars(roots.map((root,i)=>({root,id:race.racers[i].car.id})))
  fx.update(race,race,true,true)
  const frames=(n=2)=>{for(let i=0;i<n;i++){race.time+=1/60;fx.update(race,race,true)}}
  const holder=fx.root.children.find(node=>node.name.startsWith('Weapon mounts'))!
  const bottles=holder.children.find(node=>node.name==='turbo mount')!
  const flames=()=>{
    const lit:boolean[]=[]
    bottles.traverse(node=>{if(node.name==='Boost flame')lit.push(node.visible)})
    return lit
  }
  Object.assign(race.items.states[0],{held:'turbo',rolling:0})
  frames()
  assert.ok(holder.visible && bottles.visible)
  assert.deepEqual(flames(),[false,false])
  Object.assign(race.items.states[0],{held:null,active:'turbo',activeLeft:1.5})
  frames()
  assert.ok(bottles.visible)
  assert.deepEqual(flames(),[true,true])
  Object.assign(race.items.states[0],{active:null,activeLeft:0})
  // It folds itself away first.
  frames(90)
  assert.ok(!holder.visible)
}))

test('an item boost pulls the chase lens at least 4 degrees and raises the speed streaks in the view the game draws',()=>{
  const airfield=tracks.find(t=>t.id==='airport')!
  const frame=airfield.at(20), ahead=airfield.at(34)
  // Solo races and both split seats draw Motion's interpolated view, not the race.
  const run=(turbo:number, seat:0|1)=>{
    const first=new Race(airfield,cars[0],makeTune(cars[0]),false,'club',0,false,cars.slice(1,12))
    const race=seat ? new SplitRace(first,makeTune(cars[1])).second : first
    race.countdown=0
    race.player.speed=58
    const motion=new Motion(race,!!seat)
    const chase=new Chase()
    for(let i=0;i<60;i++)chase.update(motion.view(1),frame,ahead,1/60,true,false,false,false)
    const before=chase.zoom
    race.items.player.turbo=turbo
    for(let i=0;i<60;i++)chase.update(motion.view(1),frame,ahead,1/60,true,false,false,false)
    return {zoom:chase.zoom-before,level:chase.boost}
  }
  for(const seat of [0,1] as const){
    const idle=run(0,seat), boosted=run(2.2,seat)
    assert.ok(Math.abs(idle.zoom)<.05 && idle.level===0,'seat '+seat)
    assert.ok(boosted.zoom>=4,'seat '+seat+': '+boosted.zoom)
    assert.ok(boosted.level>.9,'seat '+seat+': '+boosted.level)
  }
})
