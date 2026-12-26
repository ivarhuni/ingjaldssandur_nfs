import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { River } from '../src/fishing-river'
import { road624 } from '../src/road-624'
import { ford } from '../src/shepherd-land'
import { terrainFor } from '../src/terrain-height'
import { racingTracks, tracks } from '../src/tracks'
import { roundCourse, strays, widest } from '../src/water/course'

// What the land was before the corners of the rivers were rounded (25 December 2026), written down from the game itself.
// crossings: every place where a road or a course comes within 14 m of a stream: metres along it, how far the stream is, how high it lies, half its width,
// and the ground at 35 places round about, 16 m before and after it and 14 m to both sides.
// banks: x, z and the height of the ground, 24 m from the middle of every stream on both sides.
const was = JSON.parse(readFileSync(new URL('./river-was.json', import.meta.url), 'utf8')) as { crossings: Record<string, number[][]>, banks: Record<string, number[]> }
// A course of the tour and the one that is raced there carry the same name and are not the same road.
const layouts = new Map([['road-624', road624], ...racingTracks.map(t => ['race/' + t.id, t] as const), ...tracks.map(t => ['tour/' + t.id, t] as const)])

test('every bridge and ford keeps its place, its water and the ground under the wheels', () => {
  let asked = 0
  // Nobody is left out: the lists of both sets and of the 624, those without a crossing too.
  assert.deepEqual(Object.keys(was.crossings).sort(), [...layouts.keys()].sort())
  assert.ok(racingTracks.every(t => tracks.some(o => o.id === t.id && o !== t)), 'the two sets are two sets')
  for (const [id, rows] of Object.entries(was.crossings)) {
    const track = layouts.get(id)!, land = terrainFor(track)
    if (!rows.length) for (let s = 0; s < track.length; s += 10) { const { position: p } = track.at(s); assert.ok(land.riverDistance(p.x, p.z) > 13.9, id + ' had no crossing, and has one at ' + s + ' m') }
    for (const [at, distance, level, width, ...heights] of rows) {
      const { position: p, right: r, forward: f } = track.at(at), hit = land.river(p.x, p.z), where = id + ' ' + at + ' m'
      assert.ok(Math.abs(hit.distance - distance) < .001 && Math.abs(hit.y - level) < .001 && hit.width === width, where + ': ' + JSON.stringify(hit))
      let k = 0
      for (const along of [-16, -8, 0, 8, 16]) for (const across of [-14, -9, -5, 0, 5, 9, 14]) {
        const now = land.height(p.x + f.x * along + r.x * across, p.z + f.z * along + r.z * across)
        assert.ok(Math.abs(now - heights[k]) < .002, where + ', ' + along + ' m on and ' + across + ' m aside: ' + now + ', was ' + heights[k]); k++
      }
      asked++
    }
  }
  assert.ok(asked >= 90, String(asked))
})

test('a wheel along either bank finds the ground where it was', () => {
  for (const [id, list] of Object.entries(was.banks)) {
    const land = terrainFor(layouts.get(id)!)
    let moved = 0
    for (let i = 0; i < list.length; i += 3) {
      const [x, z, y] = list.slice(i, i + 3), now = land.height(x, z)
      // Within 24 m of a corner the other arm of the bend may be nearer than the stream this place was measured from.
      // The land is a net with meshes of two to 64 metres, the coarser the farther from the road, and carries a little of the bank that far.
      if (land.roadEdge(x, z) < 40) assert.ok(Math.abs(now - y) < .1, id + ' by the road ' + x + ' ' + z + ': ' + now + ', was ' + y)
      if (Math.abs(now - y) > .3) moved++
      assert.ok(Math.abs(now - y) < 2.2, id + ' ' + x + ' ' + z + ': ' + now + ', was ' + y)
    }
    assert.ok(moved < .07 * list.length / 3, id + ' ' + moved)
  }
})

test('the round-up and the three fishing stones stand by the water they had', () => {
  const land = terrainFor(road624), river = River.of(land)
  const hit = land.river(ford.ax, (ford.az + ford.bz) / 2)
  assert.equal(hit.width, 6)
  // Midstream at each stone, as it was (fishing.ts counts metres from the sea, and a rounder river is shorter).
  for (const [s, x, y, z] of [[4049.94, -114.001, 23.242, -27.293], [4378.66, 8.949, 26.911, 215.548], [5256.47, 150.570, 36.540, 934.111]]) {
    const near = river.locate(x, z, s, 30)
    assert.ok(Math.abs(near.c) < .01 && Math.abs(near.s - s) < .1 && Math.abs(river.level(s) - y) < .01, JSON.stringify(near))
    assert.equal(land.river(x, z).width, 6)
  }
})

test('a river rounds its corners, digs a pool outside and lays gravel inside', () => {
  const corner = [...Array(20)].map((_, i) => i < 10 ? { x: 6 * (i - 9), y: 0, z: 0 } : { x: 0, y: 0, z: 6 * (i - 9) })
  const loose = roundCourse(corner, 6, () => 1), held = roundCourse(corner, 6, () => 0)
  held.forEach((p, i) => assert.deepEqual([p.x, p.z, p.width, p.turn], [corner[i].x, corner[i].z, 6, 0]))
  let sharpest = 0
  for (let i = 1; i < 19; i++) {
    const [a, p, b] = loose.slice(i - 1, i + 2), one = Math.atan2(p.z - a.z, p.x - a.x), two = Math.atan2(b.z - p.z, b.x - p.x)
    sharpest = Math.max(sharpest, Math.abs(two - one))
    assert.ok(Math.hypot(p.x - corner[i].x, p.z - corner[i].z) <= strays * 6 && p.width <= widest * 6)
  }
  assert.ok(sharpest < .5, 'a corner of ' + sharpest * 57.3 + ' degrees is left of 90')
  assert.ok(loose[9].width > loose[3].width + 1 && loose[9].turn > .8 && Math.abs(loose[3].turn) < .05)
  // In the valley: the point inside the bend is flatter than the bank across.
  const land = terrainFor(road624), [{ points }] = land.streams
  let bends = 0, inside = 0, outside = 0
  for (let i = 20; i < points.length - 20; i++) {
    const p = points[i]
    if (Math.abs(p.turn ?? 0) < .8 || p.y < 1) continue
    const a = points[i - 1], b = points[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), side = Math.sign(p.turn!), nx = -(b.z - a.z) / l * side, nz = (b.x - a.x) / l * side
    const above = (d: number) => land.height(p.x + nx * d, p.z + nz * d) - p.y
    assert.ok(land.river(p.x + nx * 5, p.z + nz * 5).inside > 0)
    inside += above(p.width! + 3); outside += above(-p.width! - 3); bends++
  }
  assert.ok(bends > 40 && inside < .6 * outside, bends + ' ' + inside / bends + ' ' + outside / bends)
})
