import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { raceFestival } from '../src/race-festival'
import { raceStunts } from '../src/race-stunts'
import { racingTracks, tracks } from '../src/tracks'
import { WhaleBreach } from '../src/whale-breach'
import { makeWorld, rewindSun, updateWorld } from '../src/world'
import { clearRoad } from './clear-road'

const track=racingTracks.find(t=>t.id==='saebol')!
const fork=raceStunts(track).forks[0]
const car=cars[0],tune=makeTune(car)
const gas={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
const dt=1/120

function pose(root:Group) {
  root.updateMatrixWorld(true)
  const meshes=root.getObjectsByProperty('isMesh',true) as Mesh[]
  return meshes.map(m=>[...m.matrixWorld.elements,...m.morphTargetInfluences!])
}

test('only a local twelve-car Sæból race answers the driver',()=>{
  const r=new Race(track,car,tune,false,'rookie')
  assert.ok(r.whales)
  r.bindNetworkItems(r.items,0)
  assert.equal(r.whales,undefined)
  for(const other of [racingTracks[0],tracks.find(t=>t.id==='saebol')!])
    assert.equal(new Race(other,car,tune,false,'rookie').whales,undefined)
  assert.equal(new Race(track,car,tune,false,'rookie',1).whales,undefined)
  assert.equal(new Race(track,car,tune,false,'club',0,false,cars.slice(1,4)).whales,undefined)
})

test('the first fork remembers the last locked lane, answers once and rearms on the next lap',()=>{
  const show=new WhaleBreach(track.length,fork)
  show.step(-18,1,dt)
  show.step(fork.start-1,1,dt)
  show.step(fork.end+1,0,dt)
  assert.ok(show.phase(1)<=0 && show.phase(-1)<=0)
  for(const lap of [1,2]){
    const base=lap*track.length,side=lap===1?-1:1
    show.step(base+fork.start+22,-side,dt)
    show.step(base+fork.end-50,side,dt)
    show.step(base+fork.end-1,0,dt)
    assert.ok(show.phase(side)<=0)
    show.step(base+fork.end+1,0,dt)
    assert.ok(show.phase(side)>0 && show.phase(-side)<0)
    show.step(base+fork.end+1,0,.49)
    assert.ok(show.phase(-side)>0)
    show.step(base+1760,0,dt)
    const finished=show.phase(side)
    show.step(base+fork.end-50,-side,dt)
    show.step(base+fork.end+1,0,dt)
    assert.equal(show.phase(side),finished)
    assert.ok(show.phase(-side)>1.67)
  }
})

test('two real lines produce opposite orders without using boost, hop or item controls',()=>{
  const fair=raceFestival(track,'day',()=>0)!
  const bodies=fair.root.getObjectsByProperty('name','Baleen, flukes and fountain') as Mesh[]
  for(const side of [-1,1]){
    const race=clearRoad(new Race(track,car,tune,false,'rookie',0,true))
    race.seedGrid(0)
    race.items.setSeed(0)
    let steer=0,branch=0,exit=0,pad=false
    const peak=[0,0],when=[0,0]
    for(let tick=0;tick<10000 && race.player.distance<1820;tick++){
      const d=race.player.distance
      if(tick%18===0)steer=side===1 && d>=1160 && d<1465 && race.player.lateral<4 ? .5 : 0
      race.step(dt,{...gas,steer})
      if(race.player.branch)branch=race.player.branch
      if(d<fork.end && race.player.distance>=fork.end)exit=race.time
      if(!exit)continue
      fair.update(race.time,race.player.distance,race.whales)
      for(const [i,body] of bodies.entries()){
        const spray=body.morphTargetInfluences![0]
        if(spray>peak[i]){peak[i]=spray;when[i]=race.time-exit}
        if(d>=1760)assert.equal(spray,0)
      }
      if(race.items.riddenPad)pad=true
    }
    assert.equal(branch,side)
    assert.ok(peak.every(p=>p>.99))
    assert.ok(Math.abs(when[side===-1?0:1]-.82)<.02)
    assert.ok(Math.abs(when[side===-1?1:0]-1.30)<.02)
    assert.ok(pad)
  }
})

test('both fountains crest before the strip even in the fastest vehicle with boost',()=>{
  const fastest=cars.reduce((a,b)=>a.topSpeed>b.topSpeed?a:b)
  const race=new Race(track,fastest,{...makeTune(fastest),kit:'turbo'},false,'club')
  const fair=raceFestival(track,'day',()=>0)!
  const bodies=fair.root.getObjectsByProperty('name','Baleen, flukes and fountain') as Mesh[]
  const peak=[0,0]
  Object.assign(race,{countdown:0,gear:6})
  Object.assign(race.player,{distance:fork.end-52,lateral:-4,speed:fastest.topSpeed/3.6})
  let boosted=false
  for(let n=0;n<650 && race.player.distance<1760;n++){
    const p=race.player
    race.step(dt,{...gas,boost:true,steer:Math.max(-1,track.at(p.distance).curvature*p.speed**2/30)})
    if(p.distance>=fork.end && p.boost)boosted=true
    fair.update(race.time,p.distance,race.whales)
    for(const [i,m] of bodies.entries())peak[i]=Math.max(peak[i],m.morphTargetInfluences![0])
  }
  assert.ok(boosted && race.player.distance>=1760)
  assert.ok(peak.every(p=>p>.99))
  assert.ok(bodies.every(m=>m.morphTargetInfluences![0]===0))
})

test('a full fountain moves the jets and drops without stretching the flukes',()=>{
  const fair=raceFestival(track,'aurora',()=>0)!
  for(const body of fair.root.getObjectsByProperty('name','Baleen, flukes and fountain') as Mesh[]){
    const pos=body.geometry.attributes.position,tip=new Vector3()
    body.morphTargetInfluences![0]=1
    let flukes=0,spray=0
    for(let j=0;j<pos.count;j++){
      body.getVertexPosition(j,tip)
      if(pos.getY(j)>3 && pos.getX(j)<-6){
        assert.ok(tip.equals(new Vector3().fromBufferAttribute(pos,j)))
        flukes++
      }
      if(tip.y>pos.getY(j)+5)spray++
    }
    assert.ok(flukes>0 && spray>0)
  }
})

test('the moving tether stays embedded in the belly',()=>{
  const fair=raceFestival(track,'aurora',()=>0)!
  const run=new WhaleBreach(track.length,fork)
  const ropes=fair.root.getObjectsByProperty('name','Mooring') as Mesh[]
  const bodies=fair.root.getObjectsByProperty('name','Baleen, flukes and fountain') as Mesh[]
  assert.equal(ropes.length,2)
  assert.equal(bodies.length,2)
  assert.equal(pose(fair.root).length,5) // Two whales, their moorings and the ford kite
  const tip=new Vector3()
  run.step(fork.end-45,1,dt)
  for(let n=0;n<300;n++){
    // Stop in sight of the balloons. The answer should still finish.
    run.step(1590,0,dt)
    fair.update(n*dt,1590,run)
    fair.root.updateMatrixWorld(true)
    for(const [i,rope] of ropes.entries()){
      const position=rope.geometry.attributes.position
      for(let j=0;j<position.count;j++){
        rope.getVertexPosition(j,tip)
        if(position.getY(j)<-.5)assert.equal(tip.y,position.getY(j))
        else {
          rope.localToWorld(tip)
          bodies[i].worldToLocal(tip)
          // The two bridle ends are two local metres either side of the
          // origin. Both must stay inside the blue or teal ellipsoid.
          assert.ok(((tip.x-1)/8.53)**2+(tip.y/4.7)**2+(tip.z/4.67)**2<1)
        }
      }
    }
  }
  const settled=pose(fair.root)
  fair.update(299*dt,1590)
  assert.deepEqual(settled,pose(fair.root))
})

test('world updates freeze on pause and restore the idle pose on retry, replay and motion off',()=>{
  const world=makeWorld(track,'day')
  const group=world.getObjectByName('Harvest festival') as Group
  const whales=new WhaleBreach(track.length,fork)
  whales.step(fork.end-50,-1,dt)
  whales.step(1620,0,.82)
  const still=pose(group)
  updateWorld(world,.07,true,1620,{whales})
  const active=pose(group)
  updateWorld(world,0,true,1620,{whales})
  assert.deepEqual(pose(group),active)
  updateWorld(world,0,true,1620)
  assert.notDeepEqual(pose(group),active)
  for(const mesh of group.getObjectsByProperty('isMesh',true) as Mesh[])
    assert.equal(mesh.morphTargetInfluences![0],0)
  updateWorld(world,.07,false,1620,{whales})
  assert.deepEqual(pose(group),still)
  updateWorld(world,0,true,1620,{whales})
  rewindSun(world)
  assert.deepEqual(pose(group),still)
})
