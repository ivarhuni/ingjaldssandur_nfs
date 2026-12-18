// The per-track test of the Flugvöllur lane (decision 7.5 in
// .studio/t3/tracks/decision.md), from test/course-track-template.ts. G3
// holds lap one to the long-layout table (decision 1.1): the polygon is
// Fable's as drawn. Pending pieces are allowed while the card's pending
// list is not empty (step a); emptying it makes every check strict (step b).
//
// The switch races the v5 card in this test's own process. It must be set
// before the game loads, so the game is imported after it.
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
process.env.SANDUR_COURSES = '5'
const { courseSuite } = await import('./course-harness')
const { v5 } = await import('../src/course-airport')
const { costumes } = await import('../src/course-airport-art')
const { cardRows } = await import('../src/race-rows')
const { courseTrack } = await import('../src/course-rules')
const { cardForks } = await import('../src/race-stunts')
const { validatePiece } = await import('../src/set-piece')
const { airLift } = await import('../src/piece-air')
const { pieceKinds } = await import('../src/set-piece')
const { parcels } = await import('../src/farm-parcels')
const { flightPrizes } = await import('../src/flight-prizes')

courseSuite('airport', { allowPending: v5.pending.length > 0 })

test('airport v5 declares pending exactly the pieces the kinds do not build yet', () => {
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
test('airport v5 rows stay clear of every piece and ford', () => {
  const rows = cardRows(v5.rows, courseTrack(v5).length)
  const inside = rows.flatMap(row => v5.pieces.filter(p => row.distance >= p.start && row.distance <= p.start + p.span)
    .map(p => row.distance + ' m in ' + p.id))
  assert.deepEqual(inside, [])
})

test('each airport v5 fork holds one row, marked on its fast side', () => {
  const length = courseTrack(v5).length, rows = cardRows(v5.rows, length)
  for (const fork of cardForks(v5, length)) {
    const held = rows.filter(row => row.distance >= fork.start && row.distance <= fork.end)
    assert.deepEqual(held.map(row => row.line), [fork.fastSide > 0 ? 'right' : 'left'], 'the fork at ' + fork.start + ' m')
  }
})

test('every costume an airport v5 piece names is declared in its art file', () => {
  const named = v5.pieces.flatMap(p => p.costume ? [p.costume] : [])
  assert.deepEqual(named.filter(c => !(costumes as readonly string[]).includes(c)), [])
})

// The buildings exemption holds only where the car is in the air, 11-20 m
// up. Lift is all this checks: the art the glider stands there is the next
// test's.
test('the airport v5 buildings exemption lies where the glider is airborne', () => {
  const track = courseTrack(v5)
  for (const e of v5.exemptions ?? []) {
    const spec = v5.pieces.find(p => p.id === e.piece)!
    for (const lap of [0, 1]) for (let s = e.start; s <= e.end; s++) {
      const lift = airLift(track, spec, lap, (s - spec.start) / spec.span)
      assert.ok(lift > 8, e.piece + ' is ' + lift.toFixed(1) + ' m up at ' + s + ' m on lap ' + (lap + 1))
    }
  }
})

// What the glider draws within 100 m of a mapped building (rule 15's
// limit). Rule 15 samples the road, so its exemption cannot see the art;
// this test builds it. The card's bare stretch keeps every hoop and mast
// of the glide out of it, so nothing is listed.
const standingNearBuildings: readonly { what: string, at: number }[] = []

test('the airport v5 glider stands only the listed structures within 100 m of a building', () => {
  const track = courseTrack(v5), spec = v5.pieces.find(p => p.id === 'airport.glider')!
  const buildings = parcels.map(([kind, lat, lon, bearing, width, depth, , dx = 0, dz = 0]) => {
    const angle = (180 - bearing) * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle)
    return { kind, x: (lon - track.lon) * 45400 + c * dx + s * dz, z: (track.lat - lat) * 111500 - s * dx + c * dz, width, depth, c, s }
  })
  const gap = (x: number, z: number) => Math.min(...buildings.map(b => {
    const dx = x - b.x, dz = z - b.z
    return Math.hypot(Math.max(0, Math.abs(dx * b.c - dz * b.s) - b.width / 2), Math.max(0, Math.abs(dx * b.s + dz * b.c) - b.depth / 2))
  }))
  const road: { s: number, x: number, z: number }[] = []
  for (let s = spec.start - 30; s <= spec.start + spec.span + 30; s++) { const p = track.at(s).position; road.push({ s, x: p.x, z: p.z }) }
  const station = (x: number, z: number) => road.reduce((a, b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a).s
  const art = pieceKinds.air.build(track, [spec], { light: 'day', winter: false, prizes: 'all' })
  art.root.updateMatrixWorld(true)
  const found = new Set<string>(), stray: number[] = [], v = new T.Vector3()
  art.root.traverse(node => {
    const mesh = node as T.Mesh, position = mesh.geometry?.attributes?.position
    if (!(mesh.isMesh || (node as T.InstancedMesh).isInstancedMesh) || !position) return
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      if (gap(v.x, v.z) >= 100) continue
      const s = station(v.x, v.z), named = standingNearBuildings.find(n => Math.abs(n.at - s) <= 8)
      if (named) found.add(named.what)
      else stray.push(s)
    }
  })
  assert.deepEqual([...new Set(stray)].sort((a, b) => a - b), [], 'unlisted art within 100 m of a building at these stations')
  assert.deepEqual([...found].sort(), standingNearBuildings.map(n => n.what).sort(), 'the list names only what stands there')
})

// The badge hangs where the player flies: the five paper planes over the
// paper-plane jump's arc, not on the parachute.
test('the airport v5 badge planes hang inside the paper-plane jump', () => {
  const jump = v5.pieces.find(p => p.id === 'airport.paper-plane-jump')!
  const prizes = flightPrizes(courseTrack(v5))
  assert.equal(prizes.length, 5)
  assert.deepEqual(prizes.filter(p => p.motif !== 'plane' || p.distance < jump.start || p.distance > jump.start + jump.span).map(p => p.distance), [])
})

export {}
