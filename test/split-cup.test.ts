import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, isTractor, makeTune } from '../src/cars'
import { Cup, cupKey, defaultCup, splitCupKey, splitRivals } from '../src/cup'
import { Race } from '../src/race'
import { SplitRace } from '../src/split-race'

const [a,b] = cars

function finish(cup:Cup, first=120, second=121) {
  const track = cup.raceTrack
  const racers = [cup.player,...cup.rivals].map((car,seat) => ({
    car, distance:track.length * track.laps,
    finished:seat === 0 ? first : seat === 1 ? second : 120 + seat,
  }))
  return {track, player:racers[0], racers}
}

test('both local grids reserve seat 1 and deal ten distinct opponents for every pair', () => {
  const route = defaultCup()
  for (const first of cars) for (const second of cars) {
    if (first === second) {
      assert.throws(() => splitRivals(first,{...first},route[0]), RangeError)
      assert.throws(() => new Cup(first,route,'rookie',false,{...first}), RangeError)
      continue
    }
    const cup = new Cup(first,route,'rookie',false,second)
    for (const rivals of [cup.rivals, splitRivals(first,second,route[0])]) {
      assert.equal(rivals[0],second)
      assert.equal(rivals.length,11)
      assert.equal(new Set([first,...rivals].map(c => c.id)).size,12)
      assert.ok(rivals.some(isTractor))
    }
    assert.deepEqual(cup.standings.filter(r => r.player).map(r => r.seat),[0,1])
  }
})

test('both humans must cross before points count, and a retry replaces both results', () => {
  const cup = new Cup(a,undefined,'pro',false,b,'joi')
  const race = finish(cup,122,119)
  const before = cup.standings
  for (const seat of [0,1]) {
    const driver = race.racers[seat]
    for (const missing of [{finished:null},{distance:driver.distance-1},{finished:NaN}]) {
      const racers = race.racers.map((r,i) => i === seat ? {...r,...missing} : r)
      assert.deepEqual(cup.record({...race,player:racers[0],racers}),before)
      assert.equal(cup.checkpoint(),undefined)
    }
  }
  const first = cup.record(race)
  assert.deepEqual(first.filter(r => r.player).map(r => [r.seat,r.points]),[[1,30],[0,26]])
  assert.deepEqual(cup.lastTime,{time:122,margin:3,unit:'s'})
  assert.deepEqual(cup.record(finish(cup)),first)
  const resumed = Cup.restore(cup.checkpoint()!,'rookie',true)!
  assert.equal(resumed.secondDriver,'joi')
  assert.equal(resumed.secondCar,b)
  assert.equal(resumed.level,'pro')
  assert.deepEqual(resumed.standings,first)
  resumed.record(finish(resumed,124,117))
  resumed.retry()
  assert.deepEqual(resumed.standings,first)
  resumed.record(finish(resumed))
  assert.ok(resumed.next())
  resumed.record(finish(resumed,121,119))
  assert.equal(resumed.winner,b)
  assert.equal(resumed.checkpoint(),null)
  resumed.retry()
  assert.equal(Cup.restore(resumed.checkpoint()!)?.retries,2)
  resumed.record(finish(resumed))
  assert.equal(resumed.winner,a)
  assert.equal(resumed.rematch('pro'),undefined)
})

test('split checkpoints reject swapped, duplicate or unknown seats and stay separate from solo', () => {
  assert.notEqual(cupKey,splitCupKey)
  assert.throws(() => new Cup(a,undefined,'rookie',false,undefined,'joi'), RangeError)
  assert.throws(() => new Cup(a,undefined,'rookie',false,b,'missing'), RangeError)
  const solo = new Cup(a)
  const split = new Cup(a,undefined,'club',false,b)
  for (const cup of [solo,split]) cup.record(finish(cup))
  const old = solo.serialize()!, raw = split.serialize()!
  assert.equal(Cup.restore(old,'club',true),undefined)
  assert.equal(Cup.restore(raw,'club',false),undefined)
  assert.equal(Cup.restore(old)?.standings.filter(r => r.player).length,1)
  assert.equal(Cup.restore(raw)?.secondCar,b)
  const save = JSON.parse(raw)
  const [p1,p2,bot,...rest] = save.field
  for (const changes of [
    {version:3}, {secondCar:undefined}, {secondCar:bot}, {secondDriver:'unknown'},
    {field:[p1,bot,p2,...rest]}, {field:[p1,p2,p2,...rest]}, {field:[p1,p2,rest[0],...rest]},
    {level:'pro',champion:true}, {courseVersions:[2]}, {earlierPlaces:[[1,2,3,4]]},
  ]) assert.equal(Cup.restore(JSON.stringify({...save,...changes})),undefined)
})

test('two assisted drivers keep the same twelve seats and earn points across nine laps and two reloads', () => {
  let cup = new Cup(a,defaultCup(),'rookie',false,b,'joi')
  const grid = [a,...cup.rivals]
  const gas = {steer:0, throttle:1, brake:0, clutch:0, boost:false, handbrake:false,
    shiftUp:false, shiftDown:false, reset:false}
  for (let round=1; round<=3; round++) {
    const first = new Race(cup.raceTrack,a,makeTune(a),false,cup.level,0,true,cup.rivals)
    const race = new SplitRace(first,makeTune(cup.secondCar!))
    assert.deepEqual(first.racers.map(r => r.car),grid)
    assert.equal(first.racers[1],race.second.player)
    const limit = Math.ceil((cup.track.length * cup.raceTrack.laps / 10 + 15) * 120)
    for (let tick=0; tick<limit && !race.done; tick++) race.step(1/120,gas,gas)
    assert.ok(race.done,cup.track.name)
    const standings = cup.record(first)
    for (const [seat,driver] of [first,race.second].entries()) {
      assert.equal(driver.lapTimes.length,3)
      assert.equal(standings.find(r => r.seat === seat)?.finishes.at(-1),driver.position)
    }
    assert.equal(standings.reduce((sum,r) => sum + r.points,0),234 * round)
    if (round < 3) cup = Cup.restore(cup.checkpoint()!,'rookie',true)!
  }
  assert.ok(cup.complete)
})

test('a round where one of the two put the pad away counts, in the order of the road', () => {
  for (const away of [0,1]) {
    const cup = new Cup(a,undefined,'rookie',false,b), race = finish(cup), {length,laps} = race.track
    const racers = race.racers.map((r,seat) => seat === away ? {...r,finished:null,distance:length*laps-900} : r)
    const rows = cup.record({...race,player:racers[0],racers}), me = rows.find(row => row.seat === away)!, other = rows.find(row => row.seat === 1-away)!
    assert.equal(me.finishes[0],12)
    assert.equal(other.finishes[0],1)
    assert.ok(me.points < other.points)
    assert.equal(cup.lastTime?.time,away ? 120 : undefined)
    const saved = Cup.restore(cup.checkpoint()!,'rookie',true)!
    assert.deepEqual(saved.standings,rows)
    assert.equal(saved.round,2,'and the cup goes on')
  }
})
