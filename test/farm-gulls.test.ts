import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { itemTime } from '../src/race-items'
import { FinishReplay } from '../src/replay'
import { racingTracks, tracks } from '../src/tracks'

const track=racingTracks.find(t=>t.id==='saebol-1')!
const car=cars.find(c=>c.id==='cx30')!, tune=makeTune(car)
const dt=1/120
const gas={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}

function grid(assisted=false) {
  const r=new Race(track,car,tune,false,'rookie',0,assisted)
  r.items.setSeed(624)
  r.seedGrid(624)
  return r
}

test('only the full local three-lap Sæból 1 grid has a flight, absent from replay and network',()=>{
  const r=grid()
  assert.ok(r.gulls && grid(true).gulls)
  for(const t of [tracks.find(t=>t.id===track.id)!,racingTracks[0],{...track,laps:1}])
    assert.equal(new Race(t,car,tune,false,'pro').gulls,undefined)
  assert.equal(new Race(track,car,tune,false,'rookie',1).gulls,undefined)
  assert.equal(new Race(track,car,tune,false,'club',0,false,cars.slice(1,4)).gulls,undefined)
  const replay=new FinishReplay()
  r.countdown=0
  r.player.distance=track.length*3-120
  for(let i=0;i<8;i++) {r.time+=dt;replay.record(r)}
  const frame=replay.sample(0)!
  assert.ok(frame && !('gulls' in frame))
  r.bindNetworkItems(r.items,0)
  assert.equal(r.gulls,undefined)
})

test('the first left nudge earns the flight on the line, never from the shared pad or a nitro press',()=>{
  for(const gesture of ['left','pedal','hold','tap','right']){
    const r=grid(true),birds=r.gulls!
    let crossed=false,pad=false
    for(let i=0;i<6500&&r.player.distance<1120;i++){
      const d=r.player.distance
      r.step(dt,{...gas,boost:gesture==='hold'||gesture==='tap'&&d>=920&&d<970,
        steer:d>=920&&d<947?(gesture==='left'?-1:gesture==='right'?1:0):0})
      if(r.items.riddenPad && Math.abs(r.items.riddenPad.distance-929)<1)pad=true
      const at=r.player.distance
      if(d<960 && at>=960) {
        crossed=true
        assert.equal(birds.elapsed,0)
      }
      assert.equal(birds.active,gesture==='left'&&at>=960&&at<1120)
    }
    assert.ok(crossed && pad && r.player.distance>=1120)
    assert.equal(birds.elapsed,0)
  }
})

function approach() {
  const r=grid(),p=r.player,birds=r.gulls!
  p.distance=929
  p.lateral=0
  const tick=(at:number,x=p.lateral,time=dt)=>{
    const d=p.distance,lateral=p.lateral
    p.distance=at
    p.lateral=x
    birds.step(d,lateral,p,r.items,time)
  }
  return {r,p,birds,tick}
}

test('use the interpolated centre band on either side, then latch only once even at rest',()=>{
  for(const side of [-1,1])for(const [from,to,active] of [[2.4,2.4,true],[2.5,2.25,true],[2.6,2.3,false],[6,6,false]] as const){
    const {p,birds,tick}=approach()
    p.lateral=from*side
    for(let d=930;d<960;d++)tick(d)
    tick(961,to*side)
    assert.equal(birds.active,active)
    tick(961)
    tick(961,p.lateral,0)
    assert.equal(birds.elapsed,active?dt:0)
    tick(960)
    tick(959)
    tick(960)
    assert.equal(birds.active,false)
  }
})

test('contact, a recovery or a discontinuity costs only this visit',()=>{
  for(const fault of ['knock','item','reset','jump','cut','side','disabled','other']){
    const {p,r,birds,tick}=approach()
    for(let d=930;d<=960;d++){
      if(d===942) {
        if(fault==='knock')birds.knock()
        if(fault==='item')r.items.player.hit=itemTime.hit
        if(fault==='reset')birds.breakPath()
        if(fault==='jump')d+=10
        if(fault==='cut')p.distance+=.2
        if(fault==='side')p.lateral=1
        if(fault==='disabled')r.items.setEnabled(false)
        if(fault==='other')r.items.playerIndex=1
      }
      tick(d,0)
      r.items.playerIndex=0
      r.items.player.hit=0
      r.items.setEnabled(true)
    }
    assert.equal(birds.active,false,fault)
    for(let lap=1;lap<3;lap++){
      const base=lap*track.length
      for(let d=928;d<=960;d++)tick(base+d)
      assert.equal(birds.active,true)
      birds.knock()
      tick(base+961)
      assert.equal(birds.active,false)
    }
  }
})

test('jumping directly onto the line never launches, and a fresh grid starts neutral',()=>{
  const {r,p,birds,tick}=approach()
  p.distance=959.9
  tick(960.1)
  assert.equal(birds.active,false)
  r.countdown=0
  r.step(dt,gas)
  assert.equal(birds.active,false)
  const fresh=grid()
  assert.equal(fresh.gulls!.active,false)
  assert.equal(fresh.gulls!.elapsed,0)
})

test('a real car collision on the approach blocks the reward after the shake fades',()=>{
  const r=grid(),p=r.player
  r.countdown=0
  Object.assign(p,{distance:929.75,lateral:0,speed:30})
  r.step(dt,gas)
  Object.assign(r.racers[1],{distance:p.distance+3.8,lateral:p.lateral,speed:15})
  r.step(dt,gas)
  assert.ok(r.impact>0)
  for(let i=0;i<400&&p.distance<960;i++)r.step(dt,gas)
  assert.ok(p.distance>=960 && Math.abs(p.lateral)<2.4)
  assert.equal(r.gulls!.active,false)
})

test('an impact during flight leaves empty posts until the flock is out of view',()=>{
  const {birds,tick}=approach()
  for(let d=930;d<=960;d++)tick(d)
  assert.ok(birds.active)
  for(let d=961;d<1120;d++) {
    if(d===1000||d===1005)birds.knock()
    tick(d)
    assert.equal(birds.active,d<1000)
    assert.equal(birds.interrupted,d>=1000)
    assert.ok(Math.abs(birds.elapsed-(d-960)*dt)<1e-10)
    assert.ok(Math.abs(birds.interruptedAt-(d>=1000?40*dt:0))<1e-10)
  }
  tick(1120)
  assert.equal(birds.interrupted,false)
  assert.equal(birds.interruptedAt,0)
  assert.equal(birds.elapsed,0)
})

test('an actual reset cancels a launched flight and cannot rearm it',()=>{
  const {r,birds,tick}=approach()
  for(let d=930;d<=960;d++)tick(d)
  assert.ok(birds.active)
  r.countdown=0
  r.step(dt,{...gas,reset:true})
  r.step(dt,gas)
  assert.equal(birds.active,false)
  assert.equal(birds.elapsed,0)
})

test('a rear bump sends the birds on their way, including a silent overlap back across the gate',()=>{
  for(const target of [960,983])for(const speed of [18,52]){
    const r=grid(),p=r.player,other=r.racers[1],birds=r.gulls!
    r.countdown=0
    Object.assign(p,{distance:929.75,lateral:0,speed:36})
    for(let i=0;i<240&&p.distance<target;i++)r.step(dt,gas)
    assert.ok(birds.active)
    const before=p.distance,elapsed=birds.elapsed
    Object.assign(other,{distance:before+p.halfLength+other.halfLength-.91,lateral:p.lateral,speed})
    r.step(dt,gas)
    assert.ok(p.distance<before)
    assert.equal(p.distance<960,target===960)
    assert.equal(r.impact>0,speed===18)
    assert.ok(!birds.active&&birds.interrupted)
    assert.equal(birds.interruptedAt,elapsed+dt)
    for(let i=0;i<12;i++)r.step(dt,gas)
    assert.ok(p.distance>960)
    assert.ok(!birds.active&&birds.interrupted)
    assert.ok(birds.elapsed>birds.interruptedAt)
    assert.equal(birds.interruptedAt,elapsed+dt)
  }
})

test('a genuine cut or recovery clears an interrupted flight immediately',()=>{
  for(const cut of ['back','forward','recovery']){
    const {birds,tick}=approach()
    for(let d=930;d<=983;d++)tick(d)
    tick(982)
    assert.ok(birds.interrupted)
    if(cut==='recovery')birds.breakPath()
    else tick(cut==='back'?968:999)
    assert.ok(!birds.active&&!birds.interrupted)
    assert.equal(birds.elapsed,0)
    assert.equal(birds.interruptedAt,0)
  }
})
