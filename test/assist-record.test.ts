import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { StageClock } from '../src/descent-timing'
import { circuitRecords, circuitWon, ghostKey, readProfile, record, stageRecords } from '../src/profile'
import { racingTracks } from '../src/tracks'

const result = { time:110, place:1, car:'cx30', wins:2 }
const best = { kit:'street', splits:[61000,115000,176000] }

test('corner assist is opt-in and legacy records stay in their original category',()=>{
  for(const raw of [null,'null','bad json','{}']) assert.equal(readProfile(raw).assist,false)
  for(const assist of [undefined,null,'true',1,{},[],false]) {
    const p = readProfile(JSON.stringify({assist,results:{brekka:result},stageBests:{cx30:best}}))
    assert.equal(p.assist,false)
    assert.deepEqual(circuitRecords(p),{})
    assert.deepEqual(p.shortCircuits?.results,{brekka:result})
    assert.equal(circuitWon(p,'brekka'),true)
    assert.equal(circuitWon(p,'brekka',true),false)
    assert.equal(record(p,racingTracks[0],cars[0],2,450),true)
    assert.equal(circuitWon(p,'brekka'),true)
    const restored=readProfile(JSON.stringify(p))
    assert.equal(restored.results.brekka.time,450)
    assert.equal(restored.shortCircuits?.results.brekka.time,110)
    assert.deepEqual(stageRecords(p),{cx30:best})
    assert.deepEqual(circuitRecords(p,true),{})
    assert.deepEqual(stageRecords(p,true),{})
  }
})

test('circuit times, best places and wins follow the run even when the preference changes',()=>{
  const p = readProfile(null)
  const track = racingTracks[0]
  assert.equal(record(p,track,cars[0],1,110),true)
  p.assist = true
  assert.equal(record(p,track,cars[1],3,120),true)
  assert.equal(record(p,track,cars[2],1,125),false)
  assert.equal(record(p,track,cars[3],1,112,false),false)
  p.assist = false
  assert.equal(record(p,track,cars[4],2,100,true),true)
  assert.deepEqual(circuitRecords(p)[track.id],result)
  p.assist = true
  const saved = readProfile(JSON.stringify(p))
  assert.equal(saved.assist,true)
  assert.deepEqual(circuitRecords(saved)[track.id],{time:100,place:1,car:cars[4].id,wins:1})
  assert.deepEqual(circuitRecords(saved,false)[track.id],result)
})

test('Road 624 splits are independently beatable for each car and assist setting',()=>{
  const p = readProfile(null)
  const stage = new StageClock()
  stage.splits.push(...best.splits)
  assert.equal(stage.store(stageRecords(p),'cx30','street'),true)
  p.assist = true
  stage.splits[2] = 185000
  assert.equal(stage.store(stageRecords(p),'cx30','turbo'),true)
  assert.equal(stage.store(stageRecords(p,false),'cx30','turbo'),false)
  assert.equal(stage.store(stageRecords(p),'massey-max','rally'),true)
  p.assist = false
  stage.splits[2] = 169000
  assert.equal(stage.store(stageRecords(p,true),'cx30','rally'),true)
  const saved = readProfile(JSON.stringify(p))
  assert.deepEqual(stageRecords(saved),{cx30:best})
  assert.deepEqual(stageRecords(saved,true),{
    cx30:{kit:'rally',splits:[61000,115000,169000]},
    'massey-max':{kit:'rally',splits:[61000,115000,185000]},
  })
})

test('invalid assisted or standard entries do not erase valid records in either category',()=>{
  for(const assisted of [true,false]) {
    const results = {brekka:result,airport:{...result,wins:-1},'bad key':result}
    const stages = {cx30:best,missing:best,volvo:{...best,splits:[1,1,2]}}
    const p = readProfile(JSON.stringify({
      courseVersion:5,assist:assisted,results:assisted?[result]:results,assistedResults:assisted?results:null,
      stageBests:assisted?null:stages,assistedStageBests:assisted?stages:'invalid',
    }))
    assert.deepEqual(circuitRecords(p),{brekka:result})
    assert.deepEqual(stageRecords(p),{cx30:best})
    assert.deepEqual(circuitRecords(p,!assisted),{})
    assert.deepEqual(stageRecords(p,!assisted),{})
  }
})

test('each vehicle has distinct assisted and standard session ghost keys',()=>{
  const keys = new Set(cars.flatMap(car=>[ghostKey(car,false),ghostKey(car,true)]))
  assert.equal(keys.size,cars.length*2)
  for(const car of cars) assert.equal(ghostKey(car,false),car.id)
})
