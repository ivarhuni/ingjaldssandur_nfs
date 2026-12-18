// The long cards hold air profiles besides today's ramp. The race carries
// every piece by its own kind, and the ramp adapters answer for the ramp's
// arc alone, a big jump scaled to its apex. The switch races the v5 cards
// in this test's own process, so the game is imported after it.
import assert from 'node:assert/strict'
import test from 'node:test'
process.env.SANDUR_COURSES = '5'
const { courseCard } = await import('../src/course-cards')
const { courseGenerations } = await import('../src/family-circuits')
const { airLift } = await import('../src/piece-air')
const { pieceCarry } = await import('../src/race')
const { makeJumpPose, rampArcs, sampleJump } = await import('../src/race-jumps')
const { silkJump } = await import('../src/flight-prizes')
const { pieceKinds } = await import('../src/set-piece')
const { racingTracks } = await import('../src/tracks')

const long = racingTracks.filter(track => courseCard(track) === courseGenerations[track.id].v5)

test('a long card races', () => {
  assert.ok(long.length > 0)
})

test('every piece carries by its own kind on every lap', () => {
  for (const track of long) for (const spec of courseCard(track)!.pieces) {
    const carry = pieceKinds[spec.kind].carry
    for (let u = .005; u < 1; u += .01) for (const lap of [0, 1]) {
      const d = spec.start + u * spec.span
      assert.equal(pieceCarry(track, lap * track.length + d), carry?.(spec, (d - spec.start) / spec.span) ?? 0, spec.id + ' ' + u)
    }
  }
})

test('the ramp adapters follow ramps and big jumps at their own size, and nothing else', () => {
  for (const track of long) {
    const air = courseCard(track)!.pieces.filter(p => p.kind === 'air')
    const arcs = air.filter(p => p.profile === 'ramp' || p.profile === 'big')
    assert.deepEqual(rampArcs(track).map(a => a.start), arcs.map(p => p.start), track.id)
    const pose = makeJumpPose()
    for (const spec of air) for (let u = .01; u < 1; u += .02) {
      const hit = sampleJump(track, spec.start + u * spec.span, 30, pose)
      assert.equal(hit, arcs.includes(spec), spec.id)
      if (hit) assert.ok(Math.abs(pose.lift - airLift(track, spec, 0, u)) < 1e-6, spec.id + ' ' + u)
    }
  }
})

test('the silk game rides its piece whatever the piece\'s air profile', () => {
  for (const track of long) {
    const card = courseCard(track)!, spec = card.pieces.find(p => p.id === card.silk)!
    const silk = silkJump(track)
    assert.ok(silk, track.id)
    assert.deepEqual([silk.start, silk.end, silk.piece], [spec.start, spec.start + spec.span, spec], track.id)
  }
})
