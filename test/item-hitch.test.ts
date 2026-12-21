import assert from 'node:assert/strict'
import test from 'node:test'
import { type ItemKind, RaceItems, type ItemShot } from '../src/race-items'
import { makePocket } from '../src/item-rack'
import { styleTag } from '../src/item-style'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const hold={...go,itemHold:true}
const fire={...hold,item:true}
function hitch(kind:ItemKind,steps=24,assisted=false) {
  const drivers=[100,60].map(distance=>({distance,lateral:0,speed:30,finished:null}))
  const items=new RaceItems(racingTracks[0],drivers,'rookie',true,assisted)
  for(const gate of items.gates)gate.cooldown=1e6
  items.player.held=kind
  if(kind==='bazooka')items.player.charges=3
  for(let i=0;i<steps;i++)items.step(dt,i?hold:fire)
  return {items,drivers,seat:items.player}
}

test('a tap fires ahead, holding for a fifth of a second hangs the item then drops behind',()=>{
  for(const steps of [23,24]){
    const {items,seat}=hitch('mine',steps)
    assert.equal(seat.trail,steps===24)
    assert.equal(items.shots.length,0)
    items.step(dt,go)
    assert.equal(seat.held,null)
    assert.equal(items.shots[0].speed===0,steps===24)
    assert.equal(seat.trail,false)
  }
  const child=hitch('mine',60,true)
  assert.ok(!child.seat.trail && child.items.shots[0].speed>0)
})

test('a rear projectile spends one rocket without immunity, switching, a boost or a second throw',()=>{
  const {items,seat}=hitch('bazooka')
  seat.rack.push(makePocket('shield'))
  items.shots.push({kind:'bazooka.rocket',owner:1,target:0,distance:98,lateral:0,speed:100,sideSpeed:0,life:1})
  items.step(dt,{...hold,itemNext:true})
  assert.equal(seat.held,'bazooka')
  assert.equal(seat.charges,2)
  assert.equal(seat.trail,false)
  assert.equal(items.states[1].turbo+seat.immune+seat.hit,0)
  assert.ok(items.events.some(e=>e.kind==='block' && e.tags===styleTag.block))
  items.step(dt,go)
  assert.equal(items.shots.length,0)
})

test('a hitch bites a tailgater but leaves a sidestep and a front attack open',()=>{
  const {items,drivers,seat}=hitch('homing')
  Object.assign(drivers[1],{distance:95.6,lateral:1.3})
  items.step(dt,hold)
  assert.equal(seat.trail,true)
  drivers[1].lateral=0
  items.step(dt,hold)
  assert.equal(items.states[1].reaction?.kind,'bounce')
  assert.equal(seat.held,null)
  const front=hitch('balebomb')
  front.items.shots.push({kind:'bazooka.rocket',owner:1,target:0,distance:101,lateral:0,speed:-45,sideSpeed:0,life:1})
  front.items.step(dt,hold)
  assert.ok(front.seat.hit>0 && front.seat.trail)
})

test('a burst spends the hitch on pelt four and the next pelt gets through',()=>{
  const {items,seat}=hitch('mine')
  const shot:ItemShot={kind:'gatling.stream',owner:1,target:0,distance:80,lateral:0,speed:36,sideSpeed:0,life:1}
  const host=(items as any).host
  for(let i=1;i<=5;i++){
    host.strike(0,shot,'wobble',{count:1})
    assert.equal(seat.trail,i<4)
    assert.equal(seat.hit>0,i>4)
  }
})

test('a tap remembers the aim on the first frame, with progress only during a manual hold',()=>{
  for(const itemBack of [false,true]){
    const {items}=hitch('mine',0)
    items.step(dt,{...fire,itemBack})
    assert.ok(items.hitchProgress>0 && items.hitchProgress<1)
    items.step(dt,{...hold,itemBack:!itemBack})
    items.step(dt,go)
    assert.equal(items.shots[0].speed===0,itemBack)
    assert.equal(items.hitchProgress,0)
  }
  assert.equal(hitch('mine',24).items.hitchProgress,1)
  assert.equal(hitch('mine',30,true).items.hitchProgress,0)
})
