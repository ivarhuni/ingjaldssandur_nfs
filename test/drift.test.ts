import test from 'node:test'
import assert from 'node:assert/strict'
import { airstrip, airstripFrame } from '../src/airstrip'
import { cars, makeTune } from '../src/cars'
import { driftLine } from '../src/drift-line'
import { DriftRun, driftVenues, driftBest, saveDrift, slideWindow } from '../src/drift-run'
import { terrainFor } from '../src/terrain-height'
import type { Drive } from '../src/types'

const [strip,beach]=driftVenues
const gas:Drive={
  throttle:1,steer:0,clutch:0,brake:0,shiftUp:false,shiftDown:false,
  boost:false,handbrake:false,reset:false
}
const newRun=(venue=strip,car=cars[0])=>new DriftRun(venue,car,makeTune(car))
const direction=(run:DriftRun)=>Math.sign(run.gates[run.next]?.side ?? 0)

test('Flugstöðin Ingjaldssandi stays inside the graded BIID strip including the flag bases',()=>{
  assert.equal(strip.name,'Flugstöðin Ingjaldssandi')
  assert.equal(strip.track.id,'airport')
  const runway=airstripFrame(strip.track)
  const line=driftLine(strip)
  for(let s=0;s<=strip.length;s+=2) for(const side of [-9.75,0,9.75]) {
    const p=line.at(s,side)
    const frame=runway.project(p.x,p.z)
    assert.ok(Math.abs(frame.along-s-105)<.03)
    assert.ok(frame.along<airstrip.length && Math.abs(frame.lateral)<airstrip.width*.5)
    assert.ok(Math.abs(frame.lateral-side)<.001)
    assert.equal(p.y,strip.track.at(s+50).position.y)
  }
})

test('Fjaran follows the dry strand facing east, clear of Áin and the Sæból road',()=>{
  assert.equal(beach.name,'Fjaran')
  assert.equal(beach.track.id,'saebol')
  const terrain=terrainFor(beach.track)
  const line=driftLine(beach)
  const start=line.at(0,0),end=line.at(beach.length,0)
  assert.ok(start.x<0 && end.x-start.x>560)
  for(let s=0;s<=beach.length;s+=2) for(const side of [-9.75,0,9.75]) {
    const p=line.at(s,side)
    const inland=p.z-terrain.shoreline(p.x)
    assert.ok(inland>8 && inland<30)
    assert.ok(!terrain.wet(p.x,p.z) && p.y>.3)
    assert.equal(p.y,terrain.height(p.x,p.z))
    assert.ok(terrain.riverDistance(p.x,p.z)>110)
    assert.ok(terrain.nearbyRoad(p.x,p.z)>40)
  }
})

test('a steering input alone does not launch, and straight-line boost does not score',()=>{
  for(const venue of driftVenues) {
    const run=newRun(venue)
    for(let i=0;i<600;i++) run.advance(1/60,{...gas,throttle:0,steer:1,handbrake:true,boost:true})
    assert.equal(run.started,false)
    assert.equal(run.elapsed,0)
    for(let i=0;i<2000 && !run.finished;i++) run.advance(1/30,{...gas,boost:true})
    assert.equal(run.finished,true)
    assert.equal(run.next,10)
    assert.equal(run.hits,0)
    assert.equal(run.score,0)
    assert.equal(run.angle,0)
    assert.equal(run.multiplier,1)
  }
})

test('every vehicle can beat both targets with simple steering, including a half-tilted stick',()=>{
  for(const car of cars) for(const venue of driftVenues) for(const steering of [1,.5]) {
    const run=newRun(venue,car)
    for(let i=0;i<3000 && !run.finished;i++) {
      run.advance(1/60,{...gas,steer:direction(run)*steering})
      assert.ok(Math.abs(run.lateral)<8)
      assert.ok(run.angle<61)
      if(run.sliding) assert.ok(run.speed>5.8 && run.angle>6)
    }
    const message=car.id+' '+venue.name+' '+steering
    assert.equal(run.hits,10,message)
    assert.ok(run.linked>=8,message)
    assert.ok(run.score>=venue.target,message)
    assert.equal(run.distance,venue.length,message)
    assert.ok(run.elapsed>15 && run.elapsed<35,message)
    const {score,elapsed}=run
    run.advance(.1,{...gas,reset:true})
    assert.equal(run.score,score)
    assert.equal(run.elapsed,elapsed)
  }
})

test('releasing the key when the arrow points forward holds the gate line',()=>{
  for(const venue of driftVenues) {
    const run=newRun(venue)
    for(let i=0;i<2000 && !run.finished;i++) {
      const target=run.gates[run.next]?.side ?? 0
      const offset=target-run.lateral
      run.advance(1/30,{...gas,steer:Math.abs(offset)<2?0:Math.sign(offset)})
    }
    assert.equal(run.hits,10)
    assert.ok(run.score>=venue.target)
  }
})

test('a mirrored weave misses every gate, never builds a chain and stays short of the target',()=>{
  for(const car of cars) for(const venue of driftVenues) {
    const run=newRun(venue,car)
    const message=car.id+' '+venue.name
    for(let i=0;i<3000 && !run.finished;i++) {
      run.advance(1/60,{...gas,steer:-direction(run)})
      assert.equal(run.multiplier,1,message)
    }
    assert.equal(run.finished,true,message)
    assert.equal(run.hits,0,message)
    assert.ok(run.score<venue.target,message+' '+run.score)
  }
})

test('boost and handbrake cannot beat the target outside every flag, or refill the broken chain',()=>{
  for(const car of cars) for(const venue of driftVenues){
    const run=newRun(venue,car)
    for(let i=0;i<3600 && !run.finished;i++){
      run.advance(1/60,{...gas,boost:true,handbrake:true,steer:-direction(run)})
      if(run.next) assert.equal(run.chain,0)
    }
    assert.ok(run.finished)
    assert.equal(run.hits,0)
    assert.ok(run.score>0 && run.score<venue.target,car.id+' '+venue.name+' '+run.score)
  }
})

test('a late miss breaks the chain, keeps banked and sliding points and relinks after a clean gate',()=>{
  for(const venue of driftVenues) {
    const run=newRun(venue)
    let late=Infinity,banked=0,missed=-1,slid=false,relinked=false
    for(let i=0;i<3000 && !run.finished;i++) {
      if(run.next===3) late=Math.min(late,run.elapsed)
      // Hold the gate 3 line for 1.4 s before turning towards gate 4.
      const hold=run.next===3 && run.elapsed-late<1.4
      run.advance(1/60,{...gas,steer:hold?-direction(run):direction(run)})
      assert.ok(run.score>=banked,venue.name)
      banked=run.score
      if(run.next===4) {
        if(missed<0) {
          missed=run.score
          assert.deepEqual(run.notice,{result:'missed',bonus:0,broke:true},venue.name)
        }
        assert.equal(run.multiplier,1,venue.name)
        if(run.score>missed) slid=true
      }
      if(run.next>4 && run.multiplier>1) relinked=true
    }
    assert.equal(run.gates[3].result,'missed',venue.name)
    assert.notEqual(run.gates[4].result,'missed',venue.name)
    assert.equal(run.hits,9,venue.name)
    assert.ok(slid && relinked,venue.name)
  }
})

test('a flick grows a chain, coasting preserves banked points and reset recentres',()=>{
  const run=newRun()
  const drive=(seconds:number,override:Partial<Drive>)=>{
    for(let i=0;i<seconds*60;i++) run.advance(1/60,{...gas,...override})
  }
  drive(1.5,{steer:1})
  drive(.6,{steer:-1})
  assert.ok(run.sliding && run.multiplier>1)
  assert.equal(run.chain,1)
  const {score}=run
  drive(1.5,{throttle:0,brake:1})
  assert.ok(run.multiplier>1 && run.chain>0 && run.chain<1)
  drive(slideWindow,{throttle:0,brake:1})
  assert.equal(run.multiplier,1)
  assert.equal(run.chain,0)
  assert.ok(run.score>=score)
  drive(1.2,{steer:1})
  assert.ok(run.lateral>0)
  const bank=run.score
  run.advance(1/60,{...gas,reset:true})
  assert.equal(run.lateral,0)
  assert.equal(run.angle,0)
  assert.equal(run.score,bank)
  assert.equal(run.chain,0)
})

test('the handbrake widens a slide and boost trades charge for speed',()=>{
  const slide=(handbrake:boolean,boost:boolean)=>{
    const run=newRun()
    for(let i=0;i<180;i++) run.advance(1/60,{...gas,handbrake,boost,steer:i>=150?1:0})
    return run
  }
  const base=slide(false,false),hard=slide(true,false),fast=slide(false,true)
  assert.ok(hard.angle>base.angle)
  assert.ok(hard.speed<base.speed)
  assert.ok(fast.boost && fast.speed>base.speed)
})

test('the same input timeline at 20, 30, 60 and 120 Hz gives identical scores and distances',()=>{
  const simulate=(hz:number)=>{
    const run=newRun(beach)
    for(let i=0;i<30*hz;i++) {
      const second=Math.floor(i/hz)
      run.advance(1/hz,{...gas,steer:second%4<2?-1:1,handbrake:second===3,boost:second===8})
    }
    assert.ok(run.finished)
    assert.ok(run.score>0)
    return [run.score,run.next,run.hits,run.linked,run.distance,run.elapsed,run.angle,run.lateral]
  }
  const reference=simulate(120)
  for(const hz of [60,30,20]) assert.deepEqual(simulate(hz),reference)
})

test('personal records are monotonic, per venue and work without a storage backend',()=>{
  assert.equal(saveDrift(strip.track,NaN),false)
  assert.equal(saveDrift(strip.track,-1),false)
  assert.equal(saveDrift(strip.track,13579),true)
  assert.equal(saveDrift(strip.track,13579),false)
  assert.equal(saveDrift(strip.track,5000),false)
  assert.equal(saveDrift(beach.track,9000),true)
  assert.equal(driftBest(strip.track),13579)
  assert.equal(driftBest(beach.track),9000)
})
