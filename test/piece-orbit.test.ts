import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Material, Mesh, Object3D, Raycaster, Vector3 } from 'three'
import type { CourseCard } from '../src/course-cards'
import { circuitCards } from '../src/family-circuits'
import { aimOrbit, orbitCues, orbitKind, orbitUnits, rollShape, rollState } from '../src/piece-orbit'
import { aimRaceLoop, loopHalfWidth } from '../src/race-loops'
import type { SceneState } from '../src/replay'
import { makePiecePose, validatePiece, type ArtContext, type PieceSpec } from '../src/set-piece'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

// Hraun's raced card gains a roll before any module reads it, so the steel
// rings meet an orbit piece they must not draw. This file runs in its own
// process.
const raced = circuitCards as Record<string, CourseCard>
const hraunRoll: PieceSpec = {id: 'hraun.test-roll', kind: 'orbit', profile: 'roll', start: 2060, span: 140}
raced.hraun = {...raced.hraun, pieces: [...raced.hraun.pieces, hraunRoll].sort((a, b) => a.start - b.start)}

const track = (id: string) => racingTracks.find(t => t.id === id)!
const sample = (id: string) => orbitKind.samples!.find(s => s.spec.id === id)!.spec
const roll = sample('brekka.sample-roll'), screw = sample('airport.sample-screw')
const double = sample('villingadalur.sample-double-loop')
const ctx: ArtContext = {light: 'day', winter: false, prizes: 'none'}
// The great places (helix, whale) have tests of their own: test/great-places.test.ts.
const great = (s: PieceSpec) => s.profile === 'helix' || s.profile === 'whale'
const cardOrbits = (t: Track) => raced[t.id].pieces.filter(p => p.kind === 'orbit' && !great(p))
const pieces = [['brekka', roll], ['airport', screw], ['villingadalur', double]] as const

function pose(t: Track, spec: PieceSpec, d: number, lane: number, lap = 0) {
  const frame = t.at(d, makeTrackFrame()), out = makePiecePose()
  assert.ok(orbitKind.pose!(t, spec, d, lane, 30, lap, frame, out))
  const {position, forward, right} = frame
  const up = right.clone().cross(forward)
  return {here: position.clone().addScaledVector(right, lane), forward, right, up, frame, out}
}

function scene(t: Track, distance: number): SceneState {
  const player = {distance} as SceneState['player']
  return {track: t, countdown: 0, time: 0, racers: [player], player} as unknown as SceneState
}

// The built base mesh of one piece, drawn from both sides for rays.
function built(t: Track, spec: PieceSpec) {
  const art = orbitKind.build(t, [spec], ctx)
  const mesh = art.root.getObjectByName('Orbit · ' + spec.id) as Mesh<never, Material>
  mesh.material.side = DoubleSide
  return mesh
}

test('a double loop poses each ring exactly as a single loop of its own span', () => {
  const t = track('villingadalur'), half = double.span / 2
  for (const [i, start] of [double.start, double.start + half].entries()) {
    const single: PieceSpec = {...double, id: 'villingadalur.ring-' + i, start, span: half, params: {}}
    for (let d = start + .01; d < start + half; d += .37) for (const lane of [-8, 0, 5.5]) {
      const a = t.at(d, makeTrackFrame()), b = t.at(d, makeTrackFrame())
      orbitKind.pose!(t, double, d, lane, 30, 0, a, makePiecePose())
      orbitKind.pose!(t, single, d, lane, 30, 0, b, makePiecePose())
      assert.deepEqual(a, b, 'ring ' + i + ' at ' + d)
    }
  }
  // Two crowns, each upside down, with the road between them.
  for (const u of [.25, .75]) {
    const {up, here} = pose(t, double, double.start + u * double.span, 0)
    assert.ok(up.y < -.94 && here.y > t.at(double.start).position.y + 40)
  }
  const join = pose(t, double, double.start + half, 0)
  assert.ok(join.here.distanceTo(t.at(double.start + half).position) < 1e-9)
})

test('a roll launches every lane off a kicker, turns it about its own centre over its lane, and lands it on the road', () => {
  for (const [id, spec, laps] of [['brekka', roll, [[0, 1], [1, 2], [4, 2]]], ['airport', screw, [[0, 2], [1, 2]]]] as const) {
    const t = track(id), shape = rollShape(t, spec, 0), limit = shape.half - 1
    for (const [lap, turns] of laps) for (const lane of [-limit, 0, limit]) {
      let last = pose(t, spec, spec.start + .05, lane, lap), inverted = 0, upside = false, flew = false
      for (let d = spec.start + .3; d < spec.start + spec.span; d += .25) {
        const now = pose(t, spec, d, lane, lap), road = t.at(d)
        assert.ok(Math.abs(now.forward.dot(now.right)) < 1e-9 && Math.abs(now.up.length() - 1) < 1e-9)
        const step = now.here.distanceTo(last.here)
        assert.ok(step > .2 && step < .3, id + ' step ' + step + ' at ' + d)
        assert.ok(last.forward.angleTo(now.forward) < .02, id + ' turn at ' + d)
        assert.ok(last.up.angleTo(now.up) < .1, id + ' roll at ' + d)
        assert.ok(now.forward.dot(road.forward) > .98, id + ' heading at ' + d)
        // The car keeps its lane, give or take the turn about its centre.
        const centre = now.here.clone().addScaledVector(now.up, shape.heart)
        const across = centre.clone().sub(road.position).dot(road.right)
        assert.ok(Math.abs(across - lane) < 1e-6 + (now.out.airborne ? shape.heart : 0), id + ' lane at ' + d)
        // No corner of the body reaches the gravel while it turns.
        if (now.right.dot(road.right) < .99) assert.ok(centre.y - 1.25 > road.position.y, id + ' scrapes at ' + d)
        flew ||= now.out.airborne
        const flipped = now.right.dot(road.right) < -.94
        if (flipped && !upside) inverted++
        upside = flipped
        last = now
      }
      assert.ok(flew)
      assert.equal(inverted, turns, id + ' lap ' + lap + ' lane ' + lane)
    }
    for (const d of [spec.start + .01, spec.start + spec.span - .01]) {
      const {here, up, out} = pose(t, spec, d, 0)
      assert.ok(here.distanceTo(t.at(d).position) < .01 && up.y > .99 && !out.airborne)
    }
  }
  // The two-turn screw on a long span flies twice, with the gravel between.
  assert.equal(rollShape(track('airport'), screw, 0).units.length, 2)
  const between = pose(track('airport'), screw, screw.start + screw.span / 2, 0)
  assert.ok(between.here.distanceTo(track('airport').at(screw.start + screw.span / 2).position) < 1e-9)
  assert.equal(rollShape(track('brekka'), roll, 1).units.length, 1)
})

test('the lap-two roll is a display setting: same span, carry and frame outside it', () => {
  const t = track('brekka')
  for (const u of [-.01, 1.01]) {
    const d = roll.start + u * roll.span, frame = t.at(d, makeTrackFrame())
    assert.equal(orbitKind.pose!(t, roll, d, 0, 30, 1, frame, makePiecePose()), false)
  }
  for (const u of [0, .3, 1]) assert.equal(orbitKind.carry!(roll, u), orbitKind.carry!({...roll, lap2: undefined}, u))
  const middle = roll.start + roll.span / 2
  assert.notDeepEqual(pose(t, roll, middle, 0, 1).up, pose(t, roll, middle, 0, 0).up)
})

test('the validator takes the samples and rejects settings, spans and roads the shapes cannot hold', () => {
  for (const {track: id, spec} of orbitKind.samples!) assert.deepEqual(validatePiece(track(id), spec), [], spec.id)
  const bad = (id: string, spec: Partial<PieceSpec>, pattern: RegExp) => {
    const errors = validatePiece(track(id), {...roll, id: id + '.bad', lap2: undefined, ...spec})
    assert.ok(errors.some(e => pattern.test(e)), JSON.stringify(errors))
  }
  bad('brekka', {params: {turns: 3}}, /turns must be 1 or 2/)
  bad('brekka', {params: {count: 2}}, /count is not a roll setting/)
  bad('brekka', {span: 90, lap2: {turns: 2}}, /2 turns need 60 m of flight/)
  bad('brekka', {span: 200}, /flight of 144 m is longer than 130 m/)
  bad('airport', {...screw, params: {}, lap2: {turns: 2}}, /flight of 224 m/)
  bad('villingadalur', {...double, span: 300}, /each ring needs/)
  bad('villingadalur', {...double, params: {}, lap2: {count: 2}}, /each ring needs/)
})

test('cues fall on each ring and each flight, never on the ground between', () => {
  const units = (spec: PieceSpec, lap: number) => orbitUnits(spec, lap).map(u => [(u.start - spec.start) / spec.span, (u.end - spec.start) / spec.span])
  const cues = (spec: PieceSpec, lap = 0) => orbitCues(spec, lap).map(c => c.name + ' ' + c.at.toFixed(3))
  assert.deepEqual(units(double, 0), [[0, .5], [.5, 1]])
  assert.deepEqual(cues(double), ['rush 0.000', 'key 0.200', 'key 0.250', 'key 0.300', 'rush 0.500', 'key 0.700', 'key 0.750', 'key 0.800'])
  assert.deepEqual(cues(screw), ['launch 0.100', 'landing 0.400', 'launch 0.600', 'landing 0.900'])
  assert.deepEqual(cues(roll, 1), ['launch 0.200', 'landing 0.800'])
  // A plain ring's cues are the kind's own.
  const ring = cardOrbits(track('brekka'))[0]
  assert.deepEqual(cues(ring), orbitKind.cues!.map(c => c.name + ' ' + c.at.toFixed(3)))
  // Launch and landing stand where the pose leaves and meets the ramps.
  const t = track('airport')
  for (const {name, at} of orbitCues(screw, 0)) {
    const d = screw.start + at * screw.span, inside = name === 'launch' ? .05 : -.05
    assert.ok(pose(t, screw, d + inside, 0).out.airborne && !pose(t, screw, d - inside, 0).out.airborne, name + ' ' + at)
  }
})

function measure(node: Object3D) {
  const meshes: Mesh[] = []
  node.traverseVisible(n => { if (n instanceof Mesh) meshes.push(n) })
  const triangles = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0)
  const programs = new Set(meshes.map(m => (m.material as Material).type + (m.material as Material).customProgramCacheKey()))
  return {draws: meshes.length, triangles, programs: programs.size}
}

test('every piece stays inside the kind\'s declared budget', () => {
  const measured: Record<string, ReturnType<typeof measure>> = {}
  for (const t of racingTracks.filter(t => cardOrbits(t).length)) {
    const art = orbitKind.build(t, cardOrbits(t), ctx)
    for (const node of [...art.root.children, ...art.root.getObjectByName('Festival loops')?.children ?? []])
      if (node instanceof Mesh) measured[t.id + ' ' + node.name] = measure(node)
  }
  for (const {track: id, spec} of orbitKind.samples!) measured[spec.id] = measure(built(track(id), spec))
  assert.equal(Object.keys(measured).length, 8)
  for (const [name, used] of Object.entries(measured)) {
    assert.ok(used.draws <= orbitKind.budget.draws, name)
    assert.ok(used.triangles <= orbitKind.budget.triangles, name + ' ' + used.triangles)
    assert.ok(used.programs <= orbitKind.budget.programs, name)
  }
})

test('today\'s cards keep their steel rings; a raced roll gets timber, never a steel ring', () => {
  for (const t of racingTracks.filter(t => t.id !== 'hraun' && cardOrbits(t).length)) {
    const art = orbitKind.build(t, cardOrbits(t), ctx)
    assert.equal(art.root.getObjectByName('Festival loops')!.children.length, 1, t.id)
    assert.equal(art.root.children.filter(c => c.name.startsWith('Orbit · ')).length, 0, t.id)
  }
  const t = track('hraun'), art = orbitKind.build(t, cardOrbits(t), ctx)
  assert.equal(cardOrbits(t).length, 2)
  assert.equal(art.root.getObjectByName('Festival loops')!.children.length, 1)
  assert.ok(art.root.getObjectByName('Orbit · hraun.test-roll'))
  assert.equal(art.root.getObjectByName('Orbit · hraun.loop'), undefined)
})

test('the level-horizon shot matches today\'s side camera on every ring and keeps a clear line to the car', () => {
  for (const t of racingTracks) for (const spec of cardOrbits(t).filter(s => s.profile === 'loop')) {
    for (let d = spec.start - 2; d < spec.start + spec.span + 2; d += .53) for (const lap of [0, 2]) {
      const here = t.at(d).position.clone().add(new Vector3(.3, 6, -.2))
      const eye = [here.clone().add(new Vector3(-7, 2.7, 0)), here.clone().add(new Vector3(-7, 2.7, 0))]
      const aim = [here.clone().add(new Vector3(12, 0, 1)), here.clone().add(new Vector3(12, 0, 1))]
      assert.equal(aimOrbit(t, spec, d, lap, here, eye[0], aim[0]), aimRaceLoop(t, d, here, eye[1], aim[1]))
      assert.deepEqual([eye[0], aim[0]], [eye[1], aim[1]], t.id + ' ' + d)
    }
  }
  // Over a flight the eye keeps its place behind the flight path while the
  // car turns about its centre: the world does not turn with it.
  for (const [id, spec] of pieces.filter(([, s]) => s.profile === 'roll')) for (const lap of [0, 1]) for (const lane of [-8, 0, 8]) {
    const t = track(id), shape = rollShape(t, spec, lap)
    for (const unit of shape.units) for (let d = unit.start + shape.ramp; d <= unit.end - shape.ramp; d += .7) {
      const {here, up, out} = pose(t, spec, d, lane, lap), road = t.at(d)
      if (!out.airborne) continue
      const height = rollState(shape, d, {height: 0, angle: 0, airborne: false}).height
      const path = road.position.clone().addScaledVector(road.right, lane)
        .addScaledVector(road.right.clone().cross(road.forward).normalize(), height)
      const eye = here.clone().addScaledVector(road.forward, -8), aim = here.clone().addScaledVector(road.forward, 9)
      eye.y += 3.2
      assert.ok(aimOrbit(t, spec, d, lap, here, eye, aim))
      const behind = eye.sub(path).addScaledVector(road.forward, 11), ahead = aim.sub(path).addScaledVector(road.forward, -9)
      assert.ok(behind.distanceTo(new Vector3(0, 3.2, 0)) < 1e-9, `${id} eye sways ${behind.toArray()} at ${d.toFixed(1)}`)
      assert.ok(ahead.length() < 1e-9, `${id} target sways at ${d.toFixed(1)}`)
    }
  }
  const ray = new Raycaster()
  for (const [id, spec] of pieces) for (const lap of spec === roll ? [0, 1] : [0]) {
    const t = track(id), mesh = built(t, spec), limit = loopHalfWidth(t) - 1.75
    for (let u = .03; u < .98; u += .019) for (const lane of [-limit, 0, limit]) {
      const d = spec.start + u * spec.span, {here, up} = pose(t, spec, d, lane, lap), road = t.at(d)
      const eye = here.clone().addScaledVector(road.forward, -8), aim = here.clone().addScaledVector(road.forward, 9)
      eye.y += 3.2
      assert.ok(aimOrbit(t, spec, d, lap, here, eye, aim))
      assert.ok(Math.abs(aim.clone().sub(eye).normalize().y) < .6, `${id} steep view at ${d.toFixed(1)}`)
      const body = here.clone().addScaledVector(up, .75), sight = body.clone().sub(eye)
      ray.far = sight.length()
      ray.set(eye, sight.normalize())
      assert.equal(ray.intersectObject(mesh).length, 0, `${id} lap ${lap} camera blocked at ${d.toFixed(1)}, lane ${lane}`)
    }
  }
})

test('wheels ride the drawn ramps and rings at every lane, and a rolling car clears every arch', () => {
  const ray = new Raycaster()
  for (const [id, spec] of pieces) for (const lap of spec === roll ? [0, 1] : [0]) {
    const t = track(id), mesh = built(t, spec), limit = loopHalfWidth(t) - 1.75
    const shape = rollShape(t, spec, lap), lips = spec.profile === 'roll' ? shape.units.flatMap(u => [u.start + shape.ramp, u.end - shape.ramp]) : []
    let touched = 0
    for (let u = .02; u < .99; u += .011) for (const lane of [-limit, 0, limit]) {
      const d = spec.start + u * spec.span, {here, up, out} = pose(t, spec, d, lane, lap)
      if (out.airborne) {
        const centre = here.clone().addScaledVector(up, .7)
        for (const direction of [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)]) {
          ray.set(centre, direction)
          ray.far = 2.2
          assert.equal(ray.intersectObject(mesh).length, 0, `${id} arch through the car at ${d.toFixed(1)}`)
        }
        continue
      }
      // A ramp is drawn from 8 cm up; below that the wheels are on the road.
      // A ray exactly on a lip's edge may slip past it.
      if (spec.profile === 'roll' && here.y - t.at(d).position.y < .1) continue
      if (lips.some(lip => Math.abs(lip - d) < .2)) continue
      ray.set(here.clone().addScaledVector(up, 1), up.clone().negate())
      ray.far = 1.5
      const hit = ray.intersectObject(mesh)[0]
      assert.ok(hit && Math.abs(hit.distance - 1) < .03, `${id} contact at ${d.toFixed(1)}, lane ${lane}: ${hit?.distance}`)
      touched++
    }
    assert.ok(touched > 40, id)
  }
})

test('nothing is built late: update and reset never add a node or a material, on any lap', () => {
  const t = track('brekka'), art = orbitKind.build(t, [...cardOrbits(t), roll], ctx)
  const ledger = () => {
    const nodes: string[] = [], materials = new Set<Material>()
    art.root.traverse(node => {
      nodes.push(node.name + (node.visible ? '' : ' hidden'))
      if (node instanceof Mesh) materials.add(node.material as Material)
    })
    return {nodes, materials: materials.size}
  }
  const lineUp = ledger()
  assert.equal(lineUp.materials, 2)
  for (let distance = 0; distance < t.length * t.laps; distance += 97) {
    art.update(1 / 60, scene(t, distance), true)
    assert.deepEqual(ledger(), lineUp)
  }
  art.reset()
  assert.deepEqual(ledger(), lineUp)
})
