import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { bells, ear, earAt, leaveWorld, placeEar, ring, type Ear } from '../src/ear'
import { gustAt } from '../src/gusts'
import { airDb, hear, hidden, loudAt, Placed } from '../src/hearing'
import { asNode, fakeAudio } from './fake-audio'

const north: Ear = {x: 0, y: 2, z: 0, rightX: 1, rightZ: 0, frame: 1}

test('twice as far is 6 dB less, and air takes the top first', () => {
  for (const metres of [6, 12, 40]) assert.ok(Math.abs(20 * Math.log10(loudAt(2 * metres) / loudAt(metres)) + 6.02) < .01)
  assert.equal(loudAt(2), 1)
  assert.equal(airDb(100), -10)
  assert.equal(airDb(1000), -30)
})

test('right is right, ahead is ahead and the back of the head is duller', () => {
  assert.ok(hear(north, 30, 2, 0).pan > .8)
  assert.ok(hear(north, -30, 2, 0).pan < -.8)
  const ahead = {...hear(north, 0, 2, -30)}, behind = {...hear(north, 0, 2, 30)}
  assert.ok(Math.abs(ahead.pan) < 1e-9 && ahead.ahead === 1 && behind.ahead === -1)
  assert.ok(Math.abs(ahead.shelfDb - behind.shelfDb - 4) < 1e-9)
  assert.equal(ahead.gain, behind.gain)
})

test('the ear sits in the camera, whichever way it looks', () => {
  leaveWorld()
  const view = new PerspectiveCamera(), side = new Vector3()
  view.position.set(12, 5, -8)
  for (const [x, y, z] of [[40, 3, -8], [12, 1, 60], [-70, 30, -90], [0, -20, 0]]) {
    view.lookAt(x, y, z)
    view.updateMatrixWorld()
    earAt(view)
    side.setFromMatrixColumn(view.matrixWorld, 0)
    const flat = Math.hypot(side.x, side.z)
    assert.ok(Math.abs(ear.rightX - side.x / flat) < 1e-6 && Math.abs(ear.rightZ - side.z / flat) < 1e-6)
    assert.deepEqual([ear.x, ear.y, ear.z], [12, 5, -8])
    assert.ok(Math.abs(hear(ear, x, y, z).pan) < .01, 'what one looks at is in the middle')
  }
  const {frame} = ear
  placeEar(NaN, 0, 0, 1, 0)
  placeEar(0, 0, 0, 0, 0)
  assert.equal(ear.frame, frame)
  leaveWorld()
})

test('a hill between the two hides a sound, and a verge does not', () => {
  const ridge = (top: number) => (x: number) => Math.abs(x - 50) < 12 ? top : 0
  assert.equal(hidden(ridge(20), 0, 2, 0, 100, 1, 0), true)
  assert.equal(hidden(ridge(1.6), 0, 2, 0, 100, 1, 0), false)
  assert.equal(hidden(ridge(20), 0, 60, 0, 100, 1, 0), false, 'from the air one looks over it')
})

test('a hidden sound is 7 dB down and dull, and slides there in .2 s', t => {
  const {audio, node, ctx} = fakeAudio(t), one = new Placed(audio, asNode(node()), 30, 2, 0)
  const [input, , level] = ctx.nodes.slice(1)
  one.aim(north, 'open', 0)
  const open = level.gain.value
  one.aim(north, 'hill', 0)
  assert.ok(Math.abs(20 * Math.log10(level.gain.value / open) + 7) < .01)
  assert.equal(input.frequency.value, 1200)
  one.aim(north, 'room', 0)
  assert.equal(input.frequency.value, 900)
})

test("Kolla's bell is louder, brighter and in the middle when one faces her", t => {
  const {audio, node, ctx} = fakeAudio(t), bell = new Placed(audio, asNode(node()), 0, 2, -45, 1, true)
  const [, shelf, level, side] = ctx.nodes.slice(1)
  const look = (turn: number) => {
    bell.aim({...north, rightX: Math.cos(turn), rightZ: Math.sin(turn)}, 'open', 0)
    return {loud: 20 * Math.log10(level.gain.value), top: shelf.gain.value, pan: side.pan.value}
  }
  const faced = look(0), aside = look(Math.PI / 2), away = look(Math.PI)
  assert.ok(faced.loud - away.loud > 6, `${faced.loud} to ${away.loud} dB`)
  assert.ok(faced.loud > aside.loud && aside.loud > away.loud)
  assert.ok(faced.top - away.top > 8)
  assert.ok(Math.abs(faced.pan) < 1e-9 && Math.abs(aside.pan) > .8)
  // She can be heard from across the farm, and more so on the way to her.
  assert.ok(faced.loud > -14)
  bell.z = -12
  assert.ok(look(0).loud > faced.loud + 6)
})

test('a bell is silent until somebody draws the ewe, and again when the world is left', () => {
  leaveWorld()
  assert.equal(bells.kolla.frame, 0)
  placeEar(0, 0, 0, 1, 0)
  ring('kolla', 3, 1, 4, .5)
  assert.ok(ear.frame - bells.kolla.frame < 2)
  assert.deepEqual([bells.kolla.x, bells.kolla.z, bells.kolla.pace], [3, 4, .5])
  leaveWorld()
  assert.equal(bells.kolla.frame, 0)
})

test('a gust is one event for everybody: the same at the same time, and never a jump', () => {
  let least = 1, most = 0, rises = 0, up = false
  for (let t = 0; t < 600; t += .05) {
    const x = gustAt(t, 7), y = gustAt(t + .05, 7)
    assert.equal(x, gustAt(t, 7))
    assert.ok(Math.abs(x - y) < .09, 'a step at ' + t)
    least = Math.min(least, x)
    most = Math.max(most, x)
    if (x > .6 && !up) rises++
    up = x > .45 && (up || x > .6)
  }
  assert.ok(least >= 0 && least < .15 && most > .75 && most <= 1)
  assert.ok(rises > 12 && rises < 90, rises + ' gusts in ten minutes')
  assert.notEqual(gustAt(30, 7), gustAt(30, 8))
})
