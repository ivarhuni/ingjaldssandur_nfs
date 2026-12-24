import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { begin } from '../src/missions/thvottur-hlada/play'
import { words } from '../src/missions/thvottur-hlada/words'
import type { FieldContext } from '../src/field'
import type { MissionField } from '../src/missions/mission'
import type { Drive } from '../src/types'

const drive = (more: Partial<Drive> = {}): Drive => ({ steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false, item: false, itemHold: false, reset: false, ...more }) as Drive
type Seen = MissionField & { part: number, party: number, mural: { coat: { share(part?: number): number } }, slabs: { count: number } }
function visit(pedals?: () => readonly boolean[]) {
  const root = new T.Group(), ends: { summary: string, score?: number }[] = []
  new T.Scene().add(root)
  const ctx = { root, hud: undefined, light: 'day', winter: false, ground: () => 39.4, draw() {}, end: (summary: string, score?: number) => ends.push({ summary, score }), pedals } as unknown as FieldContext
  return { mission: begin(ctx, false) as unknown as Seen, ends, root }
}
const step = 1 / 30

test('whoever only holds the pedal takes the moss off both halves, each in under a minute, and sees the whole picture', () => {
  const { mission, ends } = visit(), seconds = [0, 0, 0]
  assert.equal(mission.parts, 2)
  let t = 0, whole = 0
  for (; t < 300 && !ends.length; t += step) {
    mission.update(step, drive({ throttle: 1 }))
    if (mission.party > 0 && mission.part === 1) whole += step; else seconds[mission.part] += step
  }
  console.log('seconds a half', seconds.map(s => s.toFixed(1)).join(' '), 'the whole picture', whole.toFixed(1), 'cushions', mission.slabs.count, 'washed', ends[0]?.score)
  assert.equal(ends.length, 1)
  for (const s of seconds.slice(0, 2)) assert.ok(s > 25 && s < 60, 'a half took ' + s)
  assert.ok(whole > 5, 'the picture stands still for a while')
  assert.ok(mission.slabs.count > 30, 'it comes off in cushions')
  mission.dispose()
})

test('nobody touches anything: after a while it goes on by itself, slowly, to the very end', () => {
  const { mission, ends } = visit()
  let t = 0
  for (; t < 14; t += step) mission.update(step, drive())
  assert.equal(mission.mural.coat.share(0), 0)
  for (; t < 400 && !ends.length; t += step) mission.update(step, drive())
  console.log('without a key', t.toFixed(1))
  assert.equal(ends.length, 1)
  mission.dispose()
})

test('every part can be begun by itself, he comes back to the half he left, and the other seat may sleep', () => {
  for (let part = 1; part <= 3; part++) {
    const { mission } = visit()
    mission.skipTo!(part)
    assert.equal(mission.part, part - 1)
    assert.equal(mission.reached, [0, 2, 2][part - 1])
    for (let i = 0; i < 30; i++) mission.update(step, drive({ throttle: 1 }))
    mission.dispose()
  }
  const time = (pedals: () => readonly boolean[]) => {
    const { mission } = visit(pedals)
    mission.skipTo!(1)
    let t = 0
    while (!(mission.party > 0) && t < 150) { mission.update(step, drive({ throttle: 1 })); t += step }
    mission.dispose()
    return t
  }
  const one = time(() => [true, false]), two = time(() => [true, true])
  console.log('the first half: the other one asleep', one.toFixed(1), 'both', two.toFixed(1))
  assert.ok(two < one && one < 90)
})

test('three lines, one tool, and no sound that climbs', () => {
  assert.deepEqual(Object.keys(words).sort(), ['wb-barn', 'wb-boy', 'wb-what'])
  const play = readFileSync(new URL('../src/missions/thvottur-hlada/play.ts', import.meta.url), 'utf8')
  assert.ok(!/foamer|wiper/.test(play))
  for (const [, args] of play.matchAll(/hit\(([^)]*)\)/g)) assert.ok(args.split(',').slice(2).every(a => /^[\s\d.]+$/.test(a)), args)
})
