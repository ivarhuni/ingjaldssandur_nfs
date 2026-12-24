import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { fly, planFlight, type Pose } from '../src/crash-flight'
import { apart } from '../src/crash-parts'
import { CrashSound } from '../src/crash-sound'
import { solid, Solids, touching, type Hull, type Touch } from '../src/crash-shapes'
import { inventory, kinds } from '../src/crash-stands'
import { clearFarms, deliverFarms, farmSheet } from '../src/farm-models'
import { Shrubs } from '../src/shrubs'
import { tracks } from '../src/tracks'
import { gives, treeSway, TreeSway } from '../src/tree-sway'

const out: Touch = { nx: 0, nz: 0, deep: 0, px: 0, pz: 0 }
const hull = (x: number, z: number, yaw: number): Hull => ({ x, z, fx: Math.sin(yaw), fz: -Math.cos(yaw), wide: .95, long: 2.2, low: 0, high: 1.6 })

test('nothing is passed through at 230 km/h, whatever it is and wherever the car comes from', () => {
  const things = [solid(0, 0, 0, .3, .05, .05, 0, 1, true), solid(1, 0, 0, 1.1, 2, .03, 0, 1), solid(2, 0, 0, 2.2, 5, 7, 0, 6), solid(3, 0, 0, .7, .5, 2.4, 0, 1)]
  for (const s of things) for (let k = 0; k < 64; k++) {
    const yaw = k * Math.PI / 32, speed = 64, step = speed / 120
    let met = false
    for (let d = -30; d < 30 && !met; d += step) {
      const car = hull(Math.sin(yaw) * d, -Math.cos(yaw) * d, yaw)
      met = touching(car, s, out)
      if (met) {
        assert.ok(out.deep > 0 && Math.abs(Math.hypot(out.nx, out.nz) - 1) < 1e-9)
        // Pushed that far, the two are apart.
        car.x += out.nx * (out.deep + 1e-6); car.z += out.nz * (out.deep + 1e-6)
        assert.equal(touching(car, s, { ...out }), false, s.id + ' from ' + k)
      }
    }
    assert.ok(met, s.id + ' from ' + k)
  }
})

test('a car beside a thing, over it or under it does not touch it', () => {
  assert.equal(touching(hull(0, 0, 0), solid(0, 1.2, 0, 0, .2, .2, 0, 1), out), false)
  assert.equal(touching(hull(0, 0, 0), solid(0, 1.1, 0, 0, .2, .2, 0, 1), out), true)
  assert.equal(touching({ ...hull(0, 0, 0), low: 3, high: 4.6 }, solid(0, 0, 0, 0, 1, 1, 0, 2), out), false)
  const all = new Solids()
  all.add(solid(0, 10, 10, .5, 3, 6, 0, 5))
  assert.equal(all.clear(10, 2, 1), true)
  assert.equal(all.clear(12, 9, 1), false)
  assert.equal(all.near(200, 200, 5, () => true), false)
})

test('a car pushed back by a wall stays low and on its wheels, comes down in the open within a second and points where it can drive', () => {
  const all = new Solids(), wall = all.add(solid(0, 0, 0, 0, 6, 8, 0, 6))
  all.add(solid(1, 0, 30, 0, 8, 6, 0, 6))
  const free = (x: number, z: number, r: number) => all.clear(x, z, r)
  for (let k = 0; k < 40; k++) {
    const yaw = Math.PI * (.4 + 1.2 * k / 40) - Math.PI / 2, x = -5 + k / 4, z = 10.3, speed = 8 + 1.4 * k
    const f = planFlight({ x, y: 0, z, yaw, nx: 0, nz: 1, speed, far: Math.min(7, 4 + speed * .1), high: Math.min(.6, .25 + speed * .02), flips: 0, rolls: 0, ground: () => 0, free })
    const p: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }
    let t = 0
    while (!fly(f, 1 / 60, p)) { t += 1 / 60; assert.ok(p.y > -.2 && p.y < .75); assert.equal(p.pitch, 0); assert.equal(p.roll, 0) }
    assert.ok(t < 1, 'took ' + t)
    assert.ok(Math.abs(p.y) < .01 && p.pitch === 0)
    assert.ok(free(p.x, p.z, 2.5))
    for (const d of [5, 10]) assert.ok(free(p.x + Math.sin(p.yaw) * d, p.z - Math.cos(p.yaw) * d, 2), 'way on from ' + k)
  }
  assert.ok(wall.on)
})

test('a tool falls into its own parts and nothing of it is lost', () => {
  deliverFarms(new Uint8Array(readFileSync('public/farms/yard.farm')).buffer)
  try {
    for (const id of ['bicycle', 'trailer', 'barrow', 'churns', 'barrel', 'post', 'postbox', 'tyres', 'cairn', 'feeder', 'rake']) {
      const sheet = farmSheet(id, 0)!, parts = apart(sheet)
      assert.ok(parts.length >= 2 && parts.length <= 12, id + ' has ' + parts.length)
      assert.equal(parts.reduce((n, p) => n + p.sheet.index.length, 0), sheet.index.length, id)
      for (const { home, half, sheet: s } of parts) for (let i = 0; i < s.position.length; i++) assert.ok(Math.abs(s.position[i]) <= half[i % 3] + 1e-4 && Number.isFinite(home[i % 3]))
    }
  } finally { clearFarms() }
})

test('every tree of the groves can be run into, bends out of the picture and whips back up', () => {
  const track = tracks.find(t => t.id === 'brekka')!, bushes = new Shrubs(track, { origin: { value: new T.Vector2() } }, {}), scene = new T.Group()
  scene.add(bushes.root)
  const told = inventory(scene, new Solids())
  assert.ok(told.stands.length > 250 && told.stands.every(s => kinds[s.name].grows && s.solid.hx < 1.2 && s.high > 2 && s.high < 8 && s.solid.on), 'found ' + told.stands.length)
  // Seven metres behind the car is the lens. What stands between them goes to its own side, and the farther from their line the less.
  const car = { x: 0, z: 0 }, eye = { x: 0, z: 7 }
  for (const x of [-4, -2, -.5, .5, 2, 4]) for (const z of [0, 3, 6]) {
    const [lx, lz] = gives({ x, z }, car, eye)
    assert.ok(lx * x > 0 && Math.abs(lz) < 1e-9)
    assert.ok(Math.abs(x) > 2 || Math.abs(lx) > 1.9, x + ' leans ' + lx)
  }
  assert.ok(Math.hypot(...gives({ x: 1, z: -8 }, car, eye)) < .01 && Math.hypot(...gives({ x: 6.3, z: 3 }, car, eye)) < .01)
  const sway = new TreeSway(), tree = { x: 1, z: 3 }, lean = () => treeSway.bent.value[0].z
  for (let k = 0; k < 30; k++) { sway.hold(tree, gives(tree, car, eye)); sway.step(1 / 60) }
  assert.equal(treeSway.bends.value, 1)
  assert.ok(lean() > 2)
  let past = 0
  for (let k = 0; k < 240; k++) { sway.step(1 / 60); if (treeSway.bends.value) past = Math.min(past, lean()) }
  assert.ok(past < -.6 && past > -2.2, 'swung to ' + past)
  assert.equal(treeSway.bends.value, 0)
})

test('the church answers a bump with one stroke of its bell, and then not for twenty seconds', () => {
  let strokes = 0
  const node = () => ({ gain: { value: 0 }, pan: { value: 0 }, playbackRate: { value: 0 }, connect: (to: unknown) => to, disconnect() {}, start: () => void strokes++ })
  const ctx = { currentTime: 3, sampleRate: 8000, createBuffer: () => ({ copyToChannel() {} }), createBufferSource: node, createGain: node, createStereoPanner: node }
  const sound = new CrashSound(() => ({ ctx, out: {} }) as never)
  while (!sound.prepare());
  for (; ctx.currentTime < 63; ctx.currentTime += .5) sound.toll(0, 0)
  assert.equal(strokes, 3)
})
