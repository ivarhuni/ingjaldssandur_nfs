import test from 'node:test'
import assert from 'node:assert/strict'
import { road624 } from '../src/road-624'
import { tracks } from '../src/tracks'
import { readProfile } from '../src/profile'
import { StageClock, checkpoints, timeGap } from '../src/descent-timing'
import { Race } from '../src/race'
import { FinishReplay } from '../src/replay'
import { cars, makeTune } from '../src/cars'
import { skyline, bearings } from '../src/valley-reflections'

const run = () => new Race(road624,cars[0],makeTune(cars[0]),false,'rookie')

test('timing interpolates split lines, compares milliseconds and saves each vehicle independently',()=>{
  const p = readProfile(JSON.stringify({track:'airport',trialLevel:'pro',level:'club'}))
  const stage = new StageClock(), race = run()
  assert.equal(stage.store(p.stageBests,'cx30','street'),false)
  for(const [index,point] of checkpoints.entries()) {
    race.player.distance=point.at-1
    race.time=(index+1)*60-.002
    assert.equal(stage.sample(race),undefined)
    race.player.distance=point.at+3
    race.time+=.008
    assert.equal(stage.sample(race),point)
    assert.equal(stage.sample(race),undefined)
  }
  assert.deepEqual(stage.splits,[60000,120000,180000])
  assert.equal(stage.store(p.stageBests,'cx30','street'),true)
  assert.equal(stage.store(p.stageBests,'cx30','turbo'),false)
  stage.splits[2]=180001
  assert.equal(stage.store(p.stageBests,'cx30','turbo'),false)
  assert.equal(stage.store(p.stageBests,'massey-max','turbo'),true)
  assert.equal(timeGap(-24),'−0.024 s')
  assert.equal(timeGap(1505),'+1.505 s')
  assert.equal(timeGap(0),'0.000 s')
  assert.deepEqual(readProfile(JSON.stringify(p)),p)
  assert.deepEqual(p.results,{})
  assert.equal(p.stageBests.cx30.kit,'street')
  assert.equal(p.stageBests.cx30.splits[2],180000)
  assert.equal(p.trialLevel,'pro')
  assert.equal(p.level,'club')
  assert.equal(p.track,'airport')
})

test('corrupt records and incomplete runs do not displace valid results',()=>{
  const p = readProfile(JSON.stringify({stageBests:{
    cx30:{kit:'rally',splits:[1000,2000,3000]},
    legacy01:{kit:'rally',splits:[-1,80,90]},
    legacy03:{kit:'rally',splits:[2,2,7]},
    massey:{kit:'turbo',splits:[100,200]},
    volvo:{kit:'street',splits:[100,200,205.2]},
    cx3:{kit:'other',splits:[10,20,30]},
    missing:{kit:'street',splits:[10,20,30]},
  },trialLevel:'none'}))
  assert.deepEqual(Object.keys(p.stageBests),['cx30'])
  assert.equal(p.trialLevel,'rookie')
})

test('a downhill finish replay coasts beyond the gate without moving the timed car',()=>{
  const r=run(), replay=new FinishReplay()
  r.countdown=0
  r.player.speed=60
  for(let i=0;i<=600;i++){
    r.time=i/120
    r.player.distance=road624.length-(600-i)/2
    if(i===600) r.player.finished=r.time
    replay.record(r)
  }
  const result = replay.sample(replay.duration)!
  assert.ok(Math.abs(result.time-5.8)<1e-9)
  assert.ok(result.player.distance > road624.length+45 && result.player.distance < road624.length+48)
  assert.equal(r.player.distance,road624.length)
  assert.equal(r.time,5)
  assert.equal(replay.sample(replay.duration-.8)!.player.distance,road624.length)
})

test('reflected ridges follow the open descent and meet at each circuit seam',()=>{
  for(const track of [road624,...tracks]){
    const rows=skyline(track)
    const start=rows.slice(0,bearings),end=rows.slice(-bearings)
    if(track===road624) assert.notDeepEqual(start,end)
    else assert.deepEqual(start,end)
    assert.ok(rows.some(x=>x>32))
    assert.ok(rows.some(x=>x<3))
  }
})
