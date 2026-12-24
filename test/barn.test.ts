import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { BarnFile, corners, gather } from '../src/barn-file'
import { onSheet } from '../src/barn-art'
import type { BarnRoom } from '../src/barn-room'
import { cars, makeTune } from '../src/cars'
import { GarageInspection } from '../src/garage-inspection'
import { changeOf, GarageShow } from '../src/garage-show'
import { makeVehicle } from '../src/vehicle'

const file = () => {
  const b = readFileSync(new URL('../public/cars/hlada.car', import.meta.url))
  return new BarnFile(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
}

test('the workshop file is whole: every corner, every light, every picture on the walls', async () => {
  const barn = file(), { head } = barn
  const [place, steps, light0, light1, light2, spread] = await Promise.all(['place', 'index', 'light0', 'light1', 'light2', 'uv'].map(name => barn.table(name)))
  const index = corners(steps as Uint32Array), points = place.length / 4
  assert.ok(points > 200_000)
  assert.ok(index.every(i => i < points))
  for (const light of [light0, light1, light2]) assert.equal(light.length, 4 * points)
  // The spans follow each other without a gap, and what hangs on the walls comes last.
  let at = 0
  for (const span of [...head.spans, ...head.art]) {
    assert.equal(span.at, at, span.name)
    at += span.n
  }
  assert.equal(at, index.length)
  for (const wall of ['left', 'right', 'door', 'back', 'roof']) assert.ok(head.spans.some(s => s.name === wall && s.n > 0), wall)
  for (const { name, first, points: n } of head.art) for (let i = first; i < first + n; i++) {
    const [u, v] = onSheet(name, spread[2 * i] / 4095, spread[2 * i + 1] / 4095)
    assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1, name)
  }
  assert.ok(head.top.every(t => t > 0) && head.floorTop.every(t => t > 0))
  for (const picture of ['colour', 'form', 'ground0', 'ground1', 'ground2', 'floorColour', 'floorForm', 'aurora', 'sunset']) assert.ok(head.pictures[picture].size > 1000, picture)
})

test('packed tables come back as they were', () => {
  const raw = new Uint8Array([1, 2, 5, 6, 0, 1, 0, 2])
  assert.deepEqual([...gather(raw, { type: 'uint16', count: 2, wide: 2 })], [1, 5 + 0, 2 + 256, 6 + 512])
  assert.deepEqual([...corners(new Uint32Array([4, 1, 6]))], [2, 1, 4])
  assert.throws(() => gather(raw, { type: 'uint16', count: 3, wide: 2 }))
})

test('the garage tells the largest change first', () => {
  const tune = makeTune(cars[0])
  assert.equal(changeOf(tune, { ...tune }), '')
  assert.equal(changeOf(tune, { ...tune, paint: '#123456' }), 'paint')
  assert.equal(changeOf(tune, { ...tune, paint: '#123456', kit: 'rally' }), 'kit')
  assert.equal(changeOf(tune, { ...tune, wing: !tune.wing }), 'wing')
  assert.equal(changeOf(tune, { ...tune, rim: 'mesh' }), 'wheels')
  assert.equal(changeOf(tune, { ...tune, neon: !tune.neon }), 'neon')
})

/** The room without its file: only what the show asks of it. */
function stage() {
  const root = new T.Group(), table = new T.Group(), scene = new T.Scene().add(root, table), seen: number[] = []
  const barn = { root, table, welcome(o: T.Object3D) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); table.add(o) }, outline() {}, shade() {}, turn(a: number) { table.rotation.y = a }, strips() {}, light(b: number) { seen.push(b) } } as unknown as BarnRoom
  const show = new GarageShow(barn, new GarageInspection()), view = new T.PerspectiveCamera(32, 16 / 9, .1, 200)
  const model = (id: string, change = {}) => {
    const car = cars.find(c => c.id === id)!, built = makeVehicle(car, { ...makeTune(car), ...change })
    Object.assign(built.root.userData, { bike: id === 'motorbike', tallCab: id.startsWith('massey'), tractor: id.startsWith('massey') })
    return built
  }
  const run = (seconds: number, orbit = 0) => { for (let i = 0; i < seconds * 60; i++) show.frame(1 / 60, view, orbit, false, false, true) }
  return { show, view, table, root, scene, model, run, seen }
}

test('the next car rolls in while the last one rolls out, and stands where it should', () => {
  const { show, table, root, model, run } = stage(), first = model('cx30'), second = model('volvo')
  show.put(first, 'car', false)
  run(.2)
  assert.equal(first.root.parent, table)
  show.put(second, 'car', true)
  assert.equal(second.root.parent, root)
  assert.equal(first.root.parent, root)
  run(.7)
  assert.ok(first.root.position.length() > 2)
  assert.ok(second.root.position.length() > .5)
  run(1.6)
  assert.equal(first.root.parent, null)
  assert.equal(second.root.parent, table)
  assert.ok(second.root.position.length() < .02)
})

test('somebody who holds the button down gets the last car, and none stays behind', () => {
  const { show, table, root, model, run } = stage()
  show.put(model('cx30'), 'car', false)
  const last = model('motorbike')
  for (const id of ['volvo', 'massey', 'lancer', 'corolla']) { show.put(model(id), 'car', true); run(.12) }
  show.put(last, 'car', true)
  run(3)
  assert.equal(last.root.parent, table)
  assert.deepEqual(root.children, [])
  assert.equal(table.children.filter(o => !(o instanceof T.Light)).length, 1)
})

test('a new kit drops the car on its springs and it comes to rest', () => {
  const { show, model, run } = stage()
  show.put(model('cx30'), 'car', false)
  run(.1)
  const rally = model('cx30', { kit: 'rally' })
  show.put(rally, 'kit', true)
  run(.03)
  assert.ok(rally.root.position.y > .1)
  run(2)
  assert.ok(Math.abs(rally.root.position.y) < .003)
  assert.ok(Math.abs(rally.root.rotation.x) < .004)
})

test('the stick turns the car and the lens never goes through the floor or a wall', () => {
  const { show, view, model, run } = stage()
  for (const id of ['cx30', 'massey-max', 'motorbike']) {
    show.put(model(id), 'car', false)
    const before = show.angle
    run(.5, 1)
    assert.ok(Math.abs(show.angle - before) > .4, id)
    // Nobody touches anything for a minute: the cuts to a wheel, the lamps and the tail.
    for (let i = 0; i < 60 * 4; i++) {
      run(.25)
      const { x, y, z } = view.position
      assert.ok(Number.isFinite(x + y + z) && y > .12 && y < 3.4 && Math.hypot(x, z) < 11.6, id + ' ' + [x, y, z].map(v => v.toFixed(2)).join(' '))
    }
  }
})

test('the lamps go on one after the other and end at full light', () => {
  const { show, model, run, seen } = stage()
  show.strike()
  show.put(model('cx30'), 'car', false)
  run(2)
  assert.ok(seen[0] < .3)
  assert.equal(seen.at(-1), 1)
})
