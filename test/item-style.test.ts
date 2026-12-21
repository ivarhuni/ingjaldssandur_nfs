import assert from 'node:assert/strict'
import test from 'node:test'
import { RaceItems, type ItemDriver, type ItemKind } from '../src/race-items'
import { rampArcs } from '../src/race-jumps'
import { makePocket } from '../src/item-rack'
import { styleTag } from '../src/item-style'
import { racingTracks } from '../src/tracks'
import { onTodaysDeck } from './item-roster'
import type { Drive, SlideState } from '../src/types'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const fire={...go,item:true}
const track=racingTracks.find(t=>t.id==='brekka')!
const arc=rampArcs(track)[0]
const air=(arc.start+arc.end)/2
const car=(distance=100,lateral=0):ItemDriver=>({distance,lateral,speed:36,finished:null})
const slide=(tier:SlideState['tier'],released=Infinity):SlideState=>
  ({on:!Number.isFinite(released),tier,released,releasedTier:Number.isFinite(released) ? tier : 0})
function field(kind:ItemKind,assist=false,level:'rookie'|'club'|'pro'='club',drivers=[car(),car(115)]) {
  const items=new RaceItems(track,drivers,level,true,assist)
  for(const gate of items.gates)gate.cooldown=1e6
  items.player.held=kind
  return {items,drivers,seat:items.player}
}
function ticks(items:RaceItems,n:number,drive:Drive=go) {
  for(let i=0;i<n;i++)items.step(dt,drive)
}

test('release follows the spark, honours both edges and keeps a queued press',()=>{
  for(const [assist,delay,heat] of [[false,.25,2],[false,.251,0],[true,.4,2],[true,.401,0]] as const){
    const {items,drivers}=field('bazooka',assist)
    drivers[0].slide=slide(2,delay)
    items.player.rolling=.05
    items.step(dt,fire)
    drivers[0].slide=slide(2,1)
    ticks(items,40)
    assert.equal(items.events.find(e=>e.kind==='use')?.heat ?? 0,heat)
  }
  for(const steps of [9,10]){
    const {items,drivers}=field('bazooka',false,'club',[car()])
    drivers[0].slide=slide(3)
    assert.equal(items.heatOf(),3)
    items.step(dt,fire)
    assert.equal(items.shots[0].heat,1)
    ticks(items,steps-1)
    drivers[0].slide=slide(3,0)
    ticks(items,2)
    assert.equal(items.shots[0].heat,steps===9 ? 3 : 1)
    assert.equal(items.shots[0].speed,steps===9 ? 160 : 120)
    assert.equal(items.events.filter(e=>e.kind==='style').length,steps===9 ? 1 : 0)
  }
})

test('jump aim follows the lane, stacks with catch, never also counts a slide',()=>{
  for(const assist of [false,true])for(const kind of ['bazooka','mine','gatling'] as const){
    const {items,drivers,seat}=field(kind,assist,'club',[car(air),car(air+35,3.9)])
    drivers[0].slide=slide(3)
    seat.rack[0].hot=1
    items.step(dt,fire)
    assert.equal(items.shots[0].heat,2)
    assert.equal(items.events[0].tags,styleTag.air|styleTag.caught)
    if(kind==='mine')assert.equal(items.shots[0].lateral,3.9)
    if(kind==='bazooka')assert.equal(items.shots[0].sideSpeed,assist?6:3)
    if(kind==='gatling')assert.equal(items.shots[0].target,1)
  }
})

test('wake drains twice as fast, slingshots once, then heats only one attack',()=>{
  for(const assist of [false,true]){
    const {items,drivers,seat}=field('turbo',assist)
    ticks(items,60)
    drivers[1].lateral=2
    ticks(items,30)
    assert.ok(seat.sog<1e-8)
    drivers[1].lateral=0
    ticks(items,(assist?132:180)-1)
    assert.equal(seat.sogReady,0)
    ticks(items,1)
    assert.equal(seat.sogReady,4)
    assert.ok(seat.turbo>.85)
    seat.rack.push(makePocket('bazooka'))
    items.step(dt,fire)
    assert.ok(seat.sogReady>3)
    ticks(items,62)
    items.step(dt,fire)
    assert.equal(items.shots[0].heat,1)
    assert.equal(seat.sogReady,0)
    ticks(items,36)
    items.step(dt,fire)
    assert.equal(items.shots.at(-1)?.heat,undefined)
  }
})

test('a rival earns a flame but no thrust, and a time trial has neither',()=>{
  for(const level of ['rookie','club','pro'] as const){
    const {items}=field('shield',false,level,[car(115),car()])
    ticks(items,240)
    assert.equal(items.states[1].sogReady,level==='rookie'?0:4)
    assert.equal(items.states[1].turbo,0)
  }
  const trial=new RaceItems(track,[car(),car(115)],'rookie',false,true)
  ticks(trial,300)
  assert.equal(trial.player.turbo+trial.player.sog+trial.player.sogReady,0)
})

test('the original circuit deck keeps its acceleration in a wake',()=>onTodaysDeck(()=>{
  const items=new RaceItems(track,[car(),car(115)],'club',true,false)
  ticks(items,240)
  assert.equal(items.player.turbo+items.player.sog+items.player.sogReady,0)
  assert.ok(!items.events.some(e=>e.tags===styleTag.draft))
}))
