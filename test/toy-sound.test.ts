import assert from 'node:assert/strict'
import test from 'node:test'
import { roughPlan, type ToyKind } from '../src/rough-plan'
import type { RoughState, SeatRough, ToyHit } from '../src/rough-run'
import { momentary } from '../src/strip'
import { drawStrip, StripBank, stripRate } from '../src/strip-bank'
import { stair, struck, toysOf, ToySound, type ToyRace, type ToyStudio } from '../src/toy-sound'
import { toyStrips, type ToyClip } from '../src/toy-strips'
import { racingTracks } from '../src/tracks'
import { asNode, fakeAudio } from './fake-audio'

const trackById = (id:string) => racingTracks.find(t => t.id === id || t.id === id + '-1')!
const names = Object.keys(toyStrips) as ToyClip[]
const energy = (x:Float32Array, y:Float32Array, sign:number) => x.reduce((sum, v, i) => sum + (v + sign * y[i]) ** 2, 0)

test('every toy strip is clean, at its own loudness, in both ears, and ends in silence', () => {
  let seconds = 0
  for (const [n, name] of names.entries()) for (let take = 0; take < (toyStrips[name].takes ?? 1); take++) {
    const {left, right} = drawStrip(toyStrips[name], 1 + n * 6007, take), id = name + ' ' + take
    seconds += left.length / stripRate
    let peak = 0
    for (const x of [left, right]) for (const v of x) { assert.ok(Number.isFinite(v), id); peak = Math.max(peak, Math.abs(v)) }
    assert.ok(peak > .1 && peak <= .9701, id + ' peak ' + peak)
    const lufs = momentary([left, right], stripRate)
    assert.ok(lufs > -26 && lufs < -10, id + ' ' + lufs.toFixed(1) + ' LUFS')
    assert.ok(energy(left, right, -1) > 1e-3 * energy(left, right, 1), id + ' is mono')
    if (!toyStrips[name].loop) assert.ok(Math.abs(left[0]) < .06 && Math.abs(left.at(-1)!) < .03, id + ' clicks')
  }
  // Two ears of 32 kHz floats: 256 kB a second.
  assert.ok(seconds < 68, seconds.toFixed(0) + ' s of strips')
})

test('every thing on the heath of every season has a sound of its own', () => {
  for (const id of ['brekka', 'saebol']) for (const winter of [false, true]) {
    const track = trackById(id), need = new Set(toysOf(track, winter))
    for (const toy of roughPlan(track, winter).toys) {
      if (['ditch', 'hummocks', 'whoop', 'ramp', 'hollow', 'plane', 'post'].includes(toy.kind)) { assert.deepEqual(struck(toy, {speed:30, weight:1, time:4}), []); continue }
      const made = toy.kind === 'shoe' ? [{clip:'shoe' as ToyClip}] : struck(toy, {speed:30, weight:1, time:4})
      assert.ok(made.length, toy.kind)
      for (const {clip} of made) assert.ok(need.has(clip), toy.kind + ' plays ' + clip + ', which was not drawn before the race')
    }
  }
})

test('faster and heavier is louder, a stack falls for most of a second, and one bale in five is loose hay', () => {
  const of = (kind:ToyKind, size:number, speed:number, weight = 1, id = 3) => struck({id, kind, size}, {speed, weight, time:4})
  for (const kind of ['gate', 'bale', 'ball', 'fence', 'mud'] as const) {
    assert.ok(of(kind, 1, 40)[0].gain > of(kind, 1, 12)[0].gain * 1.25, kind)
    assert.ok(of(kind, 1, 12, 2.2)[0].gain > of(kind, 1, 12, .4)[0].gain * 1.4, kind)
  }
  const stack = of('pyramid', 10, 40)
  assert.equal(stack.length, 10)
  assert.ok(stack.at(-1)!.late > .55 && stack.at(-1)!.late <= .82)
  assert.ok(of('pyramid', 6, 5).length < of('pyramid', 6, 40).length)
  const hay = Array.from({length:50}, (_, id) => of('bale', 1.35, 30, 1, id)[0].clip).filter(clip => clip === 'hay').length
  assert.equal(hay, 10)
})

test('the stair of golden shoes never stops climbing and never leaves the room', () => {
  // The middle of what is struck, in octaves: it may only fall where the two octaves change places.
  for (let n = 0; n < 40; n++) {
    const steps = stair(n)
    for (const [rate, level] of steps) assert.ok(rate >= 1 && rate < 4 && level >= 0 && level <= 1)
    assert.ok(stair(n + 1)[0][0] > steps[0][0] || (n + 1) % 7 === 0)
  }
  // At the top of the octave the lower voice carries it alone, exactly where the next upper voice begins.
  assert.ok(stair(6)[1][1] < stair(6)[0][1] * .4)
  assert.ok(stair(7)[1][0] > stair(6)[0][0] && stair(7)[1][1] > .95)
})

const seat = (): SeatRough => ({leap:0, chain:0, left:0, home:-1, homeSize:0, out:false, shoes:0, string:-1, paid:-1, landed:-1, slam:0, aloft:0, burst:0})
function rig(t:Parameters<typeof fakeAudio>[0], who = 0, shared = true) {
  const {ctx, audio, node} = fakeAudio(t), track = trackById('brekka'), plan = roughPlan(track, false)
  const hits:ToyHit[] = [], rough = {plan, hits, serial:0, touched:new Float64Array(plan.toys.length), balls:[] as RoughState['balls'][number][], seats:[seat(), seat()], standing:() => true}
  const race = {track, time:10, rough, player:{distance:0, lateral:0, speed:30, air:0, climb:0}}
  const played:{name:string, gain:number, pan:number, cut?:number, t:number}[] = [], ducks:number[] = []
  const toys = new StripBank(audio, toyStrips)
  const s = {ctx:audio, duckMusic:(_:number, depth:number) => { ducks.push(depth) },
    toys:{play:(_:AudioNode, t:number, name:string, gain:number, pan:number, _rate:number, cut?:number) => { played.push({name, gain, pan, cut, t}) }, hold:toys.hold.bind(toys)},
    drive:{play:(_:AudioNode, t:number, name:string, gain:number) => { played.push({name, gain, pan:0, t}) }}} as unknown as ToyStudio
  const sound = new ToySound(s, asNode(node()), race as unknown as ToyRace, false, who, shared)
  const hit = (kind:ToyKind, by:number) => {
    const toy = plan.toys.find(q => q.kind === kind)!
    race.player.distance = toy.s
    race.player.lateral = toy.x
    hits.push({toy:toy.id, seat:by, time:race.time, speed:30, dx:0, away:0, weight:1})
    rough.serial++
    return toy
  }
  return {ctx, race, rough, played, ducks, sound, hit}
}

test('a hit is heard once, my own close, a rival over the grass, and split screen hears a rival once', t => {
  const {race, played, sound, hit} = rig(t)
  sound.update(0)
  const toy = hit('gate', 0)
  sound.update(.02); sound.update(.04)
  assert.deepEqual(played.map(p => p.name), ['gate'])
  assert.equal(played[0].cut, undefined)
  hit('gate', 1)
  race.player.distance = toy.s - 40
  race.player.lateral = toy.x + 20
  sound.update(.06)
  assert.equal(played.length, 2)
  assert.ok(played[1].gain < played[0].gain * .4 && played[1].cut! < 8000 && played[1].pan < -.3 && played[1].t > .1)
  const second = rig(t, 1, false)
  second.sound.update(0)
  second.hit('gate', 0); second.sound.update(.02)
  assert.equal(second.played.length, 0)
  second.hit('gate', 1); second.sound.update(.04)
  assert.equal(second.played.length, 1)
})

test('joining late plays nothing old, and a restart starts from nothing', t => {
  const {race, rough, played, sound, hit} = rig(t)
  for (let i = 0; i < 9; i++) hit('bale', 0)
  sound.update(0)
  assert.equal(played.length, 0)
  rough.serial = 0; rough.hits.length = 0; race.time = 0
  sound.update(.02)
  assert.equal(played.length, 0)
  hit('bale', 0)
  sound.update(.04)
  assert.equal(played.length, 1)
})

test('a chain climbs, a whole string runs up, and the leap home is as big as it was earned', t => {
  const {rough, played, ducks, sound} = rig(t), me = rough.seats[0]
  sound.update(0)
  me.chain = 1; sound.update(.02)
  assert.equal(played.length, 0, 'the first link is no chain')
  me.chain = 2; sound.update(.04)
  assert.deepEqual([...new Set(played.map(p => p.name))], ['link'])
  played.length = 0
  me.string = 10; sound.update(.06)
  assert.equal(played.filter(p => p.name === 'shoe').length, 8)
  played.length = 0
  me.home = 11; me.homeSize = .1; sound.update(.08)
  const small = played.splice(0)
  me.home = 12; me.homeSize = 1; sound.update(.1)
  assert.deepEqual(small.map(p => p.name), ['launch1'])
  assert.deepEqual(played.map(p => p.name), ['launch3', 'home'])
  assert.ok(played[0].gain > small[0].gain && ducks.length >= 3)
})

test('the saved leap growls while it grows and is gone at once on the road', t => {
  const {ctx, rough, sound} = rig(t), me = rough.seats[0]
  sound.update(0)
  me.out = true; me.leap = .3; sound.update(.02)
  const level = () => Math.max(0, ...ctx.nodes.filter(n => n.loop).flatMap(n => [...n.to]).map(n => n.gain.value))
  const small = level()
  me.leap = 1; sound.update(.04)
  assert.ok(small > .1 && level() > small * 1.8)
  me.out = false; me.leap = 0; sound.update(.06)
  assert.equal(level(), 0)
})

test('the parked aeroplane coughs awake as one comes near, roars when one drives round it, and is let go behind', t => {
  const {ctx, race, rough, sound} = rig(t), plane = {...rough.plan.toys[0], id:0, kind:'plane' as const, s:900, x:-24}
  const toys = (sound as unknown as {toys:unknown[], planes:unknown[]})
  toys.planes.push({toy:plane, pace:0, at:NaN})
  rough.touched[0] = -1
  const level = () => Math.max(0, ...ctx.nodes.filter(n => n.loop && n.buffer!.duration < 1.7).flatMap(n => [...n.to]).map(n => n.gain.value))
  let now = 0
  const wait = (metres:number, seconds:number) => { race.player.distance = 900 - metres; for (let i = 0; i < seconds * 60; i++) { ctx.currentTime = now += 1 / 60; race.time += 1 / 60; sound.update(now) } return level() }
  assert.equal(wait(300, 1), 0)
  assert.equal(ctx.nodes.filter(n => n.loop).length, 0, 'out of earshot it costs nothing')
  const near = wait(30, 3)
  assert.ok(near > .1)
  rough.touched[0] = race.time
  assert.ok(wait(12, 3) > near * 1.5)
  assert.equal(wait(300, 12), 0)
  assert.ok(ctx.nodes.filter(n => n.loop).every(n => !n.running))
})
