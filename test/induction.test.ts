import test from 'node:test'
import assert from 'node:assert/strict'
import { cars, isTractor, makeTune } from '../src/cars'
import { Induction } from '../src/induction'
import { Race } from '../src/race'
import { tracks } from '../src/tracks'
import type { Drive } from '../src/types'

const airfield = tracks.find(track => track.id === 'airport')!
const tractors = cars.filter(isTractor)
const raceFor = (car = tractors[0]) => new Race(airfield, car, makeTune(car), false, 'club', 1)

test('each Massey has its own induction voice, with no extra layer on road cars', () => {
  const voices = tractors.map(car => Induction.for(raceFor(car))!.voice)
  assert.equal(new Set(voices.map(v => v.whistle)).size, 5)
  assert.equal(new Set(voices.map(v => v.knock)).size, 5)
  for (const car of cars.filter(c => !isTractor(c))) assert.equal(Induction.for(raceFor(car)), undefined)
})

test('pressure builds under load at a stable rate and pedal jitter does not retrigger the release', () => {
  for (const car of tractors) {
    for (const fps of [20, 60, 120, 240]) {
      const race = raceFor(car)
      race.countdown = 0
      race.throttle = 1
      race.rpm = 6800
      race.player.speed = 46
      const intake = Induction.for(race)!
      race.player.boost = true
      let kicks = 0
      for (let i = 0; i < fps; i++) {
        intake.update(race, 1 / fps)
        if (intake.kick) kicks++
      }
      assert.equal(kicks, 1)
      assert.ok(Math.abs(intake.pressure - (1 - Math.exp(-1 / intake.voice.rise))) < 1e-8)
      race.player.boost = false
      race.throttle = 0
      intake.update(race, 1 / fps)
      assert.ok(intake.vent > .9)
      assert.ok(intake.pressure < .34)
      for (let i = 0; i < fps; i++) {
        race.throttle = i % 2 ? .31 : .36
        intake.update(race, 1 / fps)
        assert.equal(intake.vent, 0)
      }
      assert.ok(intake.pressure < .3)
    }
  }
})

test('no false kick or gearbox strike when idling, resuming with boost held, or recovering', () => {
  const race = raceFor()
  race.rpm = 6300
  race.throttle = 1
  const intake = Induction.for(race)!
  for (let i = 0; i < 30; i++) intake.update(race, 1 / 30)
  assert.equal(intake.pressure, 0)
  race.countdown = 0
  race.gear = 5
  race.player.speed = 62
  race.player.boost = true
  const resumed = Induction.for(race)!
  resumed.update(race, 1 / 60)
  assert.equal(resumed.kick, false)
  assert.equal(resumed.shift, 0)
  const reset: Drive = {steer:0, throttle:0, brake:0, clutch:0, handbrake:false, boost:false,
    shiftDown:false, shiftUp:false, reset:true}
  for (let i = 0; i < 60; i++) resumed.update(race, 1 / 60)
  assert.ok(resumed.pressure > .8)
  race.step(1 / 120, reset)
  assert.ok(race.player.speed > 4 && race.player.speed <= 10)
  assert.equal(race.gear, 1)
  resumed.update(race, 1 / 60)
  assert.equal(resumed.shift, 0)
  assert.equal(resumed.vent, 0)
  assert.equal(resumed.pressure, 0)
})

test('a manual clutch shift releases stored pressure once and a downshift gives the opposite cue', () => {
  const race = raceFor(tractors.at(-1))
  race.setManual(true)
  race.countdown = 0
  race.gear = 4
  race.player.speed = 34
  const intake = Induction.for(race)!
  const input: Drive = {steer:0, throttle:1, brake:0, clutch:0, handbrake:false, boost:true,
    shiftDown:false, shiftUp:false, reset:false}
  const step = () => {
    race.step(1 / 120, input)
    intake.update(race, 1 / 120)
  }
  for (let i = 0; i < 80; i++) step()
  assert.ok(intake.pressure > .7)
  input.shiftUp = true
  input.clutch = 1
  input.throttle = 0
  step()
  assert.equal(intake.shift, 1)
  assert.ok(intake.vent > .7)
  input.shiftUp = false
  for (let i = 0; i < 24; i++) {
    step()
    assert.equal(intake.shift, 0)
    assert.equal(intake.vent, 0)
  }
  input.shiftDown = true
  step()
  assert.equal(intake.shift, -1)
  assert.equal(intake.vent, 0)
})
