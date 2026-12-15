import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { raceFestival } from '../src/race-festival'
import { racingTracks, tracks } from '../src/tracks'
import { makeWorld, rewindSun, updateWorld } from '../src/world'

const track=racingTracks.find(t=>t.id==='hraun')!
const car=cars.find(c=>c.id==='cx30')!, tune=makeTune(car)
const dt=1/120
const gas={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
function grid(assisted=true) {
  const race=new Race(track,car,tune,false,'rookie',0,assisted)
  race.seedGrid(624)
  race.items.setSeed(624)
  race.countdown=0
  return race
}

test('the mitten is exclusive to full local Hraun races, with or without steering help',()=>{
  const race=grid()
  assert.ok(race.mitten && grid(false).mitten)
  race.bindNetworkItems(race.items,0)
  assert.equal(race.mitten,undefined)
  for(const t of [tracks.find(t=>t.id==='hraun')!,racingTracks[0],{...track,laps:1}])
    assert.equal(new Race(t,car,tune,false,'pro').mitten,undefined)
  assert.equal(new Race(track,car,tune,false,'rookie',1).mitten,undefined)
  assert.equal(new Race(track,car,tune,false,'club',0,false,cars.slice(1,4)).mitten,undefined)
})

test('the player must actually ride the first strip, even with another driver on it',()=>{
  const r=grid(false)
  Object.assign(r.player,{distance:350,lateral:-5.7,speed:24})
  Object.assign(r.racers[1],{distance:350,lateral:0,speed:24})
  for(let i=0;i<12;i++)r.step(dt,gas)
  assert.ok(r.items.events.some(e=>e.kind==='pad' && e.racer===1))
  assert.equal(r.items.riddenPad,undefined)
  assert.equal(r.mitten!.launch,0)
  const other=r.items.gates.find(g=>g.kind==='pad' && g.distance>500)!
  Object.assign(r.player,{distance:other.distance,lateral:other.lateral})
  r.step(dt,gas)
  assert.equal(r.items.riddenPad,other)
  assert.equal(r.mitten!.launch,0)
})

test('two real approaches throw once, with only the right line earning the flip',()=>{
  for(const right of [false,true]){
    const r=grid(),play=r.mitten!,fair=raceFestival(track,'day',()=>0)!
    const glove=fair.root.getObjectByName('Knitted red mitten') as Mesh
    const flash=fair.root.getObjectByName('Two golden glints') as Mesh
    const vertices=glove.geometry.attributes.position
    let launch=0,seen=false,spark=false
    for(let i=0;i<4000 && r.player.distance<518;i++){
      const d=r.player.distance
      r.step(dt,{...gas,steer:right && d>=381 && d<410?1:0})
      const at=r.player.distance
      if(!launch && play.launch){
        assert.equal(r.items.riddenPad,r.items.gates.find(g=>g.kind==='pad'))
        assert.ok(at>=350 && at<351)
        launch=play.launch
      }
      fair.update(r.time,at,play)
      if(at>=381 && at<421){
        assert.equal(play.launch,launch)
        assert.ok(glove.parent!.visible)
        const {position,right}=track.at(475)
        const delta=glove.getWorldPosition(new Vector3()).sub(position)
        assert.ok(Math.abs(delta.dot(right)-3)<1e-6 && delta.y>5.5)
        seen=true
      }
      if(at<467)assert.equal(play.caught,false)
      if(at>=467 && at<500)assert.equal(play.caught,right)
      if(flash.visible)spark=true
      if(at>=480 && at<500)assert.equal(glove.parent!.visible,right)
    }
    assert.ok(launch && seen && r.player.distance>=518)
    assert.equal(spark,right)
    assert.equal(glove.geometry.attributes.position,vertices)
    assert.ok(!glove.parent!.visible && !play.launch)
  }
})

test('the interpolated crossing is final, and reversal, jumps and recovery extinguish the throw',()=>{
  for(const [from,to,hit] of [[.5,1.5,true],[.2,1.6,false],[1.7,.5,true]] as const){
    const r=grid(),m=r.mitten!
    for(let lap=0;lap<3;lap++){
      const base=lap*track.length
      Object.assign(r.player,{distance:base+351,lateral:0,speed:20})
      r.step(dt,gas)
      assert.ok(m.launch)
      const line=base+467
      Object.assign(r.player,{distance:line+.25,lateral:to})
      m.step(line-.25,from,r.player,r.items,dt)
      assert.equal(m.caught,hit)
      r.player.lateral=hit?-3:3
      m.step(r.player.distance,to,r.player,r.items,dt)
      assert.equal(m.caught,hit)
      r.player.distance=line-.25
      m.step(line+.25,to,r.player,r.items,dt)
      assert.ok(!m.launch && !m.caught)
      r.player.distance=line+.25
      m.step(line-.25,from,r.player,r.items,dt)
      assert.ok(!m.launch && !m.caught)
    }
  }
  const reset=grid()
  Object.assign(reset.player,{distance:351,lateral:-5.6,speed:18})
  reset.step(dt,{...gas,reset:true})
  reset.step(dt,gas)
  assert.ok(reset.items.riddenPad && !reset.mitten!.launch)
  for(const action of ['jump','reset','reverse','off']){
    const r=grid(),m=r.mitten!
    Object.assign(r.player,{distance:351,lateral:1,speed:22})
    r.step(dt,gas)
    assert.ok(m.launch)
    const d=r.player.distance
    if(action==='jump'||action==='reverse'){
      r.player.distance=action==='jump'?470:d-.1
      m.step(d,1,r.player,r.items,dt)
    }else{
      if(action==='off')r.items.setEnabled(false)
      r.step(dt,{...gas,reset:action==='reset'})
    }
    r.items.setEnabled(true)
    for(let i=0;i<6;i++)r.step(dt,gas)
    assert.ok(!m.launch && !m.caught,action)
  }
})

test('pause holds a pose, and replay, reduced motion and retry hide the throw',()=>{
  const r=grid(),world=makeWorld(track,'aurora')
  const flight=world.getObjectByName('Hraun · flying mitten')!
  Object.assign(r.player,{distance:351,speed:25})
  r.step(dt,gas)
  updateWorld(world,.02,true,365,r)
  assert.ok(flight.visible)
  const pose=flight.position.clone()
  r.step(0,{...gas,reset:true})
  updateWorld(world,0,true,365,r)
  assert.ok(flight.position.equals(pose))
  updateWorld(world,0,true,365)
  assert.ok(!flight.visible)
  updateWorld(world,.02,false,365,r)
  assert.ok(!flight.visible)
  updateWorld(world,0,true,365,r)
  assert.ok(flight.visible)
  rewindSun(world)
  assert.ok(!flight.visible)
  updateWorld(world,0,true,365,grid())
  assert.ok(!flight.visible)
})
