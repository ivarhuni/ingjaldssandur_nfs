import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { CameraTrauma } from '../src/camera-trauma'
import type { Impact } from '../src/impact-events'

function lens() {
  const cam = new T.PerspectiveCamera(59, 1.6, .11, 6500)
  cam.position.set(3, 2.7, -8)
  cam.lookAt(0, 1, 4)
  cam.rotateZ(.013)
  return cam
}

function run(trauma:CameraTrauma, hz:number, seconds:number) {
  const samples:number[] = []
  for (let i = 0; i < hz * seconds; i++) {
    if (i === 5) trauma.add(.8)
    if (i === 9) trauma.kick(.25)
    trauma.rumble = .6
    trauma.update(1 / hz, true)
    samples.push(trauma.lateral, trauma.vertical, trauma.back, trauma.roll, trauma.fov)
  }
  return samples
}

test('the same seed and inputs give the same shake; another seat decorrelates', () => {
  assert.deepEqual(run(new CameraTrauma(7), 120, 1), run(new CameraTrauma(7), 120, 1))
  const other = run(new CameraTrauma(8), 120, 1)
  assert.notDeepEqual(run(new CameraTrauma(7), 120, 1), other)
})

test('Motion off leaves the camera matrix bit-identical and clears every source', () => {
  const trauma = new CameraTrauma()
  trauma.add(1)
  trauma.kick(.25)
  trauma.thump(.12)
  trauma.punch(3)
  trauma.rumble = 1
  trauma.update(1 / 60, true)
  const shaken = lens()
  trauma.apply(shaken)
  assert.notDeepEqual(shaken.position.toArray(), lens().position.toArray())
  trauma.update(1 / 60, false)
  assert.equal(trauma.trauma, 0)
  assert.equal(trauma.fov, 0)
  const cam = lens(), reference = lens()
  trauma.apply(cam)
  cam.updateMatrixWorld()
  reference.updateMatrixWorld()
  assert.deepEqual(cam.matrixWorld.elements, reference.matrixWorld.elements)
  assert.deepEqual(cam.quaternion.toArray(), reference.quaternion.toArray())
  // Re-enabling starts from rest, not from the cleared state's old pulses.
  trauma.update(1 / 60, true)
  assert.equal(trauma.lateral + trauma.vertical + trauma.back + trauma.roll, 0)
})

test('full trauma decays linearly to zero in 0.625 s at any frame rate', () => {
  for (const hz of [60, 120, 240]) {
    const trauma = new CameraTrauma()
    trauma.add(1)
    trauma.add(1)
    assert.equal(trauma.trauma, 1)
    for (let t = 0; t < Math.round(.6 * hz); t++) trauma.update(1 / hz, true)
    assert.ok(Math.abs(trauma.trauma - .04) < 1e-9, String(hz))
    for (let t = 0; t < Math.round(.025 * hz); t++) trauma.update(1 / hz, true)
    assert.ok(trauma.trauma < 1e-9, String(hz))
    assert.equal(trauma.lateral, 0)
  }
})

test('offsets stay inside their caps and pausing freezes the pose', () => {
  const trauma = new CameraTrauma(3)
  let lateral = 0, vertical = 0, roll = 0
  for (let i = 0; i < 2400; i++) {
    if (i % 30 === 0) trauma.add(1)
    trauma.rumble = 1
    trauma.update(1 / 240, true)
    lateral = Math.max(lateral, Math.abs(trauma.lateral))
    vertical = Math.max(vertical, Math.abs(trauma.vertical))
    roll = Math.max(roll, Math.abs(trauma.roll))
  }
  assert.ok(lateral > .1 && lateral <= .3, String(lateral))
  assert.ok(vertical > .05 && vertical <= .208, String(vertical))
  assert.ok(roll > .003 && roll <= Math.PI / 180, String(roll))
  const pose = [trauma.lateral, trauma.vertical, trauma.roll, trauma.trauma]
  for (let i = 0; i < 10; i++) trauma.update(0, true)
  assert.deepEqual([trauma.lateral, trauma.vertical, trauma.roll, trauma.trauma], pose)
})

test('kick, thump and punch go out and come home on their own clocks', () => {
  const trauma = new CameraTrauma()
  trauma.kick(.25)
  trauma.thump(.12)
  trauma.punch(3)
  const at = (seconds:number) => {
    for (let i = 0; i < Math.round(seconds * 1000); i++) trauma.update(.001, true)
    return { back: trauma.back, vertical: trauma.vertical, fov: trauma.fov }
  }
  const punched = at(.08)
  assert.ok(Math.abs(punched.fov - 3) < 1e-6)
  const out = at(.04)
  assert.ok(Math.abs(out.back - .25) < 1e-6)
  assert.ok(Math.abs(out.vertical + .12) < 1e-6)
  const home = at(.3)
  assert.ok(Math.abs(home.back) < 1e-9 && Math.abs(home.vertical) < 1e-9 && home.fov === 0)
  // A second kick during the first continues from the current offset.
  trauma.kick(.25)
  at(.2)
  const before = trauma.back
  trauma.kick(.1)
  trauma.update(.001, true)
  assert.ok(Math.abs(trauma.back - before) < .01)
})

test('rumble alone is a fine vertical buzz', () => {
  const trauma = new CameraTrauma()
  let peak = 0
  for (let i = 0; i < 600; i++) {
    trauma.rumble = 1
    trauma.update(1 / 240, true)
    assert.equal(trauma.lateral, 0)
    assert.equal(trauma.roll, 0)
    peak = Math.max(peak, Math.abs(trauma.vertical))
  }
  assert.ok(peak > .003 && peak <= .008)
})

test('a level-horizon pass keeps the up vector; travel scales the offset in camera space', () => {
  const trauma = new CameraTrauma(5)
  trauma.add(1)
  trauma.kick(.25)
  for (let i = 0; i < 20; i++) trauma.update(1 / 120, true)
  assert.ok(Math.abs(trauma.roll) > 0)
  const level = lens(), reference = lens()
  trauma.apply(level, 0, .5)
  assert.deepEqual(level.quaternion.toArray(), reference.quaternion.toArray())
  const moved = level.position.clone().sub(reference.position)
  const right = new T.Vector3(1, 0, 0).applyQuaternion(reference.quaternion)
  const up = new T.Vector3(0, 1, 0).applyQuaternion(reference.quaternion)
  const back = new T.Vector3(0, 0, 1).applyQuaternion(reference.quaternion)
  assert.ok(Math.abs(moved.dot(right) - .5 * trauma.lateral) < 1e-9)
  assert.ok(Math.abs(moved.dot(up) - .5 * trauma.vertical) < 1e-9)
  assert.ok(Math.abs(moved.dot(back) - .5 * trauma.back) < 1e-9)
  const rolled = lens()
  trauma.apply(rolled)
  assert.notDeepEqual(rolled.quaternion.toArray(), reference.quaternion.toArray())
})

test('a lens hears its own seat events at full strength and world booms by distance', () => {
  const event = (e:Partial<Impact>):Impact => ({ kind: 'crash', intensity: 1, x: 0, y: 0, z: 0, cause: 'solid', seat: -1,
    audio: true, shake: 0, kick: 0, punch: 0, ...e })
  const lens = { x: 0, y: 2, z: 0 }
  const heard = (e:Partial<Impact>, seat = 0) => {
    const trauma = new CameraTrauma()
    trauma.hear(event(e), seat, lens)
    return trauma
  }
  assert.equal(heard({ seat: 0, intensity: .5 }).trauma, .25 + .45 * .5)
  assert.equal(heard({ seat: 1, intensity: .5 }).trauma, 0, 'the other seat')
  assert.equal(heard({ seat: 1, intensity: .5 }, 1).trauma, .25 + .45 * .5)
  assert.equal(heard({ seat: 0, kind: 'landing', intensity: 1 }).trauma, .5)
  assert.equal(heard({ seat: 0, kind: 'boom', shake: .3 }).trauma, .3, 'explicit shake wins')
  // A world boom falls off with the square of the remaining reach.
  assert.ok(Math.abs(heard({ kind: 'boom', x: 15, y: 2 }).trauma - .6 * .25) < 1e-12)
  assert.equal(heard({ kind: 'boom', x: 31, y: 2 }).trauma, 0)
  assert.equal(heard({ kind: 'boom', x: 31, y: 2, shake: .2 }).trauma, .2, 'explicit shake ignores distance')
  // Kick, punch and the landing thump belong to the seat that owns the event.
  const owned = heard({ seat: 0, kind: 'landing', kick: .25, punch: 3 })
  const world = heard({ kind: 'landing', kick: .25, punch: 3 })
  for (let i = 0; i < 12; i++) {
    owned.update(.01, true)
    world.update(.01, true)
  }
  assert.ok(owned.back > .2 && owned.fov > 0 && owned.vertical < -.05)
  assert.equal(world.back, 0)
  assert.equal(world.fov, 0)
})
