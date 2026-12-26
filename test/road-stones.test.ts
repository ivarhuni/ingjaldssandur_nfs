import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Vector3 } from 'three'
import { bridge } from '../src/descent'
import { road624 } from '../src/road-624'
import { placeStones, shale } from '../src/road-stones'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

test('Loose shale has a low broken ridge, a buried foot and upward-facing facets', () => {
  const geometry = shale()
  const { position, color } = geometry.attributes
  const index = geometry.getIndex()!
  assert.ok(index.count <= 5 * 3)
  const ridge: Vector3[] = []
  let buried = 0
  for (let i = 0; i < position.count; i++) {
    const v = new Vector3().fromBufferAttribute(position, i)
    if (v.y < 0) {
      buried++
      // In shade, but never a black hole beside the road.
      assert.ok(color.getY(i) > .2 && color.getY(i) < .3)
    } else {
      assert.ok(v.y < .3 && color.getY(i) > .5)
      ridge.push(v)
    }
  }
  assert.ok(buried >= 3 && ridge.length >= 2 && ridge[0].distanceTo(ridge[1]) > .6)
  const point = (i: number) => new Vector3().fromBufferAttribute(position, index.getX(i))
  for (let i = 0; i < index.count; i += 3) {
    const origin = point(i)
    assert.ok(point(i + 1).sub(origin).cross(point(i + 2).sub(origin)).y > 0)
  }
})

test('Seeded fans stay outside the wheel line, including hairpins and the approach to Áin', () => {
  const { position } = shale().attributes
  const deck = road624.at(bridge).position
  const v = new Vector3(), size = new Vector3()
  for (const [track, expected] of [
    [road624, 7904],
    [tracks.find(t => t.id === 'brekka')!, 10405],
    [tracks.find(t => t.id === 'airport')!, 6412],
  ] as const) {
    const terrain = terrainFor(track)
    let count = 0
    placeStones(track, {
      place(p, rotation, scale) {
        count++
        size.fromArray(scale)
        assert.ok(p.y >= terrain.height(p.x, p.z))
        for (let i = 0; i < position.count; i++) {
          v.fromBufferAttribute(position, i).multiply(size).applyQuaternion(rotation).add(p)
          assert.ok(terrain.distance(v.x, v.z) > track.width / 2 + .45)
          if (track === road624) assert.ok(Math.hypot(v.x - deck.x, v.z - deck.z) > 55)
        }
      },
    })
    assert.equal(count, expected)
  }
})
