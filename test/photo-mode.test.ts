import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Group, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { CameraMotion } from '../src/camera-motion'
import { cars, makeTune } from '../src/cars'
import { takeFocus } from '../src/focus'
import { Race, localGridSize } from '../src/race'
import { layoutOf, papers } from '../src/show/photo-paper'
import { angleOf, carShots, leans, lenses, PhotoFlight, shutters, still, stops } from '../src/show/photo-flight'
import { skyDirection } from '../src/sky'
import { makeJumpPose, stuntFrame } from '../src/stunt-pose'
import { terrainFor } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'
import type { VehicleModel } from '../src/types'

const track = racingTracks.find(t => t.id === 'brekka')!, land = terrainFor(track)
function scene(distance = 300) {
  const race = new Race(track, cars.find(c => c.id === 'cx30')!, makeTune(cars[0]), false, 'club', 0, true, undefined, undefined, false, localGridSize)
  race.racers.forEach((r, i) => { r.distance = distance - 8 * i; r.speed = 45 })
  const models = race.racers.map(r => {
    const frame = track.at(r.distance), root = new Group()
    stuntFrame(track, r.distance, r.lateral, r.speed, frame, makeJumpPose())
    root.position.copy(frame.position).addScaledVector(frame.right, r.lateral)
    root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(frame.right, new Vector3().crossVectors(frame.right, frame.forward), frame.forward.clone().negate()))
    return { root } as unknown as VehicleModel
  })
  const flight = new PhotoFlight({ state: race, own: 0, height: (x, z) => land.height(x, z), sun: skyDirection(track, 'day') }), cam = new PerspectiveCamera(40, 1.6)
  const draw = () => { for (const m of models) m.root.visible = true; flight.pose(models); flight.aim(cam); cam.updateMatrixWorld(); cam.updateProjectionMatrix() }
  draw()
  return { race, models, flight, cam, draw }
}

test('every ready picture has the whole car in it, from above the ground', () => {
  const { flight, cam, draw, models } = scene()
  for (let k = 0; k < carShots; k++) {
    flight.show(k)
    for (let i = 0; i < 90; i++) { flight.step(1 / 60); draw(); assert.ok(flight.eye.y >= land.height(flight.eye.x, flight.eye.z) + .1) }
    assert.ok(!flight.flying, 'shot ' + k + ' arrives')
    const heart = flight.heart(0, new Vector3()).project(cam)
    assert.equal(flight.subject, 0, 'shot ' + k + ' is of the car')
    assert.ok(Math.abs(heart.x) < .7 && Math.abs(heart.y) < .8 && heart.z < 1, 'shot ' + k)
    assert.ok(models[0].root.visible)
    const corners = flight.frame(cam)!
    assert.ok(corners.w > .08 && corners.h > .03)
  }
})

test('whoever flies keeps the car, stays over the land and comes to rest', () => {
  const { flight, cam, draw } = scene(), heart = new Vector3(), before = flight.heart(0, heart).project(cam).clone()
  for (let i = 0; i < 90; i++) { flight.step(1 / 60, { ...still, x: 1 }); draw() }
  const after = flight.heart(0, heart).project(cam)
  assert.ok(Math.abs(after.x - before.x) < .05 && Math.abs(after.y - before.y) < .05, 'it stays where it was in the picture')
  for (let i = 0; i < 240; i++) { flight.step(1 / 60, { ...still, lift: -1 }); draw() }
  assert.ok(flight.eye.y >= land.height(flight.eye.x, flight.eye.z) + .2, 'never into the ground')
  for (let i = 0; i < 120; i++) flight.step(1 / 60)
  assert.ok(!flight.flying && !flight.changed, 'a still picture costs nothing')
  for (let i = 0; i < 60 * 60; i++) flight.step(1 / 60, { ...still, y: 1, lift: 1 })
  assert.ok(flight.eye.distanceTo(flight.heart(0, heart)) < 1600, 'the valley ends somewhere')
})

test('a longer lens and a wider iris leave more soft, a pinhole nothing', () => {
  const { flight, draw } = scene()
  flight.stop = 0
  draw()
  assert.equal(takeFocus(), undefined)
  let least = 0
  for (let i = 1; i < stops.length; i++) { flight.stop = i; draw(); const { lens, at } = takeFocus()!; assert.ok(lens > least && at > 1); least = lens }
  assert.ok(Math.abs(angleOf(lenses[0]) - 53.1) < .1 && angleOf(lenses.at(-1)!) < 7)
  assert.ok(leans.includes(0) && shutters[0] === 0)
})

test('an open shutter follows the car: it stays sharp and the valley streaks', () => {
  const { flight, cam, draw, models } = scene()
  for (const k of [0, 2]) {
    flight.show(k)
    for (let i = 0; i < 90; i++) flight.step(1 / 60)
    draw()
    flight.exposure = 0
    assert.equal(flight.pan, undefined)
    flight.exposure = 3
    const motion = new CameraMotion().expose(0, cam, flight.pan!, models)
    assert.equal(motion.open, 1)
    const travel = (point: Vector3, of: Matrix4) => {
      const here = point.clone().project(cam), there = point.clone().applyMatrix4(cam.matrixWorldInverse).applyMatrix4(of)
      return Math.hypot(there.x - here.x, there.y - here.y)
    }
    const heart = flight.heart(0, new Vector3())
    const own = travel(heart, motion.bodies[0].gone.clone().multiply(motion.bodies[0].inside)), ground = travel(heart.clone().setY(heart.y - .7), motion.past)
    assert.ok(own < .02, 'the car travels ' + own)
    assert.ok(ground > .1 && ground > own * 8, 'the road travels ' + ground)
  }
})

test('the paper on the screen is the paper on the disk', () => {
  for (const [w, h] of [[1512, 982], [1920, 1080], [900, 1200], [3440, 1440]]) for (const kind of papers) {
    const { hole, sheet } = layoutOf(kind, w, h), at = kind + ' on ' + w + ' x ' + h
    assert.ok(sheet.x >= -.5 && sheet.y >= -.5 && sheet.x + sheet.w <= w + .5 && sheet.y + sheet.h <= h + .5, at + ' fits')
    assert.ok(hole.x >= sheet.x - .01 && hole.y >= sheet.y - .01 && hole.x + hole.w <= sheet.x + sheet.w + .01 && hole.y + hole.h <= sheet.y + sheet.h + .01, at + ' has its hole inside')
    // Against the largest picture of its own shape: a square on a very wide screen is only ever as tall as the screen.
    const shape = hole.w / hole.h
    assert.ok(hole.w * hole.h > .35 * Math.min(w, h * shape) * Math.min(h, w / shape), at + ' is big enough')
  }
  const ratio = (kind: typeof papers[number]) => { const { hole } = layoutOf(kind, 1512, 982); return hole.w / hole.h }
  assert.ok(Math.abs(ratio('cinema') - 2.39) < .01 && Math.abs(ratio('print') - 1) < .01 && Math.abs(ratio('postcard') - 1.5) < .01 && Math.abs(ratio('tall') - .8) < .01)
})

test('the desktop game keeps photographs in one folder and nothing else', async () => {
  const { pictureKeeper, folder } = createRequire(import.meta.url)('../desktop/pictures.cjs') as { pictureKeeper(home: () => string): (name: unknown, bytes: unknown) => Promise<boolean>, folder: string }
  const home = await mkdtemp(join(tmpdir(), 'sandur-pictures-')), keep = pictureKeeper(() => home), bytes = new Uint8Array(4096).fill(7)
  bytes.set([0xff, 0xd8, 0xff, 0xe0])
  bytes.set([0xff, 0xd9], bytes.length - 2)
  try {
    assert.equal(await keep('sandur-brekka-0-20261222t1700.jpg', bytes), true)
    assert.equal(await keep('sandur-brekka-0-20261222t1700.jpg', bytes), true, 'two in one second are two pictures')
    assert.deepEqual((await readdir(join(home, folder))).sort(), ['sandur-brekka-0-20261222t1700-2.jpg', 'sandur-brekka-0-20261222t1700.jpg'])
    assert.deepEqual(new Uint8Array(await readFile(join(home, folder, 'sandur-brekka-0-20261222t1700.jpg'))), bytes)
    for (const name of ['../sandur-a.jpg', 'sandur-../a.jpg', '/etc/sandur-a.jpg', 'sandur-a.png', 'a.jpg', 'sandur-a.jpg\0.sh', 42]) assert.equal(await keep(name, bytes), false, String(name))
    const other = bytes.slice()
    other[0] = 0x4d
    for (const wrong of [other, bytes.slice(0, 100), 'text', bytes.buffer, undefined]) assert.equal(await keep('sandur-b.jpg', wrong), false)
    const [a, b] = await Promise.all([keep('sandur-c.jpg', bytes), keep('sandur-d.jpg', bytes)])
    assert.deepEqual([a, b], [true, false], 'one at a time')
    assert.equal((await readdir(home)).length, 1)
  } finally { await rm(home, { recursive: true }) }
})
