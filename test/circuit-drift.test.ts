import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { CircuitDrift, driftOnHold, driftWindow, turboSeconds } from '../src/circuit-drift'
import { Race } from '../src/race'
import { tracks } from '../src/tracks'
import type { Drive, Track } from '../src/types'

const dt = 1 / 120
const gas: Drive = {
  throttle: 1, steer: 0, brake: 0, clutch: 0, handbrake: false, boost: false,
  reset: false, shiftUp: false, shiftDown: false,
}
const slide = { ...gas, steer: .5, handbrake: true }
const cx30 = cars.find(c => c.id === 'cx30')!

// Isolate one bend and its exit, with no rivals or obstacles in the turn.
function driving(curve = 1 / 72, assisted = false, speed = 40, car = cx30, start = 0) {
  const track: Track = {
    ...tracks[0], length: 2000, width: 15, laps: 1,
    at: d => ({
      position: new Vector3(0, 0, -d), forward: new Vector3(0, 0, -1),
      right: new Vector3(1, 0, 0), curvature: d >= start && d < 120 ? curve : 0,
    }),
  }
  const race = new Race(track, car, makeTune(car), false, 'rookie', 1, assisted)
  race.countdown = 0
  race.gear = speed > 35 ? 5 : 4
  Object.assign(race.player, { distance: 10, lateral: 0, speed })
  return race
}

function hold(race: Race, seconds: number, input: Drive) {
  for (let i = 0; i < Math.round(seconds / dt); i++) race.step(dt, input)
}

test('digital steering responds in a tap, continues across the lane and unwinds on release', () => {
  for (const side of [-1, 1]) {
    const race = driving(0, false, 25)
    const active = { ...gas, steer: side }
    const p = race.player
    hold(race, .2, active)
    assert.ok(side * p.steer > .9 && side * p.sideSpeed > 3 && side * p.yaw > .1)
    hold(race, .3, active)
    assert.ok(side * p.lateral > 1.5 && side * p.sideSpeed > 6)
    hold(race, .15, gas)
    assert.ok(Math.abs(p.steer) < .05 && side * p.sideSpeed > 0)
    hold(race, .4, { ...gas, steer: -side })
    assert.ok(side * p.sideSpeed < -3)
    assert.equal(race.impact, 0)
  }
})

test('the hop has one apex per press, accepts late lock and lets countersteer open the arc', () => {
  const race = driving()
  hold(race, .13, { ...slide, steer: 0 })
  assert.ok(race.hop > .99)
  assert.equal(race.driftCharge, 0)
  hold(race, .2, slide)
  assert.equal(race.hop, 0)
  assert.ok(race.drifting)
  const charge = race.driftCharge
  hold(race, .12, { ...slide, steer: -1 })
  assert.ok(race.player.steer < 0 && race.drifting)
  assert.ok(race.driftCharge >= charge)
  assert.equal(race.hop, 0)
  race.step(dt, gas)
  assert.equal(race.miniTurbo, 0)
  race.step(dt, slide)
  assert.ok(race.hop > 0)
})

test('pressing drift before the corner still commits to steering after the hop has landed', () => {
  const race = driving(1 / 72, false, 40, cx30, 28)
  hold(race, .4, { ...slide, steer: 0 })
  assert.equal(race.hop, 0)
  assert.equal(race.driftCharge, 0)
  hold(race, .25, slide)
  assert.equal(race.hop, 0)
  assert.ok(race.drifting)
  assert.ok(race.driftCharge > .05)
})

test('a clean arc pays three distinct bursts on release, without draining bottled nitro', () => {
  for (const [tier, duration] of [[1, .65], [2, 1.25], [3, 2]]) {
    const race = driving()
    hold(race, duration, slide)
    assert.equal(race.driftTier, tier)
    assert.equal(race.miniTurbo, 0)
    assert.equal(race.impact, 0)
    const before = race.player.speed
    race.nitro = .7
    race.player.distance = 125
    race.step(dt, { ...gas, boost: true })
    assert.equal(race.driftCharge, 0)
    assert.equal(race.driftTier, 0)
    assert.equal(race.miniTurboTier, tier)
    assert.equal(race.miniTurbo, turboSeconds[tier])
    assert.ok(race.player.boost)
    hold(race, .35, gas)
    assert.ok(race.player.speed > before + 2)
    assert.equal(race.nitro, .7)
    hold(race, turboSeconds[tier] - .33, gas)
    assert.equal(race.miniTurbo, 0)
    assert.equal(race.miniTurboTier, 0)
    assert.equal(race.player.boost, false)
  }
})

test('banking tier two wins a short exit, holding tier three catches it on the long straight', () => {
  function exit(tier: number) {
    const race = driving()
    const p = race.player
    while (race.driftTier < tier && race.time < 3) race.step(dt, { ...slide, steer: .36 })
    assert.equal(race.driftTier, tier)
    let split = 0
    while (p.distance < 240 && race.time < 8) {
      // Aim back toward the centre on release. Both runs use the same
      // input rule and must keep their tyres entirely on the road.
      const corner = p.distance < 119 ? .89 * p.speed ** 2 / (72 * 30) : 0
      const steer = Math.max(-1, Math.min(1, corner - .17 * p.lateral - .12 * p.sideSpeed))
      race.step(dt, { ...gas, steer })
      if (!split && p.distance >= 175) split = race.time
      assert.equal(race.grass, 0)
    }
    assert.ok(split > 0 && p.distance >= 240)
    return { split, finish: race.time }
  }
  const early = exit(2), full = exit(3)
  assert.ok(early.split < full.split)
  assert.ok(full.finish < early.finish)
})

test('linked bends pause a spent burst and resume its unused portion without stacking', () => {
  for (const steer of [0, -.25]) {
    const race = driving()
    hold(race, 2, slide)
    race.player.distance = 125
    hold(race, .4, gas)
    const left = race.miniTurbo
    assert.ok(left > 1 && left < turboSeconds[3])
    hold(race, .18, { ...slide, steer })
    assert.equal(race.miniTurbo, 0)
    assert.equal(race.driftTier, 0)
    assert.equal(race.player.boost, false)
    race.step(dt, gas)
    assert.equal(race.miniTurbo, left)
    assert.equal(race.miniTurboTier, 3)
    assert.equal(race.player.boost, true)
    hold(race, .1, gas)
    assert.ok(race.miniTurbo < left)
  }
})

test('no free charge on a straight, at walking pace or from holding the button after a hit', () => {
  const straight = driving(0)
  hold(straight, 1, { ...slide, steer: 0 })
  assert.equal(straight.driftCharge, 0)
  assert.equal(straight.drifting, false)
  const slow = driving(0, false, 3)
  hold(slow, .2, slide)
  assert.equal(slow.hop, 0)
  assert.equal(slow.driftCharge, 0)
  const race = driving()
  hold(race, .65, slide)
  race.items.player.hit = .2
  race.step(dt, slide)
  race.items.player.hit = 0
  hold(race, .35, slide)
  assert.equal(race.driftCharge, 0)
  race.step(dt, gas)
  assert.equal(race.miniTurbo, 0)
})

test('alternating full lock over a 300 m straight cannot farm bursts or outrun clean steering', () => {
  for (const speed of [15, 25, 40, 54]) {
    const clean = driving(0, false, speed)
    while (clean.player.distance < 310 && clean.time < 12) clean.step(dt, gas)
    assert.ok(clean.player.distance >= 310)
    for (const period of [6, 12, 27, 48, 84]) {
      const slalom = driving(0, false, speed)
      for (let tick = 0; slalom.player.distance < 310 && slalom.time < 12; tick++) {
        const steer = Math.floor(tick / period) % 2 ? -1 : 1
        // Cash out as soon as a tier becomes available, then re-arm.
        slalom.step(dt, { ...gas, steer, handbrake: !slalom.driftTier && !slalom.miniTurbo })
        assert.equal(slalom.miniTurbo, 0)
      }
      assert.equal(slalom.driftCharge, 0)
      assert.ok(slalom.time >= clean.time)
    }
  }
})

test('trail braking through a 15 m hairpin pauses charge, then pays a burst on exit', () => {
  const race = driving(1 / 15, false, 13)
  race.gear = 2
  const lock = { ...slide, steer: .38 }
  hold(race, .32, lock)
  const charge = race.driftCharge
  assert.ok(charge > .1 && charge < 1 / 3)
  hold(race, .28, { ...lock, brake: .23, throttle: 0 })
  assert.equal(race.driftCharge, charge)
  hold(race, .72, lock)
  assert.equal(race.driftTier, 1)
  assert.equal(race.impact, 0)
  race.step(dt, gas)
  assert.equal(race.miniTurboTier, 1)
})

test('braking on release, disengaging the clutch, lifting or recovering cannot cash a drift', () => {
  for (const cancel of [{ brake: .6 }, { clutch: 1 }, { throttle: 0 }, { reset: true }]) {
    const race = driving()
    hold(race, .7, slide)
    assert.equal(race.driftTier, 1)
    race.setManual(true)
    race.step(dt, { ...gas, ...cancel })
    assert.equal(race.miniTurbo, 0)
    assert.equal(race.driftCharge, 0)
    assert.equal(race.hop, 0)
  }
})

test('releasing both buttons gives one short chance to catch the earned spark on the gas', () => {
  for (const [tier, seconds] of [[1, .65], [2, 1.25], [3, 2]]) {
    const race = driving()
    hold(race, seconds, slide)
    race.player.distance = 125
    hold(race, .25, { ...gas, throttle: 0 })
    assert.equal(race.driftExit?.stage, 'catch')
    assert.equal(race.driftExit?.tier, tier)
    assert.equal(race.driftTier, 0)
    assert.equal(race.miniTurbo, 0)
    assert.equal(race.player.boost, false)
    race.nitro = .56
    race.step(dt, { ...gas, boost: true })
    assert.equal(race.driftExit, undefined)
    assert.equal(race.miniTurboTier, tier)
    assert.equal(race.miniTurbo, turboSeconds[tier])
    assert.equal(race.nitro, .56)
    assert.equal(race.player.boost, true)
    race.step(dt, gas)
    assert.ok(race.miniTurbo < turboSeconds[tier])
  }
})

test('an expired or interrupted catch never launches later, even after another hop', () => {
  for (const cancel of ['late','brake','clutch','reset','grass','hit','slow','hop','unearned']) {
    const race = driving()
    hold(race, cancel === 'unearned' ? .2 : .7, slide)
    race.player.distance = 125
    const lift = { ...gas, throttle: .2 }
    race.step(dt, lift)
    assert.equal(race.driftReleased, cancel !== 'unearned')
    if (cancel === 'late') hold(race, driftWindow.catch, lift)
    if (cancel === 'grass') race.player.lateral = race.player.limit - .3
    if (cancel === 'hit') race.items.player.hit = .2
    if (cancel === 'slow') race.player.speed = 7
    if (cancel === 'clutch') race.setManual(true)
    race.step(dt, { ...gas, throttle: cancel === 'hop' ? 0 : 1, brake: cancel === 'brake' ? .1 : 0, clutch: cancel === 'clutch' ? 1 : 0,
      reset: cancel === 'reset', handbrake: cancel === 'hop' })
    assert.equal(race.driftReleased, false, cancel)
    assert.equal(race.miniTurbo, 0, cancel)
    race.player.lateral = 0
    hold(race, .1, gas)
    assert.equal(race.miniTurbo, 0, cancel)
  }
})

test('only an assisted manual slide has the longer pedal window', () => {
  for (const assisted of [true, false]) {
    const race = driving(1 / 72, assisted)
    hold(race, .65, slide)
    race.player.distance = 125
    hold(race, .5, { ...gas, throttle: 0 })
    assert.equal(race.driftReleased, assisted)
    if (assisted) assert.ok(race.driftExit!.fill > .2 && race.driftExit!.fill < .3)
    race.step(dt, gas)
    assert.equal(race.miniTurbo, assisted ? turboSeconds[1] : 0)
  }
  const expired = driving(1 / 72, true)
  hold(expired, .65, slide)
  expired.player.distance = 125
  hold(expired, .65, { ...gas, throttle: 0 })
  expired.step(dt, gas)
  assert.equal(expired.driftReleased, false)
  assert.equal(expired.miniTurbo, 0)
})

test('squeezing both shoulder buttons together carries the earned spark into the next hop once', () => {
  const race = driving(1 / 72, true)
  hold(race, .65, slide)
  race.player.distance = 125
  hold(race, .26, { ...gas, throttle: 0 })
  hold(race, .1, { ...gas, handbrake: true })
  assert.equal(race.driftReleased, false)
  assert.equal(race.miniTurbo, 0)
  race.step(dt, gas)
  assert.equal(race.miniTurbo, turboSeconds[1])
  hold(race, .65, gas)
  assert.equal(race.miniTurbo, 0)
})

test('a manual catch waits for corner help and a pad before spending turbo time', () => {
  const race = driving(1 / 72, true, 48)
  hold(race, .65, { ...slide, steer: .65 })
  hold(race, .12, { ...gas, throttle: 0 })
  assert.equal(race.driftExit?.stage, 'catch')
  race.step(dt, gas)
  assert.equal(race.driftExit?.stage, 'banked')
  assert.equal(race.miniTurbo, 0)
  hold(race, .08, gas)
  assert.ok(race.driftExit!.fill < 1 && race.driftExit!.fill > .9)
  race.player.distance = 125
  race.items.player.pad = .5
  hold(race, .35, gas)
  assert.equal(race.driftReleased, false)
  assert.equal(race.player.boost, false)
  assert.equal(race.miniTurbo, turboSeconds[1])
  hold(race, .25, gas)
  assert.ok(race.player.boost && race.miniTurbo < turboSeconds[1])
})

test('the steering-only assist never banks a new boost after the driver lifts', () => {
  const race = driving(1 / 72, true, 34)
  hold(race, .88, { ...gas, steer: .45 })
  assert.equal(race.driftTier, 1)
  hold(race, .21, { ...gas, throttle: 0 })
  assert.equal(race.driftReleased, false)
  race.step(dt, gas)
  assert.equal(race.miniTurbo, 0)
})

test('a glance off tall grass spends some charge, four tenths there exhausts the meter', () => {
  for (const seconds of [.1, .42]) {
    const race = driving()
    hold(race, 2, slide)
    assert.equal(race.driftCharge, 1)
    race.player.lateral = -race.player.limit + .4
    hold(race, seconds, slide)
    assert.ok(race.grass > .35)
    assert.ok(Math.abs(race.driftCharge - Math.max(0, 1 - seconds / .4)) < .001)
    race.player.lateral = 0
    race.step(dt, gas)
    assert.equal(race.miniTurboTier, seconds < .4 ? 2 : 0)
  }
})

test('grass costs speed progressively and cancels a charge before a fence hit', () => {
  const beside = (curve: number, assisted: boolean) => {
    const [centre, verge, grass] = [0, .7, .03].map(room => {
      const race = driving(curve, assisted)
      if (room) race.player.lateral = race.player.limit - room
      hold(race, .3, { ...gas, steer: .5 * Math.sign(curve) })
      return race
    })
    assert.equal(centre.grass, 0)
    assert.ok(verge.grass > 0 && verge.grass < grass.grass)
    assert.ok(grass.grass > .95)
    return [centre, verge, grass].map(race => race.player.speed)
  }
  // With help on any road, and without it on the outside of a bend that throws him there.
  for (const [centre, verge, grass] of [beside(0, true), beside(-1 / 72, true), beside(-1 / 72, false)]) {
    assert.ok(centre > verge + 1)
    assert.ok(verge > grass + 2)
  }
  // Without help the straight costs him a little, and never so much that whoever does not steer crawls along the fence.
  const [centre, verge, grass] = beside(0, false)
  assert.ok(centre > verge && verge > grass && grass > centre - 1)
  const race = driving()
  hold(race, .65, slide)
  race.player.lateral = race.player.limit - .4
  race.step(dt, gas)
  assert.equal(race.impact, 0)
  assert.equal(race.driftCharge, 0)
  assert.equal(race.miniTurbo, 0)
})

test('assisted drivers earn a burst by steering into a turn, never just from holding gas', () => {
  for (const steer of [0, -.45, .45]) {
    const race = driving(1 / 72, true, 34)
    hold(race, .88, { ...gas, steer })
    assert.equal(race.autoDrift, steer > 0)
    assert.equal(race.driftTier, steer > 0 ? 1 : 0)
    assert.equal(race.hop, 0)
    hold(race, .1, gas)
    assert.equal(race.miniTurbo, 0)
    hold(race, .12, gas)
    assert.equal(race.autoDrift, false)
    assert.equal(race.miniTurbo > 0, steer > 0)
    assert.equal(race.player.boost, steer > 0)
  }
})

test('holding drift rewards the same line faster than the one-button steering assist', () => {
  const manual = driving(1 / 72, false, 34)
  const assisted = driving(1 / 72, true, 34)
  hold(manual, .8, slide)
  hold(assisted, .8, { ...slide, handbrake: false })
  assert.ok(assisted.driftCharge > .3)
  assert.ok(assisted.driftCharge <= .8 * manual.driftCharge)
})

test('automatic speed limits defer launch to the exit and lifting cancels a saved boost', () => {
  for (const lift of [true, false]) {
    const race = driving(1 / 72, true, 48)
    hold(race, .9, { ...gas, steer: .65 })
    assert.equal(race.driftTier, 1)
    hold(race, .2, gas)
    assert.ok(race.throttle < .2)
    assert.equal(race.miniTurbo, 0)
    if (lift) race.step(dt, { ...gas, throttle: 0 })
    race.player.distance = 124
    hold(race, .35, gas)
    assert.equal(race.miniTurboTier, lift ? 0 : 1)
    assert.equal(race.player.boost, !lift)
  }
})

test('impact sound metadata distinguishes a left-hand steel rail from a right-hand fence', () => {
  for (const side of [-1, 1]) {
    const race = driving()
    const p = race.player
    Object.assign(p, { distance: 60, lateral: p.limit * side, sideSpeed: 7 * side })
    race.step(dt, gas)
    assert.ok(race.impact > .6)
    assert.equal(race.impactSide, side)
    assert.equal(race.impactKind, side < 0 ? 'steel' : 'fence')
  }
})

test('the motorcycle collision body clears gaps smaller than a car', () => {
  const bike = cars.find(c => c.id === 'motorbike')!
  assert.ok(bike)
  const p = driving(0, false, 25, bike).player
  assert.equal(p.halfWidth, .42)
  assert.equal(p.halfLength, 1.1)
  assert.ok(p.limit > driving(0).player.limit + .5)
})

test('an S-bend carries charge into the other slide without hopping twice or flipping on a correction',()=>{
  const race=driving()
  const drift=new CircuitDrift()
  const run=(curve:number,steer:number,ticks:number)=>{
    for(let i=0;i<ticks;i++)drift.update(race,dt,{...slide,steer},curve,false,1)
  }
  run(1/72,.6,82)
  assert.equal(drift.direction,1)
  assert.equal(race.driftTier,1)
  run(1/72,-.65,24)
  assert.equal(drift.direction,1)
  run(-1/72,-.65,10)
  assert.equal(drift.direction,1)
  run(0,-.65,24)
  const held=race.driftCharge
  run(-1/72,-.65,10)
  assert.equal(drift.direction,1)
  run(-1/72,-.65,35)
  assert.equal(drift.direction,-1)
  assert.equal(race.hop,0)
  assert.ok(race.driftCharge>held)
  assert.equal(race.driftTier,2)
  drift.update(race,dt,gas,0,false,1)
  assert.equal(race.miniTurbo,turboSeconds[2])
})

test('earned slide time survives a pad or item boost and pays out only while accelerating',()=>{
  for(const key of ['pad','turbo'] as const) {
    const race=driving()
    hold(race,.66,slide)
    race.player.distance=130
    race.nitro=.62
    race.items.player[key]=.25
    hold(race,.19,{...gas,boost:true})
    assert.ok(driftOnHold(race))
    assert.equal(race.miniTurbo,turboSeconds[1])
    assert.equal(race.player.boost,false)
    assert.ok(race.nitro>=.62)
    hold(race,.16,gas)
    assert.ok(!driftOnHold(race))
    assert.ok(race.player.boost)
    assert.ok(race.miniTurbo>.41 && race.miniTurbo<.48)
    const left=race.miniTurbo
    race.items.player[key]=.22
    hold(race,.12,gas)
    assert.equal(race.miniTurbo,left)
    hold(race,.15,{...gas,throttle:0})
    assert.equal(race.miniTurbo,0)
    assert.equal(race.miniTurboTier,0)
  }
})

test('only effects on the driver’s own seat delay the charged boost',()=>{
  const seat=driving()
  const grid=new Race(tracks[0],cx30,makeTune(cx30),false,'rookie')
  seat.bindNetworkItems(grid.items,1)
  hold(seat,.65,slide)
  seat.player.distance=130
  grid.items.states[1].pad=.4
  hold(seat,.12,gas)
  assert.equal(seat.miniTurbo,turboSeconds[1])
  assert.equal(seat.player.boost,false)
  grid.items.states[1].pad=0
  grid.items.states[0].pad=.4
  hold(seat,.12,gas)
  assert.ok(seat.player.boost)
  assert.ok(seat.miniTurbo<turboSeconds[1])
})
