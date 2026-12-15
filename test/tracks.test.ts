import { strict as assert } from 'node:assert'
import test from 'node:test'
import { airstrip, airstripFrame } from '../src/airstrip'
import { elevation } from '../src/elevation'
import { parcels } from '../src/farm-parcels'
import { followsRoad, tracks } from '../src/tracks'

// Previous centreline lengths in metres, before the full valley routes.
// Count actual road on a single lap, regardless of the race format.
const shortLaps: Record<string, number> = {
  brekka: 2439.118, astun: 1720.847, saebol: 2282.684, hraun: 1978.211,
  vonarland: 1797.567, 'saebol-1': 1924.306, alfadalur: 1946.497,
  'saebol-3': 2030.352, villingadalur: 2530.875, hals: 4353.766, airport: 2711.2,
}

// Designated uphill, cellar, runway-edge and ridge turns. Allow shorter
// radii only at these locations and the four intermediate braking zones.
const hairpins: Record<string, number> = {
  hraun: 1559, alfadalur: 5232, 'saebol-3': 888, hals: 824,
}

const brakingTurns: Record<string, number> = {
  vonarland: 2841, 'saebol-1': 1191, villingadalur: 2777, hals: 12076,
}

test('medium turns bridge the gap from sweepers to the tightest hairpins', () => {
  for (const [id, station] of Object.entries(brakingTurns)) {
    const t = tracks.find(track => track.id === id)!
    const radius = 1 / Math.abs(t.at(station).curvature)
    assert.ok(radius >= 40 && radius <= 48, `${id} should have a distinct braking turn`)
  }
  const crest = tracks.find(t => t.id === 'hals')!.at(brakingTurns.hals)
  assert.ok(crest.position.y > 90, 'the final Háls braking turn stays on the ridge')
})

test('each technical hairpin has one low-speed apex with clear approaches', () => {
  for (const [id, station] of Object.entries(hairpins)) {
    const t = tracks.find(track => track.id === id)!
    const apex = t.at(station)
    const radius = 1 / Math.abs(apex.curvature)
    assert.ok(radius >= 28 && radius <= 36, `${id} needs a distinct braking turn`)
    const entry = t.at(station - 125), exit = t.at(station + 125)
    assert.ok(entry.forward.dot(exit.forward) < -.5, `${id} should turn back over 120 degrees`)
    for (const side of [-1, 1]) {
      for (let d = 70; d <= 150; d += 2) {
        const bend = t.at(station + side * d)
        assert.ok(Math.abs(bend.curvature) < 1 / 120, `${id} needs room to brake and accelerate`)
      }
    }
  }
})

test('eleven distinct sites open with Brekka and include all three Sæból houses', () => {
  assert.deepEqual(tracks.slice(0, 4).map(t => t.id), ['brekka', 'astun', 'saebol', 'hraun'])
  assert.deepEqual(tracks.slice(4).map(t => t.id).sort(),
    ['airport', 'alfadalur', 'hals', 'saebol-1', 'saebol-3', 'villingadalur', 'vonarland'])
  const hall = tracks.find(t => t.id === 'vonarland')!
  assert.equal(hall.name, 'Samkomuhúsið')
  assert.match(hall.description, /Vorblóm/)
  assert.equal(new Set(tracks.map(t => t.title)).size, tracks.length)
  assert.equal(new Set(tracks.map(t => [t.lat, t.lon].join(','))).size, tracks.length)
  assert.deepEqual(new Set(tracks.map(t => t.laps)), new Set([1, 2, 3]))
})

test('Flugvöllur follows the mapped runway northbound and turns outside both ends', () => {
  const t = tracks.find(t => t.id === 'airport')!
  assert.equal(t.name, 'Flugvöllur')
  const frame = airstripFrame(t)
  assert.ok(Math.abs(airstrip.length - 706.87) < 0.01)
  assert.ok(Math.abs(airstrip.bearing - 348) < 0.1)
  assert.ok(airstrip.width >= t.width + 4)
  // Threshold midpoints measured independently from the IS 50V airstrip polygon.
  for (const [p, lon, lat] of [
    [frame.south, -23.6951, 66.0464],
    [frame.north, -23.69835, 66.0526],
  ] as const) {
    assert.ok(Math.abs(t.lat - p.z / 111500 - lat) < 1e-9)
    assert.ok(Math.abs(t.lon + p.x / 45400 - lon) < 1e-9)
  }
  for (let i = 0; i <= 200; i++) {
    const along = airstrip.length * i / 200
    const d = along - airstrip.start
    const { position, curvature } = t.at(d)
    const offset = frame.project(position.x, position.z)
    // The longitudinal difference includes the extra arc length on the grade.
    assert.ok(Math.abs(offset.along - along) < 0.05)
    assert.ok(Math.abs(offset.lateral) < 0.001)
    assert.ok(Math.abs(curvature) < 0.000001)
    assert.ok(followsRoad(t, d))
  }
  assert.ok(!followsRoad(t, airstrip.length))
})

test('the runway sprint, meadow and riverbank demand different steering', () => {
  // Compare actual distance in bends tighter than 100 m, rather than a
  // single apex. Hraun chains turns while Ástún leaves room to recover.
  function tightFraction(id: string) {
    const t = tracks.find(track => track.id === id)!
    let tight = 0
    for (let d = 0; d < t.length; d += 2) {
      if (Math.abs(t.at(d).curvature) > 1 / 100) tight += 2
    }
    return tight / t.length
  }
  const runway = tightFraction('airport')
  assert.ok(runway > 0 && runway < .02, 'one short braking zone on the runway return')
  const meadow = tightFraction('astun')
  assert.ok(meadow > .01 && meadow < .08)
  assert.ok(tightFraction('hraun') > 3 * meadow)
})

test('the shoulders of other circuits clear the runway', () => {
  for (const t of tracks) {
    if (t.id === 'airport') continue
    const frame = airstripFrame(t)
    for (let s = 0; s < t.length; s += 2) {
      const p = t.at(s).position
      const { along, lateral } = frame.project(p.x, p.z)
      const gap = Math.hypot(
        Math.max(0, -along, along - airstrip.length),
        Math.max(0, Math.abs(lateral) - airstrip.width / 2),
      )
      assert.ok(gap > t.width / 2 + 2, `${t.name} at ${s} m`)
    }
  }
})

test('Brekka leaves the farmhouse on the right and returns over the mapped 624 bridge', () => {
  const track = tracks[0]
  const house = track.at(110)
  // Building centre and bridge midpoint from OpenStreetMap ways 279195945 and 172856041.
  const lateral = (-7.4 - house.position.x) * house.right.x + (-18.4 - house.position.z) * house.right.z
  assert.ok(lateral > 20 && lateral < 40)
  const bridge = track.at(1944)
  assert.ok(Math.hypot(bridge.position.x - 19.5, bridge.position.z - 241.5) < 5)
  assert.ok(bridge.forward.x > 0.95)
  assert.ok(followsRoad(track, 1944))
  assert.ok(!followsRoad(track, 770))
})

for (const track of tracks) {
  const { name, length, width, at } = track

  test(`${name} wraps through the grid in either direction`, () => {
    for (const d of [-100.5, -17, -0.1, 0, 1.2, length - 1]) {
      const a = at(d)
      for (const lap of [-2, -1, 1, 3]) {
        const b = at(d + lap * length)
        assert.ok(a.position.distanceTo(b.position) < 1e-8)
        assert.ok(a.forward.distanceTo(b.forward) < 1e-8)
        assert.ok(a.right.distanceTo(b.right) < 1e-8)
        assert.ok(Math.abs(a.curvature - b.curvature) < 1e-8)
      }
    }
    // Callers can freely move an object from the centreline to a lane.
    const original = at(0)
    const lane = at(0)
    lane.position.addScaledVector(lane.right, 3)
    lane.forward.negate()
    lane.right.negate()
    assert.deepEqual(at(0), original)
  })

  test(`${name} has metric distances, unit road axes and signed curvature`, () => {
    const hairpin = hairpins[track.id] ?? Infinity
    const brakingTurn = brakingTurns[track.id] ?? Infinity
    let measured = 0, turning = 0
    const steps = Math.ceil(length * 2)
    const ds = length / steps
    for (let i = 0; i < steps; ++i) {
      const s = i * ds
      const { position, forward, right, curvature } = at(s)
      const next = at(s + ds)
      const prev = at(s - ds)
      const chord = position.distanceTo(next.position)
      assert.ok(Math.abs(chord - ds) < 0.0002, `arc error at ${s} m`)
      measured += chord
      turning += curvature * ds
      const radiusFloor = Math.abs(s - hairpin) < 25 ? 28 : Math.abs(s - brakingTurn) < 20 ? 40 : 50
      assert.ok(Math.abs(curvature) <= 1 / radiusFloor, `turn too tight at ${s} m`)
      assert.ok(Math.abs(forward.y) / Math.hypot(forward.x, forward.z) < 0.09, `grade at ${s} m`)
      assert.ok(Math.abs(forward.length() - 1) < 1e-10)
      assert.ok(Math.abs(right.length() - 1) < 1e-10)
      assert.ok(Math.abs(right.dot(forward)) < 1e-10)
      assert.equal(right.y, 0)
      assert.ok(forward.x * right.z - forward.z * right.x > 0.99)
      const heading = next.position.sub(prev.position).normalize()
      assert.ok(heading.distanceTo(forward) < 0.0002)
      const yawRate = next.forward.setY(0).normalize().sub(prev.forward.setY(0).normalize()).dot(right) / (2 * ds)
      assert.ok(Math.abs(yawRate - curvature) < 0.0002, `steering error at ${s} m`)
    }
    assert.ok(Math.abs(measured - length) < 0.03)
    assert.ok(Math.abs(Math.abs(turning) - 2 * Math.PI) < 1e-3)
  })

  test(`${name} runs near its site and combines measured roads with fictional links`, () => {
    let surveyed = 0, low = Infinity, high = -Infinity
    let nearest = Infinity
    const approach = track.id === 'airport' ? airstrip.length / 2 : 140
    for (let d = 0; d < length; d += 5) {
      const { x, y, z } = at(d).position
      if (d <= approach) nearest = Math.min(nearest, Math.hypot(x, z))
      const ground = elevation(track.lat - z / 111500, track.lon + x / 45400)
      assert.ok(Math.abs(ground - y) < 8, `road grade too far from terrain at ${d} m`)
      low = Math.min(low, y)
      high = Math.max(high, y)
      if (followsRoad(track, d)) surveyed += 5
    }
    assert.ok(nearest < 80)
    assert.ok(low > 0 && high - low > 12)
    assert.ok(surveyed >= 200 && length - surveyed >= 200)
    assert.ok(Math.abs(length - 3 * shortLaps[track.id]) < .5, 'triple the original lap within half a metre')
  })

  test(`${name} clears the farm buildings and ruins and stays inside the terrain`, () => {
    const pads = parcels.map(([kind, lat, lon, bearing, w, d, , dx = 0, dz = 0]) => {
      const angle = (180 - bearing) * Math.PI / 180
      const c = Math.cos(angle), s = Math.sin(angle)
      const x = (lon - track.lon) * 45400 + c * dx + s * dz
      const z = (track.lat - lat) * 111500 - s * dx + c * dz
      return { kind, x, z, w, d, c, s }
    })
    // Keep 100 m of tile coverage beyond the route, even at the north turn of Háls.
    const span = 3584 - 100, south = 6208 - 100
    for (let m = 0; m < length; m += 2) {
      const p = at(m).position
      assert.ok(Math.abs(p.x) < span && p.z > -span && p.z < south, 'road and sight line inside terrain')
      for (const pad of pads) {
        const dx = p.x - pad.x, dz = p.z - pad.z
        const u = Math.abs(dx * pad.c - dz * pad.s) - pad.w / 2
        const v = Math.abs(dx * pad.s + dz * pad.c) - pad.d / 2
        const gap = Math.hypot(Math.max(0, u), Math.max(0, v)) - width / 2
        assert.ok(gap >= 6, `${pad.kind} beside ${name} at ${m} m`)
      }
    }
  })

  test(`${name} keeps room for the starting grid and both shoulders`, () => {
    assert.ok(width >= 13 && width <= 15)
    const start = at(0)
    for (let d = -35; d <= 90; ++d) {
      const p = at(d)
      assert.ok(Math.abs(p.position.sub(start.position).dot(start.right)) < 2, `grid bend at ${d} m`)
    }
    const count = Math.ceil(length / 5)
    const positions = Array.from({ length: count }, (_, i) => at(i * length / count).position)
    // Keep branches apart in plan view even where they have different elevations.
    for (let i = 0; i < count; ++i) {
      for (let j = i + 10; j < count && count + i - j >= 10; ++j) {
        const a = positions[i], b = positions[j]
        assert.ok((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > (width + 12) ** 2, `overlap at samples ${i},${j}`)
      }
    }
  })
}

test('course descriptions use Áin on both banks and the airstrip return', () => {
  for (const id of ['brekka', 'hraun', 'villingadalur', 'airport']) {
    assert.match(tracks.find(t => t.id === id)!.description, /Áin/)
  }
})
