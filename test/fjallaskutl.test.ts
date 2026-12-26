import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { terrainFor } from '../src/terrain-height'
import { road624 } from '../src/road-624'
import { Group, HemisphereLight, Scene, Vector3, type Bone, type Mesh, type MeshStandardMaterial, type Object3D } from 'three'
import type { FieldContext } from '../src/field'
import { activateGraphics } from '../src/graphics'
import type { Drive } from '../src/types'
import { Cake, brave, candles } from '../src/missions/fjallaskutl/cake'
import { hops, length, nearest, parts, spotAt, Trail } from '../src/missions/fjallaskutl/trail'
import type { Trials } from '../src/missions/fjallaskutl/trials'
import { storyVoiceClips } from '../src/story-voices'

registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ? { url: new URL(specifier, context.parentURL).href, shortCircuit: true } : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})
const { OverTheMountain } = await import('../src/missions/fjallaskutl/mission')
const { Party } = await import('../src/missions/fjallaskutl/party')
const { Soil } = await import('../src/missions/fjallaskutl/soil')

const trail = new Trail(terrainFor(road624))
/** The whole mission without a picture, with somebody who writes down what is heard. */
function mission(play: (t: number, r: Trials) => Partial<Drive>, parts_: readonly number[] = []) {
  const heard: Record<string, number> = {}, lines: string[] = [], ends: string[] = [], note = (what: string) => { heard[what] = (heard[what] ?? 0) + 1 }
  const eye = new Vector3()
  const said: Record<string, number> = {}
  let fov = 50, small = 1, t = 0, parked = false
  const ctx = {
    root: new Group(), hud: undefined, light: 'sunset', winter: false, track: road624, ground: (x: number, z: number) => trail.ground(x, z), draw(e: Vector3, _aim: Vector3, f: number) { eye.copy(e); fov = f }, end: (s: string) => ends.push(s),
    chime: () => note('chime'), sceneCue: (id: string) => note(id), impact: (id: string) => note(id), townSound: (id: string) => note(id), motor() { assert(!parked, 'the engine runs on the last page') }, parkMotor() { parked = true }, weather() {}, say: (id: string) => { lines.push(id); said[id] = t; return true },
  } as unknown as FieldContext
  const field = new OverTheMountain(ctx, false, () => ''), at: Record<string, number> = {}
  if (parts_.length) { const were = parts_.map(p => { field.skipTo(p); return field.reached }); field.dispose(); return { were } as never }
  let beat = '', night = 0
  for (; t < 420 && field.beat !== 'won'; t += 1 / 60) {
    field.update(1 / 60, { steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false, ...play(t, field.ride) } as Drive)
    if (!Number.isFinite(field.ride.s + field.ride.y + field.cake.whole)) throw Error('lost at ' + field.ride.s)
    if (field.beat !== beat) { beat = field.beat; at[beat + (field.world.night ? ' at night' : '')] = t }
    if (field.beat === 'ride' && field.world.night && !night) night = t
    // The two of them on the bike are two metres high in the picture.
    if (field.beat === 'ride' && field.frame.playing) small = Math.min(small, 2 / (2 * eye.distanceTo(field.world.bike) * Math.tan(fov * Math.PI / 360)))
  }
  for (let i = 0; i < 90; i++) field.update(1 / 60, {} as Drive)
  const { cake, dabs, phase } = field, shore = field.world.hill.shore
  assert.equal(field.reached, field.parts)
  field.dispose()
  return { heard, lines, said, ends, at, t, small, cake, dabs, phase, shore }
}
const held = mission(() => ({ throttle: 1 }))

test('the way over the mountain runs through its eight places in order, and every edge is on it', () => {
  assert.deepEqual(parts.map(p => p.id), ['start', 'wall', 'bog', 'crag', 'snow', 'rim', 'slope', 'sand'])
  for (let i = 1; i < parts.length; i++) assert(parts[i].from >= parts[i - 1].to - 7, parts[i].id)
  for (const h of hops) assert(h.at < h.to && h.at > 0 && h.to < length)
  for (const s of [30, 400, 900, 1700, 2600]) for (const lat of [-3, 0, 3]) {
    const p = spotAt(s, lat), n = nearest(p.x, p.z)
    assert(n && Math.abs(n.s - s) < 1.6 && Math.abs(n.lat - lat) < .35, 's ' + s + ' lat ' + lat)
  }
})

test('whoever only holds the gas brings the cake to the table within four minutes', () => {
  console.log(JSON.stringify({ ...held.at, end: held.t, small: held.small, whole: held.cake.whole, shape: held.cake.shape, dabs: held.dabs, heard: held.heard, lines: held.lines }))
  assert.equal(held.ends.length, 1)
  const day = held.at['cloud at night'] - held.at.ride, last = held.at['end at night'] - held.at['ride at night']
  assert(day > 140 && day < 160, 'the ride in the evening took ' + day)
  assert(last > 5 && last < 12, 'the last stretch took ' + last)
  assert(held.t < 215 && held.t - held.at['end at night'] < 12, 'it took ' + held.t)
  assert.equal(held.cake.lit, 10, 'on the table they all burn')
})

test('there is a party on the beach at the end, and the tide does not run in under it', () => {
  const table = spotAt(length - 5.4, 3.4), wet = spotAt(length - 5.4, held.shore)
  assert(Math.hypot(table.x - wet.x, table.z - wet.z) > 30, 'the sea ends ' + held.shore + ' m beside the way')
  assert(trail.ground(wet.x, wet.z) < .5, 'and it ends where the sand is as low as the sea')
})

test('nothing on the way sings, claps or hisses, and the host says no more than eight things', () => {
  for (const no of ['chime', 'cheer', 'hiss', 'solved', 'launch', 'crash', 'boom', 'chirp', 'bleat', 'winddown', 'steam', 'surf', 'pop']) assert.equal(held.heard[no], undefined, no)
  assert.equal(held.heard.gust, 1)
  assert(held.lines.length <= 8)
  // The lanterns are spoken of when they light two candles again, and the way down where the ridge ends.
  assert.deepEqual(held.lines.slice(0, -2), ['fjall-1', 'fjall-2', 'fjall-6', 'fjall-8', 'fjall-4', 'fjall-11'].filter(id => storyVoiceClips[id]), 'only what somebody speaks stands on the glass')
  const before = held.at['cloud at night'] - held.said['fjall-11']
  assert(before > 3 && before < 6, 'the way down is spoken of ' + before + ' s before the cloud')
  assert.equal(held.lines.at(-1), 'fjall-19')
})

test('a pancake is thanked for too, at the table and only once', () => {
  const lines: string[] = [], field = new OverTheMountain({ root: new Group(), hud: undefined, light: 'sunset', winter: false, track: road624, ground: (x: number, z: number) => trail.ground(x, z), draw() {}, end() {}, say: (id: string) => { lines.push(id); return true } } as unknown as FieldContext, false, () => '')
  Object.defineProperty(field.cake, 'shape', { get: () => 'pancake' })
  field.skipTo(4)
  for (let t = 0, after = 0; t < 60 && after < 2; t += 1 / 60) { field.update(1 / 60, { steer: 0, throttle: 1, brake: 0, boost: false, handbrake: false } as Drive); if (field.beat === 'won') after += 1 / 60 }
  field.dispose()
  assert.deepEqual(lines, storyVoiceClips['fjall-18'] ? ['fjall-18', 'fjall-19'] : ['fjall-19'])
})

test('the lens keeps the two of them large in the picture all the way', () => assert(held.small > .15, 'down to ' + held.small))

test('whoever comes back starts at the last place he passed', () => assert.deepEqual((mission(() => ({}), [1, 2, 3, 4]) as unknown as { were: number[] }).were, [1, 2, 3, 4]))

/** What the key sign asks for, second by second, while a play goes on. */
function signs(throttle: (t: number) => number, seconds: number) {
  const field = new OverTheMountain({ root: new Group(), hud: undefined, light: 'sunset', winter: false, track: road624, ground: (x: number, z: number) => trail.ground(x, z), draw() {}, end() {} } as unknown as FieldContext, false, () => ''), seen: string[] = []
  let now = ''
  Object.assign(field.frame.guide, { step: (id: string, s: { key?: string }) => { now = id + ' ' + s.key }, clear: () => { now = '' } })
  while (!field.frame.playing || field.beat !== 'ride') field.update(1 / 60, {} as Drive)
  for (let t = 0; t < seconds; t += 1 / 60) { field.update(1 / 60, { steer: 0, throttle: throttle(t), brake: 0, boost: false, handbrake: false } as Drive); if (Math.abs(t % 1 - .5) < 1 / 120) seen.push(now) }
  field.dispose()
  return seen
}
test('one key is asked for, the gas: from the first second until it is found, and again after six idle seconds', () => {
  assert.deepEqual(signs(t => t > 3 ? 1 : 0, 6), ['gas throttle', 'gas throttle', 'gas throttle', '', '', ''])
  assert.deepEqual(signs(t => t < 1 ? 1 : 0, 10), ['', '', '', '', '', '', '', 'gas throttle', 'gas throttle', 'gas throttle'])
})

test('at the table nobody\u2019s arm or head jumps, and everybody is glad once and then stands', () => {
  const party = new Party(trail), joints: Object3D[] = [], a = new Vector3()
  party.root.traverse(o => { if ((o as Bone).isBone) joints.push(o) })
  assert(joints.length > 40)
  const pose = () => { party.root.updateMatrixWorld(true); return joints.map(j => j.getWorldPosition(new Vector3())) }
  const fastest = (seconds: number, begin?: () => void) => {
    let was = pose(), most = 0
    begin?.()
    for (let t = 0; t < seconds; t += 1 / 60) { party.update(1 / 60); const is = pose(); is.forEach((p, i) => { most = Math.max(most, a.copy(p).sub(was[i]).length()) }); was = is }
    return most * 60
  }
  const waiting = fastest(6), near = fastest(2, () => party.hail()), glad = fastest(6, () => { party.joy = 0 }), after = fastest(20)
  // Metres a second: a hand that waves makes three or four of them, one that jumps makes thirty.
  console.log(JSON.stringify({ waiting, near, glad, after }))
  assert(Math.max(waiting, near, glad) < 9)
  assert(after < 1, 'after that they stand: ' + after)
})

test('nobody touches a key: the bike goes by itself and the cake comes to the table', () => {
  const alone = mission(() => ({}))
  assert.equal(alone.ends.length, 1, 'it took ' + alone.t)
})

test('the small candle never goes out, and a lantern lights the others again', () => {
  const cake = new Cake()
  for (let t = 0; t < 12; t += 1 / 60) cake.update(1 / 60, { x: 0, y: 0, z: 0 }, 40)
  assert.equal(cake.lit, 1)
  assert(cake.flame[brave] > 0)
  assert.equal(cake.events.filter(e => e.kind === 'out').length, candles - 1)
  cake.light(3)
  assert.equal(cake.lit, 4)
})

test('a back between the cake and the wind keeps the flames', () => {
  const open = new Cake(), behind = new Cake()
  behind.shelter = 1
  for (let t = 0; t < 3; t += 1 / 60) for (const c of [open, behind]) c.update(1 / 60, { x: 0, y: 0, z: 0 }, 17)
  assert(behind.lit > open.lit, behind.lit + ' and ' + open.lit)
})

test('a jolt leaves the cake lower than it was, and it stays so', () => {
  const cake = new Cake(), still = { x: 0, y: 0, z: 0 }
  for (let k = 0; k < 6; k++) { for (let i = 0; i < 9; i++) cake.update(1 / 60, { x: 12, y: 70, z: 9 }, 0); for (let i = 0; i < 60; i++) cake.update(1 / 60, still, 0) }
  const after = cake.whole
  assert(after < .9)
  for (let i = 0; i < 600; i++) cake.update(1 / 60, still, 0)
  assert(Math.abs(cake.whole - after) < .05)
  assert(cake.layers.every(l => l.rq >= .3 && l.q > .2))
})

test('the evening on the mountain has twice the light of the sky, and whoever leaves finds it as it was', () => {
  activateGraphics({ quality: 'high' })
  const scene = new Scene(), root = new Group(), dome = new HemisphereLight(0xffffff, 0x888888, 1.4)
  scene.environmentIntensity = .6
  scene.add(dome, root)
  const field = new OverTheMountain({ root, hud: undefined, light: 'sunset', winter: false, track: road624, ground: () => 0, draw() {}, end() {} } as unknown as FieldContext, false, () => '')
  for (let i = 0; i < 3; i++) field.update(1 / 60, {} as Drive)
  assert.deepEqual([dome.intensity, scene.environmentIntensity], [2.8, 1.2])
  field.dispose()
  assert.deepEqual([dome.intensity, scene.environmentIntensity], [1.4, .6])
})

test('the beach at the end of the way is sand by night too, not snow, on the qualities that write straight to the screen', t => {
  t.after(() => activateGraphics({ quality: 'low' }))
  const colour = (quality: 'high' | 'medium' | 'low', night: boolean) => {
    activateGraphics({ quality })
    const sand = parts.find(p => p.id === 'sand')!
    return ((new Soil(trail, sand.from, sand.to, night).root.children[0] as Mesh).material as MeshStandardMaterial).color
  }
  for (const quality of ['medium', 'low'] as const) {
    const sand = colour(quality, true), day = colour(quality, false)
    assert.ok(sand.g < .45 * day.g, quality + ' is white by night')
    assert.ok(sand.r / day.r > sand.g / day.g && sand.g / day.g > sand.b / day.b, quality + ' is not yellow')
  }
  assert.ok(colour('high', true).equals(colour('high', false)))
})
