import assert from 'node:assert/strict'
import test from 'node:test'
import { chosen, CliffScan, furthest, ledges, nearest, returns, returnsOf, wallTowards } from '../src/cliffs'
import { terrainFor } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'

// Flat ground with a cliff of 160 m across the way east.
const cliff = (at: number) => (x: number) => x > at ? 160 : 0

test('a wall is heard from its own side, after the way there and home', () => {
  const face = wallTowards(cliff(330), 0, 2, 0, 1, 0)!
  assert.ok(Math.abs(face.far - 330) <= 40, String(face.far))
  assert.equal(wallTowards(cliff(330), 0, 2, 0, -1, 0), undefined, 'nothing stands to the west')
  const [back] = returnsOf([face], 1, 0), [turned] = returnsOf([face], -1, 0), [ahead] = returnsOf([face], 0, 1)
  assert.ok(Math.abs(back.seconds - 2 * 330 / 343) < .25)
  assert.ok(back.pan > .8 && turned.pan < -.8 && Math.abs(ahead.pan) < .01)
  const [far] = returnsOf([wallTowards(cliff(470), 0, 2, 0, 1, 0)!], 1, 0)
  assert.ok(far.seconds > back.seconds && far.hz < back.hz && far.gain < back.gain)
  assert.ok(back.hz < 1500, 'it is always darker than the blow')
})

test('what stands behind a nearer hill hears nothing', () => {
  const height = (x: number) => x > 420 ? 60 : x > 260 && x < 300 ? 90 : 0
  const face = wallTowards(height, 0, 2, 0, 1, 0)!
  assert.ok(face.far < 320, String(face.far))
})

test('three returns at most, apart in time and in direction', () => {
  const faces = chosen([{far: 300, x: 1, z: 0, size: 1}, {far: 310, x: 0, z: 1, size: .9}, {far: 420, x: .95, z: .3, size: .8},
    {far: 400, x: 0, z: -1, size: .5}, undefined, {far: 480, x: -1, z: 0, size: .4}, {far: 250, x: -.7, z: .7, size: .2}])
  assert.ok(faces.length <= returns)
  for (let i = 1; i < faces.length; i++) assert.ok(faces[i].far - faces[i - 1].far > 40)
})

test('on every circuit the mountains answer within three seconds', () => {
  for (const track of racingTracks) {
    const land = terrainFor(track)
    let walls = 0
    for (let i = 0; i < 12; i++) {
      const {position: p} = track.at(track.length * i / 12), scan = new CliffScan()
      for (let k = 0; k < 12; k++) scan.look(land.height, p.x, land.height(p.x, p.z) + 2, p.z)
      if (scan.faces.length) walls++
      for (const r of returnsOf(scan.faces, 1, 0)) assert.ok(r.seconds > 1.2 && r.seconds < 3 && r.gain > .1 && r.gain < 1, track.id + JSON.stringify(r))
    }
    assert.ok(walls >= 7, track.id + ' ' + walls)
  }
  assert.ok(2 * nearest / 343 > 1.2 && 2 * furthest / 343 < 3)
})

test('the ledges smear an answer over both ears and add no loudness', () => {
  const [left, right] = ledges(48000)
  const energy = (x: Float32Array) => x.reduce((a, v) => a + v * v, 0)
  assert.ok(Math.abs(energy(left) + energy(right) - 2) < 1e-3)
  assert.ok(Math.abs(energy(left) / energy(right) - 1) < .5)
  let apart = 0
  for (let i = 0; i < left.length; i++) apart += (left[i] - right[i]) ** 2
  assert.ok(apart > .2, String(apart))
})
