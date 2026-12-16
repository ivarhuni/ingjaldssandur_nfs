import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { Cup, cupLaps, defaultCup } from '../src/cup'
import { cupRouteIndex, cupRoutes } from '../src/cup-routes'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

test('eight named Cups share the circuits evenly without repeating one in adjacent Cups', () => {
  assert.equal(cupRoutes.length, 8)
  assert.deepEqual(cupRoutes[0].tracks, defaultCup())
  for (const key of ['id', 'is', 'en'] as const) {
    const labels = cupRoutes.map(route => route[key].trim())
    assert.ok(labels.every(Boolean))
    assert.equal(new Set(labels).size, cupRoutes.length)
  }
  for (const [i, { id, tracks }] of cupRoutes.entries()) {
    assert.equal(tracks.length, 3, id)
    assert.equal(new Set(tracks).size, 3, id)
    const next = cupRoutes[(i + 1) % cupRoutes.length]
    for (const track of tracks) {
      assert.ok(racingTracks.includes(track), id)
      assert.ok(!next.tracks.includes(track), id)
    }
  }
  for (const track of racingTracks) {
    const uses = cupRoutes.filter(route => route.tracks.includes(track)).length
    assert.ok(uses === 2 || uses === 3, track.id)
  }
})

// Use the same sustained turn as the course picker, before rounding to three
// difficulty bands. Horizontal headings leave crests and dips out of the angle.
function tightestTurn(track: Track) {
  let peak = 0
  for (let d = 0; d < track.length; d++) {
    const a = track.at(d - 10).forward, b = track.at(d + 10).forward
    const turn = Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)
    peak = Math.max(peak, Math.abs(turn))
  }
  return peak
}

test('combined corner demand rises strictly and the sum of circuit ratings never drops', () => {
  const turns = new Map(racingTracks.map(track => [track, tightestTurn(track)]))
  let previousTurn = 0, previousRating = 0
  for (const { id, tracks } of cupRoutes) {
    const turn = tracks.reduce((sum, track) => sum + turns.get(track)!, 0)
    const rating = tracks.reduce((sum, track) => sum + track.difficulty, 0)
    assert.ok(turn > previousTurn, id)
    assert.ok(rating >= previousRating, id)
    previousTurn = turn
    previousRating = rating
  }
})

test('a preset is identified by all three circuit IDs in order', () => {
  for (const [i, { tracks }] of cupRoutes.entries()) {
    assert.equal(cupRouteIndex(tracks.map(t => ({ ...t }))), i)
    const [a, b, c] = tracks
    assert.equal(cupRouteIndex([a, b]), -1)
    assert.equal(cupRouteIndex([a, b, c, a]), -1)
    assert.equal(cupRouteIndex([b, a, c]), -1)
    assert.equal(cupRouteIndex([a, c, b]), -1)
  }
})

for (const split of [false, true]) {
  test(`each ${split ? 'split' : 'solo'} Cup keeps its route and grid through two checkpoints and the final`, () => {
    const second = split ? cars[1] : undefined
    for (const [i, { tracks }] of cupRoutes.entries()) {
      let cup = new Cup(cars[0], tracks, 'club', false, second)
      const grid = [cup.player, ...cup.rivals]
      for (const circuit of tracks) {
        assert.equal(cupRouteIndex(cup.route), i)
        assert.equal(cup.track, circuit)
        assert.equal(cup.secondCar, second)
        assert.deepEqual([cup.player, ...cup.rivals], grid)
        const track = cup.raceTrack
        assert.equal(track.laps, cupLaps)
        const racers = grid.map((car, seat) => ({
          car, distance:track.length * track.laps, finished:200 + seat,
        }))
        const standings = cup.record({ track, player:racers[0], racers })
        assert.equal(standings[0].finishes.length, cup.round)
        const save = cup.checkpoint()
        if (cup.round < tracks.length) {
          assert.ok(save)
          const resumed = Cup.restore(save, 'rookie', split)
          assert.ok(resumed)
          assert.equal(resumed.level, 'club')
          assert.deepEqual(resumed.standings, standings)
          cup = resumed
        } else {
          assert.equal(save, null)
          assert.equal(cup.winner, cars[0])
        }
      }
    }
  })
}
