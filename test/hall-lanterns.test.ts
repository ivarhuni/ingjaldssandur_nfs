import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { CircuitDrift, turboSeconds } from '../src/circuit-drift'
import { HallLanterns } from '../src/hall-lanterns'
import { Race } from '../src/race'
import { racingTracks, tracks } from '../src/tracks'
import { clearRoad } from './clear-road'

const track=racingTracks.find(t=>t.id==='vonarland')!
const car=cars[0],tune=makeTune(car)
const row=(run:HallLanterns)=>[0,1,2,3,4].map(i=>run.glow(i))
const ambient=[0,0,0,0,0]
const gas={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
const slide={...gas,steer:.65,handbrake:true}
const dt=1/120

test('only a local twelve-car race at Samkomuhúsið can light the hall',()=>{
  const r=new Race(track,car,tune,false,'rookie')
  assert.ok(r.lanterns)
  r.bindNetworkItems(r.items,0)
  assert.equal(r.lanterns,undefined)
  for(const other of [racingTracks[0],tracks.find(t=>t.id==='vonarland')!])
    assert.equal(new Race(other,car,tune,false,'rookie').lanterns,undefined)
  for(const turn of [1,2] as const)
    assert.equal(new Race(track,car,tune,false,'rookie',turn).lanterns,undefined)
  assert.equal(new Race(track,car,tune,false,'club',0,false,cars.slice(1,4)).lanterns,undefined)
})

test('early sparks wait for the sightline, walk towards the hall and survive a lost slide',()=>{
  const run=new HallLanterns(track.length)
  run.step(164,3,false)
  run.step(180,0,true)
  assert.equal(run.release,0)
  run.step(190,1,false)
  run.step(222,0,false)
  assert.deepEqual(row(run),ambient)
  run.step(240,0,false)
  assert.deepEqual(row(run),[0,1,0,0,0])
  run.step(250,3,false)
  run.step(256,0,false)
  assert.ok(run.glow(2)>run.glow(3))
  run.step(319,0,true)
  assert.deepEqual(row(run),[0,1,1,1,0])
})

test('even a last-moment single spark can reach the windows before the pad, once per lap',()=>{
  const run=new HallLanterns(track.length)
  run.step(305,1,false)
  run.step(306,3,false)
  assert.equal(run.peak,1)
  run.step(318,0,true)
  run.step(326,0,false)
  assert.ok(run.glow(2)>run.glow(3) && run.glow(3)>run.glow(4))
  for(const d of [342,355,411,440]) {
    run.step(d,0,false)
    assert.deepEqual(row(run),[0,1,1,1,1])
  }
  run.step(491,0,false)
  assert.deepEqual(row(run),ambient)
  run.step(track.length+230,0,false)
  assert.deepEqual(row(run),ambient)
  assert.equal(run.peak,0)
  assert.equal(run.release,0)
  run.step(track.length+240,1,false)
  run.step(track.length+250,0,true)
  run.step(track.length+280,0,false)
  assert.equal(run.glow(4),1)
})

test('both steering alone with help and a manual slide light the hall on a real mini-turbo award',()=>{
  for(const mode of ['steady','steer','slide']) {
    const manual=mode==='slide'
    const race=clearRoad(new Race(track,car,tune,false,manual?'club':'rookie',0,!manual))
    const run=race.lanterns!
    let steer=0,peak=0
    for(let i=0;i<6000 && race.player.distance<345;i++) {
      const at=race.player.distance
      // Nobody corrects a manual line on the way there: start the slide from the middle.
      if(manual && at<195) race.player.lateral=race.player.sideSpeed=0
      if(i%18===0) steer=at>=195 && at<275 ? manual?.6:mode==='steer'?.38:0 : 0
      const before=run.release
      race.step(1/120,{steer,throttle:1,brake:0,clutch:0,boost:false,handbrake:manual && !!steer,
        shiftUp:false,shiftDown:false,reset:false})
      if(race.driftTier) {
        assert.equal(race.autoDrift,!manual)
        peak=Math.max(peak,race.driftTier)
      }
      if(!before && run.release) {
        assert.equal(run.release,at)
        assert.ok(race.miniTurbo>0)
      }
    }
    assert.ok(race.player.distance>=345)
    assert.equal(run.peak,peak)
    assert.equal(run.glow(4),mode==='steady'?0:1)
  }
})

test('linking a pad-hop burst lights the hall only if the new slide beats the saved impulse',()=>{
  for(const [remaining,tier,earned] of [
    [turboSeconds[1],1,false], // The original pad-hop burst wins a tie.
    [turboSeconds[1],2,true],
    [turboSeconds[1]/2,1,true],
  ] as const) {
    const race=new Race(track,car,tune,false,'club')
    const run=race.lanterns!
    Object.assign(race.player,{distance:160,lateral:-2,speed:35})
    Object.assign(race,{countdown:0,gear:4,miniTurbo:remaining,miniTurboTier:1})
    for(let i=0;i<240 && race.driftTier<tier;i++) race.step(dt,slide)
    assert.equal(race.miniTurbo,0)
    assert.equal(run.peak,tier)
    assert.equal(run.release,0)
    const exit=race.player.distance
    race.step(dt,gas)
    assert.equal(race.miniTurbo,earned?turboSeconds[tier]:remaining)
    assert.equal(run.release,earned?exit:0)
    for(let i=0;i<360 && race.player.distance<260;i++) race.step(dt,gas)
    assert.equal(run.glow(4),earned?1:0)
  }
})

test('a caught spark pays once when corner help lets it fire, even over an active burst',()=>{
  const race=new Race(track,car,tune,false,'rookie',0,true)
  race.player.speed=40
  const drift=new CircuitDrift()
  const tick=(input=gas)=>{
    race.throttle=input.throttle
    drift.update(race,dt,input,1/72,false,1)
  }
  for(let i=0;i<180 && race.driftTier<2;i++) tick(slide)
  assert.equal(race.driftTier,2)
  tick({...gas,throttle:0})
  assert.equal(race.driftExit?.stage,'catch')
  assert.equal(drift.paidThisTick,false)
  race.assistBraking=.5
  tick()
  assert.equal(race.driftExit?.stage,'banked')
  assert.equal(drift.paidThisTick,false)
  race.miniTurbo=turboSeconds[1]
  race.miniTurboTier=1
  race.assistBraking=0
  tick()
  assert.equal(race.miniTurbo,turboSeconds[2])
  assert.equal(drift.paidThisTick,true)
  tick()
  assert.equal(drift.paidThisTick,false)
})
