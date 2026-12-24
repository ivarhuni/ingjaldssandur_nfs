import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { terrainFor } from '../src/terrain-height'
import { road624 } from '../src/road-624'
import { Group, Mesh, Raycaster, Vector3 } from 'three'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'
import { Soil } from '../src/missions/fjallaskutl/soil'
import { Cake, brave, candles } from '../src/missions/fjallaskutl/cake'
import { boulders, halfAt, hops, length, lineAt, nearest, nightAt, parts, spotAt, Trail } from '../src/missions/fjallaskutl/trail'
import type { Trials } from '../src/missions/fjallaskutl/trials'

registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ? { url: new URL(specifier, context.parentURL).href, shortCircuit: true } : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})
const { OverTheMountain } = await import('../src/missions/fjallaskutl/mission')

const trail = new Trail(terrainFor(road624))
/** The whole mission without a picture, with somebody who writes down what is heard. */
function mission(play: (t: number, r: Trials) => Partial<Drive>, parts_: readonly number[] = []) {
  const heard: Record<string, number> = {}, lines: string[] = [], ends: string[] = [], note = (what: string) => { heard[what] = (heard[what] ?? 0) + 1 }
  const eye = new Vector3()
  let fov = 50, small = 1, t = 0, parked = false
  const ctx = {
    root: new Group(), hud: undefined, light: 'sunset', winter: false, track: road624, ground: (x: number, z: number) => trail.ground(x, z), draw(e: Vector3, _aim: Vector3, f: number) { eye.copy(e); fov = f }, end: (s: string) => ends.push(s),
    chime: () => note('chime'), sceneCue: (id: string) => note(id), impact: (id: string) => note(id), townSound: (id: string) => note(id), motor() { assert(!parked, 'the engine runs on the last page') }, parkMotor() { parked = true }, weather() {}, say: (id: string) => { lines.push(id); return true },
  } as unknown as FieldContext
  const field = new OverTheMountain(ctx, false, () => ''), at: Record<string, number> = {}
  if (parts_.length) { const were = parts_.map(p => { field.skipTo(p); return field.reached }); field.dispose(); return { were } as never }
  let beat = '', night = 0
  for (; t < 420 && field.beat !== 'won'; t += 1 / 60) {
    field.update(1 / 60, { steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false, ...play(t, field.ride) } as Drive)
    if (!Number.isFinite(field.ride.s + field.ride.y + field.cake.whole)) throw Error('lost at ' + field.ride.s)
    if (field.beat !== beat) { beat = field.beat; at[beat + (field.world.night ? ' at night' : '')] = t }
    if (field.beat === 'ride' && field.world.night && !night) { night = t; assert.equal(field.world.beam, 1) }
    // The two of them on the bike are two metres high in the picture.
    if (field.beat === 'ride' && field.frame.playing) small = Math.min(small, 2 / (2 * eye.distanceTo(field.world.bike) * Math.tan(fov * Math.PI / 360)))
  }
  for (let i = 0; i < 90; i++) field.update(1 / 60, {} as Drive)
  const { cake, dabs, phase } = field
  assert.equal(field.reached, field.parts)
  field.dispose()
  return { heard, lines, ends, at, t, small, cake, dabs, phase }
}
const held = mission(() => ({ throttle: 1 }))

test('the way over the mountain runs through its ten places in order, and every edge is on it', () => {
  assert.deepEqual(parts.map(p => p.id), ['start', 'wall', 'bog', 'crag', 'snow', 'rim', 'scree', 'rocks', 'heath', 'sand'])
  for (let i = 1; i < parts.length; i++) assert(parts[i].from >= parts[i - 1].to - 7, parts[i].id)
  for (const h of hops) assert(h.at < h.to && h.at > 0 && h.to < length)
  for (const b of boulders) assert(halfAt(b.s) > .5 && Math.abs(lineAt(b.s) - b.lat) < .01)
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
  assert(last > 8 && last < 20, 'the last stretch took ' + last)
  assert(held.t < 215 && held.t - held.at['end at night'] < 12, 'it took ' + held.t)
  assert.equal(held.cake.lit, 10, 'on the table they all burn')
})

test('nothing on the way sings, claps or hisses, and the host says no more than eight things', () => {
  for (const no of ['chime', 'cheer', 'hiss', 'solved', 'launch', 'crash', 'boom', 'chirp', 'bleat', 'winddown', 'steam', 'surf', 'pop']) assert.equal(held.heard[no], undefined, no)
  assert.equal(held.heard.gust, 1)
  assert(held.lines.length <= 8)
  assert.deepEqual(held.lines.slice(0, 4), ['fjall-2', 'fjall-4', 'fjall-6', 'fjall-8'])
  assert.equal(held.lines.at(-1), 'fjall-19')
})

test('the lens keeps the two of them large in the picture all the way', () => assert(held.small > .15, 'down to ' + held.small))

test('whoever comes back starts at the last place he passed', () => assert.deepEqual((mission(() => ({}), [1, 2, 3, 4]) as unknown as { were: number[] }).were, [1, 2, 3, 4]))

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

test('what one sees of a boulder is what the wheels stand on, seen from above', () => {
  const soil = new Soil(trail, nightAt - 60, length), rock = soil.root.getObjectByName('Boulders in the brook') as Mesh
  assert(rock)
  soil.root.updateMatrixWorld(true)
  const ray = new Raycaster(), down = new Vector3(0, -1, 0)
  for (const b of boulders) for (const [ds, dl] of [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]]) {
    const s = b.s + ds * b.r, lat = b.lat + dl * b.r, p = spotAt(s, lat)
    ray.set(new Vector3(p.x, trail.floor(s) + 20, p.z), down)
    const hit = ray.intersectObject(rock)[0]
    assert(hit, 'nothing to stand on at ' + s)
    assert(Math.abs(hit.point.y - trail.height(s, lat)) < .22, s + ': ' + (hit.point.y - trail.height(s, lat)))
  }
})
