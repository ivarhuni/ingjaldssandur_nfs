// The per-track test of the Brekka lane (decision 7.5 in
// .studio/t3/tracks/decision.md), from test/course-track-template.ts. G3
// holds lap one to the long-layout table (decision 1.1): the polygon is
// Fable's as drawn. Pending pieces are allowed while the card's pending
// list is not empty (step a); emptying it makes every check strict (step b).
//
// The switch races the v5 card in this test's own process. It must be set
// before the game loads, so the game is imported after it.
import assert from 'node:assert/strict'
import test from 'node:test'
process.env.SANDUR_COURSES = '5'
const { courseSuite } = await import('./course-harness')
const { v5 } = await import('../src/course-brekka')
const { costumes } = await import('../src/course-brekka-art')
const { cardRows, firstRaceRow } = await import('../src/race-rows')
const { courseTrack } = await import('../src/course-rules')
const { cardForks } = await import('../src/race-stunts')
const { validatePiece } = await import('../src/set-piece')

courseSuite('brekka', { allowPending: v5.pending.length > 0 })

test('brekka v5 declares pending exactly the pieces the kinds do not build yet', () => {
  const track = courseTrack(v5)
  const unbuilt = (id: string) => {
    const spec = v5.pieces.find(p => p.id === id)
    return !!spec && validatePiece(track, spec).some(message => /not built yet/.test(message))
  }
  assert.deepEqual(v5.pending.filter(id => !v5.pieces.some(p => p.id === id)), [], 'pending names no piece')
  assert.deepEqual(v5.pending.filter(id => !unbuilt(id)), [], 'pending names a built piece')
  assert.deepEqual(v5.pieces.map(p => p.id).filter(id => unbuilt(id) && !v5.pending.includes(id)), [], 'an unbuilt piece is not declared')
})

// What the card's rows promise: none inside a piece or ford, and one in
// each fork island, on its fast side, so the fork's strip marks that side.
test('brekka v5 rows stay clear of every piece and ford', () => {
  const rows = cardRows(v5.rows, courseTrack(v5).length)
  const inside = rows.flatMap(row => v5.pieces.filter(p => row.distance >= p.start && row.distance <= p.start + p.span)
    .map(p => row.distance + ' m in ' + p.id))
  assert.deepEqual(inside, [])
})

test('each brekka v5 fork holds one row, marked on its fast side', () => {
  const length = courseTrack(v5).length, rows = cardRows(v5.rows, length)
  for (const fork of cardForks(v5, length)) {
    const held = rows.filter(row => row.distance >= fork.start && row.distance <= fork.end)
    assert.deepEqual(held.map(row => row.line), [fork.fastSide > 0 ? 'right' : 'left'], 'the fork at ' + fork.start + ' m')
  }
})

test('every costume a brekka v5 piece names is declared in its art file', () => {
  const named = v5.pieces.flatMap(p => p.costume ? [p.costume] : [])
  assert.deepEqual(named.filter(c => !(costumes as readonly string[]).includes(c)), [])
})

// RaceItems finds a row by an even pitch from the first race row
// (src/race-items.ts), with the pitch set by the second row. A row within
// half a pitch less the 24 m magnet reach of its mark is collected all the
// way through that reach. Only the row after the double loop is off its
// mark: no station near the mark is clear of the loop.
test('brekka v5 item rows stay within the reach of the items pitch', () => {
  const rows = cardRows(v5.rows, courseTrack(v5).length)
  const pitch = rows[1].distance - firstRaceRow
  const off = rows.flatMap((row, k) => Math.abs(row.distance - firstRaceRow - k * pitch) > pitch / 2 - 24 ? [row.distance] : [])
  assert.deepEqual(off, [1730])
})

export {}
