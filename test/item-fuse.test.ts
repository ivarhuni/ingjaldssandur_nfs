import assert from 'node:assert/strict'
import test from 'node:test'
import { type ItemKind, RaceItems, type ItemDriver } from '../src/race-items'
import { makePocket } from '../src/item-rack'
import { styleTag } from '../src/item-style'
import { burstTicks } from '../src/item-gatling'
import { itemKinds } from '../src/item-core'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const fire={...go,item:true}
function field(kind:ItemKind,n=2,offsets=[90,120,140]) {
  const drivers:ItemDriver[]=[0,...offsets].map(x=>({distance:100+x,lateral:0,speed:36,finished:null}))
  const items=new RaceItems(racingTracks[0],drivers)
  for(const gate of items.gates)gate.cooldown=1e6
  const rack=items.player.rack
  rack.push(makePocket(kind))
  for(let k=1;k<n;k++){
    rack.push({...makePocket(kind),rolling:dt})
    items.step(dt,go)
  }
  return items
}

test('a reel fuses only on stamping, reloads the magazine and leaves a fourth copy alone',()=>{
  for(const kind of itemKinds){
    const items=field(kind,4)
    assert.deepEqual(items.player.rack.map(p=>p.level),[3,1])
    assert.deepEqual(items.events.filter(e=>e.tags===styleTag.fuse).map(e=>e.level),[2,3])
    assert.equal(items.player.charges,kind==='bazooka'?3:0)
  }
})

test('a fused press fires one wider rocket wall, several distinct locks, or a staggered line of mines',()=>{
  for(const n of [2,3]){
    for(const kind of ['bazooka','homing','mine','firework','balebomb','gatling'] as const){
      const items=field(kind,n)
      items.step(dt,fire)
      const shots=items.shots
      assert.equal(shots.length,kind==='bazooka'||kind==='gatling'?1:kind==='balebomb'?n-1:n,kind)
      if(kind==='homing')assert.equal(new Set(shots.map(s=>s.target)).size,n)
      if(kind==='firework'){
        assert.equal(new Set(shots.map(s=>s.target)).size,n)
        assert.ok(Math.abs(shots[1].life-shots[0].life-.6)<1e-6)
      }
      if(kind==='mine')assert.deepEqual(shots.map(s=>+(s.speed/shots[0].speed).toFixed(1)),n===2?[1,.6]:[1,.7,.4])
      if(kind==='bazooka')assert.equal(items.player.charges,2)
      if(kind==='gatling'){
        assert.equal(burstTicks(0,n),n===2?20:28)
        assert.equal(items.player.activeLeft,burstTicks(0,n)*.1)
      }
    }
  }
})

test('running prizes extend at the stamp level; a triple shockwave pulses twice, with a clear escape lane',()=>{
  for(const [kind,two,three] of [['shield',10,12],['turbo',3.3,4.4],['ride',5.5,7],['wave',2.5,3.5],['jet',3.1,4]] as const){
    for(const n of [2,3]){
      const items=field(kind,n)
      items.step(dt,fire)
      assert.equal(items.player.activeLeft,n===2?two:three,kind)
    }
  }
  const items=field('shockwave',3,[14,21])
  items.step(dt,fire)
  for(let i=0;i<100;i++)items.step(dt,go)
  const blasts=items.events.filter(e=>e.kind==='blast')
  assert.equal(blasts.length,2)
  assert.ok(Math.abs(blasts[0].age-blasts[1].age-.5)<.01)
  assert.ok(items.events.some(e=>e.kind==='hit'&&e.racer===1))
  assert.ok(!items.events.some(e=>e.kind==='hit'&&e.racer===2))
})

test('a triple bubble loses one stop on each hit',()=>{
  const items=field('shield',3,[50])
  items.step(dt,fire)
  for(let i=0;i<60;i++)items.step(dt,go)
  for(let k=0;k<3;k++){
    items.shots.push({kind:'bazooka.rocket',owner:1,target:0,distance:101,lateral:0,speed:-45,sideSpeed:0,life:1})
    items.step(dt,go)
    assert.equal(items.player.shield>0,k<2)
  }
})
