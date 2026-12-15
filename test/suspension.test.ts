import assert from 'node:assert/strict'
import test from 'node:test'
import { Suspension } from '../src/suspension'

const rates = [30, 60, 90, 120, 144, 165, 240]

function pose(s: Suspension) {
  return [s.roll, s.pitch, s.heave]
}

test('weight shifts on launch, turn, boost and brake, then settles with the brake held', () => {
  for (const tractor of [false, true]) {
    const s = new Suspension(tractor)
    s.update(0, 0, 0, false, false)
    for (let i = 1; i <= 240; i++) s.update(1 / 120, i / 12, 0, false, false)
    assert.ok(s.pitch > .01 && s.roll === 0)
    const launch = s.pitch
    for (let i = 0; i < 120; i++) s.update(1 / 120, 20, 0, false, false)
    assert.ok(Math.abs(s.pitch) < .00001)
    for (let i = 0; i < 60; i++) s.update(1 / 120, 20, 0, false, true)
    assert.ok(s.pitch > .85 * launch)
    for (let i = 1; i <= 60; i++) s.update(1 / 120, 20 - i / 8, 1, true, false)
    assert.ok(s.roll > .01 && s.pitch < -.008)
    for (let i = 61; i <= 160; i++) s.update(1 / 120, 20 - i / 8, 1, true, false)
    for (let i = 0; i < 240; i++) s.update(1 / 120, 0, 1, true, false)
    assert.ok(pose(s).every(value => Math.abs(value) < 1e-8))
  }
})

test('the spring responds smoothly to a steering step at 30–240 Hz with 120 Hz speed samples', () => {
  for (const tractor of [false, true]) {
    function run(hz: number) {
      const s = new Suspension(tractor)
      s.update(0, 25, 0, false, false)
      const samples: number[] = []
      for (let i = 1; i <= 2 * hz; i++) {
        const ticks = Math.floor(i * 120 / hz)
        const speed = 25 + (ticks <= 120 ? 10 * ticks : 1200 - 15 * (ticks - 120)) / 120
        s.update(1 / hz, speed, i <= hz ? 1 : -1, i > hz, false)
        if (i === 1) assert.ok(s.roll > 0 && s.roll < .005)
        if ((i * 3) % hz === 0) samples.push(...pose(s))
      }
      return samples
    }
    const baseline = run(120)
    for (const hz of rates) {
      const actual = run(hz)
      assert.equal(actual.length, baseline.length)
      actual.forEach((value, i) => assert.ok(Math.abs(value - baseline[i]) < .0004, hz + ' Hz at ' + i))
    }
  }
})

test('a collision stays within wheel travel and a grid reset clears all spring momentum', () => {
  for (const tractor of [false, true]) for (const hz of rates) {
    const s = new Suspension(tractor)
    s.update(0, 70, 0, false, false)
    for (let i = 0; i < 2 * hz; i++) {
      const crash = i >= hz
      s.update(1 / hz, crash ? 12 : 70, crash ? -1 : 1, crash, !crash)
      const travel = tractor
        ? 1.27 * Math.abs(s.roll) + 1.18 * Math.abs(s.pitch)
        : .95 * Math.abs(s.roll) + 1.41 * Math.abs(s.pitch)
      assert.ok(travel - s.heave < (tractor ? .044 : .024))
      assert.ok(Math.abs(s.roll) < (tractor ? .045 : .043))
      assert.ok(Math.abs(s.pitch) < (tractor ? .037 : .027))
    }
    s.update(0, 0, 0, false, true)
    assert.deepEqual(pose(s), [0, 0, 0])
    s.update(1 / hz, 0, 0, false, false)
    assert.deepEqual(pose(s), [0, 0, 0])
  }
})
