import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { airstrip, airstripFrame } from '../src/airstrip'
import survey from '../src/data/road-624.json'
import { approach, bridge, descentWidth, runout } from '../src/descent'
import { elevation } from '../src/elevation'
import { road624 as road } from '../src/road-624'

const { at, length } = road
const first = -approach, last = length + runout

test('624 runs downhill from the surveyed crest to the Sæból straight without looping', () => {
  assert.equal(length, 8750)
  assert.equal(road.laps, 1)
  // Independent samples from the projected survey and IRCA bridge register.
  for (const [station, lat, lon] of [
    [0, 65.994322, -23.6449794], [5907, 66.032287, -23.679868],
    [7301, 66.041492, -23.693842], [7883, 66.046628, -23.695848],
    [length, 66.0542696, -23.6991207],
  ]) {
    const { x, z } = at(station).position
    assert.ok(Math.hypot(x - (lon-road.lon)*45400, z - (road.lat-lat)*111500) < 2, String(station))
  }
  const grid = at(0), finish = at(length)
  assert.ok(Math.abs(grid.position.y - finish.position.y - 504) < 2)
  assert.ok(grid.position.distanceTo(at(first).position) > 98)
  assert.ok(finish.position.distanceTo(at(last).position) > 157)
  assert.deepEqual(at(first - 200), at(first))
  assert.deepEqual(at(last + length), at(last))
  assert.ok(at(first).forward.dot(grid.forward) > .99)
  assert.ok(at(last).forward.dot(finish.forward) > .95)
})

test('624 follows every projected station with continuous grade and stable reusable frames', () => {
  const out = at(0)
  const { position, forward, right } = out
  const prev = at(first), next = at(first), delta = new Vector3()
  let j = 0, minGrade = 0
  for (let s = first + .5; s < last; s += .5) {
    assert.equal(at(s, out), out)
    assert.equal(position, out.position)
    assert.equal(forward, out.forward)
    assert.equal(right, out.right)
    assert.ok(Math.abs(forward.lengthSq()-1) < 1e-10 && Math.abs(right.lengthSq()-1) < 1e-10)
    assert.ok(Math.abs(forward.dot(right)) < 1e-10 && right.y === 0)
    const { x, y, z } = position
    while (survey[j+1][0] < s) j++
    const a = survey[j], b = survey[j+1], u = (s-a[0]) / (b[0]-a[0])
    assert.ok(Math.hypot(x-a[1]-u*(b[1]-a[1]), z-a[2]-u*(b[2]-a[2])) < 5)
    const ground = elevation(road.lat-z/111500, road.lon+x/45400)
    assert.ok(Math.abs(ground-y) < 2.5)
    const grade = forward.y / Math.hypot(forward.x, forward.z)
    minGrade = Math.min(minGrade, grade)
    assert.ok(Math.abs(grade) < .18)
    at(s-.05, prev)
    at(s+.05, next)
    delta.subVectors(next.position, prev.position)
    const horizontal = Math.hypot(delta.x, delta.z)
    assert.ok(Math.abs(horizontal - .1) < .0012)
    assert.ok(delta.normalize().distanceTo(forward) < .0001)
    const rate = next.forward.setY(0).normalize().sub(prev.forward.setY(0).normalize()).dot(right) / horizontal
    assert.ok(Math.abs(rate-out.curvature) < .0003)
    assert.ok(Math.abs(out.curvature) < .1)
  }
  assert.ok(minGrade < -.15)
  assert.ok(at(1416).curvature > .01 && at(1590).curvature < -.03)
  assert.ok(at(3650).curvature > .03 && at(3866).curvature < -.09)
  assert.ok(at(6236).curvature > .06)
})

test('the deck over Áin is centred on bridge 788 with level approaches and a narrow carriageway', () => {
  const { position, forward } = at(bridge)
  assert.ok(Math.abs(road.lat-position.z/111500 - 66.0324663) < .000001)
  assert.ok(Math.abs(road.lon+position.x/45400 + 23.6841305) < .000001)
  assert.ok(forward.x < -.99)
  for (let s = bridge-4; s <= bridge+4; s++) {
    assert.equal(descentWidth(s), 3.4)
    assert.ok(Math.abs(at(s).position.y-31.3) < 1e-9)
    assert.ok(Math.abs(at(s).curvature) < 1e-9)
  }
  assert.ok(Math.abs(at(bridge+4).position.distanceTo(at(bridge-4).position) - 8) < .001)
})

test('both 624 shoulders clear adjacent hairpin legs and the airstrip', () => {
  const strip = airstripFrame(road)
  const places = new Map<number, number[]>()
  const margin = road.width + 4
  const bins = (v: number) => Math.floor(v / margin)
  // Limit comparisons to neighbouring cells, including the opposite leg
  // of each switchback. Points along the same 25 m arc are local.
  const positions: Vector3[] = []
  for (let s = first; s <= last; s++) {
    const p = at(s).position
    const { along, lateral } = strip.project(p.x, p.z)
    const gap = Math.hypot(Math.max(0, -along, along-airstrip.length),
      Math.max(0, Math.abs(lateral)-airstrip.width/2))
    assert.ok(gap > margin / 2)
    const key = bins(p.x) + 1000*bins(p.z)
    for (let x = -1; x <= 1; ++x) {
      for (let z = -1; z <= 1; ++z) {
        const near = places.get(key+x+1000*z)
        if (!near) continue
        for (const i of near) {
          if (positions.length - i < 25) continue
          const q = positions[i]
          assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > margin)
        }
      }
    }
    if (!places.has(key)) places.set(key, [])
    places.get(key)!.push(positions.length)
    positions.push(p)
  }
})
