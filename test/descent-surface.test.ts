import assert from 'node:assert/strict'
import test from 'node:test'
import { Uniform, Vector3 } from 'three'
import { approach, bridge, descentWidth, runout } from '../src/descent'
import { road624 } from '../src/road-624'
import { onGravel, roadSurface } from '../src/road-surface'

const mesh = roadSurface(road624, new Uniform(0), 'aurora')
const { position, road, uv } = mesh.geometry.attributes

test('the open gravel ribbon follows each station through the approach, timing lines and runout', () => {
  assert.ok(onGravel(road624))
  assert.ok(mesh.geometry.index!.array instanceof Uint16Array)
  const p = new Vector3()
  let station = -approach
  for (let i = 0; i < uv.count; i++) {
    const x = uv.getX(i), d = uv.getY(i)
    if (x !== 0) continue
    assert.equal(d, station)
    assert.ok(p.fromBufferAttribute(position, i).distanceTo(road624.at(d).position) < .001)
    assert.ok(Math.abs(road.getW(i) * 2 - descentWidth(d)) < .001)
    station += 2
  }
  assert.equal(station - 2, road624.length + runout)
})

test('Áin has a level 8 m crossing. The gravel strip stays upright on every hairpin', () => {
  const indices = mesh.geometry.index!
  for (let j = 0; j < indices.count; j += 3) {
    const a = indices.getX(j), b = indices.getX(j + 1), c = indices.getX(j + 2)
    const x = position.getX(a), z = position.getZ(a)
    const area = (position.getZ(b) - z) * (position.getX(c) - x)
      - (position.getX(b) - x) * (position.getZ(c) - z)
    // Only vertical skirts may have zero area when projected onto the map.
    assert.ok(area > 0 || (area === 0 && Math.abs(uv.getX(a)) > road.getW(a)))
  }
  const deck = road624.at(bridge).position.y
  const edges = new Set<number>()
  for (let i = 0; i < uv.count; i++) {
    const d = uv.getY(i), x = uv.getX(i)
    if (Math.abs(d - bridge) > 4) continue
    assert.ok(Math.abs(x) <= 1.901)
    if (Math.abs(Math.abs(x) - 1.7) < .001) {
      assert.ok(Math.abs(position.getY(i) - deck) < .001)
      edges.add(Math.sign(x) * d)
    }
  }
  assert.equal(edges.size, 10)
})
