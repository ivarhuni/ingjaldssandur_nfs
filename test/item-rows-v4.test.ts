// Today's cards space their rows on one even pitch from the first row. On
// them the lookups by station name the very rows the pitch named, so the
// released race collects, aims and hides exactly as before.
import assert from 'node:assert/strict'
import test from 'node:test'
delete process.env.SANDUR_COURSES
delete process.env.SANDUR_LAPS
const { courseCard } = await import('../src/course-cards')
const { courseGenerations } = await import('../src/family-circuits')
const { firstRaceRow, nearestRow, raceRows, rowAfter } = await import('../src/race-rows')
const { racingTracks } = await import('../src/tracks')

const magnetRange = 24

test('on every v4 card the rows by station are the rows by pitch', () => {
  assert.equal(racingTracks.length, 11)
  for (const track of racingTracks) {
    assert.equal(courseCard(track), courseGenerations[track.id].v4, track.id)
    const rows = raceRows(track), pitch = rows[1].distance - firstRaceRow
    for (const row of rows) for (let x = -magnetRange; x <= magnetRange; x += .25) {
      const at = row.distance + x
      assert.equal(rows[nearestRow(rows, at)], rows[Math.round((at - firstRaceRow) / pitch)], track.id + ' ' + at)
    }
    for (let at = 0; at < track.length; at += .5)
      assert.equal(rows[rowAfter(rows, at)], rows[Math.ceil((at - firstRaceRow) / pitch)], track.id + ' ' + at)
  }
})
