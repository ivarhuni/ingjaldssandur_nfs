import assert from 'node:assert/strict'
import test from 'node:test'
import { RaceItems, type ItemShot } from '../src/race-items'
import { makePocket } from '../src/item-rack'
import { styleTag } from '../src/item-style'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const fire={...go,item:true}
function incoming(eta:number,kind='bazooka.rocket',assist=false) {
  const drivers=[100,20].map(distance=>({distance,lateral:0,speed:30,finished:null}))
  const items=new RaceItems(racingTracks[0],drivers,'club',true,assist)
  for(const gate of items.gates)gate.cooldown=1e6
  items.player.warning=1
  const shot:ItemShot={kind,owner:1,target:0,distance:100-2.25-eta*60,lateral:0,speed:90,sideSpeed:0,life:1,heat:3,level:3}
  items.shots.push(shot)
  return items
}

test('an open pocket catches one incoming rocket or bale, returns one hot charge and no boost',()=>{
  for(const kind of ['bazooka.rocket','homing.rocket','shield.reflect','balebomb.bale']){
    const items=incoming(.35,kind)
    assert.ok(items.catchOf()?.ready)
    items.step(dt,fire)
    assert.equal(items.shots.length,0)
    assert.equal(items.player.held,kind==='shield.reflect'?'homing':kind.split('.')[0])
    assert.equal(items.player.rack[0].level,1)
    assert.equal(items.player.charges,1)
    assert.equal(items.player.immune,.5)
    assert.equal(items.player.turbo,0)
    assert.equal(items.heatOf(),1)
    assert.ok(items.events.some(e=>e.tags===styleTag.catch && e.owner===1))
    items.step(dt,go)
    items.step(dt,fire)
    assert.equal(items.player.held,null)
    assert.equal(items.events.find(e=>e.kind==='use')?.heat,1)
  }
})

test('a fumble costs half a second; a child never fumbles and has a wider window',()=>{
  for(const help of [true,false]){
    const items=incoming(.6,'bazooka.rocket',help)
    items.step(dt,fire)
    assert.equal(items.player.fumble,help?0:.5)
    assert.equal(items.player.held,help?'bazooka':null)
    if(!help){
      items.step(dt,go)
      items.shots[0].distance=90
      items.step(dt,fire)
      assert.equal(items.player.held,null)
    }
  }
  const early=incoming(.61,'bazooka.rocket',true)
  early.step(dt,fire)
  assert.equal(early.player.fumble,0)
})

test('Vörn goes first, a full rack fires, other threats pass through the glove',()=>{
  const shield=incoming(.15)
  shield.player.held='shield'
  shield.step(dt,fire)
  assert.ok(shield.player.shield && !shield.player.held)
  const full=incoming(.15)
  full.player.rack.push(makePocket('turbo'),makePocket('mine'),makePocket('shield'))
  full.step(dt,fire)
  assert.equal(full.player.held,'mine')
  assert.ok(full.player.turbo>0)
  for(const kind of ['mine.mine','gatling.stream','firework.rocket'])assert.equal(incoming(.15,kind).catchOf(),undefined)
})

test('an early glove press still fires the held shockwave or turbo with room to catch',()=>{
  for(const kind of ['shockwave','turbo'] as const){
    for(const assisted of [true,false]){
      const items=incoming(.9,'bazooka.rocket',assisted)
      items.player.held=kind
      assert.equal(items.catchOf()?.ready,false)
      items.step(dt,fire)
      assert.equal(items.player.held,null)
      assert.ok(items.events.some(e=>e.kind==='use' && e.item===kind))
      assert.equal(items.player.fumble,assisted?0:.5)
      assert.equal(items.shots.some(s=>s.kind==='bazooka.rocket'),true)
    }
  }
})

test('a catch fused with a fresh roll keeps exactly one extra flame',()=>{
  const items=incoming(.3)
  items.step(dt,fire)
  items.player.rack.push({...makePocket('bazooka'),rolling:dt})
  items.step(dt,go)
  assert.deepEqual(items.player.rack.map(p=>[p.kind,p.level,p.hot]),[['bazooka',2,1]])
  assert.equal(items.heatOf(),1)
  items.step(dt,fire)
  const first=items.events.find(e=>e.kind==='use')
  assert.equal(first?.heat,1)
  assert.equal(first?.level,2)
  assert.equal(items.player.charges,2)
  assert.equal(items.heatOf(),0,'the caught charge was the first in the magazine')
})
