import assert from 'node:assert/strict'
import test from 'node:test'
import { airstrip, runwayFraction } from '../src/airstrip'
import { courseCard, courseGeneration } from '../src/course-cards'
import { extraRoom, vergeEdge } from '../src/open-verges'
import { withOpenSides } from '../src/open-track'
import { raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import { racingTracks, tracks } from '../src/tracks'

const sides = [-1, 1] as const

test('only racing geometry gets a verge, shared across setup and lap copies', () => {
  for (const track of [...tracks, road624]) {
    for (const side of sides) for (let s = 0; s < track.length; s += 37) assert.equal(extraRoom(track, s, side), 0)
  }
  for (const track of racingTracks) {
    const open = withOpenSides(track, true)
    const copy = { ...open, laps: 1 }
    for (const side of sides) {
      for (let s = 0; s < track.length; s += 17.45) {
        const room = extraRoom(track, s, side)
        assert.equal(extraRoom(copy, s, side), room)
        assert.ok(Math.abs(extraRoom(open, s - track.length, side) - room) < 1e-9)
        assert.ok(Math.abs(extraRoom(open, s + 2 * track.length, side) - room) < 1e-9)
        const verge = track.width / 2 + 1.19
        const base = verge + (airstrip.width / 2 - verge) * runwayFraction(track, s)
        assert.ok(Math.abs(vergeEdge(open, s, side) - base - room) < 1e-9)
      }
      assert.equal(extraRoom(track, NaN, side), 0)
      assert.equal(extraRoom(track, Infinity, side), 0)
    }
  }
})

test('each side has sustained usable space, smooth joins and an uncrossed inner turning radius', () => {
  assert.equal(racingTracks.length, 11)
  for (const track of racingTracks) {
    let different = false
    for (const side of sides) {
      let peak = 0, run = 0, longest = 0, previous = 0
      for (let s = 0; s < track.length; s += .5) {
        const room = extraRoom(track, s, side)
        assert.ok(room >= 0 && room <= 42)
        assert.ok(Math.abs(room - previous) <= .27 * .5)
        if (room > 0) {
          const ratio = Math.abs(track.at(s).curvature) * vergeEdge(track, s, side)
          assert.ok(ratio < .56, track.id)
          if (Math.abs(room - extraRoom(track, s, side === 1 ? -1 : 1)) > 2) different = true
        }
        if (s % 6 === 0) {
          const before = extraRoom(track, s - .01, side)
          const after = extraRoom(track, s + .01, side)
          assert.ok(Math.abs(after - 2 * room + before) < 1e-5)
        }
        run = room >= 8 ? run + .5 : 0
        longest = Math.max(longest, run)
        peak = Math.max(peak, room)
        previous = room
      }
      assert.ok(longest >= 100 && peak >= 18, track.id + ' side ' + side)
    }
    assert.ok(different, track.id)
  }
})

test('marked obstacles, quiet props, the start and finish have protected approaches', () => {
  for (const track of racingTracks) {
    const card = courseCard(track)!
    const barriers = [{ start: -50, end: 50 },
      ...card.pieces.map(p => ({ start: p.start - 30, end: p.start + p.span + 16 })),
      ...raceStunts(track).forks.map(f => ({ start: f.start - 38, end: f.end + 16 }))]
    for (const { start, end } of barriers) {
      for (const side of sides) for (let s = start; s <= end; s++) assert.equal(extraRoom(track, s, side), 0, track.id)
    }
    for (const q of card.quiet) {
      const side = q.lateral < 0 ? -1 : 1
      for (let s = q.start - 12; s <= q.end + 12; s++) {
        if (extraRoom(track, s, side)) assert.ok(vergeEdge(track, s, side) + 6 < Math.abs(q.lateral), q.name)
      }
    }
  }
})

test('the sprint opens wide and fixed poles and low flying fabric stay clear', () => {
  const runway = racingTracks.find(t => t.id === 'airport')!
  for (const side of sides) {
    assert.ok(extraRoom(runway, 222, side) > 25)
    for (const d of [-35, 63, 345, 416, 506, 575, 620, 650]) assert.equal(extraRoom(runway, d, side), 0)
  }
  assert.equal(extraRoom(runway, 94, -1), 0)
  const cod = racingTracks.find(t => t.id === 'saebol-1')!
  const sock = courseCard(cod)!.anchors.windsocks
  for (let d = sock - 20; d <= sock + 20; d++) assert.equal(extraRoom(cod, d, 1), 0)
  const terns = racingTracks.find(t => t.id === 'villingadalur')!
  const points = courseCard(terns)!.anchors
  assert.equal(extraRoom(terns, points['tern.start'], 1), 0)
  for (const side of sides) assert.equal(extraRoom(terns, points['tern.finish'], side), 0)
  assert.equal(extraRoom(terns, points['tern.finish'] + 70, 1), 0)
})

const shortFields = [
  ['vonarland', 1, 893.75, 961.75],
  ['airport', -1, 1523.25, 1600],
  ['airport', 1, 1523.25, 1600],
] as const

if (courseGeneration === 4) test('short fields open smoothly between the protected crossings', () => {
  for (const [id, side, start, end] of shortFields) {
    const track = racingTracks.find(t => t.id === id)!
    const width = (s: number) => extraRoom(track, s, side)
    let usable = 0
    for (let s = start - 12; s <= end + 12; s += .125) {
      const w = width(s)
      if (s <= start || s >= end) assert.equal(w, 0, id)
      if (w >= 4) usable += .125
      if (id === 'vonarland') assert.equal(extraRoom(track, s, -1), 0)
      // Match the existing maximum taper and rate of change of taper,
      // including the shoulders and crown between ordinary six-metre knots.
      assert.ok(Math.abs(width(s + .01) - w) <= .267 * .01)
      assert.ok(Math.abs(width(s + .01) - 2 * w + width(s - .01)) < .09 * .01 ** 2)
    }
    assert.ok(width((start + end) / 2) > 8, id)
    assert.ok(usable >= 34, id)
  }
})

// Exercise the actual rendered triangles in the optional circuit sweep.
// Offset stations from the generator's integral metre samples.
if (process.env.SANDUR_RACE_SWEEP === '1') {
  const { sweepTracks, heldAccelerator } = await import('./course-harness')
  if (courseGeneration === 4) test('a CX-30 can turn out from the lane and rejoin before each crossing', async () => {
    const { Race } = await import('../src/race')
    const { cars, makeTune } = await import('../src/cars')
    const car = cars.find(c => c.id === 'cx30')!
    for (const [id, side, start, end] of shortFields) {
      const track = withOpenSides(racingTracks.find(t => t.id === id)!, true)
      const race = new Race(track, car, makeTune(car), false, 'club', 0, false)
      race.countdown = 0
      race.gear = 2
      for (const rival of race.racers.slice(1)) rival.finished = 0
      race.items.step = () => {}
      const p = race.player
      Object.assign(p, { distance: start, speed: 18, lateral: side * p.limit * .45 })
      let peak = 0, away = 0
      while (p.distance < end && race.time < 10) {
        const previous = p.lateral
        race.step(1 / 120, { ...heldAccelerator, steer: side })
        const outside = side * p.lateral - p.limit
        peak = Math.max(peak, outside)
        if (outside > 2) away++
        assert.ok(outside <= extraRoom(track, p.distance, side) + 1e-8)
        assert.ok(Math.abs(p.lateral - previous - p.sideSpeed / 120) < 1e-7)
        assert.equal(race.impact, 0)
      }
      assert.ok(peak > 3.5 && away >= 120, id)
      assert.ok(p.distance >= end && Math.abs(p.lateral) <= p.limit, id)
    }
  })
  for (const track of sweepTracks(racingTracks)) test(track.id + ' has dry, graded verges clear of bridges, pads and other roads', () => {
    const terrain = terrainFor(track)
    for (let s = .5; s < track.length; s++) {
      const { position: p, right } = track.at(s)
      for (const side of sides) {
        const room = extraRoom(track, s, side)
        if (!room) continue
        const edge = vergeEdge(track, s, side)
        const dx = right.x * side, dz = right.z * side
        const rail = track.width / 2 + 1.73
        assert.ok(terrain.nearbyRiver(p.x + dx * rail, p.z + dz * rail) > 14)
        for (let w = edge; w >= edge - room; w--) {
          const x = p.x + dx * w, z = p.z + dz * w, y = terrain.height(x, z)
          assert.ok(!terrain.inYard(x, z, 3) && !terrain.wet(x, z, y))
          assert.ok(terrain.nearbyRiver(x, z) > 10 && terrain.nearbyRoad(x, z) >= w - .2)
          const gx = terrain.height(x + .5, z) - terrain.height(x - .5, z)
          const gz = terrain.height(x, z + .5) - terrain.height(x, z - .5)
          assert.ok(Math.hypot(gx, gz) < .28)
        }
      }
    }
  })
}
