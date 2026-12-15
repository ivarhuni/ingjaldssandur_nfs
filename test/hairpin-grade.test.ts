import assert from 'node:assert/strict'
import test from 'node:test'
import { lowerHairpin, roadWidth } from '../src/descent'
import { elevation } from '../src/elevation'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'

const land = terrainFor(road624)

function section(d: number) {
  const { position: p, right } = road624.at(d)
  const x = (offset: number) => p.x - offset * right.x
  const z = (offset: number) => p.z - offset * right.z
  return {
    road: p.y,
    height: (offset: number) => land.height(x(offset), z(offset)),
    ground: (offset: number) => elevation(road624.lat - z(offset) / 111500, road624.lon + x(offset) / 45400),
  }
}

test('the inside bank has no vertical step when either leg becomes the nearest road', () => {
  // Cross the bisector from both directions, including the stitched edges
  // between grid resolutions. Measure the rendered surface over two metres.
  for (let d = lowerHairpin - 115; d <= lowerHairpin + 130; d += .5) {
    const { height } = section(d)
    for (let x = 6; x <= 35; x += .25) {
      const rise = height(x + 1) - height(x - 1)
      assert.ok(Math.abs(rise) < 2, d + ' m, ' + x + ' m left, rise ' + rise)
    }
  }
})

test('the hillside rises across the gap between roads and follows the underlying relief', () => {
  // The nearest grade used to change by 6 m over the middle 2 m here.
  const { height, ground } = section(3916)
  assert.ok(height(23) - height(12) > 5)
  for (let x = 13; x <= 21; x += .5) {
    assert.ok(height(x) > height(x - .5))
    assert.ok(Math.abs(height(x) - ground(x)) < 2.2)
  }
})

test('neither roadbed nor its shoulders tilt up into the bank', () => {
  const apron = roadWidth / 2 + 4
  for (let d = lowerHairpin - 115; d <= lowerHairpin + 130; d += .5) {
    const { road, height } = section(d)
    for (let i = -38; i <= 38; ++i) {
      const clearance = road - height(i * apron / 38)
      assert.ok(clearance > .15 && clearance < .3, d + ' m, clearance ' + clearance)
    }
  }
})
