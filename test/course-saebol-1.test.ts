// The per-track test of the Sæból 1 lane (decision 7.5 in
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
const { v5 } = await import('../src/course-saebol-1')
const { costumes } = await import('../src/course-saebol-1-art')
const { cardRows } = await import('../src/race-rows')
const { courseTrack } = await import('../src/course-rules')
const { cardForks } = await import('../src/race-stunts')
const { validatePiece } = await import('../src/set-piece')

courseSuite('saebol-1', { allowPending: v5.pending.length > 0 })

test('saebol-1 v5 declares pending exactly the pieces the kinds do not build yet', () => {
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
test('saebol-1 v5 rows stay clear of every piece and ford', () => {
  const rows = cardRows(v5.rows, courseTrack(v5).length)
  const inside = rows.flatMap(row => v5.pieces.filter(p => row.distance >= p.start && row.distance <= p.start + p.span)
    .map(p => row.distance + ' m in ' + p.id))
  assert.deepEqual(inside, [])
})

test('each saebol-1 v5 fork holds one row, marked on its fast side', () => {
  const length = courseTrack(v5).length, rows = cardRows(v5.rows, length)
  for (const fork of cardForks(v5, length)) {
    const held = rows.filter(row => row.distance >= fork.start && row.distance <= fork.end)
    assert.deepEqual(held.map(row => row.line), [fork.fastSide > 0 ? 'right' : 'left'], 'the fork at ' + fork.start + ' m')
  }
})

// The gulls watch an uninterrupted run from 30 m before their line
// (src/farm-gulls.ts); as on today's lap, a centre strip opens that run.
test('a saebol-1 v5 centre strip opens the run to the gulls line', () => {
  const rows = cardRows(v5.rows, courseTrack(v5).length)
  assert.deepEqual(rows.filter(row => row.distance === v5.anchors['gulls.line'] - 31).map(row => row.line), ['centre'])
})

test('every costume a saebol-1 v5 piece names is declared in its art file', () => {
  const named = v5.pieces.flatMap(p => p.costume ? [p.costume] : [])
  assert.deepEqual(named.filter(c => !(costumes as readonly string[]).includes(c)), [])
})

export {}
