import test from 'node:test'
import assert from 'node:assert/strict'
import { cars } from '../src/cars'
import { makePocket } from '../src/item-rack'
import { CircuitHost, CircuitPlayback, tickRate, validCircuitFrame } from '../src/network-circuit-sim'
import { streamLife } from '../src/item-gatling'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

const track=racingTracks[0]
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
function grid() {
  const models=cars.slice(0,2), host=new CircuitHost(track,models,[false,false])
  const guest=new CircuitPlayback(track,models,1,false)
  const drive=(second:Drive=go,dt=1/tickRate)=>host.advance(dt,[go,second],[true,true])
  for(let i=0;i<24;i++)drive(go,.125)
  return {host,guest,drive,seat:host.items.states[1]}
}

test('protocol 8 follows pocket identities across a turn, holds until release and drops behind',()=>{
  const {host,guest,drive,seat}=grid()
  seat.rack.push({...makePocket('shield'),event:72},{...makePocket('bazooka'),charges:3,event:82,level:2,hot:1})
  assert.ok(guest.accept(host.snapshot()))
  const rear=guest.items.player.rack[1]
  drive({...go,itemNext:true},.5/tickRate)
  drive(go,.5/tickRate)
  assert.ok(guest.accept(host.snapshot()))
  assert.equal(guest.items.player.rack[0],rear)
  assert.equal(guest.items.heatOf(),1)
  drive({...go,item:true,itemHold:true})
  for(let k=0;k<2;k++)drive({...go,itemHold:true},.11)
  assert.ok(guest.accept(host.snapshot()))
  assert.equal(guest.items.player.trail,true)
  drive()
  assert.ok(guest.accept(host.snapshot()))
  assert.equal(guest.items.player.trail,false)
  assert.equal(guest.items.shots[0].level,2)
  assert.equal(guest.items.shots[0].heat,1)
  assert.ok(guest.items.shots[0].speed<0)
})

test('the host gives a guest the wider catch and release windows and remaps the thrower',()=>{
  const {host,guest,drive,seat}=grid()
  seat.warning=1
  const player=host.drivers[1].player
  host.items.shots.push({kind:'bazooka.rocket',owner:0,target:1,distance:player.distance-26,lateral:player.lateral,
    speed:player.speed+60,sideSpeed:0,life:2})
  drive()
  assert.ok(guest.accept(host.snapshot()))
  assert.equal(guest.items.catchOf()?.ready,true)
  drive({...go,item:true})
  assert.ok(guest.accept(host.snapshot()))
  assert.equal(guest.items.player.rack[0]?.hot,1)
  assert.equal(guest.items.events.find(e=>e.tags===64)?.owner,1)
  host.items.stepAll(1/tickRate,[go,go])
  player.slide={on:false,tier:0,released:.34,releasedTier:2}
  host.items.stepAll(1/tickRate,[go,{...go,item:true}])
  assert.equal(host.items.events.find(e=>e.kind==='use')?.heat,3)
})

test('twelve full racks, long streams, heat, events and active timers fit the room and validate',()=>{
  const models=cars.slice(0,12), host=new CircuitHost(track,models), items=host.items
  for(const [i,s] of items.states.entries()){
    s.rack.push(...['bazooka','shield','homing'].map((kind,k)=>({...makePocket(kind as 'bazooka'|'shield'|'homing'),event:27+i*3+k,level:3 as const})))
    s.actives.push({kind:'ride',left:6.2,heat:0,level:3},{kind:'shield',left:2.2,heat:0,level:2})
    s.sog=.735;s.wake=(i+1)%12
  }
  for(let i=0;i<32;i++){
    items.shots.push({id:1+i,kind:'gatling.stream',level:3,heat:3,owner:i%12,target:(i+1)%12,distance:510.582,
      lateral:-3.654,speed:0,sideSpeed:0,life:streamLife(3,3)})
    items.events.push({id:1+i,kind:'style',tags:128,level:3,racer:i%12,item:'shield',age:.234,distance:512.87,lateral:3.1})
  }
  const snap=host.snapshot()
  const valid=(frame:unknown)=>validCircuitFrame(frame,12,items.gates,items.availableKinds)
  const packet=JSON.stringify(snap)
  assert.ok(Buffer.byteLength(packet)<24*1024)
  assert.ok(valid(JSON.parse(packet)))
  const guest=new CircuitPlayback(track,models,11)
  assert.ok(guest.accept(JSON.parse(packet)))
  assert.equal(guest.items.player.wake,1)
  assert.equal(guest.items.player.actives[1].level,2)
  for(const [key,field,value] of [['shots','heat',4],['shots','level',0],['events','tags',512],['events','heat',0],
    ['states','sog',1.01],['states','wake',12],['states','trail',1],['states','rack',[['mine',4,1,1,0,0,3]]]] as const){
    const copy=JSON.parse(packet)
    copy.powers[key][0][field]=value
    assert.equal(valid(copy),false,field)
  }
})
