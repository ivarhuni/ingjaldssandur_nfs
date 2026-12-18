import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { courseCard } from '../src/course-cards'
import { airKind } from '../src/piece-air'
import { bridgeFoot, deckStyles, rippleCues, rippleKind, rippleLayout, rippleLift, rippleSurface, shortestHump, steepest } from '../src/piece-ripple'
import { reaches, rippleBudgets } from '../src/piece-ripple-art'
import { cuesOf } from '../src/set-piece-cues'
import { makePiecePose, validatePiece, type ArtContext, type PieceArt, type PieceSpec } from '../src/set-piece'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

const circuit = (id: string) => racingTracks.find(t => t.id === id)!
const samples = rippleKind.samples!.map(({track, spec}) => ({track: circuit(track), spec}))
const sample = (name: string) => samples.find(s => s.spec.id.endsWith('sample-' + name))!
const day: ArtContext = {light: 'day', winter: false, prizes: 'all'}
// The view's driver at `player` and every racer's race distance.
const scene = (player: number, racers: readonly number[] = [player]) =>
  ({player: {distance: player}, racers: racers.map(distance => ({distance}))}) as unknown as Parameters<PieceArt['update']>[1]

function pose(track: Track, spec: PieceSpec, d: number, lateral: number, speed: number, lap: number) {
  const frame = track.at(d, makeTrackFrame()), out = makePiecePose()
  const hit = rippleKind.pose!(track, spec, d, lateral, speed, lap, frame, out)
  return {hit, frame, out}
}
// The widest a car's centre and its wheels reach across the road
// (src/race.ts Driver.limit, a motorbike's centre and a car's wheels).
const reach = (track: Track) => ({centre: track.width / 2 + .77, wheels: track.width / 2 + 1.05})

function meshes(root: T.Object3D, visibleOnly = false) {
  const found: T.Mesh[] = []
  const visit = (node: T.Object3D) => { if ((node as T.Mesh).isMesh) found.push(node as T.Mesh) }
  if (visibleOnly) root.traverseVisible(visit)
  else root.traverse(visit)
  return found
}
const triangles = (mesh: T.Mesh) => (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3
// What decides the compiled program for these materials.
const program = (m: T.Material) => [m.type, m.vertexColors, m.transparent, m.side, (m as T.MeshStandardMaterial).flatShading,
  m.customProgramCacheKey === T.Material.prototype.customProgramCacheKey ? '' : m.customProgramCacheKey()].join(':')

function counted(values: number[], floor = .2) {
  const peaks: number[] = []
  for (let i = 1; i < values.length - 1; i++) if (values[i] > values[i - 1] && values[i] >= values[i + 1] && values[i] > floor) peaks.push(values[i])
  return peaks
}
const lifts = (spec: PieceSpec, lap: number, n = 4000) => Array.from({length: n}, (_, i) => rippleLift(spec, lap, spec.span * i / n))

test('every sample rides one smooth surface on both laps, the same at every lateral, and never leaves it', () => {
  assert.equal(rippleKind.carry, undefined)
  for (const {track, spec} of samples) for (const lap of [0, 1]) {
    const {centre} = reach(track), steps = 2000, ds = spec.span / steps
    for (const lateral of [-centre, 0, centre]) {
      let lift = 0, pitch = 0, peak = 0
      for (let i = 0; i < steps; i++) {
        const d = spec.start + i * ds, {hit, out} = pose(track, spec, d, lateral, 33, lap)
        assert.ok(hit, spec.id)
        assert.equal(out.airborne, false)
        assert.ok(out.lift >= 0, spec.id)
        assert.equal(out.lift, rippleLift(spec, lap, d - spec.start), spec.id + ' lift is the drawn surface')
        assert.ok(Math.abs(out.lift - lift) <= ds * steepest + 1e-9, `${spec.id} lap ${lap + 1} lift steps at ${i}`)
        assert.ok(Math.abs(out.pitch - pitch) < .01, `${spec.id} lap ${lap + 1} pitch steps at ${i}`)
        assert.ok(out.compression >= 0 && out.compression <= 1, spec.id)
        lift = out.lift
        pitch = out.pitch
        peak = Math.max(peak, lift)
      }
      assert.ok(lift < 1e-3 && Math.abs(pitch) < 1e-3, `${spec.id} ends on the road`)
      assert.ok(peak > .5 && peak < 3.5, `${spec.id} peaks at ${peak}`)
      assert.equal(pose(track, spec, spec.start + spec.span + 1e-6, lateral, 33, lap).hit, false)
    }
  }
  // The suspension squashes in the hollows, harder at speed.
  const {track, spec} = sample('rollers'), trough = spec.start + rippleLayout(spec, 0).humps[1][0]
  const slow = pose(track, spec, trough, 0, 15, 0).out.compression, fast = pose(track, spec, trough, 0, 30, 0).out.compression
  assert.ok(slow > .05 && fast > slow, slow + ' ' + fast)
})

test('humps count their crests, and lap two rides them higher', () => {
  const tussocks = sample('tussocks').spec, rollers = sample('rollers').spec
  assert.deepEqual(counted(lifts(tussocks, 0)).map(h => +h.toFixed(2)), new Array(6).fill(.7))
  assert.deepEqual(counted(lifts(tussocks, 1)).map(h => +h.toFixed(2)), new Array(6).fill(1))
  assert.deepEqual(counted(lifts(rollers, 0)).map(h => +h.toFixed(2)), [1.4, 1.4, 1.4])
  assert.deepEqual(counted(lifts(rollers, 1)), counted(lifts(rollers, 0)))
  for (const spec of [tussocks, rollers]) for (const lap of [0, 1]) {
    const {humps} = rippleLayout(spec, lap)
    assert.ok(humps.every(([a, b], i) => b - a >= shortestHump && (!i || a === humps[i - 1][1])), spec.id + ' back to back')
  }
})

test('deck styles: arches hop, the seesaw tips at its pivot, rafts dip, and only lap two kicks', () => {
  const arch = sample('driftwood').spec
  assert.deepEqual(counted(lifts(arch, 0)).map(h => +h.toFixed(2)), [1.6, 1.6, 1.6])
  const [, middle] = rippleLayout(arch, 1).bridges
  assert.equal(middle.shape, 'tent')
  assert.deepEqual(rippleLayout(arch, 1).bridges.map(b => b.shape), ['arch', 'tent', 'arch'])
  const seesaw = sample('seesaw').spec, {pivot, height} = rippleLayout(seesaw, 0).bridges[0]
  const top = lifts(seesaw, 0).indexOf(Math.max(...lifts(seesaw, 0))) * seesaw.span / 4000
  assert.ok(Math.abs(top - pivot!) < .5 && rippleLift(seesaw, 0, pivot!) > height - .6, 'the seesaw peaks at its pivot')
  // Lap two: a lip near the far bank.
  assert.equal(counted(lifts(seesaw, 0)).length, 1)
  assert.equal(counted(lifts(seesaw, 1)).length, 2)
  const rafts = sample('rafts').spec
  for (const {a, b, height, dip} of rippleLayout(rafts, 0).bridges) {
    const mid = rippleLift(rafts, 0, (a + b) / 2)
    assert.ok(Math.abs(mid - (height - dip!)) < 1e-9 && rippleLift(rafts, 0, a + 8) > mid + .1, 'each raft dips in its middle')
  }
  const tumble = sample('tumbledown').spec, [deck] = rippleLayout(tumble, 1).bridges
  assert.ok(Math.max(...lifts(tumble, 0)) < 1 + 1e-9)
  assert.ok(Math.max(...lifts(tumble, 1)) > 2 && deck.kicker!.a < rippleLayout(tumble, 1).gap![0] && deck.kicker!.b > rippleLayout(tumble, 1).gap![1])
  for (const style of ['accordion', 'light'] as const) assert.equal(rippleLayout(sample(style).spec, 0).bridges[0].shape, 'plateau')
  assert.deepEqual([...deckStyles].sort(), samples.filter(s => s.spec.profile === 'deck').map(s => String(s.spec.params!.style)).sort())
})

test('cues name each hump, board, tip, dip, kick and the way ashore where the car meets them', () => {
  for (const {spec} of samples) for (const lap of [0, 1]) {
    const cues = rippleCues(spec, lap), lift = (c: {at: number}) => rippleLift(spec, lap, c.at * spec.span)
    assert.ok(cues.length, spec.id)
    assert.ok(cues.every((c, i) => c.at >= 0 && c.at <= 1 && (!i || c.at >= cues[i - 1].at)), spec.id)
    for (const c of cues) {
      if (c.name === 'board' || c.name === 'ashore') assert.ok(lift(c) < 1e-6 && rippleLift(spec, lap, c.at * spec.span + (c.name === 'board' ? 6 : -6)) > .1, spec.id + ' ' + c.name)
      else {
        // Humps, tips, dips and kicks sit where the surface turns.
        assert.ok(Math.abs(rippleSurface(spec, lap, c.at * spec.span).slope) < .03, spec.id + ' ' + c.name)
      }
    }
    if (spec.profile === 'humps') assert.equal(cues.length, rippleLayout(spec, lap).humps.length)
    const kicks = cues.filter(c => c.name === 'kick').length
    assert.equal(kicks, lap && (spec.lap2?.gap || spec.lap2?.hop) ? 1 : 0, spec.id)
  }
  assert.deepEqual(rippleKind.cues, [{name: 'board', at: 0}, {name: 'ashore', at: 1}])
  // The race places each piece's own cues on the lap.
  for (const {spec} of samples) for (const lap of [0, 1])
    assert.deepEqual(cuesOf(spec, lap).map(c => [c.name, c.at]), rippleCues(spec, lap).map(c => [c.name, spec.start + c.at * spec.span]), spec.id)
})

test('the validator names out-of-range settings, steep or short humps and misplaced bridges, and passes every sample', () => {
  for (const {track, spec} of samples) assert.deepEqual(validatePiece(track, spec), [], spec.id)
  const {track} = sample('rollers')
  const humps = sample('rollers').spec, deck = sample('accordion').spec
  const problem = (base: PieceSpec, change: Partial<PieceSpec>) => validatePiece(track, {...base, ...change}).join(' ')
  assert.match(problem(humps, {span: 260}), /spans 100-220/)
  assert.match(problem(humps, {params: {count: 9}}), /count 9 lies outside/)
  assert.match(problem(humps, {params: {count: 8}, span: 120}), /humps under 16 m/)
  assert.match(problem(humps, {params: {count: 5, height: 1.4}, span: 120}), /climbs a slope/)
  assert.match(problem(humps, {params: {style: 'arch'}}), /humps take no style/)
  assert.match(problem(humps, {params: {count: 5, height: 1.1}, span: 100}), /bends 0\.07\d a metre, want 0\.058/)
  assert.match(problem(deck, {span: 50, params: {style: 'raft', length: 16}}), /bends 0\.\d+ a metre/)
  assert.match(problem(humps, {lap2: {gap: 8}}), /lap-two setting gap is not a ripple setting/)
  assert.match(problem(deck, {params: {style: 'bouncy'}}), /style bouncy is not one of/)
  assert.match(problem(deck, {lap2: {gap: 8}}), /accordion deck takes no lap-two gap/)
  assert.match(problem(deck, {params: {style: 'arch', height: 3, length: 30}}), /climbs a slope/)
  assert.match(problem(deck, {params: {style: 'arch', count: 2, at3: 50}}), /at3 names a bridge past its count/)
  assert.match(problem(deck, {params: {style: 'raft', count: 2, length: 40, at1: 30, at2: 60}}), /bridge 2 overlaps bridge 1/)
  assert.match(problem(deck, {params: {style: 'arch', length: 120}}), /bridge 1 leaves the span/)
  assert.match(problem(deck, {span: 60, params: {style: 'tumble', length: 30}, lap2: {gap: 16}}), /gap and its kicker overrun/)
  assert.match(problem(deck, {params: {style: 'arch', count: 2}, lap2: {seesaw: 3}}), /seesaw names bridge 3 of 2/)
})

const down = new T.Vector3(0, -1, 0), ray = new T.Raycaster()
function surfaceAt(art: PieceArt, x: number, y: number, z: number) {
  ray.set(new T.Vector3(x, y, z), down)
  return ray.intersectObjects(meshes(art.root, true), false)[0]?.point.y
}

// Wheel stations from a car's centre, out to the longest chassis
// (src/road-contact.ts: 1.7 m ahead, 1.33 m behind).
const chassis = [-1.33, -1.15, 0, 1.3, 1.7]

test('the wheels meet drawn timber or canvas wherever the pose puts them, a pack of cars included', () => {
  for (const {track, spec} of samples) for (const lap of [0, 1]) {
    const art = rippleKind.build(track, [spec], day), {wheels} = reach(track), L = track.length
    for (let u = .01; u < 1; u += .06) {
      const d = spec.start + u * spec.span, pack = [d, d - 9, d + 23, d - 61]
      art.update(1 / 60, scene(lap * L + d, pack.map(r => lap * L + r)), true)
      art.root.updateMatrixWorld(true)
      for (const car of pack) for (const off of chassis) {
        const s = car + off - spec.start
        if (s < 0 || s >= spec.span) continue
        const frame = track.at(car + off, makeTrackFrame()), expected = frame.position.y + rippleLift(spec, lap, s)
        for (const lateral of [-wheels, 0, wheels]) {
          const at = frame.position.clone().addScaledVector(frame.right, lateral)
          const top = surfaceAt(art, at.x, expected + 3, at.z)
          // On the run-in and run-out the car is on the base road itself, and
          // nothing may stand on it.
          if (rippleLift(spec, lap, s) < .02 && (top === undefined || top < expected + .15)) continue
          assert.ok(top !== undefined && Math.abs(top - expected) < .15,
            `${spec.id} lap ${lap + 1}: surface ${top?.toFixed(2)} against ${expected.toFixed(2)} at ${s.toFixed(1)} m, ${lateral} m`)
        }
        if (!off) assert.ok(Math.abs(pose(track, spec, car, 0, 30, lap).frame.position.y - expected) < 1e-9)
      }
    }
  }
})

test('a ghost alone shapes the moving parts under its wheels, as a racer does', () => {
  for (const {track, spec} of samples) {
    const art = rippleKind.build(track, [spec], day), {wheels} = reach(track)
    for (let u = .01; u < 1; u += .06) {
      // The ghost is drawn up to 400 m ahead of the player: here 120 m.
      const ghost = spec.start + u * spec.span, player = ghost - 120
      art.update(1 / 60, scene(player), true, ghost)
      art.root.updateMatrixWorld(true)
      for (const off of chassis) {
        const s = ghost + off - spec.start
        if (s < 0 || s >= spec.span || rippleLift(spec, 0, s) < .02) continue
        const frame = track.at(ghost + off, makeTrackFrame()), expected = frame.position.y + rippleLift(spec, 0, s)
        for (const lateral of [-wheels, 0, wheels]) {
          const at = frame.position.clone().addScaledVector(frame.right, lateral)
          const top = surfaceAt(art, at.x, expected + 3, at.z)
          assert.ok(top !== undefined && Math.abs(top - expected) < .15,
            `${spec.id}: under the ghost ${top?.toFixed(2)} against ${expected.toFixed(2)} at ${s.toFixed(1)} m, ${lateral} m`)
        }
      }
    }
    // No ghost drawn: only the racers shape the parts.
    art.update(1 / 60, scene(spec.start - 120), true, NaN)
  }
})

// The lowest and highest drawn point of the visible timber over a stretch.
function heights(art: PieceArt, track: Track, spec: PieceSpec, s0: number, s1: number) {
  let low = Infinity, high = -Infinity
  for (let s = s0; s <= s1; s += .5) {
    const {position} = track.at(spec.start + s, makeTrackFrame())
    const top = surfaceAt(art, position.x, position.y + 40, position.z)
    if (top === undefined) { low = -Infinity; continue }
    low = Math.min(low, top - position.y)
    high = Math.max(high, top - position.y)
  }
  return {low, high}
}

test('moving parts: planks fall behind the last car, bellows and light open ahead, the seesaw tips in time', () => {
  // Half a lap away from the piece, still on lap one.
  const far = (track: Track, spec: PieceSpec) => (spec.start + track.length / 2) % track.length
  {
    const {track, spec} = sample('tumbledown'), art = rippleKind.build(track, [spec], day), [{a, b, ramp}] = rippleLayout(spec, 0).bridges
    art.update(0, scene(spec.start + a + 30), true)
    art.root.updateMatrixWorld(true)
    // Planks stand under and ahead of the car, and up to two car lengths behind.
    assert.ok(heights(art, track, spec, a + 21, b - ramp).low > .5, 'standing ahead')
    // Behind the only car, more than 40 m back, they lie in the gorge.
    // Vertices of the drawn timber deep in the gorge, below every footing.
    const road = Math.min(...[0, .5, 1].map(u => track.at(spec.start + u * spec.span).position.y))
    const sunk = () => meshes(art.root, true).reduce((n, m) => {
      const y = m.geometry.attributes.position
      for (let i = 0; i < y.count; i++) if (y.getY(i) < road - 15) n++
      return n
    }, 0)
    art.update(0, scene(spec.start + a - 5), true)
    assert.equal(sunk(), 0)
    art.update(0, scene(spec.start + b + 45), true)
    const planks = Math.floor((b - a) / 1.6)
    assert.ok(sunk() > 20 * planks, 'fallen behind: ' + sunk())
    // A car coming round again stands them up before it can see them.
    art.update(0, scene(spec.start + b + 45, [spec.start + b + 45, track.length + spec.start - 400]), true)
    assert.equal(sunk(), 0, 'standing again')
  }
  {
    const {track, spec} = sample('accordion'), art = rippleKind.build(track, [spec], day), [bridge] = rippleLayout(spec, 0).bridges
    const a = bridge.a - bridgeFoot(bridge), b = bridge.b + bridgeFoot(bridge), L = b - a
    const tops = (s0: number, s1: number) => {
      art.root.updateMatrixWorld(true)
      const found: (number | undefined)[] = []
      for (let s = s0; s <= s1; s += .5) {
        const {position} = track.at(spec.start + s, makeTrackFrame())
        const top = surfaceAt(art, position.x, position.y + 40, position.z)
        found.push(top === undefined ? undefined : top - position.y - rippleLift(spec, 0, s))
      }
      return found
    }
    // Between cars the bellows stand folded up on the near bank, taller
    // than a car, and nothing spans the river.
    art.update(0, scene(far(track, spec)), true)
    assert.ok(Math.max(...tops(a + .5, a + .08 * L).map(y => y ?? -Infinity)) > 1.5, 'folded on the bank')
    assert.ok(tops(a + .2 * L, b - 1).every(y => y === undefined), 'nothing across between cars')
    // Mid-stretch the whole bridge moves as one: part way over, no far end.
    art.update(0, scene(spec.start + a - reaches.bellows.lead - reaches.bellows.soft / 2), true)
    assert.ok(tops(a + .2 * L, a + .3 * L).some(y => y !== undefined) && tops(b - 4, b - 1).every(y => y === undefined), 'stretching')
    // Open bank to bank before a car is 60 m from the near bank.
    art.update(0, scene(spec.start + a - reaches.bellows.lead + .5), true)
    assert.ok(tops(a + .5, b - .5).every(y => y !== undefined && Math.abs(y) < .05), 'open before the car is 60 m out')
  }
  {
    const {track, spec} = sample('seesaw'), art = rippleKind.build(track, [spec], day), [{a, b, pivot, height}] = rippleLayout(spec, 0).bridges
    art.update(0, scene(far(track, spec)), true)
    art.root.updateMatrixWorld(true)
    assert.ok(heights(art, track, spec, b - 3, b - 2).high > 2 * height - .5, 'the far end in the air between cars')
    art.update(0, scene(spec.start + pivot! - reaches.tip.lead), true)
    art.root.updateMatrixWorld(true)
    assert.ok(heights(art, track, spec, b - 3, b - 2).high < .6, 'down before the car reaches the pivot')
    void a
  }
  {
    const {track, spec} = sample('light'), art = rippleKind.build(track, [spec], day), [{a, b}] = rippleLayout(spec, 0).bridges
    const lit = () => meshes(art.root, true).filter(m => m.name.endsWith('bulbs'))
    art.update(0, scene(far(track, spec)), true)
    art.root.updateMatrixWorld(true)
    // Only the outline glows: rays down the middle of the deck meet nothing.
    for (let s = a + 2; s < b - 2; s += 3) {
      const {position} = track.at(spec.start + s, makeTrackFrame())
      assert.equal(surfaceAt(art, position.x, position.y + 40, position.z), undefined, 'no plank lit between cars')
    }
    assert.ok(lit().length === 1)
    // The outline reads from 90 m: both deck edges, a third of a metre
    // wide, run bank to bank.
    const edge = track.width / 2 + 1.53 - .17
    for (let s = a + .5; s < b - .5; s += 1) for (const side of [-1, 1]) {
      const {position, right} = track.at(spec.start + s, makeTrackFrame())
      const at = position.clone().addScaledVector(right, side * edge)
      assert.ok(surfaceAt(art, at.x, position.y + 40, at.z) !== undefined, 'outline edge at ' + s)
    }
    art.update(0, scene(spec.start + a + 20), true)
    art.root.updateMatrixWorld(true)
    assert.ok(heights(art, track, spec, a + 18, a + 20 + reaches.light.lead).low > .5, 'lit under and ahead of the car')
  }
  // Motion off: every part keeps its driven shape.
  for (const {track, spec} of samples) {
    const art = rippleKind.build(track, [spec], day)
    art.update(0, scene(far(track, spec)), false)
    art.root.updateMatrixWorld(true)
    for (const s of [.2, .5, .8].map(u => u * spec.span)) {
      const {position} = track.at(spec.start + s, makeTrackFrame())
      const top = surfaceAt(art, position.x, position.y + 40, position.z)
      assert.ok(top !== undefined && Math.abs(top - position.y - rippleLift(spec, 0, s)) < .15, spec.id + ' at rest with Motion off')
    }
  }
})

test('every ripple node and material is attached before the line-up, and lap two swaps both draws', () => {
  for (const {track, spec} of samples) {
    const art = rippleKind.build(track, [spec], day)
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
    assert.equal(lineUp.materials.length, 2)
    const L = track.length
    for (const d of [0, spec.start, spec.start + spec.span / 2, L + spec.start + 5, 2 * L - 1]) art.update(1 / 60, scene(d), true)
    art.reset()
    assert.deepEqual(ledger(), lineUp, spec.id)
    const second = meshes(art.root).filter(m => m.name.includes('lap two'))
    assert.equal(second.length, spec.lap2 ? 2 : 0, spec.id)
    assert.ok(second.every(m => !m.visible))
    art.update(0, scene(L + spec.start - 50), true)
    const drawn = meshes(art.root, true)
    assert.equal(drawn.length, 2)
    if (spec.lap2) assert.deepEqual(drawn, second, spec.id + ' lap two draws its own timber and bulbs')
  }
})

test('each profile\'s art stays inside its budget row, and no program is new', () => {
  const rows = Object.values(rippleBudgets)
  for (const key of ['draws', 'triangles', 'programs'] as const)
    assert.equal(rippleKind.budget[key], Math.max(...rows.map(r => r[key])), key)
  const brekka = circuit('brekka')
  const largest = (profile: string, span: number, params: PieceSpec['params'], lap2?: PieceSpec['lap2']) =>
    ({track: brekka, spec: {id: 'brekka.largest-' + profile, kind: 'ripple', profile, start: 100, span, params, lap2} as PieceSpec})
  const extremes = [
    largest('humps', 220, {count: 8, height: 1.4}, {count: 8, height: 1.6}),
    largest('humps', 220, {count: 2, height: 1.4}, {count: 7, height: 1.6}),
    ...deckStyles.map(style => largest('deck', 240, {style}, {arch: {seesaw: 1}, tumble: {gap: 16}, seesaw: {hop: 1}}[style as string])),
    ...deckStyles.map(style => largest('deck', 240, {style, count: 3}, {arch: {seesaw: 2}, tumble: {gap: 16}, seesaw: {hop: 1}}[style as string])),
  ]
  for (const {spec} of extremes) assert.deepEqual(validatePiece(brekka, spec), [], spec.id + ' ' + spec.params!.style)
  const air = meshes(airKind.build(brekka, [airKind.samples![0].spec], day).root).map(m => program(m.material as T.Material))
  for (const {track, spec} of [...samples, ...extremes]) {
    const art = rippleKind.build(track, [spec], day), row = rippleBudgets[spec.profile as keyof typeof rippleBudgets]
    for (const distance of [spec.start - 20, track.length + spec.start - 20]) {
      art.update(0, scene(distance), true)
      const drawn = meshes(art.root, true)
      assert.ok(drawn.length <= row.draws, spec.id + ' draws')
      const count = drawn.reduce((n, mesh) => n + triangles(mesh), 0)
      assert.ok(count <= row.triangles, `${spec.id} ${String(spec.params?.style ?? '')} draws ${count} triangles`)
      for (const mesh of drawn) assert.ok(air.includes(program(mesh.material as T.Material)), spec.id + ' compiles the air kind\'s program')
    }
  }
  assert.equal(rippleKind.budget.programs, 0)
})

test('each piece\'s art is tagged for the director\'s culling', () => {
  const {track} = sample('rollers'), specs = samples.filter(s => s.track === track).map(s => s.spec)
  const art = rippleKind.build(track, specs, day)
  assert.deepEqual(art.root.children.map(child => child.userData.piece), specs.map(s => s.id))
})

test('the kind keeps the chase camera and marks its pieces as off the gravel', () => {
  assert.equal(rippleKind.camera, undefined)
  assert.deepEqual(rippleKind.flags, {bumper: 'allow', offSurface: true})
  assert.equal(rippleKind.visibleWithin, undefined)
  assert.ok(!rippleKind.stub && !rippleKind.pads)
  for (const track of racingTracks) assert.ok(courseCard(track)!.pieces.every(p => p.kind !== 'ripple'))
})
