import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { courseCard } from '../src/course-cards'
import { airCues, airKind, airLift, airMarks, deckEdge, deckLane, glideLean } from '../src/piece-air'
import { airBudgets, trestleStations } from '../src/piece-air-art'
import { makeJumpArt } from '../src/race-jump-art'
import { minJumpSpeed } from '../src/race-jumps'
import { makePiecePose, validatePiece, type ArtContext, type PieceArt, type PiecePose, type PieceSpec } from '../src/set-piece'
import { terrainFor } from '../src/terrain-height'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Track, TrackFrame } from '../src/types'

const circuit = (id: string) => racingTracks.find(t => t.id === id)!
const samples = airKind.samples!.map(({track, spec}) => ({track: circuit(track), spec}))
const sample = (profile: string) => samples.find(s => s.spec.profile === profile)!
const day: ArtContext = {light: 'day', winter: false, prizes: 'all'}
const scene = (distance: number) => ({player: {distance}}) as Parameters<PieceArt['update']>[1]

function pose(track: Track, spec: PieceSpec, d: number, lateral: number, speed: number, lap: number) {
  const frame = track.at(d, makeTrackFrame()), out = makePiecePose()
  const hit = airKind.pose!(track, spec, d, lateral, speed, lap, frame, out)
  return {hit, frame, out}
}
const lanes = (spec: PieceSpec) => spec.profile === 'deck' ? [3 * (Number(spec.params?.side ?? 1))] : [-4, 0, 5]

function meshes(root: T.Object3D, visibleOnly = false) {
  const found: T.Mesh[] = []
  const visit = (node: T.Object3D) => { if ((node as T.Mesh).isMesh) found.push(node as T.Mesh) }
  if (visibleOnly) root.traverseVisible(visit)
  else root.traverse(visit)
  return found
}
const triangles = (mesh: T.Mesh) => (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3
// Materials that compile to the same program: type, colour source and any
// shader patch.
const program = (m: T.Material) => [m.type, m.vertexColors, m.customProgramCacheKey === T.Material.prototype.customProgramCacheKey
  ? '' : m.customProgramCacheKey()].join(':')

test('today\'s ramps build the same decks through the air kind', () => {
  for (const track of racingTracks) for (const prizes of ['all', 'none'] as const) {
    // The great leap has tests of its own: test/great-places.test.ts.
    const ramps = courseCard(track)!.pieces.filter(p => p.kind === 'air' && p.profile !== 'cod')
    assert.ok(ramps.length && ramps.every(p => p.profile === 'ramp'), track.id)
    const built = meshes(airKind.build(track, ramps, {...day, prizes}).root)
    // The air kind also stands the masts and stone walls on the meadow.
    const ground = (x: number, z: number) => terrainFor(track).height(x, z)
    const today = meshes(makeJumpArt(track, prizes === 'all', undefined, {ground}))
    assert.equal(built.length, today.length, track.id)
    built.forEach((mesh, i) => {
      assert.deepEqual(mesh.geometry.attributes.position.array, today[i].geometry.attributes.position.array, track.id)
      assert.equal(program(mesh.material as T.Material), program(today[i].material as T.Material))
    })
  }
})

test('every profile lifts off and sets down on the road inside its span, with no step in height or pitch', () => {
  for (const {track, spec} of samples) for (const lap of [0, 1]) for (const lateral of lanes(spec)) {
    const steps = 3000, ds = spec.span / steps
    let lift = 0, pitch = 0, peak = 0
    for (let i = 0; i < steps; i++) {
      const d = spec.start + i * ds, {hit, out} = pose(track, spec, d, lateral, 33, lap)
      assert.ok(hit, spec.id)
      assert.ok(out.lift >= 0, spec.id)
      assert.ok(Math.abs(out.lift - lift) < ds + 1e-9, `${spec.id} lap ${lap + 1} lift steps at ${i}`)
      assert.ok(Math.abs(out.pitch - pitch) < .02, `${spec.id} lap ${lap + 1} pitch steps at ${i}`)
      assert.ok(out.compression >= 0 && out.compression <= 1, spec.id)
      // Off the road only where the race holds the speed floor.
      if (out.airborne) assert.equal(airKind.carry!(spec, i / steps), minJumpSpeed, spec.id + ' ' + i)
      lift = out.lift
      pitch = out.pitch
      peak = Math.max(peak, lift)
    }
    assert.ok(lift === 0 && Math.abs(pitch) < 1e-9, `${spec.id} ends on the road`)
    assert.ok(peak > 1.5 && peak < 25, `${spec.id} peaks at ${peak}`)
    assert.equal(pose(track, spec, spec.start + spec.span + 1e-6, lateral, 33, lap).hit, false)
  }
})

test('the carry floor is a fixed share of the span on both laps', () => {
  for (const {spec} of samples) {
    const held = Array.from({length: 1001}, (_, i) => airKind.carry!(spec, i / 1000))
    assert.ok(held.some(Boolean), spec.id)
    const first = held.indexOf(minJumpSpeed), last = held.lastIndexOf(minJumpSpeed)
    assert.ok(held.slice(first, last + 1).every(v => v === minJumpSpeed), spec.id + ' carries in one stretch')
    assert.equal(airKind.carry!(spec, -.01) + airKind.carry!(spec, 1.01), 0)
  }
})

function counted(values: number[]) {
  const peaks: number[] = []
  for (let i = 1; i < values.length - 1; i++) if (values[i] > values[i - 1] && values[i] >= values[i + 1] && values[i] > .5) peaks.push(values[i])
  return peaks
}
const lifts = (track: Track, spec: PieceSpec, lap: number, lateral = 0) =>
  Array.from({length: 4000}, (_, i) => pose(track, spec, spec.start + spec.span * i / 4000, lateral, 30, lap).out.lift)

test('hops count their arcs, skips shorten and trampolines climb, with more on lap two', () => {
  const skip = samples.find(s => s.spec.id.endsWith('skip'))!, bounce = samples.find(s => s.spec.id.endsWith('trampolines'))!
  const [five, seven] = [0, 1].map(lap => counted(lifts(skip.track, skip.spec, lap)))
  assert.equal(five.length, 5)
  assert.equal(seven.length, 7)
  assert.ok(five.every((h, i) => !i || h < five[i - 1]), 'each skip is lower')
  const [three, four] = [0, 1].map(lap => counted(lifts(bounce.track, bounce.spec, lap)))
  assert.deepEqual(three.map(Math.round), [4, 7, 10])
  assert.deepEqual(four.map(Math.round), [4, 7, 9, 12])
})

test('the float lands on each balloon top, and the swing carries in one arc or two', () => {
  const {track, spec} = sample('float')
  for (const lap of [0, 1]) {
    const tops = airMarks(spec, lap).slice(1, -1)
    assert.equal(tops.length, lap ? 4 : 3)
    for (const {u, y} of tops) {
      const {out} = pose(track, spec, spec.start + u * spec.span + 1e-6, 0, 30, lap)
      assert.ok(Math.abs(out.lift - y) < 1e-3 && out.compression > .45, spec.id)
    }
  }
  const swing = sample('swing')
  assert.equal(counted(lifts(swing.track, swing.spec, 0)).length, 1)
  assert.equal(counted(lifts(swing.track, swing.spec, 1)).length, 2)
})

test('the glide keeps the horizon level: a gentle descent over a swell, a lean from lateral alone', () => {
  const {track, spec} = sample('glide')
  const [, lip, , touch] = airMarks(spec, 0)
  const roll = (frame: TrackFrame) => Math.asin(-frame.right.y)
  let rolled = 0, lowest = Infinity, swell = 0
  for (let i = 0; i <= 1000; i++) {
    const u = lip.u + (touch.u - lip.u) * i / 1000, d = spec.start + u * spec.span
    for (const lateral of [-9, 0, 9]) {
      const {frame, out} = pose(track, spec, d, lateral, 30, 0)
      // Never steeper than 13 degrees, over the swell included.
      assert.ok(Math.abs(out.pitch) < .23, 'pitch ' + out.pitch)
      assert.ok(Math.abs(roll(frame)) <= glideLean + 1e-9, 'roll ' + roll(frame))
      // The road frame's right is horizontal; at the centre the car stays so.
      if (!lateral) assert.equal(frame.right.y, 0)
      if (lateral > 0) rolled = Math.max(rolled, roll(frame))
      if (lateral < 0) assert.ok(roll(frame) <= 0)
      // Lap one rises again on its way down: the swell.
      if (!lateral) {
        lowest = Math.min(lowest, out.lift)
        swell = Math.max(swell, out.lift - lowest)
      }
    }
  }
  assert.ok(rolled > glideLean - .02)
  assert.ok(lip.y >= 6 && swell > 1, 'swell ' + swell)
  for (const u of [lip.u, touch.u]) assert.ok(Math.abs(pose(track, spec, spec.start + u * spec.span, 9, 30, 0).frame.right.y) < 1e-3)
  // Lap two crests again on its thermal and still lands in the same place.
  const mid = spec.start + airMarks(spec, 1)[2].u * spec.span
  assert.ok(pose(track, spec, mid, 0, 30, 1).out.lift > pose(track, spec, mid, 0, 30, 0).out.lift + 3)
})

const deckSpec = (side: number, lane?: number): PieceSpec =>
  ({...sample('deck').spec, params: lane === undefined ? {side} : {side, lane}})

test('the deck lifts the whole ramp lane, the centre line by default, and never a car half-way', () => {
  const {track} = sample('deck')
  assert.ok(deckLane < 0, 'the held-accelerator line rides the wagons')
  for (const side of [1, -1]) for (const lane of [undefined, 1.5]) {
    const spec = deckSpec(side, lane), edge = deckEdge(spec.params).lane
    for (let i = 0; i < 600; i++) {
      const u = i / 600, d = spec.start + u * spec.span, full = airLift(track, spec, 0, u)
      const road = track.at(d, makeTrackFrame())
      for (let x = -track.width / 2; x <= track.width / 2; x += .25) {
        const {frame, out} = pose(track, spec, d, side * x, 30, 0)
        if (x < edge) assert.deepEqual([frame.position, frame.forward, out.airborne], [road.position, road.forward, false])
        else assert.ok(Math.abs(out.lift - full) < 1e-9, `${spec.id} side ${side} at ${x} m`)
      }
    }
    assert.ok(airLift(track, spec, 0, .5) > 1)
    if (lane === undefined) assert.ok(pose(track, spec, spec.start + spec.span / 2, 0, 30, 0).out.lift > 1)
  }
  assert.match(validatePiece(track, {...deckSpec(1), params: {side: 1, lane: 6}}).join(' '), /lane 6 lies outside/)
})

const ray = new T.Raycaster()
function cast(art: PieceArt, from: T.Vector3, direction: T.Vector3, far = Infinity) {
  art.root.updateMatrixWorld(true)
  ray.set(from, direction)
  ray.far = far
  const hits = ray.intersectObjects(meshes(art.root, true).filter(m => !m.name.endsWith('bulbs')), false)
  ray.far = Infinity
  return hits[0]?.point
}
const across = (track: Track, d: number, lateral: number, y = 0) => {
  const {position, right} = track.at(d, makeTrackFrame())
  return position.clone().addScaledVector(right, lateral).setY(position.y + y)
}

test('the deck draws nothing over its ground lane and stands its kicker on timber, on either side', () => {
  const {track} = sample('deck'), up = new T.Vector3(0, 1, 0), down = new T.Vector3(0, -1, 0)
  for (const side of [1, -1]) {
    const spec = deckSpec(side), edge = deckEdge(spec.params).lane, half = track.width / 2
    const art = airKind.build(track, [spec], day)
    art.update(0, scene(5), true)
    for (let s = 1; s < spec.span; s += 1) for (const x of [edge - .3, edge - 2, -half + 1])
      assert.equal(cast(art, across(track, spec.start + s, side * x, .15), up, 5), undefined, `timber over the ground lane at ${s} m, ${side * x} m`)
    const [, , kick, launch] = airMarks(spec, 0)
    const stations = trestleStations(kick.u * spec.span, launch.u * spec.span, 3)
    assert.ok(stations.length >= 2)
    for (const s of stations) {
      const lift = airLift(track, spec, 0, s / spec.span)
      const under = cast(art, across(track, spec.start + s, side * (edge + half) / 2, lift - .335), down, lift)
      assert.ok(under, `side ${side}: no trestle under the kicker at ${s} m`)
    }
  }
})

test('cues name each launch, bounce and landing at the stations the car meets them', () => {
  for (const {track, spec} of samples) for (const lap of [0, 1]) {
    const cues = airCues(spec, lap), at = (u: number) => pose(track, spec, spec.start + u * spec.span + 1e-6, 3 * Number(spec.params?.side ?? 1), 30, lap).out
    assert.equal(cues[0].name, 'launch')
    assert.equal(cues.at(-1)!.name, 'landing')
    assert.ok(cues.every((c, i) => c.at >= 0 && c.at <= 1 && (!i || c.at > cues[i - 1].at)), spec.id)
    // Back on the road at the landing; every bounce is a contact.
    assert.ok(at(cues.at(-1)!.at).lift < .05, spec.id + ' landing')
    for (const c of cues.filter(c => c.name === 'bounce')) assert.ok(at(c.at).compression > .3, spec.id + ' bounce')
  }
  assert.equal(airCues(samples.find(s => s.spec.id.endsWith('skip'))!.spec, 1).filter(c => c.name === 'bounce').length, 6)
  assert.deepEqual(airKind.cues, [{name: 'launch', at: .235}, {name: 'landing', at: .9}])
})

test('every visible bulb hangs on structure drawn on the same lap', () => {
  for (const {track, spec} of samples) {
    const art = airKind.build(track, [spec], day)
    for (const distance of [5, track.length + 5]) {
      art.update(0, scene(distance), true)
      const drawn = meshes(art.root, true), bulbs = drawn.filter(m => m.name.endsWith('bulbs'))
      const frame = drawn.filter(m => !bulbs.includes(m)).flatMap(m => {
        const p = m.geometry.attributes.position
        return Array.from({length: p.count}, (_, i) => new T.Vector3().fromBufferAttribute(p, i))
      })
      for (const mesh of bulbs) {
        const p = mesh.geometry.attributes.position
        for (let i = 0; i < p.count; i += 24) {
          const centre = new T.Vector3()
          for (let k = 0; k < 24; k++) centre.add(new T.Vector3().fromBufferAttribute(p, i + k))
          centre.divideScalar(24)
          assert.ok(frame.some(v => v.distanceTo(centre) < 2), `${spec.id} lap ${distance > track.length ? 2 : 1}: a bulb in mid-air`)
        }
      }
    }
  }
})

test('the validator names out-of-range spans and settings and passes every sample', () => {
  for (const {track, spec} of samples) assert.deepEqual(validatePiece(track, spec), [], spec.id)
  const {track} = sample('glide')
  const glide = sample('glide').spec
  const problem = (change: Partial<PieceSpec>) => validatePiece(track, {...glide, ...change}).join(' ')
  assert.match(problem({span: 600}), /spans 100-500/)
  assert.match(problem({params: {height: 40}}), /height 40 lies outside/)
  assert.match(problem({params: {wings: 2}}), /wings is not an air setting/)
  assert.match(problem({lap2: {height: 9}}), /lap-two setting height/)
  assert.match(problem({profile: 'lift', span: 300, lap2: {height: 9}}), /lap-two setting height/)
  assert.match(problem({profile: 'hops', span: 160, params: {count: 8}, lap2: undefined}), /arc under 20 m/)
  assert.match(problem({profile: 'hops', span: 300, params: {count: 2.5}, lap2: undefined}), /count 2.5/)
  assert.match(problem({profile: 'deck', span: 200, params: {side: 0}, lap2: undefined}), /side -1 or 1/)
  assert.match(problem({profile: 'big', span: 190, lap2: {apex: 15}}), /lap-two setting apex/)
})

test('each profile\'s art stays inside its budget row, and the kind\'s row covers them all', () => {
  const rows = Object.values(airBudgets)
  for (const key of ['draws', 'triangles', 'programs'] as const)
    assert.equal(airKind.budget[key], Math.max(...rows.map(r => r[key])), key)
  assert.ok(rows.every(r => r.draws <= 3))
  // The samples, and the longest and tallest piece each profile allows.
  const brekka = circuit('brekka'), largest = ([profile, span, params, lap2]: [string, number, PieceSpec['params'], PieceSpec['lap2']?]) =>
    ({track: brekka, spec: {id: 'brekka.largest-' + profile, kind: 'air', profile, start: 100, span, params, lap2} as PieceSpec})
  const extremes = ([
    ['ramp', 160, undefined], ['big', 240, {apex: 20}], ['glide', 500, {height: 24}, {thermal: 8}], ['hops', 450, {count: 8, first: 14, last: 14}, {count: 8}],
    ['swing', 160, {height: 12, carrier: 'mitten'}, {count: 2}], ['lift', 450, {height: 18}], ['float', 420, {count: 5, first: 16, last: 18}, {count: 5}],
    ['deck', 320, {side: -1, deck: 3}],
  ] as [string, number, PieceSpec['params'], PieceSpec['lap2']?][]).map(largest)
  for (const {spec} of extremes) assert.deepEqual(validatePiece(brekka, spec), [], spec.id)
  for (const {track, spec} of [...samples, ...extremes]) {
    const art = airKind.build(track, [spec], day), row = airBudgets[spec.profile as keyof typeof airBudgets]
    for (const distance of [10, track.length + 10]) {
      art.update(0, scene(distance), true)
      const drawn = meshes(art.root, true)
      assert.ok(drawn.length <= row.draws, spec.id + ' draws')
      const count = drawn.reduce((n, mesh) => n + triangles(mesh), 0)
      assert.ok(count <= row.triangles, `${spec.id} draws ${count} triangles`)
      assert.ok(new Set(drawn.map(m => program(m.material as T.Material))).size <= row.programs, spec.id + ' programs')
    }
  }
})

test('each new profile\'s art is tagged for the director, and today\'s ramp decks are not', () => {
  for (const {track, spec} of samples) {
    const art = airKind.build(track, [spec], day)
    const tagged: T.Object3D[] = []
    art.root.traverse(node => { if (node.userData.piece !== undefined) tagged.push(node) })
    // Ramps have no node of their own; a big jump's flags and mat do, while
    // its deck stays in the shared jump art.
    if (spec.profile === 'ramp') assert.equal(tagged.length, 0, spec.id)
    else assert.deepEqual(tagged.map(node => node.userData.piece), [spec.id], spec.id)
    assert.ok(tagged.every(node => node.parent === art.root && meshes(node).length > 0), spec.id)
  }
})

test('every air node and material is attached before the line-up and the same at the finish', () => {
  const byTrack = new Map<Track, PieceSpec[]>()
  for (const {track, spec} of samples) byTrack.set(track, [...(byTrack.get(track) ?? courseCard(track)!.pieces.filter(p => p.kind === 'air' && p.profile !== 'cod')), spec])
  for (const [track, specs] of byTrack) {
    const art = airKind.build(track, specs, day)
    const ledger = () => {
      const nodes: string[] = [], materials = new Set<string>()
      art.root.traverse(node => {
        nodes.push(node.uuid)
        const material = (node as T.Mesh).material as T.Material | undefined
        if (material) materials.add(material.uuid)
      })
      return {nodes, materials: [...materials]}
    }
    const lineUp = ledger()
    for (const d of [0, 500, track.length + 40, 2 * track.length - 1, 2 * track.length + 5]) art.update(1 / 60, scene(d), true)
    art.reset()
    assert.deepEqual(ledger(), lineUp, track.id)
    // Lap two's variants hang in the tree, hidden, from the start.
    const variants = meshes(art.root).filter(m => m.name.endsWith('lap two'))
    assert.equal(variants.length, specs.filter(s => s.lap2 && s.profile !== 'big').length, track.id)
    assert.ok(variants.every(m => !m.visible))
    art.update(0, scene(track.length + 1), true)
    assert.ok(variants.every(m => m.visible))
  }
})

test('the drawn surface sits under the wheels where the car rides on timber or canvas', () => {
  const ray = new T.Raycaster(), down = new T.Vector3(0, -1, 0)
  const surface = (art: PieceArt, x: number, y: number, z: number) => {
    art.root.updateMatrixWorld(true)
    ray.set(new T.Vector3(x, y, z), down)
    const hits = ray.intersectObjects(meshes(art.root, true).filter(m => !m.name.endsWith('bulbs')), false)
    return hits[0]?.point.y
  }
  const checks: [string, number[], number][] = [['glide', [.03, .06, .09], 0], ['lift', [.1, .4, .7, .85], 0], ['float', [], 0],
    ...[0, .5, 1, 1.5, 2, 4].map(lateral => ['deck', [.08, .3, .6, .72], lateral] as [string, number[], number])]
  for (const [profile, fractions, lateral] of checks) {
    const {track, spec} = sample(profile)
    const art = airKind.build(track, [spec], day)
    art.update(0, scene(5), true)
    const stations = profile === 'float' ? airMarks(spec, 0).slice(1, -1).map(m => m.u) : fractions
    for (const u of stations) {
      const d = spec.start + u * spec.span, {frame, out} = pose(track, spec, d, lateral, 30, 0)
      const {position, right} = track.at(d, makeTrackFrame())
      const wheel = position.clone().addScaledVector(right, lateral)
      const top = surface(art, wheel.x, frame.position.y + 2.5, wheel.z)
      assert.ok(top !== undefined && Math.abs(top - frame.position.y) < .15, `${spec.id} at ${u}: ${top} against ${frame.position.y} (lift ${out.lift})`)
    }
  }
})
