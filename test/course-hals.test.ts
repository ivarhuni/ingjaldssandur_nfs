// The per-track test of the Háls lane (decision 7.5 in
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
const { v5 } = await import('../src/course-hals')
const { costumes } = await import('../src/course-hals-art')
const { cardRows } = await import('../src/race-rows')
const { courseTrack, limitsFor } = await import('../src/course-rules')
const { tracks } = await import('../src/tracks')
const { cardForks } = await import('../src/race-stunts')
const { validatePiece } = await import('../src/set-piece')
const { Race } = await import('../src/race')
const { cars, makeTune } = await import('../src/cars')

courseSuite('hals', { allowPending: v5.pending.length > 0 })

test('hals v5 declares pending exactly the pieces the kinds do not build yet', () => {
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
test('hals v5 rows stay clear of every piece and ford', () => {
  const rows = cardRows(v5.rows, courseTrack(v5).length)
  const inside = rows.flatMap(row => v5.pieces.filter(p => row.distance >= p.start && row.distance <= p.start + p.span)
    .map(p => row.distance + ' m in ' + p.id))
  assert.deepEqual(inside, [])
})

test('each hals v5 fork holds one row, marked on its fast side', () => {
  const length = courseTrack(v5).length, rows = cardRows(v5.rows, length)
  for (const fork of cardForks(v5, length)) {
    const held = rows.filter(row => row.distance >= fork.start && row.distance <= fork.end)
    assert.deepEqual(held.map(row => row.line), [fork.fastSide > 0 ? 'right' : 'left'], 'the fork at ' + fork.start + ' m')
  }
})

// Decision 2.1: nothing stands within 150 m of the 624 bridge. Rule 16
// measures pieces and fords only, so this holds the fork islands and the
// item rows to the same distance, from the bridge point the rule uses
// (src/course-rules.ts, bridge624).
test('no hals v5 fork or row stands within 150 m of the 624 bridge', () => {
  const track = courseTrack(v5), brekka = tracks[0]
  const bridge = { x: (brekka.lon - track.lon) * 45400 + 19.5, z: (track.lat - brekka.lat) * 111500 + 241.5 }
  const gap = (s: number) => {
    const { position: p } = track.at(s)
    return Math.hypot(p.x - bridge.x, p.z - bridge.z)
  }
  const limit = limitsFor('hals', 5).bridge
  const near: string[] = []
  for (const fork of cardForks(v5, track.length)) {
    let least = Infinity
    for (let s = fork.start; s <= fork.end; s += 2) least = Math.min(least, gap(s))
    if (least < limit) near.push('the fork at ' + fork.start + ' m is ' + Math.round(least) + ' m away')
  }
  for (const row of cardRows(v5.rows, track.length)) {
    if (gap(row.distance) < limit) near.push('the row at ' + row.distance + ' m is ' + Math.round(gap(row.distance)) + ' m away')
  }
  assert.deepEqual(near, [])
})

// Beyond the authored line: the row the race generates in each fork island
// lays a boost pad on the fast side. A pad needs 120 m clear of bends under
// 48 m after its row (src/race-items.ts); the last fork's row once stood
// where that scan met the 44 m summit bend, and got crates instead.
test('every hals v5 fork row lays its boost pad on the fast side, in a full race and a timed turn', () => {
  const track = courseTrack(v5), rows = cardRows(v5.rows, track.length)
  for (const turn of [0, 1] as const) {
    const race = new Race(track, cars[0], makeTune(cars[0]), false, 'club', turn)
    for (const fork of cardForks(v5, track.length)) {
      const row = rows.find(r => r.distance >= fork.start && r.distance <= fork.end)!
      const pads = race.items.gates.filter(g => g.kind === 'pad' && g.distance === row.distance)
      assert.deepEqual(pads.map(p => Math.sign(p.lateral)), [fork.fastSide], 'turn ' + turn + ': the fork at ' + fork.start + ' m, row ' + row.distance + ' m')
    }
  }
})

test('every costume a hals v5 piece names is declared in its art file', () => {
  const named = v5.pieces.flatMap(p => p.costume ? [p.costume] : [])
  assert.deepEqual(named.filter(c => !(costumes as readonly string[]).includes(c)), [])
})

export {}
