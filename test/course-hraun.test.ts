// The per-track test of the Hraun lane (decision 7.5 in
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
const { v5 } = await import('../src/course-hraun')
const { costumes } = await import('../src/course-hraun-art')
const { cardRows } = await import('../src/race-rows')
const { courseTrack } = await import('../src/course-rules')
const { cardForks } = await import('../src/race-stunts')
const { validatePiece } = await import('../src/set-piece')

courseSuite('hraun', { allowPending: v5.pending.length > 0 })

test('hraun v5 declares pending exactly the pieces the kinds do not build yet', () => {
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
test('hraun v5 rows stay clear of every piece and ford', () => {
  const rows = cardRows(v5.rows, courseTrack(v5).length)
  const inside = rows.flatMap(row => v5.pieces.filter(p => row.distance >= p.start && row.distance <= p.start + p.span)
    .map(p => row.distance + ' m in ' + p.id))
  assert.deepEqual(inside, [])
})

test('each hraun v5 fork holds one row, marked on its fast side', () => {
  const length = courseTrack(v5).length, rows = cardRows(v5.rows, length)
  for (const fork of cardForks(v5, length)) {
    const held = rows.filter(row => row.distance >= fork.start && row.distance <= fork.end)
    assert.deepEqual(held.map(row => row.line), [fork.fastSide > 0 ? 'right' : 'left'], 'the fork at ' + fork.start + ' m')
  }
})

// The mitten keeps today's shape on the long lap: the first strip launches
// it before the straw greeter, and it is caught where the first ford begins.
test('the hraun v5 mitten flies from the first strip to the first ford', () => {
  const rows = cardRows(v5.rows, courseTrack(v5).length)
  const strip = rows.find(row => row.line !== 'cogs')!
  const ford = v5.pieces.filter(p => p.kind === 'ford').sort((a, b) => a.start - b.start)[0]
  const {'mitten.farmer': farmer, 'mitten.catch': caught, 'mitten.drop': drop} = v5.anchors
  assert.ok(strip.distance < farmer && farmer < caught, 'strip ' + strip.distance + ' m, greeter ' + farmer + ' m, catch ' + caught + ' m')
  assert.equal(caught, ford.start)
  assert.ok(drop > ford.start + ford.span, 'the mitten is gone after the ford')
})

test('every costume a hraun v5 piece names is declared in its art file', () => {
  const named = v5.pieces.flatMap(p => p.costume ? [p.costume] : [])
  assert.deepEqual(named.filter(c => !(costumes as readonly string[]).includes(c)), [])
})

export {}
