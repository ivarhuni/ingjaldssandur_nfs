import assert from 'node:assert/strict'
import test from 'node:test'
import { airstrip, runwayFraction } from '../src/airstrip'
import { courseCard } from '../src/course-cards'
import { extraRoom, vergeEdge } from '../src/open-verges'
import { roughPosts } from '../src/rough-posts'
import { withOpenSides } from '../src/open-track'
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
        assert.ok(room >= 0 && room <= 45)
        // It narrows like a slope a car is led along, and opens faster: nobody feels that.
        assert.ok(previous - room <= .27 * .5 && room - previous <= .54 * .5)
        if (room > 0) {
          const ratio = Math.abs(track.at(s).curvature) * vergeEdge(track, s, side)
          assert.ok(ratio < .56, track.id)
          if (Math.abs(room - extraRoom(track, s, side === 1 ? -1 : 1)) > 2) different = true
        }
        if (s % 6 === 0) {
          const before = extraRoom(track, s - .01, side)
          const after = extraRoom(track, s + .01, side)
          assert.ok(Math.abs(after - 2 * room + before) < 3e-5)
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

test('the start and finish are closed, and quiet props stand outside the open ground or are driven round', () => {
  for (const track of racingTracks) {
    const card = courseCard(track)!
    for (const side of sides) for (let s = -46; s <= 46; s++) assert.equal(extraRoom(track, s, side), 0, track.id)
    const posts = roughPosts(card)
    for (const q of card.quiet) {
      // What flies over a stretch flies higher than any car, and its masts are on the list of things to drive round.
      if (posts.some(p => p.s >= q.start - 1 && p.s <= q.end + 1)) continue
      const side = q.lateral < 0 ? -1 : 1
      for (let s = q.start - 12; s <= q.end + 12; s++) {
        if (extraRoom(track, s, side)) assert.ok(vergeEdge(track, s, side) + 6 < Math.abs(q.lateral), q.name)
      }
    }
  }
})

test('the runway is open from the first lights to its end, also round the loop, and low flying fabric stays clear', () => {
  const runway = racingTracks.find(t => t.id === 'airport')!
  for (const side of sides) {
    for (let d = 180; d <= 640; d += 5) assert.ok(extraRoom(runway, d, side) > 25, d + '')
    for (const d of [-35, 46]) assert.equal(extraRoom(runway, d, side), 0)
  }
  assert.equal(extraRoom(runway, 94, -1), 0)
  const cod = racingTracks.find(t => t.id === 'saebol-1')!
  const sock = courseCard(cod)!.anchors.windsocks
  for (let d = sock - 20; d <= sock + 20; d++) assert.equal(extraRoom(cod, d, 1), 0)
})

test('every course has room: most of the lap a car can leave the road on one side or the other', () => {
  for (const track of racingTracks) {
    let open = 0, n = 0
    for (let s = 0; s < track.length; s += 6, n++) if (extraRoom(track, s, -1) >= 10 || extraRoom(track, s, 1) >= 10) open++
    assert.ok(open / n > .5, track.id + ' ' + (open / n).toFixed(2))
  }
})

// Exercise the actual rendered triangles in the optional circuit sweep.
// Offset stations from the generator's integral metre samples.
if (process.env.SANDUR_RACE_SWEEP === '1') {
  const { sweepTracks } = await import('./course-harness')
  for (const track of sweepTracks(racingTracks)) test(track.id + ' has dry, graded verges clear of bridges, pads and other roads', () => {
    const terrain = terrainFor(withOpenSides(track, false))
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
          assert.ok(Math.hypot(gx, gz) < .5)
        }
      }
    }
  })
}
