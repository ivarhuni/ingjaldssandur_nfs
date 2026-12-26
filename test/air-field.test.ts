import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { AirField } from '../src/air-field'
import { aloft } from '../src/aloft'
import { FireClouds } from '../src/fire-cloud'
import { Flames } from '../src/flames'
import { GlowLights, glowsInAir, glowUniforms } from '../src/glow-lights'
import { Grain, Grains } from '../src/grains'
import { groundCell, groundCells, GroundMap, groundUnder } from '../src/ground-map'
import { lampField } from '../src/lamp-field'
import { Sparks } from '../src/sparks'
import { landAt } from '../src/terrain-height'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import { TyreFire } from '../src/tyre-fire'

const track = racingTracks.find(t => t.id === 'brekka') ?? racingTracks[0]

test('the ground the card reads is the road and the land that are drawn, wherever the lens goes', () => {
  const map = new GroundMap(track), under = groundUnder(track), land = landAt(track)
  let far = 0
  for (const d of [20, 24, 31, 90, 92, 400, 1300]) {
    const { position: p, forward: f, right: r } = track.at(d, makeTrackFrame())
    // A cut is worked out within a few frames, nearest rows first.
    for (let i = 0; i < 3; i++) map.follow(p.x, p.z)
    for (const [along, across] of [[0, 0], [12, 1.5], [-9, -2], [30, 0]]) {
      const x = p.x + f.x * along + r.x * across, z = p.z + f.z * along + r.z * across
      far = Math.max(far, Math.abs(map.at(x, z) - under(x, z)))
    }
    assert.ok(Math.abs(under(p.x, p.z) - p.y) < .03, 'the middle of the road')
    const x = p.x + r.x * 40, z = p.z + r.z * 40
    assert.equal(under(x, z), land.height(x, z))
  }
  assert.ok(far < .06, 'off by ' + far)
})

test('a place keeps its cell in the map while the lens drives past it', () => {
  const map = new GroundMap(track), { position: p, forward: f } = track.at(300, makeTrackFrame()), heights = () => (map.texture.image as { data: Float32Array }).data
  map.follow(p.x, p.z, true)
  const i = Math.floor(p.x / groundCell) & groundCells - 1, j = Math.floor(p.z / groundCell) & groundCells - 1, before = heights()[j * groundCells + i]
  for (let k = 1; k < 12; k++) map.follow(p.x + f.x * k * 2, p.z + f.z * k * 2)
  assert.equal(heights()[j * groundCells + i], before)
  assert.equal(map.follow(p.x + f.x * 22, p.z + f.z * 22), false, 'nothing to do while it stands')
})

test('grains are written once, wrap round their ring, and are gone when the last has had its time', () => {
  const seconds = { value: 0 }, grains = new Grains(8, () => undefined, seconds, new T.Vector2()), { geometry } = grains.mesh
  const add = (start: number, stay: number) => grains.add(Grain.Pebble, 1, 2, 3, start, 4, 5, 6, .02, stay, 0x808080, .5)
  for (let i = 0; i < 5; i++) add(0, 2)
  grains.flush()
  assert.equal(geometry.instanceCount, 5)
  assert.equal(grains.mesh.visible, true)
  for (let i = 0; i < 6; i++) add(1, 2)
  grains.flush()
  assert.equal(geometry.instanceCount, 8, 'never more than it has room for')
  const { shape, motion } = geometry.attributes
  assert.equal(Math.floor(shape.getY(0)), Grain.Pebble)
  assert.equal(motion.getW(0), 2)
  seconds.value = 3.1
  grains.flush()
  assert.equal(grains.mesh.visible, false)
  assert.equal(geometry.instanceCount, 0)
  add(3.1, 1)
  grains.reset()
  assert.equal(grains.mesh.visible, false, 'a new race starts on clean gravel')
})

test('the air of a race signs in, is asked how near a lens is, and signs out with its valley', () => {
  const air = new AirField(track, 'dust', 0xbcae98)
  assert.equal(aloft.air, air)
  assert.equal(air.near(0, 0), 0, 'nobody has looked yet')
  air.begin(1)
  assert.equal(air.seconds, 1)
  air.puff(0, 0, .5, 1, 1, 1, 1, .2, .4)
  air.reset()
  assert.equal(air.seconds, 0)
  air.root.traverse(o => (o as T.Mesh).geometry?.dispose())
  assert.equal(aloft.air, undefined)
})

test('the strongest lights win a place, and the air takes the strongest of those', () => {
  const glow = new GlowLights()
  glow.begin()
  for (let i = 1; i <= 40; i++) glow.add(i, 0, 0, 5, 0xffffff, i)
  glow.end()
  assert.equal(glow.mesh.geometry.instanceCount, 28)
  assert.equal(glowUniforms.glowCount.value, glowsInAir)
  assert.deepEqual(glowUniforms.glowAt.value.map(v => v.x), [40, 39, 38, 37, 36, 35])
  glow.begin()
  glow.end()
  assert.equal(glow.mesh.visible, false)
  assert.equal(glowUniforms.glowCount.value, 0)
})

test('on dark land a fire goes into the map of lamps once, and is not laid over the picture as well', () => {
  const glow = new GlowLights(), written = () => (lampField as unknown as { brief: number[] }).brief.length / 12
  // The map takes lights once it has been made, and that needs a driver.
  const map = lampField as unknown as { target?: T.WebGLRenderTarget }
  map.target = new T.WebGLRenderTarget(1, 1)
  lampField.clear()
  glow.begin()
  glow.add(0, 0, 0, 5, 0xffaa66, 2)
  assert.equal(written(), 0, 'by day the picture is enough')
  glow.night = true
  glow.begin()
  glow.add(0, 0, 0, 5, 0xffaa66, 2)
  glow.add(1, 0, 0, 5, 0x5aa0ff, 2, false)
  glow.end()
  assert.equal(written(), 1, 'the flame of a boost is there already')
  assert.equal(glow.mesh.visible, false)
  assert.equal(glowUniforms.glowCount.value, 2, 'the dust is lit by both')
  glow.begin()
  glow.end(true)
  assert.equal(glow.mesh.visible, true, 'its program is made behind the loading screen all the same')
  lampField.clear()
  map.target = undefined
})

test('each step of a drift burns longer than the last, and letting go is a burst that ends', () => {
  const sparks = new Sparks(4096, 'Test', 'tyre sparks'), flames = new Flames(64, 'Test', 'flames'), glow = new GlowLights(), fire = new TyreFire(sparks, flames, glow)
  const tread = { at: new T.Vector3(0, .1, 0), back: new T.Vector3(0, 0, 1), out: new T.Vector3(1, 0, 0) }
  const longest = (tier: number, launch = false, kick = 0) => {
    flames.begin()
    glow.begin()
    fire.tyre(0, tread, 1 / 60, .4, { tier, power: tier / 3, kick, speed: 40, slip: .5, color: 0x5de8ee, launch }, true)
    glow.end()
    const { from } = flames.mesh.geometry.attributes
    return Math.max(0, ...Array.from({ length: flames.count }, (_, i) => from.getW(i)))
  }
  const steps = [0, 1, 2, 3].map(tier => longest(tier))
  assert.equal(steps[0], 0)
  assert.ok(steps[1] > .15 && steps[1] < steps[2] && steps[2] < steps[3] && steps[3] < 1.5, String(steps))
  assert.ok(longest(3, true, 1) > .5)
  const before = sparks.mesh.geometry.instanceCount
  assert.equal(longest(3, true, 0), 0, 'the burst is over')
  assert.equal(sparks.mesh.geometry.instanceCount, before)
})

test('no more fires burn at once than there is room for, and the oldest give way', () => {
  const fires = new FireClouds(new T.Vector2()), at = { x: 0, y: 0, z: 0, radius: 4, life: 4, seed: .5, fuel: 1, soil: 0 }
  fires.begin()
  assert.equal(fires.fresh(0), 0)
  for (let i = 0; i < 14; i++) fires.add({ ...at, age: i * .25 })
  assert.equal(fires.any(0), true)
  assert.equal(fires.any(1), false, 'the other lens has a list of its own')
  assert.equal(fires.fresh(0), 1)
  fires.begin()
  fires.add({ ...at, age: 1.2 })
  fires.add({ ...at, age: 9 })
  assert.equal(fires.fresh(0), 0, 'a second later the road is clear again')
  fires.clear()
  assert.equal(fires.any(0), false)
  fires.dispose()
})
