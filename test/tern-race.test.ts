import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { TernRace } from '../src/tern-race'
import { racingTracks, tracks } from '../src/tracks'

const track = racingTracks.find(t => t.id === 'villingadalur')!
const car = cars.find(c => c.id === 'cx30')!, tune = makeTune(car)
const gas = {steer:0, throttle:1, brake:0, boost:false, clutch:0, handbrake:false, reset:false, shiftUp:false, shiftDown:false}
const dt = 1 / 120
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' ≠ ' + expected)

function tick(tern: TernRace, lap: number, a: number, b: number, seconds = dt, boost = false) {
  const base = lap * track.length
  const pose = {car, distance:base+b, lateral:0, speed:47, yaw:0, steer:0, brake:false, boost, finished:null}
  tern.step(base+a, pose, seconds)
}

// Both lines fall between simulation ticks.
function pass(tern: TernRace, lap: number, seconds: number) {
  let at = 1179.83
  while (at < 1650) {
    const next = at + 470 * dt / seconds
    tick(tern, lap, at, next)
    at = next
  }
  return tern.result
}

test('only full local Villingadalur races and Cups fly the tern', () => {
  const race = new Race(track,car,tune,false,'rookie')
  assert.ok(race.tern)
  const roster = race.racers.slice(1).map(r => r.car)
  assert.ok(new Race(track,car,tune,false,'pro',0,false,roster).tern)
  assert.equal(new Race(track,car,tune,false,'club',0,false,roster.slice(0,3)).tern,undefined)
  assert.equal(new Race(track,car,tune,false,'rookie',0,false,{partners:[],rows:[]}).tern,undefined)
  race.bindNetworkItems(race.items,0)
  assert.equal(race.tern,undefined)
  for (const other of [racingTracks[0],tracks.find(t => t.id === track.id)!,{...track,laps:1}])
    assert.equal(new Race(other,car,tune,false,'rookie').tern,undefined)
  for (const turn of [1,2] as const) assert.equal(new Race(track,car,tune,false,'rookie',turn).tern,undefined)
})

test('sweep in once, climb over the fork, and keep flying after the car wins', () => {
  const bird = new TernRace(track.length)
  tick(bird,0,1078,1079)
  assert.equal(bird.visible,false)
  tick(bird,0,1119,1120)
  assert.ok(bird.visible && bird.lateralSlope > 0)
  near(bird.station,1198)
  near(bird.lateral,-33)
  tick(bird,0,1120,1119)
  near(bird.station,1198)
  tick(bird,0,1179,1180)
  near(bird.station,1270)
  near(bird.lateral,-16)
  tick(bird,0,1180,1300,3)
  assert.ok(bird.altitudeSlope > 0)
  tick(bird,0,1300,1420,2)
  near(bird.altitude,11.5)
  tick(bird,0,1420,1650,4)
  assert.equal(bird.result,'player')
  near(bird.station,1270 + 380 * 9 / 10.9)
  near(bird.altitude,7.5)
  tick(bird,0,1650,1650,2.5)
  assert.ok(bird.visible && bird.exit > 0 && bird.lateralSlope < 0 && bird.altitudeSlope > 0)
  tick(bird,0,1650,1650,3)
  assert.ok(!bird.visible && bird.exit === 1)
  assert.equal(bird.result,'player')
})

test('both crossing fractions count, the driver gets a tenth, and only a first win unlocks replay', () => {
  const bird = new TernRace(track.length)
  tick(bird,0,1179.95,1180.95,.02)
  tick(bird,0,1180.95,1649,10.972)
  tick(bird,0,1649,1651,.02)
  assert.equal(bird.result,'tern') // .019 + 10.972 + .010 = 11.001 s
  assert.equal(pass(bird,1,11),'player')
  assert.ok(!bird.replaying)
  assert.equal(pass(bird,2,11.1),'player')
  assert.ok(bird.replaying)
})

test('fly the previous passage including its slow start, stop and bottle, even after a later loss', () => {
  const bird = new TernRace(track.length)
  tick(bird,0,1179,1180)
  tick(bird,0,1180,1260,2)
  tick(bird,0,1260,1260,1,true)
  tick(bird,0,1260,1650,7)
  assert.equal(bird.result,'player')
  tick(bird,1,1179,1180)
  assert.equal(bird.result,undefined)
  tick(bird,1,1180,1250,2.5)
  near(bird.station,1270 + 380 * 80 / 470)
  assert.equal(bird.boost,false)
  tick(bird,1,1250,1320,1)
  near(bird.station,1270 + 380 * (80 + 390 * .5 / 7) / 470)
  assert.equal(bird.boost,true)
  tick(bird,1,1320,1650,8.5)
  assert.equal(bird.result,'tern')
  assert.equal(pass(bird,2,11.5),'player')
})

test('broken passages cannot re-arm or replace the saved flight', () => {
  for (const reason of ['reverse','recovery','jump','missed']) {
    const bird = new TernRace(track.length)
    assert.equal(pass(bird,0,8),'player')
    tick(bird,1,1179,1180)
    tick(bird,1,1180,1260,2)
    if (reason === 'reverse') tick(bird,1,1260,1259)
    if (reason === 'recovery') bird.cancel()
    if (reason === 'jump') tick(bird,1,1260,1300)
    if (reason === 'missed') tick(bird,1,1299,1300)
    assert.ok(bird.visible && !bird.boost)
    assert.equal(pass(bird,1,10),undefined)
    assert.ok(!bird.visible && bird.exit === 1)
    assert.equal(pass(bird,2,9),'tern')
  }
})

test('an interruption while climbing cannot restart the exit or award a win', () => {
  const bird = new TernRace(track.length)
  tick(bird,0,1179,1180)
  tick(bird,0,1180,1500,11.4)
  const at = bird.station, exit = bird.exit
  assert.ok(exit > 0)
  bird.cancel()
  tick(bird,0,1500,1500,0)
  near(bird.exit,exit)
  tick(bird,0,1500,1500,.25)
  near(bird.station,at + 10)
  near(bird.exit,exit + .25 / 1.75)
  tick(bird,0,1500,1650,4)
  assert.ok(!bird.visible && bird.exit === 1)
  assert.equal(bird.result,undefined)
})

test('a timeout awards the tern without replacing the last valid flight', () => {
  const bird = new TernRace(track.length)
  assert.equal(pass(bird,0,8),'player')
  assert.equal(pass(bird,1,16.5),'tern')
  assert.equal(pass(bird,2,9),'tern')
  assert.ok(bird.replaying)
})

test('a blocked recovery keeps the clock running, a push back from another car voids it', () => {
  const race = new Race(track,car,tune,false,'rookie')
  const p = race.player, tern = race.tern!
  race.countdown = 0
  Object.assign(p,{distance:1179.9,speed:47})
  race.step(dt,gas)
  const elapsed = tern.elapsed
  race.racers.slice(1,8).forEach((other,i) =>
    Object.assign(other,{distance:p.distance - 4.9,lateral:(i-3)*2.6,speed:47}))
  race.step(dt,{...gas,reset:true})
  assert.ok(p.speed > 30 && tern.visible && tern.elapsed > elapsed)
  const before = p.distance, at = tern.station, height = tern.altitude
  Object.assign(race.racers[1],{distance:before + 3.3,lateral:p.lateral,speed:0})
  race.step(dt,gas)
  assert.ok(p.distance < before && tern.visible && tern.exit > 0)
  near(tern.station,at + 40*dt)
  assert.ok(tern.altitude > height && tern.lateral < -16)
  for (let i=0;i<240;i++) race.step(dt,gas)
  assert.ok(!tern.visible && tern.exit === 1)
  assert.equal(tern.result,undefined)
})

test('assisted pedal wins, pause freezes and a real recovery voids only this lap', () => {
  const race = new Race(track,car,tune,false,'rookie',0,true)
  race.seedGrid(624)
  race.items.setSeed(624)
  const tern = race.tern!
  const driveTo = (at: number) => {
    while (race.player.distance < at && race.time < 400) race.step(dt,gas)
    assert.ok(race.player.distance >= at)
  }
  driveTo(1650)
  assert.equal(tern.result,'player')
  driveTo(track.length + 1350)
  assert.ok(tern.replaying && tern.visible)
  const before = [race.time,tern.elapsed,tern.station]
  for (let i=0;i<1200;i++) race.step(0,gas)
  assert.deepEqual([race.time,tern.elapsed,tern.station],before)
  race.step(dt,{...gas,reset:true})
  assert.ok(tern.visible && tern.exit > 0 && race.player.speed < 12)
  driveTo(track.length + 1650)
  assert.equal(tern.result,undefined)
  driveTo(track.length * 2 + 1350)
  assert.ok(tern.replaying && tern.visible)
  const retry = new Race(track,car,tune,false,'rookie',0,true)
  assert.ok(retry.tern && !retry.tern.replaying && !retry.tern.visible)
})
