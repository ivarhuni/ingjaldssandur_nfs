import assert from 'node:assert/strict'
import test from 'node:test'
import { road624 } from '../src/road-624'
import { flockSize,fold,ShepherdPlay,shepherdProgress } from '../src/shepherd-play'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const throttle:Drive={steer:0,throttle:1,brake:0,handbrake:false,reset:false,
  clutch:0,boost:false,shiftUp:false,shiftDown:false}
function journal(data:string|null=null) {
  return {getItem:()=>data,setItem:(_:string,next:string)=>{data=next}}
}
function launch() {
  const play=new ShepherdPlay(false,journal())
  play.advance()
  return play
}
function fly(play:ShepherdPlay,seconds:number,input:Partial<Drive>={}) {
  for(let i=0;i<seconds*60;i++)play.update(1/60,{...throttle,...input})
}

test('a child holding one key discovers three groups and guides all nine sheep through the actual opening',()=>{
  const play=launch()
  const land=terrainFor(road624)
  const groupsSeen=new Set<number>(),gate=new Set<number>()
  let closest=Infinity
  assert.equal(play.flock.length,9)
  for(let i=0;i<1200&&play.phase==='drive';i++) {
    play.update(.1,throttle)
    if(play.found)groupsSeen.add(play.round)
    for(const [index,a] of play.flock.entries()) {
      if(a.x<fold.x) {
        gate.add(index)
        assert.ok(Math.abs(a.z-fold.z)<5)
        assert.ok(a.x>fold.x-11)
      }
      if(a.safe) {
        assert.ok(gate.has(index))
        assert.ok(Math.hypot(a.x-a.home.x,a.z-a.home.z)<.22)
      }
      if(i%5===0) {
        assert.ok(!land.wet(a.x,a.z))
        assert.ok(land.nearbyRoad(a.x,a.z)>8)
      }
      for(const b of play.flock)if(a!==b)closest=Math.min(closest,Math.hypot(a.x-b.x,a.z-b.z))
    }
  }
  assert.deepEqual([...groupsSeen],[0,1,2])
  assert.ok(closest>1.6)
  assert.equal(gate.size,flockSize)
  assert.equal(play.safe,flockSize)
  assert.equal(play.phase,'outro')
  play.advance()
  assert.equal(play.phase,'done')
})

test('hover, a long detour in free flight and a return to guidance never abandon the flock',()=>{
  const play=launch()
  fly(play,7)
  assert.ok(play.herding)
  fly(play,1,{steer:1,handbrake:true})
  fly(play,8,{boost:true})
  assert.ok(play.free)
  assert.ok(play.drone.altitude>12)
  assert.ok(play.distance>90)
  fly(play,4,{throttle:0,brake:1})
  const x=play.flock[0].x
  fly(play,35,{throttle:0})
  assert.equal(play.phase,'drive')
  assert.equal(play.flock[0].x,x)
  const {x:before,z}=play.drone
  play.update(1/60,{...throttle,reset:true})
  assert.ok(!play.free)
  assert.ok(Math.hypot(play.drone.x-before,play.drone.z-z)<.2)
  fly(play,135)
  assert.equal(play.phase,'outro')
})

test('bell finds a flock from farther away, then helper boost and bell speed up the trip',()=>{
  const play=launch(),solo=launch()
  fly(play,1.1)
  fly(solo,1.1)
  play.update(.05,{...throttle,item:true})
  solo.update(.05,throttle)
  assert.equal(play.found,true)
  assert.equal(solo.found,false)
  assert.ok(play.pulse>0)
  for(let i=0;i<800;i++) {
    play.update(.1,{...throttle,boost:true,item:i%38===0})
    solo.update(.1,throttle)
  }
  assert.equal(play.phase,'outro')
  assert.equal(solo.phase,'drive')
})

test('low pedal travel works with or without a high refresh rate',()=>{
  const fast=launch(),slow=launch()
  const input={...throttle,throttle:.15}
  for(let i=0;i<2000 && fast.phase==='drive';i++) {
    slow.update(.1,input)
    for(let frame=0;frame<12;frame++)fast.update(1/120,input)
  }
  assert.equal(fast.phase,'outro')
  assert.equal(slow.phase,'outro')
  assert.deepEqual(fast.flock,slow.flock)
})

test('resume restores only safe groups, restart clears partial progress and replay preserves completion',()=>{
  const store=journal('{"groups":99,"completed":false}')
  const play=new ShepherdPlay(true,store)
  play.update(.1,throttle)
  assert.equal(play.phase,'intro')
  assert.equal(play.time,0)
  play.advance()
  fly(play,22)
  assert.deepEqual(shepherdProgress(store),{groups:1,completed:false})
  const resumed=new ShepherdPlay(true,store)
  assert.equal(resumed.round,1)
  assert.equal(resumed.safe,2)
  resumed.advance()
  fly(resumed,38)
  assert.deepEqual(shepherdProgress(store),{groups:2,completed:false})
  const last=new ShepherdPlay(true,store)
  assert.equal(last.safe,5)
  last.advance()
  fly(last,60)
  assert.deepEqual(shepherdProgress(store),{groups:0,completed:true})
  const replay=new ShepherdPlay(false,store)
  replay.advance()
  fly(replay,22)
  assert.deepEqual(shepherdProgress(store),{groups:1,completed:true})
  const retry=new ShepherdPlay(false,store)
  assert.equal(retry.safe,0)
  assert.deepEqual(shepherdProgress(store),{groups:0,completed:true})
})

test('a write failure preserves progress for another visit to this window',()=>{
  const store={getItem(){throw Error('no storage')},setItem(){throw Error('full')}}
  const play=new ShepherdPlay(true,store)
  play.advance()
  fly(play,22)
  assert.equal(new ShepherdPlay(true,store).safe,2)
})
