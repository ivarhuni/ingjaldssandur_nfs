import assert from 'node:assert/strict'
import test from 'node:test'
import {cars,makeTune} from '../src/cars'
import {road624} from '../src/road-624'
import {terrainFor} from '../src/terrain-height'
import {TrailDrive,readTrail,trailRoutes,type TrailKind} from '../src/trailride-drive'
import type {Drive,Tune} from '../src/types'

const ride=cars.find(c=>c.id==='motorbike')!
const gas:Drive={throttle:1,brake:0,steer:0,boost:false,clutch:0,shiftDown:false,shiftUp:false,
  handbrake:false,reset:false,item:false}
const kinds:TrailKind[]=['quad','six','sled']
function store() {
  const map=new Map<string,string>()
  return { getItem:(key:string)=>map.get(key)??null, setItem:(key:string,s:string)=>map.set(key,s) }
}
function start(kind:TrailKind,kit:Tune['kit']='street',s=store(),resume=false){
  const play=new TrailDrive(kind,ride,{...makeTune(ride),kit},resume,s)
  if(play.phase==='intro')play.advance()
  return play
}

test('all three expeditions take open paths and keep manual free steering',()=>{
  const land=terrainFor(road624)
  for(const kind of kinds){
    const {path,stops,distances}=trailRoutes[kind]
    assert.ok(distances[0]>2800)
    assert.ok(stops.length>=4)
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i]
      for(let j=0;j<=5;j++){
        const x=a.x+(b.x-a.x)*j/5,z=a.z+(b.z-a.z)*j/5
        assert.ok(!land.wet(x,z)&&!land.inYard(x,z),kind+' '+i)
      }
    }
    const play=start(kind),origin=play.run.yaw
    for(let i=0;i<30;i++)play.update(1/30,{...gas,steer:.8})
    assert.ok(play.run.yaw-origin>.25)
    play.update(.05,{...gas,reset:true})
    assert.equal(play.run.yaw,origin)
    assert.equal(play.run.speed,0)
  }
})

test('a young driver can hold the accelerator while a helper catches every prize',()=>{
  const samples=[[10,'turbo',true],[30,'street',false],[120,'rally',false]] as const
  for(const kind of kinds)for(const [hz,kit,boost] of samples) {
    const record=store(),play=start(kind,kit,record)
    let last=false,air=0,hauls=0
    for(let i=0;i<360*hz && play.phase==='drive';i++){
      const ready=play.ready||play.bolt>=0
      const item=ready&&!last
      last=ready
      play.update(1/hz,{...gas,boost,item})
      assert.equal(play.run.recovered,false,kind+' recovered at '+play.cursor)
      if(item&&play.winch)hauls++
      air=Math.max(air,play.altitude)
    }
    assert.equal(play.phase,'outro',kind+' '+hz+' stalled at '+play.cursor)
    assert.equal(play.score,play.route.stops.length*3)
    assert.equal(play.run.speed,0)
    assert.equal(play.caught.size,play.route.bolts.length)
    if(kind==='six')assert.equal(hauls,3)
    if(kind==='sled')assert.ok(air>.95)
    for(let i=0;i<60;i++)play.update(.05,gas)
    assert.equal(play.phase,'outro')
    assert.equal(play.spark,0)
    play.advance()
    assert.equal(play.phase,'done')
    assert.deepEqual(readTrail(kind,record),{target:0,score:0,best:play.score})
  }
})

test('helper bonuses are optional and a single bolt is never awarded twice',()=>{
  for(const kind of ['quad','sled'] as const){
    const play=start(kind)
    for(let i=0;i<360*30&&play.phase==='drive';i++)play.update(1/30,gas)
    assert.equal(play.phase,'outro')
    assert.equal(play.score,play.route.stops.length+2)
    assert.equal(play.caught.size,0)
  }
  const play=start('quad')
  for(let i=0;i<1000&&play.bolt<0;i++)play.update(1/30,gas)
  const here=play.bolt
  assert.notEqual(here,-1)
  play.update(.05,{...gas,item:true})
  assert.ok(play.caught.has(here))
  const first=play.charged
  for(let i=0;i<16;i++)play.update(.05,{...gas,item:true,throttle:0})
  assert.equal(play.caught.size,1)
  assert.ok(play.charged<first)
})

test('a six-wheeler parks to load, saves only delivered pickups and resumes independently',()=>{
  const s=store(),play=start('six','street',s)
  for(let i=0;i<3000&&!play.stopped;i++)play.update(.05,gas)
  for(let i=0;i<26;i++)play.update(.05,gas)
  assert.equal(play.run.speed,0)
  assert.equal(play.target,0)
  play.update(.05,{...gas,item:true})
  assert.ok(play.winch)
  assert.equal(readTrail('six',s).target,0)
  for(let i=0;i<40;i++)play.update(.05,gas)
  assert.equal(play.target,1)
  const resume=start('six','street',s,true)
  assert.equal(resume.target,1)
  assert.equal(resume.score,3)
  assert.equal(resume.run.x,play.route.path[play.route.stops[0]].x)
  assert.equal(readTrail('quad',s).target,0)
  const fresh=start('six','street',s,false)
  assert.equal(fresh.target,0)
  assert.equal(readTrail('six',s).target,0)
})

test('a boosted manual approach cannot coast out of a pickup during loading',()=>{
  const play=start('six')
  Object.assign(play.run,{x:play.goal.x-6.95,z:play.goal.z,yaw:0,speed:32})
  play.update(.1,{...gas,boost:true,item:true,steer:1})
  for(let i=0;i<15;i++)play.update(.1,gas)
  assert.equal(play.target,1)
  assert.equal(play.score,3)
})

test('a damaged or inaccessible checkpoint never blocks a drive',()=>{
  for(const invalid of ['[',null,'{"target":390,"score":20}','{"target":-1,"score":-2}','{"target":2,"score":999}']){
    const s={getItem:()=>invalid,setItem:()=>{throw new Error('No storage')}}
    const play=new TrailDrive('six',ride,makeTune(ride),true,s)
    assert.equal(play.phase,'intro')
    play.advance()
    assert.equal(play.phase,'drive')
    play.update(.05,gas)
    assert.ok(play.run.speed>0)
  }
})
