import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'
import { deliverFarms, farmShape } from '../src/farm-models'
import { activateGraphics } from '../src/graphics'
import { MissionKit } from '../src/mission-kit'
import { MissionBook } from '../src/missions/save'
import { shelfCards } from '../src/shelf/cards'
import { goText } from '../src/shelf/mast'
import { card } from '../src/missions/moka/card'
import { TwoHands, patience, type Own } from '../src/missions/moka/hands'
import { Ledger, places, same, spread, stands, whole } from '../src/missions/moka/litres'
import { begin, type Moka } from '../src/missions/moka/play'
import { tasks } from '../src/missions/moka/words'

const drive = (more: Partial<Drive> = {}): Drive => ({ steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false, item: false, itemHold: false, reset: false, ...more }) as Drive
const base = 39.416, yaw = 1.8012, house = { x: 32.003, z: -34.546 }
/** The ground round the gable falls away, as the valley has it; the field is flat. */
const ground = (x: number, z: number) => { const c = Math.cos(yaw), s = Math.sin(yaw), a = (x - house.x) * s + (z - house.z) * c; return base - .05 - (a > 16 && a < 40 ? .21 * (a - 16) : a >= 40 ? 5 : 0) }
type Seat = { aron?: () => boolean, joi?: () => boolean, swapped?: boolean }
/** A visit as the game makes one. seat: two play, and each says when he holds his key. */
export function visit(seat?: Seat) {
  const bytes = readFileSync(new URL('../public/farms/brekka.farm', import.meta.url))
  deliverFarms(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  const world = new T.Scene(), root = new T.Group(), ends: string[] = [], won: number[] = [], said: string[] = [], lod = new T.LOD()
  world.add(root)
  lod.name = 'Farms · brekka-sheepFront'; lod.position.set(house.x, base, house.z); lod.rotation.y = yaw
  lod.addLevel(new T.Mesh(farmShape('brekka-sheepFront', 0)!, new T.MeshStandardMaterial()))
  world.add(lod)
  world.updateMatrixWorld(true)
  const lens: { eye: T.Vector3, aim: T.Vector3 }[] = [], held = (who: 'aron' | 'joi') => drive({ throttle: seat?.[who]?.() ? 1 : 0 }), swapped = !!seat?.swapped
  const ctx = { root, hud: undefined, light: 'rain', winter: false, ground, end: (s: string) => ends.push(s), say: (id: string) => said.push(id), driverHero: () => swapped ? 'joi' : 'aron',
    draw: (eye: T.Vector3, aim: T.Vector3) => { lens[0] = { eye: eye.clone(), aim: aim.clone() } },
    ...seat ? { pedals: () => [held('aron'), held('joi')].map(d => d.throttle > .4), seats: () => swapped ? { driver: held('joi'), helper: held('aron') } : { driver: held('aron'), helper: held('joi') } } : {},
  } as unknown as FieldContext
  ctx.kit = new MissionKit(ctx, { id: 'moka', title: '', idles: true, card: s => ends.push(s), won: () => won.push(mission.at) })
  const mission = begin(ctx, false) as Moka
  return { mission, ends, won, said, world, root, lens, ctx }
}
const step = 1 / 30
/** Plays until it is won, and looks after every picture that no litre is lost. The names of the beats with the seconds each took. */
function play({ mission: m, ends, lens }: ReturnType<typeof visit>, input: (t: number) => Drive, most = 700) {
  const secs = [0, 0, 0, 0, 0, 0, 0]
  let t = 0
  for (; t < most && !ends.length; t += step) {
    m.update(step, input(t))
    secs[m.at] += step
    const now = m.visit.litres.now()
    assert.equal(places.reduce((s, p) => s + now[p], 0), whole, 'every litre is somewhere at ' + t.toFixed(1))
    const { eye, aim } = lens[0]
    assert.ok([eye.x, eye.y, eye.z, aim.x, aim.y, aim.z].every(Number.isFinite), 'a lens is somewhere at ' + t.toFixed(1))
  }
  return { t, secs }
}
const told = (name: string, { t, secs }: { t: number, secs: number[] }) => console.log(name + ':', secs.map(s => s.toFixed(0)).join(' + '), '= ' + t.toFixed(0) + ' s')

test('the books: every beginning has all of the litres, and nobody can take more than there is', () => {
  const l = new Ledger()
  for (const at of stands) { l.set(at()); l.check() }
  l.set(stands[0]())
  assert.equal(l.move('floor0', 'tool0', 1e12), whole / 2)
  assert.equal(l.move('floor0', 'tool0', 5), 0)
  assert.equal(l.move('tool0', 'air', -3), 0)
  assert.equal(l.move('tool0', 'air', 10.4), 10)
  l.check()
  assert.throws(() => l.set({ ...stands[0](), air: 1 }))
})

test('W alone, held down from beginning to end: all seven, one after the other, and every litre goes the whole way', () => {
  const v = visit(), seen: number[] = [], took = play(v, () => { if (seen.at(-1) !== v.mission.at) seen.push(v.mission.at); return drive({ throttle: 1 }) })
  told('W held', took)
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6])
  assert.equal(v.ends.length, 1)
  assert.ok(same(v.mission.visit.litres.now(), spread()))
  assert.deepEqual(v.mission.strays, [], 'no beat leaves litres where the next does not find them')
  v.mission.dispose()
})

test('W pressed and let go, as a child does it', () => {
  const v = visit(), took = play(v, t => drive({ throttle: +(t % 1.7 < 1.1), steer: t % 9 < 2 ? 1 : t % 9 > 7 ? -1 : 0 }))
  told('W tapped', took)
  assert.equal(v.ends.length, 1)
  assert.deepEqual(v.mission.strays, [])
  v.mission.dispose()
})

test('no key at all: it goes on by itself and reaches its end', () => {
  const v = visit(), took = play(v, () => drive(), 900)
  told('no key', took)
  assert.equal(v.ends.length, 1)
  assert.deepEqual(v.mission.strays, [])
  v.mission.dispose()
})

test('two hands, each in his own time', () => {
  let t = 0
  const v = visit({ aron: () => t % 1.9 < 1.2, joi: () => t % 2.6 < 1.5 }), took = play(v, now => { t = now; return drive({ throttle: +(t % 1.9 < 1.2 || t % 2.6 < 1.5) }) })
  told('two', took)
  assert.equal(v.ends.length, 1)
  assert.deepEqual(v.mission.strays, [])
  v.mission.dispose()
})

for (const [who, seat] of [['Aron', { joi: () => true }], ['Jói', { aron: () => true }]] as const)
  test(who + ' has let go of his key: the game takes it, and both get there', () => {
    const v = visit(seat), took = play(v, () => drive({ throttle: 1 }))
    told(who + ' idle', took)
    assert.equal(v.ends.length, 1)
    assert.deepEqual(v.mission.strays, [])
    v.mission.dispose()
  })

test('W is always the boy, also when the other one has the first seat', () => {
  for (const swapped of [false, true]) {
    const v = visit({ aron: () => true, joi: () => false, swapped })
    for (let i = 0; i < 20; i++) v.mission.update(step, drive({ throttle: 1 }))
    const [a, j] = v.mission.hands.now
    assert.ok(a.held && !a.assisted, 'Aron holds his key'); assert.ok(!j.held && !j.assisted, 'Jói does not')
    v.mission.dispose()
  }
})

test('a hand: one tick for a press, taken after a while of nothing, and given back at the first press', () => {
  const h = new TwoHands(), off: Own = { held: false, steer: 0 }, on: Own = { held: true, steer: .5 }
  const see = (a: Own | undefined, b: Own | undefined) => { h.read(step, [a, b]); h.tick() }
  h.open({ down: 1, up: .5 })
  see(on, off)
  assert.ok(h.now[0].pressed && h.now[0].held && !h.now[1].held); h.tick()
  assert.ok(!h.now[0].pressed && h.now[0].held)
  see(off, off); assert.ok(h.now[0].released); h.tick(); assert.ok(!h.now[0].released)
  let presses = 0, lets = 0
  for (let t = 0; t < patience + 6; t += step) { see(off, on); presses += +h.now[0].pressed; lets += +h.now[0].released }
  assert.ok(h.now[0].assisted && presses >= 3 && lets >= 3, 'it works the key: ' + presses + ' ' + lets)
  see(on, on)
  assert.ok(!h.now[0].assisted && h.now[0].pressed && h.now[0].steer === .5, 'his at once'); h.tick()
  see(off, undefined); see(off, undefined)
  assert.ok(h.now[1].assisted, 'where nobody sits the game does not wait')
  // A film: what was held is up, and pressed anew afterwards.
  see(on, on); h.rest(); h.tick(); assert.ok(!h.now[0].held); see(on, on); assert.ok(h.now[0].pressed)
})

test('a tap is felt once, however fast or slowly the pictures come', () => {
  for (const rate of [24, 30, 60, 90, 144, 240]) {
    const h = new TwoHands(), dt = 1 / rate
    h.open({ down: 1, up: .5 })
    let over = 0, presses = 0, lets = 0, t = 0, taps = 0, was = false
    for (; t < 3; t += dt) {
      const down = t % .5 < .12
      if (down && !was) taps++
      was = down
      h.read(dt, [{ held: down, steer: 0 }, { held: true, steer: 0 }])
      for (over = Math.min(over + dt, .1 + 1 / 120); over >= 1 / 120; over -= 1 / 120) { h.tick(); presses += +h.now[0].pressed; lets += +h.now[0].released }
    }
    assert.deepEqual([presses, lets], [taps, taps], rate + ' pictures a second')
  }
})

test('on one keyboard W is the boy also when Jói has the first seat, and no hand keeps its key when they change', () => {
  let wasd: 'driver' | 'helper' = 'helper'
  const v = visit({ aron: () => false, joi: () => true }), c = v.ctx as unknown as { wasd(): 'driver' | 'helper' }
  // seats: the first seat holds nothing, the second one does; W belongs to the second.
  c.wasd = () => wasd
  for (let i = 0; i < 6; i++) v.mission.update(step, drive())
  assert.ok(v.mission.hands.now[0].held && !v.mission.hands.now[1].held)
  wasd = 'driver'
  for (let i = 0; i < 6; i++) v.mission.update(step, drive())
  assert.ok(!v.mission.hands.now[0].held && v.mission.hands.now[1].held)
  v.mission.dispose()
})

test('part 2 is begun without a look at part 1', () => {
  const v = visit(), n = v.ctx as FieldContext, m = begin(n, false, undefined, 2) as Moka
  assert.equal(m.at, 3); assert.ok(same(m.visit.litres.now(), stands[3]()))
  m.skipTo(2); assert.equal(m.at, 3)
  m.dispose(); v.mission.dispose()
})

test('the very first picture stands where its beat wants it, and does not come flying out of the ground', () => {
  for (const part of [0, 2]) {
    const v = visit(), m = begin(v.ctx, false, undefined, part) as Moka, first = v.lens[0].eye.clone()
    for (let i = 0; i < 12; i++) m.update(step, drive())
    assert.ok(first.length() > 20 && first.distanceTo(v.lens[0].eye) < 6, 'part ' + part + ' ' + first.toArray().map(n => n.toFixed(1)))
    m.dispose(); v.mission.dispose()
  }
})

test('every beat can be begun by itself, is left in the middle, and is played from there to the end', () => {
  for (let n = 0; n < 7; n++) {
    const v = visit(), m = v.mission
    m.skipTo(11 + n)
    assert.equal(m.at, n)
    assert.ok(same(m.visit.litres.now(), stands[n]()))
    for (let t = 0; t < 1.5; t += step) m.update(step, drive({ throttle: 1 }))
    // Away in the middle, and back at its beginning.
    m.skipTo(11 + (n + 3) % 7); m.update(step, drive()); m.skipTo(11 + n)
    assert.ok(same(m.visit.litres.now(), stands[n]()), 'beat ' + (n + 1) + ' begins with what belongs there')
    let t = 0
    for (; t < 200 && m.at === n && m.rest < 0 && !v.ends.length; t += step) m.update(step, drive({ throttle: 1 }))
    assert.ok(t < 200, 'beat ' + (n + 1) + ' comes to its end')
    assert.deepEqual(m.strays, [])
    m.dispose()
  }
})

test('left at any moment of any beat it gives everything back', () => {
  for (let n = 0; n < 7; n++) for (const secs of [0, .4, 3, 11]) {
    const v = visit(), before = 2
    v.mission.skipTo(11 + n)
    for (let t = 0; t < secs; t += step) v.mission.update(step, drive({ throttle: +(t % 2 < 1.2) }))
    v.mission.dispose()
    const left = v.root.children.filter(o => o.name !== 'Guide').map(o => o.name || o.type)
    assert.deepEqual(left, [], 'beat ' + (n + 1) + ' after ' + secs + ' s')
    assert.equal(v.world.children.length, before, 'the ground of the visit and the house of the valley')
    const old = v.world.getObjectByName('Farms · brekka-sheepFront')
    assert.ok(old?.visible, 'and the house of the valley stands there again')
  }
})

test('skip brings every beat to the same end as playing it', () => {
  for (let n = 0; n < 7; n++) {
    const v = visit()
    v.mission.skipTo(11 + n)
    for (let t = 0; t < 2.2 && v.mission.at === n; t += step) v.mission.update(step, drive({ throttle: 1 }))
    if (v.mission.at === n && v.mission.rest < 0 && v.mission.phase === 'drive') {
      const beats = (v.mission as unknown as { beats: { skip(): ReturnType<typeof spread> }[] }).beats
      assert.ok(same(beats[n].skip(), stands[n + 1]()), 'beat ' + (n + 1) + ' skips to its end')
    }
    v.mission.dispose()
  }
})

test('part 1 is kept as soon as its floor is clean; part 2 waits for a press, and not for ever', () => {
  const v = visit(), m = v.mission
  m.skipTo(13)
  assert.equal(m.reached, 0)
  for (let t = 0; t < 90 && m.rest < 0; t += step) m.update(step, drive({ throttle: 1 }))
  assert.ok(m.rest >= 0); assert.equal(m.at, 2); assert.equal(m.reached, 2)
  for (let t = 0; t < 1.6; t += step) m.update(step, drive({ throttle: +(t % .4 < .2) }))
  assert.equal(m.at, 2, 'the last taps of the dance do not drive off')
  for (let t = 0; t < 1; t += step) m.update(step, drive({ throttle: 1 }))
  assert.equal(m.at, 2, 'a key still held from before is no press')
  m.update(step, drive()); m.update(step, drive({ throttle: 1 }))
  assert.equal(m.at, 3); assert.equal(m.reached, 2)
  m.skipTo(20)
  for (let t = 0; t < 10 && m.at === 2; t += step) m.update(step, drive())
  assert.equal(m.at, 3)
  m.dispose()
  const w = visit()
  w.mission.skipTo(2)
  assert.equal(w.mission.at, 3); assert.ok(same(w.mission.visit.litres.now(), stands[3]()))
  w.mission.dispose()
})

test('both parts are one card on the shelf: whoever leaves in part 2 goes on there, and the next time from the beginning', () => {
  const kept = new Map<string, string>(), store = () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }), book = new MissionBook(store)
  const onShelf = () => { const all = shelfCards({ completed: [], stamps: [], lit: [], path: {} as never, missions: [card], book: new MissionBook(store) }).filter(c => c.id === 'moka'); assert.equal(all.length, 1); return all[0] }
  assert.equal(onShelf().resume, false); assert.equal(onShelf().line, tasks[0]())
  book.reach('moka', 2)
  assert.equal(onShelf().line, tasks[3](), 'and it says what comes now')
  assert.equal(onShelf().resume, true); assert.equal(card.later, 2, 'and that is the part he begins anew from the pause')
  assert.notEqual(goText(onShelf()), goText({ resume: false }))
  book.finish('moka')
  assert.equal(onShelf().resume, false); assert.equal(onShelf().done, true)
})

test('the win is written as soon as the wagon is empty: whoever leaves while the flower opens on his nose has it, nothing is left to go on with, and playing on wins nothing twice', () => {
  const kept = new Map<string, string>(), store = () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }), book = new MissionBook(store)
  const v = visit(), m = v.mission, all: boolean[] = [], neighbour = () => (m.visit.field as unknown as { targets: { neighbour: { nosed: number } } }).targets.neighbour
  m.skipTo(16)
  let flower = false, awards = 0
  for (let t = 0; t < 300 && !v.ends.length; t += step) {
    const before = v.won.length
    m.update(step, drive({ throttle: 1 }))
    // As main.ts keeps it: the win when the kit says so, and the part after every picture until the celebration.
    if (v.won.length > before) { awards += +book.finish('moka'); assert.equal(m.at, 5); assert.ok(same(m.visit.litres.now(), stands[6]()), 'all of it lies on the field') }
    if (!v.ends.length && m.reached !== book.part('moka')) book.reach('moka', m.reached)
    all.push(v.won.length ? m.reached === 0 : m.reached === 2); assert.equal(m.playing, 2)
    if (flower || m.at !== 5 || !(neighbour().nosed > 2.1)) continue
    flower = true
    const again = new MissionBook(store)
    assert.ok(again.done('moka'), 'he leaves here, and the card is ticked'); assert.equal(again.part('moka'), 0)
  }
  assert.ok(flower); assert.equal(v.ends.length, 1); assert.deepEqual(v.won, [5]); assert.equal(awards, 1)
  assert.ok(all.every(Boolean), 'the part is kept until the win is')
  m.dispose()
})

test('the pause: it begins the part again that is on the screen, also in the ending, asks for no dance after the dance, and offers no swap', () => {
  const v = visit(), m = v.mission
  assert.equal(m.playing, 0); assert.equal(m.keepsSeats, true)
  m.skipTo(13)
  for (let t = 0; t < 90 && m.rest < 0; t += step) m.update(step, drive({ throttle: 1 }))
  m.update(step, drive())
  assert.equal(m.errand, tasks[3]())
  m.skipTo(17); m.update(step, drive())
  assert.equal(m.playing, 2)
  m.dispose()
})

test('three taps put the sign away only when they are his whose sign it is', () => {
  for (const mine of [false, true]) {
    let down = false
    const v = visit(mine ? { joi: () => down } : { aron: () => down }), m = v.mission, beat = (m as unknown as { beats: { step: () => string, sign?: () => unknown }[] }).beats[4]
    let up: string | undefined
    const { guide } = (m as unknown as { kit: { guide: { step: (id: string, key: object) => void, clear: (all?: boolean) => void } } }).kit, step0 = guide.step.bind(guide), clear0 = guide.clear.bind(guide)
    guide.step = (id, key) => { step0(id, key); up = id }
    guide.clear = all => { up = undefined; clear0(all) }
    m.skipTo(15); beat.step = () => 'playing'; beat.sign = () => ({ sign: 'kick', who: 1 })
    for (let i = 0; i < 6; i++) m.update(step, drive())
    const kick = up
    assert.ok(kick)
    for (let i = 0; i < 60; i++) { down = i % 12 < 5; m.update(step, drive()) }
    assert.equal(up === kick, !mine, mine ? 'his own' : 'the other one taps')
    m.dispose()
  }
})

test('a beat that ends with the wrong litres puts itself right before anybody is told that it is done', () => {
  const v = visit(), m = v.mission, inner = m as unknown as { beats: { step(dt: number, h: unknown): string }[] }, was = console.warn
  m.skipTo(15)
  inner.beats[4].step = () => 'complete'
  let warned = 0
  console.warn = () => { warned++ }
  try { m.update(step, drive()) } finally { console.warn = was }
  assert.equal(warned, 1); assert.equal(m.at, 5); assert.ok(same(m.visit.litres.now(), stands[5]()))
  m.dispose()
})

test('three visits to the same valley leave it as they found it', () => {
  const host = visit(); host.mission.dispose()
  const count = () => { let n = 0; host.world.traverse(() => { n++ }); return n }
  const before = [host.world.children.length, host.root.children.length, count()]
  for (let k = 0; k < 3; k++) {
    const m = begin(host.ctx, false, undefined, k % 2 ? 2 : 0) as Moka
    for (let n = 0; n < 7; n++) { m.skipTo(11 + n); for (let t = 0; t < 1.2; t += 1 / 144) m.update(1 / 144, drive({ throttle: 1 })) }
    m.dispose(); m.dispose()
    assert.deepEqual([host.world.children.length, host.root.children.length, count()], before, 'after visit ' + (k + 1))
  }
})

test('the third visit has as much in the world as the second', () => {
  const count = () => { const v = visit(); play(v, () => drive({ throttle: 1 })); let n = 0; v.world.traverse(() => { n++ }); v.mission.dispose(); let rest = 0; v.world.traverse(() => { rest++ }); return [n, rest] }
  count()
  assert.deepEqual(count(), count())
})

test('the signs: what may be done has its sign for a while, what waits for a press keeps it, and nothing to do has none', () => {
  const v = visit({}), m = v.mission, shown: { id: string, key?: { seat?: string } }[] = [], { guide } = (m as unknown as { kit: unknown }).kit as { guide: { step: (id: string, key: object) => void, clear: (all?: boolean) => void } }
  let up: string | undefined
  const step0 = guide.step.bind(guide), clear0 = guide.clear.bind(guide)
  guide.step = (id, key) => { step0(id, key); up = id; shown.push({ id, key }) }
  guide.clear = all => { up = undefined; clear0(all) }
  let sign: unknown
  const wait = (s: number) => { for (let t = 0; t < s; t += step) m.update(step, drive()) }
  const beat = (m as unknown as { beats: { step: () => string, sign?: () => unknown }[] }).beats[4]
  m.skipTo(15); m.update(step, drive())
  beat.step = () => 'playing'; beat.sign = () => sign
  sign = 'none'; wait(1); assert.equal(up, undefined)
  sign = 'throw'; wait(25); assert.ok(up, 'a moment that waits keeps its sign')
  sign = 'kick'; wait(1); assert.ok(up); const kick = up; wait(12); assert.notEqual(up, kick, 'after ten seconds it has been seen, and the key of the work comes back')
  sign = { sign: 'throw', who: 1 }; wait(1); assert.equal(shown.at(-1)!.key!.seat, 'helper', 'only his')
  sign = { sign: 'throw', who: 0 }; wait(1); assert.equal(shown.at(-1)!.key!.seat, 'driver')
  sign = { sign: 'kick', who: 0, now: true }; wait(.2); assert.equal(shown.at(-1)!.key!.seat, 'driver', 'what counts just now is shown to whoever has seen it for ten seconds already')
  m.dispose()
})

test('it rains only where the sky can clear up again: below High nobody hears a shower under a blue sky', () => {
  for (const light of ['rain', 'day']) {
    const v = visit(), sent: number[] = []
    Object.assign(v.ctx, { light, weather: (k: number) => sent.push(k) })
    v.mission.update(step, drive()); v.mission.skipTo(14); v.mission.update(step, drive())
    assert.deepEqual(sent, light === 'rain' ? [.72, 0] : [0])
    v.mission.dispose()
  }
})

test('whoever taps now and then is never much slower than whoever does nothing: rolling, driving, raising the bed', () => {
  const secs = (at: number, down: (t: number) => boolean) => {
    let t = 0
    const v = visit({ aron: () => down(t), joi: () => down(t) }), m = v.mission
    m.skipTo(11 + at)
    for (; t < 200 && m.at === at; t += step) m.update(step, drive())
    m.dispose()
    return t
  }
  for (const at of [1, 3, 4]) {
    const none = secs(at, () => false), taps = secs(at, t => t % 3.8 < .12)
    assert.ok(taps < none * 1.25, 'beat ' + (at + 1) + ': ' + taps.toFixed(0) + ' s with taps, ' + none.toFixed(0) + ' s without')
  }
})

test('no program of the mission says the same name twice: two who paint the same muck may both have thought of it', () => {
  const v = visit(), seen = new Set<T.Material>()
  v.world.traverse(o => { const m = (o as T.Mesh).material; for (const x of m ? [m].flat() : []) seen.add(x) })
  let read = 0
  for (const m of seen) {
    const lib = (m as T.MeshStandardMaterial).isMeshStandardMaterial ? T.ShaderLib.standard : (m as T.MeshLambertMaterial).isMeshLambertMaterial ? T.ShaderLib.lambert : (m as T.MeshBasicMaterial).isMeshBasicMaterial ? T.ShaderLib.basic : undefined
    if (!lib) continue
    const s = { uniforms: T.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: {} }
    m.onBeforeCompile(s as unknown as T.WebGLProgramParametersWithUniforms, { capabilities: {}, info: {} } as unknown as T.WebGLRenderer)
    for (const code of [s.vertexShader, s.fragmentShader]) {
      const names = [...code.matchAll(/^\s*(?:varying|uniform|attribute)\s+(?:(?:low|medium|high)p\s+)?\w+\s+([^;]+);/gm)].flatMap(x => x[1].split(',').map(n => n.trim().replace(/\[.*/, '')))
      const twice = names.filter((n, i) => names.indexOf(n) !== i)
      assert.deepEqual(twice, [], m.name)
      if (code.length !== lib.vertexShader.length && code.length !== lib.fragmentShader.length) read++
    }
  }
  assert.ok(read > 6, 'the muck and its kin were read: ' + read)
  v.mission.dispose()
})

test('two who tap through the line at the beginning still get the sign, and it leaves each when he has tapped three times', () => {
  let t = 0, aron = false, joi = false
  const v = visit({ aron: () => aron, joi: () => joi }), m = v.mission, { guide } = (m as unknown as { kit: unknown }).kit as { guide: { step: (id: string, key: { seat?: string, press?: string }) => void, clear: (all?: boolean) => void } }
  let up: { id: string, seat?: string } | undefined
  const step0 = guide.step.bind(guide), clear0 = guide.clear.bind(guide), kick = () => up && +up.id.slice(5) >= 100 ? up : undefined
  guide.step = (id, key) => { step0(id, key); up = { id, seat: key.seat } }
  guide.clear = all => { up = undefined; clear0(all) }
  const go = (until: number, a: boolean, b: boolean) => { for (; t < until; t += step) { aron = a && t % .6 < .2; joi = b && t % .6 < .2; m.update(step, drive()); if (t < 4.3) assert.equal(up, undefined, 'at ' + t.toFixed(1)) } }
  m.skipTo(16)
  go(4, true, true); go(5, false, false)
  assert.ok(kick() && !kick()!.seat, 'for both')
  go(7.2, true, false); go(7.4, false, false)
  assert.equal(kick()?.seat, 'helper', 'the boy knows it now')
  go(9.4, false, true); go(9.6, false, false)
  assert.equal(kick(), undefined, 'both know it')
  m.dispose()
})

test('no visit has more than six lines, and two in a row have all seven', () => {
  const store = new Map<string, string>(), had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, s: string) => { store.set(k, s) }, removeItem: (k: string) => { store.delete(k) } } })
  try {
    const all = new Set<string>()
    for (const _ of [0, 1]) {
      const v = visit(), kit = (v.mission as unknown as { kit: { say: (id: string) => unknown } }).kit, say = kit.say.bind(kit), said = new Set<string>()
      kit.say = id => { if (id.startsWith('mk-')) said.add(id); return say(id) }
      play(v, () => drive({ throttle: 1 })); v.mission.dispose()
      console.log('lines', [...said].join()); assert.ok(said.size <= 6, [...said].join()); for (const s of said) all.add(s)
    }
    assert.ok(all.has('mk-1') && all.has('mk-5'))
  } finally { if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete (globalThis as { localStorage?: unknown }).localStorage }
})

test('whatever paint a visit makes is given back when one leaves it, on every quality', () => {
  try {
    for (const quality of ['high', 'medium', 'low'] as const) {
      activateGraphics({ quality })
      const v = visit(), kept = new Map<T.Material, string>()
      let made = 0
      const look = () => v.world.traverse(o => { const { material, customDepthMaterial } = o as T.Mesh; for (const m of [material, customDepthMaterial].flat()) if (m && !seen.has(m)) { seen.add(m); made++; kept.set(m, m.name + ' on ' + o.name); m.addEventListener('dispose', () => kept.delete(m)) } }), seen = new Set<T.Material>()
      for (const part of [0, 11, 12, 13, 20, 14, 15, 16, 17]) {
        if (part) v.mission.skipTo(part)
        for (let i = 0; i < 75; i++) { v.mission.update(step, drive({ throttle: 1 })); if (i % 15 === 0) look() }
      }
      look(); v.mission.dispose()
      assert.ok(made > 100, quality + ': ' + made + ' were seen')
      assert.deepEqual([...kept.values()], [], quality)
    }
  } finally { activateGraphics({ quality: 'low' }) }
})
