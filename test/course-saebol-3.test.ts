// The per-track test of the Sæból 3 lane (decision 7.5 in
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
const { v5 } = await import('../src/course-saebol-3')
const { costumes } = await import('../src/course-saebol-3-art')
const { cardRows } = await import('../src/race-rows')
const { courseTrack } = await import('../src/course-rules')
const { cardForks } = await import('../src/race-stunts')
const { validatePiece } = await import('../src/set-piece')
const { deckEdge } = await import('../src/piece-air')
const { bankCues } = await import('../src/piece-bank')
const { heldAccelerator } = await import('./course-harness')
const { cars, makeTune } = await import('../src/cars')
const { Race } = await import('../src/race')
const { racingTracks } = await import('../src/tracks')

courseSuite('saebol-3', { allowPending: v5.pending.length > 0 })

test('saebol-3 v5 declares pending exactly the pieces the kinds do not build yet', () => {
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
test('saebol-3 v5 rows stay clear of every piece and ford', () => {
  const rows = cardRows(v5.rows, courseTrack(v5).length)
  const inside = rows.flatMap(row => v5.pieces.filter(p => row.distance >= p.start && row.distance <= p.start + p.span)
    .map(p => row.distance + ' m in ' + p.id))
  assert.deepEqual(inside, [])
})

test('each saebol-3 v5 fork holds one row, marked on its fast side', () => {
  const length = courseTrack(v5).length, rows = cardRows(v5.rows, length)
  for (const fork of cardForks(v5, length)) {
    const held = rows.filter(row => row.distance >= fork.start && row.distance <= fork.end)
    assert.deepEqual(held.map(row => row.line), [fork.fastSide > 0 ? 'right' : 'left'], 'the fork at ' + fork.start + ' m')
  }
})

// The farm parade keeps today's shape on the long lap: the tractor in the
// meadow turn, then the first split strip, then the puppet wagon facing the
// road behind it, standing where the ford that closes the show begins.
test('the saebol-3 v5 parade plays from the first split strip to the wagon ford', () => {
  const rows = cardRows(v5.rows, courseTrack(v5).length)
  const strip = rows.find(row => row.line === 'split')!
  const ford = v5.pieces.find(p => p.id === v5.links?.['parade.ford'])!
  const {'parade.meadow': meadow, 'parade.view': view, 'parade.wagon': wagon} = v5.anchors
  assert.equal(ford.kind, 'ford')
  assert.ok(meadow < strip.distance && strip.distance <= view && view < wagon,
    'meadow ' + meadow + ' m, strip ' + strip.distance + ' m, view ' + view + ' m, wagon ' + wagon + ' m')
  assert.equal(wagon, ford.start - 1)
})

// The convoy's drivers ride the decks: the quiet zone covers the tractor
// train's span on its ramp-lane side.
test('the saebol-3 v5 tractor drivers are a quiet zone over the decks', () => {
  const train = v5.pieces.find(p => p.id === 'saebol-3.tractor-train')!
  const zone = v5.quiet.find(q => q.name === 'Tractor drivers')!
  const {side, lane} = deckEdge(train.params)
  assert.ok(zone.start <= train.start && zone.end >= train.start + train.span, zone.start + '-' + zone.end + ' m')
  assert.ok(zone.lateral * side >= lane, 'lateral ' + zone.lateral + ' m')
})

// The signature is for the held accelerator: the Rookie race's assisted
// line, as G3 drives it, stays in the ramp lane over the whole convoy.
test('a held accelerator rides the saebol-3 v5 tractor train decks', () => {
  const track = racingTracks.find(t => t.id === 'saebol-3')!
  const train = v5.pieces.find(p => p.id === 'saebol-3.tractor-train')!
  const {side, lane} = deckEdge(train.params)
  const race = new Race({ ...track, laps: 2 }, cars[0], makeTune(cars[0]), false, 'rookie', 0, true)
  race.items.step = () => {}
  const off: string[] = []
  for (let tick = 0; tick < 120 * 200 && race.player.distance <= train.start + train.span; tick++) {
    race.step(1 / 120, heldAccelerator)
    const {distance, lateral} = race.player
    if (distance >= train.start && lateral * side < lane && off.length < 5) off.push(Math.round(distance) + ' m at ' + lateral.toFixed(2) + ' m')
  }
  assert.ok(race.player.distance > train.start + train.span, 'the player reached ' + Math.round(race.player.distance) + ' m')
  assert.deepEqual(off, [])
})

// A slalom weaves: the berm leans on the outside of each bend
// (src/piece-bank.ts), so its station must bend both ways, or the piece is
// one banked bend.
test('the saebol-3 v5 post slalom leans both ways', () => {
  const slalom = v5.pieces.find(p => p.id === 'saebol-3.post-slalom')!
  const leans = bankCues(courseTrack(v5), slalom).map(cue => cue.name)
  assert.ok(leans.includes('berm-left') && leans.includes('berm-right'), slalom.start + ' m: ' + leans.join(', '))
})

test('every costume a saebol-3 v5 piece names is declared in its art file', () => {
  const named = v5.pieces.flatMap(p => p.costume ? [p.costume] : [])
  assert.deepEqual(named.filter(c => !(costumes as readonly string[]).includes(c)), [])
})

export {}
