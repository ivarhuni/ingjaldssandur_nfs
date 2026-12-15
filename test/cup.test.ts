import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, isTractor, makeTune } from '../src/cars'
import { Cup, cupLaps, cupName, cupPoints, cycleCup, defaultCup, raceOrder } from '../src/cup'
import { Race } from '../src/race'
import { placeName } from '../src/race-results'
import { racingTracks, tracks as extended } from '../src/tracks'

const player = cars[0]
const seats = Array.from({length:12}, (_, seat) => seat)

test('Quick race names every finish through 12th, including the teen exceptions', () => {
  const places = [2,3,4,10,11,12]
  assert.deepEqual(places.map(placeName),[
    '2nd place','3rd place','4th place','10th place','11th place','12th place',
  ])
})

function finish(cup: Cup, order: number[]) {
  const track = cup.raceTrack
  const places = order.concat(seats.filter(seat => !order.includes(seat)))
  const racers = [cup.player, ...cup.rivals].map((car, i) => ({
    car, distance: track.length * track.laps, finished: 120 + places.indexOf(i),
  }))
  return { track, player:racers[0], racers }
}

test('Vorblóms Bikarinn starts at Brekka, visits Sæból and ends at Flugvöllur', () => {
  assert.equal(cupName, 'Vorblóms Bikarinn')
  const route = defaultCup()
  const cup = new Cup(player, route)
  route.reverse()
  assert.deepEqual(cup.route.map(t => t.name), ['Brekka','Sæból','Flugvöllur'])
  assert.equal(cup.track, defaultCup()[0])
  assert.equal(cup.round, 1)
  assert.equal(cup.complete, false)
  assert.equal(cup.winner, undefined)
  assert.equal(cup.next(), false)
  assert.equal(cup.standings.length, 12)
  assert.deepEqual(cup.standings.map(r=>r.seat),seats)
  assert.deepEqual(cupPoints,[30,26,24,22,20,19,18,17,16,15,14,13])
  assert.ok(cup.standings.every(row => !row.points && !row.earned && !row.finishes.length))
})

test('all cup circuits run three laps without mutating the route or quick race', () => {
  assert.equal(cupLaps, 3)
  for (const circuit of racingTracks) {
    const laps = circuit.laps
    const others = racingTracks.filter(t => t !== circuit).slice(0,2)
    const cup = new Cup(player,[circuit,...others])
    const track = cup.raceTrack
    assert.equal(cup.track,circuit)
    assert.equal(track.laps,3)
    assert.equal(track.length,circuit.length)
    assert.equal(track.at,circuit.at)
    assert.equal(circuit.laps,laps)
    const premature = finish(cup,[0,1,2,3])
    const blank = cup.standings
    assert.deepEqual(cup.record({...premature,track:{...track,laps:1}}),blank)
    premature.player.distance = 2 * track.length
    assert.deepEqual(cup.record(premature),blank)
    assert.equal(cup.checkpoint(),undefined)
    assert.equal(cup.next(),false)
  }
})

test('each custom route can be reached and every selector is reversible without duplicates', () => {
  const initial = defaultCup()
  const seen = new Set<string>()
  const stack = [initial]
  while (stack.length) {
    const route = stack.pop()!
    const key = route.map(t => t.id).join('/')
    if (seen.has(key)) continue
    seen.add(key)
    assert.equal(new Set(route).size, 3)
    for (let slot = 0; slot < 3; ++slot) {
      const next = cycleCup(route, slot, 1)
      assert.notEqual(next[slot], route[slot])
      assert.deepEqual(cycleCup(next, slot, -1), route)
      assert.deepEqual(cycleCup(route, slot, racingTracks.length - 2), route)
      stack.push(next)
    }
  }
  assert.equal(seen.size, racingTracks.length * (racingTracks.length - 1) * (racingTracks.length - 2))
  assert.deepEqual(initial, defaultCup())
  assert.throws(() => new Cup(player, [racingTracks[0],racingTracks[1]]), RangeError)
  assert.throws(() => new Cup(player, [racingTracks[0],racingTracks[1],racingTracks[0]]), RangeError)
  assert.throws(() => new Cup(player, [...initial.slice(1),{...racingTracks[0],id:'road-624'}]), RangeError)
  assert.throws(() => cycleCup(initial, 3, 1), RangeError)
})

test('a full field draws eleven distinct rivals with a Massey on the front row', () => {
  for (const car of cars) {
    const cup = new Cup(car)
    const rivals = cup.rivals
    assert.equal(cup.size,12)
    assert.equal(rivals.length,11)
    assert.equal(rivals.slice(0,3).filter(isTractor).length,1)
    assert.equal(new Set(rivals.slice(0,3)).size,3)
    assert.equal(new Set(rivals).size,11)
    assert.ok(rivals.every(c=>c.id!==car.id))
    assert.deepEqual(new Cup({...car}).rivals, rivals)
    cup.rivals.reverse()
    assert.deepEqual(cup.rivals, rivals)
    cup.record(finish(cup,[0,1,2,3]))
    assert.ok(cup.next())
    assert.deepEqual(cup.rivals, rivals)
  }
})

test('count finish times first, then progress, and keep player first in an exact time tie', () => {
  const cup = new Cup(player)
  const [a,b,c] = cup.rivals
  const finishLine = cup.raceTrack.length * cupLaps
  const racers = [
    {car:player, distance:finishLine, finished:100},
    {car:a, distance:finishLine+98, finished:99},
    {car:b, distance:finishLine-101, finished:null},
    {car:c, distance:finishLine-1, finished:null},
    ...cup.rivals.slice(3).map((car,i)=>({car, distance:finishLine-102-i, finished:null})),
  ]
  const run = {track:cup.raceTrack,player:racers[0],racers}
  const standings = cup.record(run)
  assert.deepEqual(standings.slice(0,4).map(row=>row.car),[a,player,c,b])
  assert.deepEqual(raceOrder(racers).map(row=>row.seat),standings.map(row=>row.seat))
  assert.deepEqual(standings.map(row=>row.points),cupPoints)
  assert.deepEqual(standings.map(row=>row.earned),cupPoints)
  assert.deepEqual(standings.map(row=>row.place),seats.map(i=>i+1))
  assert.equal(standings.find(row=>row.player)?.place, 2)
  assert.equal(racers[0].car,player)
  cup.retry()
  racers[1].finished = 100
  assert.equal(cup.record(run)[0].player, true)
})

test('two racers with the same model keep independent points after a save, retry and finish', () => {
  const fresh=new Cup(player)
  fresh.record(finish(fresh,[1,2]))
  const saved=JSON.parse(fresh.serialize()!)
  saved.field[2]=saved.field[1]
  const cup=Cup.restore(JSON.stringify(saved))!
  const first=1, second=2
  assert.equal(cup.rivals[first-1],cup.rivals[second-1])
  const race=finish(cup,[first,second])
  const repeated=race.racers.slice()
  repeated[second]=repeated[first]
  const before=cup.standings
  assert.deepEqual(cup.record({...race,racers:repeated}),before)
  const data=JSON.parse(cup.serialize()!)
  assert.equal(data.version,3)
  assert.deepEqual(data.results[0].slice(0,2),[first,second])
  const resumed=Cup.restore(cup.serialize()!)!
  resumed.record(finish(resumed,[0,first,second]))
  resumed.retry()
  resumed.record(finish(resumed,[second,first]))
  assert.ok(resumed.next())
  const standings=resumed.record(finish(resumed,[second,0,first]))
  assert.deepEqual(standings.slice(0,2).map(r=>[r.seat,r.finishes,r.points]),[
    [second,[2,1,1],86], [first,[1,2,3],80],
  ])
  assert.equal(resumed.winner,cup.rivals[second-1])
  assert.equal(resumed.challenge,undefined)
})

test('invalid, duplicate, stale and retried finishes cannot add extra points', () => {
  const cup = new Cup(player)
  const run = finish(cup,[1,0,2,3])
  const blank = cup.standings
  assert.deepEqual(cup.record({...run,track:{...extended[0],laps:cupLaps}}),blank)
  assert.deepEqual(cup.record({...run,player:{car:player,finished:null}}),blank)
  assert.deepEqual(cup.record({...run,racers:run.racers.slice(0,3)}),blank)
  assert.deepEqual(cup.record({...run,racers:[...run.racers.slice(0,-1),run.player]}),blank)
  assert.deepEqual(cup.record({...run,racers:[run.player,run.racers[2],run.racers[1],...run.racers.slice(3)]}),blank)
  assert.equal(cup.next(),false)
  const first = cup.record(run)
  assert.deepEqual(cup.record(finish(cup,[3,2,1,0])),first)
  assert.ok(cup.next())
  assert.deepEqual(cup.record(run),first)
  assert.equal(cup.next(),false)
  cup.record(finish(cup,[3,2,0,1]))
  cup.retry()
  cup.retry()
  assert.equal(cup.round,2)
  assert.deepEqual(cup.standings,first)
  const second = cup.record(finish(cup,[0,2,3,1]))
  assert.deepEqual(second[0].finishes,[2,1])
  assert.equal(second[0].points,56)
  assert.equal(second[0].earned,30)
  assert.ok(cup.next())
  cup.record(finish(cup,[0,1,2,3]))
  assert.ok(cup.complete)
  assert.equal(cup.winner,player)
  assert.equal(cup.next(),false)
  assert.equal(cup.standings.reduce((sum,row)=>sum + row.points,0),702)
  cup.retry()
  assert.equal(cup.complete,false)
  assert.equal(cup.winner,undefined)
  assert.deepEqual(cup.standings,second)
  cup.record(finish(cup,[1,2,3,0]))
  assert.equal(cup.winner,cup.rivals[0])
})

test('most wins breaks a points tie even when the other driver finishes ahead in round three', () => {
  const cup = new Cup(player)
  for (const order of [[0,1,2,3],[2,3,1,0],[3,2,1,0]]) {
    cup.record(finish(cup,order))
    cup.next()
  }
  const [third,fourth] = cup.standings.slice(2)
  assert.equal(third.points,74)
  assert.equal(fourth.points,74)
  assert.equal(third.player,true)
  assert.deepEqual(third.finishes,[1,4,4])
})

test('the last race decides identical records with three different winners', () => {
  const cup = new Cup(player)
  for (const order of [[0,2,1,3],[1,0,2,3],[2,1,0,3]]) {
    cup.record(finish(cup,order))
    cup.next()
  }
  assert.deepEqual(cup.standings.slice(0,4).map(row=>row.points),[80,80,80,66])
  assert.equal(cup.winner,cup.rivals[1])
  assert.equal(cup.round,3)
})

test('round checkpoints preserve the route, player, rivals, finishes and retries for every vehicle', () => {
  const route = cycleCup(defaultCup(), 0, 1)
  for (const car of cars) {
    const cup = new Cup(car, route)
    assert.equal(cup.retries, 0)
    assert.equal(cup.serialize(), undefined)
    cup.retry()
    assert.equal(cup.serialize(), undefined)
    const first = cup.record(finish(cup,[1,0,2,3]))
    const checkpoint = cup.serialize()!
    assert.ok(checkpoint)
    assert.ok(cup.next())
    assert.equal(cup.serialize(), checkpoint)
    const resumed = Cup.restore(checkpoint)!
    assert.equal(resumed.round, 2)
    assert.equal(resumed.next(), false)
    assert.equal(resumed.track, route[1])
    assert.deepEqual(resumed.route, route)
    assert.equal(resumed.player, car)
    assert.deepEqual(resumed.rivals, cup.rivals)
    assert.deepEqual(resumed.standings, first)
    assert.equal(resumed.retries, 1)
    resumed.retry()
    resumed.record(finish(resumed,[0,2,3,1]))
    resumed.retry()
    assert.deepEqual(resumed.standings, first)
    const second = resumed.record(finish(resumed,[1,2,0,3]))
    const final = Cup.restore(resumed.serialize()!)!
    assert.equal(final.retries, 3)
    assert.equal(final.track, route[2])
    assert.equal(final.round, 3)
    assert.deepEqual(final.standings, second)
    final.record(finish(final,[0,3,1,2]))
    assert.ok(final.complete)
    assert.equal(final.serialize(), undefined)
    final.retry()
    assert.equal(Cup.restore(final.serialize()!)?.retries, 4)
    assert.deepEqual(Cup.restore(final.serialize()!)?.standings, second)
  }
})

test('a saved grid survives changes to the seeded lineup and points are recomputed', () => {
  const cup = new Cup(player)
  const first = cup.record(finish(cup,[1,3,0,2]))
  const data = JSON.parse(cup.serialize()!)
  data.field = [player.id, ...cup.rivals.reverse().map(c => c.id)]
  data.points = [99,99,99,99]
  data.round = 3
  const restored = Cup.restore(JSON.stringify(data))!
  assert.deepEqual(restored.rivals, cup.rivals.reverse())
  assert.deepEqual(restored.standings, first.map(row=>({...row,car:[player,...restored.rivals][row.seat]})))
  assert.equal(restored.round, 2)
})

test('malformed or obsolete checkpoints cannot create a partial or completed cup', () => {
  const cup = new Cup(player)
  cup.record(finish(cup,[0,1,2,3]))
  const valid = JSON.parse(cup.serialize()!)
  const ids = valid.field
  for (const bad of [null, '', '{', 'false', '{}', 'null', '[]', '1']) {
    assert.equal(Cup.restore(bad), undefined)
  }
  for (const changes of [
    {version:1}, {version:2}, {version:4}, {route:null}, {route:['brekka','saebol']},
    {route:['brekka','airport','brekka']}, {route:['brekka','saebol','road-624']},
    {field:null}, {field:ids.slice(1)}, {field:[...ids.slice(1), ids[1]]},
    {field:['unknown', ...ids.slice(1)]},
    {field:[ids[0],ids[0], ...ids.slice(2)]},
    {field:[ids[0],...Array(11).fill(ids[1])]},
    {field:['cx30','cx3','rover','volvo'], results:[['cx30','cx3','rover','volvo']]},
    {results:null}, {results:[]}, {results:[ids, ids, ids]}, {results:[null]},
    {results:[ids.slice(1)]}, {results:[ids, [ids[1], ...ids.slice(1)]]},
    {results:[['unknown', ...ids.slice(1)]]},
    {results:[seats.slice(1)]}, {results:[seats, [1,...seats.slice(1)]]},
    {results:[[12,...seats.slice(1)]]}, {results:[['0',...seats.slice(1)]]},
    {retries:-1}, {retries:1.5}, {retries:'2'}, {retries:Number.MAX_SAFE_INTEGER + 1},
  ]) {
    assert.equal(Cup.restore(JSON.stringify({...valid, ...changes})), undefined, JSON.stringify(changes))
  }
})

test('the live race simulation keeps the same grid and scores nine assisted laps across reloads', () => {
  let cup = new Cup(player)
  const drive = {
    steer:0, throttle:1, brake:0, clutch:0, boost:false, handbrake:false,
    shiftUp:false, shiftDown:false, reset:false,
  }
  const grid = [player,...cup.rivals].map(c => c.id)
  for (let round = 1; round <= 3; round++) {
    const race = new Race(cup.raceTrack, cup.player, makeTune(cup.player), false, 'rookie', 0, true, cup.rivals)
    assert.deepEqual(race.racers.map(r => r.car.id), grid)
    // Bound a stalled run by distance, independent of any particular course.
    const distance = 3 * cup.track.length
    const budget = Math.ceil((distance / 10 + 15) * 120)
    for (let tick = 0; tick < budget && race.player.finished === null; tick++) {
      race.step(1/120, drive)
    }
    assert.notEqual(race.player.finished, null, cup.track.name)
    assert.equal(race.player.distance, distance)
    assert.equal(race.lapTimes.length, 3)
    assert.ok(race.lapTimes.every(t => t > 0))
    assert.ok(Math.abs(race.lapTimes.reduce((a,b) => a+b,0) - race.player.finished!) < 1e-6)
    const standings = cup.record(race)
    assert.equal(standings.find(row => row.player)?.finishes.at(-1), race.position)
    assert.equal(standings.reduce((sum,row) => sum + row.points,0), 234 * round)
    if (round < 3) cup = Cup.restore(cup.serialize()!)!
  }
  assert.equal(cup.winner, cup.standings[0].car)
})

test('an optional harder rematch follows a Rookie cup win, never a single result or an old retry',()=>{
  for(const level of ['rookie','club','pro'] as const){
    let cup=new Cup(player,defaultCup(),level)
    const decisive=finish(cup,[0,1,2,3])
    const racers=decisive.racers.map((r,i)=>i?{...r,distance:r.distance-1100-i,finished:null}:r)
    cup.record({...decisive,racers})
    assert.equal(cup.challenge,undefined)
    cup=Cup.restore(cup.serialize()!)!
    cup.record(finish(cup,[0,1,2,3]))
    assert.ok(cup.next())
    cup.record(finish(cup,[0,1,2,3]))
    assert.equal(cup.challenge,level==='rookie'?'club':undefined)
    assert.equal(cup.level,level)
  }
  const close=new Cup(player)
  for(let i=0;i<3;i++){
    close.record(finish(close,[0,1,2,3]))
    if(i<2)assert.ok(close.next())
  }
  assert.equal(close.winner,player)
  assert.equal(close.challengeFor('rookie'),'club')
  assert.equal(close.challengeFor('club'),undefined)
  assert.equal(close.challengeFor('pro'),undefined)
  const final=finish(close,[0,1,2,3])
  close.retry()
  close.record({...final,racers:final.racers.map((r,i)=>i?{...r,distance:r.distance-1300-i,finished:null}:r)})
  assert.equal(close.challenge,'club')
  close.retry()
  assert.equal(close.challenge,undefined)
})

test('Pro invitation requires a tenth of the round in two Club wins even across a resume and retry',()=>{
  let cup=new Cup(player,defaultCup(),'club')
  function win(by:number) {
    const round=finish(cup,[0,1,2,3])
    const target=round.track.length*cupLaps
    cup.record({...round,racers:round.racers.map((r,i)=>i?
      {...r,distance:target-(target/10+by)-(i-1),finished:null}:r)})
  }
  win(1)
  cup=Cup.restore(cup.serialize()!)!
  win(-1)
  assert.ok(cup.next())
  win(-1)
  assert.equal(cup.challenge,undefined)
  cup.retry()
  win(1)
  assert.equal(cup.challenge,'pro')
  cup.retry()
  assert.equal(cup.challenge,undefined)
})

test('only a Pro Cup win offers the champion grid and the choice survives a checkpoint',()=>{
  const original=new Cup(player,defaultCup().reverse(),'pro')
  const grid=original.rivals
  for(let i=0;i<3;i++){
    assert.equal(original.rematch('pro'),undefined)
    original.record(finish(original,[0,1,2,3]))
    if(i<2)assert.ok(original.next())
  }
  for(const preferred of ['rookie','club','pro'] as const){
    const harder=original.rematch(preferred)!
    assert.equal(harder.champion,true)
    assert.equal(harder.level,'pro')
    assert.equal(harder.round,1)
    assert.deepEqual(harder.rivals,grid)
    assert.deepEqual(harder.route,original.route)
    assert.equal(harder.challengeFor(preferred),undefined)
    assert.ok(harder.standings.every(row=>row.points===0))
    harder.record(finish(harder,[1,0,2,3]))
    const save=harder.serialize()!
    const twice=Cup.restore(save,preferred)!
    assert.equal(twice.champion,true)
    assert.equal(twice.round,2)
    assert.equal(twice.level,'pro')
    assert.deepEqual(twice.rivals,grid)
    assert.equal(Cup.restore(JSON.stringify({...JSON.parse(save),level:'rookie'})),undefined)
    assert.equal(Cup.restore(JSON.stringify({...JSON.parse(save),champion:'false'})),undefined)
    twice.record(finish(twice,[1,0,2,3]))
    twice.next()
    twice.record(finish(twice,[1,0,2,3]))
    assert.notEqual(twice.winner,twice.player)
    assert.equal(twice.rematch(preferred)?.champion,true)
    twice.retry()
    assert.equal(twice.rematch(preferred),undefined)
    assert.equal(twice.champion,true)
    assert.equal(original.champion,false)
  }
  const lost=new Cup(player,undefined,'pro')
  for(let i=0;i<3;i++){
    lost.record(finish(lost,[1,0,2,3]))
    if(i<2)lost.next()
  }
  assert.equal(lost.rematch('rookie'),undefined)
  assert.throws(()=>new Cup(player,undefined,'club',true),RangeError)
})
