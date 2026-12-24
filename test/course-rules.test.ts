import assert from 'node:assert/strict'
import test from 'node:test'
import { courseCard, courseQuietZones, type CourseCard, type EvenRows } from '../src/course-cards'
import { checkCourse, courseLimits, courseTrack, formatCourseReport, limitsFor, newPrograms, type CheckOptions, type CourseLimits, type RuleId } from '../src/course-rules'
import { courseGenerations } from '../src/family-circuits'
import { pieceKinds, type KindId, type PieceKind, type PieceProp, type PieceSpec } from '../src/set-piece'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

// Every clause of every rule has a fixture that fails it and is matched on
// that clause's own message, so a clause cannot be dropped silently.

const v4Cards = Object.values(courseGenerations).map(file => file.v4)
const raced = courseGenerations.brekka.v4
// The fixtures bend the lap as it is without its great place.
const brekka: CourseCard = {...raced, pieces: raced.pieces.filter(p => p.id !== 'brekka.cod')}
const rows = brekka.rows as EvenRows
const v4 = (card: CourseCard, options: CheckOptions = {}) => checkCourse(card, {generation: 4, ...options})
const errors = (card: CourseCard, rule: RuleId, options: CheckOptions = {}) =>
  v4(card, options).rules.find(r => r.rule === rule)!.errors
const withPieces = (pieces: readonly PieceSpec[], card = brekka): CourseCard => ({...card, pieces})
const adding = (...extra: PieceSpec[]) => withPieces([...brekka.pieces, ...extra])
const moved = (id: string, change: Partial<PieceSpec>, card = brekka) =>
  withPieces(card.pieces.map(p => p.id === id ? {...p, ...change} : p), card)
const shifted = (dx: number, dz: number): CourseCard => ({...brekka, plan: brekka.plan.map(([x, z]) => [x + dx, z + dz] as const)})
const limits = (change: Partial<CourseLimits>, id = 'brekka'): CheckOptions => ({limits: {...limitsFor(id, 4), ...change}})
const spec = (id: string, kind: KindId, profile: string, start: number, span: number, more: Partial<PieceSpec> = {}): PieceSpec =>
  ({id: 'brekka.' + id, kind, profile, start, span, ...more})

// The fixture fails the rule with a message matching the clause; the base
// card passes the rule.
function fails(rule: RuleId, card: CourseCard, message: RegExp, options: CheckOptions = {}, base = brekka) {
  assert.deepEqual(errors(base, rule), [], 'the base card passes rule ' + rule)
  const found = errors(card, rule, options)
  assert.ok(found.some(e => message.test(e)), 'rule ' + rule + ' reports ' + message + ', got ' + JSON.stringify(found))
}
function passes(rule: RuleId, card: CourseCard, options: CheckOptions = {}) {
  assert.deepEqual(errors(card, rule, options), [], 'rule ' + rule)
}

// Swap a kind for a test double while a fixture runs.
function withKind<T>(id: KindId, kind: Partial<PieceKind>, body: () => T): T {
  const table = pieceKinds as Record<KindId, PieceKind>
  const saved = table[id]
  table[id] = {...saved, stub: false, validate: () => [], budget: {draws: 1, triangles: 10, programs: 0}, ...kind}
  try { return body() } finally { table[id] = saved }
}
const prop = (change: Partial<PieceProp>): PieceProp => ({
  name: 'bale', role: 'pop', taped: true, cracked: true, face: 1.4, postShaped: false, lateral: [-2, 2], ...change,
})

// A station of a lap where the road bends tighter than the radius, clear of
// the lap's ends.
function bendOf(track: Track, radius: number) {
  for (let s = 400; s < track.length - 600; s++) if (Math.abs(track.at(s).curvature) > 1 / radius) return s
  throw new Error(track.id + ' has no bend tighter than ' + radius + ' m')
}
const ring = (radius: number, count = 24) => Array.from({length: count}, (_, i) => {
  const a = 2 * Math.PI * i / count
  return [radius * Math.cos(a), radius * Math.sin(a)] as const
})

test('the eleven v4 cards pass every rule with today\'s values grandfathered', () => {
  for (const card of v4Cards) for (const list of ['A', 'all'] as const) {
    // A v4 card the switch does not race cannot show its poses (rule 14).
    const raced = courseCard(courseTrack(card)) === card
    const report = v4(card, {list, allowPending: !raced})
    assert.ok(report.ok, formatCourseReport(report))
    for (const pending of report.pending) assert.match(pending, /not the raced card/)
    if (raced) assert.deepEqual(report.pending, [], card.id)
  }
})

test('the v4 cards miss the long-layout rules that grandfathering covers', () => {
  for (const card of v4Cards) {
    const report = checkCourse(card, {generation: 5, allowPending: true})
    const failed = report.rules.filter(r => r.errors.length).map(r => r.rule)
    for (const rule of [1, 9, 10] as RuleId[]) assert.ok(failed.includes(rule), card.id + ' rule ' + rule)
  }
  assert.equal(limitsFor('saebol-1', 5).forks, 3)
  assert.equal(limitsFor('alfadalur', 5).forks, 3)
  assert.deepEqual(limitsFor('brekka', 5), courseLimits)
})

test('a circuit racing its v4 card checks the raced track and exports its quiet zones', () => {
  for (const track of racingTracks) {
    const card = courseGenerations[track.id].v4
    if (courseCard(track) !== card) continue
    assert.equal(courseTrack(card), track)
    assert.deepEqual(courseQuietZones(track), card.quiet)
  }
})

test('rule 13 exports the approach marker of every carry piece', () => {
  const report = v4(raced, {allowPending: true})
  assert.deepEqual(report.markers.map(m => m.piece), ['brekka.jump-1', 'brekka.loop', 'brekka.cod', 'brekka.jump-2'])
  for (const {piece, station} of report.markers) {
    const p = raced.pieces.find(q => q.id === piece)!
    assert.ok(p.start - station >= 90 && p.start - station <= 150, piece)
  }
})

test('kinds: an unbuilt kind fails, or is pending in a track lane\'s step a', () => {
  // The bank kind stands in for any kind whose slice has not landed.
  const card = adding(spec('wall', 'bank', 'wall', 1500, 90))
  withKind('bank', {stub: true}, () => {
    fails('kinds', card, /brekka\.wall: the bank kind is not built yet/)
    const report = v4(card, {allowPending: true})
    assert.deepEqual(report.rules.find(r => r.rule === 'kinds')!.errors, [])
    assert.match(report.pending.join(), /brekka\.wall: the bank kind is not built yet/)
  })
})

test('1 length: a lap outside its multiple of the v4 lap fails', () => {
  fails(1, brekka, /1\.00× the v4 lap, outside 2-3×/, {generation: 5})
  fails(1, {...brekka, plan: brekka.plan.map(([x, z]) => [x * 1.05, z * 1.05] as const)}, /× the v4 lap/)
})

test('2 shape: each clause of the shape fails on its own', () => {
  fails(2, brekka, /^radius at/, limits({radius: 300}))
  fails(2, brekka, /^grade at/, limits({grade: .02}))
  fails(2, brekka, /^terrain at/, limits({terrain: .05}))
  fails(2, brekka, /^airstrip at/, limits({airstripShoulder: 1000}))
  fails(2, brekka, /^buildings at/, limits({buildingShoulder: 120}))
  fails(2, brekka, /^separation at/, limits({separation: 400}))
  // A figure of eight turns both ways but not once round.
  const eight = [...ring(300, 12).map(([x, z]) => [x + 300, z] as const), ...ring(300, 12).map(([x, z]) => [-x - 300, z] as const)]
  fails(2, {...brekka, plan: eight}, /not one full turn/)
  // A wide ring turns one way and is open all round: one open run.
  fails(2, {...brekka, plan: ring(600)}, /turns 0 m left and 0 m right/)
  fails(2, {...brekka, plan: ring(600)}, /^1 open runs of 150 m, want 2/)
})

test('3 start: each clause of the start fails on its own', () => {
  fails(3, shifted(6, 0), /the grid moved/)
  const {position: o} = courseTrack(brekka).at(0)
  const turn = 4 * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn)
  const rotated = brekka.plan.map(([x, z]) => [o.x + (x - o.x) * c - (z - o.z) * s, o.z + (x - o.x) * s + (z - o.z) * c] as const)
  fails(3, {...brekka, plan: rotated}, /the grid turned/)
  fails(3, brekka, /the grid bends/, limits({gridDrift: .001}))
  fails(3, brekka, /the green roof is/, limits({roof: [0, 1]}))
  fails(3, brekka, /misses the 624 bridge/, limits({bridgeMiss: .01}))
})

test('4 terrain box: a lap near any edge of the terrain fails', () => {
  fails(4, shifted(3300, 0), /terrain edge/)
  fails(4, shifted(0, 5800), /terrain edge/)
  fails(4, shifted(0, -3300), /terrain edge/)
})

test('5 placement: carry pieces, pads, rows and forks keep the grid and the last sprint clear', () => {
  fails(5, moved('brekka.jump-1', {start: 200}), /jump-1 200-314 m leaves/)
  fails(5, moved('brekka.jump-2', {start: 2990}), /jump-2 2990-3110 m leaves/)
  withKind('dress', {pads: p => [{distance: p.start, line: 'centre'}]}, () => {
    fails(5, adding(spec('tunnel', 'dress', 'tunnel', 150, 20)), /tunnel pad at 150 m/)
  })
  fails(5, moved('brekka.ford-1', {start: 40}), /ford-1 stands in the grid zone/)
  fails(5, moved('brekka.ford-1', {start: 3100}), /ford-1 stands in the grid zone/)
  fails(5, {...brekka, rows: {...rows, first: 60}}, /cogs row at 60 m leaves/)
  fails(5, {...brekka, rows: {...rows, clear: 100}}, /centre row at 3040.3 m leaves/)
  fails(5, {...brekka, rows: {...rows, first: 60, lines: ['left', ...rows.lines.slice(1)]}}, /fork at -12-132 m reaches the grid zone/)
})

test('6 base road: each kind and profile keeps its base-road limit', () => {
  const hard = courseGenerations['saebol-3'].v4
  const bend = bendOf(courseTrack(hard), 60) - 20
  const on = (kind: KindId, profile: string) => withPieces([...hard.pieces, {id: hard.id + '.x', kind, profile, start: bend, span: 40}], hard)
  for (const [kind, profile, least] of [['air', 'ramp', 125], ['air', 'big', 125], ['air', 'glide', 110], ['air', 'hops', 100],
    ['ripple', 'humps', 100], ['orbit', 'loop', 145], ['orbit', 'roll', 145]] as const) {
    fails(6, on(kind, profile), new RegExp('x sits on a \\d+ m radius, want ' + least + ' m'), {}, hard)
  }
  passes(6, on('air', 'swing'))
  fails(6, brekka, /loop sits on a 4\.\d% grade/, limits({orbitGrade: .04}))
  const straight = [...Array(400).keys()].map(i => i + 1800).find(s => Math.abs(courseTrack(brekka).at(s).curvature) < 1 / 2000)!
  fails(6, adding(spec('wall', 'bank', 'wall', straight, 30)), /wall rides 0 m of bend at 200 m or tighter, want 20 m/)
  passes(6, on('bank', 'wall'))
  passes(6, adding(spec('pipe', 'bank', 'pipe', straight, 30)))
})

test('7 pads: a pad before a tight bend or a pad that moves on lap two fails', () => {
  const hard = courseGenerations['saebol-3'].v4
  const bend = bendOf(courseTrack(hard), 60)
  const padded = (start: number, lap2?: PieceSpec['lap2']): CourseCard =>
    withPieces([...hard.pieces, {id: hard.id + '.tunnel', kind: 'dress', profile: 'tunnel', start, span: 20, lap2}], hard)
  withKind('dress', {pads: p => [{distance: p.start + Number(p.params?.shift ?? 0), line: 'centre'}]}, () => {
    fails(7, padded(bend - 100), /before a bend tighter than 60 m/, {}, hard)
    fails(7, padded(bend - 400, {shift: 10}), /changes its pads on lap two/, {}, hard)
  })
})

test('8 spacing: overlaps, landings, other pieces and combos', () => {
  fails(8, moved('brekka.loop', {start: 500}), /jump-1 overlaps brekka\.loop/)
  fails(8, moved('brekka.loop', {start: 560}), /loop starts 40\.\d m after brekka\.jump-1 lands, want 80 m/)
  fails(8, adding(spec('wall', 'bank', 'wall', 1500, 90), spec('humps', 'ripple', 'humps', 1620, 60)), /humps starts 30 m after brekka\.wall ends, want 60 m/)
  fails(8, withPieces(brekka.pieces.map(p => p.kind === 'ford' ? p : {...p, combo: true})), /3 combos, want 1/)
  // One declared combo is exempt from its spacing.
  passes(8, moved('brekka.loop', {start: 560}, moved('brekka.jump-1', {combo: true})))
})

test('9 forks: count, sides, radius, room after pieces and fords, and buildings', () => {
  fails(9, {...brekka, rows: {...rows, lines: rows.lines.map(l => l === 'right' ? 'left' : l)}}, /repeats the fast side/)
  fails(9, {...brekka, rows: {...rows, lines: [...rows.lines, 'right']}}, /^3 forks, want 2/)
  fails(9, brekka, /fork at 584\.1 m sits on a \d+ m radius/, limits({forkRadius: 5000}))
  fails(9, moved('brekka.ford-1', {start: 600}), /fork at 584\.1 m overlaps brekka\.ford-1/)
  fails(9, moved('brekka.ford-1', {start: 2520}), /fork at 2582\.8 m starts 16\.8 m after brekka\.ford-1/)
  fails(9, brekka, /passes [\d.]+ m from a building/, limits({forkBuildings: 400}))
})

test('10 counts: pieces, jumps, families and engine kinds', () => {
  const extra = (n: number, kind: KindId, profile: string) =>
    [...Array(n).keys()].map(i => spec(profile + i, kind, profile, 1450 + 250 * i, 40))
  fails(10, adding(...extra(2, 'bank', 'wall')), /^5 pieces, want 2-4/)
  fails(10, adding(...extra(2, 'air', 'big')), /^4 ramp or big jumps, want at most 3/)
  fails(10, adding(...extra(3, 'bank', 'wall')), /^3 wall pieces, want at most 2/)
  fails(10, brekka, /^2 engine kinds, want 3/, limits({kinds: 3}))
})

test('11 automatic share: carry over 18% of the lap fails', () => {
  fails(11, moved('brekka.jump-2', {start: 1900, span: 600}), /carry pieces cover 2\d\.\d% of the lap/)
})

test('12 pacing: a long stretch without a piece, or none at all, fails', () => {
  fails(12, withPieces(brekka.pieces.filter(p => p.id !== 'brekka.jump-2')), /m with no piece after brekka\.loop/)
  fails(12, withPieces(brekka.pieces.filter(p => p.kind === 'ford')), /no piece on a 3140 m lap/)
})

test('13 readable: no room for a marker, or a fork sign after a piece end, fails', () => {
  fails(13, moved('brekka.loop', {start: 600}), /loop has no clear road for its approach marker/)
  // Road inside another piece is no room for a marker either.
  fails(13, adding(spec('tunnel', 'dress', 'tunnel', 830, 120)), /loop has no clear road for its approach marker/)
  fails(13, moved('brekka.jump-1', {start: 450}), /signs of the fork at 584\.1 m stand 20\.1 m after brekka\.jump-1 ends/)
})

test('14 hold the accelerator: every pose engages on the assist line, and every pop line is taped', () => {
  // Poses are read on the card the game races.
  assert.equal(courseCard(racingTracks[0]), raced)
  const options: CheckOptions = {generation: 4}
  const raced14 = (message: RegExp, kind: Partial<PieceKind>) => withKind('air', {...pieceKinds.air, ...kind}, () => {
    const found = checkCourse(raced, options).rules.find(r => r.rule === 14)!.errors
    assert.ok(found.some(e => message.test(e)), message + ' ' + JSON.stringify(found))
  })
  assert.deepEqual(checkCourse(raced, options).rules.find(r => r.rule === 14)!.errors, [])
  raced14(/throws on the assist line/, {pose: () => { throw new Error('mouth') }})
  raced14(/does not pose on the assist line/, {pose: () => false})
  raced14(/does not pose on the assist line .* on lap 2/, {pose: (_t, _s, _st, _l, _v, lap) => lap === 0})
  raced14(/has no finite pose/, {pose: (_t, _s, _st, _l, _v, _lap, _f, out) => { out.lift = NaN; return true }})
  // A card the game does not race cannot show today's poses.
  const copy = {...brekka, pieces: [...brekka.pieces]}
  withKind('orbit', {...pieceKinds.orbit, pose: () => false}, () => assert.match(errors(copy, 14).join(), /not the raced card/))
  // The built kinds pose from the piece alone, so the copy passes.
  assert.deepEqual(errors(copy, 14), [])
  assert.deepEqual(errors(copy, 14, {allowPending: true}), [])
  const wall = spec('barn', 'bank', 'wall', 1900, 90)
  const pops = (props: PieceProp[], card = adding(wall)) => withKind('bank', {props: () => props}, () => errors(card, 14).join())
  assert.match(pops([prop({lateral: [4, 6]})]), /barn has no taped pop on the assist line/)
  assert.match(pops([prop({taped: false})]), /barn has no taped pop on the assist line/)
  assert.doesNotMatch(pops([prop({})]), /barn has no taped pop/)
  // A pop piece whose kind declares no taped pop on the assist line fails;
  // the pop kit's own doors close the whole road, so the built piece passes.
  const hay = adding(spec('hay', 'dress', 'pop', 1900, 60))
  withKind('dress', {...pieceKinds.dress, props: () => [prop({lateral: [4, 6]})]}, () =>
    assert.match(errors(hay, 14).join(), /hay has no taped pop on the assist line/))
  assert.doesNotMatch(errors(hay, 14).join(), /hay has no taped pop/)
})

test('15 buildings: the whole span counts unless the card declares an exemption', () => {
  const near = moved('brekka.jump-1', {start: 60})
  fails(15, near, /jump-1 stands [\d.]+ m from the \w+ footprint/)
  const exempt = (start: number, end: number, reason = 'A labelled pass.', piece = 'brekka.jump-1'): CourseCard =>
    ({...near, exemptions: [{rule: 15, piece, start, end, reason}]})
  passes(15, exempt(60, 174))
  fails(15, exempt(60, 100), /jump-1 stands/)
  fails(15, exempt(60, 174, '', 'brekka.jump-1'), /gives no reason/)
  fails(15, exempt(60, 400), /leaves its span/)
  fails(15, exempt(60, 174, 'A labelled pass.', 'brekka.gone'), /names no piece/)
})

test('16 the 624 bridge: a piece or a ford within 150 m of it fails', () => {
  fails(16, moved('brekka.jump-2', {start: 1600}), /jump-2 stands [\d.]+ m from the 624 bridge/)
  fails(16, moved('brekka.ford-1', {start: 1600}), /ford-1 stands [\d.]+ m from the 624 bridge/)
})

test('17 budget: draws, triangles, new programs and pieces in view', () => {
  withKind('air', {...pieceKinds.air, budget: {draws: 4, triangles: 3800, programs: 1}}, () => {
    fails(17, brekka, /jump-1 declares 4 draws/, {}, withPieces(brekka.pieces.filter(p => p.kind !== 'air')))
  })
  const fords = [700, 800, 1250, 1500, 1800].map((start, i) => spec('ford-x' + i, 'ford', 'splash', start, 30))
  // Each piece pays its kind's declared draws.
  const lap = [...brekka.pieces, ...fords].reduce((sum, p) => sum + pieceKinds[p.kind].budget.draws, 0)
  fails(17, adding(...fords), new RegExp('^' + lap + ' draws a lap'), limits({drawsPerLap: 20}))
  withKind('bank', {budget: {draws: 1, triangles: 400000, programs: 0}}, () => {
    fails(17, adding(spec('wall', 'bank', 'wall', 1900, 90)), /^\d+ triangles a lap/)
  })
  // New programs count once across the registry, whichever kinds a card uses.
  // Of the built kinds the air and orbit kinds' plain timber programs, the
  // pop kit's tape program (the dress kind's) and every program the bank
  // kind declares (its bulbs and dust) are new.
  const others = pieceKinds.air.budget.programs - 1 + pieceKinds.orbit.budget.programs - 1 + pieceKinds.dress.budget.programs
  assert.equal(newPrograms(), others + pieceKinds.bank.budget.programs)
  passes(17, brekka)
  withKind('bank', {budget: {draws: 1, triangles: 10, programs: 5}}, () => {
    assert.equal(newPrograms(), others + 5)
    // Even a card without a bank piece pays for the programs.
    assert.ok(errors(brekka, 17).includes(`the kinds add ${others + 5} new shader programs`))
  })
  const ramps = [2150, 2280, 2600, 2720].map((start, i) => spec('extra-' + i, 'air', 'ramp', start, 40))
  fails(17, adding(...ramps), /^5 pieces in view/)
  // Each piece is counted within its own kind's distance.
  withKind('air', {...pieceKinds.air, visibleWithin: 1}, () => passes(17, adding(...ramps)))
})

test('18 references: anchors, links, badge and silk, and quiet zones', () => {
  fails(18, {...brekka, anchors: {...brekka.anchors, 'bell.gate': -5}}, /anchor bell\.gate at -5 m is off the lap/)
  // The card's own references come from courseProblems.
  const {'bell.gate': _gate, ...lacking} = brekka.anchors
  fails(18, {...brekka, anchors: lacking}, /brekka\.bell needs anchor bell\.gate/)
  fails(18, {...brekka, silk: brekka.badge.piece}, /badge and silk share/)
  fails(18, {...brekka, silk: 'brekka.loop'}, /silk names brekka\.loop, which is not a jump/)
  fails(18, moved('brekka.jump-2', {list: 'B'}), /silk piece brekka\.jump-2 is not on the list-A lap/, {list: 'A'})
  const ramp = brekka.links!['bell.ramp']
  fails(18, moved(ramp, {list: 'B'}), new RegExp('bell\\.ramp piece ' + ramp.replace('.', '\\.') + ' is not on the list-A lap'), {list: 'A'})
  fails(18, {...brekka, quiet: [{name: 'Sheep kite', start: 400, end: 300, lateral: 0}]}, /quiet zone Sheep kite 400-300 m/)
})

test('19 tape lint: every prop declares what it is and wears the tape only if it pops', () => {
  const card = adding(spec('barn', 'bank', 'wall', 1900, 90))
  for (const [bad, message] of [
    [prop({taped: false}), /pops without the tape and crack mark/],
    [prop({cracked: false}), /pops without the tape and crack mark/],
    [prop({face: .5}), /wears its tape on a 0\.5 m face/],
    [prop({postShaped: true}), /pops but is post-shaped/],
    [prop({role: 'solid', cracked: false}), /solid but wears the tape/],
    [prop({role: 'solid', taped: false}), /solid but wears the tape/],
  ] as const) {
    withKind('bank', {props: () => [prop({}), bad]}, () => fails(19, card, message))
  }
  withKind('bank', {props: () => [prop({}), prop({role: 'solid', taped: false, cracked: false})]}, () => passes(19, card))
})

test('lap two: a carry floor that changes on lap two fails', () => {
  const carry = pieceKinds.air.carry!
  withKind('air', {...pieceKinds.air, carry: (p, u) => carry(p, u) * (p.params?.lift ? 1.2 : 1)}, () => {
    fails('lap2', moved('brekka.jump-2', {lap2: {lift: true}}), /jump-2 changes its carry on lap two/)
  })
})
