import assert from 'node:assert/strict'
import test from 'node:test'
import { setLanguage } from '../src/i18n'
import { road624 } from '../src/road-624'
import { readRoadworks, roadJobs, roadworksKey, RoadworksPlay } from '../src/roadworks-play'
import { workLanes, workStations } from '../src/roadworks-site'

const layout={stations:workStations,lanes:workLanes}
const idle={throttle:0,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
const drive={...idle,throttle:1}
function book() {
  const data=new Map<string,string>()
  return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value)}
}
function start(store=book()) {
  const play=new RoadworksPlay(layout,false,store)
  play.advance()
  play.advance()
  return play
}

test('the fictional work zone follows the open gravel road at Brekka',()=>{
  for(const [index,station] of workStations.entries()) {
    const {position,right}=road624.at(station)
    const location=position.addScaledVector(right,workLanes[index])
    assert(Math.hypot(location.x,location.z)<200)
    assert(Math.abs(workLanes[index])+1.7<road624.width/2)
    for(const job of roadJobs) {
      const rig=road624.at(station+job.offset)
      assert(Math.abs(rig.position.distanceTo(position)-Math.abs(job.offset))<.2)
    }
  }
})

test('a held accelerator alone completes all six machines, including at uneven frame times',()=>{
  for(const dt of [1/120,1/60,1/24,.1]) {
    const store=book(),play=start(store)
    const seen=new Set<string>(),checkpoints=new Set<number>()
    for(let time=0;time<155&&play.phase==='drive';time+=dt){
      const {job,step,target,station}=play
      seen.add(job.kind)
      play.update(dt,{...drive,steer:time%2<1?-1:1})
      assert(Math.abs(play.lateral)<1.6)
      assert(play.station<=play.stop+play.job.pass+.0001)
      if(play.step===step&&play.target===target)assert(play.station>=station)
      if(play.work===1&&!checkpoints.has(play.count)){
        checkpoints.add(play.count)
        if(play.count<18) {
          const copy=new RoadworksPlay(layout,true,store)
          assert.equal(copy.count,play.count)
          assert.equal(copy.phase,'drive')
          assert(copy.remaining>0)
        }
      }
    }
    assert.deepEqual([...seen],['tracked','wheeled','hauler','truck','dozer','roller'])
    assert.equal(checkpoints.size,18)
    assert.equal(play.phase,'outro')
    assert.equal(play.stars,0)
    assert.equal(readRoadworks(store).completed,true)
    assert.equal(readRoadworks(store).active,false)
    const ending=new RoadworksPlay(layout,true,store)
    assert.equal(ending.phase,'outro')
    assert.equal(ending.count,18)
    assert.equal(ending.station,play.station)
    play.advance()
    play.advance()
    assert.equal(play.phase,'done')
    assert.equal(new RoadworksPlay(layout,true,store).phase,'intro')
    assert.equal(start(store).count,0)
    assert.equal(readRoadworks(store).completed,true)
  }
})

test('the helper can tap early, park indefinitely, work at rest and earn each star exactly once',()=>{
  const store=book(),play=start(store)
  const origin=play.station
  play.update(.1,{...idle,item:true})
  assert(play.assisted)
  for(let i=0;i<500;i++)play.update(.1,idle)
  assert.equal(play.station,origin)
  assert.equal(play.work,0)
  for(let i=0;i<100 && !play.work;i++)play.update(.1,drive)
  assert(play.work>0)
  while(play.target===0)play.update(.1,idle)
  assert.equal(play.stars,1)
  assert.equal(new RoadworksPlay(layout,true,store).stars,1)
  for(let i=0;i<100&&!play.ready;i++)play.update(.1,drive)
  assert(play.ready)
  for(let i=0;i<500;i++)play.update(.1,idle)
  assert(play.ready)
  play.update(.1,{...idle,item:true})
  assert(play.work>0)
  for(let i=0;i<1600&&play.phase==='drive';i++)play.update(.1,{...drive,item:true})
  assert.equal(play.phase,'outro')
  assert.equal(play.stars,(1<<18)-1)
})

test('booms and beds stop to work while blade and drum advance through each patch',()=>{
  const play=start()
  let passes=0
  for(let i=0;i<1800&&play.phase==='drive';i++) {
    play.update(.1,drive)
    if(play.work>0){
      assert.equal(play.lateral,workLanes[play.target])
      if(!play.job.pass)assert.equal(play.station,play.stop)
      if(play.job.pass&&play.work===1)assert.equal(play.station,play.stop+6)
      if(play.job.pass&&play.speed>0)passes++
      assert(play.load>=0&&play.load<=1)
    }
  }
  assert(passes>50)
})

test('malformed and unavailable storage remain playable without replacing another activity',()=>{
  const store=book()
  store.setItem('sandur.story.year.v1','keep')
  for(const text of ['bad','null','{"active":true,"step":6,"target":0}','{"active":true,"step":2,"target":3}']){
    store.setItem(roadworksKey,text)
    assert.equal(new RoadworksPlay(layout,true,store).phase,'intro')
  }
  start(store)
  assert.equal(store.getItem('sandur.story.year.v1'),'keep')
  const denied={getItem:()=>{throw Error()},setItem:()=>{throw Error()}}
  const play=start(denied)
  for(let i=0;i<95;i++)play.update(.1,drive)
  assert.equal(new RoadworksPlay(layout,true,denied).count,1)
})

test('only the villagers speak, and the tools switch language without changing identities',()=>{
  const play=new RoadworksPlay(layout,false,book())
  const names=roadJobs.map(job=>job.name)
  const text=play.line.text
  setLanguage('is')
  try {
    assert.notEqual(play.line.text,text)
    roadJobs.forEach((job,i)=>assert.notEqual(job.name,names[i]))
    for(let n=0;n<2;n++){
      assert(!['aron','joi'].includes(play.line.speaker))
      play.advance()
    }
    for(let i=0;i<1800&&play.phase==='drive';i++)play.update(.1,drive)
    for(let n=0;n<2;n++){
      assert(!['aron','joi'].includes(play.line.speaker))
      play.advance()
    }
    assert.equal(play.phase,'done')
  } finally {setLanguage('en')}
})
