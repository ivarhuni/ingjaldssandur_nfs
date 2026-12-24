import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Cup, cycleCup, defaultCup, restoreRounds } from '../src/cup'
import { Race } from '../src/race'
import { racingTracks, tracks as extended } from '../src/tracks'

const player = cars[0]
// The v2 save fixture must retain its original 24 seats as the garage grows.
const largeField = [...cars.slice(0,14),...cars.slice(1,11)].map(car=>car.id)

function finish(cup: Cup, order: number[]) {
  const track = cup.raceTrack
  const racers = [cup.player, ...cup.rivals].map((car, i) => ({
    car, distance: track.length * track.laps, finished: 120 + (order.includes(i) ? order.indexOf(i) : i),
  }))
  return { track, player:racers[0], racers }
}

// Mirrors storeCup() in main.ts. Undefined leaves the stored cup alone.
function store(slot: { value: string | null }, cup: Cup) {
  const data = cup.checkpoint()
  if (data !== undefined) slot.value = data
}

test('starting another cup keeps the saved cup until the new cup records a result', () => {
  const old = new Cup(player)
  const slot = { value: null as string | null }
  old.record(finish(old, [0,1,2,3]))
  store(slot, old)
  const saved = slot.value
  assert.ok(saved)

  const fresh = new Cup(cars[1], cycleCup(defaultCup(), 0, 1))
  store(slot, fresh)
  fresh.retry()
  store(slot, fresh)
  assert.equal(slot.value, saved)
  assert.equal(Cup.restore(slot.value)?.player, player)
  assert.equal(Cup.restore(slot.value)?.round, 2)

  fresh.record(finish(fresh, [1,0,2,3]))
  store(slot, fresh)
  assert.notEqual(slot.value, saved)
  assert.equal(Cup.restore(slot.value)?.player, cars[1])
  assert.equal(Cup.restore(slot.value)?.retries, 1)

  // Retrying round one discards only this cup's own first result.
  fresh.retry()
  store(slot, fresh)
  assert.equal(slot.value, null)
  slot.value = saved
  fresh.retry()
  store(slot, fresh)
  assert.equal(slot.value, saved)
})

test('a resumed cup owns its checkpoint, clears it when complete and restores it on a retry', () => {
  const cup = new Cup(player)
  cup.record(finish(cup, [0,1,2,3]))
  const slot = { value: cup.serialize()! as string | null }
  const resumed = Cup.restore(slot.value)!
  resumed.retry()
  store(slot, resumed)
  assert.equal(Cup.restore(slot.value)?.retries, 1)
  resumed.record(finish(resumed, [1,0,2,3]))
  store(slot, resumed)
  assert.equal(Cup.restore(slot.value)?.round, 3)
  assert.ok(resumed.next())
  resumed.record(finish(resumed, [0,1,2,3]))
  store(slot, resumed)
  assert.ok(resumed.complete)
  assert.equal(slot.value, null)
  resumed.retry()
  store(slot, resumed)
  assert.equal(Cup.restore(slot.value)?.round, 3)
})

test('an older one-lap checkpoint keeps earned points and resumes with three-lap races', () => {
  const field = ['cx30','volvo','massey','cx3']
  const cup = Cup.restore(JSON.stringify({
    version:1, route:['brekka','hals','airport'], field, retries:2, results:[field],
  }),'club')!
  assert.equal(cup.level,'club')
  assert.equal(cup.lastTime,undefined)
  assert.equal(cup.round,2)
  assert.equal(cup.track.id,'hals')
  assert.equal(cup.raceTrack.laps,3)
  assert.equal(cup.retries,2)
  assert.deepEqual(cup.standings.map(row=>[row.car.id,row.points]),[
    ['cx30',10],['volvo',6],['massey',4],['cx3',2],
  ])
  cup.record(finish(cup,[1,0,2,3]))
  const resumed = Cup.restore(cup.serialize()!)!
  assert.equal(resumed.size,4)
  assert.deepEqual(JSON.parse(resumed.serialize()!).results,[field,['volvo','cx30','massey','cx3']])
  assert.equal(resumed.level,'club')
  assert.deepEqual(resumed.lastTime,{time:121,margin:1,unit:'s'})
  assert.equal(resumed.raceTrack.laps,3)
  assert.equal(resumed.track.id,'airport')
  assert.equal(resumed.standings.find(row=>row.player)?.points,16)
})

test('a four-car Pro save can finish and retry the same four-car Pro+ field',()=>{
  const field=['cx30','volvo','massey','cx3']
  const saved={version:1,level:'pro',route:['brekka','saebol','airport'],field,retries:0,results:[field,field]}
  const old=Cup.restore(JSON.stringify(saved))!
  old.record(finish(old,[1,0,2,3]))
  assert.equal(old.winner,player)
  assert.equal(old.standings[0].points,26)
  const rematch=old.rematch('pro')!
  assert.ok(rematch.champion)
  assert.deepEqual(rematch.rivals,old.rivals)
  rematch.record(finish(rematch,[3,1,2,0]))
  const checkpoint=JSON.parse(rematch.serialize()!)
  assert.equal(checkpoint.version,1)
  assert.deepEqual(checkpoint.results,[['cx3','volvo','massey','cx30']])
  assert.equal(Cup.restore(JSON.stringify(checkpoint))?.standings[3].points,2)
  for(const changes of [
    {field:['cx30','volvo','volvo','cx3']},
    {field:['cx30','volvo','rover','cx3']},
    {results:[['cx30','volvo','massey','massey']]},
    {results:[[0,1,2,3]]},
    {version:2},
  ]) assert.equal(Cup.restore(JSON.stringify({...saved,...changes})),undefined)
})

test('a 24-car checkpoint keeps eleven leaders and the player without promoting a last-place finish',()=>{
  const leaders=[23,1,14,2,3,4,5,6,7,8,9]
  const order=[...leaders,...largeField.map((_,i)=>i).filter(i=>i && !leaders.includes(i)),0]
  const saved={version:2,route:['brekka','saebol','airport'],field:largeField,results:[order],
    level:'pro',champion:true,retries:3,times:[{time:460,margin:17,unit:'s'}]}
  const cup=Cup.restore(JSON.stringify(saved))!
  assert.equal(cup.round,2)
  assert.equal(cup.size,12)
  assert.equal(cup.retries,3)
  assert.equal(cup.champion,true)
  assert.deepEqual(cup.lastTime,saved.times[0])
  assert.equal(cup.track,racingTracks.find(t=>t.id==='saebol'))
  assert.deepEqual(cup.standings.map(row=>row.car.id),[...leaders,0].map(i=>largeField[i]))
  assert.deepEqual(cup.standings.map(row=>row.points),[30,26,24,22,20,19,18,17,16,15,14,1])
  assert.deepEqual(cup.standings.at(-1)?.finishes,[24])
  const migrated=JSON.parse(cup.checkpoint()!)
  assert.equal(migrated.version,3)
  assert.deepEqual(migrated.courseVersions,[2])
  assert.equal(migrated.field.length,12)
  assert.deepEqual(migrated.results[0].slice().sort((a:number,b:number)=>a-b),[0,1,2,3,4,5,6,7,8,9,10,11])
  const next=Cup.restore(JSON.stringify(migrated))!
  assert.deepEqual(next.standings,cup.standings)
  next.record(finish(next,[0,1,2,3]))
  next.retry()
  assert.deepEqual(next.standings,cup.standings)
  next.record(finish(next,[0,1,2,3]))
  const last=Cup.restore(next.checkpoint()!)!
  assert.deepEqual(JSON.parse(last.checkpoint()!).courseVersions,[2,5])
  assert.equal(last.round,3)
  assert.equal(last.retries,4)
  assert.deepEqual(last.standings.find(row=>row.player)?.finishes,[24,1])
  assert.equal(last.standings.find(row=>row.player)?.points,31)
  last.record(finish(last,[0,1,2,3]))
  assert.equal(last.checkpoint(),null)
  assert.equal(last.rematch('pro')?.size,12)
  for(const bad of [
    {...saved,results:[[...order.slice(0,21),20,20,0]]},
    {...saved,field:[...largeField.slice(0,-1),'bad']},
    {...saved,version:3}, {...migrated,version:2},
    {...migrated,earlierPlaces:[[1,2,3,4,5,6,7,8,9,10,11,25]]},
    {...migrated,earlierPlaces:[[1,2,3,4,5,6,7,8,9,10,11,11]]},
    {...migrated,earlierPlaces:[order]}, {...migrated,earlierPlaces:[[],[]]},
  ]) assert.equal(Cup.restore(JSON.stringify(bad)),undefined)
})

test('two extended Cup rounds keep their original Club win threshold after migration',()=>{
  const order=largeField.map((_,seat)=>seat)
  const saved={version:2,route:['brekka','saebol','airport'],field:largeField,results:[order,order],
    level:'club',retries:0}
  for(const gap of [-1,1]) {
    const times=saved.route.slice(0,2).map(id=>({
      time:450,unit:'m',margin:extended.find(t=>t.id===id)!.length*3/10+gap,
    }))
    const migrated=Cup.restore(JSON.stringify({...saved,times}))!
    const cup=Cup.restore(migrated.checkpoint()!)!
    assert.equal(cup.size,12)
    assert.equal(cup.round,3)
    assert.deepEqual(cup.standings[0].finishes,[1,1])
    cup.record(finish(cup,[0,1,2,3]))
    assert.equal(cup.challenge,gap>0?'pro':undefined)
  }
})

test('a Club win on a family circuit keeps its own qualifying distance through a longer round and retry',()=>{
  const field=cars.slice(0,12).map(c=>c.id)
  const order=field.map((_,seat)=>seat)
  const saved={version:3,route:['brekka','saebol','airport'],field,results:[order],level:'club',retries:1}
  const brekka=2313.2742425910537
  for(const gap of [-1,1]) {
    const times=[{time:175,unit:'m',margin:brekka*3/10+gap}]
    const continued=Cup.restore(JSON.stringify({...saved,times}))!
    assert.equal(continued.track,racingTracks.find(t=>t.id==='saebol'))
    assert.equal(continued.standings[0].points,30)
    assert.deepEqual(continued.lastTime,times[0])
    const round=finish(continued,[0,1,2,3])
    const prior=continued.standings
    const stale={...round.track,length:2359.153580049469}
    assert.deepEqual(continued.record({...round,track:stale}),prior)
    const margin=round.track.length*round.track.laps/10+1
    const racers=round.racers.map((r,i)=>i ? {...r,distance:r.distance-margin-i,finished:null} : r)
    continued.record({...round,racers})
    continued.retry()
    assert.deepEqual(JSON.parse(continued.checkpoint()!).courseVersions,[3])
    continued.record({...round,racers})
    const next=JSON.parse(continued.checkpoint()!)
    assert.deepEqual(next.courseVersions,[3,5])
    const resumed=Cup.restore(JSON.stringify(next))!
    assert.equal(resumed.retries,2)
    assert.equal(resumed.standings[0].points,60)
    resumed.record(finish(resumed,[0,1,2,3]))
    assert.equal(resumed.challenge,gap>0?'pro':undefined)
    for(const courseVersions of [null,[],[5],[3,6],[2,5],[5,3],[3,'5']]) {
      assert.equal(Cup.restore(JSON.stringify({...next,courseVersions})),undefined)
    }
  }
})

test('qualification from two 24-car rounds uses points and countback across both results',()=>{
  const order=largeField.map((_,seat)=>seat)
  const saved={version:2,route:['astun','saebol','hals'],field:largeField,
    results:[order,order.slice().reverse()],level:'rookie',retries:2}
  const cup=Cup.restore(JSON.stringify(saved))!
  const expected=[23,0,22,1,21,2,20,3,19,4,18,5]
  assert.deepEqual(cup.standings.map(row=>row.finishes),expected.map(seat=>[seat+1,24-seat]))
  assert.deepEqual(cup.standings.map(row=>row.points),[31,31,28,28,27,27,26,26,25,25,25,25])
  assert.equal(cup.standings[1].player,true)
  const resumed=Cup.restore(cup.checkpoint()!)!
  assert.deepEqual(resumed.standings,cup.standings)
  resumed.record(finish(resumed,[0,1,2,3]))
  assert.equal(resumed.winner,player)
  assert.equal(resumed.standings[0].points,61)
})

test('restored four and 24-car Cups both finish a simulated round and save the new field',()=>{
  const route=['brekka','saebol','airport']
  const old=['cx30','volvo','massey','cx3']
  const gas={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,
    shiftUp:false,shiftDown:false,reset:false}
  for(const save of [
    {version:1,route,field:old,results:[old],retries:0},
    {version:2,route,field:largeField,results:[largeField.map((_,i)=>i)],retries:0},
  ]) {
    const cup=Cup.restore(JSON.stringify(save))!
    const race=new Race(cup.raceTrack,cup.player,makeTune(cup.player),false,cup.level,0,true,cup.rivals)
    assert.equal(race.racers.length,save.version===1?4:12)
    const budget=Math.ceil((race.track.length*race.track.laps/10+15)*120)
    for(let i=0;i<budget && race.player.finished===null;i++) race.step(1/120,gas)
    assert.equal(race.lapTimes.length,3)
    const standings=cup.record(race)
    const resumed=Cup.restore(cup.checkpoint()!)!
    assert.equal(resumed.round,3)
    assert.equal(resumed.size,race.racers.length)
    assert.deepEqual(resumed.standings,standings)
    assert.deepEqual(resumed.standings.find(row=>row.player)?.finishes,[1,race.position])
  }
})

test('a cup retains its difficulty and reports an unfinished runner-up in metres', () => {
  const cup=new Cup(player,defaultCup(),'pro')
  const first=finish(cup,[0,1,2,3])
  const chasing=first.racers.slice(1).map((r,i)=>({...r,distance:r.distance-40-i*10,finished:null}))
  cup.record({...first,racers:[first.player,...chasing]})
  const second=Cup.restore(cup.serialize()!,'rookie')!
  assert.equal(second.level,'pro')
  assert.deepEqual(second.lastTime,{time:120,margin:40,unit:'m'})
  second.record(finish(second,[1,2,0,3]))
  assert.deepEqual(second.lastTime,{time:122,margin:2,unit:'s'})
  second.retry()
  assert.deepEqual(second.lastTime,{time:120,margin:40,unit:'m'})
  const data=JSON.parse(second.serialize()!)
  assert.equal(Cup.restore(JSON.stringify({...data,level:'broken'})),undefined)
  for(const times of [null,[],[{}],[{time:1,margin:-3,unit:'s'}],[{time:5,margin:0,unit:'mph'}]]) {
    const legacy=Cup.restore(JSON.stringify({...data,times}))!
    assert.equal(legacy.lastTime,undefined)
    assert.deepEqual(legacy.standings,second.standings)
  }
})

test('custom rounds survive a language reload as circuit IDs only', () => {
  const custom = cycleCup(cycleCup(defaultCup(), 0, 1), 2, -1)
  const restored = restoreRounds(JSON.stringify(custom.map(t => t.id)))
  assert.deepEqual(restored, custom)
  assert.ok(restored!.every(t => racingTracks.includes(t)))
  for (const bad of [
    null, '', '{', 'null', '{}', '"brekka"', '["brekka","saebol"]', '["brekka","brekka","airport"]',
    '["brekka","saebol","road-624"]', '["brekka","saebol",3]', '["brekka","saebol","airport","hals"]',
    JSON.stringify(custom.map(t => t.name)),
  ]) {
    assert.equal(restoreRounds(bad), undefined, String(bad))
  }
})
