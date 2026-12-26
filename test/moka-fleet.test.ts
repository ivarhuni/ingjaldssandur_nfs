import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import type { FieldContext } from '../src/field'
import { Drive } from '../src/missions/moka/drive'
import { Fleet } from '../src/missions/moka/fleet'
import { Ledger, loaded, tipped } from '../src/missions/moka/litres'
import { humps, Route } from '../src/missions/moka/route'
import { both, type Beat, type Hand, type View, type Visit, type Who } from '../src/missions/moka/stage'
import { Tip } from '../src/missions/moka/tip'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'

const land = terrainFor(road624)
function visit(alone = false) {
  const heard: string[] = [], root = new T.Group(), ctx = { root, ground: land.height, winter: false } as unknown as FieldContext
  const note = (from: string) => new Proxy({}, { get: (_, name) => (...a: unknown[]) => { heard.push([from, String(name), ...a.map(x => typeof x === 'number' ? +x.toFixed(2) : typeof x === 'string' ? x : '')].join(' ')) } })
  const field = { dock: (w: Who) => w ? { x: 140.1, z: -8, yaw: Math.PI / 2 } : { x: 151.9, z: -8, yaw: -Math.PI / 2 }, inlet: (o: T.Vector3) => o.set(146, land.height(146, -8) + 2.1, -8), heap: { x: 141.5, z: -12.6 }, impact: (n: number) => { heard.push('wagon ' + n) } }
  const fleet = new Fleet(ctx, 2), v = { ctx, kit: note('kit'), sound: note('sound'), litres: new Ledger(loaded()), fleet, field, alone, turn: 1, rich: 2 } as unknown as Visit
  return { v, fleet, heard }
}
const hand = (held: boolean, pressed = false, steer = 0, assisted = false): Hand => ({ held, pressed, released: false, steer, assisted, works: held })
/** Plays a beat to its end and says how many seconds it took. */
function play(beat: Beat, v: Visit, fleet: Fleet, keys: (t: number) => readonly [boolean, boolean], hz = 120, each?: (t: number, view: View) => void, help = false) {
  const out: View = { eye: new T.Vector3(), aim: new T.Vector3(), fov: 50 }
  beat.enter(v, v.litres.now())
  let was: readonly [boolean, boolean] = [false, false]
  for (let i = 0; i < 400 * 120; i++) {
    const t = i / 120, k = keys(t)
    const said = beat.step(1 / 120, [hand(k[0], k[0] && !was[0]), hand(k[1], k[1] && !was[1], 0, help)])
    was = k; v.litres.check()
    if (i % Math.round(120 / hz) === 0) { beat.draw(1 / hz); fleet.update(1 / hz); beat.lens(out); for (const n of [...out.eye.toArray(), ...out.aim.toArray(), out.fov]) assert.ok(Number.isFinite(n)); each?.(t, out) }
    if (said === 'complete') return t
  }
  throw Error('never complete')
}

test('the way lies on the land, keeps clear of houses, water and the field, and its humps grow', () => {
  const r = new Route(land.height), p = { x: 0, y: 0, z: 0, yaw: 0 }
  assert.ok(r.length > 560 && r.length < 680)
  for (let s = 0; s <= r.length; s += 2) for (const right of [-4.3, 0, 4.3]) {
    r.at(s, right, p)
    assert.ok(p.y > land.height(p.x, p.z) - .02, 'under the land at ' + s)
    assert.ok(land.riverDistance(p.x, p.z) > 14, 'in the river at ' + s)
    assert.ok(!(p.x > 58 && p.x < 137 && p.z > -1 && p.z < 45), 'on the field at ' + s)
    if (!right) assert.ok(Math.abs(r.bend(s)) < 1 / 14, 'too tight at ' + s)
  }
  assert.ok(humps[0].high < humps[1].high && humps[1].high < humps[2].high)
})
for (const [name, keys] of [['both hold', () => [true, true]], ['one holds', () => [true, false]], ['the other holds', () => [false, true]], ['nobody holds', () => [false, false]], ['they tap', (t: number) => [t % 1 < .4, t % 1.7 < .9]]] as const)
  test('the drive: ' + name, () => {
    const { v, fleet, heard } = visit(), drive = new Drive()
    drive.ready(v)
    let flown = 0, high = 0, apart = 0, near = 1e9
    const secs = play(drive, v, fleet, keys as unknown as (t: number) => readonly [boolean, boolean], 60, (t, view) => {
      const [a, b] = fleet.trucks, over = [a, b].map(x => x.rig.root.position.y - fleet.route.high(x.s, x.right))
      if (over[0] > .7 && over[1] > .7) flown += 1 / 60
      high = Math.max(high, Math.min(a.lift, b.lift)); apart = Math.max(apart, Math.abs(a.s - b.s))
      for (const x of [a, b]) { x.rig.root.updateMatrixWorld(true); const p = x.rig.root.worldToLocal(view.eye.clone()); if (Math.abs(p.x) < 1.7 && Math.abs(p.z) < 4.7 && p.y < 4.2) near = Math.min(near, t) }
    })
    console.log(name, secs.toFixed(1), 's, both in the air', flown.toFixed(2), 'loads', high.toFixed(2), 'apart', apart.toFixed(1))
    assert.equal(near, 1e9, 'the lens goes through a lorry')
    assert.ok(secs > 45 && secs < (name === 'nobody holds' ? 130 : 90))
    assert.ok(flown > 1.1 && high > 2.2 && apart < 13)
    assert.deepEqual(heard.filter(h => /^sound splat [\d.]+/.test(h) && +h.split(' ')[2] > 1.2 || h.startsWith('sound splat 1.5')).map(h => +h.split(' ')[2] - (+h.split(' ')[2] % 1 === .5 && +h.split(' ')[2] > 2 || [3.6, 6].includes(+h.split(' ')[2]) ? 1 : 0)).map(n => +n.toFixed(2)), [1.5, 1.5, 2.6, 2.6, 5, 5])
    assert.equal(heard.filter(h => /^sound flap -?0\.2/.test(h)).length, 2)
    assert.ok(heard.filter(h => h.startsWith('kit say')).every(h => h === 'kit say mk-5'))
    assert.deepEqual(drive.leave(), loaded())
    fleet.dispose()
  })
for (const [name, alone, keys] of [['both', false, () => [true, true]], ['the boy alone', true, (t: number) => [t > 4, true]], ['one after the other', false, (t: number) => [t > 3, t > 9]]] as const)
  test('the tip: ' + name, () => {
    const { v, fleet, heard } = visit(alone), tip = new Tip()
    tip.ready(v)
    const secs = play(tip, v, fleet, keys as unknown as (t: number) => readonly [boolean, boolean], 60)
    console.log(name, secs.toFixed(1), heard.filter(h => /splat|wagon|silence/.test(h)).join(' | '))
    assert.deepEqual(tip.leave(), tipped())
    assert.ok(secs > 8 && secs < 25)
    fleet.dispose()
  })
test('every press throws one over, his grandfather answers, and two at once meet in the air', () => {
  const thrown = (h: string) => h.startsWith('sound toss'), caught = (h: string) => /^sound splat 0\.(55|83)/.test(h)
  { const { v, fleet, heard } = visit(true), drive = new Drive(); drive.ready(v)
    play(drive, v, fleet, t => [t % 3 < 2.6, true], 60, undefined, true)
    const boy = heard.filter(h => h.startsWith('sound toss 0')).length, man = heard.filter(h => h.startsWith('sound toss 1')).length
    console.log('thrown', boy, 'and back', man, 'caught', heard.filter(caught).length)
    assert.ok(boy >= 7 && man >= 6 && Math.abs(boy - man) <= 2); fleet.dispose() }
  { const { v, fleet, heard } = visit(), drive = new Drive(); drive.ready(v)
    play(drive, v, fleet, t => [t % 4 > .2, t % 4 > .5], 60)
    const n = heard.filter(caught).length
    assert.ok(heard.includes('sound flap 0') && n >= 8 && n <= heard.filter(thrown).length, 'they never met'); fleet.dispose() }
})
test('the boy puts it on the glass himself, at once', () => {
  const { v, fleet, heard } = visit(), drive = new Drive(); drive.ready(v)
  let asked = -1, hit = -1, seen = false
  const d = drive as unknown as { offer?: { by: number } }
  play(drive, v, fleet, t => { if (d.offer?.by === 0 && asked < 0) asked = t; return [asked < 0 || t < asked + .3 || t > asked + .5, true] }, 60, t => { if (!seen && heard.some(h => h.startsWith('sound flap'))) { seen = true; hit = t } })
  assert.ok(asked > 0 && hit - asked < 2.4, 'after ' + (hit - asked)); fleet.dispose()
})
test('left in the middle, everything is where it ends', () => {
  const { v, fleet } = visit(), drive = new Drive(), tip = new Tip()
  drive.ready(v); tip.ready(v); drive.enter(v, v.litres.now()); for (let i = 0; i < 900; i++) drive.step(1 / 120, [hand(true), hand(true)])
  assert.deepEqual(drive.skip(), loaded())
  tip.enter(v, v.litres.now()); for (let i = 0; i < 700; i++) tip.step(1 / 120, [hand(true), hand(true)])
  assert.deepEqual(tip.skip(), tipped())
  for (const w of both) { fleet.trucks[w].rig.update(1 / 60, 0, 0); assert.ok(Math.abs(fleet.trucks[w].rig.bed.rotation.x) < 1e-6) }
})
test('whoever takes his key back throws himself: no answer is thrown for him', () => {
  const { v, fleet, heard } = visit(), drive = new Drive(); drive.ready(v); drive.enter(v, v.litres.now())
  for (let i = 0; i < 12 * 120; i++) drive.step(1 / 120, [hand(true, false, 0, i < 6 * 120 + 30), hand(true, i === 6 * 120)])
  assert.equal(heard.filter(h => h.startsWith('sound toss 1')).length, 1)
  assert.equal(heard.filter(h => h.startsWith('sound toss 0')).length, 0); fleet.dispose()
})
test('three quick throws get three answers', () => {
  const { v, fleet, heard } = visit(true), drive = new Drive(); drive.ready(v); drive.enter(v, v.litres.now())
  for (let i = 0; i < 9 * 120; i++) drive.step(1 / 120, [hand(true, i >= 720 && i < 860 && i % 45 === 0), hand(true, false, 0, true)])
  const n = (w: number) => heard.filter(h => h.startsWith('sound toss ' + w)).length
  assert.ok(n(0) >= 3); assert.equal(n(1), n(0)); fleet.dispose()
})
test('a load feels the same at 30, 60 and 144 pictures a second', () => {
  const felt = [30, 60, 144].map(hz => {
    const { v, fleet } = visit(), drive = new Drive(); drive.ready(v); drive.enter(v, v.litres.now())
    let sum = 0, top = 0, ticks = 0
    const load = fleet.trucks[0].load, push = load.push.bind(load)
    load.push = (x: number, y: number, z: number) => { const a = Math.hypot(x, z); sum += a / hz; top = Math.max(top, a); push(x, y, z) }
    for (let i = 1; i <= 8 * hz; i++) { while (ticks < Math.floor(i / hz * 120)) { drive.step(1 / 120, [hand(true), hand(true)]); ticks++ } drive.draw(1 / hz); fleet.update(1 / hz) }
    fleet.dispose(); return { sum, top }
  })
  console.log('felt', felt.map(f => f.sum.toFixed(1) + ' / ' + f.top.toFixed(1)).join(' | '))
  for (const f of felt) assert.ok(Math.abs(f.sum - felt[1].sum) < .1 * felt[1].sum)
})
test('nobody waits in vain at the tip: the mate who is half way up is waited for, one who lets go is not', () => {
  for (const lets of [false, true]) {
    const { v, fleet, heard } = visit(), tip = new Tip(); tip.ready(v); tip.enter(v, v.litres.now())
    let t = 0
    while (tip.step(1 / 120, [hand(t < 4.6), hand(t > 3.4 && !(lets && t > 4.9))]) !== 'complete' && t < 30) { t += 1 / 120; if (lets && t > 12) break }
    const falls = heard.filter(h => /^sound splat (5|7)/.test(h))
    console.log('lets go', lets, t.toFixed(1), falls.join(' | '))
    assert.ok(lets ? falls[0] === 'sound splat 5 0' : falls[0] === 'sound splat 7 0'); fleet.dispose()
  }
})
test('a press while the load is out of its bed sends it higher and brings it down harder; no press is lost', () => {
  const go = (kick: boolean) => {
    const { v, fleet, heard } = visit(true), drive = new Drive(), tops: number[] = [], d = drive as unknown as { hop: unknown[], fly: number }; drive.ready(v); drive.enter(v, v.litres.now())
    let top = 0, fresh = true, over = false
    for (let i = 0; i < 90 * 120 && !over; i++) {
      const out = !!d.hop[0] || d.fly > .1 && d.fly < .5, press = kick && out && fresh; if (press) fresh = false
      over = drive.step(1 / 120, [hand(true, press), hand(true, false, 0, true)]) === 'complete'
      top = Math.max(top, fleet.trucks[0].lift); if (!fleet.trucks[0].lift && top) { tops.push(top); top = 0; fresh = true }
    }
    fleet.dispose()
    return { tops, hits: heard.filter(h => h.startsWith('sound splat')).map(h => +h.split(' ')[2]).filter(n => n > 1.4) }
  }
  const plain = go(false), kicked = go(true)
  assert.deepEqual(plain.hits, [1.5, 1.5, 2.6, 2.6, 5, 5]); assert.deepEqual(kicked.hits, [2.5, 2.5, 3.6, 3.6, 6, 6])
  for (const k of [0, 1, 2]) assert.ok(kicked.tops[k] > plain.tops[k] * 1.2, plain.tops + ' / ' + kicked.tops)
})
test('at every hump and at the great lip the key says now, and a press a little before is no less than one in time', () => {
  for (const alone of [true, false]) {
    const { v, fleet, heard } = visit(alone), drive = new Drive(), d = drive as unknown as { hop: unknown[], fly: number, foot: number[], mid: number }; drive.ready(v); drive.enter(v, v.litres.now())
    let shown = false, times = 0, before = 0, pressed = false
    for (let i = 0; i < 90 * 120; i++) {
      const s = drive.sign(), now = typeof s === 'object' && s.sign === 'kick', out = !!d.hop[0] || d.fly >= 0
      if (now && !shown) { times++; pressed = false }
      shown = now
      // As soon as he sees it: the load still lies in its bed.
      const press = now && !pressed; if (press) { pressed = true; if (!out) before++ }
      if (now) assert.ok((s as { now?: boolean }).now)
      if (drive.step(1 / 120, [hand(true, press), hand(true, press && !alone, 0, alone)]) === 'complete') break
    }
    console.log('now', times, 'before it leaves', before)
    // Two whose lorries are not side by side may each have a moment of his own.
    assert.ok(alone ? times === 3 : times >= 3 && times <= 6, times + ' times'); assert.equal(before, times)
    assert.deepEqual(heard.filter(h => h.startsWith('sound splat')).map(h => +h.split(' ')[2]).filter(n => n > 1.4), [2.5, 2.5, 3.6, 3.6, 6, 6])
    fleet.dispose()
  }
})
test('an answer that falls due on a hump is kept and thrown after it', () => {
  const { v, fleet, heard } = visit(true), drive = new Drive(), d = drive as unknown as { mid: number, slapped: boolean }; drive.ready(v); drive.enter(v, v.litres.now())
  let thrown = false
  for (let i = 0; i < 40 * 120; i++) { const now: boolean = !thrown && d.mid > humps[0].s - 8; thrown ||= now; drive.step(1 / 120, [hand(true, now), hand(true, false, 0, true)]) }
  assert.equal(heard.filter(h => h.startsWith('sound toss 0')).length >= 1, true)
  assert.ok(heard.filter(h => h.startsWith('sound toss 1')).length >= 2, 'his answer and his joke'); fleet.dispose()
})
