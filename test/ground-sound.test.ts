import assert from 'node:assert/strict'
import test from 'node:test'
import { bodyOf, BodyKnocks, dashBuzz, drawBuzz, drawKnock, knockTakes } from '../src/body-knocks'
import { cars } from '../src/cars'
import { groundSpec, surfaceIndex, surfaceNames, type GroundSurface } from '../src/ground-specs'
import { scraping, slips, slipstream, Underfoot } from '../src/ground-sound'
import { Ground, type GroundState } from '../src/ground-worklet.js'
import { rng } from '../src/impact-layers'
import { bridgeSpans } from '../src/piece-ripple'
import { raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { pieceKinds } from '../src/set-piece'
import { racingTracks, tracks } from '../src/tracks'
import { Tings, tingReach } from '../src/ting'
import { loudness, tonalPeak } from '../scripts/sound-lab/metrics'
import { mono } from '../scripts/sound-lab/signal'

const rate = 48000
const brekka = racingTracks.find(t => t.id === 'brekka')!
const still:GroundState = {speed:0, front:0, rear:0, load:.5, left:0, right:0, wet:0, shelter:0, gust:0, lean:0, contact:1, steer:0, scrape:0, side:0, rub:0}
const on = (name:GroundSurface, more:Partial<GroundState> = {}):GroundState => ({...still, left:surfaceIndex[name], right:surfaceIndex[name], ...more})
function play(unit:Ground, seconds:number, state:GroundState, block = 128) {
  const left = new Float32Array(Math.round(seconds * rate)), right = left.slice()
  for (let i = 0; i < left.length; i += block) unit.render(left.subarray(i, i + block), right.subarray(i, i + block), state)
  return {left, right, rate}
}
const lufs = (sound:ReturnType<typeof play>) => loudness(sound).integrated
const settled = (name:GroundSurface, more:Partial<GroundState>, spec = groundSpec) => {
  const unit = new Ground(rate, spec)
  play(unit, .25, on(name, more))
  return play(unit, .9, on(name, more))
}
const calm = {...groundSpec, wind:{...groundSpec.wind, body:{...groundSpec.wind.body, db:-200}, edge:{...groundSpec.wind.edge, db:-200}}}

test('every surface is silent at rest, grows with speed and speaks up in a slide', () => {
  for (const name of surfaceNames) {
    const rest = play(new Ground(rate, groundSpec), .3, on(name))
    assert.ok(rest.left.every(v => Math.abs(v) < 1e-5), name)
    const slow = lufs(settled(name, {speed:10})), fast = lufs(settled(name, {speed:30})), cruise = lufs(settled(name, {speed:20}))
    const slide = lufs(settled(name, {speed:20, front:2.2, rear:4, steer:.5}))
    assert.ok(fast - slow >= 6, `${name} rolls ${(fast - slow).toFixed(1)} LU louder`)
    assert.ok(slide - cruise >= 3, `${name} slides ${(slide - cruise).toFixed(1)} LU louder`)
    assert.ok(fast > -34 && fast < -16 && slide < -12, `${name} ${fast.toFixed(1)} ${slide.toFixed(1)}`)
  }
})

test('only asphalt squeals, at a tyre pitch; ice sings high and the rest have no tone', () => {
  for (const name of surfaceNames) {
    const tone = tonalPeak(mono(settled(name, {speed:20, front:2.2, rear:4, steer:.5})), rate, 500, 3000)
    if (name === 'asphalt') assert.ok(tone.hz > 620 && tone.hz < 900 && tone.prominence > 12, JSON.stringify(tone))
    else if (name === 'ice') assert.ok(tone.hz > 1800 && tone.hz < 2700 && tone.prominence > 12, JSON.stringify(tone))
    else assert.ok(tone.prominence <= 12, name + JSON.stringify(tone))
  }
  const grip = tonalPeak(mono(settled('asphalt', {speed:20, rear:.9})), rate, 600, 900)
  assert.ok(grip.prominence < 12, 'a tyre that only leans is quiet')
})

test('the block size changes nothing, and a bad number never sticks', () => {
  const drive = on('gravel', {speed:25, rear:3, left:surfaceIndex.grass})
  const one = play(new Ground(rate, groundSpec), .5, drive, 128), other = play(new Ground(rate, groundSpec), .5, drive, 500)
  assert.deepEqual(one.left, other.left)
  const unit = new Ground(rate, groundSpec)
  const wild = play(unit, .3, on('asphalt', {speed:190, rear:90, front:-90, load:7, left:99, right:-4, scrape:9, rub:12}))
  assert.ok([...wild.left, ...wild.right].every(v => Number.isFinite(v) && Math.abs(v) < 4))
  play(unit, .5, on('gravel'))
  assert.ok(play(unit, .2, on('gravel')).left.every(v => Math.abs(v) < 2e-3), 'and it falls silent again')
})

test('a surface changes under one side without a click', () => {
  const unit = new Ground(rate, calm)
  play(unit, .5, on('packed-snow', {speed:20}))
  const half = on('packed-snow', {speed:20, right:surfaceIndex.snow})
  const before = play(unit, .2, on('packed-snow', {speed:20})), across = play(unit, .2, half), after = play(unit, .2, half)
  const step = (x:Float32Array) => { let most = 0; for (let i = 1; i < x.length; i++) most = Math.max(most, Math.abs(x[i] - x[i - 1])); return most }
  assert.ok(step(across.right) < 1.3 * Math.max(step(before.right), step(after.right)))
})

test('in the air the tyres stop and only the wind is left; shelter takes it down', () => {
  const unit = new Ground(rate, calm)
  play(unit, .4, on('gravel', {speed:30}))
  play(unit, .15, on('gravel', {speed:30, contact:0}))
  assert.ok(lufs(play(unit, .5, on('gravel', {speed:30, contact:0}))) < -70)
  const wind = (more:Partial<GroundState>) => lufs(settled('gravel', {speed:30, contact:0, ...more}))
  const open = wind({}), behind = wind({shelter:.75})
  assert.ok(open > -36 && open < -24, String(open))
  assert.ok(open - behind > 7.5 && open - behind < 10.5, 'nine dB in a slipstream, is ' + (open - behind))
  assert.ok(lufs(settled('gravel', {speed:30, contact:0}, {...groundSpec, open:true})) > open + 4, 'a rider hears more of it')
})

test('a rail grinds on its own modes while the body is held and is gone soon after', () => {
  const unit = new Ground(rate, calm)
  const held = play(unit, .8, on('asphalt', {speed:20, contact:0, scrape:.8, rub:0, side:1}))
  const tone = tonalPeak(mono(held), rate, 200, 5000)
  assert.ok([340, 1180, 2650, 4120].some(hz => Math.abs(tone.hz / hz - 1) < .04), JSON.stringify(tone))
  assert.ok(loudness(held).integrated > -26)
  play(unit, .09, on('asphalt', {speed:20, contact:0, side:1}))
  assert.ok(lufs(play(unit, .45, on('asphalt', {speed:20, contact:0, side:1}))) < loudness(held).integrated - 12)
})

test('each side of the car reads its own ground', () => {
  const cx30 = cars[0]
  const under = new Underfoot(brekka, cx30, false)
  assert.deepEqual([under.read({distance:60, lateral:0}, 0).left, under.right], ['gravel', 'gravel'])
  under.read({distance:60, lateral:6}, .6)
  assert.deepEqual([under.left, under.right], ['gravel', 'grass'], 'the outer wheels run on the verge')
  under.read({distance:60, lateral:-6}, .95)
  assert.deepEqual([under.left, under.right], ['grass', 'grass'])
  const ford = raceStunts(brekka).fords[0]
  under.read({distance:(ford.start + ford.end) / 2 + brekka.length, lateral:0}, 0)
  assert.deepEqual([under.left, under.right], ['ford', 'ford'], 'on any lap')
  const winter = new Underfoot(brekka, cx30, true)
  winter.read({distance:60, lateral:6}, .6)
  assert.deepEqual([winter.left, winter.right], ['packed-snow', 'snow'])
  const strip = new Underfoot(tracks.find(t => t.id === 'airport')!, cx30, false)
  assert.equal(strip.read({distance:60, lateral:0}, 0).left, 'asphalt')
  const pass = new Underfoot(road624, cx30, false)
  assert.equal(pass.read({distance:6102, lateral:0}, 0).left, 'deck', 'the bridge over the river')
  assert.equal(pass.read({distance:6090, lateral:0}, 0).left, 'gravel')
  const field = new Underfoot(road624, cx30, false, false)
  assert.equal(field.read({distance:6102, lateral:0}, 0).left, 'gravel', 'an odometer is not a station')
  for (const [surface, heard] of [['water', 'ford'], ['packed', 'packed-snow'], ['sand', 'sand'], ['snow', 'snow']] as const)
    assert.equal(field.read({distance:0, lateral:0}, 0, {surface}).right, heard)
})

test('dry winter ruts sing under each wheel while packed snow, slush and the deck keep their own sounds', () => {
  const under = new Underfoot(brekka, cars[0], true)
  const distance = 60
  const bend = Math.min(1, Math.max(-1, brekka.at(distance).curvature * 65)) * 1.3
  under.read({distance, lateral:bend + 2.7}, 0)
  assert.deepEqual([under.left, under.right], ['ice', 'ice'])
  under.read({distance, lateral:bend + 1.1}, 0)
  assert.deepEqual([under.left, under.right], ['packed-snow', 'ice'])
  under.read({distance, lateral:bend + 2.7}, 0, undefined, true)
  assert.deepEqual([under.left, under.right], ['packed-snow', 'packed-snow'])
  const pass = new Underfoot(road624, cars[0], true)
  pass.read({distance:6095, lateral:0}, 0)
  assert.deepEqual([pass.left, pass.right], ['ice', 'ice'])
  pass.read({distance:6102, lateral:0}, 0)
  assert.deepEqual([pass.left, pass.right], ['deck', 'deck'])
})

test('the wooden festival bridges knock under the wheels, and the gaps between them do not', () => {
  const decks = pieceKinds.ripple.samples!.filter(s => s.spec.profile === 'deck')
  assert.ok(decks.length > 3)
  for (const {track:id, spec} of decks) {
    const under = new Underfoot(tracks.find(t => t.id === id)!, cars[0], false, true, [spec])
    for (const [from, to] of bridgeSpans(spec)) assert.equal(under.read({distance:spec.start + (from + to) / 2, lateral:0}, 0).left, 'deck', spec.id)
    assert.notEqual(under.read({distance:spec.start - 30, lateral:0}, 0).left, 'deck', spec.id)
  }
})

test('slip comes from steering, sliding, braking and a hard start', () => {
  const race = {drifting:false, driftCharge:0, throttle:.5}
  assert.deepEqual(slips(race, {speed:20, steer:0, brake:false, sideSpeed:0}), {front:0, rear:0})
  assert.ok(Math.abs(slips(race, {speed:30, steer:-.5, brake:false}).front - 1.8) < 1e-9)
  assert.equal(slips(race, {speed:30, steer:0, brake:false, sideSpeed:2}).rear, 0, 'changing lanes is no slide')
  assert.ok(slips({...race, drifting:true}, {speed:30, steer:.5, brake:false, sideSpeed:5}).rear > 5)
  assert.ok(slips(race, {speed:30, steer:0, brake:true}).front >= 3)
  assert.ok(slips({...race, throttle:1}, {speed:2, steer:0, brake:false}).rear > 2)
})

test('a scrape needs a wall, a touch and speed', () => {
  const race = {impact:.2, impactKind:'steel' as const, impactSide:1}
  const p = {speed:25, lateral:6, limit:6, steer:.6}
  assert.ok(scraping(race, p) > .4)
  assert.equal(scraping({...race, impact:.01}, p), 0, 'the touch is over')
  assert.equal(scraping(race, {...p, lateral:5}), 0, 'a metre off the rail')
  assert.equal(scraping(race, {...p, speed:1}), 0)
  assert.ok(scraping({...race, impactKind:'car'}, {...p, lateral:0}) > 0)
})

test('only a close car ahead gives shelter, also across the lap line', () => {
  const me = {distance:5000, lateral:0, speed:40}
  assert.ok(slipstream([me, {distance:5006, lateral:.3}], me) > .6)
  assert.equal(slipstream([me, {distance:4994, lateral:0}], me), 0)
  assert.equal(slipstream([me, {distance:5006, lateral:4}], me), 0)
  assert.ok(slipstream([me, {distance:6, lateral:0}], me, 5000) > .6)
  assert.equal(slipstream([me, {distance:5006, lateral:0}], {...me, speed:5}), 0)
})

test('a body knocks about once in two and a half seconds on gravel and never on the runway', () => {
  const count = (speed:number, on:GroundSurface, seconds = 400) => {
    const body = new BodyKnocks(rng(4))
    let n = 0, last = -9, gap = 9
    for (let i = 0; i < 60 * seconds; i++) {
      const knock = body.update(1 / 60, speed, on, on)
      if (!knock) continue
      assert.ok(knock.strength > 0 && knock.strength <= 1)
      gap = Math.min(gap, i / 60 - last)
      last = i / 60
      n++
    }
    assert.ok(gap > .2, 'never a rattle')
    return n / seconds
  }
  const gravel = count(20, 'gravel')
  assert.ok(gravel > .28 && gravel < .55, String(gravel))
  assert.equal(count(40, 'asphalt'), 0)
  assert.ok(count(5, 'gravel') < .05 && count(30, 'gravel') > gravel)
})

test('each body has its own voice in five takes', () => {
  assert.deepEqual(cars.map(c => bodyOf(c.id)).filter((b, i, all) => all.indexOf(b) === i).sort(), ['bike', 'car', 'estate', 'jeep', 'tractor'])
  for (const body of ['car', 'estate', 'jeep', 'tractor', 'bike'] as const) {
    const takes = Array.from({length:knockTakes}, (_, i) => drawKnock(body, i))
    for (const d of takes) assert.ok(d.every(Number.isFinite) && d[0] === 0 && Math.abs(d[d.length - 1]) < .002, body)
    assert.notDeepEqual(takes[0], takes[1])
  }
  assert.equal(dashBuzz('estate', 2200), 1)
  assert.equal(dashBuzz('estate', 3000), 0)
  assert.equal(dashBuzz('car', 2200), 0)
  const loop = drawBuzz()
  assert.ok(Math.abs(loop[0] - loop[loop.length - 1]) < .2, 'the buzz loops')
})

test('the bell rings once, 25 m before each thing that will burst, at any frame rate and on every lap', () => {
  const {length} = brekka
  const cue = (name:string, at:number) => ({piece:brekka, kind:'pop', name, ordinal:0, at}) as never
  // One of them stands so close to the line that its bell belongs to the lap before.
  const cues = [cue('burst', 10), cue('skittles', 400), cue('landing', 500)]
  for (const fps of [12, 60, 144]) {
    const tings = new Tings(brekka, cues), rung:number[] = []
    for (let i = 0; i / fps * 40 < 2 * length; i++) {
      const at = i / fps * 40
      if (tings.update(at, 40, 1 / fps)) rung.push(at)
      assert.equal(tings.update(at, 40, 1 / fps), false, 'a held frame rings nothing')
    }
    const wanted = [400 - tingReach, length + 10 - tingReach, length + 400 - tingReach, 2 * length + 10 - tingReach]
    assert.equal(rung.length, wanted.length, fps + ' fps')
    rung.forEach((at, i) => assert.ok(at >= wanted[i] && at - wanted[i] <= 40 / fps + 1e-6))
    // A reset to the grid, or a seek past one, is silent.
    assert.equal(tings.update(380, 40, 1 / fps), false)
    tings.update(300, 40, 1 / fps)
    assert.equal(tings.update(395, 40, 1 / fps), false)
  }
})
