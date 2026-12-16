import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { StarLift } from '../src/star-lift'
import { racingTracks, tracks } from '../src/tracks'

const track=racingTracks.find(t=>t.id==='alfadalur')!
const car=cars.find(c=>c.id==='cx30')!,tune=makeTune(car)
const dt=1/120
const gas={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}

test('only the full local Álfadalur race hosts a passenger',()=>{
  const race=new Race(track,car,tune,false,'rookie')
  assert.ok(race.starLift)
  race.bindNetworkItems(race.items,0)
  assert.equal(race.starLift,undefined)
  for(const other of [racingTracks[0],tracks.find(t=>t.id==='alfadalur')!])
    assert.equal(new Race(other,car,tune,false,'rookie').starLift,undefined)
  assert.equal(new Race(track,car,tune,false,'pro',1).starLift,undefined)
  assert.equal(new Race(track,car,tune,false,'club',0,false,cars.slice(1,4)).starLift,undefined)
})

test('the exit adds split holds only when power and input coincide, including the final tick',()=>{
  const star=new StarLift(track.length)
  const tick=(at:number,held=false,power=false,waiting=false)=>star.step(at-.25,at,dt,held,power,waiting)
  tick(-16)
  tick(2179.75)
  assert.equal(star.carrying,false)
  tick(2180)
  assert.equal(star.carrying,true)
  tick(2260,true,true)
  tick(2261,false,true)
  tick(2274.75,true,false,true)
  assert.equal(star.pending,true)
  assert.equal(star.cue,false)
  star.step(2274.75,2274.75,dt,false,false,false)
  assert.equal(star.pending,false)
  star.step(2274.75,2274.75,dt,true,false,true)
  assert.equal(star.pending,true)
  assert.equal(star.fill,0)
  tick(2275)
  assert.equal(star.cue,true)
  for(let i=1;i<=12;i++)tick(2275+i*.25,true,true)
  assert.ok(Math.abs(star.fill-.5)<1e-8)
  tick(2280)
  for(let i=1;i<=11;i++)tick(2280+i*.25,true,true)
  assert.ok(star.fill<1)
  tick(2350,true,true)
  assert.equal(star.delivered,2)
  assert.equal(star.mask,2)
  assert.equal(star.cue,false)
  assert.equal(star.fill,1)
  tick(2180)
  tick(2350)
  assert.equal(star.delivered,2)
  tick(track.length+2180)
  assert.equal(star.delivered,0)
  assert.equal(star.fill,0)
  tick(track.length+2350)
  assert.equal(star.delivered,1)
  assert.equal(star.mask,3)
})

test('a missed crossing or recovery cannot replay a pickup or erase a prior delivery',()=>{
  const star=new StarLift(track.length)
  star.step(2000,2200,dt,false,false,false)
  assert.equal(star.carrying,false)
  for(const lap of [1,2]){
    const base=track.length*lap
    star.step(base+2179.75,base+2180,dt,false,false,false)
    assert.equal(star.carrying,true)
    if(lap===2){
      star.cancel()
      star.step(base+2179.75,base+2180,dt,false,false,false)
      assert.equal(star.carrying,false)
    }
    star.step(base+2349.9,base+2350,dt,false,false,false)
    assert.equal(star.mask,1)
    assert.equal(star.delivered,lap===1 ? 1 : 0)
  }
})

test('the comet cue waits for an emptied bottle to rearm under a held key',()=>{
  const race=new Race(track,car,tune,false,'rookie',0,false)
  race.countdown=0
  race.player.distance=2275
  race.player.speed=9
  race.nitro=.0001
  race.starLift!.step(2179.9,2180,dt,false,false,false)
  const held={...gas,boost:true}
  race.step(dt,held)
  assert.equal(race.nitro,0)
  race.nitro=.1
  race.step(dt,held)
  assert.ok(race.starLift!.canLight(race.nitro,race.spec.boost.drain))
  assert.ok(!race.player.boost && !race.cometCue)
  race.step(dt,gas)
  assert.ok(race.cometCue)
})

test('real assisted starts carry either shape and a recovery drops the rider',()=>{
  for(const plan of ['save','spend','recover']){
    const race=new Race(track,car,tune,false,'rookie',0,true)
    race.seedGrid(624)
    race.items.setSeed(624)
    let cue=false,reset=false,ride=false
    for(let tick=0;tick<14000 && race.player.distance<2351;tick++){
      const at=race.player.distance
      const recover:boolean=plan==='recover' && !reset && at>=2240
      race.step(dt,{...gas,boost:plan==='spend' && at>=2300,reset:recover})
      reset ||= recover
      cue ||= race.starLift!.cue
      ride ||= race.starLift!.carrying
    }
    assert.ok(ride && race.player.distance>=2350)
    assert.equal(cue,plan!=='recover')
    assert.equal(race.starLift!.mask,plan==='spend' ? 2 : plan==='save' ? 1 : 0)
  }
})
