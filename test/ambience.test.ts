import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { momentarySeries } from '../scripts/sound-lab/metrics'
import { airstrip } from '../src/airstrip'
import { Ambience, ambienceMegabytes, bakeThunder, callOf, drivingDb, levels, quietMetres } from '../src/ambience'
import { sirenLines, tell } from '../scripts/sound-lab/siren'
import { bakeBed, bedIds, bedLufs, bubbleHz } from '../src/ambience-beds'
import { hourOf, moods, places, survey, type Hour } from '../src/ambience-places'
import { call, creatureRate, creatures, takesEach } from '../src/creature-voices'
import { cryOut, grazing, leaveWorld, placeEar, ear, ring, type Ear } from '../src/ear'
import { hear } from '../src/hearing'
import { road624 } from '../src/road-624'
import { allBaked, baking, finish } from '../src/sound-kernel'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { asNode, fakeAudio, type FakeNode } from './fake-audio'

baking.budgetMs = Infinity
const hours: readonly Hour[] = ['day', 'sunset', 'aurora', 'rain', 'winter']
const brekka = tracks.find(t => t.id === 'brekka')!, saebol = tracks.find(t => t.id === 'saebol')!, airport = tracks.find(t => t.id === 'airport')!

test('every place has its own sound in every light and weather', () => {
  for (const place of places) {
    const seen = new Set<string>()
    for (const hour of hours) {
      const {beds, guests} = moods[place][hour], ids = Object.keys(beds)
      assert.ok(ids.length >= 1 && ids.length <= 4, `${place} ${hour}`)
      assert.ok(ids.every(id => (bedIds as string[]).includes(id)))
      seen.add(JSON.stringify(moods[place][hour]))
      for (const g of guests) {
        assert.ok(creatures.includes(g.who))
        assert.ok(g.every[0] >= 20 && g.every[1] > g.every[0], g.who + ' calls too often')
        assert.ok(g.from[1] > g.from[0] && g.up[1] >= g.up[0])
      }
    }
    assert.equal(seen.size, hours.length, place)
  }
  // No bed was made for nothing.
  const used = new Set(places.flatMap(p => hours.flatMap(h => Object.keys(moods[p][h].beds))))
  assert.deepEqual([...used].sort(), [...bedIds].sort())
  const heard = new Set<string>(places.flatMap(p => hours.flatMap(h => moods[p][h].guests.map(g => g.who))))
  assert.deepEqual([...heard], ['ewe'], 'one far sheep, and never a bird')
})

test('winter has no rain', () => {
  assert.equal(hourOf('rain', true, true), 'winter')
  assert.equal(hourOf('day', true, false), 'rain')
  assert.equal(hourOf('aurora', false, false), 'aurora')
})

const baked = new Map(bedIds.map(id => [id, finish(bakeBed(id))]))

test('no bed holds a note: weather and water have no pitch', () => {
  for (const [id, {samples, rate}] of baked) assert.deepEqual(sirenLines(Float32Array.from(samples, v => v / (samples instanceof Int16Array ? 32768 : 1)), rate).map(tell), [], id)
})
test('each loop comes round without a seam', () => {
  const lengths = new Set<number>()
  for (const [id, {samples, rate}] of baked) {
    const n = samples.length, seconds = n / rate
    assert.ok([23, 29, 31, 37].includes(seconds), id)
    lengths.add(seconds)
    let peak = 0, steepest = 0
    for (let i = 0; i < n; i++) {
      peak = Math.max(peak, Math.abs(samples[i]))
      if (i) steepest = Math.max(steepest, Math.abs(samples[i] - samples[i - 1]))
    }
    assert.ok(peak > .05 && peak <= .95, id + ' peaks at ' + peak)
    assert.ok(Math.abs(samples[0] - samples[n - 1]) <= steepest, id + ' clicks at the seam')
    // Nor does it fade there: the half second over the seam has life in it.
    const power = (from: number) => { let e = 0; for (let i = 0; i < rate / 2; i++) e += samples[(from + i + n) % n] ** 2; return e }
    const around = Array.from({length: 40}, (_, k) => power(Math.round(n * k / 40))).sort((a, b) => a - b)
    assert.ok(power(-Math.round(rate / 4)) >= around[0] * .3, id + ' holds its breath at the seam')
  }
  assert.equal(lengths.size, 4)
  assert.deepEqual(finish(bakeBed('grass')).samples, baked.get('grass')!.samples)
})

test('a bubble of 1 mm rings at 3.26 kHz', () => assert.ok(Math.abs(bubbleHz(.001) - 3260) < 1e-9))

test('six takes of each voice, none the same and none too loud', () => {
  for (const who of creatures) {
    const takes = Array.from({length: takesEach}, (_, i) => call(who, i))
    for (const [i, x] of takes.entries()) {
      let peak = 0
      for (const v of x) { assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)) }
      assert.ok(peak > .1 && peak < 1, who)
      assert.ok(Math.abs(x[0]) < .02 && Math.abs(x[x.length - 1]) < .02, who + ' clicks')
      assert.ok(x.length / creatureRate < 8)
      if (i) assert.notDeepEqual(x, takes[0])
    }
    assert.deepEqual(call(who, 2), takes[2])
  }
})

test('thunder is far away: it swells, it never cracks', () => {
  const rate = 8000, x = finish(bakeThunder(rate))
  // Played at its loudest in the loudest mode it stays under -28 LUFS.
  const wide = new Float32Array(x.length * 6)
  for (let i = 0; i < wide.length; i++) { const a = Math.floor(i / 6), k = i / 6 - a; wide[i] = .62 * (x[a] * (1 - k) + (x[a + 1] ?? 0) * k) }
  const loud = Math.max(...momentarySeries([wide, wide], 48000)) + levels.scene - bedLufs
  assert.ok(loud < -28 && loud > -45, loud + ' LUFS')
  let steepest = 0, peak = 0, at = 0
  for (let i = 1; i < x.length; i++) { steepest = Math.max(steepest, Math.abs(x[i] - x[i - 1])); if (Math.abs(x[i]) > peak) { peak = Math.abs(x[i]); at = i / rate } }
  assert.ok(steepest < .12 * peak, 'an edge in the thunder')
  assert.ok(at > .8, 'loudest at ' + at)
  const first = x.slice(0, rate * .25).reduce((a, b) => a + b * b, 0), all = x.reduce((a, b) => a + b * b, 0)
  assert.ok(first / all < .002)
})

test('the sea, the river, the farm, the heath and the strip are where they are', () => {
  const land = terrainFor(saebol), {x} = saebol.at(saebol.length * .3).position, beach = land.shoreline(x) + 30
  const shore = survey(land, x, beach, 2, false)
  assert.ok(shore.weight.shore > .9)
  assert.ok(Math.abs(shore.from.shore.z - land.shoreline(x)) < 1e-6)
  // Facing east the sea is on the left, facing west on the right.
  const east: Ear = {x, y: 2, z: beach, rightX: 0, rightZ: 1, frame: 1}
  assert.ok(hear(east, shore.from.shore.x, 2, shore.from.shore.z).pan < -.8)
  assert.ok(hear({...east, rightZ: -1}, shore.from.shore.x, 2, shore.from.shore.z).pan > .8)
  // Two kilometres inland there is none of it, and the farm is all there is.
  const farm = survey(terrainFor(brekka), 24, 30, 2, false)
  assert.equal(farm.weight.shore, 0)
  assert.ok(farm.weight.farm > .5 && farm.weight.farm > farm.weight.heath)
  const strip = terrainFor(airport), by = strip.runway.at(airstrip.start + 45, 12)
  assert.ok(survey(strip, by.x, by.z, 2, false).weight.strip > .7)
  const high = terrainFor(road624)
  let top = {x: 0, y: -Infinity, z: 0}
  for (let d = 0; d < road624.length; d += 20) { const p = road624.at(d).position; if (p.y > top.y) top = {x: p.x, y: p.y, z: p.z} }
  const pass = survey(high, top.x, top.z, 2, false)
  assert.ok(pass.weight.heath > .8 && pass.weight.farm < .2)
  // The river's point lies towards the water, at its distance.
  let wet = {x: 0, z: 0, d: Infinity}
  const valley = terrainFor(brekka)
  for (let d = 0; d < brekka.length; d += 10) { const p = brekka.at(d).position, far = valley.riverDistance(p.x, p.z); if (far < wet.d && far > 4) wet = {x: p.x, z: p.z, d: far} }
  const bank = survey(valley, wet.x, wet.z, 2, false)
  assert.ok(bank.weight.river > .3)
  assert.ok(valley.riverDistance(bank.from.river.x, bank.from.river.z) < wet.d * .5)
  // From 200 m up the ground is far away and the wind is close.
  const up = survey(valley, 24, 30, 200, false)
  assert.ok(up.weight.farm < farm.weight.farm * .5 && up.weight.heath > farm.weight.heath)
})

async function world(t: TestContext, hour: Hour, x: number, z: number, town = false) {
  const {ctx, audio, node} = fakeAudio(t), out = node(), it = new Ambience(audio, asNode(out))
  it.setting(hour === 'winter' ? 'day' : hour, hour === 'rain', hour === 'winter', town)
  const land = terrainFor(brekka), at: Ear = {x, y: land.height(x, z) + 2, z, rightX: 1, rightZ: 0, frame: 1}
  it.prepare(brekka, x, z)
  it.listen('field', 0)
  await allBaked()
  return {ctx, it, at, out, land}
}
const running = (nodes: readonly FakeNode[]) => nodes.filter(n => n.running && n.buffer)

test('preparing several places before the first loop is ready still bounds the cache', async t => {
  const {audio, node} = fakeAudio(t), it = new Ambience(audio, asNode(node()))
  const land = terrainFor(brekka)
  for (const hour of hours) for (const town of [false, true]) {
    it.setting(hour === 'winter' ? 'day' : hour, hour === 'rain', hour === 'winter', town)
    it.prepare(brekka, 24, 30)
    it.prepare(brekka, 24, land.shoreline(24))
  }
  await allBaked()
  assert.ok(ambienceMegabytes() < 26, ambienceMegabytes() + ' MB')
})

test('thunder walks after its lightning, and when the shower has gone over the birds are back', async t => {
  const {ctx, it, at} = await world(t, 'rain', 24, 30), tick = (time: number) => { ctx.currentTime = time; it.update(brekka, at, time) }
  const rolls = () => ctx.nodes.filter(n => n.buffer && !n.loop && n.buffer.duration > 8)
  it.shower(1, true)
  for (let i = 1; i < 130; i++) tick(i)
  assert.equal(rolls().length, 0, 'a sky with lightning of its own needs no dice')
  it.struck(130, .6)
  it.struck(131, .6)
  const [near, far] = rolls()
  assert.equal(rolls().length, 2, 'one roll at a time, out of two ends of the cloud')
  assert.ok(near.startedAt! >= 134 && near.startedAt! <= 139 && far.startedAt! > near.startedAt!)
  const wet = it.playing
  assert.ok(wet.includes('gutters') || wet.includes('stream') || wet.length > 0)
  it.shower(.5, true)
  tick(150)
  assert.deepEqual(it.playing.sort(), wet.sort(), 'half a shower is still a shower')
  it.shower(0, true)
  await allBaked()
  for (let i = 0; i < 12; i++) { tick(151 + i); await allBaked() }
  assert.deepEqual([...it.playing].sort(), [...(await (async () => { const dry = await world(t, 'day', 24, 30); for (let i = 1; i < 12; i++) { dry.ctx.currentTime = i; dry.it.update(brekka, dry.at, i); await allBaked() } const p = [...dry.it.playing].sort(); dry.it.stop(12); return p })())])
  it.stop(170)
})

test('leaving a storm stops even a roll of thunder that has just begun', async t => {
  const {ctx, it, at} = await world(t, 'rain', 24, 30)
  const tick = (time: number) => {
    ctx.currentTime = time
    it.update(brekka, at, time)
  }
  tick(1)
  tick(107) // The first roll was due 40 to 105 seconds later.
  const thunder = running(ctx.nodes).find(n => !n.loop && n.buffer!.duration > 8)
  assert.ok(thunder)
  it.stop(ctx.currentTime)
  ctx.currentTime += .5
  assert.ok(!thunder.running)
  it.listen('field', 300)
  tick(300)
  assert.ok(!running(ctx.nodes).some(n => !n.loop && n.buffer!.duration > 8), 'the previous storm followed us')
  it.stop(ctx.currentTime)
})

test('a drive through the whole valley never plays more than four places at once', async t => {
  for (const hour of hours) {
    const {ctx, it, at, land} = await world(t, hour, 24, 30)
    let most = 0, visitors = 0
    for (let i = 0; i < 900; i++) {
      ctx.currentTime += .1
      const p = brekka.at(i / 900 * brekka.length).position
      Object.assign(at, {x: p.x, y: land.height(p.x, p.z) + 2, z: p.z})
      it.update(brekka, at, ctx.currentTime)
      if (i % 30 === 0) await allBaked()
      most = Math.max(most, it.size.loops)
      visitors = Math.max(visitors, it.size.visitors)
      assert.ok(it.size.nodes <= 45, it.size.nodes + ' nodes')
    }
    // One more than four while the last one fades.
    assert.ok(most >= 2 && most <= 5, `${hour}: ${most} loops`)
    assert.ok(visitors <= 3)
    it.stop(ctx.currentTime)
    ctx.currentTime += 1
    assert.equal(running(ctx.nodes).length, 0, 'something still plays')
  }
  assert.ok(ambienceMegabytes() < 26, ambienceMegabytes() + ' MB')
})

test('animals fall silent within twenty metres of a car and do not land in front of a race', async t => {
  grazing([])
  const {ctx, it, at} = await world(t, 'day', 24, 30)
  const play = (cars: {x: number; z: number}[], speed: number, seconds: number) => {
    let most = 0
    for (let i = 0; i < seconds * 20; i++) { ctx.currentTime += .05; it.update(brekka, at, ctx.currentTime, {cars, speed}); most = Math.max(most, it.size.visitors) }
    return most
  }
  // A car passes the instant a call starts, then stays in place.
  for (let i = 0; i < 1800 && !it.size.visitors; i++) play([], 0, .05)
  assert.ok(it.size.visitors, 'nobody came')
  // Cars everywhere: whoever still calls stops at once.
  const everywhere = Array.from({length: 900}, (_, i) => ({x: 24 + (i % 30 - 15) * 12, z: 30 + (Math.floor(i / 30) - 15) * 12}))
  assert.ok(12 * Math.SQRT1_2 < quietMetres)
  play(everywhere, 0, 1)
  assert.equal(play(everywhere, 0, 60), 0)
  assert.equal(play([], 40, 60), 0)
  it.stop(ctx.currentTime)
})

test('no animal is heard while somebody works in a house, and one is again afterwards', async t => {
  grazing([])
  const {ctx, it, at} = await world(t, 'day', 24, 30)
  const wait = (seconds: number, indoors: boolean) => {
    let most = 0
    for (let i = 0; i < seconds * 20; i++) { ctx.currentTime += .05; if (indoors) it.indoors(ctx.currentTime + 2); it.update(brekka, at, ctx.currentTime); most = Math.max(most, it.size.visitors) }
    return most
  }
  assert.equal(wait(120, true), 0)
  assert.ok(wait(120, false) > 0)
  it.stop(ctx.currentTime)
})

test('a race is quieter than Free Roam, and a scene is the loudest', () => {
  assert.deepEqual(levels, {race: -45, field: -33, scene: -30, finish: -38})
})

test('under a driving car the valley lies ten decibels lower, and it comes back when he stands still', async t => {
  const {ctx, it, at} = await world(t, 'day', 24, 30)
  const level = () => (it as unknown as {under: FakeNode}).under.gain.value
  const drive = (speed: number, time: number) => { ctx.currentTime = time; it.update(brekka, at, time, {speed}) }
  drive(0, 1)
  assert.equal(level(), 1)
  for (let i = 0; i < 20; i++) drive(12 + i % 3, 2 + i / 10)
  assert.ok(Math.abs(20 * Math.log10(level()) - drivingDb) < .1, level() + '')
  drive(0, 6)
  assert.equal(level(), 1)
  // On the circuits the level is that of the race from the start.
  drive(12, 7); it.listen('race', 8); drive(40, 8)
  assert.equal(level(), 1)
})

test('a honk makes the valley hold its breath, and it breathes again', async t => {
  const {ctx, it, at} = await world(t, 'day', 24, 30)
  const before = ctx.nodes.map(n => n.gain.events)
  it.holdBreath(1)
  const moved = ctx.nodes.filter((n, i) => n.gain.events > (before[i] ?? 0))
  assert.equal(moved.length, 1)
  assert.equal(moved[0].gain.value, 1, 'it ends at full level')
  it.update(brekka, at, 1)
  it.stop(1)
})

test('a flock that skips aside is one voice in twenty seconds, and the birds of the picture none', async t => {
  leaveWorld()
  const {ctx, it, land} = await world(t, 'aurora', 24, 30)
  callOf('ewe'); callOf('plover')
  await allBaked()
  const y = land.height(24, 30) + 2, heard: number[] = []
  let known = 0
  for (let i = 0; i < 60 * 20; i++) {
    ctx.currentTime += .05
    placeEar(24, y, 30, 1, 0)
    ring('kolla', 24, y, 26, 1)
    cryOut('plover', 24, y, 20, 9)
    cryOut('ewe', 24, y, 22, 9)
    it.update(brekka, ear, ctx.currentTime, {speed: 12})
    const calls = ctx.nodes.filter(n => n.buffer && !n.loop && n.startedAt !== undefined)
    if (calls.length > known) heard.push(ctx.currentTime)
    known = calls.length
  }
  assert.ok(heard.length >= 2 && heard.length <= 3 && known === heard.length, 'called at ' + heard)
  it.stop(ctx.currentTime)
  leaveWorld()
})
