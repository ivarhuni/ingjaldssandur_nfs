import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { roofSnow } from '../src/grime-log'
import { FinishReplay } from '../src/replay'
import { Race } from '../src/race'
import { makeMarks, marksAt, scorch, scrape, type Scarred } from '../src/scars'
import { racingTracks } from '../src/tracks'

const car = (distance = 100): Scarred & { lateral: number } => ({ distance, lateral: 0 })

test('soot glows for a moment, stays for a while and is gone within a lap', () => {
  const p = car()
  scorch(p,'bazooka','flip',{ distance: 97, lateral: 1 })
  const at = (d: number) => { const m = marksAt(p.scars,d,makeMarks()); return { left: m.blasts[0].w, glow: m.glow.x, z: m.blasts[0].y, x: m.blasts[0].x } }
  assert.equal(at(99).left,0)
  assert.ok(at(100).left === 1 && at(100).glow === 1 && at(100).z === 1 && at(100).x > 0)
  assert.ok(at(200).glow < .1 && at(200).left === 1)
  assert.ok(at(1500).left < .6)
  assert.equal(at(2600).left,0)
  // Back in a replay it is as fresh as it was.
  assert.equal(at(100).glow,1)
})

test('only what burns leaves soot: a wave washes, a bale leaves dust and peat nothing', () => {
  for (const [weapon,dust,wash] of [['mine',0,0],['shockwave',1,0],['balebomb',1,0]] as const) {
    const p = car(); scorch(p,weapon,'spin',{})
    const m = marksAt(p.scars,p.distance,makeMarks())
    assert.deepEqual([m.blasts[0].z,m.wash],[dust,wash],weapon)
    assert.equal(m.glow.x > 0,!dust)
  }
  const wet = car(), peat = car()
  scorch(wet,'wave','wobble',{}); scorch(peat,'gatling','wobble',{})
  assert.equal(marksAt(wet.scars,wet.distance,makeMarks()).wash,1)
  assert.equal(peat.scars,undefined)
})

test('rubbing along a rail is one scrape on that side, however many steps it takes', () => {
  const p = car()
  for (let i = 0; i < 300; i++) { p.distance += .3; scrape(p,-1,.4) }
  assert.equal(p.scars!.length,1)
  const m = marksAt(p.scars,p.distance,makeMarks())
  assert.ok(m.glow.z > .5 && m.glow.w === 0)
  scrape(p,1,.02); scrape(p,0,1)
  assert.equal(p.scars!.length,1)
  for (let i = 0; i < 40; i++) { p.distance += 60; scrape(p,1,.5) }
  assert.ok(p.scars!.length <= 12)
})

test('a new race starts without marks, and the finish replay shows the ones that were there', () => {
  const spec = cars[0], race = new Race(racingTracks.find(t => t.id === 'brekka')!,spec,makeTune(spec),false,'pro')
  assert.equal(race.player.scars,undefined)
  race.player.distance = 500
  scorch(race.player,'homing','spin',{})
  const clip = new FinishReplay()
  race.player.distance = race.track.length * race.track.laps - 60
  race.countdown = 0
  for (let i = 0; i < 4; i++) { race.step(1 / 120,{ throttle: 1, steer: 0, brake: 0, boost: false, clutch: 0, handbrake: false, reset: false, shiftUp: false, shiftDown: false }); clip.record(race) }
  assert.deepEqual(clip.sample(0)!.player.scars,race.player.scars)
})

test('snow slides off a roof by the metre and never comes back', () => {
  let last = 1
  for (let d = -17; d < 700; d += 11) { const s = roofSnow(d,0); assert.ok(s <= last && s >= 0); last = s }
  assert.equal(roofSnow(-17,0),1)
  assert.equal(last,0)
  for (let seat = 1; seat < 12; seat++) assert.ok(roofSnow(-17,seat) >= .55 && roofSnow(-17,seat) <= 1)
})
