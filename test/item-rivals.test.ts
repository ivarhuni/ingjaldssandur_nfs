import test from 'node:test'
import assert from 'node:assert/strict'
import { RaceItems, type ItemDriver, type ItemShot } from '../src/race-items'
import { racingTracks } from '../src/tracks'
import { jumpLip, rampArcs } from '../src/race-jumps'
import { styleTag } from '../src/item-style'
import type { Drive } from '../src/types'

const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const track=racingTracks[0], dt=1/120
const arc=rampArcs(track)[0], lip=arc.start+(arc.end-arc.start)*jumpLip
function field(level:'rookie'|'club'|'pro',roll:number,assisted=false) {
  const drivers:ItemDriver[]=[80,100].map(distance=>({distance,lateral:0,speed:36,finished:null}))
  const items=new RaceItems(track,drivers,level,true,assisted)
  for(const gate of items.gates)gate.cooldown=1e6
  let rolls=0
  const hooks=items as unknown as {host:{roll:()=>number}}
  hooks.host.roll=()=>{rolls++;return roll}
  return {items,drivers,seat:items.states[1],rolls:()=>rolls}
}

test('a leading rival hangs a prize by difficulty and an approaching car can pop it',()=>{
  for(const [level,roll,hung] of [['rookie',0,false],['club',.49,true],['club',.5,false],['pro',.99,true]] as const){
    const {items,drivers,seat}=field(level,roll)
    seat.held='balebomb'
    items.step(dt,go)
    assert.equal(seat.trail,hung)
    if(!hung)continue
    drivers[0].distance=95.6
    items.step(dt,go)
    assert.ok(!seat.trail && !seat.held)
    assert.equal(items.player.reaction?.kind,'bounce')
  }
})

test('Pro rivals get one roll per incoming shot, and never catch a child’s',()=>{
  for(const [level,roll,help,takes,tries] of [['club',.1,false,false,0],['pro',.1,true,false,0],['pro',.25,false,false,1],['pro',.24,false,true,1]] as const){
    const {items,seat,rolls}=field(level,roll,help)
    const shot:ItemShot={kind:'bazooka.rocket',owner:0,target:1,distance:85,lateral:0,speed:96,sideSpeed:0,life:1}
    items.shots.push(shot)
    seat.warning=.9
    for(let k=0;k<4;k++)items.step(dt,go)
    assert.equal(items.events.some(e=>e.tags===styleTag.catch),takes)
    assert.equal(rolls(),tries)
  }
})

test('Club and Pro choose once whether to wait for a lip and wake boost stays human',()=>{
  for(const [level,roll,waits] of [['club',.249,true],['club',.25,false],['pro',.599,true],['pro',.6,false]] as const){
    const {items,drivers,seat}=field(level,roll)
    drivers[1].distance=lip-32
    drivers[0].distance=lip+52
    seat.held='bazooka'
    items.step(dt,go)
    assert.equal(items.shots.length===0,waits)
    if(!waits)continue
    drivers[1].distance=lip+1
    items.step(dt,go)
    assert.ok(items.shots[0]?.air)
    assert.equal(items.shots[0]?.heat,1)
    assert.equal(seat.turbo,0)
  }
})

test('only a drift pilot can time a gold or pink release and neither can target an assisted seat',()=>{
  for(const [roll,child,heat] of [[.49,false,3],[.5,false,undefined],[.01,true,undefined]] as const){
    const {items,seat,drivers}=field('pro',roll,child)
    drivers[0].distance=180
    drivers[1].slide={on:false,tier:0,released:.1,releasedTier:3}
    seat.held='bazooka'
    items.step(dt,go)
    const use=items.events.find(e=>e.kind==='use')
    assert.ok(use)
    assert.equal(use.heat,heat)
  }
})

test('Club and Pro keep the hitch and the extra rockets away from an assisted driver',()=>{
  for(const difficulty of ['club','pro'] as const){
    const tail=field(difficulty,.01,true)
    tail.seat.held='balebomb'
    tail.items.step(dt,go)
    assert.equal(tail.seat.trail,false)
    for(const assist of [false,true]){
      // The assisted shot clears its ordinary 35% chance before checking its level.
      const {items,seat,drivers}=field(difficulty,.01,assist)
      drivers[0].distance=180
      seat.held='bazooka'
      seat.rack[0].level=3
      items.step(dt,go)
      assert.equal(items.shots.length,1,'one collision wall for the whole volley')
      assert.equal(items.shots[0].level ?? 1,assist?1:3)
      assert.equal(items.events.find(e=>e.kind==='use')?.level,assist?undefined:3)
    }
  }
})
