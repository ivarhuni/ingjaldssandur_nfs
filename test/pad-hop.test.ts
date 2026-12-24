import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { turboSeconds } from '../src/circuit-drift'
import { PadHop } from '../src/pad-hop'
import { Race } from '../src/race'
import { raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { withOpenSides } from '../src/open-track'
import { racingTracks, tracks } from '../src/tracks'
import type { Drive } from '../src/types'

const dt=1/120
const car=cars[0]
const gas:Drive={throttle:1,brake:0,steer:0,handbrake:false,boost:false,reset:false,shiftDown:false,shiftUp:false,clutch:0}
const tap={...gas,handbrake:true}
function approach(gap=10,assisted=false,turn:0|1=1,level:'rookie'|'club'=assisted?'rookie':'club') {
  const r=new Race(tracks[0],car,makeTune(car),false,level,turn,assisted)
  const g=r.padHop!.target!
  Object.assign(r,{countdown:0,nitro:.25,gear:4})
  Object.assign(r.player,{distance:g.distance-g.length*.5-gap,lateral:g.lateral,speed:35})
  return r
}
function drive(r:Race,ticks:number,input:Drive=gas) {
  for(let i=0;i<ticks;i++)r.step(dt,input)
}

test('a real hop at the gold sill refills the bottle once, then gives one small push after pad thrust ends',()=>{
  const r=approach()
  const original=r.padHop!.target!
  drive(r,8,tap)
  let launches=0,awards=0
  for(let i=0;i<320;i++) {
    const fuel=r.nitro,burst=r.miniTurbo
    r.step(dt,gas)
    if(r.nitro-fuel>.1) {
      awards++
      assert.ok(Math.abs(r.nitro-fuel-.2)<.001)
      assert.equal(r.padHop!.cue,'landed')
      assert.equal(r.padHop!.flash,1)
      assert.equal(r.items.riddenPad,original)
      assert.notEqual(r.padHop!.target,original)
    }
    if(!burst && r.miniTurbo) {
      launches++
      assert.equal(r.miniTurboTier,1)
      assert.equal(r.miniTurbo,turboSeconds[1])
      assert.ok(r.player.boost)
    }
    assert.ok(!(r.miniTurbo && (r.items.riddenPad || r.items.player.pad)))
  }
  assert.equal(awards,1)
  assert.equal(launches,1)
  assert.equal(r.miniTurbo,0)
  assert.equal(r.padHop!.flash,0)
})

test('the approach teaches before the tap window and accepts a little lateness, with extra Rookie time',()=>{
  for(const [gap,assisted,stage,award] of [
    [43,false,'flags',false],[21,false,'flags',false],[16,false,'hop',true],
    [-6,false,'hop',true],[-13,false,undefined,false],
    [21,true,'hop',true],[-13,true,'hop',true],
  ] as const) {
    const r=approach(gap,assisted)
    r.step(dt,gas)
    assert.equal(r.padHop!.cue,stage,String(gap))
    drive(r,8,tap)
    drive(r,75)
    assert.equal(r.nitro>.4,award,String(gap))
  }
})

test('a tap at the first Hraun cue survives Rookie corner braking on the way to the strip',()=>{
  const track=racingTracks.find(t=>t.id==='hraun')!
  const r=new Race(track,car,makeTune(car),false,'rookie',1,true)
  const gate=r.padHop!.target!
  for(let i=0;i<2500 && r.padHop!.cue!=='hop';i++)r.step(dt,gas)
  assert.equal(r.padHop!.cue,'hop')
  let awards=0,braking=0
  for(let i=0;i<160;i++) {
    r.step(dt,i<7?tap:gas)
    braking=Math.max(braking,r.assistBraking)
    if(r.padHop!.flash===1) {
      assert.equal(r.items.riddenPad,gate)
      awards++
    }
  }
  assert.ok(braking>.2)
  assert.equal(awards,1)
})

test('only assisted Rookie gets extra travel time, without an earlier tap or an unlimited wait',()=>{
  for(const [level,aided,gap,delay,won] of [
    ['rookie',true,26,.76,false], ['rookie',true,21,.80,true], ['rookie',true,21,.91,false],
    ['rookie',false,14,.56,false], ['club',true,14,.56,false], ['club',false,14,.56,false],
  ] as const) {
    const r=approach(gap,aided,1,level),gate=r.padHop!.target!
    r.step(dt,tap)
    // Place the first real pad contact on either side of the time limit.
    r.time=delay
    r.player.distance=gate.distance-gate.length*.5
    drive(r,2)
    assert.equal(r.items.riddenPad,gate)
    assert.equal(r.padHop!.flash>0,won,[level,aided,delay].join(' '))
  }
})

for(const [id,index] of [['saebol',0],['saebol',1],['brekka',1]] as const) {
  // Nobody steers here: keep the car on the marked road between the laps.
  const track=withOpenSides(racingTracks.find(t=>t.id===id)!,false)
  const fork=raceStunts(track).forks[index]
  for(const level of ['rookie','club'] as const) test(`gold flags follow the lane lock on ${id} fork ${index+1} in ${level}`,()=>{
    const r=new Race(track,car,makeTune(car),false,level,0,level==='rookie')
    r.countdown=0
    const p=r.player,hop=r.padHop!
    for(const lap of [0,1]) {
      const offset=lap*track.length
      const side=lap===0?-fork.fastSide:fork.fastSide
      Object.assign(p,{distance:offset+fork.start,lateral:side*4.5,speed:40})
      r.step(dt,gas)
      const strip=hop.target!
      const sill=offset+strip.distance-strip.length*.5
      assert.equal(Math.sign(strip.lateral),fork.fastSide)
      assert.equal(p.branch,0)
      for(let i=0;!p.branch && i<120;i++) {
        assert.equal(hop.cue,'flags')
        r.step(dt,gas)
      }
      assert.equal(p.branch,side)
      assert.equal(hop.offered,side===fork.fastSide)
      assert.equal(hop.cue,side===fork.fastSide?'flags':undefined)
      for(let i=0;p.distance<sill && i<360;i++) {
        if(side!==fork.fastSide) assert.equal(hop.cue,undefined)
        r.step(dt,gas)
      }
      assert.ok(p.distance>=sill)
      assert.equal(hop.target,strip)
      assert.equal(hop.cue,side===fork.fastSide?'hop':undefined)
      for(let i=0;p.branch && i<360;i++) r.step(dt,gas)
      assert.equal(p.branch,0)
      assert.notEqual(hop.target,strip)
      assert.equal(hop.cue,undefined)
    }
  })
}

test('a lane lock does not hide flags for a strip beyond the merge',()=>{
  const track=racingTracks.find(t=>t.id==='saebol')!
  const fork=raceStunts(track).forks[0]
  const r=new Race(track,car,makeTune(car),false,'rookie',0,true)
  const hop=new PadHop([{...r.padHop!.target!,distance:fork.end+10,lateral:-4.8}])
  Object.assign(r.player,{distance:fork.end-38,lateral:4.8,speed:36})
  r.keepLane()
  assert.equal(r.player.branch,1)
  hop.update(r,gas)
  assert.equal(hop.offered,true)
  assert.equal(hop.cue,'flags')
})

test('ordinary strips keep their thrust, and early holds, rapid tapping or the wrong lane earn no extra fuel',()=>{
  for(const mode of ['no tap','hold','spam','wrong lane','unmarked','off pad'] as const) {
    const r=approach(mode==='hold'?28:11)
    if(mode==='wrong lane')r.player.lateral=0
    if(mode==='unmarked') {
      const g=r.items.gates.filter(g=>g.kind==='pad')[1]
      Object.assign(r.player,{distance:g.distance-g.length*.5-9,lateral:g.lateral})
    }
    if(mode==='off pad') {
      const g=r.padHop!.target!
      r.player.distance=g.distance-g.length*.5
      r.step(dt,gas)
      assert.equal(r.items.riddenPad,g)
      r.player.lateral=0
    }
    let pad=false
    for(let i=0;i<144;i++) {
      const pressed=mode==='hold' || (mode==='spam'?i%9<4:mode!=='no tap' && i<8)
      r.step(dt,pressed?tap:gas)
      pad ||= r.items.player.pad>0
      assert.equal(r.padHop!.flash,0,mode)
    }
    assert.equal(pad,mode!=='wrong lane',mode)
    assert.ok(r.nitro<.4,mode)
  }
})

test('recovery, driver braking or a new slide cancel a delayed kick, and a full bottle never overfills',()=>{
  for(const action of [{reset:true},{brake:.5},{throttle:0},{handbrake:true}]) {
    const r=approach()
    r.nitro=.97
    drive(r,8,tap)
    drive(r,36)
    assert.equal(r.nitro,1)
    assert.equal(r.padHop!.cue,'landed')
    r.step(dt,{...gas,...action})
    for(let i=0;i<360;i++) {
      r.step(dt,gas)
      assert.equal(r.miniTurbo,0)
    }
  }
})

test('a normal nitro request keeps the bottle, and a waiting kick never fights corner help',()=>{
  for(const assist of [false,true]) {
    const r=approach(10,assist)
    drive(r,8,tap)
    drive(r,60)
    let waited=false,fired=false
    for(let i=0;i<320;i++) {
      const boost=!assist && i<155
      r.step(dt,{...gas,boost})
      if(!r.items.player.pad && (boost || r.assistBraking>=.1)) {
        waited=true
        assert.equal(r.miniTurbo,0)
      }
      fired ||= r.miniTurbo>0
    }
    assert.ok(waited && fired)
  }
})

test('Rookie keeps a kick through Villingadalur corner braking without overpowering the assist',()=>{
  const track=tracks.find(t=>t.id==='villingadalur')!
  const r=new Race(track,car,makeTune(car),false,'rookie',1,true)
  const g=r.padHop!.target!
  Object.assign(r,{countdown:0,nitro:.25,gear:4})
  Object.assign(r.player,{distance:g.distance-g.length*.5-6,lateral:g.lateral,speed:26})
  drive(r,7,tap)
  let waited=false
  for(let i=0;i<550;i++) {
    r.step(dt,gas)
    if(r.miniTurbo) {
      assert.ok(waited)
      assert.ok(r.assistBraking<.1 && r.throttle>.2)
      return
    }
    if(!r.items.player.pad && r.assistBraking>=.1)waited=true
  }
  assert.fail('the assisted corner swallowed the reward')
})

test('gold flags occur at fixed, safe strips on every local circuit and return only on another lap',()=>{
  for(const t of tracks) {
    const r=new Race(t,car,makeTune(car),false,'club')
    const pads=r.items.gates.filter(g=>g.kind==='pad')
    const hop=r.padHop!
    assert.ok(pads.length>3,t.id)
    for(let i=0;i<pads.length;i+=3) {
      assert.equal(hop.target,pads[i],t.id)
      r.player.distance=pads[i].distance+pads[i].length
      hop.update(r,gas)
    }
    assert.equal(hop.target,undefined)
    r.player.distance=0
    hop.update(r,gas)
    assert.equal(hop.target,undefined)
    r.player.distance=t.length
    hop.update(r,gas)
    assert.equal(hop.target,pads[0])
  }
  const r=approach(10,false,0)
  assert.ok(r.padHop instanceof PadHop)
  r.bindNetworkItems(r.items,0)
  assert.equal(r.padHop,undefined)
  assert.equal(new Race(road624,car,makeTune(car),false,'club').padHop,undefined)
})
