import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { heapOf } from '../src/herd-mind'
import { IdleHands } from '../src/mission-hands'
import { begin } from '../src/missions/dilkar/play'
import { file, type Gate } from '../src/missions/dilkar/gate'
import { road624 } from '../src/road-624'
import type { FieldContext } from '../src/field'
import type { MissionField } from '../src/missions/mission'
import type { Drive } from '../src/types'

const drive = (more: Partial<Drive> = {}): Drive => ({ steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false, item: false, itemHold: false, reset: false, ...more }) as Drive
const step = 1 / 30
function visit() {
  const ends: { summary: string; score?: number }[] = [], heard: { cue: string; t: number }[] = [], clock = { t: 0 }
  const ctx = { root: new T.Group(), hud: undefined, track: road624, light: 'day', winter: false, ground: () => 40, draw() {}, end: (summary: string, score?: number) => ends.push({ summary, score }), sceneCue: (cue: string) => { heard.push({ cue, t: clock.t }) } } as unknown as FieldContext
  const mission = begin(ctx, false) as MissionField & { gate: Gate }
  return { mission, ends, heard, clock, run(input: Drive) { clock.t += step; mission.update(step, input) } }
}
const bleats = (heard: { cue: string }[]) => heard.filter(h => h.cue === 'bleat').length

for (const [name, hands] of [['the pedal alone', () => { const down = drive({ throttle: 1 }); return () => down }], ['no key at all', () => { const idle = new IdleHands(), none = drive(); return () => idle.press(none, step) }]] as const) test('twelve sheep in two pens under a minute and a half: ' + name, () => {
  const { mission, ends, heard, clock, run } = visit(), hand = hands()
  while (!ends.length && clock.t < 200) run(hand())
  console.log(name, clock.t.toFixed(0), 's')
  assert.equal(ends.length, 1)
  assert.ok(clock.t < 84, 'with the opening of five seconds and a half it takes ' + clock.t)
  assert.equal(ends[0].score, 12)
  const { sheep } = mission.gate.flock
  assert.deepEqual([0, 1].map(heap => sheep.filter(s => s.kept === heap && heapOf(s.coat) === heap).length), [6, 6])
  assert.equal(bleats(heard), 12, 'one word each')
  // No sound comes back on a beat.
  const at = heard.filter(h => h.cue === 'bleat').map(h => h.t), gaps = at.slice(1).map((t, i) => t - at[i])
  for (let i = 2; i < gaps.length; i++) assert.ok(Math.max(...gaps.slice(i - 2, i + 1)) - Math.min(...gaps.slice(i - 2, i + 1)) > .08, 'an even beat at ' + i + ': ' + gaps.map(g => g.toFixed(2)))
  mission.dispose()
})

test('the first one waits as long as the gate stands wrong, and goes as soon as it stands right', () => {
  const { mission: { gate }, heard, run } = visit(), left = drive({ steer: -1 }), right = drive({ steer: 1 }), none = drive()
  for (let i = 0; i < 90; i++) run(right)
  assert.ok(gate.waits)
  assert.equal(gate.through, 0)
  assert.equal(bleats(heard), 0)
  run(left)
  for (let i = 0; i < 24; i++) run(none)
  assert.equal(gate.through, 1)
  assert.equal(bleats(heard), 1)
  // The second is dark: it stands before the open white pen and does not go in.
  for (let i = 0; i < 150; i++) run(none)
  assert.ok(gate.waits)
  assert.equal(gate.through, 1)
  const [white, dark] = gate.flock.sheep
  assert.ok(white.x > -30 + 3, 'white to the east, which is the left of the picture')
  run(right)
  for (let i = 0; i < 180; i++) run(none)
  assert.ok(dark.x < -30 - 3)
  assert.equal(gate.through, 2)
})

test('they stand in one file and never in each other', () => {
  const { mission: { gate }, run } = visit(), gas = drive({ throttle: 1 })
  let least = 9
  while (gate.through < file.length) {
    run(gas)
    const { sheep } = gate.flock
    for (let i = gate.through; i < file.length; i++) for (let j = i + 1; j < file.length; j++) least = Math.min(least, Math.hypot(sheep[i].x - sheep[j].x, sheep[i].z - sheep[j].z))
  }
  assert.ok(least > 1.1, 'they came within ' + least)
})
