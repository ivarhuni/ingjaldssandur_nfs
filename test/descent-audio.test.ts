import assert from 'node:assert/strict'
import test from 'node:test'
import { Soundtrack } from '../src/audio'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { DescentTyres, gravelStrip } from '../src/descent-audio'
import { performance } from '../src/performance'
import { fieldMotor } from '../src/field-session'
import { Race, idle, redline } from '../src/race'
import { onGravel } from '../src/road-kind'
import { road624 } from '../src/road-624'
import { tracks } from '../src/tracks'

function rolling(distance: number, speed = 36) {
  return { distance, speed, yaw: 0, brake: false, lateral: 0, limit: 2.4, sideSpeed: 0 }
}

test('Áin deck joints trigger each axle in road order at low and high frame rates', () => {
  for (const car of cars) {
    for (const fps of [24, 60, 120, 240]) {
      const entries: number[] = []
      const axles: boolean[] = []
      const tyre = new DescentTyres(car, (time, force, rear) => {
        assert.ok(force > 0 && force <= 1)
        entries.push(time)
        axles.push(rear)
      })
      // Sample at 72 m/s so one low-rate frame can straddle both axles.
      const p = rolling(bridge - 12, 72)
      for (let i = 0; i < fps / 2; i++) {
        p.distance = bridge - 12 + 72 * i / fps
        tyre.update(p, false, 1 / fps, i / fps)
      }
      assert.deepEqual(axles, [false, true, false, true], car.id)
      const metres = (a: number, b: number) => (entries[b] - entries[a]) * 72
      assert.ok(Math.abs(metres(0, 2) - 8) < 1e-8)
      assert.ok(Math.abs(metres(1, 3) - 8) < 1e-8)
      if (car.id === 'motorbike') assert.ok(Math.abs(metres(0, 1) - 1.47) < 1e-8)
      else if (car.id === 'lundi') assert.ok(Math.abs(metres(0, 1) - 2.20) < 1e-8)
      else if (car.id === 'toggi') assert.ok(Math.abs(metres(0, 1) - 2.51) < 1e-8)
      else if (car.id === 'rover') assert.ok(Math.abs(metres(0, 1) - 88 * .0254) < 1e-8)
      else assert.ok(metres(0, 1) > 2.3 && metres(0, 1) < 3)
      if (car.id === 'cx30') assert.ok(Math.abs(metres(0, 1) - 2.66) < 1e-8)
      if (car.id === 'massey-super') assert.ok(Math.abs(metres(0, 1) - 2.87) < 1e-8)
    }
  }
})

test('the grit follows speed, shoulder and slide, then falls away axle by axle', () => {
  const tyre = new DescentTyres(cars[0], () => {})
  const p = rolling(42, 0)
  const gain = (slide = false) => {
    tyre.update(p, slide, 1 / 60, 0)
    return tyre.gain
  }
  assert.equal(gain(), 0)
  p.speed = 12
  const slow = gain(), pitch = tyre.rate
  p.speed = 38
  const normal = gain()
  assert.ok(normal > slow && tyre.rate > pitch)
  assert.equal(tyre.pan, 0)
  p.brake = true
  assert.ok(gain() > normal)
  p.brake = false
  assert.ok(gain(true) > normal)
  p.sideSpeed = -4
  assert.ok(gain() > normal)
  p.sideSpeed = 0
  p.lateral = p.limit
  assert.ok(gain() > normal && tyre.pan > 0)
  p.lateral = -p.limit
  assert.ok(gain() > normal && tyre.pan < 0)
  p.lateral = 0
  for (const [offset, factor] of [[-6, 1], [-4, .5], [0, 0], [4, .5], [6, 1]]) {
    p.distance = bridge + offset
    assert.equal(gain(), normal * factor)
  }
})

test('stopped, skipped and recovered positions make no spurious deck hits', () => {
  let count = 0
  const tyre = new DescentTyres(cars[0], () => count++)
  tyre.update(rolling(bridge - 50), false, 1 / 60, 0)
  tyre.update(rolling(bridge + 30), false, 1 / 60, .02)
  tyre.update(rolling(bridge - 8), false, 1 / 60, .04)
  tyre.update(rolling(bridge + 8), false, .52, .56)
  tyre.update(rolling(bridge - 5.31), false, 0, .57)
  tyre.update(rolling(bridge - 5.29, 0), false, .016, .58)
  assert.equal(count, 0)
  tyre.update(rolling(bridge - 3, 12), false, 0, .6)
  tyre.update(rolling(bridge - 2.60, 12), false, 1 / 30, .63)
  tyre.update(rolling(bridge - 2.60, 12), false, 1 / 30, .66)
  assert.equal(count, 1)
})

test('gravel circuits use the full 1.05 m shoulder, with no deck on a later lap', () => {
  assert.deepEqual(tracks.filter(t => !onGravel(t)).map(t => t.id), ['airport'])
  assert.ok(onGravel(road624))
  for (const track of tracks.filter(onGravel)) for (const car of [cars[0],cars.at(-1)!]) {
    const tyre = new DescentTyres(car, () => assert.fail(track.id + ' false bridge hit'), false)
    const {player} = new Race(track,car,makeTune(car),false,'rookie',1)
    player.speed = 54
    player.lateral = 0
    for (let i = -16; i <= 16; ++i) {
      player.distance = bridge + i * .5
      tyre.update(player,false,1/60,i/60)
      assert.equal(tyre.deck,0)
      assert.equal(tyre.gain,.27)
    }
    for (const sign of [-1,1]) {
      player.lateral = sign * (player.limit - 1.05 / 2)
      tyre.update(player,false,1/60,1)
      assert.ok(Math.abs(tyre.pan - sign * .27) < 1e-9)
      assert.ok(Math.abs(tyre.gain - .375) < 1e-9)
    }
  }
})

test('Free Roam passes wheel travel without claiming a position along Road 624', () => {
  const audio = new Soundtrack()
  const updates:[string,number][] = []
  audio.update = (_dt, race, onCourse) => {
    assert.equal(onCourse,false)
    assert.equal(race.track.id,'road-624')
    updates.push([race.player.car.id,race.gear])
  }
  for (const id of ['cx30','massey'] as const) {
    const car = cars.find(car=>car.id===id)!
    const motor = fieldMotor(audio,road624,car,makeTune(car))
    motor(1/60,24,.8,false,0,false)
  }
  assert.deepEqual(updates,[['cx30',2],['massey',2]])
})

test('Free Roam keeps revs responsive through sixth gear and nitro on every garage build', () => {
  for (const car of cars) {
    const tune=makeTune(car)
    const spec=performance(tune)
    const top=car.topSpeed/3.6*spec.top
    const limit=top*spec.boost.top
    const audio=new Soundtrack()
    let gear=0, rpm=0
    audio.update=(_dt,race)=>{gear=race.gear;rpm=race.rpm}
    const motor=fieldMotor(audio,road624,car,tune)
    function settle(speed:number) {
      for(let i=0;i<90;i++) motor(1/60,speed,speed?1:0,false,0,speed>top)
      return rpm
    }
    settle(120/3.6)
    assert.ok(gear<6,car.id)
    const cruise=settle(.82*limit)
    assert.equal(gear,6,car.id)
    const flatOut=settle(top)
    assert.ok(cruise<flatOut && flatOut<settle(limit),car.id)
    assert.ok(Math.abs(rpm-redline)<1,car.id)
    settle(0)
    assert.equal(gear,1,car.id)
    assert.ok(Math.abs(rpm-idle)<1,car.id)
  }
})

test('recorded circuit telemetry may omit lateral velocity and bounds', () => {
  const tyre = new DescentTyres(cars[0], () => assert.fail(), false)
  tyre.update({distance:0,speed:54,lateral:2,brake:false},false,1/60,0)
  assert.equal(tyre.gain,.27)
  assert.equal(tyre.pan,0)
  assert.ok(Number.isFinite(tyre.rate))
})

test('synthesized gravel is finite, continuous in short windows and distinct on each side', () => {
  const rate = 48000
  let seed = 624
  const noise = Float32Array.from({length: 2 * rate}, () =>
    ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2147483648) - 1)
  const l = new Float32Array(noise.length), r = new Float32Array(noise.length)
  gravelStrip(l, noise, rate, 0)
  gravelStrip(r, noise, rate, rate)
  for (const side of [l, r]) {
    for (let start = 0; start < side.length; start += rate / 20) {
      let energy = 0
      for (let i = start; i < start + rate / 20; i++) {
        assert.ok(Math.abs(side[i]) < 1)
        energy += side[i] ** 2
      }
      assert.ok(energy > .1)
    }
  }
  assert.notDeepEqual(l, r)
})

test('an arena warms its entire roster and reuses the prepared motor on the first frame', () => {
  const audio = new Soundtrack(), ride = cars[0], rivals = cars.slice(1, 9)
  let primed:Race|undefined, played:Race|undefined
  audio.prepareDrive = (track, car, others) => {
    assert.equal(track, road624)
    assert.equal(car, ride)
    assert.equal(others, rivals)
  }
  audio.primeField = (race, count) => {
    assert.equal(count, rivals.length)
    primed = race
  }
  audio.update = (_dt, race) => { played = race }
  const motor = fieldMotor(audio, road624, ride, makeTune(ride))
  motor.prepare(rivals)
  assert.ok(primed)
  assert.equal(played, undefined)
  motor(1/60, 3, .75, false, 0, false)
  assert.equal(played, primed)
})
