import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { AirField } from '../src/air-field'
import { BlastFilm } from '../src/blast-film'
import { GivesWay, type MovingCar } from '../src/gives-way'
import { impacts, type Impact } from '../src/impact-events'
import { Pieces, plastic } from '../src/pieces'
import { RoadMarkers } from '../src/road-markers'
import { SmokeThreads, threadEnd } from '../src/smoke-thread'
import { firstTouch, gravity } from '../src/thrown'
import { makeTrackFrame, racingTracks } from '../src/tracks'

const track = racingTracks.find(t => t.id === 'brekka') ?? racingTracks[0]

test('the closed answer for where a thing lands is the one a thousand small steps find', () => {
  const slope = (x: number, z: number) => 2 + .12 * x - .05 * z, dt = 1 / 4000
  for (const [drag, vx, vy, vz] of [[.16, 9, 6, -3], [.45, 24, 4, 2], [.75, -5, 9, 8], [2.2, 14, 1, 0]]) {
    let x = 0, y = 3.4, z = 0, a = vx, b = vy, c = vz, t = 0
    while (y > slope(x, z)) {
      a -= a * drag * dt; b -= (gravity + b * drag) * dt; c -= c * drag * dt
      x += a * dt; y += b * dt; z += c * dt; t += dt
    }
    const hit = firstTouch(0, 3.4, 0, vx, vy, vz, drag, slope)
    assert.ok(Math.abs(hit.at - t) < .01, `${hit.at} s and not ${t}`)
    assert.ok(Math.hypot(hit.x - x, hit.z - z) < .06, 'at the same spot')
    assert.ok(Math.abs(hit.speed - Math.hypot(a, b, c)) < .1, 'as hard')
  }
})

test('a broken part knows its flat side, says when it lands, and is gone when its time is up', () => {
  const seconds = { value: 5 }, plank = new Pieces(new T.BoxGeometry(.14, 1.2, .04), new T.MeshStandardMaterial(), 3, 'Planks', plastic, () => undefined, seconds)
  assert.ok(Math.abs(plank.rest - .02) < 1e-6, 'half its thickness')
  const at = new T.Matrix4().setPosition(1, 2, 3), up = new T.Vector3(0, 4, 0), spin = new T.Vector3(0, 0, 9)
  const hit = plank.add(at, 5, up, spin, 2, 1.4)
  assert.ok(hit.at > .8 && hit.at < 1.1 && hit.x === 1 && hit.z === 3, 'straight up and down')
  for (let i = 0; i < 4; i++) plank.add(at, 5, up, spin, 2, 1.4)
  plank.flush()
  assert.equal(plank.mesh.visible, true)
  assert.equal(plank.mesh.geometry.instanceCount, 3, 'never more than it has room for')
  assert.equal(plank.mesh.geometry.attributes.pieceSpin.getW(0), 9)
  seconds.value = 7.1
  plank.flush()
  assert.equal(plank.mesh.visible, false)
  plank.add(at, 7.1, up, spin, 2, 1.4)
  plank.reset()
  assert.equal(plank.mesh.visible, false, 'a new race starts tidy')
})

test('a car takes a marker post along once, loses nothing by it, and the next race finds the post standing', () => {
  const markers = new RoadMarkers(track, 'day'), road = new T.Group(), heard: Impact[] = []
  markers.add(300, 7, false)
  markers.add(340, 7, false)
  markers.finish(road)
  const mesh = road.children[0] as T.InstancedMesh, matrix = (i: number) => Array.from((mesh.instanceMatrix.array as Float32Array).subarray(i * 16, i * 16 + 16)), before = [matrix(0), matrix(1)]
  const { position: p, forward: f, right: r } = track.at(300, makeTrackFrame())
  // A car on the road whose flank is so far from the post, or turned by so much.
  const car = (clear: number, turn = 0, along = 0): MovingCar => {
    const side = 7 - .1 - clear - .9, fx = f.x * Math.cos(turn) + r.x * Math.sin(turn), fz = f.z * Math.cos(turn) + r.z * Math.sin(turn), l = Math.hypot(fx, fz)
    return { x: p.x + r.x * side + f.x * along, y: p.y, z: p.z + r.z * side + f.z * along, fx: fx / l, fz: fz / l, vx: f.x * 40, vz: f.z * 40, halfWidth: .9, halfLength: 2.2, height: 1.5 }
  }
  const off = impacts.subscribe(e => heard.push({ ...e })), seconds = { value: 1 }, gives = new GivesWay(seconds)
  try {
    gives.take(road)
    gives.step([car(.35), car(.35, 0, 1.8)])
    assert.equal(heard.length, 0, 'close by is not a touch')
    assert.deepEqual(matrix(0), before[0])
    // The same place, sideways: now its tail or nose reaches the post.
    const slides = car(.35, .9, -1.4), copy = { ...slides }
    gives.step([slides])
    assert.equal(heard.length, 1)
    assert.equal(heard[0].cause, 'fence')
    assert.ok(heard[0].intensity > .2 && heard[0].intensity < .6)
    assert.deepEqual(slides, copy, 'the car drives on as it was')
    assert.ok(matrix(0).slice(0, 12).every(v => v === 0), 'the post is not where it stood')
    assert.deepEqual(matrix(1), before[1], 'the next one is')
    const flying = gives.root.children[0] as T.Mesh<T.InstancedBufferGeometry>
    assert.equal(flying.geometry.instanceCount, 1)
    assert.equal(flying.visible, true)
    seconds.value = 1.2
    gives.step([car(-.2)])
    assert.equal(heard.length, 1, 'what has gone cannot be hit again')
    gives.reset()
    assert.deepEqual(matrix(0), before[0], 'Retry puts it back')
    assert.equal(flying.visible, false)
    gives.step([car(-.2)])
    assert.equal(heard.length, 2)
    // The valley is kept and driven again by another race.
    new GivesWay({ value: 0 }).take(road)
    assert.deepEqual(matrix(0), before[0], 'and so does a new race')
  } finally { off() }
})

test('a thread of smoke is laid length by length, and a jump begins another', () => {
  const seconds = { value: 0 }, threads = new SmokeThreads(4, 'Threads', 'threads', seconds), end = threadEnd(), { geometry } = threads.mesh
  const look = { width: .1, grow: .5, life: 2, color: 0xffffff }
  const go = (x: number, t: number) => { seconds.value = t; threads.to(end, x, 1, 0, look); threads.flush() }
  go(0, 1)
  assert.equal(geometry.instanceCount, 0, 'one place is no length')
  go(.3, 1.02)
  assert.equal(geometry.instanceCount, 0, 'too short yet')
  go(1, 1.04)
  assert.equal(geometry.instanceCount, 1)
  go(2, 1.06)
  const { older, newer } = geometry.attributes
  assert.deepEqual([older.getX(1), older.getW(1)], [newer.getX(0), newer.getW(0)], 'each begins where and when the last one ended')
  go(60, 1.08)
  assert.equal(geometry.instanceCount, 2, 'no line across the valley')
  go(61, 1.10)
  assert.equal(geometry.instanceCount, 3)
  go(62, 3)
  assert.equal(geometry.instanceCount, 3, 'nor across a pause in its smoke')
  for (let i = 1; i < 9; i++) go(62 + i, 3 + i * .02)
  assert.equal(geometry.instanceCount, 4, 'never more than it has room for')
  threads.reset()
  assert.equal(threads.mesh.visible, false)
})

test('the fires of a frame are only those of that frame', () => {
  const air = new AirField(track, 'dust', 0xbcae98), film = new BlastFilm()
  try {
    film.begin(1)
    air.fires.add({ x: 0, y: 0, z: 0, radius: 4, age: .1, life: 4, seed: .5, fuel: 1, soil: 0x888888 })
    assert.equal(air.fires.any(0), true)
    film.begin(1.02)
    assert.equal(air.fires.any(0), false, 'or every blast would burn for ever')
  } finally { air.root.children.forEach(o => (o as T.Mesh).geometry?.dispose()) }
})
