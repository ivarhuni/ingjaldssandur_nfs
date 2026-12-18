import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { LapGhost } from '../src/lap-ghost'
import { Race } from '../src/race'
import { racingTracks, tracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { sweepTracks } from './course-harness'

const dt = 1 / 120
const track = { ...tracks[0], laps: 1 }
const car = cars[0]
const empty: Drive = {steer:0, throttle:0, brake:0, boost:false, handbrake:false, clutch:0, shiftDown:false, shiftUp:false, reset:false}
const fixture = () => new Race(track, car, makeTune(car), false, 'rookie')
const near = (actual:number|undefined, expected:number, tolerance=1e-8) =>
  assert.ok(actual !== undefined && Math.abs(actual-expected) < tolerance, actual+' ≠ '+expected)

test('no phantom pose before the first tick or beyond the available recording', () => {
  const ghost = new LapGhost(track)
  assert.equal(ghost.sample(0), undefined)
  assert.equal(ghost.delta(0, 0), undefined)
  const race = fixture()
  for(let i=0; i<360; i++) {
    race.step(dt, empty)
    ghost.record(race)
  }
  assert.equal(ghost.sample(-1), undefined)
  assert.equal(ghost.sample(dt), undefined)
  assert.equal(ghost.sample(NaN), undefined)
  assert.equal(ghost.delta(-18, 0), undefined)
  assert.equal(ghost.delta(0, 0), undefined)
  assert.equal(ghost.delta(-17, 0), 0)
  assert.equal(ghost.sample(0)!.distance, -17)
  assert.equal(ghost.sample(0)!.car, car)
  assert.equal(ghost.sample(0)!.speed, 0)
})

test('a ghost accepts a one-lap copy but rejects a different layout at the same farm', () => {
  const current=racingTracks[0]
  const ghost=new LapGhost(current)
  ghost.record(fixture())
  assert.equal(ghost.sample(0),undefined)
  assert.ok(!ghost.matches({...current,at:track.at}))
  assert.ok(!ghost.matches({...current,length:track.length}))
  const race=new Race(current,car,makeTune(car),false,'rookie',1)
  assert.equal(race.track.laps,1)
  ghost.record(race)
  assert.equal(ghost.sample(0)?.distance,-17)
})

test('interpolate motion between ticks and hold brake and boost edges until they occur', () => {
  const ghost = new LapGhost(track)
  const race = fixture()
  ghost.record(race)
  race.time=dt
  Object.assign(race.player,{distance:-16.7,lateral:2.75,speed:12,steer:-.2,yaw:.05,boost:true})
  ghost.record(race)
  race.time=2*dt
  Object.assign(race.player,{distance:-16.6,lateral:2.77,speed:10,steer:.3,yaw:.07,boost:false,brake:true})
  ghost.record(race)
  const pose = ghost.sample(1.5*dt)!
  near(pose.distance,-16.65)
  near(pose.lateral,2.76)
  near(pose.speed,11)
  near(pose.steer,.05)
  near(pose.yaw,.06)
  assert.equal(pose.boost,true)
  assert.equal(pose.brake,false)
  assert.equal(ghost.sample(dt*2)!.brake,true)
  assert.equal(ghost.sample(dt*2)!.boost,false)
  near(ghost.delta(-16.65,dt),-dt/2)
  near(ghost.delta(-16.65,dt*2),dt/2)
  pose.distance = 100
  near(ghost.sample(dt*1.5)!.distance,-16.65)
})

test('first crossing delta survives long stops and small contact setbacks', () => {
  const ghost = new LapGhost(track)
  const race = fixture()
  const frame = (t:number,d:number)=>{
    race.time=t
    race.player.distance=d
    ghost.record(race)
  }
  frame(0,-17)
  frame(2,0)
  frame(3,10)
  for (let i=1; i<=120*600; i++) frame(3+i*dt,10)
  frame(604,20)
  frame(605,18)
  frame(606,22)
  near(ghost.sample(354)!.distance,10)
  near(ghost.delta(10,6),3)
  near(ghost.delta(15,600),-3.5)
  near(ghost.delta(19,604),.1)
  near(ghost.delta(21,606),.25)
  near(ghost.sample(605)!.distance,18)
})

test('real recovery snaps lateral position at its tick without sliding across the track', () => {
  const ghost = new LapGhost(track)
  const race = fixture()
  race.countdown=0
  race.player.speed=30
  race.player.lateral=5
  ghost.record(race)
  race.step(dt,{...empty,reset:true})
  ghost.record(race)
  assert.equal(ghost.sample(dt*.99)!.lateral,5)
  assert.equal(ghost.sample(dt)!.lateral,race.player.lateral)
  assert.ok(Math.abs(race.player.lateral-5)>1)
  assert.ok(ghost.sample(dt/2)!.distance>-17)
})

test('a real first lap ends at the fractional crossing instant, even on a multi-lap course', () => {
  const original=tracks[0]
  const race=new Race(original,car,makeTune(car),false,'rookie')
  const ghost=new LapGhost(original)
  ghost.record(race)
  race.countdown=0
  race.player.distance=original.length-.05
  race.player.speed=30
  race.time=40
  ghost.record(race)
  race.step(dt,empty)
  ghost.record(race)
  const finish=race.lapTimes[0]
  assert.ok(finish>40 && finish<40+dt)
  assert.equal(ghost.sample(finish)!.finished,finish)
  assert.equal(ghost.sample(finish)!.distance,original.length)
  assert.equal(ghost.sample(finish-.0001)!.finished,null)
  assert.equal(ghost.sample(finish+.0001),undefined)
  near(ghost.delta(original.length,finish+1.25),1.25)
  for(let i=0; i<120; i++) {
    race.step(dt,empty)
    ghost.record(race)
  }
  assert.equal(ghost.sample(finish+.1),undefined)
})

test('long laps keep their opening seconds, last moment, stop and recovery across compactions', () => {
  // Use the smallest recording so this still spans multiple compactions
  // even after the main circuit grew to several kilometres.
  const short={...track,length:1500}
  const race=new Race(short,car,makeTune(car),false,'rookie')
  const ghost=new LapGhost(short)
  const stop=60
  for(let i=0;i<=120*620;i++) {
    const t=i*dt
    race.time=t
    race.player.distance=-17+2*(t-Math.min(4,Math.max(0,t-stop)))
    race.player.lateral=t<80 ? 4 : 0
    ghost.record(race)
  }
  near(ghost.sample(.125)!.distance,-16.75)
  near(ghost.sample(62)!.distance,103)
  near(ghost.delta(103,65),5)
  near(ghost.delta(104,65),.5)
  near(ghost.sample(79.999)!.lateral,4)
  near(ghost.sample(80)!.lateral,0)
  near(ghost.sample(620)!.distance,race.player.distance)
})

test('one-lap pass and play preserves starts, rail impacts and exact results on every circuit', () => {
  const sweep=process.env.SANDUR_RACE_SWEEP==='1'
  for (const [index,course] of (sweep?sweepTracks([...tracks,...racingTracks]):[...tracks,...racingTracks]).entries()) {
    const selection=sweep?cars:[cars[index % cars.length]]
    for (const driver of selection) {
      const ghost=new LapGhost(course)
      const race=new Race(course,driver,makeTune(driver),false,'rookie',1)
      const drive={...empty,throttle:1,boost:true}
      const checks:[number,number][]=[]
      for(let i=0;i<120*(course.length/10+30) && race.player.finished===null;i++) {
        race.step(dt,drive)
        ghost.record(race)
        if (i%37===0 && race.time>.02) checks.push([race.time,race.player.distance])
      }
      assert.notEqual(race.player.finished,null)
      assert.equal(ghost.sample(0)!.distance,-17)
      assert.equal(ghost.sample(race.time)!.finished,race.time)
      assert.equal(ghost.delta(course.length,race.time),0)
      for(const [t,d] of checks) {
        near(ghost.sample(t)?.distance,d,.01)
        near(ghost.delta(d,t),0,.001)
      }
    }
  }
})
