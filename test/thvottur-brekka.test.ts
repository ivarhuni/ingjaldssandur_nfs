import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { clearFarms, deliverFarms, farmShape } from '../src/farm-models'
import { begin } from '../src/missions/thvottur-brekka/play'
import { words } from '../src/missions/thvottur-brekka/words'
import type { FieldContext } from '../src/field'
import type { MissionField } from '../src/missions/mission'
import type { Drive } from '../src/types'

const drive = (more: Partial<Drive> = {}): Drive => ({ steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false, item: false, itemHold: false, reset: false, ...more }) as Drive
function visit(pedals?: () => readonly boolean[]) {
  const file = readFileSync(new URL('../public/farms/brekka.farm', import.meta.url))
  deliverFarms(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
  const world = new T.Scene(), root = new T.Group(), ends: { summary: string, score?: number }[] = []
  world.add(root)
  for (const [name, id, x, y, z, yaw] of [['Farms · brekka', 'brekka', -7.43, 41.52, -18.35, .129], ['Farms · brekka-garage', 'brekka-garage', 17.73, 39.42, -27.73, .230]] as const) {
    const lod = new T.LOD()
    lod.name = name; lod.position.set(x, y, z); lod.rotation.y = yaw
    lod.addLevel(new T.Mesh(farmShape(id, 0)!, new T.MeshStandardMaterial()))
    world.add(lod)
  }
  const ctx = { root, hud: undefined, light: 'day', winter: false, ground: () => 41.2, draw() {}, end: (summary: string, score?: number) => ends.push({ summary, score }), pedals } as unknown as FieldContext
  return { mission: begin(ctx, false) as unknown as MissionField & { part: number, house: { coat: { share(p: number): number } } }, ends, world }
}
const step = 1 / 30, south = 0

const lines = ['wb-1', 'wb-2', 'wb-barn', 'wb-boy', 'wb-hello', 'wb-pane', 'wb-roof', 'wb-what', 'wb-white']

test('whoever only holds the pedal washes all of Brekka and the barn in two and a half minutes, and what comes after the first wall goes quicker than it: the wall is white within forty seconds', () => {
  const { mission, ends, world } = visit(), seconds = Array.from({ length: mission.parts! + 1 }, () => 0)
  assert.equal(world.getObjectByName('Farms · brekka'), undefined, 'the valley\'s own house has stepped aside')
  assert.equal(mission.parts, 5)
  let t = 0, white = 0
  for (; t < 420 && !ends.length; t += step) {
    mission.update(step, drive({ throttle: 1 })); seconds[mission.part] += step
    if (!white && mission.house.coat.share(south) > .94) white = t
  }
  console.log('white after', white.toFixed(1), 'seconds a part', seconds.map(s => s.toFixed(1)).join(' '), 'washed', ends[0]?.score)
  assert.equal(ends.length, 1)
  assert.ok(white > 20 && white < 40, 'the wall took ' + white)
  assert.ok(t > 120 && t < 155, 'it took ' + t)
  seconds.forEach((s, i) => assert.ok(s < 38 && (!i || s < seconds[0]), 'part ' + (i + 1) + ' took ' + s))
  mission.dispose()
  assert.ok(world.getObjectByName('Farms · brekka'), 'and comes back')
  clearFarms()
})

test('nobody touches anything: after a while the game goes on by itself, slowly, to the very end', () => {
  const { mission, ends } = visit()
  let t = 0
  for (; t < 14; t += step) mission.update(step, drive())
  assert.equal(mission.house.coat.share(south), 0)
  for (; t < 420 && !ends.length; t += step) mission.update(step, drive())
  console.log('without a key', t.toFixed(1))
  assert.equal(ends.length, 1)
  mission.dispose()
  clearFarms()
})

test('every part can be begun by itself, and the other seat may sleep', () => {
  for (let part = 1; part <= 6; part++) {
    const { mission } = visit()
    mission.skipTo!(part)
    assert.equal(mission.part, part - 1)
    for (let i = 0; i < 30; i++) mission.update(step, drive({ throttle: 1 }))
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
  const one = time(1, () => [true, false]), two = time(1, () => [true, true])
  console.log('the first wall: the other one asleep', one.toFixed(1), 'both', two.toFixed(1))
  assert.ok(two < one && one < 75)
  clearFarms()
})

test('nine lines, one tool for one key, and no sound that climbs', () => {
  assert.deepEqual(Object.keys(words).sort(), lines)
  const play = readFileSync(new URL('../src/missions/thvottur-brekka/play.ts', import.meta.url), 'utf8')
  assert.ok(!/foamer|\.say\('(?!wb-)/.test(play))
  for (const [, args] of play.matchAll(/hit\(([^)]*)\)/g)) assert.ok(args.split(',').slice(2).every(a => /^[\s\d.]+$/.test(a)), args)
})
