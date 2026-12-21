import assert from 'node:assert/strict'
import test from 'node:test'
import { keepShot, type ItemBehaviour } from '../src/item-behaviours'
import { guard, guardTime, peltsToPop, reflectShot } from '../src/item-guard'
import { makePocket, SeatItems } from '../src/item-rack'
import { ride, rideFloor, rideTime, rideTop } from '../src/item-ride'
import { running } from '../src/item-seam'
import { shockwave } from '../src/item-shockwave'
import { turbo } from '../src/item-turbo'
import { readPowers, showPowers, validPowers } from '../src/network-powers'
import { rackTime, RaceItems, type ItemKind, type ItemShot } from '../src/race-items'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { onRoster } from './item-roster'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const press:Drive={...go,item:true}
const brekka=racingTracks.find(t=>t.id==='brekka')!
const driver=(distance:number,lateral=0,speed=36)=>({distance,lateral,speed,finished:null})
// Another slice's weapon: it warns its target and strikes it.
const stub=(kind:'bazooka'|'gatling',count?:number):ItemBehaviour=>({kind, replaces:[], shots:[kind+'.shot'], aimBack:false, guard:false,
  use:()=>{}, forecast:()=>-1, bot:()=>false, validShot:()=>true,
  step:(host,shot,step)=>{
    shot.distance+=shot.speed*step
    if(host.warned(shot)===undefined)host.alert(shot,shot.target)
    return host.contact(shot,1.83,shot.target)>=0 ? shot.target : keepShot
  },
  collide:(host,shot,racer)=>host.strike(racer,shot,count ? 'wobble' : 'flip',count ? {count,reward:false,soak:true} : {})})
const shot=(kind:string,owner:number,target:number,distance:number,speed=90):ItemShot=>
  ({kind,owner,target,distance,lateral:0,speed,sideSpeed:0,life:5})
const roster=<T>(run:()=>T)=>onRoster([guard,turbo,ride,shockwave,stub('bazooka'),stub('gatling',4)],[],run)
function field() {
  const racers=[driver(300),driver(200)]
  const items=new RaceItems(brekka,racers)
  const drive=(seconds:number)=>{
    for(let i=0;i<Math.round(seconds/dt);i++){items.step(dt,go);for(const r of racers)r.distance+=r.speed*dt}
  }
  // One press for one item, once the gap since the last use is over.
  const use=(kind:ItemKind)=>{
    drive(rackTime.gap)
    items.states[0].held=kind
    items.step(dt,press)
    items.step(dt,go)
  }
  return {racers,items,seat:items.states[0],use,drive}
}

test('the front pocket and the newest running item read as one item',()=>{
  const seat=new SeatItems()
  assert.deepEqual([seat.held,seat.rolling,seat.charges,seat.active,seat.activeLeft],[null,0,0,null,0])
  // A scene or a test may write the fields in any order.
  seat.charges=2
  seat.rolling=.4
  seat.held='bazooka'
  assert.deepEqual([seat.rack.length,seat.rack[0].charges,seat.rack[0].rolling],[1,2,.4])
  seat.held='mine'
  assert.equal(seat.rack.length,1,'a kind replaces the front item')
  seat.rack.push({...makePocket('turbo'),level:2})
  seat.held=null
  assert.deepEqual([seat.held,seat.charges,seat.rack[0].level],['turbo',0,2],'the next pocket slides forward')
  seat.activeLeft=1.5
  seat.active='wave'
  assert.deepEqual(seat.actives,[{kind:'wave',left:1.5,heat:0,level:1}])
  seat.active=null
  assert.equal(seat.actives.length,0)
})

test('a guard keeps popping pelts while a turbo burns',()=>roster(()=>{
  const {items,seat,racers,use,drive}=field()
  use('shield')
  use('turbo')
  assert.deepEqual(seat.actives.map(run=>run.kind),['turbo','shield'])
  assert.ok(running(seat,'shield')!.left>guardTime-1)
  let blocks=0
  for(let n=0;n<peltsToPop/4;n++){
    ;(items.shots as ItemShot[]).push(shot('gatling.shot',1,0,racers[0].distance-3))
    drive(.1)
    blocks+=items.events.filter(e=>e.kind==='block' && e.item==='gatling' && e.age<.1).length
  }
  assert.equal(blocks,peltsToPop/4)
  assert.equal(seat.shield,0,'eight pelts pop the bubble')
  assert.ok(items.events.some(e=>e.kind==='block' && e.item==='shield'))
  assert.equal(seat.reaction,null)
  assert.deepEqual(seat.actives.map(run=>run.kind),['turbo'])
}))

test('a perfect block still sends a rocket back after a turbo',()=>roster(()=>{
  const {items,racers,seat,use,drive}=field()
  use('shield')
  seat.actives.unshift({kind:'turbo',left:2,heat:0,level:1})
  ;(items.shots as ItemShot[]).push(shot('bazooka.shot',1,0,racers[0].distance-3))
  drive(.1)
  assert.ok(items.shots.some(s=>s.kind===reflectShot && s.target===1))
}))

test('a ride flies on and lands while a turbo and a guard run',()=>roster(()=>{
  const {seat,use,drive}=field()
  use('ride')
  use('turbo')
  use('shield')
  assert.deepEqual(seat.actives.map(run=>run.kind),['shield','turbo','ride'])
  const left=running(seat,'ride')!.left
  assert.ok(left<rideTime-2*rackTime.gap+.05)
  assert.equal(rideFloor(seat,92),rideTop(92))
  seat.immune=0
  drive(left+.02)
  assert.equal(rideFloor(seat,92),-1)
  assert.ok(seat.immune>0,'the landing gives its grace')
  assert.ok(running(seat,'shield'))
}))

test('a Hvellur goes off with a guard up and gives nothing back',()=>roster(()=>{
  const {items,seat,use,drive}=field()
  use('shield')
  use('shockwave')
  drive(.5)
  assert.ok(items.events.some(e=>e.kind==='blast' && e.item==='shockwave'))
  assert.deepEqual(seat.actives.map(run=>run.kind),['shield'])
  assert.ok(Math.abs(running(seat,'shield')!.left-seat.shield)<1e-6)
}))

test('the same kind starts over and a fourth item makes room',()=>roster(()=>{
  const {seat,use,drive}=field()
  use('turbo')
  drive(.5)
  use('turbo')
  assert.equal(seat.actives.length,1)
  for(const kind of ['jet','wave'] as const)seat.actives.push({kind,left:kind==='jet' ? 1 : 2,heat:0,level:1})
  use('shield')
  assert.equal(seat.actives.length,3)
  assert.ok(!running(seat,'jet'),'the one nearest its end')
}))

test('the LAN frame carries the full rack and all running items, never spare timers',()=>roster(()=>{
  const {items,racers,use}=field()
  use('shield')
  use('turbo')
  items.states[0].rack.push(makePocket('ride'),makePocket('shockwave'))
  const frame=readPowers(items)
  assert.ok(validPowers(frame,2,items.gates,items.availableKinds))
  assert.equal(frame.states[0].held,'ride')
  assert.equal(frame.states[0].active,'turbo')
  assert.ok(!('spare' in frame.states[0]))
  const guest=new RaceItems(brekka,racers)
  for(let n=0;n<2;n++){
    showPowers(guest,frame,[0,1])
    assert.deepEqual([guest.states[0].held,guest.states[0].rack.length,guest.states[0].active,guest.states[0].actives.length],['ride',2,'turbo',2])
  }
}))
