import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { keepPack } from '../src/creatures/pack'
import { begin } from '../src/missions/lopapeysan/play'
import type { Barn } from '../src/missions/lopapeysan/barn'
import { heard, swapAt } from '../src/missions/lopapeysan/kitchen'
import { acts } from '../src/missions/lopapeysan/work'
import { words } from '../src/missions/lopapeysan/words'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'
import { road624 } from '../src/road-624'
import { storyVoiceClips } from '../src/story-voices'

const beast = readFileSync(new URL('../public/animals/sheep.beast', import.meta.url))
keepPack('sheep', beast.buffer.slice(beast.byteOffset, beast.byteOffset + beast.byteLength) as ArrayBuffer)
const drive = (more: Partial<Drive> = {}): Drive => ({ steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false, item: false, itemHold: false, reset: false, ...more }) as Drive
interface Seen { eye: T.Vector3; aim: T.Vector3; fov: number }
function visit(pedals?: () => readonly boolean[]) {
  const world = new T.Scene(), root = new T.Group(), ends: string[] = [], seen: Seen = { eye: new T.Vector3(), aim: new T.Vector3(), fov: 40 }
  world.add(root)
  const ctx = { root, hud: undefined, light: 'sunset', winter: false, track: road624, ground: () => 41.2, draw(eye: T.Vector3, aim: T.Vector3, fov: number) { seen.eye.copy(eye); seen.aim.copy(aim); seen.fov = fov }, end: (s: string) => ends.push(s), pedals } as unknown as FieldContext
  return { mission: begin(ctx, false), ends, world, seen }
}
const step = 1 / 30
/** What a mission's lens has in this moment. */
const shown = (m: unknown) => { const it = m as { lens(dt: number): void; fov: number }; it.lens(0); return it.fov }

test('whoever only holds W shears both, spins, knits and wears it in about two and a half minutes, and the lens never jumps', () => {
  const { mission, ends, seen } = visit(), was = new T.Vector3().copy(seen.eye), look = new T.Vector3().subVectors(seen.aim, seen.eye).normalize(), now = new T.Vector3(), spent: Record<string, number> = {}
  let t = 0, most = 0, turn = 0
  for (; t < 420 && !ends.length; t += step) {
    const id = mission.work.act.id, before = mission.work.t
    mission.update(step, drive({ throttle: 1 }))
    spent[id] = (spent[id] ?? 0) + step
    now.subVectors(seen.aim, seen.eye).normalize()
    { const d = seen.eye.distanceTo(was) / step, a = now.angleTo(look) / step * 57.3; if (d > most) most = d; if (a > turn) turn = a; assert.ok(d < 3.2, id + ' the lens goes ' + d + ' m a second at ' + before); assert.ok(a < 75, id + ' it turns ' + a + ' degrees a second at ' + before) }
    was.copy(seen.eye); look.copy(now)
    for (const v of [seen.eye.x, seen.aim.x, seen.fov]) assert.ok(Number.isFinite(v), id)
  }
  if (process.env.WOOL_SHOW) console.log('whole', t.toFixed(1), 'lens', most.toFixed(2), 'm/s', turn.toFixed(0), 'deg/s', JSON.stringify(spent, (_, v) => typeof v === 'number' ? +v.toFixed(1) : v))
  assert.equal(ends.length, 1)
  assert.ok(t > 125 && t < 165, 'it took ' + t)
  mission.dispose()
})
/** The whole of it with these keys, in coarser steps: the lengths of the parts, and what was reached on the way. */
function whole(keys: () => Partial<Drive>, pedals?: () => readonly boolean[]) {
  const { mission, ends } = visit(pedals), reached: number[] = [], parts = [0, 0, 0, 0], said: string[] = [], { host } = (mission as unknown as { kit: { host: { say(id: string): void } } }).kit
  host.say = id => { said.push(id) }
  let t = 0
  for (; t < 600 && !ends.length; t += .05) {
    if (mission.phase !== 'done') parts[mission.part - 1] += .05
    mission.update(.05, drive(keys()))
    if (reached.at(-1) !== mission.reached) reached.push(mission.reached)
  }
  const { phase } = mission
  mission.dispose()
  return { t, ends, reached, parts, phase, said }
}
test('without any key it reaches its end, and so it does with two seats, also when the second one rests', () => {
  for (const [name, keys, pedals, most] of [
    ['no key', {}, undefined, 480],
    ['both seats', { throttle: 1 }, () => [true, true], 300],
    ['the second rests', { throttle: 1 }, () => [true, false], 300],
  ] as const) {
    const { t, ends, reached, phase, parts, said } = whole(() => keys, pedals)
    if (process.env.WOOL_SHOW) console.log(name, t.toFixed(1), parts.map(p => p.toFixed(1)).join(' '))
    assert.equal(ends.length, 1, name); assert.equal(phase, 'done', name); assert.ok(t < most, name + ' took ' + t)
    // Nothing is written on the glass that no voice speaks.
    assert.deepEqual([...new Set(said)], Object.keys(words).filter(id => storyVoiceClips[id]), name)
    // Every part says that it is reached, and afterwards the mission begins anew.
    assert.deepEqual(reached, [0, 2, 3, 4, 0], name)
  }
})
test('whoever leaves in the middle of a part comes back to it, with the ewes shorn and the yoke he chose', () => {
  const box = new Map<string, string>(), place = globalThis as { window?: unknown }, before = place.window
  place.window = { localStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v) } } }
  try {
    for (const pedals of [undefined, () => [true, true]]) for (let part = 1; part <= 4; part++) {
      box.clear()
      const first = visit(pedals).mission
      first.skipTo(part)
      assert.equal(first.part, part)
      // He takes the yoke on the right, and goes in the middle of the part.
      const { secs } = acts.find(a => a.part === part && !a.alone)!
      for (let i = 0; i < 20 * 60 && !(first.work.act.part === part && !first.work.act.alone && first.work.t > secs * .4); i++) { const { act, t } = first.work; first.update(.05, drive({ throttle: 1, steer: act.id === 'pick' && t > .8 && t < 1.2 ? 1 : 0 })) }
      assert.equal(first.part, part)
      if (part === 3) assert.equal(first.work.yoke, 2)
      const { reached } = first
      assert.equal(reached, part > 1 ? part : 0)
      first.dispose()
      const again = visit(pedals).mission
      if (reached) again.skipTo(reached)
      assert.equal(again.part, part); assert.equal(again.work.t, 0)
      // The first picture is the room he left, from where people stand, and not something from close by.
      const fov = shown(again)
      assert.ok(fov > 30, 'part ' + part + ' begins with ' + fov)
      for (let i = 0; i < 20; i++) again.update(.05, drive({ throttle: 1 }))
      assert.equal(again.part, part); assert.equal(again.phase, 'drive')
      if (part === 3) assert.equal(again.work.yoke, 2)
      again.dispose()
    }
    // The yoke of part three is still there in part four.
    box.set('sandur.lopapeysa.v1', '{"v":1,"chosen":0}')
    const last = visit().mission
    last.skipTo(4); assert.equal(last.work.yoke, 0)
    // And from there back to the beginning: both ewes have their wool again.
    const clips = () => (last as unknown as { barn: Barn }).barn.ewes!.clips.flat().map(c => c.done)
    assert.deepEqual(clips(), [true, true, true, true])
    last.skipTo(1); assert.deepEqual(clips(), [false, false, false, false])
    last.update(.05, drive({ throttle: 1 }))
    last.dispose()
  } finally { place.window = before }
})
test('the sweater comes down over his head, and every step of the way is sent to the picture', () => {
  const { mission } = visit(), { body } = (mission as unknown as { kitchen: { worn: { body: T.Mesh } } }).kitchen.worn, at = body.geometry.getAttribute('position') as T.BufferAttribute, top = () => { let y = -1e9; for (let i = 0; i < at.count; i++) y = Math.max(y, at.getY(i)); return y }
  mission.skipTo(4)
  const highs: number[] = []
  for (let i = 0; i < 400 && mission.work.act.id !== 'sleeves'; i++) {
    const { version } = at, high = top()
    mission.update(.05, drive({ throttle: 1 }))
    if (top() !== high) { assert.ok(at.version > version, 'it moves and the picture does not know'); highs.push(top()) }
  }
  assert.ok(highs.length > 60 && Math.max(...highs) - highs.at(-1)! > 55, highs.length + ' steps')
  mission.dispose()
})
test('the needles are heard in phrases, and it is quiet for longer than they are heard', () => {
  let run = 0, most = 0
  for (const on of [...heard, ...heard]) { run = on ? run + 1 : 0; most = Math.max(most, run) }
  assert.ok(most <= 4); assert.ok(heard.filter(Boolean).length / heard.length < .45)
})
test('its lengths and its counts are those of the direction', () => {
  const sum = (...ids: string[]) => acts.filter(a => ids.includes(a.id)).reduce((n, a) => n + a.secs, 0)
  // From one part into the next, the choice of the yoke left out, and the end.
  for (const [name, secs] of [['to the wheel', sum('kitchen')], ['to the samples', sum('samples')], ['to the needles', sum('needles')], ['over his head', sum('dressing')]] as const) assert.ok(secs >= 2 && secs <= 4, name + ' ' + secs)
  // He has it on, his arms come through, and then they leap in it.
  assert.ok(acts.at(-1)!.id === 'sleeves' && sum('sleeves') >= 1.5 && sum('sleeves') <= 2)
  assert.ok(swapAt.kitchen < sum('kitchen') && swapAt.dressing < sum('dressing'))
  for (const ids of [['white-1', 'turn-1', 'white-2'], ['brown-1', 'turn-2', 'brown-2'], ['spin-1', 'spin-2'], ['knit']]) assert.ok(sum(...ids) >= 20 && sum(...ids) <= 60, ids.join())
  assert.equal(Object.keys(words).length, 3)
})
