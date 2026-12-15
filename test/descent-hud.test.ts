import assert from 'node:assert/strict'
import test from 'node:test'
import { bridge, descentLength } from '../src/descent'
import { distanceToFinish, planDescent } from '../src/descent-hud'
import { road624 } from '../src/road-624'
import { cars } from '../src/cars'
import { kits } from '../src/race'

const guide = planDescent(road624, cars[0].grip)

test('Road 624 map and pace notes are bounded by the two distinct timing lines', () => {
  let first = Infinity, last = -Infinity
  const mapped = planDescent({...road624, at(d, out) {
    first = Math.min(first,d)
    last = Math.max(last,d)
    return road624.at(d,out)
  }}, 1)
  assert.equal(first, 0)
  assert.equal(last, descentLength)
  assert.match(mapped.path, /^M[-.\d]+ [-.\d]+L/)
  assert.ok(mapped.path.endsWith('L' + mapped.finish))
  assert.ok(!mapped.path.includes('Z'))
  assert.ok(!mapped.path.includes('NaN'))
  assert.notEqual(mapped.path.slice(1).split('L')[0], mapped.finish)
  assert.equal(mapped.upcoming(0,0), undefined)
  assert.equal(mapped.upcoming(descentLength - 150,60)?.kind, 'finish')
  for (const distance of [descentLength, descentLength + 50]) {
    assert.equal(mapped.upcoming(distance,90), undefined)
    assert.equal(mapped.needsBrake(distance,90), false)
  }
})

test('both switchback pairs preserve the order, side and tightest apex', () => {
  const turns = guide.notes.filter(n => n.kind === 'hairpin')
  assert.deepEqual(turns.map(n => n.sign), [1,-1,1,-1])
  for (const [i,d] of [1416,1590,3601,3867].entries()) {
    assert.equal(guide.upcoming(d,25), turns[i])
    assert.equal(guide.upcoming(turns[i].start - 70,27), turns[i])
    assert.ok(Number.isFinite(turns[i].speed) && turns[i].speed > 0)
  }
  assert.equal(turns[3].speed, Math.min(...turns.map(t => t.speed)))
})

test('anticipation expands with speed, persists under braking and varies with grip', () => {
  const fast = guide.upcoming(1150,70)
  assert.equal(fast?.kind, 'hairpin')
  assert.equal(guide.upcoming(1150,18), undefined)
  assert.equal(guide.upcoming(1150,18,fast), fast)
  assert.equal(guide.upcoming(1500,25,fast)?.sign, -1)
  assert.ok(guide.needsBrake(3790,55))
  assert.ok(!guide.needsBrake(3790,18))
  const apex = (grip: number) => planDescent(road624,cars[0].grip * grip).upcoming(3850,18)!.speed
  assert.ok(apex(kits.rally.grip) > apex(kits.turbo.grip))
})

test('Áin bridge warning stays on the crossing and hands off to the sharp right', () => {
  const deck = guide.upcoming(bridge-165,32)
  assert.equal(deck?.kind,'bridge')
  assert.equal(guide.upcoming(bridge,38),deck)
  assert.equal(guide.upcoming(bridge+3,38),deck)
  assert.ok(guide.needsBrake(bridge-35,62))
  assert.ok(!guide.needsBrake(bridge-35,27))
  const exit = guide.upcoming(bridge+5,38,deck)
  assert.equal(exit?.kind,'turn')
  assert.equal(exit?.sign,1)
  assert.ok(exit!.speed < deck!.speed)
})

test('remaining distance is legible down to the final metre and clamps through the runout', () => {
  assert.equal(distanceToFinish(descentLength),'8.75 km')
  assert.equal(distanceToFinish(1480),'1.48 km')
  assert.equal(distanceToFinish(990),'990 m')
  assert.equal(distanceToFinish(.09),'1 m')
  assert.equal(distanceToFinish(-12),'0 m')
})

test('the 624 lower hairpin allows braking distance plus a full second to react', () => {
  const speed = 172/3.6
  const note = guide.upcoming(3710, speed)!
  assert.equal(note.kind, 'hairpin')
  assert.equal(note.start, 3834)
  const distance = (speed**2 - note.speed**2) / (2*10) + speed
  const apex = 3866
  assert.equal(guide.needsBrake(3698, speed), false)
  for (let d = Math.floor(apex - distance); d <= apex; d++) {
    assert.ok(guide.needsBrake(d, speed), 'no warning at ' + d)
    assert.ok(!guide.needsBrake(d, 65/3.6), 'unnecessary warning at ' + d)
  }
  assert.ok(!guide.needsBrake(3715, 120/3.6))
  assert.ok(guide.needsBrake(3715, speed))
})
