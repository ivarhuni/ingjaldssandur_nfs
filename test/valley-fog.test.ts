import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'
import { lowLand } from '../src/valley-fog'

test('fog lies by the river and in the mouth of the valley, and pours only over the mountains', () => {
  const track = tracks.find(t => t.id === 'saebol')!, map = lowLand(track), land = terrainFor(track), size = 256, cell = 42
  const at = (x: number, z: number) => {
    const i = Math.floor((x + size * cell * .5) / cell), j = Math.floor((z + size * cell * .36) / cell), n = 4 * (j * size + i)
    return [0, 1, 2, 3].map(k => T.DataUtils.fromHalfFloat(map[n + k]))
  }
  const river = [...land.streams].sort((a, b) => b.points.length - a.points.length)[0].points
  const beside = river.slice(200, 900).map(p => at(p.x, p.z))
  assert.ok(beside.reduce((sum, p) => sum + p[1], 0) / beside.length > .6, 'low ground follows the river')
  assert.ok(beside.every(p => p[3] < .05), 'no fog of the ridges down in the valley')
  const shore = land.shoreline(0)
  assert.ok(at(0, shore - 900)[2] > .9 && at(0, shore + 900)[2] < .05, 'the bank stands over the sea, not over the farms')
  let edges = 0
  for (let n = 0; n < map.length; n += 4) if (T.DataUtils.fromHalfFloat(map[n + 3]) > .5) edges++
  assert.ok(edges > 1500 && edges < size * size * .5, 'edges of mountains: ' + edges)
  assert.equal(lowLand(track), map, 'read once a course')
})
