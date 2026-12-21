import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Glide, songBeat, songMoves } from '../src/music-director'
import { soundtrackBeats } from '../src/soundtrack-beats'
import { amp } from '../src/strip'
import { count, course, desk, near, open, parameter, race, run, type Loose } from './music-desk'

test('a glide knows where it is and rests exactly open', () => {
  const p = parameter(), g = new Glide(p as unknown as AudioParam, 24000, 20000)
  g.go(320, 1, .5)
  for (const t of [1, 1.1, 1.25, 1.49, 1.5, 3]) near(g.at(t), p.at(t), 1e-6 * p.at(t), 'at ' + t)
  // Turned round half way: it continues from where it is.
  g.go(24000, 3, .2); g.go(900, 3.1, .2)
  for (const t of [3.1, 3.2, 3.3, 4]) near(g.at(t), p.at(t), 1e-6 * p.at(t), 'at ' + t)
  g.go(24000, 5, .12)
  assert.equal(p.at(5.12), 24000)
  const writes = p.writes
  g.go(24000, 6, .1)
  assert.equal(p.writes, writes, 'a goal it has already writes nothing')
  // And a held dip that comes back with nobody calling.
  const q = parameter(1), dip = new Glide(q as unknown as AudioParam, 1)
  dip.hold(.35, 1, .05, 2.6, .6)
  for (const t of [1.02, 1.05, 2, 3.6, 3.9, 4.2, 9]) near(dip.at(t), q.at(t), 1e-9, 'held at ' + t)
  assert.equal(q.at(4.21), 1)
})

test('the song waits behind a wall, a riser ends on the light and GO opens it in 120 ms', () => {
  const d = desk(), r = race('brekka', {countdown:3})
  d.director.expect(r)
  d.director.mode('race')
  run(d, r, 2.5, count(r))
  near(d.read().low, 320, 1, 'wall'); near(d.read().level, -8, .01, 'level')
  const riser = d.played.find(p => p.name === 'riser')!
  assert.equal(d.played.length, 1)
  near(riser.at - riser.offset + 1.2, 3, .02, 'the riser ends on GO')
  run(d, r, .5, count(r))
  assert.equal(r.countdown, 0)
  run(d, r, .18)
  assert.deepEqual(d.read(), open)
})

test('a restart on the grid closes the wall again', () => {
  const d = desk(), r = race()
  d.director.mode('race')
  run(d, r, 1)
  assert.deepEqual(d.read(), open)
  const again = race('brekka', {countdown:3})
  d.director.expect(again)
  run(d, again, 1)
  near(d.read().low, 320, 1, 'wall')
})

test('a pause stops the band and a resumed countdown gets the rest of its riser', () => {
  const d = desk(), r = race('brekka', {countdown:1})
  d.director.mode('race')
  run(d, r, .4, () => { r.countdown -= 1 / 60 })
  d.director.mode('pause')
  assert.ok(d.played[0].stopped !== undefined)
  const held = d.read()
  d.ctx.currentTime += 10
  assert.deepEqual({...d.read(), low:Math.round(d.read().low)}, {...held, low:320}, 'the filters stay where they were')
  d.director.mode('race')
  run(d, r, .1, () => { r.countdown -= 1 / 60 })
  assert.equal(d.played.length, 2)
  near(d.played[1].offset, 1.2 - .6, .04, 'it goes on where it was')
})

test('a drift lifts the bass by tier, and a turbo puts it back in 40 ms with one kick', () => {
  const d = desk(), r = race()
  d.director.mode('race')
  run(d, r, .2)
  r.drifting = true
  for (const [tier, hz] of [[1, 70], [2, 120], [3, 180]] as const) {
    r.driftTier = tier
    run(d, r, .3)
    near(d.read().high, hz, .5, 'tier ' + tier)
  }
  r.drifting = false; r.driftTier = 0; r.miniTurbo = .9
  run(d, r, .06)
  assert.equal(d.read().high, 0)
  run(d, r, .5, () => { r.miniTurbo = Math.max(0, r.miniTurbo - 1 / 60) })
  assert.deepEqual(d.played.map(p => p.name), ['kick'])
  // Let go without a turbo: it only eases back.
  r.drifting = true; r.driftTier = 1
  run(d, r, .3)
  r.drifting = false; r.driftTier = 0
  run(d, r, .06)
  assert.ok(d.read().high > 0)
  run(d, r, .2)
  assert.equal(d.read().high, 0)
  assert.equal(d.played.length, 1)
})

test('a hit dulls the song for a third of a second, whether a fence or an item did it', () => {
  for (const hit of [(r:Loose) => { r.impact = .8 }, (r:Loose) => { r.items = {player:{reaction:'spin'}} }]) {
    const d = desk(), r = race()
    d.director.mode('race')
    run(d, r, .2)
    hit(r)
    run(d, r, .1, () => { r.impact *= .9 })
    near(d.read().low, 500, 1, 'dull')
    run(d, r, .6, () => { r.impact *= .9 })
    assert.deepEqual(d.read(), open)
  }
})

test('a long flight muffles the song and the landing opens it at once', async () => {
  const {coursePieces, levelPose} = await import('../src/set-piece-director'), {makePiecePose} = await import('../src/set-piece')
  const track = course('brekka'), pose = makePiecePose(), speed = 42
  // The longest flight of the lap.
  const flight = (from:number, span:number) => { let n = 0; for (let m = 0; m < span; m += speed / 60) { levelPose(track, from + m, 0, speed, pose); if (pose.airborne) n++ } return n / 60 }
  const jump = coursePieces(track).map(p => ({p, air:flight(p.start, p.span)})).sort((a, b) => b.air - a.air)[0].p
  const d = desk(), r = race('brekka', {track}), heard:{air:number, low:number, landed:number}[] = []
  r.player.distance = jump.start - 20; r.player.speed = speed
  d.director.mode('race')
  let air = 0, longest = 0, landed = -1
  for (let i = 0; i < 360; i++) {
    r.player.distance += speed / 60
    run(d, r, 1 / 60)
    levelPose(track, r.player.distance, 0, speed, pose)
    if (pose.airborne) { air += 1 / 60; landed = 0 } else { if (air) longest = Math.max(longest, air); air = 0; if (landed >= 0) landed++ }
    heard.push({air, low:d.read().low, landed})
  }
  assert.ok(longest > .45, 'in the air for ' + longest)
  assert.ok(heard.filter(h => h.air > 0 && h.air < .4).every(h => h.low === 24000), 'a hop changes nothing')
  assert.ok(Math.min(...heard.map(h => h.low)) < 950)
  assert.ok(heard.filter(h => h.landed === 3).every(h => h.low === 24000), 'open three frames after the landing')
})

test('the last lap opens with a drum fill and the last 300 metres in the lead shine', () => {
  const d = desk(), r = race()
  d.director.mode('race')
  run(d, r, .5)
  r.lap = 2
  run(d, r, .5)
  assert.equal(d.played.length, 0, 'the second of three laps is not the last')
  r.lap = 3
  run(d, r, .5)
  assert.deepEqual(d.played.map(p => p.name), ['fill'])
  near(d.read().high, 240, .5, 'thin'); near(d.read().level, -7, .01, 'back')
  run(d, r, 1.2)
  assert.equal(d.read().high, 0)
  near(d.read().level, 0, 1e-6, 'level')
  run(d, r, 1)
  near(d.read().shelf, 1, .01, 'a little brighter')
  r.player.distance = r.track.laps * r.track.length - 200
  run(d, r, 1.1)
  near(d.read().shelf, 1, .01, 'third place')
  r.position = 1
  run(d, r, 1.1)
  near(d.read().shelf, 1.5, .01, 'the lead')
  assert.equal(d.played.length, 1)
})

test('the fill takes the song\'s tempo, comes in on a sixteenth and lands on a beat', async () => {
  const grid = {id:'song', time:0}, beat = songBeat({id:'a', time:3.1}, {a:[.5, .25]})!
  assert.ok(Math.abs(beat.next - .15) < 1e-9)
  assert.equal(songBeat(grid), undefined, 'an unknown song has no beat')
  const [id, [length, first]] = Object.entries(soundtrackBeats)[0]
  for (const late of [0, .02, .11, .31, .47]) {
    const d = desk(() => ({id, time:40 + d.ctx.currentTime + late})), r = race('brekka', {countdown:.2})
    d.director.mode('race')
    run(d, r, .5, count(r))
    await new Promise(done => setTimeout(done, 5))
    r.lap = 3
    run(d, r, 1 / 60)
    const fill = d.played.at(-1)!, crossing = d.ctx.currentTime - 1 / 60
    assert.ok(fill.at >= crossing - 1e-9 && fill.at - crossing < length / 4 + 1e-6, 'it starts ' + (fill.at - crossing) + ' s after the line')
    // The last blow of the fill is four beats into its strip.
    const landing = 40 + late + fill.at + 4 * length - fill.offset, off = ((landing - first) / length % 1 + 1) % 1
    assert.ok(Math.min(off, 1 - off) * length < .002, 'it lands ' + off + ' of a beat off')
    run(d, r, 4 * length + length)
    assert.equal(d.read().high, 0)
  }
})

test('a win steps the song back under a fanfare that outlives the race; coming third does not', () => {
  for (const position of [1, 3]) {
    const d = desk(), r = race('brekka', {position, lap:3})
    d.director.mode('race')
    run(d, r, .3)
    r.player.finished = 92
    run(d, r, 1 / 60)
    d.director.mode('finish')
    d.ctx.currentTime += 1
    assert.deepEqual(d.played.map(p => p.name), position === 1 ? ['fanfare'] : [])
    near(d.read().level, position === 1 ? -9 : 0, .01, 'level')
    assert.equal(d.played[0]?.stopped, undefined)
    d.ctx.currentTime += 2.3
    near(d.read().level, 0, 1e-6, 'it comes back by itself')
    assert.equal(d.read().low, 24000)
  }
  // Alone on the road there is nobody to beat.
  const d = desk(), r = race('brekka', {position:1, racers:Array(1)})
  d.director.mode('race')
  run(d, r, .3)
  r.player.finished = 92
  run(d, r, .1)
  assert.equal(d.played.length, 0)
})

test('photo mode, the menu, a field and a hidden window', () => {
  const d = desk(), r = race()
  d.director.mode('race')
  run(d, r, .3)
  d.director.mode('photo')
  d.ctx.currentTime += 1
  near(d.read().low, 400, 1, 'photo')
  d.director.mode('race')
  run(d, r, .3)
  assert.deepEqual(d.read(), open)
  r.drifting = true; r.driftTier = 3
  run(d, r, .3)
  d.director.mode('menu')
  d.ctx.currentTime += .2
  assert.deepEqual(d.read(), open)
  // A chapter drives in the same scene but never reports a race.
  d.director.mode('race')
  d.ctx.currentTime += 1
  assert.deepEqual(d.read(), open)
})

test('a win meets a nearby beat and never waits more than a quarter second', () => {
  const [id, [length, first]] = Object.entries(soundtrackBeats)[0]
  for (const wait of [.18, .32]) {
    const d = desk(() => ({id, time:first + 10 * length - wait})), r = race('brekka', {position:1, lap:3})
    d.director.mode('race')
    run(d, r, 1)
    r.player.finished = 90
    const crossing = d.ctx.currentTime
    run(d, r, 1 / 60)
    d.director.mode('finish')
    const delay = wait < .25 ? wait : 0
    near(d.played[0].at, crossing + delay, 1e-6, 'fanfare')
    d.ctx.currentTime = crossing + delay + 2.6
    near(d.read().level, -9, .01, 'the dip covers the whole fanfare')
    d.ctx.currentTime += .61
    near(d.read().level, 0, .01, 'normal again')
  }
})

test('switching tunnel sends leaves the shared engine and ambience room connected', () => {
  const {director} = desk()
  let disconnected = false
  director.ringTo({disconnect() { disconnected = true }} as unknown as AudioNode)
  director.ringTo({} as AudioNode)
  assert.equal(disconnected, false)
})

test('two players share the lights, the last lap and the win, and nobody else\'s drift', () => {
  const d = desk(), a = race('brekka', {position:4}), b = race('brekka', {position:2})
  b.track = a.track
  d.director.mode('race')
  a.drifting = true; a.driftTier = 3; a.impact = 1; a.player.distance = 800
  run(d, a, 1, undefined, b)
  assert.deepEqual(d.read(), open)
  b.lap = 3
  run(d, a, .2, undefined, b)
  assert.deepEqual(d.played.map(p => p.name), ['fill'], 'the seat in front leads the song')
  run(d, a, 3, undefined, b)
  b.position = 1; b.player.finished = 80
  run(d, a, .1, undefined, b)
  assert.deepEqual(d.played.map(p => p.name), ['fill', 'fanfare'])
  run(d, a, 1, undefined, b)
  near(d.read().level, -9, .01, 'under the fanfare')
  a.player.finished = 85
  // The game follows the seat that still drives; the order of the two turns round.
  run(d, b, 3, undefined, a)
  assert.equal(d.played.length, 2, 'one win, one fanfare')
})

test('nothing in the director changes a song\'s speed', async () => {
  const {readFile} = await import('node:fs/promises')
  for (const file of ['music-director', 'music-player', 'audio'])
    assert.doesNotMatch(await readFile(new URL('../src/' + file + '.ts', import.meta.url), 'utf8'), /playbackRate|detune|preservesPitch/, file)
  near(amp(songMoves.win.level), .355, .001, 'sanity')
})
