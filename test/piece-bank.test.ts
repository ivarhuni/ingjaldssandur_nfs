import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { courseCard } from '../src/course-cards'
import { checkCourse, formatCourseReport, limitsFor } from '../src/course-rules'
import { courseGenerations } from '../src/family-circuits'
import { bankContact, bankCues, bankKind, bankLayout, bankSection, bankSettings, bankShoulder, bankSpans, bankSurface, type BankProfile } from '../src/piece-bank'
import { bankBudgets, bulbWave, makeBankArt, plankDust } from '../src/piece-bank-art'
import { makePiecePose, validatePiece, type ArtContext, type PieceArt, type PieceSpec } from '../src/set-piece'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

const circuit = (id: string) => racingTracks.find(t => t.id === id)!
const samples = bankKind.samples!.map(({track, spec}) => ({track: circuit(track), spec}))
const sample = (profile: string) => samples.find(s => s.spec.profile === profile)!
const day: ArtContext = {light: 'day', winter: false, prizes: 'all'}
const scene = (distance: number) => ({player: {distance}}) as Parameters<PieceArt['update']>[1]

function pose(track: Track, spec: PieceSpec, d: number, lateral: number, speed = 30, lap = 0) {
  const frame = track.at(d, makeTrackFrame()), out = makePiecePose()
  const hit = bankKind.pose!(track, spec, d, lateral, speed, lap, frame, out)
  return {hit, frame, out}
}
const roll = (track: Track, spec: PieceSpec, d: number, lateral: number) => Math.asin(pose(track, spec, d, lateral).frame.right.y)
const lift = (track: Track, spec: PieceSpec, d: number, lateral: number) => pose(track, spec, d, lateral).out.lift

function meshes(root: T.Object3D, visibleOnly = false) {
  const found: T.Mesh[] = []
  const visit = (node: T.Object3D) => { if ((node as T.Mesh).isMesh) found.push(node as T.Mesh) }
  if (visibleOnly) root.traverseVisible(visit)
  else root.traverse(visit)
  return found
}
// An instanced mesh counts every instance it can draw.
const triangles = (mesh: T.Mesh) => (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3
  * ((mesh as T.InstancedMesh).isInstancedMesh ? (mesh as T.InstancedMesh).instanceMatrix.count : 1)

// The motorbike, a car and a tractor: half widths, and the wheels' reach
// ahead, behind and to each side (src/road-contact.ts). The race's lateral
// limit is half the road plus the shoulder, less the half width
// (Chassis.limit in src/race.ts).
const chassis = [
  {halfWidth: .42, front: .735, back: .735, side: .072},
  {halfWidth: .99, front: 1.3, back: 1.33, side: .77},
  {halfWidth: 1.27, front: 1.7, back: 1.15, side: .88},
] as const
const limit = (track: Track, halfWidth: number) => track.width / 2 + bankShoulder - halfWidth

test('the samples and the longest piece of each profile pass the validator', () => {
  for (const {track, spec} of samples) assert.deepEqual(validatePiece(track, spec), [], spec.id)
  assert.deepEqual(bankKind.profiles, ['wall', 'pipe', 'berm'])
})

test('the validator names spans, settings, lap two, the bend and the runway', () => {
  const {track, spec: wall} = sample('wall')
  const problem = (change: Partial<PieceSpec>, base = wall, on = track) => validatePiece(on, {...base, ...change}).join(' ')
  assert.match(problem({span: 30}), /a wall spans 40-420 m, not 30/)
  assert.match(problem({span: 600, profile: 'pipe'}), /a pipe spans 120-520 m/)
  assert.match(problem({params: {height: 4}}), /height is not a wall setting/)
  assert.match(problem({params: {angle: 80}}), /angle 80 lies outside 35-60/)
  assert.match(problem({params: {side: .5}}), /side 0.5 lies outside -1-1 in whole numbers/)
  assert.match(problem({profile: 'pipe', span: 200, params: {waves: 1.5}}), /waves 1.5 lies outside 1-6 in whole numbers/)
  assert.match(problem({lap2: {angle: 50}}), /lap-two setting angle would move the surface/)
  assert.match(problem({params: {ramp: 60}, span: 100}), /ramps of 60 m leave no full height in 100 m/)
  assert.match(problem({params: {angle: 60, ramp: 25}}), /a ramp of 25 m is under half the 60° angle/)
  assert.match(problem({params: {knee: -.4}}), /knee -0.4 lies outside -0.35-0.1/)
  assert.match(problem({params: {ramp: 50}, span: 120}), /stands at full height for \d+(\.\d)? m, want 20 m/)
  const pipe = sample('pipe')
  assert.match(problem({params: {waves: 3}}, pipe.spec, pipe.track), /3 waves in 260 m leave under 90 m a wave/)
  assert.equal(problem({params: {waves: 2}}, pipe.spec, pipe.track), '')
  // The wall stands on the outside: its side comes from the bend.
  const outside = bankLayout(track, wall).side
  assert.equal(problem({params: {side: outside}}), '')
  assert.match(problem({params: {side: -outside}}), /stands on the inside of its bend/)
  const straight = [...Array(2000).keys()].map(i => 300 + i).find(s => {
    for (let d = s; d < s + 60; d += 2) if (Math.abs(track.at(d).curvature) > 1 / 1500) return false
    return true
  })!
  assert.match(problem({start: straight, span: 60}), /too little to ride/)
  const berm = sample('berm')
  assert.match(problem({start: straight, span: 60}, berm.spec, track), /finds no bend of 800 m radius or tighter/)
  // Every default obeys the validator's own floors.
  for (const profile of bankKind.profiles) for (const span of [120, 200, 300, 420]) {
    const layout = bankLayout(berm.track, {...berm.spec, profile, span})
    assert.ok(layout.ramp >= layout.angle * 90 / Math.PI - 1e-9, profile + ' ' + span)
    if (profile === 'pipe') assert.ok(span / layout.waves >= 90, 'pipe ' + span)
  }
  const airport = circuit('airport')
  assert.match(problem({id: 'airport.x', profile: 'pipe', start: 10, span: 200}, wall, airport), /cannot stand on the runway/)
})

test('a pose answers only inside its span, from lateral and curvature alone', () => {
  for (const {track, spec} of samples) {
    assert.equal(pose(track, spec, spec.start - 1e-6, 5).hit, false)
    assert.equal(pose(track, spec, spec.start + spec.span, 5).hit, false)
    for (const u of [.1, .4, .6, .9]) for (const lateral of [-9, -3, 0, 4, 9.5]) {
      const d = spec.start + u * spec.span
      const base = pose(track, spec, d, lateral, 30, 0)
      assert.ok(base.hit)
      for (const [speed, lap] of [[4, 0], [60, 1], [30, 2]]) {
        const other = pose(track, spec, d, lateral, speed, lap)
        assert.deepEqual([other.frame, other.out], [base.frame, base.out], spec.id + ' reads speed or lap')
      }
      assert.equal(base.out.airborne, false)
      assert.equal(base.out.compression, 0)
    }
  }
})

test('the car sits on the surface at every lateral, square to its heading', () => {
  const at = new T.Vector3()
  for (const {track, spec} of samples) for (let u = 0; u < 1; u += .01) for (let lateral = -10; lateral <= 10; lateral += .5) {
    const d = spec.start + u * spec.span, {frame} = pose(track, spec, d, lateral)
    const car = frame.position.clone().addScaledVector(frame.right, lateral)
    assert.ok(car.distanceTo(bankSurface(track, spec, d, lateral, at)) < 1e-9, spec.id + ' ' + d + ' ' + lateral)
    assert.ok(Math.abs(frame.right.dot(frame.forward)) < 1e-9 && Math.abs(frame.right.length() - 1) < 1e-9)
    assert.ok(Math.abs(frame.forward.length() - 1) < 1e-9)
  }
})

test('every pose rises from the road and returns to it with no step', () => {
  for (const {track, spec} of samples) for (const lateral of [-9.5, -4, 0, 4, 9.5]) {
    const steps = 4000, ds = spec.span / steps
    let previous: {lift: number, roll: number} | undefined
    for (let i = 0; i < steps; i++) {
      const d = spec.start + i * ds, {frame, out} = pose(track, spec, d, lateral)
      const now = {lift: out.lift, roll: Math.asin(frame.right.y)}
      if (previous) {
        assert.ok(Math.abs(now.lift - previous.lift) < .02, `${spec.id} lift steps at ${d}`)
        assert.ok(Math.abs(now.roll - previous.roll) < .01, `${spec.id} roll steps at ${d}`)
      }
      previous = now
    }
    // Both ends meet the base road.
    for (const d of [spec.start, spec.start + spec.span - 1e-6]) {
      const {frame, out} = pose(track, spec, d, lateral), road = track.at(d, makeTrackFrame())
      assert.ok(out.lift < 1e-6 && Math.abs(frame.right.y) < 1e-6, spec.id + ' ' + d)
      assert.ok(frame.position.distanceTo(road.position) < 1e-3, spec.id + ' ' + d)
    }
  }
})

test('the wall rides higher further out on the outside of its bend and leaves the inside alone', () => {
  const {track, spec} = sample('wall')
  const side = bankLayout(track, spec).side, middle = spec.start + spec.span / 2
  let below = -1
  for (let a = -9; a <= limit(track, .42); a += .25) {
    const up = lift(track, spec, middle, side * a)
    assert.ok(up >= below - 1e-12)
    below = up
  }
  assert.ok(below > 4.5, 'the outer wheels ride ' + below + ' m up')
  assert.ok(Math.abs(roll(track, spec, middle, side * 9.5)) > 40 * Math.PI / 180)
  // The default line gets the wall: the centre line rides it, and a car
  // four metres out rides two metres up.
  assert.ok(lift(track, spec, middle, 0) > .4 && lift(track, spec, middle, side * 4.4) > 1.8)
  // Only the inside quarter stays flat.
  for (let a = track.width / 4 + 1e-9; a <= 9; a += .5) {
    const {frame} = pose(track, spec, middle, -side * a), road = track.at(middle, makeTrackFrame())
    assert.ok(frame.position.distanceTo(road.position) < 1e-4 && frame.right.distanceTo(road.right) < 1e-4)
  }
  // The rule 6 bend: at least 20 m of the span at 200 m radius or tighter.
  let run = 0, longest = 0
  for (let d = spec.start; d <= spec.start + spec.span; d++) {
    run = Math.abs(track.at(d).curvature) >= 1 / 200 ? run + 1 : 0
    longest = Math.max(longest, run)
  }
  assert.ok(longest >= 20)
})

test('the wall and the berm rise under their bend nearby, no faster than a ramp a metre', () => {
  const smooth = (x: number, a: number, b: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  for (const {track, spec} of [...samples.filter(s => s.spec.profile !== 'pipe'), ...realBends().slice(0, 40)]) {
    const layout = bankLayout(track, spec)
    layout.rise.forEach((rise, index) => {
      const n = rise.length - 1
      const gate = Array.from(rise, (_, i) => {
        const k = track.at(spec.start + spec.span * i / n).curvature
        return layout.profile === 'wall' ? smooth(-layout.side * k, 1 / 1000, 1 / 250)
          : (index ? -k : k) > 0 ? smooth(Math.abs(k), 0, layout.bend) : 0
      })
      // Rounding reaches half a ramp along the road, no further.
      const window = Math.ceil(layout.ramp / 2 / (spec.span / n))
      for (let i = 0; i <= n; i++) {
        const nearby = Math.max(...gate.slice(Math.max(0, i - window), i + window + 1))
        assert.ok(rise[i] <= nearby + 1e-12, spec.id + ' over its gate at ' + i)
        if (i) assert.ok(Math.abs(rise[i] - rise[i - 1]) <= spec.span / n / layout.ramp + 1e-12, spec.id + ' climbs too fast at ' + i)
      }
      assert.ok(rise[0] === 0 && rise[n] === 0)
    })
  }
  // A berm leans fully on its own tightest bend, never needing more than 250 m.
  const {track, spec} = sample('berm')
  const layout = bankLayout(track, spec)
  assert.equal(layout.bend, Math.min(1 / 250, .8 * layout.tightest))
  // Rounding takes at most a little off the peak of each side's lean.
  for (const rise of layout.rise) assert.ok(Math.max(...rise) > .9, 'peak ' + Math.max(...rise))
})

test('bankCues names each profile\'s moments as span fractions', () => {
  const wall = sample('wall'), pipe = sample('pipe'), berm = sample('berm')
  const [on, off] = bankCues(wall.track, wall.spec)
  assert.deepEqual(on, {name: 'wall', at: 0})
  assert.equal(off.name, 'wall-off')
  // The exit ramp starts where the wall last stands at full height.
  const layout = bankLayout(wall.track, wall.spec), after = wall.spec.start + off.at * wall.spec.span
  assert.ok(Math.abs(bankSection(layout, after).right + bankSection(layout, after).left - layout.angle) < 1e-9)
  assert.ok(bankSection(layout, after + 2).right + bankSection(layout, after + 2).left < layout.angle)
  assert.deepEqual(bankCues(pipe.track, pipe.spec).map(c => c.name), ['wall', 'swing-left', 'swing-right', 'swing-left', 'swing-right'])
  assert.deepEqual(bankCues(pipe.track, pipe.spec).slice(1).map(c => c.at), [1 / 8, 3 / 8, 5 / 8, 7 / 8])
  // At a swing-left the trough lies right of the centre line, so a car
  // on the centre line climbs the left wall.
  assert.ok(roll(pipe.track, pipe.spec, pipe.spec.start + pipe.spec.span / 8, 0) < 0)
  const swishes = bankCues(berm.track, berm.spec)
  assert.ok(swishes.some(c => c.name === 'berm-left') && swishes.some(c => c.name === 'berm-right'))
  for (const {name, at} of swishes) {
    const d = berm.spec.start + at * berm.spec.span, outside = name === 'berm-left' ? -1 : 1
    assert.ok(lift(berm.track, berm.spec, d, outside * 9) > .5, name + ' at ' + at)
  }
  assert.ok(swishes.every((c, i) => !i || c.at >= swishes[i - 1].at))
  assert.deepEqual(bankKind.cues, [{name: 'wall', at: 0}])
})

test('the pipe swings a car held on the centre line up each wall in turn', () => {
  const {track, spec} = sample('pipe')
  const layout = bankLayout(track, spec)
  const rolls = Array.from({length: 2001}, (_, i) => roll(track, spec, spec.start + spec.span * i / 2000, 0))
  const lifts = Array.from({length: 2001}, (_, i) => lift(track, spec, spec.start + spec.span * i / 2000, 0))
  // Count the swings from wall to wall, ignoring the level ends.
  const sides = rolls.filter(r => Math.abs(r) > .02).map(Math.sign)
  const swings = sides.filter((side, i) => i && side !== sides[i - 1]).length
  assert.equal(swings, 2 * layout.waves - 1, 'the trough crosses the centre line between swings')
  assert.ok(Math.max(...lifts) > .5 && Math.max(...lifts) < 1.5, 'a gentle pendulum: ' + Math.max(...lifts))
  assert.ok(Math.max(...rolls) > .25 && Math.min(...rolls) < -.25)
  // Without sway the centre line stays on the trough floor.
  const still: PieceSpec = {...spec, params: {sway: 0}}
  for (let u = .05; u < 1; u += .05) assert.equal(lift(track, still, spec.start + u * spec.span, 0), 0)
  // Both walls rise alike from the trough.
  const middle = spec.start + spec.span / 4
  const centre = bankSection(layout, middle).centre
  assert.ok(Math.abs(lift(track, spec, middle, centre + 7) - lift(track, spec, middle, centre - 7)) < 1e-9)
})

test('the berms lean on the outside of each bend of a slalom', () => {
  const {track, spec} = sample('berm')
  let left = 0, right = 0
  for (let d = spec.start + 30; d < spec.start + spec.span - 30; d += 2) {
    const k = track.at(d).curvature
    if (Math.abs(k) < 1 / 300) continue
    const outside = -Math.sign(k)
    assert.ok(lift(track, spec, d, outside * 9) > .3, 'outside at ' + d)
    assert.equal(lift(track, spec, d, -outside * 9), 0, 'inside at ' + d)
    if (outside > 0) right++
    else left++
  }
  assert.ok(left > 10 && right > 10, 'the slalom bends both ways')
  assert.ok(Math.abs(roll(track, spec, spec.start + spec.span / 2, 0)) < 1e-6)
})

// A default wall of each span centred on every bend of 200 m radius or
// tighter on the raced laps, among those the validator admits.
function realBends() {
  const out: {track: Track, spec: PieceSpec}[] = []
  for (const track of racingTracks) {
    let run: number[] = []
    const close = () => {
      if (!run.length) return
      const k = run.map(s => Math.abs(track.at(s).curvature)), centre = run[k.indexOf(Math.max(...k))]
      for (const span of [75, 120, 200, 320]) {
        const spec: PieceSpec = {id: track.id + '.wall-' + centre + '-' + span, kind: 'bank', profile: 'wall', start: centre - span / 2, span}
        if (spec.start > 0 && spec.start + span < track.length && !validatePiece(track, spec).length) out.push({track, spec})
      }
      run = []
    }
    for (let s = 0; s < track.length; s++) {
      if (Math.abs(track.at(s).curvature) >= 1 / 200) run.push(s)
      else close()
    }
    close()
  }
  return out
}

// A default berm and pipe every 150 m of each lap, among those admitted.
function everyLap() {
  const out: {track: Track, spec: PieceSpec}[] = []
  for (const track of racingTracks) for (let start = 150; start + 320 < track.length; start += 150) {
    for (const [profile, span] of [['berm', 300], ['pipe', 260]] as const) {
      const spec: PieceSpec = {id: track.id + '.' + profile + '-' + start, kind: 'bank', profile, start, span}
      if (!validatePiece(track, spec).length) out.push({track, spec})
    }
  }
  return out
}

// Each corner of every setting range the validator admits, on the
// samples' sites, at the shortest span that holds it.
function corners() {
  const out: {track: Track, spec: PieceSpec}[] = []
  for (const {track, spec} of samples) {
    const profile = spec.profile as BankProfile
    const keys = Object.keys(bankSettings[profile]).filter(key => key !== 'side')
    for (let mask = 0; mask < 1 << keys.length; mask++) {
      const params = Object.fromEntries(keys.map((key, i) => {
        const {min, max} = bankSettings[profile][key]
        return [key, mask >> i & 1 ? max : min]
      }))
      const spans = [spec.span, 200, 320, bankSpans[profile][1]].filter(s => s >= spec.span)
      const admitted = spans.map(span => ({...spec, id: spec.id + '-' + mask + '-' + span, span, params}))
        .find(candidate => !validatePiece(track, candidate).length)
      if (admitted) out.push({track, spec: admitted})
    }
  }
  return out
}

const at = new T.Vector3(), ts = new T.Vector3(), tl = new T.Vector3(), probe = new T.Vector3(), q = new T.Vector3()
// The distance from a point to the drawn surface, found from a guess of
// its station and lateral by two Gauss-Newton steps.
function gap(track: Track, spec: PieceSpec, point: T.Vector3, station: number, lateral: number) {
  for (let i = 0; i < 3; i++) {
    bankSurface(track, spec, station, lateral, q)
    ts.copy(bankSurface(track, spec, station + .05, lateral, probe)).sub(q).multiplyScalar(20)
    tl.copy(bankSurface(track, spec, station, lateral + .05, probe)).sub(q).multiplyScalar(20)
    if (i === 2) break
    const r = at.copy(point).sub(q), a = ts.dot(ts), b = ts.dot(tl), c = tl.dot(tl), det = a * c - b * b
    const u = ts.dot(r), v = tl.dot(r)
    station += (c * u - b * v) / det
    lateral += (a * v - b * u) / det
  }
  const normal = ts.clone().cross(tl).normalize()
  return Math.abs(at.copy(point).sub(q).dot(normal))
}

const speed = 45, rollRate = 150 * Math.PI / 180, wheelGap = .1

// Every wheel of the three chassis stays within 10 cm of the surface at
// every lateral inside their limits, and no car rolls faster than 150 °/s
// at 45 m/s.
function holds(track: Track, spec: PieceSpec, worst: {gap: number, roll: number, where: string}) {
  const reach = limit(track, chassis[0].halfWidth)
  for (let lateral = -reach; lateral <= reach + 1e-9; lateral += reach / 6) {
    let previous: number | undefined
    for (let d = spec.start; d < spec.start + spec.span; d += .5) {
      const now = Math.asin(pose(track, spec, d, lateral).frame.right.y)
      if (previous !== undefined) {
        const rate = Math.abs(now - previous) / .5 * speed
        if (rate > worst.roll) Object.assign(worst, {roll: rate, where: spec.id + ' roll at ' + d.toFixed(1) + ' m, ' + lateral.toFixed(1)})
      }
      previous = now
    }
  }
  for (let d = spec.start + 1; d < spec.start + spec.span; d += 3) for (const car of chassis) {
    const edge = limit(track, car.halfWidth)
    for (const lateral of [-edge, -edge / 2, 0, edge / 2, edge]) {
      const {frame} = pose(track, spec, d, lateral)
      const centre = frame.position.clone().addScaledVector(frame.right, lateral)
      for (const ahead of [car.front, -car.back]) for (const across of [-car.side, car.side]) {
        const wheel = centre.clone().addScaledVector(frame.forward, ahead).addScaledVector(frame.right, across)
        const off = gap(track, spec, wheel, d + ahead, lateral + across)
        if (off > worst.gap) Object.assign(worst, {gap: off, where: spec.id + ' wheel at ' + d.toFixed(1) + ' m, ' + (lateral + across).toFixed(2)})
      }
    }
  }
}

for (const [name, cases, least] of [
  ['default walls on every bend of 200 m or tighter', realBends, 150],
  ['a default berm and pipe every 150 m of each lap', everyLap, 150],
  ['every corner of the settings the validator admits', corners, 10],
] as const) test('the wheels hold the surface and the roll stays gentle: ' + name, () => {
  const list = cases()
  assert.ok(list.length >= least, name + ': ' + list.length)
  for (const piece of list) {
    const worst = {gap: 0, roll: 0, where: ''}
    holds(piece.track, piece.spec, worst)
    assert.ok(worst.gap <= wheelGap, `a wheel stands ${(worst.gap * 100).toFixed(1)} cm off: ${worst.where}`)
    assert.ok(worst.roll <= rollRate, `a car rolls ${(worst.roll * 180 / Math.PI).toFixed(0)} °/s: ${worst.where}`)
  }
})

test('the planks lie on the surface the pose reads', () => {
  const ray = new T.Raycaster()
  for (const {track, spec} of samples) {
    const art = bankKind.build(track, [spec], day)
    art.root.updateMatrixWorld(true)
    const surface = meshes(art.root).filter(m => !m.name.endsWith('bulbs'))
    let hits = 0
    for (let u = .02; u < 1; u += .06) for (let lateral = -10; lateral <= 10; lateral += 2.5) {
      const d = spec.start + u * spec.span, point = bankSurface(track, spec, d, lateral, new T.Vector3())
      const {frame} = pose(track, spec, d, lateral)
      const down = frame.right.clone().cross(frame.forward).normalize().negate()
      ray.set(point.clone().addScaledVector(down, -2), down)
      const hit = ray.intersectObjects(surface, false)[0]
      if (!hit) continue
      hits++
      assert.ok(Math.abs(hit.distance - 2 + .03) < .05, `${spec.id} ${d.toFixed(1)} ${lateral}: ${hit.distance - 2}`)
    }
    assert.ok(hits > 40, spec.id + ' ' + hits)
  }
})

test('each piece\'s node carries its id for the director', () => {
  const brekka = circuit('brekka'), specs = samples.filter(s => s.track === brekka).map(s => s.spec)
  const art = bankKind.build(brekka, specs, day)
  const tagged = art.root.children.map(child => child.userData.piece)
  assert.deepEqual(tagged, specs.map(s => s.id))
  for (const child of art.root.children) {
    assert.equal(meshes(child).length, 3)
    for (const mesh of meshes(child)) if ((mesh as T.InstancedMesh).isInstancedMesh) assert.equal(mesh.userData.piece, child.userData.piece, mesh.name)
  }
})

test('each profile\'s art stays inside its budget row, and the kind\'s row covers them all', () => {
  const rows = Object.values(bankBudgets)
  for (const key of ['draws', 'triangles', 'programs'] as const)
    assert.equal(bankKind.budget[key], Math.max(...rows.map(r => r[key])), key)
  // The samples and the longest piece each profile allows on an 18 m road.
  const extremes: {track: Track, spec: PieceSpec}[] = [
    {track: circuit('brekka'), spec: {id: 'brekka.longest-wall', kind: 'bank', profile: 'wall', start: 0, span: 420}},
    {track: circuit('brekka'), spec: {id: 'brekka.widest-wall', kind: 'bank', profile: 'wall', start: 0, span: 420, params: {knee: -.35}}},
    {track: circuit('brekka'), spec: {id: 'brekka.longest-pipe', kind: 'bank', profile: 'pipe', start: 0, span: 520, params: {sway: 5}}},
    {track: circuit('saebol-1'), spec: {id: 'saebol-1.longest-berm', kind: 'bank', profile: 'berm', start: 1200, span: 540}},
  ]
  for (const {track, spec} of extremes) assert.deepEqual(validatePiece(track, spec), [], spec.id)
  const plain = new T.MeshStandardMaterial({vertexColors: true})
  for (const {track, spec} of [...samples, ...extremes]) {
    const art = bankKind.build(track, [spec], day), row = bankBudgets[spec.profile as keyof typeof bankBudgets]
    const drawn = meshes(art.root, true)
    assert.ok(drawn.length <= row.draws, spec.id + ' draws')
    const count = drawn.reduce((n, mesh) => n + triangles(mesh), 0)
    assert.ok(count <= row.triangles, `${spec.id} draws ${count} triangles`)
    // The timber is the plain festival program the air kind counts.
    const [timber, ...reacting] = drawn
    const m = timber.material as T.MeshStandardMaterial
    assert.ok(!(timber as T.InstancedMesh).isInstancedMesh, spec.id)
    assert.ok(m.isMeshStandardMaterial && m.vertexColors && m.side === T.FrontSide && !m.map && !m.flatShading, spec.id)
    assert.equal(m.customProgramCacheKey(), plain.customProgramCacheKey())
    assert.equal(m.onBeforeCompile, plain.onBeforeCompile)
    // The bulbs and the dust share the one new program: instanced, with
    // instance colours, the same patch and the same program-defining
    // properties.
    const keys = new Set<string>()
    for (const mesh of reacting) {
      const r = mesh.material as T.MeshStandardMaterial, instanced = mesh as T.InstancedMesh
      assert.ok(instanced.isInstancedMesh && instanced.instanceColor, mesh.name)
      assert.ok(r.isMeshStandardMaterial && !r.vertexColors && r.side === T.FrontSide && !r.map && !r.flatShading && !r.transparent, mesh.name)
      keys.add([r.customProgramCacheKey(), r.vertexColors, r.side, r.transparent, r.alphaTest, r.flatShading].join())
    }
    assert.equal(reacting.length, 2, spec.id)
    assert.equal(keys.size, row.programs, spec.id)
    assert.notEqual([...keys][0].split(',')[0], plain.customProgramCacheKey())
  }
})

test('every bank node and material is attached before the line-up and the same at the finish', () => {
  const byTrack = new Map<Track, PieceSpec[]>()
  for (const {track, spec} of samples) byTrack.set(track, [...(byTrack.get(track) ?? []), spec])
  for (const [track, specs] of byTrack) for (const light of ['day', 'aurora'] as const) {
    const art = bankKind.build(track, specs, {...day, light})
    const ledger = () => {
      const nodes: string[] = [], materials = new Set<string>(), shown: boolean[] = []
      art.root.traverse(node => {
        nodes.push(node.uuid)
        shown.push(node.visible)
        const material = (node as T.Mesh).material as T.Material | undefined
        if (material) materials.add(material.uuid + material.version)
      })
      return {nodes, materials: [...materials], shown}
    }
    const lineUp = ledger()
    assert.equal(meshes(art.root).length, 3 * specs.length)
    for (const d of [0, 800, track.length + 40, 2 * track.length - 1]) art.update(1 / 60, scene(d), true)
    art.reset()
    assert.deepEqual(ledger(), lineUp, track.id)
    assert.ok(meshes(art.root).every(m => m.visible))
  }
})

// Racers for the art: lap stations with a lateral, a speed and a car.
type Rider = {distance: number, lateral?: number, speed?: number, car?: {id: string}}
const riders = (...cars: Rider[]) => {
  const racers = cars.map(c => ({lateral: 0, speed: 30, car: {id: 'cx-30'}, ...c}))
  return {player: racers[0], racers} as unknown as Parameters<PieceArt['update']>[1]
}
const part = (art: PieceArt, suffix: string) => meshes(art.root).find(m => m.name.endsWith(suffix)) as T.InstancedMesh

// What the player sees of each bulb, in order along the road: its station
// (the nearest road point), the side of the road it stands on, brightness
// (the instance colour's strongest channel, which scales both paint and
// glow), colour spread, the glow's colour and size (the radius of the
// round shape).
function bulbsSeen(track: Track, spec: PieceSpec, art: PieceArt) {
  const bulbs = part(art, ' · bulbs'), m = new T.Matrix4(), at = new T.Vector3(), q = new T.Quaternion(), size = new T.Vector3()
  const frame = makeTrackFrame(), colour = bulbs.instanceColor!.array
  const glow = (bulbs.material as T.MeshStandardMaterial).emissive
  const seen = Array.from({length: bulbs.count}, (_, i) => {
    bulbs.getMatrixAt(i, m)
    m.decompose(at, q, size)
    let station = 0, best = Infinity
    for (let s = spec.start - 2; s <= spec.start + spec.span + 2; s += .25) {
      const {x, z} = track.at(s, frame).position, d = (x - at.x) ** 2 + (z - at.z) ** 2
      if (d < best) { best = d; station = s }
    }
    // Refine along the road's heading, so neighbours sit exactly a spacing apart.
    for (let k = 0; k < 2; k++) {
      const {position: p, forward: f} = track.at(station, frame), flat = Math.hypot(f.x, f.z)
      station += ((at.x - p.x) * f.x + (at.z - p.z) * f.z) / flat
    }
    const {position: p, right: r} = track.at(station, frame)
    const side = Math.sign((at.x - p.x) * r.x + (at.z - p.z) * r.z)
    const rgb = [colour[3 * i], colour[3 * i + 1], colour[3 * i + 2]]
    const lit = [glow.r * rgb[0], glow.g * rgb[1], glow.b * rgb[2]]
    const saturation = 1 - Math.min(...lit) / Math.max(...lit)
    return {station, side, bright: Math.max(...rgb), spread: Math.max(...rgb) - Math.min(...rgb), saturation, size: size.x}
  })
  return seen.sort((a, b) => a.side - b.side || a.station - b.station)
}
const brights = (list: {bright: number}[]) => list.map(b => b.bright.toFixed(6))
const smooth = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
// How far a car's wave reaches a bulb `d` metres ahead of it.
const reachOf = (d: number) => smooth(1 - (d >= 0 ? d - bulbWave.ahead : -d - bulbWave.behind) / bulbWave.fade)

for (const profile of ['wall', 'pipe', 'berm'] as const) test(`the bulbs on a ${profile} run a chase of light with the nearest car, and hold steady with Motion off`, () => {
  const {track, spec} = sample(profile)
  const art = bankKind.build(track, [spec], day)
  const steady = (label: string) => {
    for (const b of bulbsSeen(track, spec, art)) {
      assert.ok(Math.abs(b.bright - 1) < 1e-6 && Math.abs(b.size - bulbWave.radius) < 1e-6, `${label}: bulb at ${b.station.toFixed(0)} m`)
    }
  }
  // No car near: the bulbs burn steadily, big round festival bulbs.
  art.update(1 / 60, riders({distance: spec.start - 200}), true)
  steady('no car near')
  assert.ok(2 * bulbWave.radius >= .55, 'bulbs at least 0.55 m across')
  const middle = spec.start + spec.span / 2
  art.update(1 / 60, riders({distance: middle}), true)
  const lit = bulbsSeen(track, spec, art)
  const {ahead, behind, fade, crest, trough, pace, swell} = bulbWave
  for (const b of lit) {
    const d = b.station - middle
    // Beyond the wave's reach the bulbs stay as they were.
    if (d > ahead + fade + 1 || d < -behind - fade - 1) assert.ok(Math.abs(b.bright - 1) < 1e-6, 'far bulb ' + d.toFixed(0))
  }
  const near = lit.filter(b => b.station - middle > -behind && b.station - middle < ahead)
  assert.ok(near.length >= 6, profile + ' bulbs near the car: ' + near.length)
  // Bright, swollen crests and dark troughs alternate beside the car.
  assert.ok(near.some(b => b.bright > (1 + crest) / 2 && b.spread > .5 && b.size > (1 + swell / 2) * bulbWave.radius), 'a coloured, swollen crest')
  assert.ok(near.some(b => b.bright < (1 + trough) / 2), 'a trough')
  // A crest keeps its hue: its glow is a strong colour, not washed to white.
  const biggest = Math.max(...near.map(b => b.size))
  for (const b of near.filter(b => b.size > .98 * biggest)) assert.ok(b.saturation > .85, 'crest glow saturation ' + b.saturation.toFixed(2))
  const rails = (list: typeof lit) => [-1, 1].map(side => list.filter(b => b.side === side)).filter(r => r.length > 1)
  const gaps = rails(lit).flatMap(r => r.slice(1).map((b, i) => b.station - r[i].station)).sort((a, b) => a - b)
  const spacing = gaps[Math.floor(gaps.length / 2)]
  // Each crest is a band of two or three neighbouring bulbs, at least half
  // swollen, with dim bulbs between the bands.
  const bands: number[] = []
  for (const rail of rails(near)) {
    let run = 0, open = false
    rail.forEach((b, i) => {
      const next = i > 0 && Math.abs(b.station - rail[i - 1].station - spacing) < .3
      if (!next) { run = 0; open = false }
      if (b.size > (1 + .45 * swell) * bulbWave.radius) {
        if (!next) open = true
        run++
      } else {
        // A band cut by the reach's ends or a gap in the row is not counted.
        if (run && !open) bands.push(run)
        run = 0
        open = false
      }
    })
  }
  assert.ok(bands.length >= 2 && bands.every(n => n >= 2 && n <= 3), profile + ' bands ' + bands.join())
  // The crests run ahead of the car, faster than it: when the car has gone
  // a bulb's spacing over the pace, each bulb shines as the one behind it
  // did on its own side of the road.
  assert.ok(spacing <= 2 * ({wall: 2, pipe: 3, berm: 2.5})[profile] + .2, profile + ' bulbs every second row: ' + spacing.toFixed(2))
  art.update(1 / 60, riders({distance: middle + spacing / pace}), true)
  const moved = bulbsSeen(track, spec, art)
  let compared = 0
  for (const [before, after] of rails(lit).map((r, k) => [r, rails(moved)[k]])) for (let i = 1; i < before.length; i++) {
    const d = before[i - 1].station - middle
    if (Math.abs(before[i].station - before[i - 1].station - spacing) > .2) continue
    if (d < -behind + spacing || d > ahead - 2 * spacing) continue
    assert.ok(Math.abs(after[i].bright - before[i - 1].bright) < .05, `bulb at ${before[i].station.toFixed(0)} m: ${after[i].bright} against ${before[i - 1].bright}`)
    compared++
  }
  assert.ok(compared >= 4, 'compared ' + compared)
  // The same stations show the same wave from any seat, lateral or speed:
  // the second view of a split screen, or another machine in a LAN race.
  const other = bankKind.build(track, [spec], day)
  other.update(0, riders({distance: spec.start - 900, lateral: 4, speed: 12}, {distance: middle + spacing / pace, lateral: -3, speed: 5}), true)
  assert.deepEqual(brights(bulbsSeen(track, spec, other)), brights(moved))
  // A second car at the far end lights the bulbs around it too.
  const first = spec.start + 5, end = spec.start + spec.span - 5
  art.update(1 / 60, riders({distance: first}), true)
  const one = bulbsSeen(track, spec, art)
  art.update(1 / 60, riders({distance: first}, {distance: end}), true)
  const two = bulbsSeen(track, spec, art)
  // The bulbs that change are those its wave reaches better; the rest keep the first car's.
  const changed = two.filter((b, i) => Math.abs(b.bright - one[i].bright) > 1e-6)
  assert.ok(changed.length >= 2, 'the second car\'s wave')
  for (const b of changed) assert.ok(reachOf(b.station - end) >= reachOf(b.station - first) - .05, 'bulb at ' + b.station.toFixed(0))
  // Motion off: steady bulbs, even with a car beside them.
  art.update(1 / 60, riders({distance: middle}), false)
  steady('Motion off')
  art.update(1 / 60, riders({distance: middle}), true)
  art.reset()
  steady('reset')
})

test('each bulb follows the car whose wave is strongest there, the nearer one on a tie', () => {
  const {track, spec} = sample('pipe')
  const rear = spec.start + 20, front = rear + 60
  const seen = (...stations: number[]) => {
    const art = bankKind.build(track, [spec], day)
    art.update(1 / 60, riders(...stations.map(distance => ({distance}))), true)
    return bulbsSeen(track, spec, art)
  }
  const alone = [seen(rear), seen(front)], both = seen(rear, front)
  let checked = 0, between = 0
  both.forEach((b, i) => {
    const r = [reachOf(b.station - rear), reachOf(b.station - front)]
    if (Math.abs(r[0] - r[1]) < .05) return
    const winner = r[0] > r[1] ? 0 : 1
    assert.ok(Math.abs(b.bright - alone[winner][i].bright) < 1e-6, `bulb at ${(b.station - rear).toFixed(0)} m from the rear car`)
    checked++
    // Between the two cars, past the front car's tail, the rear car's wave lights them fully.
    if (b.station - rear > 30 && b.station - rear < 45) between++
  })
  assert.ok(checked >= 8 && between >= 2, `checked ${checked}, between ${between}`)
})

test('the bulbs answer the ghost of a time trial, and only racers throw dust', () => {
  const {track, spec} = sample('wall'), middle = spec.start + spec.span / 2
  const player = {distance: spec.start - 900}
  const art = bankKind.build(track, [spec], day)
  art.update(1 / 60, riders(player), true, middle)
  const withGhost = bulbsSeen(track, spec, art)
  assert.ok(withGhost.some(b => Math.abs(b.bright - 1) > .1), 'the ghost lights the bulbs')
  // The same wave a racer at the ghost's station would raise.
  const racer = bankKind.build(track, [spec], day)
  racer.update(1 / 60, riders(player, {distance: middle}), true)
  assert.deepEqual(brights(withGhost), brights(bulbsSeen(track, spec, racer)))
  // No ghost drawn: the bulbs settle.
  art.update(1 / 60, riders(player), true, NaN)
  assert.ok(bulbsSeen(track, spec, art).every(b => Math.abs(b.bright - 1) < 1e-6))
  // The ghost throws no dust, as it raises no spray on the road.
  for (let t = 0; t < .5; t += 1 / 60) art.update(1 / 60, riders(player), true, middle + 30 * t)
  assert.equal(part(art, ' · plank dust').count, 0)
})

test('the bulbs and the dust share one round shape with smooth normals', () => {
  const {track, spec} = sample('wall')
  const art = bankKind.build(track, [spec], day), bulbs = part(art, ' · bulbs'), dust = part(art, ' · plank dust')
  assert.equal(bulbs.geometry, dust.geometry)
  const p = bulbs.geometry.attributes.position, n = bulbs.geometry.attributes.normal
  const a = new T.Vector3(), b = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i).normalize()
    assert.ok(a.distanceTo(b.fromBufferAttribute(n, i)) < 1e-5, 'vertex ' + i + ' faces out from the centre')
  }
})

test('the art reads the bank section into one scratch, never a new one a frame', () => {
  const {track, spec} = sample('wall')
  const layout = bankLayout(track, spec), s = spec.start + spec.span / 2
  const out = {centre: 7, right: 7, left: 7}
  assert.equal(bankSection(layout, s, out), out)
  assert.deepEqual({...out}, {...bankSection(layout, s)})
  let racing = false
  const made = new Set<object>()
  const art = makeBankArt(track, [spec], day, {layout: bankLayout, contact: bankContact,
    section: (l, station, scratch) => {
      const section = bankSection(l, station, scratch)
      if (racing) made.add(section)
      return section
    }})
  racing = true
  const high = layout.side * (limit(track, .99) - .2)
  drive(art, Array.from({length: 12}, (_, i) => ({distance: spec.start + 10 + i, lateral: high})), .5)
  assert.ok(part(art, ' · plank dust').count > 0)
  assert.ok(made.size <= 1, made.size + ' sections made while racing')
})

test('the bulbs\' glow follows their instance colour', () => {
  const {track, spec} = sample('pipe')
  const material = part(bankKind.build(track, [spec], day), ' · bulbs').material as T.MeshStandardMaterial
  const shader = {fragmentShader: T.ShaderLib.standard.fragmentShader, vertexShader: '', uniforms: {}} as unknown as Parameters<T.Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, undefined as unknown as T.WebGLRenderer)
  assert.match(shader.fragmentShader, /#include <emissivemap_fragment>\n#ifdef USE_COLOR\n\ttotalEmissiveRadiance \*= vColor\.rgb;/)
})

// Drive racers through a piece for a while at 60 frames a second and
// return the dust as the player sees it.
function drive(art: PieceArt, cars: Rider[], seconds: number, motion = true) {
  const dust = part(art, ' · plank dust'), moving = cars.map(c => ({...c}))
  for (let t = 0; t < seconds; t += 1 / 60) {
    art.update(1 / 60, riders(...moving), motion)
    for (const c of moving) c.distance += (c.speed ?? 30) / 60
  }
  const m = new T.Matrix4(), at = new T.Vector3(), q = new T.Quaternion(), size = new T.Vector3()
  return Array.from({length: dust.count}, (_, i) => {
    dust.getMatrixAt(i, m)
    m.decompose(at, q, size)
    return {at: at.clone(), size: size.x}
  })
}

test('raised outer wheels throw plank dust, more the higher they ride, and none on the road', () => {
  const {track, spec} = sample('wall')
  const layout = bankLayout(track, spec), side = layout.side, from = spec.start + spec.span * .3
  // The height of the outer wheel at each lateral, as the art reads it.
  const outerUp = (lateral: number) => {
    const contact = {right: 0, up: 0, angle: 0, side: 1}
    let most = 0
    for (let s = from; s < from + 15; s += 1) {
      bankContact(layout, bankSection(layout, s), lateral + side * .8, contact)
      most = Math.max(most, contact.up)
    }
    return most
  }
  const flat = -side * (-layout.knee + 2), low = side * 1, high = side * (limit(track, .99) - .2)
  assert.equal(outerUp(flat), 0)
  assert.ok(outerUp(low) > .3 && outerUp(high) > outerUp(low) + 1.5, `${outerUp(low)} ${outerUp(high)}`)
  const puffs = (lateral: number, speed = 30) => drive(bankKind.build(track, [spec], day), [{distance: from, lateral, speed}], .5)
  const onRoad = puffs(flat), lower = puffs(low), higher = puffs(high)
  assert.equal(onRoad.length, 0, 'wheels on the road')
  assert.ok(lower.length > 0, 'a low ride')
  assert.ok(higher.length > 1.5 * lower.length, `${higher.length} puffs high, ${lower.length} low`)
  // Higher up, the puffs are bigger.
  const biggest = (list: {size: number}[]) => Math.max(...list.map(p => p.size))
  assert.ok(biggest(higher) > biggest(lower), 'bigger puffs higher up')
  // A stopped car throws none, nor a car before or after the piece.
  assert.equal(puffs(high, 0).length, 0, 'a stopped car')
  assert.equal(drive(bankKind.build(track, [spec], day), [{distance: spec.start - 80, lateral: high}], .5).length, 0, 'before the piece')
  // Every racer throws its own, the pool never overflows, and a reset or
  // the start of a new race clears the air.
  const art = bankKind.build(track, [spec], day)
  const pack = Array.from({length: 12}, (_, i) => ({distance: from + i, lateral: high}))
  const crowd = drive(art, pack, 1).length
  assert.ok(crowd <= plankDust.capacity && crowd > .9 * plankDust.capacity, 'a crowd throws ' + crowd)
  art.reset()
  assert.equal(part(art, ' · plank dust').count, 0)
})

test('a berm throws dust only from its raised side', () => {
  const {track, spec} = sample('berm'), layout = bankLayout(track, spec)
  // A stretch where one side leans fully and the other lies flat.
  let from = NaN, raised = 0
  for (let s = spec.start + 5; s < spec.start + spec.span - 20 && Number.isNaN(from); s += 1) {
    const ahead = Array.from({length: 16}, (_, k) => bankSection(layout, s + k))
    if (ahead.every(x => x.right > .9 * layout.angle && x.left === 0)) { from = s; raised = 1 }
    else if (ahead.every(x => x.left > .9 * layout.angle && x.right === 0)) { from = s; raised = -1 }
  }
  assert.ok(!Number.isNaN(from), 'a one-sided stretch')
  const edge = limit(track, .99) - .2
  const puffs = (lateral: number) => drive(bankKind.build(track, [spec], day), [{distance: from, lateral}], .5).length
  assert.ok(puffs(raised * edge) > 0, 'the raised side')
  assert.equal(puffs(-raised * edge), 0, 'the flat side')
})

test('the dust flies only while time runs, rises off the planks and settles away', () => {
  const {track, spec} = sample('pipe')
  const art = bankKind.build(track, [spec], day), dust = part(art, ' · plank dust')
  const layout = bankLayout(track, spec)
  // A car high on the trough's left wall as the first swing climbs it.
  const at = spec.start + spec.span / (4 * layout.waves), high = -limit(track, .99)
  const flying = drive(art, [{distance: at, lateral: high}], .4)
  assert.ok(flying.length > 10, 'pipe dust ' + flying.length)
  const road = track.at(at).position.y
  assert.ok(flying.some(p => p.at.y > road + 2), 'dust high on the pipe wall')
  // The second view of a split screen passes no time: nothing moves.
  const before = Array.from(dust.instanceMatrix.array)
  art.update(0, riders({distance: at + 12, lateral: high}), true)
  assert.deepEqual(Array.from(dust.instanceMatrix.array), before)
  // Motion off keeps the dust, as the road's own spray does.
  assert.ok(drive(bankKind.build(track, [spec], day), [{distance: at, lateral: high}], .4, false).length > 10)
  // Off the piece, every puff is gone within two seconds, and the buffers
  // are the ones built before the line-up.
  const arrays = [dust.instanceMatrix.array, dust.instanceColor!.array]
  drive(art, [{distance: spec.start + spec.span + 100}], 2)
  assert.equal(dust.count, 0)
  assert.deepEqual([dust.instanceMatrix.array, dust.instanceColor!.array], arrays)
  assert.equal(dust.instanceMatrix.array, arrays[0])
})

// A strip: the raced v4 card with the sample pieces added, held to every
// course rule. Rule 10's count and kind floors take this strip's own
// numbers; the v4 jumps and loop need the raced card for rule 14.
test('the samples pass every course rule on a test strip', () => {
  for (const id of ['brekka', 'saebol-1']) {
    const v4 = courseGenerations[id].v4
    const pieces = [...v4.pieces, ...samples.filter(s => s.track.id === id).map(s => s.spec)]
    const limits = {...limitsFor(id, 4), pieces: [2, 10] as const, kinds: 2}
    const report = checkCourse({...v4, pieces}, {limits, allowPending: true})
    assert.ok(report.ok, formatCourseReport(report))
    for (const pending of report.pending) assert.match(pending, /not the raced card/)
    // The bank pieces themselves are posed on the strip even so.
    assert.deepEqual(report.rules.find(r => r.rule === 6)!.errors, [])
  }
  // And on the raced card itself, whose poses rule 14 reads in full.
  const brekka = circuit('brekka'), raced = courseCard(brekka)!
  const pieces = [...raced.pieces, ...samples.filter(s => s.track === brekka).map(s => s.spec)]
  const report = checkCourse({...raced, pieces}, {limits: {...limitsFor('brekka', 4), pieces: [2, 10], kinds: 2}, allowPending: true})
  assert.deepEqual(report.rules.find(r => r.rule === 14)!.errors, [])
})
