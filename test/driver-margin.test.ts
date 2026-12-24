import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { splitRivals } from '../src/cup'
import type { DriverId } from '../src/driver-roster'
import { localGridSize, Race } from '../src/race'
import { racingTracks } from '../src/tracks'
import type { Drive } from '../src/types'
import { onTodaysDeck } from './item-roster'

// The owner's rule: Aron Máni is the strongest driver on paper, but a C-tier
// driver beats him by driving better. The whole S-to-C stat edge on a clean
// Brekka lap is about 14 ms; one boost strip on that lap is worth 42–256 ms,
// running wide at the last strip about 420 ms, the centre line about 390 ms.
const dt = 1 / 120
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const brekka = racingTracks.find(t => t.id === 'brekka')!
const cx30 = cars.find(c => c.id === 'cx30')!
type Plan = { wideAtLastStrip?: boolean, centreLine?: boolean }
// One isolated lap: the pass-and-play form (turn 1) has no rivals and no prize crates.
function expertLap(driver: DriverId | undefined, plan: Plan = {}) {
  const race = new Race(brekka, cx30, makeTune(cx30), false, 'pro', 1, false, undefined, undefined, false, undefined, driver)
  const p = race.player, track = race.track
  const lastPad = Math.max(...race.items.gates.filter(g => g.kind === 'pad').map(g => g.distance))
  const turn = cx30.grip * race.spec.grip * 30
  let strips = 0, onPad = 0
  for (let i = 0; i < 120 * 300 && p.finished === null; i++) {
    const bend = track.at(p.distance + p.speed * .18).curvature
    const apex = plan.centreLine ? 0 : clamp(bend * 170, -1.7, 1.7)
    let limit = Infinity
    for (let a = 0; a < 140; a += 7)
      limit = Math.min(limit, Math.sqrt(turn / .89 / Math.abs(track.at(p.distance + a + 3).curvature) + 26 * a))
    const braking = p.speed > limit
    let aim = !plan.centreLine && !braking && limit > p.speed + 2 ? race.items.line(0, p.distance, p.lateral, apex) : apex
    if (plan.wideAtLastStrip && p.distance > lastPad - 140 && p.distance < lastPad + 35) aim = 5.8
    const steer = .89 * bend * p.speed ** 2 / turn + .2 * (aim - p.lateral) - .115 * p.sideSpeed
    race.step(dt, { steer: clamp(steer, -1, 1), throttle: Number(!braking), brake: Number(braking), clutch: 0,
      handbrake: false, boost: p.speed > 15 && limit > p.speed + 5, shiftUp: false, shiftDown: false, reset: false })
    if (race.items.player.pad > 0 && !onPad) strips++
    onPad = race.items.player.pad
  }
  assert.notEqual(p.finished, null)
  return { time: p.finished!, strips }
}

const cTier = ['halli', 'siggi', 'sigurvins', 'kristjan'] as const
const aron = expertLap('aron')
const halli = expertLap('halli')

test('Aron drives exactly the stock car: his lap equals a lap with no driver', () => {
  assert.equal(aron.time, expertLap(undefined).time)
  assert.equal(aron.strips, expertLap(undefined).strips)
})

test('the whole S-to-C edge on a clean lap is a few milliseconds', () => {
  for (const id of cTier) {
    const lap = expertLap(id)
    // The sheet is live, and small: a few milliseconds over a 52 s lap.
    assert.notEqual(lap.time, aron.time, id)
    assert.ok(Math.abs(lap.time - aron.time) < .04, id + ' ' + (lap.time - aron.time))
    assert.equal(lap.strips, aron.strips, id)
  }
})

test('one boost strip beats the whole sheet: Aron runs wide at the last strip and Halli (C) wins', () => {
  const wide = expertLap('aron', { wideAtLastStrip: true })
  assert.equal(wide.strips, halli.strips - 1)
  assert.ok(halli.time < wide.time, 'Halli ' + halli.time + ' Aron ' + wide.time)
})

test('a cleaner line beats the whole sheet: Aron drives the centre line and Halli (C) wins', () => {
  const centre = expertLap('aron', { centreLine: true })
  assert.ok(halli.time < centre.time, 'Halli ' + halli.time + ' Aron ' + centre.time)
})

test('the sheet edge is under a quarter of what one missed strip costs', () => {
  const wide = expertLap('aron', { wideAtLastStrip: true })
  const strip = wide.time - aron.time
  assert.ok(strip > 0)
  assert.ok(Math.abs(halli.time - aron.time) < .25 * strip, (halli.time - aron.time) + ' vs ' + strip)
})

// An ordinary split-screen race with ten AI rivals and today's live items.
// Aron takes the CX-30 host seat, which is the better seat on Brekka, so the
// C driver's only edge is the one better decision. The weapon deck's own
// fairness across the field is I12's to tune (as for race-grid's opening).
if (process.env.SANDUR_RACE_SWEEP === '1') {
  const legacy01 = cars.find(c => c.id === 'legacy01')!
  function commandFor(r: Race, wide: boolean): Drive {
    const p = r.player, t = r.track
    const bend = t.at(p.distance + p.speed * .18).curvature
    const turn = p.car.grip * r.spec.grip * 30
    const apex = clamp(bend * 170, -1.7, 1.7)
    let limit = Infinity
    for (let a = 0; a < 140; a += 7) {
      const curve = Math.abs(t.at(p.distance + a + 3).curvature)
      limit = Math.min(limit, Math.sqrt(turn / .89 / curve + 26 * a))
    }
    const brake = p.speed > limit
    let aim = !brake && limit > p.speed + 2 ? r.items.line(0, p.distance, p.lateral, apex) : apex
    const left = t.length * t.laps - p.distance
    if (wide && left < 340 && left > 165) aim = 5.8
    const steer = .89 * bend * p.speed ** 2 / turn + .2 * (aim - p.lateral) - .115 * p.sideSpeed
    return { steer: clamp(steer, -1, 1), brake: +brake, throttle: +!brake, boost: p.speed > 15 && limit > p.speed + 5,
      // A press is an edge: let go between two items.
      item: !!r.items.player.held && !r.items.player.rolling && Math.round(r.time * 120) % 2 === 0, handbrake: false, clutch: 0, reset: false, shiftUp: false, shiftDown: false }
  }
  function duel(partner: DriverId, aronWide: boolean, seed: number) {
    const a = new Race(brekka, cx30, makeTune(cx30), false, 'rookie', 0, false, splitRivals(cx30, legacy01, brekka),
      undefined, false, localGridSize, 'aron')
    a.items.setSeed(seed)
    a.seedGrid(seed)
    const b = a.addLocalDriver(makeTune(legacy01), partner)
    let padsA = 0, padsB = 0
    for (let i = 0; i < 400 * 120 && (a.player.finished === null || b.player.finished === null); i++) {
      const pa = a.items.player.pad, pb = b.items.player.pad
      a.step(dt, commandFor(a, aronWide), commandFor(b, false))
      if (!pa && a.items.player.pad > 0) padsA++
      if (!pb && b.items.player.pad > 0) padsB++
    }
    assert.notEqual(a.player.finished, null)
    assert.notEqual(b.player.finished, null)
    return { aron: a.player.finished!, partner: b.player.finished!, aronPos: a.position, partnerPos: b.position, padsA, padsB }
  }
  // A blow is a flight now, so one race of one grid says little: the winner of a
  // single pair hangs on who met whose bale. The one decision still shows in
  // every pair, and over twenty-four of them it decides who wins.
  test('split races: a C driver beats Aron when he runs wide at the last strip, and Aron holds his own when he drives clean', () => onTodaysDeck(() => {
    const pairs = [2, 3, 4, 5, 6, 7].flatMap(seed => cTier.map(id => {
      const wide = duel(id, true, seed), clean = duel(id, false, seed)
      const cost = (wide.aron - wide.partner) - (clean.aron - clean.partner)
      assert.ok(cost > .05, seed + ' ' + id + ': running wide cost ' + cost.toFixed(3) + ' s')
      return { cost, lost: wide.partner < wide.aron, won: clean.aron < clean.partner }
    }))
    const share = (f: (p: typeof pairs[number]) => boolean) => pairs.filter(f).length / pairs.length
    assert.ok(pairs.reduce((sum, p) => sum + p.cost, 0) / pairs.length > .2)
    assert.ok(share(p => p.lost) >= .6, 'he lost ' + share(p => p.lost) + ' of the races he ran wide in')
    assert.ok(share(p => p.won) >= .4, 'he won ' + share(p => p.won) + ' of the races he drove clean')
  }))
}
