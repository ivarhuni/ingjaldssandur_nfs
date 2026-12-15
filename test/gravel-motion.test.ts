import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { makeSpray } from '../src/spray'
import { tracks } from '../src/tracks'
import { gravelTravel, stoneShape } from '../src/tyre-wake'

test('the shadow faces upward and all twelve chipped faces form a closed convex hull', () => {
  const g = new T.InstancedBufferGeometry()
  stoneShape(g)
  const index = g.index!.array
  const points = Array.from({ length: 12 }, (_, i) => new T.Vector3().fromBufferAttribute(g.attributes.position, i))
  const edges = new Set<string>()
  for (let i = 0; i < index.length; i += 3) {
    const [a,b,c] = index.slice(i, i + 3)
    const plane = new T.Plane().setFromCoplanarPoints(points[a], points[b], points[c])
    if (i < 6) {
      assert.equal(plane.normal.y, 1)
      assert.ok([a,b,c].every(j => points[j].y < -2))
      continue
    }
    assert.ok(plane.constant < 0)
    assert.ok(points.slice(0,8).every(v => plane.distanceToPoint(v) < 1e-6))
    for (const [u,v] of [[a,b],[b,c],[c,a]]) {
      assert.ok(!edges.has(u + '-' + v))
      edges.add(u + '-' + v)
    }
  }
  assert.equal(edges.size, 36)
  for (const pair of edges) assert.ok(edges.has(pair.split('-').reverse().join('-')))
})

test('horizontal motion stays continuous at both contacts and the skid is slower than the rebound', () => {
  for (const up of [.21, .64, 1.75, 3.4, 5.1]) {
    const hit = up / 4.905, last = hit * 1.34
    const run = (age: number) => gravelTravel(age, up)
    assert.equal(run(hit), hit)
    assert.ok(Math.abs(run(last) - hit * (1 + .34 * .48)) < 1e-10)
    assert.ok(Math.abs(run(last + .1) - run(last) - .006) < 1e-10)
  }
})

test('chips land on the graded gravel across the Brekka lap seam', () => {
  const track = tracks.find(t => t.id === 'brekka')!
  for (const car of [cars[0], cars.find(c => c.id === 'massey-max')!]) {
    const race = new Race(track, car, makeTune(car), false, 'club', 1)
    race.countdown = 0
    const spray = makeSpray(track, 'day')
    const p = race.player
    p.speed = 38
    p.lateral = track.width / 2 - 4
    // The road slopes along its length. Project each point onto the
    // centreline independently of the in-game height approximation.
    function surface(x: number, z: number) {
      let d = 0
      for (let step = 0; step < 3; step++) {
        const { position, forward } = track.at(d)
        d += ((x - position.x) * forward.x + (z - position.z) * forward.z) / (1 - forward.y ** 2)
      }
      return track.at(d).position.y
    }
    for (let i = -18; i <= 18; i++) {
      p.distance = track.length + i * p.speed / 60
      spray.update(1/60, race)
    }
    const chips = spray.root.getObjectByName('Wheel effect CHIP') as T.Mesh<T.InstancedBufferGeometry>
    const { birth, motion, shape } = chips.geometry.attributes
    let contacts = 0, largest = 0
    for (let i = 0; i < chips.geometry.instanceCount; i++) {
      const first = shape.getY(i) / 4.905
      largest = Math.max(largest, shape.getX(i))
      const x = birth.getX(i), z = birth.getZ(i)
      assert.ok(Math.abs(birth.getY(i) - surface(x,z)) < .001)
      if (first >= motion.getW(i)) continue
      // Only include chips whose full lateral displacement stays on the road.
      if (first * Math.hypot(motion.getX(i), motion.getZ(i)) > 2.5) continue
      const y = surface(x + first * motion.getX(i), z + first * motion.getZ(i))
      assert.ok(Math.abs(birth.getY(i) + first * motion.getY(i) - y) < .001)
      contacts++
    }
    assert.ok(contacts > 40)
    assert.ok(car === cars[0] ? largest < .023 : largest > .028)
  }
})
