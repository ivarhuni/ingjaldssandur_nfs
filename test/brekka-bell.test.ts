import assert from 'node:assert/strict'
import test from 'node:test'
import { BrekkaBell } from '../src/brekka-bell'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { isAirborne } from '../src/race-jumps'
import { racingTracks, tracks } from '../src/tracks'

const track = racingTracks.find(t => t.id === 'brekka')!
const car = cars[0], tune = makeTune(car), dt = 1/120
const gas = {steer:0,throttle:1,brake:0,clutch:0,reset:false,boost:false,handbrake:false,shiftDown:false,shiftUp:false}

test('only standalone full local Rookie Brekka races ring the bells', () => {
  const race = new Race(track,car,tune,false,'rookie')
  assert.ok(race.bell)
  const roster = race.racers.slice(1).map(p=>p.car)
  for (const others of [roster,roster.slice(0,3),{partners:[],rows:[]}])
    assert.equal(new Race(track,car,tune,false,'rookie',0,true,others).bell,undefined)
  for (const other of [tracks[0],racingTracks[1],{...track,laps:1}])
    assert.equal(new Race(other,car,tune,false,'rookie').bell,undefined)
  for (const turn of [1,2] as const)
    assert.equal(new Race(track,car,tune,false,'rookie',turn).bell,undefined)
  assert.equal(new Race(track,car,tune,false,'club').bell,undefined)
  race.bindNetworkItems(race.items,0)
  assert.equal(race.bell,undefined)
})

test('the held command stays live until the first lip on every lap, even on an empty bottle', () => {
  const bell = new BrekkaBell(track)
  assert.equal(bell.lip,443.79)
  for (const lap of [0,1,2]) {
    const at = lap*track.length+bell.lip
    assert.ok(!isAirborne(track,at) && isAirborne(track,at+.001))
    bell.step(at-.002,at-.001,0,false,dt)
    assert.ok(!bell.locked && bell.side===-1)
    bell.step(at-.001,at,0,true,dt)
    assert.ok(bell.locked)
    assert.equal(bell.side,1)
    assert.equal(bell.choiceAge,0)
    bell.step(at,at+.001,0,false,dt)
    assert.equal(bell.side,1)
    assert.equal(bell.choiceAge,dt)
  }
  const race = new Race(track,car,tune,false,'rookie',0,true)
  race.countdown = race.nitro = 0
  Object.assign(race.player,{distance:443.75,speed:40})
  race.step(dt,{...gas,boost:true})
  assert.ok(!race.player.boost && race.bell?.locked && race.bell.side===1)
})

function cross(bell: BrekkaBell, lap: number, held: boolean, branch: number) {
  const base = track.length*lap
  for (let d=289; d<631; d++) bell.step(base+d,base+d+1,d>596?branch:0,held,dt)
  return [bell.result,bell.mask,bell.invited]
}

test('one matching branch per lap, with a separate place for each bell and a hint for the other', () => {
  const bell = new BrekkaBell(track)
  assert.deepEqual(cross(bell,0,true,1),['caught',2,-1])
  assert.deepEqual(cross(bell,1,true,1),['repeat',2,-1])
  assert.deepEqual(cross(bell,2,false,-1),['caught',3,0])
  const retry = new BrekkaBell(track)
  assert.deepEqual(cross(retry,0,false,1),['miss',0,0])
  assert.deepEqual(cross(retry,1,false,-1),['caught',1,1])
  assert.deepEqual(cross(retry,2,true,-1),['miss',1,1])
})

test('pause freezes the call and interrupted attempts never re-arm on the same lap', () => {
  for (const event of ['recover','reverse','jump','skip']) {
    const bell = new BrekkaBell(track)
    bell.step(443.6,444,0,true,dt)
    const snapshot = {...bell}
    bell.step(444,444,0,false,0)
    assert.deepEqual({...bell},snapshot)
    if (event==='recover') bell.breakPath()
    if (event==='reverse') bell.step(444,443.5,0,true,dt)
    if (event==='jump') bell.step(444,633,1,true,dt)
    if (event==='skip') bell.step(629,630,1,true,dt)
    assert.deepEqual(cross(bell,0,true,1),[undefined,0,0])
    assert.deepEqual(cross(bell,1,true,1),['caught',2,-1])
  }
})

test('a fresh call follows the unsteered right fork, then an early left answers the other kite', () => {
  const race = new Race(track,car,tune,false,'rookie',0,true)
  race.items.setSeed(624)
  race.seedGrid(624)
  for (let lap=0; lap<2; lap++) {
    const base = lap*track.length
    while (race.player.distance < base+630 && race.time < 250) {
      const at = race.player.distance-base
      race.step(dt,{...gas,boost:lap===0 && at>=290 && at<520,steer:lap===1 && at>=530 && at<580?-1:0})
    }
    assert.equal(race.player.branch,lap===0?1:-1)
    assert.equal(race.bell?.result,'caught')
    assert.equal(race.bell?.mask,lap===0?2:3)
  }
})
