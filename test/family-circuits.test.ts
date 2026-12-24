import assert from 'node:assert/strict'
import test from 'node:test'
import { airstrip, airstripFrame } from '../src/airstrip'
import { cars, makeTune } from '../src/cars'
import { elevation } from '../src/elevation'
import { parcels } from '../src/farm-parcels'
import { extraRoom } from '../src/open-verges'
import { Race } from '../src/race'
import { followsRoad, isRacingTrack, racingTracks, tracks } from '../src/tracks'
import type { Drive, Track } from '../src/types'
import { clearRoad } from './clear-road'

// Previous family layouts. Times are for the entire three-lap Rookie race
// below, excluding the countdown. Compare each course with its own result.
const priorCircuits: Record<string, { metres: number, seconds: number }> = {
  brekka:        { metres: 2313.27, seconds: 182.081 },
  astun:         { metres: 2042.43, seconds: 165.181 },
  saebol:        { metres: 2359.15, seconds: 190.685 },
  hraun:         { metres: 2240.84, seconds: 187.548 },
  vonarland:     { metres: 2050.93, seconds: 179.736 },
  'saebol-1':    { metres: 2349.87, seconds: 191.112 },
  alfadalur:     { metres: 2284.96, seconds: 195.875 },
  'saebol-3':    { metres: 2258.92, seconds: 194.654 },
  villingadalur: { metres: 2372.70, seconds: 198.186 },
  hals:          { metres: 2362.40, seconds: 193.275 },
  airport:       { metres: 2443.72, seconds: 183.734 },
}

test('each landmark has its own three-lap race alongside the full valley route', () => {
  assert.equal(racingTracks.length, 11)
  assert.equal(new Set(racingTracks.map(t => t.at)).size, 11)
  assert.deepEqual(racingTracks.map(t => t.id), tracks.map(t => t.id))
  for (const [i, race] of racingTracks.entries()) {
    const site = tracks[i]
    assert.deepEqual([race.name, race.lat, race.lon], [site.name, site.lat, site.lon])
    assert.notEqual(race.description, site.description)
    assert.ok(isRacingTrack(race) && !isRacingTrack(site))
    const oneLap = { ...race, laps: 1 }
    assert.ok(isRacingTrack(oneLap))
    assert.equal(race.laps, 3)
    assert.ok(race.length > priorCircuits[race.id].metres + 550 && race.length < site.length, race.id)
    assert.ok(race.width >= 16.5 && race.width <= 18 && race.width >= 1.2 * site.width, race.id)
    // Retain the launch and approach. The wider Álfadalur line shifts a
    // little north to leave the old cellar and its earth roof clear.
    const start = race.at(0), previous = site.at(0)
    const dx = start.position.x - previous.position.x, dz = start.position.z - previous.position.z
    assert.ok(Math.hypot(dx, dz) < 1.5, race.id)
    assert.ok(start.forward.dot(previous.forward) > .999, race.id)
    for (let d = -35; d <= 90; ++d) {
      const p = race.at(d).position
      assert.ok(Math.abs(p.sub(start.position).dot(start.right)) < 2, race.id + ' grid at ' + d)
    }
  }
})

test('difficulty matches the tightest 20 m of sustained turning on each race line', () => {
  for (const track of racingTracks) {
    let radius = Infinity
    for (let d = 0; d < track.length; d++) {
      const a = track.at(d - 10).forward, b = track.at(d + 10).forward
      // Heading change in plan excludes crests and dips. Measure across
      // the whole apex so a momentary peak cannot change the rating.
      const turn = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z))
      radius = Math.min(radius, 20 / turn)
    }
    assert.equal(track.difficulty, radius < 45 ? 3 : radius < 60 ? 2 : 1, track.name)
  }
})

test('the green roof is on the right and the sprint across Áin uses the 624 bridge', () => {
  const [brekka] = racingTracks
  const { position, right } = brekka.at(119)
  const house = (-7.4 - position.x) * right.x + (-18.4 - position.z) * right.z
  assert.ok(house > 20 && house < 40)
  const bridge = brekka.at(1657)
  assert.ok(Math.hypot(bridge.position.x - 19.5, bridge.position.z - 241.5) < 2)
  assert.ok(bridge.forward.x > .95 && followsRoad(brekka, 1657))
})

test('the full northbound strip stays straight between both thresholds', () => {
  const airport = racingTracks.find(t => t.id === 'airport')!
  const strip = airstripFrame(airport)
  for (let i = 0; i <= 200; i++) {
    const along = i * airstrip.length / 200
    const { position, curvature } = airport.at(along - airstrip.start)
    const station = strip.project(position.x, position.z)
    assert.ok(Math.abs(station.lateral) < .001 && Math.abs(station.along - along) < .05)
    assert.ok(Math.abs(curvature) < .000001)
  }
})

// Compare both wings of every compound building, including the rotated
// local offsets used for the sheep sheds and the foundations at the ruins.
function footprints(track: Track) {
  return parcels.map(([kind, lat, lon, bearing, width, depth, , dx = 0, dz = 0]) => {
    const angle = (180 - bearing) * Math.PI / 180
    const c = Math.cos(angle), s = Math.sin(angle)
    const x = (lon - track.lon) * 45400 + c * dx + s * dz
    const z = (track.lat - lat) * 111500 - s * dx + c * dz
    return { kind, x, z, width, depth, c, s }
  })
}

const gas: Drive = {
  throttle: 1, steer: 0, brake: 0, clutch: 0, boost: false, handbrake: false,
  shiftUp: false, shiftDown: false, reset: false,
}

for (const track of racingTracks) {
  test(track.name + ' has a continuous driving line with room for both shoulders', () => {
    const { length, width, at } = track
    const buildings = footprints(track)
    const strip = airstripFrame(track)
    const count = Math.ceil(length)
    const step = length / count
    const openSamples = Math.ceil(150 / step)
    let turn = 0, left = 0, right = 0, open = 0, runs = 0
    const points = Array.from({ length: count }, (_, i) => {
      const { position, forward, curvature } = at(i * step)
      const { x, y, z } = position
      assert.ok(Math.abs(curvature) < 1 / 32, 'radius at ' + i)
      assert.ok(Math.abs(forward.y) / Math.hypot(forward.x, forward.z) < .09, 'grade at ' + i)
      const ground = elevation(track.lat - z / 111500, track.lon + x / 45400)
      assert.ok(y > 0 && Math.abs(ground - y) < 8, 'terrain at ' + i)
      turn += curvature * step
      if (curvature < -1 / 175) left++
      if (curvature > 1 / 175) right++
      // Leave room to choose a line and accelerate between linked turns.
      open = Math.abs(curvature) < 1 / 200 && i * step > 90 ? open + 1 : 0
      if (open === openSamples) runs++
      if (track.id !== 'airport') {
        const { along, lateral } = strip.project(x, z)
        const gap = Math.hypot(
          Math.max(0, -along, along - airstrip.length),
          Math.max(0, Math.abs(lateral) - airstrip.width / 2),
        )
        assert.ok(gap > width / 2 + 2, 'airstrip at ' + i)
      }
      for (const b of buildings) {
        const dx = x - b.x, dz = z - b.z
        const u = Math.abs(dx * b.c - dz * b.s) - b.width / 2
        const v = Math.abs(dx * b.s + dz * b.c) - b.depth / 2
        assert.ok(Math.hypot(Math.max(0, u), Math.max(0, v)) > width / 2 + 8, b.kind + ' at ' + i)
      }
      return position
    })
    assert.ok(left > 35 && right > 35, 'provide a meaningful turn in each direction')
    assert.ok(runs >= 2, 'two separate open stretches of at least 150 m beyond the grid')
    assert.ok(Math.abs(Math.abs(turn) - 2 * Math.PI) < .001)
    for (let i = 0; i < count; ++i) {
      assert.ok(Math.abs(points[i].distanceTo(points[(i + 1) % count]) - step) < .001)
      // Check separation in plan view, including across the lap seam.
      if (i % 4) continue
      for (let j = i + 52; j < count && count + i - j >= 52; j += 4) {
        const a = points[i], b = points[j]
        assert.ok((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > (width + 12) ** 2)
      }
    }
  })

  test(track.name + ' adds 30–90 seconds over three assisted Rookie laps in a stock CX-30', () => {
    const race = clearRoad(new Race(track, cars[0], makeTune(cars[0]), false, 'rookie', 0, true))
    assert.equal(race.racers.length, 12)
    const baseline = priorCircuits[track.id].seconds
    const limit = (race.countdown + baseline + 90) * 120
    for (let tick = 0; tick < limit && race.player.finished === null; tick++) {
      race.step(1 / 120, gas)
      // Without a wall beside him he may put two wheels on the grass, but the road holds a child who never steers.
      const { lateral, limit: edge, distance } = race.player
      assert.ok(Math.abs(lateral) < edge + (extraRoom(track, distance, lateral < 0 ? -1 : 1) > 0 ? 3 : 0))
    }
    assert.equal(race.lapTimes.length, 3)
    assert.ok(race.player.finished !== null)
    const added = race.player.finished - baseline
    assert.ok(added >= 30 && added <= 90, 'throttle-only race increased by ' + added + ' seconds')
  })
}
