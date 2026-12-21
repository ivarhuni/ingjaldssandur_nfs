import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { makePocket } from '../src/item-rack'
import { Race } from '../src/race'
import { raceRows } from '../src/race-rows'
import { FinishReplay } from '../src/replay'
import { racingTracks, tracks } from '../src/tracks'

const track=racingTracks.find(t=>t.id==='saebol-3')!
const car=cars.find(c=>c.id==='cx30')!, tune=makeTune(car)
const row=raceRows(track).find(r=>r.line==='split')!.distance
const dt=1/120
const gas={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}

function grid(assisted=false) {
  const r=new Race(track,car,tune,false,'rookie',0,assisted)
  r.items.setSeed(624)
  r.seedGrid(624)
  r.countdown=0
  return r
}

// Every pocket taken: no cog is collected.
const fill=(r:Race)=>{while(r.items.player.rack.length<r.items.pockets)r.items.player.rack.push(makePocket('oil'))}

test('only a full local Sæból 3 race has a wagon and replay poses carry no act',()=>{
  const r=grid()
  assert.ok(r.parade && grid(true).parade)
  for(const t of [tracks.find(t=>t.id===track.id)!,racingTracks[0],{...track,laps:1}])
    assert.equal(new Race(t,car,tune,false,'pro').parade,undefined)
  assert.equal(new Race(track,car,tune,false,'rookie',1).parade,undefined)
  assert.equal(new Race(track,car,tune,false,'club',0,false,cars.slice(1,4)).parade,undefined)
  const replay=new FinishReplay()
  r.player.distance=track.length*3-120
  for(let i=0;i<8;i++) {r.time+=dt;replay.record(r)}
  const frame=replay.sample(0)!
  assert.ok(frame && !('parade' in frame))
  r.bindNetworkItems(r.items,0)
  assert.equal(r.parade,undefined)
})

test('assisted pedal and a short left steer give different acts at the same row, clear by the ford',()=>{
  for(const start of [0,835,860]) {
    const r=grid(true),toy=r.parade!
    let crossed=false
    for(let i=0;i<6000 && r.player.distance<1093;i++) {
      const d=r.player.distance
      r.step(dt,{...gas,steer:start && d>=start && d<start+25?-1:0})
      const at=r.player.distance
      if(d<row && at>=row) {
        crossed=true
        assert.equal(toy.elapsed,0)
      }
      assert.equal(toy.act,at<row||at>=1093?0:start?2:1)
      if(at>=1045 && at<1093)assert.ok(toy.elapsed>1)
    }
    assert.ok(crossed && r.player.distance>=1093)
    assert.equal(toy.elapsed,0)
  }
})

test('the actual strip wins over either footprint, even after moving off the pad',()=>{
  for(const side of [-1,1]) {
    const r=grid(),toy=r.parade!
    Object.assign(r.player,{distance:row-12,lateral:0,speed:30})
    r.items.step(dt,gas)
    assert.equal(r.items.riddenPad?.distance,row)
    Object.assign(r.player,{distance:row-.1,lateral:side*4.9})
    r.step(dt,gas)
    assert.equal(toy.act,2)
    r.step(dt,gas)
    assert.equal(toy.elapsed,dt)
    assert.equal(grid().parade!.act,0)
  }
})

test('a crate counts at its physical crossing even with no pickup, a magnet cannot choose from the verge',()=>{
  for(const condition of ['held','cooldown','magnet','other','disabled','remote']) {
    const r=grid()
    const side=condition==='held'||condition==='cooldown'
    Object.assign(r.player,{distance:row-.1,lateral:side?-4.9:7.7,speed:30})
    if(condition==='held')fill(r)
    if(condition==='cooldown')for(const g of r.items.gates)if(g.kind==='crate')g.cooldown=5
    if(condition==='magnet')r.items.player.magnet=5
    if(condition==='other')Object.assign(r.racers[1],{distance:row,lateral:0,speed:30})
    if(condition==='disabled'||condition==='remote') {
      r.player.lateral=4.9
      if(condition==='disabled')r.items.setEnabled(false)
      else r.items.playerIndex=1
    }
    r.step(dt,gas)
    assert.equal(r.parade!.act,side?1:0,condition)
    if(side)assert.equal(r.items.choiceAt(0).pickup,undefined)
    if(condition==='magnet')assert.ok(r.items.choiceAt(0).pickup)
    if(condition==='other')assert.ok(r.items.events.some(e=>e.kind==='pad'&&e.racer===1))
  }
})

test('late strip contact after a miss or a side crossing cannot change the choice',()=>{
  for(const lane of [4.9,7.7]){
    const r=grid()
    fill(r)
    Object.assign(r.player,{distance:row-.1,lateral:lane,speed:30})
    r.step(dt,gas)
    r.player.lateral=0
    r.step(dt,gas)
    assert.equal(r.items.riddenPad?.distance,row)
    assert.equal(r.parade!.act,lane===4.9?1:0)
  }
})

test('recovery, wrong-way and discontinuity cancel the visit, and each new lap can play',()=>{
  for(const reason of ['reset','back','jump','cut','disabled']){
    const r=grid(),toy=r.parade!
    Object.assign(r.player,{distance:row-.1,lateral:4.9,speed:30})
    r.step(dt,gas)
    assert.equal(toy.act,1)
    const d=r.player.distance
    if(reason==='jump'||reason==='back') {
      r.player.distance=reason==='jump'?d+40:d-1
      toy.step(d,4.9,r.player,r.items,dt)
    } else {
      if(reason==='disabled')r.items.setEnabled(false)
      if(reason==='cut')r.player.distance=d+20
      r.step(dt,{...gas,reset:reason==='reset'})
    }
    assert.equal(toy.act,0,reason)
    r.items.setEnabled(true)
    for(let lap=0;lap<3;lap++){
      const line=track.length*lap+row
      r.player.lateral=4.9
      for(let ahead=20;ahead>=0;ahead--){
        r.player.distance=line-ahead
        toy.step(line-ahead-1,4.9,r.player,r.items,dt)
      }
      assert.equal(toy.act,lap?1:0)
    }
  }
  const r=grid()
  Object.assign(r.player,{distance:row-1,lateral:-4.9,speed:30})
  r.step(dt,{...gas,reset:true})
  for(let i=0;i<24;i++)r.step(dt,gas)
  assert.ok(r.player.distance>row && r.items.riddenPad)
  assert.equal(r.parade!.act,0)
})

test('the crossing uses the line between ticks, rejects cuts and includes pad contact on the row tick',()=>{
  for(const [from,to,act] of [[3.4,3.0,1],[3.0,3.15,0],[2,7.8,0],[0,0,2]] as const) {
    const r=grid()
    Object.assign(r.player,{distance:row+.25,lateral:to,speed:35})
    r.items.step(dt,gas)
    r.parade!.step(row-.25,from,r.player,r.items,dt)
    assert.equal(r.parade!.act,act)
  }
})
