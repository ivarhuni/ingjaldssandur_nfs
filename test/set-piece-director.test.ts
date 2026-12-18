import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3, type Material, type Object3D } from 'three'
import { jumpLip } from '../src/race-jumps'
import { loopStations } from '../src/race-loops'
import { raceStunts } from '../src/race-stunts'
import type { PieceSpec } from '../src/set-piece'
import { CueWatch, crossedCue, cuesOf, pieceCues, type PieceCue } from '../src/set-piece-cues'
import { airCues, airKind } from '../src/piece-air'
import { coursePieces, directCamera, glyphMarks, makeLens, minimapGlyphs, makeRide, PieceCulling, pieceGlyph, pieceShot, rideAt,
  splitShare, takeoverWeight, type Ride, type Shot } from '../src/set-piece-director'
import { stuntCourse } from '../src/stunt-course'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'
import type { SceneState } from '../src/replay'

const brekka = racingTracks.find(t => t.id === 'brekka')!
const spec = (profile: string, kind: PieceSpec['kind'] = 'air', start = 1450, span = 190): PieceSpec =>
  ({id: 'brekka.test-' + profile, kind, profile, start, span})

test('each piece asks for its shot by kind and profile', () => {
  const shots: [PieceSpec, Shot | undefined][] = [
    [spec('ramp'), 'pullback'], [spec('loop', 'orbit'), 'side'], [spec('big'), 'hero'], [spec('glide'), 'wide'],
    [spec('wall', 'bank'), 'kerb'], [spec('tunnel', 'dress'), 'push'], [spec('humps', 'ripple'), undefined],
    [spec('splash', 'ford'), undefined],
  ]
  for (const [piece, shot] of shots) assert.equal(pieceShot(piece), shot, piece.profile)
  const ride = makeRide()
  rideAt(brekka, 20, ride)
  assert.deepEqual(ride, {spec: undefined, shot: undefined, side: false, chase: false, level: false})
  rideAt(undefined, raceStunts(brekka).loops[0].start + 30, ride)
  assert.equal(ride.side, false)
})

type Style = 'stage' | 'lan'
// The two callers' lenses. The stage aims from the lifted car with no
// raise left to apply; the LAN client builds eye and target on the base
// road and lets the director raise them by the lift. `here` is the
// displayed, lifted car in both.
function aimed(ride: Ride, distance: number, motion: boolean, split: boolean, bumper = false, lift = 0, style: Style = 'stage',
               track: Track = brekka) {
  const road = track.at(distance)
  const here = road.position.clone()
  here.y += lift
  const base = style === 'stage' ? here : road.position
  const eye = base.clone().addScaledVector(road.forward, -6.5), target = base.clone().addScaledVector(road.forward, 12)
  eye.y += 2.7
  const chase = eye.clone()
  const fov = directCamera(track, distance, ride, Object.assign(makeLens(), {here, eye, target, forward: road.forward,
    right: road.right, lift, pitch: lift ? .1 : 0, raise: style === 'lan' ? lift : 0, bumper, rider: false, reach: 1.7,
    split, motion}))
  return {eye, target, fov, chase, here}
}

test('a takeover moves the lens from the chase and gives it back, never cutting', () => {
  for (const [profile, kind] of [['big', 'air'], ['glide', 'air'], ['tunnel', 'dress'], ['wall', 'bank']] as const) {
    const piece = spec(profile, kind), shot = pieceShot(piece)!
    let previous = 0, peak = 0
    for (let d = piece.start - 5; d <= piece.start + piece.span + 5; d += .25) {
      const weight = takeoverWeight(brekka, piece, shot, d)
      assert.ok(Math.abs(weight - previous) < .02, profile + ' steps at ' + d)
      previous = weight
      peak = Math.max(peak, weight)
    }
    assert.equal(peak, 1, profile)
    assert.equal(takeoverWeight(brekka, piece, shot, piece.start), 0)
    assert.equal(takeoverWeight(brekka, piece, shot, piece.start + piece.span), 0)
    // A lap on, the same station gives the same weight.
    const middle = piece.start + piece.span * .4
    assert.equal(takeoverWeight(brekka, piece, shot, middle + brekka.length), takeoverWeight(brekka, piece, shot, middle))
    const ride: Ride = {spec: piece, shot, side: false, chase: false, level: shot === 'wide'}
    const {eye, fov} = aimed(ride, middle, true, false)
    if (shot === 'push') assert.equal(fov, 8)
    else assert.ok(eye.distanceTo(aimed({...ride, shot: undefined}, middle, true, false).eye) > 1, profile)
  }
  // A big jump hands the chase back before touchdown.
  const big = spec('big')
  assert.equal(takeoverWeight(brekka, big, 'hero', big.start + .86 * big.span), 0)
})

// Where the car sits in a 16:9 frame of the lens, in device coordinates.
function framed({eye, target, here}: { eye: Vector3, target: Vector3, here: Vector3 }) {
  const lens = new PerspectiveCamera(59, 16 / 9, .1, 2000)
  lens.position.copy(eye)
  lens.lookAt(target)
  lens.updateMatrixWorld()
  return here.clone().project(lens)
}

test('lifted hero and wide shots keep the car in frame on the stage and the LAN lens alike', () => {
  for (const profile of ['big', 'glide'] as const) {
    const piece = spec(profile), shot = pieceShot(piece)!, middle = piece.start + piece.span * .45
    const ride: Ride = {spec: piece, shot, side: false, chase: false, level: shot === 'wide'}
    assert.equal(takeoverWeight(brekka, piece, shot, middle), 1)
    for (const lift of [6, 17.8]) {
      const stage = aimed(ride, middle, true, false, false, lift, 'stage'), lan = aimed(ride, middle, true, false, false, lift, 'lan')
      for (const view of [stage, lan]) {
        const {x, y} = framed(view)
        assert.ok(Math.abs(x) < .8 && Math.abs(y) < .8, profile + ' ' + lift + ' ' + x + ' ' + y)
      }
      // Both lenses hold the same height over the car.
      assert.ok(Math.abs((stage.eye.y - stage.here.y) - (lan.eye.y - lan.here.y)) < 1e-9, profile + ' ' + lift)
      assert.ok(Math.abs((stage.target.y - stage.here.y) - (lan.target.y - lan.here.y)) < 1e-9, profile + ' ' + lift)
    }
  }
})

test('the kerb shot holds one side through a bend that changes direction', () => {
  // The first S-bend on any circuit: curvature changes sign, with a real
  // bend 40 m either side.
  let found: { track: Track, at: number } | undefined
  for (const track of racingTracks) {
    for (let s = 300; s < track.length - 300 && !found; s += 1) {
      const a = track.at(s).curvature, b = track.at(s + 1).curvature
      const before = track.at(s - 40).curvature, after = track.at(s + 40).curvature
      if (a * b < 0 && Math.abs(before) > 1 / 300 && Math.abs(after) > 1 / 300 && before * after < 0) found = {track, at: s}
    }
    if (found) break
  }
  assert.ok(found)
  const {track, at} = found
  const piece: PieceSpec = {id: track.id + '.test-wall', kind: 'bank', profile: 'wall', start: at - 80, span: 160}
  const ride: Ride = {spec: piece, shot: 'kerb', side: false, chase: false, level: false}
  let previous: Vector3 | undefined, worst = 0
  for (let d = piece.start - 2; d <= piece.start + piece.span + 2; d += .25) {
    const {eye} = aimed(ride, d, true, false, false, 0, 'stage', track)
    if (previous) worst = Math.max(worst, eye.distanceTo(previous))
    previous = eye
  }
  // The chase itself moves a quarter metre a sample.
  assert.ok(worst < .6, track.id + ' ' + at + ': the eye steps ' + worst + ' m')
})

test('split screen shrinks a takeover to a small offset and a small change of view', () => {
  for (const profile of ['big', 'glide'] as const) {
    const piece = spec(profile), shot = pieceShot(piece)!, middle = piece.start + piece.span * .4
    const ride: Ride = {spec: piece, shot, side: false, chase: false, level: false}
    const full = aimed(ride, middle, true, false), small = aimed(ride, middle, true, true)
    const ratio = small.eye.distanceTo(full.chase) / full.eye.distanceTo(full.chase)
    assert.ok(Math.abs(ratio - splitShare) < 1e-9, profile + ' ' + ratio)
    assert.ok(Math.abs(small.fov - full.fov * splitShare) < 1e-12)
  }
})

test('Motion off and the bumper view keep the chase camera through a takeover', () => {
  for (const profile of ['big', 'glide'] as const) {
    const piece = spec(profile), shot = pieceShot(piece)!, middle = piece.start + piece.span * .5
    const ride: Ride = {spec: piece, shot, side: false, chase: false, level: false}
    for (const [motion, bumper] of [[false, false], [true, true]]) {
      const still = aimed(ride, middle, motion, false, bumper), plain = aimed({...ride, shot: undefined}, middle, motion, false, bumper)
      assert.deepEqual(still.eye.toArray(), plain.eye.toArray())
      assert.deepEqual(still.target.toArray(), plain.target.toArray())
      assert.equal(still.fov, 0)
    }
  }
  // Today's ring shot is the loop's own view, kept with Motion off too.
  const ring = raceStunts(brekka).loops[0], ride = rideAt(brekka, (ring.start + ring.end) / 2, makeRide())
  const off = aimed(ride, (ring.start + ring.end) / 2, false, false)
  assert.ok(off.eye.distanceTo(off.chase) > 1)
})

test('glyphs follow kind and profile, in the atlas order, inside the minimap margin', () => {
  assert.deepEqual(['ramp', 'big', 'glide', 'hops'].map(p => pieceGlyph(spec(p))), ['jump', 'jump', 'flight', 'hops'])
  assert.deepEqual([spec('loop', 'orbit'), spec('wall', 'bank'), spec('tunnel', 'dress'), spec('humps', 'ripple'),
    spec('splash', 'ford')].map(pieceGlyph), ['loop', 'bank', 'boost', 'ripple', 'ford'])
  for (const track of racingTracks) {
    const kinds = glyphMarks(track).map(m => m.spec.kind)
    assert.deepEqual(kinds, [...kinds].sort((a, b) => ['air', 'ford', 'orbit'].indexOf(a) - ['air', 'ford', 'orbit'].indexOf(b)))
    assert.equal(kinds.length, coursePieces(track).length)
    // The minimap's own fit (src/hud.ts survey): the whole lap inside 200 × 163.
    const count = Math.ceil(track.length / 4), step = track.length / count
    const at = Array.from({length: count}, (_, i) => track.at(i * step).position)
    const xs = at.map(p => p.x), zs = at.map(p => p.z)
    const west = Math.min(...xs), east = Math.max(...xs), north = Math.min(...zs), south = Math.max(...zs)
    const scale = Math.min(200 / (east - west), 163 / (south - north))
    const map = (x: number, z: number) => (118 + scale * (x - (west + east) / 2)).toFixed(2) + ' ' + (99 + scale * (z - (north + south) / 2)).toFixed(2)
    const svg = minimapGlyphs(track, map)
    const places = [...svg.matchAll(/translate\(([-\d.]+) ([-\d.]+)\)/g)].map(m => [Number(m[1]), Number(m[2])])
    assert.equal(places.length, kinds.length)
    for (const [x, y] of places) assert.ok(x >= 6.5 && x <= 236 - 6.5 && y >= 6.5 && y <= 198 - 6.5, track.id + ' ' + x + ' ' + y)
  }
})

test('kinds name their moments on the lap: launch, landing, splash, the ring\'s rush and keys', () => {
  for (const track of racingTracks) {
    const cues = pieceCues(track)
    const {jumps, loops, fords} = raceStunts(track)
    assert.deepEqual(cues.filter(c => c.name === 'key').map(c => c.at), loops.flatMap(loop => loopStations(loop)))
    assert.deepEqual(cues.filter(c => c.name === 'key').map(c => c.ordinal), loops.flatMap(() => [0, 1, 2]))
    assert.deepEqual(cues.filter(c => c.name === 'launch').map(c => c.at), jumps.map(j => j.start + jumpLip * (j.end - j.start)))
    assert.deepEqual(cues.filter(c => c.name === 'splash').map(c => c.at), fords.map(f => f.start))
  }
})

test('the air kind names each profile\'s own cues, lap by lap', () => {
  const samples = (airKind.samples ?? []).map(s => s.spec)
  assert.ok(samples.length >= 6)
  for (const piece of samples) for (const lap of [0, 1]) {
    const end = piece.start + piece.span
    assert.deepEqual(cuesOf(piece, lap).map(c => [c.name, c.at]),
      airCues(piece, lap && piece.lap2 ? 1 : 0).map(c => [c.name, piece.start + c.at * (end - piece.start)]), piece.id)
  }
  const skip = samples.find(s => s.profile === 'hops' && s.lap2?.count)!
  const bounces = (lap: number) => cuesOf(skip, lap).filter(c => c.name === 'bounce').length
  assert.ok(bounces(1) > bounces(0), skip.id)
  const glide = samples.find(s => s.profile === 'glide')!
  assert.notEqual(cuesOf(glide, 0)[0].at, glide.start + jumpLip * glide.span)
  // A ramp's cues are the kind's own, so today's tables do not move.
  for (const track of racingTracks) assert.deepEqual(pieceCues(track, 1).map(c => c.at), pieceCues(track, 0).map(c => c.at))
})

test('a driver crosses each cue once, a lap on too, and a seek crosses none', () => {
  const watch = new CueWatch(brekka), out: PieceCue[] = []
  const jump = raceStunts(brekka).jumps[0]
  for (const lap of [0, 1]) {
    const heard: string[] = []
    let t = 10 * lap
    for (let d = jump.start - 20; d < jump.end + 20; d += 30 / 60) {
      t += 1 / 60
      for (const cue of watch.update(lap * brekka.length + d, 30, 1 / 60, t, out)) heard.push(cue.name)
    }
    // The first frame of each lap follows a gap, as a seek does.
    assert.deepEqual(heard, ['launch', 'landing'])
  }
  watch.reset()
  watch.update(jump.start - 10, 30, 1 / 60, 50, out)
  assert.deepEqual(watch.update(jump.end + 10, 30, 1 / 60, 50 + 1 / 60, out), [])
  const crossing: { cue?: { at: number }, key: number } = {key: NaN}
  assert.equal(crossedCue([{at: 100}], 99, 101, brekka.length, crossing).key, 100)
  assert.equal(crossedCue([{at: 100}], 101, 102, brekka.length, crossing).cue, undefined)
})

test('the director hides a tagged piece beyond its distance and never detaches it', () => {
  const piece = coursePieces(brekka)[0]
  const root = new Group(), tagged = new Group(), plain = new Group()
  tagged.userData.piece = piece.id
  root.add(tagged, plain)
  const culling = new PieceCulling(brekka, [root])
  assert.equal(culling.size, 1)
  culling.update(piece.start)
  assert.ok(tagged.visible && plain.visible)
  const far = coursePieces(brekka).reduce((best, p) => Math.abs(p.start - piece.start) > Math.abs(best - piece.start) ? p.start : best, 0)
  let hidden = false
  for (let d = 0; d < brekka.length; d += 25) {
    culling.update(d)
    const {x, z} = brekka.at(d).position
    const near = [0, .25, .5, .75, 1].some(u => {
      const q = brekka.at(piece.start + u * piece.span).position
      return (q.x - x) ** 2 + (q.z - z) ** 2 < 400 ** 2
    })
    assert.equal(tagged.visible, near, String(d))
    hidden ||= !tagged.visible
    assert.ok(plain.visible)
  }
  assert.ok(hidden, 'never hidden; far piece at ' + far)
  culling.reset()
  assert.ok(tagged.visible && tagged.parent === root)
})

test('a tall tagged piece stays drawn as far as its silhouette reads', () => {
  // The piece the lap leaves furthest behind, so every reach is crossed.
  const piece = coursePieces(brekka).find(p => p.id === 'brekka.jump-2')!
  const points = [0, .25, .5, .75, 1].map(u => brekka.at(piece.start + u * piece.span).position)
  const road = Math.max(...points.map(q => q.y))
  const tower = (height: number) => {
    const node = new Group()
    node.userData.piece = piece.id
    const mesh = new Mesh(new BoxGeometry(2, height, 2))
    mesh.position.set(points[2].x, road + height / 2, points[2].z)
    node.add(mesh)
    return node
  }
  const low = tower(4), tall = tower(12), towering = tower(20)
  const culling = new PieceCulling(brekka, [low, tall, towering])
  assert.equal(culling.size, 3)
  const nearest = (d: number) => {
    const {x, z} = brekka.at(d).position
    return Math.min(...points.map(q => Math.hypot(q.x - x, q.z - z)))
  }
  // A low piece keeps the kind's distance; a tall one reads out to fifty
  // times its height, however far that is, past the 800 m a kind may
  // declare.
  const reaches: [Object3D, number][] = [[low, 400], [tall, 600], [towering, 1000]]
  for (let d = 0; d < brekka.length; d += 20) {
    culling.update(d)
    const away = nearest(d)
    for (const [node, reach] of reaches) if (Math.abs(away - reach) > 2) assert.equal(node.visible, away < reach, d + ' m, ' + reach)
  }
  assert.ok(reaches.every(([, reach]) => Array.from({length: brekka.length / 20}, (_, i) => nearest(20 * i)).some(a => a > reach + 2)),
    'every reach is crossed on the lap')
})

// G5, CPU part: the course subtree a race attaches before the line-up is
// the one it holds at the finish, in solo and split-screen updates.
function ledger(root: Object3D) {
  const nodes: Object3D[] = [], materials = new Set<Material>(), geometries = new Set<unknown>()
  root.traverse(node => {
    nodes.push(node)
    if (node instanceof Mesh) {
      for (const m of [node.material].flat()) materials.add(m)
      geometries.add(node.geometry)
    }
  })
  return {nodes, materials, geometries}
}

test('every circuit\'s set-piece nodes and materials are the same at the line-up and at the finish', () => {
  for (const track of racingTracks) {
    const course = stuntCourse(track, 'day', false, 'all')
    const start = ledger(course.root)
    const scene = (distance: number) => ({player: {distance, lateral: 1, speed: 34}, racers: [], track, time: distance / 34,
      countdown: 0, impact: 0, drifting: false}) as unknown as SceneState
    // Solo over two laps, then two views a frame as split screen draws them.
    for (const split of [false, true]) for (let d = 0; d < 2 * track.length; d += 11) {
      course.update(1 / 60, scene(d), true)
      if (split) course.update(0, scene(Math.max(0, d - 180)), true)
    }
    course.reset()
    const finish = ledger(course.root)
    assert.equal(finish.nodes.length, start.nodes.length, track.id)
    assert.ok(finish.nodes.every((n, i) => n === start.nodes[i]), track.id)
    assert.deepEqual([...finish.materials], [...start.materials], track.id)
    assert.deepEqual([...finish.geometries], [...start.geometries], track.id)
  }
})

