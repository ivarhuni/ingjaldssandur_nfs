import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { aurora } from '../src/aurora'
import { deep, farthest, floors, highest, lean, lowest, nearest, weights } from '../src/aurora-field'
import { gatherLight, layLight, noLight, plainLight, snowyLight } from '../src/aurora-light'
import { AuroraMood, actAt, arcCount } from '../src/aurora-mood'
import { auroraRace } from '../src/aurora-race'
import { activateGraphics, holdGraphics } from '../src/graphics'
import { auroraSlot, lampNumber } from '../src/lamp-light'
import { makeSky } from '../src/sky'
import { racingTracks } from '../src/tracks'

test('a night opens pale, breaks out within a minute and never stops changing', () => {
  for (let seed = 0; seed < 60; seed++) {
    assert.equal(actAt(seed, 0).act, 'pale')
    const acts = Array.from({ length: 300 }, (_, t) => actAt(seed, t).act)
    assert.ok(acts.indexOf('storm') < 60, 'outbreak at ' + acts.indexOf('storm'))
    for (const act of ['dance', 'storm', 'after'] as const) assert.ok(acts.filter(a => a === act).length > 15, act)
    assert.deepEqual(actAt(seed, 77.7), actAt(seed, 77.7))
  }
  assert.notDeepEqual(actAt(1, 60), actAt(2, 60))
})

test('ninety seconds lie between two outbreaks of a night, and it draws no pictures', () => {
  for (let seed = 0; seed < 977; seed += 7) {
    const starts: number[] = []
    for (let t = 0, was = 'pale'; t < 700; t += .25) { const { act } = actAt(seed, t); if (act === 'storm' && was !== 'storm') starts.push(t); was = act }
    assert.ok(starts.length >= 5, 'it stays alive: ' + starts)
    starts.slice(1).forEach((t, i) => assert.ok(t - starts[i] >= 90, seed + ': ' + (t - starts[i])))
  }
  const sky = makeSky(racingTracks[0], 'aurora'), camera = new T.PerspectiveCamera()
  for (let i = 0; i < 900; i++) sky.update(.1, camera)
  assert.equal(sky.root.children.filter(o => o.name === 'Signs of the aurora').length, 0)
  ;((sky.root.children[0] as T.Mesh).material as T.Material).dispose()
})

test('a jump lights the sky at the same moment of its flight at 30 and at 120 pictures a second', () => {
  const lit = (hz: number) => {
    const mood = new AuroraMood(3), race = { countdown: 0, position: 1, lap: 1, player: { boost: false, finished: null } }
    aurora.under(mood)
    let at = 0, times = 0
    for (let i = 1; i <= 2 * hz; i++) { mood.flash = 0; auroraRace([race], [2], 1 / hz); if (mood.flash) { at ||= i / hz; times++ } }
    aurora.left(mood)
    assert.equal(times, 1, 'once a jump')
    return at
  }
  assert.ok(Math.abs(lit(30) - lit(120)) <= 1 / 30, lit(30) + ' and ' + lit(120))
  assert.ok(Math.abs(lit(60) - 50 / 60) < .02)
})

test('the curtains are never still, never dark and never blinding', () => {
  const mood = new AuroraMood(24)
  let was = mood.waves.map(w => w.z).join()
  for (let i = 0; i < 60 * 180; i++) {
    mood.step(1 / 60)
    assert.ok(mood.bright > .25 && mood.bright < 1.6, 'bright ' + mood.bright)
    if (i % 60 === 0) { const now = mood.waves.map(w => w.z).join(); assert.notEqual(now, was); was = now }
    for (const v of [...mood.arcs, ...mood.pulse, ...mood.waves, mood.sway]) assert.ok(Number.isFinite(v.x + v.y + v.z + v.w))
  }
  assert.equal(mood.arcs.length, arcCount)
  // The arcs keep their order from north to south.
  for (let i = 1; i < arcCount; i++) assert.ok(mood.arcs[i].x > mood.arcs[i - 1].x + .5)
})

test('a win sets the sky alight for some seconds, nitro as long as it burns, and Retry starts the same night again', () => {
  const mood = new AuroraMood(7), calm = new AuroraMood(7), first = JSON.stringify(mood)
  aurora.under(mood)
  aurora.surge()
  mood.step(1 / 60); calm.step(1 / 60)
  assert.ok(mood.bright > calm.bright + .9 && mood.quick > calm.quick)
  for (let i = 0; i < 60 * 9; i++) { mood.step(1 / 60); calm.step(1 / 60) }
  assert.ok(mood.bright - calm.bright < .05)
  aurora.lift(1)
  for (let i = 0; i < 60; i++) { mood.step(1 / 60); calm.step(1 / 60) }
  assert.ok(mood.bright > calm.bright * 1.2 && mood.flow > calm.flow)
  aurora.lift(0)
  mood.reset()
  assert.equal(JSON.stringify(mood), first)
  aurora.left(calm)
  assert.ok(aurora.awake)
  aurora.left(mood)
  assert.ok(!aurora.awake)
  aurora.surge() // by day nobody minds
})

test('the sky answers the start, the nitro and the finish of a race once each', () => {
  const mood = new AuroraMood(3), player = { boost: false, finished: null as number | null }, race = { countdown: 2, position: 1, lap: 1, player }
  aurora.under(mood)
  auroraRace([race])
  assert.equal(mood.flash, 0)
  race.countdown = 0
  auroraRace([race])
  assert.equal(mood.flash, .8)
  mood.flash = 0
  auroraRace([race])
  assert.equal(mood.flash, 0)
  race.lap = 2
  auroraRace([race])
  assert.equal(mood.flash, .55)
  mood.flash = 0
  player.finished = 81
  auroraRace([race, undefined])
  assert.equal(mood.flash, 1.5)
  mood.flash = 0
  auroraRace([race, undefined])
  assert.equal(mood.flash, 0)
  aurora.left(mood)
})

test('every height of a curtain has its colour: pink at the foot, green, violet, red', () => {
  const all = weights(), share = (c: readonly number[]) => c.map(x => x / Math.max(1e-9, c[0] + c[1] + c[2]))
  const at = (h: number) => all.reduce((a, b) => Math.abs(Math.exp(a[0]) - h) < Math.abs(Math.exp(b[0]) - h) ? a : b)
  assert.ok(share(at(1.08)[2])[1] > .6, 'green')
  const violet = share(at(2)[3])
  assert.ok(violet[2] > violet[1] && violet[2] > violet[0], 'violet')
  assert.ok(share(at(3.6)[3])[0] > share(at(2)[3])[0], 'redder up there')
  assert.ok(share(at(.975)[4])[0] > .5, 'pink')
  for (const [log, floor, ...lights] of all) {
    assert.ok(log < highest - lowest && floor < floors.length)
    for (const light of lights) for (const c of light) assert.ok(Number.isFinite(c) && c >= 0)
  }
  // Each height takes over where the one before ends, one texel of its map at a time: no rungs.
  const texel = (farthest - nearest) / deep
  all.slice(1).forEach(([log, floor], i) => {
    const [before, last] = all[i], half = (n: number) => texel * deep / floors[n] / 2
    assert.ok(Math.abs(log - half(floor) - (before + half(last))) < 1e-9)
  })
  // The lines of the field meet south of overhead (south is +z).
  assert.ok(lean[1] > .15 && lean[1] < .35)
})

test('a slope that looks at the bright side of the sky gets more of its light', () => {
  const windows = new Uint8Array(16 * 8 * 4)
  // Green in the north, low.
  for (let y = 1; y < 4; y++) for (const x of [0, 1, 14, 15]) windows[(y * 16 + x) * 4 + 1] = 200
  const by = gatherLight(windows), on = (x: number, y: number, z: number) => x * by[4] + y * by[5] + z * by[6] + by[7]
  assert.ok(on(0, 0, -1) > 3 * Math.max(0, on(0, 0, 1)))
  assert.ok(on(0, 1, 0) > 0)
  // A breath of green on white and blue snow: the eye keeps some of the colour and sees the rest as silver.
  assert.ok(by[7] > 1.3 * by[3] && by[7] > by[11] && by[11] > by[3] && by[3] > 0)
  layLight(plainLight, 1, 0, 0)
  assert.ok(lampNumber(auroraSlot + 1, 3) > 0)
  noLight()
  assert.equal(lampNumber(auroraSlot + 1, 3), 0)
})

test('the northern lights tint the snow of Medium and Low and do not paint it', t => {
  t.after(holdGraphics())
  const lamp = (c: number) => lampNumber(auroraSlot + c, 3), camera = new T.PerspectiveCamera()
  const bright = (by: ArrayLike<number>, i: number) => .2126 * by[i] + .7152 * by[4 + i] + .0722 * by[8 + i]
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(bright(snowyLight, i) - bright(plainLight, i)) <= .05 * Math.abs(bright(plainLight, i)), 'as much light as before')
  for (const quality of ['medium', 'low'] as const) for (const winter of [false, true]) {
    activateGraphics({ quality })
    const sky = makeSky(racingTracks[0], 'aurora', winter)
    sky.update(1 / 60, camera)
    // On snow the blue leads, as in every night, and green comes after it. On grass the green may lead.
    if (winter) assert.ok(lamp(2) > lamp(1) && lamp(1) < 2.2 * lamp(0), quality + ': ' + [0, 1, 2].map(lamp).join(' '))
    else assert.ok(lamp(1) > 2 * lamp(2), quality)
    ;((sky.root.children[0] as T.Mesh).material as T.Material).dispose()
  }
})

test('a night sky lights the land, a day leaves nothing of it', () => {
  const track = racingTracks[0], camera = new T.PerspectiveCamera(), night = makeSky(track, 'aurora'), day = makeSky(track, 'day')
  night.update(1 / 60, camera)
  assert.ok(aurora.awake)
  day.update(1 / 60, camera)
  assert.equal(lampNumber(auroraSlot + 1, 3), 0)
  for (const sky of [night, day]) ((sky.root.children[0] as T.Mesh).material as T.Material).dispose()
  assert.ok(!aurora.awake)
})
