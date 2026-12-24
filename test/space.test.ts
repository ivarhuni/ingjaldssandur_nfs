import assert from 'node:assert/strict'
import test from 'node:test'
import { decayTime } from '../scripts/sound-lab/metrics'
import { Biquad } from '../scripts/sound-lab/signal'
import { courseGenerations } from '../src/family-circuits'
import type { PieceSpec } from '../src/set-piece'
import { answer, Fell, response, roomIds, rooms, Space } from '../src/space'
import { curtain, lee, spotAt, zoneCostumes, zoneOf } from '../src/space-zones'
import { asNode, fakeAudio } from './fake-audio'

const rate = 48000
const made = new Map(roomIds.map(id => [id, response(id, rate)]))

test('each room dies away at its own pace in every band, within a tenth', () => {
  for (const id of roomIds) for (const [i, hz] of [250, 1000, 4000].entries()) {
    const [left, right] = made.get(id)!, wanted = rooms[id].decay[i]
    const off = (x: Float32Array) => Math.abs(decayTime(x, rate, hz) / wanted - 1)
    assert.ok(off(left.map((x, k) => (x + right[k]) / 2)) < .1, `${id} ${hz} Hz`)
    // A short room is few random numbers, so one ear alone may stray further.
    assert.ok(off(left) < .2 && off(right) < .2, `${id} ${hz} Hz in one ear`)
  }
})

test('a room carries the energy of one click, so its send is its level, and it is the same on every start', () => {
  for (const id of roomIds) {
    const [left, right] = made.get(id)!
    let energy = 0
    for (const ear of [left, right]) for (const x of ear) { assert.ok(Number.isFinite(x)); energy += x * x }
    assert.ok(Math.abs(energy - 1) < .001, id)
    assert.equal(left.length, Math.round(rooms[id].seconds * rate))
  }
  assert.deepEqual(response('barn', rate), made.get('barn'))
})

test('a car in the rain has no comb of its own: a steady road does not whistle in it', () => {
  // The road and its room together, in both ears at once, bin by bin as an ear would.
  const [left, right] = made.get('cab')!, send = 10 ** (rooms.cab.sendDb / 20) / 2, size = 2048
  const level = Array.from({length: 200}, (_, k) => {
    const turn = 2 * Math.PI * k / size
    let re = 1, im = 0
    for (let i = 0; i < 3000; i++) { const x = (left[i] + right[i]) * send; re += x * Math.cos(turn * i); im -= x * Math.sin(turn * i) }
    return 10 * Math.log10(re * re + im * im)
  })
  for (let k = 11; k < 170; k++) {
    const half = Math.max(7, Math.round(k * .14)), round = level.slice(Math.max(0, k - half), k + half + 1)
    const over = level[k] - round.reduce((a, b) => a + b) / round.length
    assert.ok(over < 3, Math.round(k * rate / size) + ' Hz stands ' + over.toFixed(1) + ' dB out')
  }
})

test('the two ears agree in the bass and differ above it', () => {
  const likeness = (a: Float32Array, b: Float32Array) => {
    let ab = 0, aa = 0, bb = 0
    for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i] }
    return ab / Math.sqrt(aa * bb)
  }
  for (const id of ['valley', 'tunnel'] as const) {
    const at = (hz: number) => likeness(...made.get(id)!.map(ear => Biquad.of('bandpass', rate, hz, 2).run(ear.slice(rate * .3))) as [Float32Array, Float32Array])
    assert.ok(at(130) > .85, id + ' bass ' + at(130))
    assert.ok(Math.abs(at(2000)) < .35, id + ' treble ' + at(2000))
  }
})

test('a tunnel answers every 23 ms', () => {
  const [left, right] = made.get('tunnel')!
  const loudest = (from: number, to: number) => {
    let at = 0, most = 0
    for (let i = Math.round(from * rate); i < to * rate; i++) { const x = Math.abs(left[i]) + Math.abs(right[i]); if (x > most) { most = x; at = i / rate } }
    return at
  }
  for (let i = 1; i <= 4; i++) assert.ok(Math.abs(loudest(.023 * i - .008, .023 * i + .008) - .023 * i) < .0012, 'wall ' + i)
})

const cards = Object.values(courseGenerations).flatMap(file => [file.v4, ...(file.v5 ? [file.v5] : [])])
const dresses = cards.flatMap(card => card.pieces ?? []).filter(p => p.kind === 'dress')

test('every tunnel on a course card has a sound, and every sound belongs to a piece on a card', () => {
  const tunnels = dresses.filter(p => p.profile === 'tunnel')
  assert.ok(tunnels.length >= 14)
  for (const piece of tunnels) assert.ok(zoneOf(piece), piece.id)
  for (const costume of zoneCostumes) assert.ok(dresses.some(p => p.costume === costume), costume)
  assert.equal(zoneOf({...tunnels[0], costume: 'picture-screens'}), undefined)
})

test('an arch is passed inside its own piece, and only open arches have them', () => {
  for (const piece of dresses) {
    const zone = zoneOf(piece)
    if (!zone) continue
    assert.equal(!zone.room, zone.hoops.length > 0, piece.id)
    assert.ok(zone.hoops.every((d, i) => d >= zone.start && d <= zone.end && (!i || d > zone.hoops[i - 1])), piece.id)
  }
})

test('the wind drops twelve metres before the mouth, and the falls hang over both mouths', () => {
  const zones = [zoneOf({id: 'a', kind: 'dress', profile: 'tunnel', start: 30, span: 200, costume: 'waterfall'} as PieceSpec)!]
  const at = (d: number) => spotAt(zones, 1000, d)
  assert.equal(at(30 - lee - 1).shelter, 0)
  assert.ok(Math.abs(at(30 - lee / 2).shelter - .5) < 1e-9)
  assert.deepEqual([at(31).shelter, at(31).room, at(29).room, at(231).room], [1, 'tunnel', 'valley', 'valley'])
  assert.equal(at(30).curtain, 1)
  assert.equal(at(230).curtain, 1)
  assert.ok(at(30 - curtain).curtain <= .5 && at(130).curtain < .01)
  // The same place one lap on and one lap back.
  assert.deepEqual(at(1031), at(31))
  assert.deepEqual(at(-969), at(31))
})

test('never more than two rooms run at once, and standing still costs nothing', async t => {
  const {ctx, audio, node} = fakeAudio(t), space = new Space(audio, asNode(node()))
  await space.prepare(roomIds)
  let events = 0
  for (const [i, id] of ['valley', 'tunnel', 'valley', 'barn', 'harbour', 'cab', 'tunnel'].entries()) {
    ctx.currentTime = i * .2
    space.enter(id as typeof roomIds[number], ctx.currentTime)
    assert.ok(space.live <= 2, 'live ' + space.live)
    assert.equal(space.room, id)
    const before = ctx.nodes.reduce((n, x) => n + x.gain.events, 0)
    space.enter(id as typeof roomIds[number], ctx.currentTime + .1)
    assert.equal(ctx.nodes.reduce((n, x) => n + x.gain.events, 0), before)
    events = before
  }
  assert.ok(events > 0)
  ctx.currentTime = 20
  space.enter('tunnel', 20)
  assert.equal(space.live, 1)
  space.enter(undefined, 21)
  space.enter(undefined, 30)
  assert.equal(space.live, 0)
})

test('an answer on its way keeps its wall, and the next one gets the new walls', t => {
  const {ctx, audio, node} = fakeAudio(t), fell = new Fell(audio, asNode(node()))
  const ways = ctx.nodes.filter(n => n.delayTime.events), first = () => ways[0].delayTime.value
  const wall = (seconds: number) => [{seconds, hz: 900, gain: .7, pan: .3}]
  fell.walls(wall(1.4), 1)
  assert.equal(first(), 1.4)
  fell.sent(2, .5)
  fell.walls(wall(2.2), 2.1)
  assert.equal(first(), 1.4, 'the pitch would slide')
  fell.walls(wall(2.2), 6)
  assert.equal(first(), 2.2)
  fell.walls(wall(9), 7)
  assert.ok(first() <= answer.longest)
})
