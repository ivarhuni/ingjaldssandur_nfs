import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import type { FieldContext } from '../src/field'
import { groundUnder } from '../src/ground-map'
import { MissionKit } from '../src/mission-kit'
import { rockPhysics } from '../src/rock-body'
import { road624 } from '../src/road-624'
import { Grafa } from '../src/missions/grafa/grafa'
import { scoop } from '../src/earth-field'
import { bankHigh } from '../src/missions/grafa/place'
import { readKept, writeKept } from '../src/missions/grafa/kept'

const data = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, text: string) => { data.set(key, text) } } })

function start(resume = false, pedals?: () => readonly [boolean, boolean]) {
  const ground = groundUnder(road624), ends: string[] = []
  const ctx = { root: new T.Group(), hud: {}, track: road624, light: 'day', winter: false, ground, pedals, draw() {}, end(text: string) { ends.push(text) } } as unknown as FieldContext
  return { play: new Grafa(ctx, resume), ends }
}
/** The same dice every time. */
function dice(seed: number) { let a = seed * 7919 + 1; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const drive = (throttle: number, steer = 0) => ({ throttle, steer, brake: 0, boost: false, item: false, handbrake: false, reset: false }) as never
/** How deep the hole goes, and how much earth is gone from it. */
function hole(play: Grafa) {
  const f = play.site.field, at = { u: f.along(play.dig.digger.root.position.x, play.dig.digger.root.position.z), v: f.across(play.dig.digger.root.position.x, play.dig.digger.root.position.z) }
  let gone = 0
  for (let j = 0; j < f.nz; j++) for (let i = 0; i < f.nx; i++) {
    const u = i * f.cell, v = j * f.cell, a = u - at.u, b = v - at.v
    if (Math.abs(a) < 7 && b > 3 && b < 11) gone += Math.max(0, f.natural[j * f.nx + i] + bankHigh(a, b) - f.h[j * f.nx + i]) * f.cell ** 2
  }
  return gone
}

test('W alone fills three lorries, the heap grows, and the mission ends', { timeout: 240_000 }, async () => {
  await rockPhysics()
  dice(1)
  const { play, ends } = start(), step = 1 / 30, lines: string[] = [], log = (...a: unknown[]) => { lines.push(a.join(' ')) }
  let t = 0, third = 0, state = '', deep = [0]
  const load = scoop(), brown: string[] = []
  const scoops: number[] = []
  let rested = 0
  while (play.phase !== 'done' && t < 330) {
    play.update(step, drive(1)); t += step
    const now = play.haul.state + ' ' + play.haul.heaped + ' ' + play.haul.buckets
    if (now !== state && play.haul.state === 'goes') { scoops.push(play.haul.buckets); play.haul.lorry.box.taste(load); brown.push([...load.mix].map(v => v.toFixed(2)).join(' ')); assert.ok(load.mix[1] + load.mix[2] > .5 && load.mix[3] < .4, 'the lorry carries gravel, soil, clay, stone ' + brown.at(-1)) }
    if (play.haul.state === 'tips' && !play.haul.stay) rested = Math.max(rested, Math.abs(play.dig.digger.look - play.shift.plan.rest))
    if (now !== state) { state = now; log(t.toFixed(1), now, play.shift.state, 'bucket', play.dig.full.toFixed(2), 'lorry', play.haul.lorry.load.toFixed(2), 'hole', hole(play).toFixed(1)); if (play.haul.waits) deep.push(hole(play)) }
    if (process.env.GRAFA_LOG && Math.round(t * 30) % 15 === 0) log(' ', t.toFixed(1), play.shift.state, play.dig.mode, play.dig.digger.tool, 'look', (play.dig.digger.look - play.dig.digger.heading).toFixed(2), 'r', play.dig.digger.r.toFixed(2), 'y', play.dig.digger.y.toFixed(2), 'full', play.dig.full.toFixed(2), 'pieces', play.rocks.pieces.map(p => p.state[0] + p.volume.toFixed(1) + '@' + p.at.distanceTo(play.dig.digger.root.position).toFixed(0)).join(' '))
    if (!third && play.haul.heaped === 2 && play.haul.state === 'goes') third = t
  }
  log('third full after', third.toFixed(1), 'end', t.toFixed(1), ends)
  if (process.env.GRAFA_LOG) writeFileSync(process.env.GRAFA_LOG, lines.join('\n'))
  assert.equal(play.phase, 'done')
  assert.equal(ends.length, 1)
  assert.deepEqual(readKept(), { loads: 0, done: true })
  assert.ok(third > 90 && third < 240, 'the third lorry was full after ' + third.toFixed(0) + ' s')
  // The later loads go quicker than the first: no load of a minute and more, and never more scoops than it takes.
  assert.ok(t > 150 && t < 200, 'the whole of it took ' + t.toFixed(0) + ' s')
  assert.equal(scoops[1], 3, 'the second lorry goes after three good buckets: ' + scoops)
  // Three lorries of earth and stones, and each time the hole is deeper.
  assert.ok(deep.at(-1)! > 6.5, 'the hole ' + deep.at(-1)!.toFixed(1))
  assert.ok(deep.every((d, i) => !i || d > deep[i - 1] - .05), 'the hole grew ' + deep.map(d => d.toFixed(1)).join(' '))
  // Every boulder fell apart, and pieces of them went away with the lorry.
  assert.ok(play.rocks.pieces.every(p => !p.tough), 'a boulder still stands')
  const lie = play.rocks.pieces.filter(p => p.state !== 'gone').map(p => p.at.distanceTo(play.dig.digger.root.position)), far = lie.filter(d => d > 50).length
  assert.ok(far >= 6 && far === lie.length, far + ' pieces lie at the heap, and beside the digger ' + (lie.length - far))
  // What it dug is as brown as the bank, and the arm did not hang over the road while the lorry was away.
  assert.equal(brown.length, 3)
  assert.ok(rested < .7, 'the arm was ' + rested.toFixed(2) + ' away from its rest')
  // Nothing hangs in the air, and nothing lies on the digger.
  assert.equal(play.site.fall.count, 0)
  assert.ok(play.dig.full < .02, 'the bucket is empty')
  play.dispose()
})
test('whoever steers and taps all the time still gets the lorry full', { timeout: 240_000 }, async () => {
  await rockPhysics()
  dice(2)
  const { play } = start(), step = 1 / 30
  let t = 0
  for (; play.haul.waits && t < 200; t += step) play.update(step, drive(Math.sin(t * 2.3) + Math.sin(t * .9) > 0 ? 1 : 0, Math.sin(t * .7) > .2 ? 1 : Math.sin(t * .31) > .3 ? -1 : 0))
  assert.equal(play.haul.state, 'goes', 'after ' + t.toFixed(0) + ' s the lorry has ' + play.haul.buckets + ' buckets, the arm ' + play.dig.mode)
  assert.ok(play.haul.lorry.load > 2, 'it drives off with ' + play.haul.lorry.load.toFixed(1))
  play.dispose()
})
test('whoever leaves after two loads finds the hole, the heap and the lorry as they were', { timeout: 240_000 }, async () => {
  await rockPhysics()
  dice(3)
  writeKept({ loads: 2, done: false })
  const { play } = start(true), { play: anew } = start()
  assert.equal(play.haul.heaped, 2)
  assert.equal(anew.haul.heaped, 0)
  assert.ok(hole(play) > hole(anew) + 3, 'the hole ' + hole(play).toFixed(1))
  const high = (p: Grafa) => { const f = p.site.field; let top = 0; for (let k = 0; k < f.h.length; k++) if (k % f.nx * f.cell > f.along(p.dig.digger.root.position.x, p.dig.digger.root.position.z) + 40) top = Math.max(top, f.h[k] - f.natural[k]); return top }
  assert.ok(high(play) > 1 && high(anew) < .1, 'the heap ' + high(play).toFixed(1))
  let t = 0
  for (; play.phase !== 'done' && t < 150; t += 1 / 30) play.update(1 / 30, drive(1))
  assert.equal(play.phase, 'done')
  play.dispose(); anew.dispose()
})
test('the third load is a win at once, before the loads are cleared, and only once', { timeout: 240_000 }, async () => {
  await rockPhysics()
  dice(4)
  writeKept({ loads: 2, done: false })
  const ground = groundUnder(road624), won: { score?: number, loads: number, phase: string }[] = []
  const ctx = { root: new T.Group(), hud: {}, track: road624, light: 'day', winter: false, ground, draw() {}, end() {} } as unknown as FieldContext
  ctx.kit = new MissionKit(ctx, { id: 'grafa', title: '', won: score => { won.push({ score, loads: readKept().loads, phase: play.phase }) } })
  const play = new Grafa(ctx, true)
  let t = 0
  for (; play.haul.heaped < 3 && t < 150; t += 1 / 30) play.update(1 / 30, drive(1))
  assert.deepEqual(won, [{ score: 3, loads: 2, phase: 'drive' }], 'whoever leaves now has it')
  assert.deepEqual(readKept(), { loads: 0, done: true })
  for (; play.phase !== 'done' && t < 170; t += 1 / 30) play.update(1 / 30, drive(1))
  assert.equal(play.phase, 'done')
  assert.equal(won.length, 1)
  play.dispose()
})
test('begun anew is begun anew, also for whoever leaves before the first load', async () => {
  await rockPhysics()
  writeKept({ loads: 2, done: true })
  start().play.dispose()
  assert.deepEqual(readKept(), { loads: 0, done: true })
})
// Nobody touches a key; two people hold theirs; and only the first of two does.
for (const [name, throttle, pedals] of [['with no key at all', 0, undefined], ['with two people', 1, () => [true, true] as const], ['with a second one who does nothing', 1, () => [true, false] as const]] as const) test(name + ' it comes to its end', { timeout: 240_000 }, async () => {
  await rockPhysics()
  dice(4)
  const { play, ends } = start(false, pedals)
  let t = 0
  for (; play.phase !== 'done' && t < 640; t += 1 / 30) play.update(1 / 30, drive(throttle))
  assert.equal(play.phase, 'done', 'after ' + t.toFixed(0) + ' s: ' + play.haul.state + ' ' + play.haul.heaped)
  assert.equal(ends.length, 1)
  play.dispose()
})
