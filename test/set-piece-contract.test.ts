import assert from 'node:assert/strict'
import test from 'node:test'
import { courseCard, type CourseCard } from '../src/course-cards'
import { circuitCards, courseGenerations } from '../src/family-circuits'
import { popKit } from '../src/piece-pop'
import { pieceCarry } from '../src/race'
import { isAirborne, minJumpSpeed } from '../src/race-jumps'
import { inRaceLoop, loopCarry } from '../src/race-loops'
import { posePieceAt } from '../src/set-piece-director'
import { makePiecePose, pieceKinds, validatePiece, type KindId, type PiecePose, type PieceSpec } from '../src/set-piece'
import { makeJumpPose, stuntFrame } from '../src/stunt-pose'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Track, TrackFrame } from '../src/types'

const cards = racingTracks.map(track => ({track, pieces: courseCard(track)!.pieces}))
// Every raced piece, then each kind's own samples on the circuit they name.
const raced = new Map(racingTracks.map(track => [track.id, track]))
const cases = [
  ...cards.flatMap(({track, pieces}) => pieces.map(spec => ({track, spec}))),
  ...Object.values(pieceKinds).flatMap(kind => (kind.samples ?? []).map(({track, spec}) => {
    assert.equal(spec.kind, kind.id, spec.id)
    assert.ok(raced.has(track), spec.id + ' names no raced circuit')
    return {track: raced.get(track)!, spec}
  })),
]
const read = (f: TrackFrame, p: PiecePose) => [
  f.position.x, f.position.y, f.position.z, f.forward.x, f.forward.y, f.forward.z,
  f.right.x, f.right.y, f.right.z, f.curvature, p.lift, p.pitch, p.airborne, p.compression,
]
function pose(track: Track, spec: PieceSpec, station: number, lateral: number, speed: number, lap: number) {
  const frame = track.at(station, makeTrackFrame()), out = makePiecePose()
  const hit = pieceKinds[spec.kind].pose!(track, spec, station, lateral, speed, lap, frame, out)
  return [hit, ...read(frame, out)]
}
const posed = (kind: KindId) => !!pieceKinds[kind].pose

test('today\'s jump and loop poses are bit-identical through the registry', () => {
  let inside = 0
  for (const {track, pieces} of cards) for (const lap of [0, 1]) for (const spec of pieces) {
    for (let d = spec.start - 3; d < spec.start + spec.span + 3; d += .29) {
      const distance = lap * track.length + d
      for (const [lateral, speed] of [[0, 31], [-3.5, 18], [6.2, 44]]) {
        const a = track.at(distance, makeTrackFrame()), b = track.at(distance, makeTrackFrame())
        const was = makeJumpPose(), now = makePiecePose()
        const hit = stuntFrame(track, distance, lateral, speed, a, was)
        // The very call the game makes for every car it draws, not a copy of it.
        assert.equal(!!posePieceAt(track, distance, lateral, speed, b, now), hit, track.id + ' ' + distance)
        assert.deepEqual(read(b, now), read(a, was), track.id + ' ' + distance)
        if (hit) inside++
      }
    }
  }
  assert.ok(inside > 20000)
})

test('a pose depends only on its arguments, not on call order, nor on the lap without lap-two settings', () => {
  const calls: [Track, PieceSpec, number, number, number][] = []
  for (const {track, spec} of cases.filter(({spec}) => posed(spec.kind))) {
    for (const u of [.1, .3, .5, .7, .95]) calls.push([track, spec, spec.start + u * spec.span, (u - .5) * 9, 20 + 30 * u])
  }
  assert.ok(calls.length)
  const first = calls.map(([track, spec, d, lateral, speed]) => pose(track, spec, d, lateral, speed, 0))
  const reversed = [...calls].reverse()
  const again = reversed.map(([track, spec, d, lateral, speed]) => pose(track, spec, d, lateral, speed, 0)).reverse()
  assert.deepEqual(again, first)
  assert.ok(first.every(([hit]) => hit))
  // Lap two may change what a piece shows (lap2); otherwise it poses the same.
  const later = reversed.map(([track, spec, d, lateral, speed]) => spec.lap2 ? undefined : pose(track, spec, d, lateral, speed, 1)).reverse()
  later.forEach((value, i) => { if (value) assert.deepEqual(value, first[i], calls[i][1].id) })
})

test('a pose answers only inside its own span and leaves the frame alone outside', () => {
  for (const {track, spec} of cases.filter(({spec}) => posed(spec.kind))) {
    const pieces = courseCard(track)!.pieces
    for (const d of [spec.start - .5, spec.start + spec.span + .5]) {
      const frame = track.at(d, makeTrackFrame()), before = read(frame, makePiecePose()), out = makePiecePose()
      assert.equal(pieceKinds[spec.kind].pose!(track, spec, d, 0, 30, 0, frame, out), false, spec.id)
      assert.deepEqual(read(frame, out), before, spec.id)
    }
    for (const other of pieces.filter(p => p !== spec && posed(p.kind)))
      assert.equal(pose(track, spec, other.start + other.span / 2, 0, 30, 0)[0], false, spec.id + ' at ' + other.id)
  }
})

test('carry floors stay within the span and match the race\'s own floors, joins included', () => {
  for (const kind of Object.values(pieceKinds)) {
    if (!kind.carry) continue
    const spec = {id: 'x.y', kind: kind.id, profile: '', start: 0, span: 100}
    for (let u = -.5; u <= 1.5; u += .001) {
      const floor: number = kind.carry(spec, u)
      assert.ok(floor >= 0 && floor <= Math.max(minJumpSpeed, loopCarry), kind.id + ' ' + u)
      if (u < -1e-6 || u > 1 + 1e-6) assert.equal(floor, 0, kind.id + ' ' + u)
    }
  }
  // The race reads each floor through the registry (pieceCarry), so on
  // today's cards it must match the ring and ramp tests it replaced on
  // every lap, joins included.
  const joins = [0, 1e-12, 1e-10, 5e-10, 2e-9, 1e-6].flatMap(e => [e, -e])
  for (const {track, pieces} of cards) for (const spec of pieces) {
    const kind = pieceKinds[spec.kind], end = spec.start + spec.span
    const stations = [...joins.map(e => spec.start + e), ...joins.map(e => end + e)]
    for (let d = spec.start + .001; d < end; d += .37) stations.push(d)
    for (const d of stations) {
      const floor: number = kind.carry?.(spec, (d - spec.start) / spec.span) ?? 0
      const today = inRaceLoop(track, d) ? loopCarry : isAirborne(track, d) ? minJumpSpeed : 0
      // A ford that a great leap flies over has no floor of its own; the race takes the leap's.
      if (!pieces.some(p => p !== spec && d >= p.start && d <= p.start + p.span)) assert.equal(floor, today, spec.id + ' ' + d)
      for (const lap of [0, 1, 2]) {
        const distance = lap * track.length + d
        const was = inRaceLoop(track, distance) ? loopCarry : isAirborne(track, distance) ? minJumpSpeed : 0
        assert.equal(pieceCarry(track, distance), was, spec.id + ' ' + distance)
      }
    }
  }
})

test('every kind declares a budget within the per-piece cap', () => {
  for (const [id, kind] of Object.entries(pieceKinds)) {
    assert.equal(kind.id, id)
    const {draws, triangles, programs} = kind.budget
    for (const n of [draws, triangles, programs]) assert.ok(Number.isInteger(n) && n >= 0, id)
    assert.ok(draws <= 3, id)
    if (!kind.stub) assert.ok(draws > 0 && triangles > 0, id)
  }
})

// What a piece of any generation needs before a track lane can race it.
// The lap checks belong to the course rules, which know that lap.
function unbuilt(id: string, spec: PieceSpec) {
  const kind = Object.hasOwn(pieceKinds, spec.kind) ? pieceKinds[spec.kind] : undefined
  if (!kind || kind.stub) return spec.id + ': kind ' + spec.kind
  if (spec.profile === 'pop' ? !popKit.ready : !kind.profiles.includes(spec.profile)) return spec.id + ': profile ' + spec.profile
  if (!spec.id.startsWith(id + '.') || !(spec.span > 0)) return spec.id + ': id or span'
}

// The raced generation names only built kinds. A generation that is not
// raced may name an unbuilt kind or profile only for a piece its card
// declares pending (track step a), as the course rules list it.
function undeclared(id: string, card: CourseCard): string[] {
  const raced = circuitCards[id] === card
  const pending: readonly string[] = raced ? [] : (card as {pending?: readonly string[]}).pending ?? []
  return card.pieces.flatMap(spec => {
    const problem = unbuilt(id, spec)
    return problem && !(pending.includes(spec.id) && !/id or span/.test(problem)) ? [problem] : []
  })
}

test('the validator passes every raced piece and sample, and every generation names built kinds', () => {
  for (const {track, spec} of cases) assert.deepEqual(validatePiece(track, spec), [], spec.id)
  for (const [id, file] of Object.entries(courseGenerations)) {
    assert.ok(Object.keys(file).every(key => key === 'v4' || key === 'v5'), id)
    for (const card of Object.values(file)) assert.deepEqual(undeclared(id, card), [], id)
  }
  // A card that is not raced fails on an unbuilt piece it does not declare.
  // Any kind still a stub stands in; once every kind is built there is none.
  const stub = Object.values(pieceKinds).find(kind => kind.stub)
  if (stub) {
    const loose = {...courseGenerations.brekka.v4, pieces: [{id: 'brekka.test', kind: stub.id, profile: 'wall', start: 1500, span: 90}]}
    assert.deepEqual(undeclared('brekka', loose as CourseCard), ['brekka.test: kind ' + stub.id])
    assert.deepEqual(undeclared('brekka', {...loose, pending: ['brekka.test']} as CourseCard), [])
  }
})

test('the validator rejects stub kinds, unbuilt profiles and pieces off their circuit', () => {
  const track = racingTracks[0]
  const spec = (kind: KindId, profile: string): PieceSpec => ({id: 'brekka.test', kind, profile, start: 1500, span: 90})
  for (const kind of Object.values(pieceKinds)) {
    if (kind.stub) {
      assert.match(validatePiece(track, spec(kind.id, 'wall'))[0], /not built yet/, kind.id)
      continue
    }
    // Each built profile is posed above, by a raced piece or a sample.
    assert.ok(kind.profiles.length, kind.id)
    for (const profile of kind.profiles)
      assert.ok(cases.some(c => c.spec.kind === kind.id && c.spec.profile === profile), kind.id + ' ' + profile + ' has no piece or sample')
    assert.match(validatePiece(track, spec(kind.id, 'unbuilt'))[0], /unbuilt profile is not built yet/, kind.id)
  }
  if (!popKit.ready) assert.match(validatePiece(track, spec('air', 'pop'))[0], /pop kit is not built yet/)
  assert.match(validatePiece(track, {...spec('air', 'ramp'), kind: 'helix' as KindId})[0], /unknown kind/)
  assert.ok(validatePiece(track, {...spec('air', 'ramp'), span: 0}).length)
  assert.ok(validatePiece(track, {...spec('air', 'ramp'), start: track.length - 10}).length)
  assert.ok(validatePiece(track, {...spec('air', 'ramp'), id: 'astun.test'}).length)
})
