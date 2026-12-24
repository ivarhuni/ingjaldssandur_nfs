import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import type { AirField } from '../src/air-field'
import { aloft } from '../src/aloft'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { Grain } from '../src/grains'
import { withOpenSides } from '../src/open-track'
import { Race } from '../src/race'
import { makeSpray } from '../src/spray'
import { Stage } from '../src/stage'
import { racingTracks } from '../src/tracks'

// What the tyres tear loose on High: dust into the air of the valley, and stones,
// clods, blades and lumps of snow as things of their own.
const farm = racingTracks.find(t => t.id === 'brekka')!, open = withOpenSides(farm, true)
const car = cars.find(c => c.id === 'cx30')!
test.beforeEach(() => activateGraphics({ quality: 'high' }))
test.afterEach(() => { activateGraphics({ quality: 'low' }); delete aloft.air })

/** What was thrown into the air in the last step: where, how much of it and how it moves. */
function puffs(air: AirField) {
  const { frames, frame } = air as unknown as { frames: { list: Float32Array, count: number }[], frame: number }, { list, count } = frames[frame]
  return Array.from({ length: count }, (_, i) => list.subarray(i * 12, i * 12 + 12)).filter(p => p[3] === 0 && p[8] > 0).map(p => ({ x: p[0], z: p[1], vx: p[4], vz: p[5], amount: p[8] }))
}
function run({ track = farm, lateral = 0, winter = false, light = 'day' as 'day' | 'rain', hz = 60, metres = 24, yaw = 0, speed = 40, pack = true } = {}) {
  const race = new Race(track, car, makeTune(car), false, 'rookie', 1), spray = makeSpray(track, light, true, undefined, winter, pack)
  race.countdown = 0
  const go = () => {
    Object.assign(race.player, { speed, distance: 319, lateral, yaw })
    spray.update(1 / hz, race)
    let amount = 0
    for (let d = speed / hz; d <= metres + 1e-6; d += speed / hz) {
      race.player.distance = 319 + d
      spray.update(1 / hz, race)
      if (spray.air) for (const p of puffs(spray.air)) amount += p.amount
    }
    return amount
  }
  const amount = go(), { geometry } = aloft.air!.grains.mesh, { shape, birth } = geometry.attributes
  return { race, spray, go, amount, count: geometry.instanceCount, birth, kinds: Array.from({ length: geometry.instanceCount }, (_, i) => Math.floor(shape.getY(i))),
    records: () => (shape as T.InterleavedBufferAttribute).data.array.slice(0, geometry.instanceCount * 16) }
}

test('stones and dust leave the ground inside the yawed rear contact on both sides of a slide', () => {
  for (const yaw of [-.49, .49]) {
    // Two steps, so everything there comes from the way between them.
    const { birth, count, spray } = run({ yaw, speed: 46, metres: 46 / 60 })
    const contact = (distance: number, side: number) => {
      const { position: p, right: r, forward: f } = farm.at(distance), c = Math.cos(yaw), s = Math.sin(yaw), along = -1.36 * c - side * .82 * s, across = side * .82 * c - 1.36 * s
      return new T.Vector2(p.x + r.x * across + f.x * along, p.z + r.z * across + f.z * along)
    }
    const wheels = [-1, 1].map(side => [contact(319, side), contact(319 + 46 / 60, side)]), at = new T.Vector2(), way = new T.Vector2()
    const off = (x: number, z: number) => Math.min(...wheels.map(([a, b]) => {
      way.copy(b).sub(a)
      return at.set(x, z).sub(a).addScaledVector(way, -T.MathUtils.clamp(at.dot(way) / way.lengthSq(), 0, 1)).length()
    }))
    assert.ok(count > 6, String(count))
    for (let i = 0; i < count; i++) assert.ok(off(birth.getX(i), birth.getZ(i)) < .12, 'a stone off the tread ' + off(birth.getX(i), birth.getZ(i)))
    const thrown = puffs(spray.air!)
    assert.ok(thrown.length > 2)
    for (const p of thrown) assert.ok(off(p.x, p.z) < .02)
  }
})

test('each ground gives what it is made of: stones, turf with its blades, lumps of snow, and nothing dry in the rain', () => {
  const share = (kinds: number[], ...of: number[]) => kinds.filter(k => of.includes(k)).length / kinds.length
  const road = run(), field = run({ track: open, lateral: 14 }), snow = run({ winter: true }), rain = run({ light: 'rain' })
  assert.ok(road.count > 60 && field.count > 40 && snow.count > 60, [road.count, field.count, snow.count].join())
  assert.ok(share(road.kinds, Grain.Pebble) > .7 && !road.kinds.includes(Grain.Blade))
  assert.ok(share(field.kinds, Grain.Blade) > .4 && share(field.kinds, Grain.Clod) > .2, field.kinds.join(''))
  assert.ok(share(snow.kinds, Grain.Snow) > .75)
  assert.equal(rain.count, 0)
  // Turf holds its earth. Rain leaves a thin mist.
  assert.ok(field.amount < .5 * road.amount && field.amount > 0)
  assert.ok(rain.amount > 0 && rain.amount < road.amount)
})

test('a car that flies over the heath leaves nothing behind, and tears up the ground all round where it comes down', () => {
  const share = (kinds: number[], of: number) => kinds.filter(k => k === of).length / kinds.length
  const leap = ({ track = open, lateral = 14, heath = 1, winter = false, light = 'day' as 'day' | 'rain' } = {}) => {
    const race = new Race(track, car, makeTune(car), false, 'rookie', 1), spray = makeSpray(track, light, true, undefined, winter), { geometry } = spray.air!.grains.mesh
    race.countdown = 0
    let distance = 319
    const go = (frames: number, air: number) => {
      const from = geometry.instanceCount
      let dust = 0
      for (let i = 0; i < frames; i++) {
        Object.assign(race.player, { speed: 36, distance: distance += .6, lateral, heath, air })
        spray.update(1 / 60, race)
        for (const p of puffs(spray.air!)) dust += p.amount
      }
      const { shape, birth, motion } = geometry.attributes, grains = Array.from({ length: geometry.instanceCount - from }, (_, k) => from + k)
      return { dust, kinds: grains.map(k => Math.floor(shape.getY(k))), at: grains.map(k => new T.Vector2(birth.getX(k), birth.getZ(k))), up: grains.map(k => motion.getY(k)) }
    }
    const rolls = go(30, 0), flies = go(24, 1.4), lands = go(1, 0), { position: p, right: r, forward: f } = track.at(distance)
    const sides = [0, 0, 0, 0]
    for (const g of lands.at) {
      g.sub(new T.Vector2(p.x + r.x * lateral, p.z + r.z * lateral))
      sides[(g.x * f.x + g.y * f.z > 0 ? 2 : 0) + (g.x * r.x + g.y * r.z > 0 ? 1 : 0)]++
    }
    return { rolls, flies, lands, sides }
  }
  const field = leap(), road = leap({ track: farm, lateral: 0, heath: 0 })
  for (const { rolls, flies, lands, sides } of [field, road, leap({ winter: true })]) {
    assert.ok(rolls.kinds.length > 20 && rolls.dust > 0)
    assert.deepEqual([flies.kinds.length, flies.dust], [0, 0], 'nothing leaves a tyre in the air')
    assert.ok(lands.kinds.length > 60 && lands.dust > 0, String(lands.kinds.length))
    assert.ok(sides.every(n => n > .15 * lands.kinds.length), 'on every side: ' + sides)
    assert.ok(Math.max(...lands.up) > 3)
  }
  assert.ok(share(field.lands.kinds, Grain.Blade) > .3 && share(field.lands.kinds, Grain.Clod) > .25, field.lands.kinds.join(''))
  assert.ok(field.lands.kinds.length > 1.6 * road.lands.kinds.length && !road.lands.kinds.includes(Grain.Blade))
  assert.ok(share(leap({ light: 'rain' }).lands.kinds, Grain.Clod) > .8, 'in the rain it is lumps of earth')
})

test('a metre of road gives as much at any frame rate, and a new start throws the same again', () => {
  const [slow, usual, quick] = [30, 60, 144].map(hz => run({ hz, yaw: .2 }))
  for (const other of [slow, quick]) {
    assert.ok(Math.abs(other.count / usual.count - 1) < .15, other.count + ' for ' + usual.count)
    assert.ok(Math.abs(other.amount / usual.amount - 1) < .1, other.amount + ' for ' + usual.amount)
  }
  const { spray, go, records } = run(), before = records()
  spray.reset()
  assert.equal(spray.air!.grains.mesh.visible, false)
  go()
  assert.deepEqual(records(), before)
})

test('the other cars of a network race throw theirs into the air of the first four', () => {
  const race = new Race(farm, car, makeTune(car), false, 'rookie', 1), [first, second] = [true, false].map(pack => makeSpray(farm, 'day', true, undefined, false, pack))
  const air = first.air!, { geometry } = air.grains.mesh, alone = run().count
  race.countdown = 0
  // One frame after the other as the packs of a network race are (network-circuit.ts).
  aloft.air = air
  assert.equal(second.air, undefined, 'they have none of their own')
  let own = 0, both = 0
  for (let i = 0; i <= 36; i++) {
    Object.assign(race.player, { speed: 40, distance: 319 + i * 40 / 60, lateral: 0 })
    first.update(1 / 60, race)
    own += puffs(air).length
    race.player.lateral = 2.5
    second.update(1 / 60, race)
    both += puffs(air).length
  }
  assert.ok(Math.abs(both / own - 2) < .2, own + ' and with them ' + both)
  assert.ok(Math.abs(geometry.instanceCount / alone - 2) < .3, geometry.instanceCount + ' for ' + alone)
  second.reset()
  assert.ok(geometry.instanceCount > 1.7 * alone, 'and they cannot clear that of the others')
})

test('whatever draws a race lets its air pass: a drive of a story and a network race as well', () => {
  const seen: unknown[] = [], view = new T.PerspectiveCamera(), canvas = {}
  const nothing = { settle() {}, measure() {}, still() {} }
  const stage = Object.assign(Object.create(Stage.prototype), { view, canvas, vehicles: [], beams: [], lensMotion: nothing, multisample: { draw() { seen.push('drawn') } }, aa: 0 }) as Stage
  aloft.air = { step: (...now: unknown[]) => { seen.push(...now) } } as unknown as AirField
  stage.renderView(0, 0, true)
  assert.deepEqual(seen, [canvas, view, 'drawn'])
})
