import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, MeshBasicMaterial, Uniform, Vector3 } from 'three'
import { stageBridge } from '../src/bridge-parapet'
import { bridge } from '../src/descent'
import { Batch } from '../src/road'
import { road624 } from '../src/road-624'
import { roadStations, roadSurface } from '../src/road-surface'
import { terrainFor } from '../src/terrain-height'

const { position, road, uv } = roadSurface(road624, new Uniform(0), 'aurora').geometry.attributes
const { segments, start, span } = roadStations(road624)
const columns = position.count / (segments + 1)
const point = (index: number) => new Vector3().fromBufferAttribute(position, index)
function toe(d: number, side: number) {
  const row = (d - start) * segments / span
  return row * columns + (side < 0 ? 0 : columns - 1)
}

test('the four gravel banks at Áin slope outward and carry the grain down their full faces', () => {
  for (const end of [-1, 1]) for (const side of [-1, 1]) {
    for (const distance of [6, 8, 10]) {
      const d = bridge + end * distance
      const foot = toe(d, side), top = foot - side
      const a = point(top), b = point(foot)
      assert.ok(b.y < a.y && b.clone().sub(a).dot(road624.at(d).right) * side > .1)
      const printed = Math.hypot(road.getX(foot) - road.getX(top), road.getY(foot) - road.getY(top))
      assert.ok(Math.abs(printed - a.distanceTo(b)) < .001)
      assert.ok(Math.abs((uv.getX(foot) - uv.getX(top)) * side - a.distanceTo(b)) < .001)
    }
  }
})

test('the lower edges of the fill meet concrete or lie buried in the bank', () => {
  const land = terrainFor(road624)
  const batch = () => new Batch(new BoxGeometry(), new MeshBasicMaterial())
  const steel = batch()
  stageBridge(road624, { steel, lenses: batch() })
  const blocks = steel.matrices.map(m => m.clone().invert())
  for (const end of [-1, 1]) for (const side of [-1, 1]) {
    let from = point(toe(bridge + end * 4, side))
    for (const distance of [6, 8, 10, 12]) {
      const to = point(toe(bridge + end * distance, side))
      for (let step = 0; step < 200; step++) {
        const p = from.clone().lerp(to, step / 200)
        if (p.y <= land.height(p.x, p.z)) continue
        assert.ok(blocks.some(m => {
          const { x, y, z } = p.clone().applyMatrix4(m)
          return Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= .5
        }), `unsupported fill at ${p.toArray()}`)
      }
      from = to
    }
  }
})
