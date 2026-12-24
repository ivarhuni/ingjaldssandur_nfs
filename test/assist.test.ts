import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { kits, Race } from '../src/race'
import { road624 } from '../src/road-624'
import { tracks } from '../src/tracks'
import type { Drive, Tune } from '../src/types'
import { sweepTracks } from './course-harness'

const car = cars[0]
const dt = 1 / 120
const coast: Drive = {
  steer:0, throttle:0, brake:0, clutch:0, handbrake:false, boost:false,
  shiftUp:false, shiftDown:false, reset:false,
}
const gas = { ...coast, throttle:1 }
const solo = (manual = false) => new Race(tracks[0], car, makeTune(car), manual, 'club', 1, true)
function drive(r: Race, seconds: number, input: Drive) {
  for (let tick=0; tick<Math.round(seconds/dt); tick++) r.step(dt, input)
}

test('the original constructor and explicit off produce identical races', () => {
  const a = new Race(tracks[0], car, makeTune(car), false, 'club')
  const b = new Race(tracks[0], car, makeTune(car), false, 'club', 0, false)
  for (const r of [a,b]) {
    drive(r, 15, gas)
    drive(r, 2, { ...gas, steer:.8 })
    drive(r, 6, { ...gas, boost:true })
    assert.equal(r.assisted, false)
    assert.equal(r.assistBraking, 0)
  }
  // RaceItems also has a WeakSet of sound warnings, whose identity is local.
  // Compare every public pickup, event and driver state across the two runs.
  const visible = ({ items, minds, ...simulation }: Race) => ({
    ...simulation, minds:minds!.minds, gates:items.gates, states:items.states, shots:items.shots, events:items.events
  })
  assert.deepEqual(visible(a),visible(b))
})

test('assist leaves launch, accelerator, clutch, gear selection and braking with the driver', () => {
  const r = solo(true)
  const start = r.player.distance
  drive(r, 8, coast)
  drive(r, 1, { ...gas, clutch:1, boost:true })
  assert.equal(r.player.distance, start)
  assert.equal(r.nitro, 1)
  assert.ok(r.rpm>7000)
  drive(r, 2, gas)
  assert.equal(r.gear, 1)
  assert.ok(r.player.speed>9)
  r.step(dt, { ...gas, clutch:1, shiftUp:true })
  assert.equal(r.gear, 2)
  drive(r, 3, { ...coast, brake:1 })
  assert.equal(r.player.speed, 0)
  assert.equal(r.throttle, 0)
})

test('guide resists a near-edge outward command and still accepts inward steering', () => {
  const sample = (steer: number) => {
    const r = solo()
    drive(r,3,coast)
    r.player.lateral = r.player.limit-.12
    r.player.speed = 23
    drive(r,.42,{...gas,steer})
    assert.ok(r.player.sideSpeed<0)
    assert.equal(r.impact,0)
    return r.player.lateral
  }
  assert.ok(sample(-1)<sample(1))
})

test('automatic brake pressure ramps, releases, cuts boost and yields to the handbrake or reset', () => {
  for (const action of ['release','handbrake','reset']) {
    const r = solo()
    const input = { ...gas, boost:true }
    for (let i=0; i<120*60 && r.assistBraking<.22; i++) r.step(dt,input)
    assert.ok(r.assistBraking>=.22)
    assert.equal(r.player.brake,true)
    assert.equal(r.player.boost,false)
    assert.equal(r.throttle,0)
    const charge = r.nitro
    if (action==='release') {
      r.step(dt,input)
      assert.ok(r.nitro>=charge)
      for(let i=0; i<120*10 && r.assistBraking>0; i++) r.step(dt,input)
    } else {
      r.step(dt,{...gas,[action]:true})
      if (action==='handbrake') {
        assert.equal(r.player.brake,true)
        assert.equal(r.throttle,1)
      } else assert.ok(Math.abs(r.player.lateral)<.001)
    }
    assert.equal(r.assistBraking,0)
  }
})

test('throttle alone clears the bridge approach and deck with space for every chassis', () => {
  for (const model of cars) {
    const r = new Race(road624,model,makeTune(model),false,'rookie',0,true)
    const p = r.player
    let minimum = Infinity
    let maxDeckOffset = 0
    while (r.time<300 && p.distance<bridge+55) {
      r.step(dt,gas)
      if (Math.abs(p.distance-bridge)<55) minimum = Math.min(minimum,p.limit-Math.abs(p.lateral))
      if (Math.abs(p.distance-bridge)<5) maxDeckOffset = Math.max(maxDeckOffset, Math.abs(p.lateral))
    }
    assert.ok(p.distance>=bridge+55,model.id)
    assert.ok(minimum>.12 && maxDeckOffset<.10,model.id+' '+minimum+' '+maxDeckOffset)
  }
})

test('an assisted Brekka lap avoids riding the verge without steering', () => {
  function lap(assisted:boolean) {
    const r = new Race(tracks[0],car,makeTune(car),false,'rookie',0,assisted)
    let edge=0
    while (!r.lapTimes.length && r.time<r.track.length/10+30) {
      r.step(dt,gas)
      if (r.player.limit-Math.abs(r.player.lateral)<1) edge+=dt
    }
    assert.ok(r.lapTimes.length)
    return edge/r.lapTimes[0]
  }
  assert.ok(lap(false)>.5)
  assert.ok(lap(true)<.01)
})

test('a small analogue turn at Brekka carries speed without reaching the verge', () => {
  const passive = solo(), steering = solo()
  for (const r of [passive,steering]) {
    drive(r,7.75,gas)
    drive(r,2.25,{...gas,steer:r===steering ? .1 : 0})
    drive(r,1,gas)
    assert.equal(r.impact,0)
    assert.ok(Math.abs(r.player.lateral)<r.player.limit-1)
  }
  assert.ok(steering.player.speed>passive.player.speed+5)
})

test('a constant stick bias does not keep the faster steering pace', () => {
  const lap = (steer: number) => {
    const r = new Race(tracks[0],car,makeTune(car),false,'rookie',1,true)
    while (!r.player.finished && r.time<r.track.length/20+30) r.step(dt,{ ...gas, steer })
    return r.player.finished ?? Infinity
  }
  const pedal = lap(0)
  for (const steer of [-.2,.2,-.5,.5]) assert.ok(lap(steer) > pedal*.97, String(steer))
})

test('the assisted Rookie starter reaches a podium on most courses with the pedal alone', () => {
  let podiums = 0
  for (const track of tracks) {
    const race = new Race(track, car, makeTune(car), false, 'rookie', 0, true)
    while (race.player.finished === null && race.time < track.length * track.laps / 15 + 30) {
      race.step(dt, gas)
    }
    assert.ok(race.player.finished && race.position <= 4, track.id)
    if (race.position <= 3) podiums++
  }
  assert.ok(podiums > tracks.length / 2, String(podiums))
})

test('an assisted novice making uneven steering taps keeps up and beats throttle alone', () => {
  const brekka = tracks.find(track => track.id === 'brekka')!
  const start = () => new Race(brekka, car, makeTune(car), false, 'rookie', 0, true)
  const passive = start(), novice = start()
  const limit = brekka.length * brekka.laps / 15 + 30
  while (passive.player.finished === null && passive.time < limit) passive.step(dt, gas)
  assert.ok(passive.player.finished)
  // A repeatable sequence with no access to the route, upcoming bends,
  // rewards or rival locations. Some presses turn the wrong way.
  let seed = 624
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const input = { ...gas }
  const rivals = novice.racers.slice(1)
  let closeRacing = 0
  let next = 0
  while (novice.player.finished === null && novice.time < passive.time) {
    if (novice.time >= next) {
      input.steer = input.steer ? 0 : random() < .5 ? -1 : 1
      next = novice.time + (input.steer ? .12 + random() * .63 : .6 + random() * 2.3)
    }
    novice.step(dt, input)
    if (!novice.countdown && rivals.some(d => Math.abs(d.distance - novice.player.distance) <= 35)) {
      closeRacing += dt
    }
    assert.ok(Math.abs(novice.player.lateral) < novice.player.limit)
  }
  assert.ok(novice.player.finished && novice.time < passive.time)
  assert.ok(closeRacing / novice.time > .4)
})

if (process.env.SANDUR_RACE_SWEEP) {
  for (const kit of Object.keys(kits) as Tune['kit'][]) {
    test('corner help brings every '+kit+' car home at neutral or full steering lock', () => {
      for (const track of sweepTracks(tracks)) for (const model of cars) {
        for (const steer of [-1,0,1]) for (const boost of [false,true]) {
          const r = new Race(track,model,{...makeTune(model),kit},false,'rookie',0,true)
          const input = { ...gas, boost, steer }
          while (!r.player.finished && r.time<track.length*track.laps/15+30) r.step(dt,input)
          assert.ok(r.player.finished,track.id+' '+model.id+' '+steer+' '+boost)
        }
      }
    })
  }
}
