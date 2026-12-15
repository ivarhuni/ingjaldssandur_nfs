import assert from 'node:assert/strict'
import test from 'node:test'
import { cars,makeTune } from '../src/cars'
import { PinwheelGarden } from '../src/pinwheel-garden'
import { Race } from '../src/race'
import { racingTracks,tracks } from '../src/tracks'

const track = racingTracks.find(t=>t.id==='astun')!
const car = cars[0], tune = makeTune(car), dt = 1/120

test('only full local grids and Cups on the three-lap garden route can play',()=>{
  const r = new Race(track,car,tune,false,'rookie')
  assert.ok(r.garden)
  const roster = r.racers.slice(1).map(p=>p.car)
  assert.ok(new Race(track,car,tune,false,'pro',0,false,roster).garden)
  assert.equal(new Race(track,car,tune,false,'club',0,false,roster.slice(0,3)).garden,undefined)
  for (const t of [tracks[1],racingTracks[0],{...track,laps:1}])
    assert.equal(new Race(t,car,tune,false,'rookie').garden,undefined)
  assert.equal(new Race(track,car,tune,false,'rookie',1).garden,undefined)
  r.bindNetworkItems(r.items,0)
  assert.equal(r.garden,undefined)
})

function stretch(g:PinwheelGarden,a:number,b:number,steer=0,dx=0) {
  for(let d=a;d<b;d++)g.step(d,d+1,steer,dx,dt)
}

test('movement without a command, resistance and a quick twitch cannot select',()=>{
  const g = new PinwheelGarden(3000)
  stretch(g,185,205,0,.03)
  stretch(g,205,225,1,-.02)
  stretch(g,225,245,-1,0)
  stretch(g,245,250,1,.04)
  stretch(g,250,450)
  assert.equal(g.opened,0)
})

test('the latest deliberate turn wins and a later lap can finish the pair',()=>{
  const g = new PinwheelGarden(3000)
  stretch(g,185,215,1,.01)
  assert.ok(g.lean>0)
  assert.equal(g.side,1)
  stretch(g,215,245,-1,-.01)
  assert.ok(g.lean<0)
  assert.equal(g.side,-1)
  stretch(g,245,270)
  assert.equal(g.side,-1)
  stretch(g,270,317,1,.04)
  assert.equal(g.opened,2)
  assert.equal(g.since,0)
  stretch(g,317,449)
  assert.equal(g.opened,10)
  assert.equal(g.side,0)
  stretch(g,449,3185)
  assert.equal(g.opened,10)
  stretch(g,3185,3220,1,.02)
  stretch(g,3220,3360)
  assert.equal(g.opened,15)
  stretch(g,3360,6185)
  stretch(g,6185,6215,1,.02)
  stretch(g,6215,6354)
  assert.ok(g.since>10)
})

test('recovery between two flowers keeps just the one seen and lets the other sing next lap',()=>{
  const g = new PinwheelGarden(3000)
  stretch(g,185,215,1,.01)
  stretch(g,215,286)
  assert.equal(g.opened,1)
  g.breakPath()
  stretch(g,286,3185)
  assert.equal(g.opened,1)
  stretch(g,3185,3215,1,.01)
  stretch(g,3215,3286)
  assert.ok(g.since>10,'the first flower cannot repeat its note')
  stretch(g,3286,3353)
  assert.equal(g.opened,5)
  assert.equal(g.since,0)
})

test('pause freezes a lean and reverse, recovery or discontinuity abandon an uncommitted turn',()=>{
  for(const event of ['push','recovery','jump','gap']){
    const g = new PinwheelGarden(3000)
    stretch(g,185,215,-1,-.01)
    const snapshot = {...g}
    g.step(215,215,0,0,0)
    assert.deepEqual({...g},snapshot)
    if(event==='recovery')g.breakPath()
    if(event==='push')g.step(215,214,0,0,dt)
    if(event==='jump')g.step(215,260,0,0,dt)
    if(event==='gap')g.step(250,251,0,0,dt)
    assert.equal(g.side,0)
    stretch(g,215,410)
    assert.equal(g.opened,0)
  }
})

test('assisted pedal and short opposite taps at the same bend play different wheel pairs',()=>{
  for(const level of ['rookie','club'] as const)for(const steer of [-1,0,1]){
    const r = new Race(track,car,tune,false,level,0,true)
    r.seedGrid(624)
    r.items.setSeed(624)
    let held=0
    for(let i=0;i<3600&&r.player.distance<465;i++) {
      const command=r.player.distance>=235&&held++<38 ? steer : 0
      r.step(dt,{steer:command,throttle:1,brake:0,clutch:0,handbrake:false,boost:false,reset:false,shiftUp:false,shiftDown:false})
    }
    assert.ok(r.player.distance>=465)
    assert.equal(r.garden?.opened,steer<0?10:steer>0?5:0)
  }
})
