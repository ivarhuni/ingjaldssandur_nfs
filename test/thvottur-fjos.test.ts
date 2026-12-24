import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { keepPack, type Species } from '../src/creatures/pack'
import { begin } from '../src/missions/thvottur-fjos/play'
import { words } from '../src/missions/thvottur-fjos/words'
import type { FieldContext } from '../src/field'
import type { MissionField } from '../src/missions/mission'
import type { Drive } from '../src/types'
import type { Machine } from '../src/coat-machine'

for (const name of ['sheep', 'calf'] satisfies Species[]) {
  const file = readFileSync(new URL('../public/animals/' + name + '.beast', import.meta.url))
  keepPack(name, file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
}
const drive = (more: Partial<Drive> = {}): Drive => ({ steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false, item: false, itemHold: false, reset: false, ...more }) as Drive
type Seen = MissionField & { part: number, washed: number, machine: Machine, massey: { coat: { share(): number } } }
function visit(pedals?: () => readonly boolean[]) {
  const root = new T.Group(), ends: { summary: string, score?: number }[] = []
  new T.Scene().add(root)
  const ctx = { root, hud: undefined, light: 'day', winter: false, ground: () => 15.4, draw() {}, end: (summary: string, score?: number) => ends.push({ summary, score }), pedals } as unknown as FieldContext
  return { mission: begin(ctx, false) as unknown as Seen, ends, root }
}
const step = 1 / 30


test('whoever only holds the pedal gets everybody clean in two and a half minutes, and no part goes on for longer than a minute', () => {
  const { mission, ends, root } = visit(), seconds = Array.from({ length: mission.parts! + 1 }, () => 0)
  assert.equal(mission.parts, 4)
  assert.ok(mission.machine.pieces.every(p => p.fit === 1 && p.root.visible), 'the machine stands whole from the first frame')
  let t = 0
  for (; t < 420 && !ends.length; t += step) { mission.update(step, drive({ throttle: 1 })); seconds[mission.part] += step }
  console.log('seconds a part', seconds.map(s => s.toFixed(1)).join(' '), 'washed', ends[0]?.score)
  assert.equal(ends.length, 1)
  assert.ok(t > 120 && t < 172, 'it took ' + t)
  seconds.forEach((s, i) => assert.ok(s < 60, 'part ' + (i + 1) + ' took ' + s))
  assert.ok(mission.massey.coat.share() > .94)
  for (const name of ['Dog', 'Snowman', 'Duck', 'Bell', 'Sock']) assert.equal(root.getObjectByName(name), undefined, name)
  mission.dispose()
})

test('nobody touches anything: after a while everything goes on by itself, slowly, to the very end', () => {
  const { mission, ends } = visit()
  let t = 0
  for (; t < 14; t += step) mission.update(step, drive())
  assert.equal(mission.massey.coat.share(), 0)
  for (; t < 420 && !ends.length; t += step) mission.update(step, drive())
  console.log('without a key', t.toFixed(1))
  assert.equal(ends.length, 1)
  mission.dispose()
})

test('every part can be begun by itself, and the other seat may sleep', () => {
  for (let part = 1; part <= 5; part++) {
    const { mission } = visit()
    mission.skipTo!(part)
    assert.equal(mission.part, part - 1)
    for (let i = 0; i < 60; i++) mission.update(step, drive({ throttle: 1 }))
    mission.dispose()
  }
  const time = (part: number, pedals: () => readonly boolean[]) => {
    const { mission } = visit(pedals)
    mission.skipTo!(part)
    let t = 0
    while (mission.part === part - 1 && t < 120) { mission.update(step, drive({ throttle: 1 })); t += step }
    mission.dispose()
    return t
  }
  const one = time(2, () => [true, false]), two = time(2, () => [true, true])
  console.log('the trailer: the other one asleep', one.toFixed(1), 'both', two.toFixed(1))
  // The mission waits outside the menu. With a sleeping partner the trailer is still too long: 90 s is the aim.
  assert.ok(two < one && one < 125)
})

test('two workers and their water stay where the stage finds them, and give their memory back', () => {
  const { mission, root } = visit(), jet = root.getObjectByName('Water jet') as T.Mesh
  let gone = 0
  jet.geometry.addEventListener('dispose', () => { gone++ })
  mission.update(step, drive({ throttle: 1 }))
  mission.dispose()
  assert.equal(gone, 1)
  assert.ok(root.getObjectByName('Two at work'), 'the stage sweeps what is still there')
})

test('seven lines, nothing on the lens, no animal voice and no sound that climbs', () => {
  assert.deepEqual(Object.keys(words).sort(), ['vf-1', 'vf-calf', 'vf-joi', 'vf-massey', 'vf-ram', 'vf-shake', 'vf-trailer'])
  const play = readFileSync(new URL('../src/missions/thvottur-fjos/play.ts', import.meta.url), 'utf8')
  assert.ok(!/splat|sound\?\.say\(|scared|vf-mad/.test(play))
  for (const [, args] of play.matchAll(/hit\(([^)]*)\)/g)) assert.ok(args.split(',').slice(2).every(a => /^[\s\d.]+$/.test(a)), args)
})
