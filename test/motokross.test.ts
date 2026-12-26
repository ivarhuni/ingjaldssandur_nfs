import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { Group, HemisphereLight, Scene, Vector3, type InstancedMesh } from 'three'
import type { FieldContext } from '../src/field'
import { tidy } from '../src/meadow-tidy'
import { road624 } from '../src/road-624'
import { activateGraphics } from '../src/graphics'
import { evening } from '../src/sky-mood'
import { card } from '../src/missions/motokross/card'
import { Crowd } from '../src/missions/motokross/crowd'
import { heapAt, jumps, lapLength, lineAt, nearest, paceAt, Pit, place, spotAt, tunnel, wrap } from '../src/missions/motokross/course'
import { roadUnder } from '../src/missions/motokross/site'
import { noHands, Ride, type Hands, type RideEvent } from '../src/missions/motokross/ride'
import { Pack } from '../src/missions/motokross/pack'
import { trickFor } from '../src/missions/motokross/tricks'
import type { Drive } from '../src/types'

registerHooks({
  resolve: (specifier, context, next) => specifier.endsWith('.css') ? { url: new URL(specifier, context.parentURL).href, shortCircuit: true } : next(specifier, context),
  load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
})
const { Motocross } = await import('../src/missions/motokross/mission')

const land = roadUnder(road624), pit = new Pit(land)
type Seen = { t: number, events: RideEvent[], lands: Extract<RideEvent, { kind: 'land' }>[], falls: number, best: number, high: number }
function ride(laps: number, play?: (r: Ride, h: Hands, t: number) => void, field = pit): Seen & { r: Ride } {
  const r = new Ride(field), h = noHands(), events: RideEvent[] = []
  r.put(8, 0)
  h.gas = 1
  let t = 0, high = 0
  for (; r.lap < laps && t < 400; t += 1 / 60) {
    play?.(r, h, t)
    r.update(1 / 60, h)
    if (!Number.isFinite(r.s + r.y + r.lat + r.pitch + r.vs)) throw Error('lost at ' + r.s)
    high = Math.max(high, r.high)
    events.push(...r.events)
    r.events.length = 0
  }
  const lands = events.filter((e): e is Extract<RideEvent, { kind: 'land' }> => e.kind === 'land')
  return { r, t, events, lands, falls: events.filter(e => e.kind === 'fall').length, best: Math.max(...lands.map(l => l.air)), high }
}

test('the lap closes, and every place on it is found again', () => {
  const a = spotAt(0, 0), b = spotAt(lapLength - .001, 0)
  assert(Math.hypot(a.x - b.x, a.z - b.z) < .05)
  assert.equal(wrap(lapLength + 5) - 5 < 1e-6, true)
  for (let s = 3; s < lapLength; s += 41) for (const lat of [-3, 0, 3]) {
    const p = spotAt(s, lat), n = nearest(p.x, p.z)
    // Where two lanes cross the other one may answer.
    if (n.away < 4) assert(Math.abs(Math.hypot(p.x - spotAt(n.s, n.lat).x, p.z - spotAt(n.s, n.lat).z)) < .6, 's ' + s)
  }
  for (const j of jumps) assert(heapAt(j.lip) > heapAt(j.lip - 7) + .4, 'the lip at ' + j.lip)
  for (let s = 0; s < lapLength; s += 5) assert(paceAt(s) > 5 && Math.abs(lineAt(s)) < 4)
  assert(tunnel[1] > tunnel[0])
})

test('the pit lies over the land everywhere, and its hem is ragged', () => {
  for (let s = 0; s < lapLength; s += 9) { const p = place(pit, s, 0); assert(p[1] - land.height(p[0], p[2]) > .1, 's ' + s) }
  // The old bank of the brook lay blue and wet right across the lane under the first jump.
  for (let s = 0; s < lapLength; s += .5) for (let lat = -7; lat <= 7; lat += .5) { const p = spotAt(s, lat); assert(pit.shape(s, lat) - land.height(p.x, p.z) > .3, 's ' + s + ' lat ' + lat) }
  // Nor does it show beside the lanes: gravel lies on it down to the water.
  let bare = 0, seen = 0
  for (let s = 0; s < lapLength; s += 2) for (const lat of [-24, -19, -15, -11, -8, 8, 11, 15, 19, 24]) {
    const p = spotAt(s, lat), brook = pit.brook(p.x, p.z)
    if (brook < 5 || brook > 18 || pit.hem(p.x, p.z) < 12 || nearest(p.x, p.z).away < 7.4) continue
    seen++
    if (pit.outfield(p.x, p.z) < land.height(p.x, p.z) + .04) bare++
  }
  assert(seen > 100 && bare === 0, bare + ' of ' + seen + ' places by the brook are bare')
  const hems = Array.from({ length: 60 }, (_, i) => pit.hem(80 - 60 + i * 2, -1165 - 72))
  assert(Math.max(...hems) - Math.min(...hems) > .1)
})

test('whoever only holds the gas goes round and over everything without a fall', () => {
  const w = ride(3)
  assert(w.r.lap >= 3 && w.t < 190, 'it took ' + w.t)
  assert.equal(w.falls, 0)
  assert(w.lands.length > 15)
  assert(w.best > .9, 'the longest jump was ' + w.best)
})

/** The whole race against the three others, as the mission does it. */
function race(play?: (r: Ride, h: Hands) => void) {
  const own = new Pit(land), pack = new Pack(own), h = noHands(), r = pack.hero.ride
  pack.line(8)
  r.fuel = .5
  h.gas = 1
  let t = 0, falls = 0, tricks = 0, others = 0
  for (; r.lap < 3 && t < 260; t += 1 / 60) {
    play?.(r, h)
    pack.update(1 / 60, t, h, true)
    for (const e of r.events) { if (e.kind === 'fall') falls++; if (e.kind === 'land' && e.trick) tricks++ }
    for (const g of pack.rigs) { if (g !== pack.hero && (g.ride.trick || g.ride.events.some(e => e.kind === 'fall'))) others++; g.ride.events.length = 0 }
  }
  return { t, falls, tricks, others, riders: pack.rigs.length, place: pack.hero.place, pit: own }
}
const held = race(), good = race((r, h) => {
  const d = r.nextLip(16)
  h.press = !r.air && d !== undefined && d < r.vs * .62 && d > r.vs * .12 || r.air && r.airTime > .15 && r.airTime < .4 && !!r.jump && r.jump.big > .6
  h.boost = r.fuel > .45 || h.boost && r.fuel > .05
})

test('whoever only holds the gas comes in first or second, and riding well is quicker still', () => {
  assert(held.t < 200 && held.falls === 0)
  assert(held.place <= 2, 'place ' + held.place)
  assert(good.t < held.t - 4, good.t + ' and ' + held.t)
  assert(good.place <= 2, 'place ' + good.place)
  assert(good.tricks > 4)
})

test('the three others ride over everything calmly: no tricks and no falls', () => {
  assert.equal(held.riders, 4)
  assert.equal(held.others + good.others, 0)
})

/** The whole mission without a picture, with somebody who writes down what is heard. */
function mission(gas: (t: number, beat: string) => number) {
  const heard: Record<string, number> = {}, lines: string[] = [], ends: string[] = []
  const note = (what: string) => { heard[what] = (heard[what] ?? 0) + 1 }
  let parked = 0
  const car = { position: new Vector3(), quaternion: { x: 0, y: 0, z: 0, w: 1 } }
  const ctx = {
    root: new Group(), hud: undefined, light: 'evening', winter: false, track: road624, car, ground: (x: number, z: number) => land.height(x, z), draw() {}, end: (s: string) => ends.push(s),
    chime: () => note('chime'), sceneCue: (id: string) => note(id), impact: (id: string) => note(id), townSound: (id: string) => note(id), motor() { assert.equal(parked, 0, 'the engine runs on the last page') }, parkMotor: () => parked++, weather() {}, say: (id: string) => { lines.push(id); return true },
  } as unknown as FieldContext
  const field = new Motocross(ctx, false, () => '')
  let t = 0, race = 0, flag = 0
  for (; t < 330 && field.beat !== 'won'; t += 1 / 60) {
    field.update(1 / 60, { steer: 0, throttle: gas(t, field.beat), brake: 0, boost: false, handbrake: false } as Drive)
    if (!race && field.beat === 'race') race = t
    if (!flag && field.beat === 'flag') flag = t
  }
  // On the last page nothing moves any more: not the lens, not a bike.
  const raced = { ...heard }, { eye } = field.chase, seen = eye.clone(), bikes = field.world.pack.rigs.map(r => r.at.clone())
  assert(tidy.lawns.length > 60)
  for (let s = 0; s < lapLength; s += 5) { const p = place(field.pit, s, 0); assert(tidy.holds(p[0], p[2]), 'bushes at ' + s) }
  for (let i = 0; i < 300; i++) field.update(1 / 60, { steer: 0, throttle: 1, brake: 0, boost: false, handbrake: false } as Drive)
  if (field.beat === 'won') { assert(eye.distanceTo(seen) < .001); field.world.pack.rigs.forEach((r, i) => assert(r.at.distanceTo(bikes[i]) < .001)); assert.equal(parked, 1) }
  field.dispose()
  assert.equal(tidy.lawns.length, 0)
  return { heard: raced, lines, ends, t, race, flag, place: field.place }
}

test('from the gate to the flag there are three knocks and a go, no crowd, and nothing that howls', () => {
  const m = mission(() => 1)
  assert.equal(m.heard.chime, 4, JSON.stringify(m.heard))
  for (const no of ['cheer', 'horn-tractor', 'launch', 'bleat', 'winddown', 'crash', 'solved', 'pop', 'pops']) assert.equal(m.heard[no], undefined, no)
  assert.deepEqual(m.lines, ['moto-11'])
  assert(m.place <= 2, 'place ' + m.place)
  assert(m.t > 160 && m.t < 200, 'it took ' + m.t)
})

test('after the flag the crowd and the hill stay a little while, on the page too, and then it is quiet', () => {
  const heard = new Map<string, { gain: number, stopped: boolean }>()
  const ctx = { root: new Group(), light: 'evening', winter: false, track: road624, car: { position: new Vector3(), quaternion: { x: 0, y: 0, z: 0, w: 1 } }, ground: (x: number, z: number) => land.height(x, z), draw() {}, end() {}, say: () => true,
    sceneCue: (id: string, at: { gain?: number, hold?: true }) => { if (!at.hold) return; assert(!heard.has(id), id + ' twice'); const one = { gain: at.gain ?? 1, stopped: false }; heard.set(id, one); return { move: (to: { gain?: number }) => { one.gain = to.gain ?? one.gain }, stop: () => { one.stopped = true }, done: new Promise(() => {}) } } } as unknown as FieldContext
  const field = new Motocross(ctx, false, () => ''), party = { done: false, play: { phase: 'throws' } }, run = (secs: number) => { for (let i = 0; i < secs * 30; i++) field.update(1 / 30, {} as Drive) }
  field.skipTo(3)
  run(3)
  assert.equal(heard.size, 0, 'over the race nobody claps')
  Object.assign(field.frame, { party })
  ;(field as unknown as { over(): void }).over()
  run(4)
  const people = heard.get('cheer')!, hill = heard.get('wind')!
  assert(people.gain > .2 && hill.gain > .4, JSON.stringify([...heard]))
  party.play.phase = 'still'; run(.7)
  assert(people.gain < .02, 'nobody claps while they are in there')
  party.play.phase = 'up'; run(3)
  party.play.phase = 'page'; party.done = true; run(5)
  assert(people.gain > .25 && hill.gain > .5, 'on the page: ' + JSON.stringify([...heard]))
  run(15)
  assert(people.gain < .02 && hill.gain > .3)
  run(18)
  assert(hill.gain < .02, 'and at last it is quiet')
  party.play.phase = 'throws'; party.done = false; run(3)
  assert(people.gain > .2, 'thrown again: they clap again')
  field.dispose()
  assert(people.stopped && hill.stopped)
})

for (const seats of [1, 2]) test('one key at a time: the gas until it is found, and the button over the great jumps only for whoever sits behind, ' + seats, () => {
  const field = new Motocross({ root: new Group(), light: 'evening', winter: false, track: road624, car: { position: new Vector3(), quaternion: { x: 0, y: 0, z: 0, w: 1 } }, ground: (x: number, z: number) => land.height(x, z), draw() {}, end() {}, say: () => true, pedals: () => seats === 2 ? [true, true] : undefined } as unknown as FieldContext, false, () => '')
  const asked: string[] = []
  let now = '', last = 99
  Object.assign(field.frame.guide, { step: (id: string) => { if (now !== id) asked.push(field.beat + ' ' + id); now = id }, clear: () => { now = '' } })
  for (let t = 0; t < 330 && field.beat !== 'won'; t += 1 / 60) { field.update(1 / 60, { steer: 0, throttle: field.beat === 'race' && t > 16 ? 1 : 0, brake: 0, boost: false, handbrake: false } as Drive); if (field.beat === 'flag') last = field.world.pack.hero.ride.vs }
  assert.deepEqual(asked, seats === 1 ? ['race gas'] : ['race gas', 'race trick', 'race trick', 'race trick'])
  // Alone the tricks come by themselves, and past the flag the bike comes to a stand.
  assert(seats === 2 || field.tricks >= 3, 'tricks ' + field.tricks)
  assert(last < 1, 'the bike still rolls at ' + last)
  assert.equal(now, '')
  field.dispose()
})

test('whoever comes back starts the lap he left', () => {
  const field = new Motocross({ root: new Group(), light: 'evening', winter: false, track: road624, car: { position: new Vector3(), quaternion: { x: 0, y: 0, z: 0, w: 1 } }, ground: (x: number, z: number) => land.height(x, z), draw() {}, end() {}, say: () => true } as unknown as FieldContext, false, () => '')
  for (const part of [1, 2, 3]) { field.skipTo(part); assert.equal(field.reached, part) }
  field.dispose()
})

test('nobody touches a key: the bike goes by itself after a while and comes to the flag', () => {
  const m = mission(() => 0)
  assert(m.flag > 0 && m.t < 300, 'it took ' + m.t)
})

test('a trick fits the time that is left in the air', () => {
  for (const steer of [-1, 0, 1]) for (const brake of [0, 1]) {
    const long = trickFor(steer, brake, 1.8, 0), none = trickFor(steer, brake, .1, 0)
    assert(long)
    assert(!none || none.worth <= long.worth)
  }
})

test('the riders dig ruts, and never a hole', () => {
  const fresh = new Pit(land), deep = (p: Pit) => { let d = 0; for (let s = 0; s < lapLength; s += 1) for (let lat = -3; lat <= 3; lat += .25) d = Math.max(d, fresh.height(s, lat) - p.height(s, lat)); return d }
  const dry = deep(held.pit)
  assert(dry > .02, 'dry ' + dry)
  assert(dry < .4, 'dry ' + dry)
})

test('everybody before the lens is drawn once, near ones finely, and nobody behind it', () => {
  const crowd = new Crowd(pit), bands = crowd.root.children.filter((o): o is InstancedMesh => 'instanceMatrix' in o)
  const people = () => bands.flatMap(b => Array.from({ length: b.count }, (_, i) => b.instanceMatrix.array.slice(16 * i + 12, 16 * i + 15)))
  const all = people()
  assert.equal(all.length, crowd.count)
  assert.equal(new Set(all.map(p => p[0] + ' ' + p[2])).size, crowd.count)
  const [x, , z] = all[crowd.count >> 1], eye = new Vector3(x, 12, z)
  crowd.see(eye, new Vector3(x, 11, z - 20), 60)
  const before = people(), wanted = all.filter(p => p[2] < z)
  assert(before.length < crowd.count)
  for (const p of before) assert(p[2] < z + 15.1)
  assert(wanted.every(p => before.some(b => b[0] === p[0] && b[2] === p[2])))
  const near = bands[0], far = Math.max(0, ...Array.from({ length: near.count }, (_, i) => Math.hypot(near.instanceMatrix.array[16 * i + 12] - x, near.instanceMatrix.array[16 * i + 14] - z)))
  assert(near.count > 0 && far < 63)
  // Straight down there is no behind.
  crowd.see(eye, eye, 60)
  assert.equal(people().length, crowd.count)
})

test('it is the same dry evening on every quality, with twice the light of the sky, and whoever leaves finds the sky as it was', () => {
  assert.equal(card.light, 'sunset')
  activateGraphics({ quality: 'high' })
  const scene = new Scene(), root = new Group(), dome = new HemisphereLight(0xffffff, 0x888888, 1.4)
  scene.environmentIntensity = .6
  scene.add(dome, root)
  const field = new Motocross({ root, light: card.light, winter: false, track: road624, car: { position: new Vector3(), quaternion: { x: 0, y: 0, z: 0, w: 1 } }, ground: (x: number, z: number) => land.height(x, z), draw() {}, end() {}, say: () => true } as unknown as FieldContext, false, () => '')
  for (let i = 0; i < 3; i++) field.update(1 / 60, {} as Drive)
  assert.deepEqual([dome.intensity, scene.environmentIntensity], [2.8, 1.2])
  assert(evening.latest < 30, 'the sun stands still')
  field.dispose()
  assert.deepEqual([dome.intensity, scene.environmentIntensity], [1.4, .6])
  assert.equal(evening.latest, Infinity)
})
