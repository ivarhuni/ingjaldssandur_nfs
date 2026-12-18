// What moves on an air piece for the cars driving it (K1b): the carrier
// each car rides, the pad, balloon or flag it touches or passes, the belt
// it rides. Display only; the race never reads any of it.
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars } from '../src/cars'
import { airKind, airMarks, airReader } from '../src/piece-air'
import { airBudgets, cleatPitch, laneDyes, makeAirArt } from '../src/piece-air-art'
import { riderCapacity, riderMatrix } from '../src/piece-air-reactions'
import { minJumpSpeed } from '../src/race-jumps'
import type { ArtContext, PieceArt, PieceSpec } from '../src/set-piece'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

const circuit = (id: string) => racingTracks.find(t => t.id === id)!
const sample = (id: string) => {
  const s = airKind.samples!.find(s => s.spec.id === id)!
  return {track: circuit(s.track), spec: s.spec}
}
const day: ArtContext = {light: 'day', winter: false, prizes: 'none'}
type Scene = Parameters<PieceArt['update']>[1]
const racer = (distance: number, lateral = 0) => ({distance, lateral, speed: 33, yaw: 0, finished: null, car: cars[0]})
// A field of twelve: the given cars, the rest parked far from the piece.
function field(track: Track, spec: PieceSpec, at: readonly [number, number][], lap = 0) {
  const racers = at.map(([u, lateral]) => racer(lap * track.length + spec.start + u * spec.span, lateral))
  while (racers.length < 12) racers.push(racer(lap * track.length + (spec.start + spec.span + 900) % track.length))
  return racers
}
const scene = (racers: ReturnType<typeof racer>[], player = 0, time = 0) => ({racers, player: racers[player], time, countdown: 0}) as unknown as Scene

function mesh(art: PieceArt, suffix: string) {
  let found: T.Mesh | undefined
  art.root.traverse(n => { if ((n as T.Mesh).isMesh && n.name.endsWith(suffix)) found = n as T.Mesh })
  assert.ok(found, suffix)
  return found!
}
function block(m: T.Mesh, b: number, blocks: number, first = 0, count?: number) {
  const array = m.geometry.attributes.position.array as Float32Array, per = array.length / 3 / blocks
  const out: T.Vector3[] = []
  for (let v = b * per + first; v < b * per + (count ?? per); v++) out.push(new T.Vector3(array[3 * v], array[3 * v + 1], array[3 * v + 2]))
  return out
}
const parked = (points: readonly T.Vector3[]) => points.every(p => p.distanceTo(points[0]) < 1e-6)
const centroid = (points: readonly T.Vector3[]) => points.reduce((a, p) => a.add(p), new T.Vector3()).divideScalar(points.length)
// A rider's points in its car's own space, as the stage places the car.
function inCar(track: Track, spec: PieceSpec, distance: number, lateral: number, points: readonly T.Vector3[]) {
  const m = new T.Matrix4()
  assert.ok(riderMatrix(track, spec, airKind.pose!, {distance, lateral, speed: 33, yaw: 0, tall: false, player: false, drawn: true, key: undefined}, m))
  const inverse = m.clone().invert()
  return points.map(p => p.clone().applyMatrix4(inverse))
}
const bounds = (points: readonly T.Vector3[]) => new T.Box3().setFromPoints(points as T.Vector3[])

test('a wing rides over every car on a glide from the plate to the touchdown, and a parachute high above', () => {
  const {track, spec} = sample('hals.sample-glide')
  for (const canopy of ['wing', 'chute'] as const) {
    const piece = {...spec, params: {...spec.params, canopy}}
    const art = airKind.build(track, [piece], day)
    const lip = airMarks(piece, 0)[1].u
    const at: [number, number][] = [[.02, 0], [lip, -2], [.3, -4], [.6, 3], [.85, 5], [.97, 0]]
    const racers = field(track, piece, at)
    art.update(1 / 60, scene(racers), false)
    const carriers = mesh(art, canopy === 'chute' ? 'parachutes' : 'wings')
    at.forEach(([u, lateral], i) => {
      const points = block(carriers, i, riderCapacity)
      if (u < .45 * lip || u > .95) return assert.ok(parked(points), piece.id + ' carries nothing at ' + u)
      const box = bounds(inCar(track, piece, racers[i].distance, lateral, points)), mid = box.getCenter(new T.Vector3())
      assert.ok(Math.abs(mid.x) < .3 && Math.abs(mid.z) < 1.2, canopy + ' centred on the car at ' + u + ': ' + mid.toArray())
      if (canopy === 'wing') {
        assert.ok(box.min.y > 1.2 && box.max.y < 3.6, 'the wing over the roof at ' + u + ': ' + box.min.y + '-' + box.max.y)
        if (u >= lip) assert.ok(box.max.x - box.min.x > 9, 'open at ' + u)
      } else assert.ok(box.max.y > 6 && box.min.y > 1.2, 'the canopy high above the car at ' + u)
    })
    for (let i = at.length; i < riderCapacity; i++) assert.ok(parked(block(carriers, i, riderCapacity)))
  }
})

// A carrier block: the template's vertices, then 16 for each prism (left
// rope, right rope, trolley arm), each prism's first two corners at its
// first end and the next two at its second.
const prisms = 3
function prism(m: T.Mesh, b: number, blocks: number, k: number) {
  const array = m.geometry.attributes.position.array as Float32Array, per = array.length / 3 / blocks
  const first = b * per + per - 16 * (prisms - k)
  const end = (o: number) => {
    const v = new T.Vector3()
    for (const c of [0, 1]) v.add(new T.Vector3(array[3 * (first + o + c)], array[3 * (first + o + c) + 1], array[3 * (first + o + c) + 2]))
    return v.multiplyScalar(.5)
  }
  return [end(0), end(2)] as const
}

test('the swing carries every car in a sling under its wheels, on two short upright ropes to an arm on the verge rail', () => {
  const {track, spec} = sample('hraun.sample-swing')
  for (const carrier of ['sling', 'mitten'] as const) {
    const piece = {...spec, params: {...spec.params, carrier}}
    const art = airKind.build(track, [piece], day)
    const carriers = mesh(art, carrier + 's'), blocks = riderCapacity + 2
    const per = carriers.geometry.attributes.position.count / blocks, body = per - 16 * prisms
    const towers = track.width / 2 + 1.53 + 2.2
    for (const lap of [0, 1]) {
      const marks = airMarks(piece, lap)
      for (let u = marks[0].u; u <= marks[marks.length - 1].u; u += .02) for (const lateral of [-6, -2.5, 0, 3, 6]) {
        const racers = field(track, piece, [[u, lateral]], lap)
        art.update(1 / 60, scene(racers), true)
        const sling = bounds(inCar(track, piece, racers[0].distance, lateral, block(carriers, 0, blocks, 0, body)))
        // A sling's boards reach the doors; a mitten cups the car's side.
        assert.ok(sling.max.y < (carrier === 'sling' ? .75 : 1.5) && sling.min.y < -.1, carrier + ' under the wheels at ' + u)
        for (const k of [0, 1]) {
          const [foot, head] = prism(carriers, 0, blocks, k), rope = head.clone().sub(foot)
          assert.ok(rope.length() < 12 && rope.length() > 2, 'rope ' + k + ' at ' + u.toFixed(2) + ': ' + rope.length())
          assert.ok(rope.angleTo(new T.Vector3(0, 1, 0)) < Math.PI / 6, 'rope ' + k + ' upright at ' + u.toFixed(2))
        }
        // The viewed driver's arm runs over both ropes out to the rail on its nearer verge.
        const [, rail] = prism(carriers, 0, blocks, 2), road = track.at(racers[0].distance)
        const out = rail.clone().sub(road.position), across = out.x * road.right.x + out.z * road.right.z
        assert.ok(Math.sign(across) === (lateral < 0 ? -1 : 1) && Math.abs(across) > towers && Math.abs(across) < towers + 2.6,
          'the arm reaches the verge rail at ' + u.toFixed(2) + ': ' + across)
      }
    }
    // With nobody on the piece each crane holds an empty one beside its tower.
    art.update(1 / 60, scene(field(track, piece, [])), true)
    const idle = block(carriers, riderCapacity, blocks, 0, body)
    assert.ok(!parked(idle))
    const apex = airMarks(piece, 0)[1], road = track.at(piece.start + apex.u * piece.span)
    const at = bounds(idle).getCenter(new T.Vector3()).sub(road.position)
    assert.ok(at.y > apex.y && at.x * road.right.x + at.z * road.right.z > track.width / 2, 'the empty one waits beside the tower')
    assert.ok(parked(block(carriers, riderCapacity + 1, blocks)), 'lap one has one crane')
  }
})

test('on lap two the second crane takes the car over along the junction, and no rope end jumps', () => {
  const {track, spec} = sample('hraun.sample-swing')
  const art = airKind.build(track, [spec], day), carriers = mesh(art, 'slings'), blocks = riderCapacity + 2
  const marks = airMarks(spec, 1), from = marks[0].u * spec.span, to = marks[marks.length - 1].u * spec.span
  const towers = track.width / 2 + 1.53 + 2.2
  for (const lateral of [-4, 1.5]) {
    let last: T.Vector3[] | undefined, moving = 0, held = 0
    for (let x = from; x <= to; x += .25) {
      const racers = field(track, spec, [[x / spec.span, lateral]], 1)
      art.update(1 / 60, scene(racers), true)
      const ends = [0, 1, 2].flatMap(k => prism(carriers, 0, blocks, k))
      if (last) for (let k = 0; k < ends.length; k++) assert.ok(ends[k].distanceTo(last[k]) < .6, 'end ' + k + ' jumps at ' + x + ' m: ' + ends[k].distanceTo(last[k]))
      last = ends
      const road = track.at(racers[0].distance), out = ends[5].clone().sub(road.position)
      const across = Math.abs(out.x * road.right.x + out.z * road.right.z) - towers
      if (across > 1.15 && across < 2.35) moving += .25
      // While both cranes hold the car, neither waits with an empty mitten.
      if (parked(block(carriers, riderCapacity, blocks)) && parked(block(carriers, riderCapacity + 1, blocks))) held += .25
    }
    // A carried car's speed is at least 28 m/s; even at 50 m/s the
    // hand-over lasts 0.3 s.
    assert.ok(moving >= .3 * 50, 'the arm crosses between the rails over ' + moving + ' m')
    assert.ok(held >= moving, 'both cranes hold the car while it changes rails')
  }
})

test('the ghost carries its own wing where it is drawn, and both seats of a split screen draw the same carriers', () => {
  const {track, spec} = sample('hals.sample-glide')
  const art = airKind.build(track, [spec], day), carriers = mesh(art, 'wings')
  const racers = field(track, spec, [[.4, 2], [.5, -1]])
  const ghost = spec.start + .55 * spec.span
  art.update(1 / 60, scene(racers), true, ghost, -3)
  const g = bounds(inCar(track, spec, ghost, -3, block(carriers, 12, riderCapacity))).getCenter(new T.Vector3())
  assert.ok(Math.abs(g.x) < .3 && g.y > 2 && g.y < 3, 'the ghost\'s wing: ' + g.toArray())
  const first = Float32Array.from(carriers.geometry.attributes.position.array)
  art.update(0, scene(racers, 1), true, ghost, -3)
  assert.deepEqual(carriers.geometry.attributes.position.array, first)
  art.update(1 / 60, scene(racers), true)
  assert.ok(parked(block(carriers, 12, riderCapacity)), 'no ghost, no wing')
})

test('with Motion off a canopy hangs still on its car; with it on a wing rocks and a parachute sways', () => {
  const {track, spec} = sample('hals.sample-glide')
  for (const canopy of ['wing', 'chute'] as const) {
    const piece = {...spec, params: {canopy}}
    const art = airKind.build(track, [piece], day), carriers = mesh(art, canopy === 'chute' ? 'parachutes' : 'wings')
    const tilt = (motion: boolean, u: number) => {
      const racers = field(track, piece, [[u, 0]])
      art.update(1 / 60, scene(racers), motion)
      const box = bounds(inCar(track, piece, racers[0].distance, 0, block(carriers, 0, riderCapacity)))
      return Math.abs(box.getCenter(new T.Vector3()).x)
    }
    for (const u of [.31, .47, .62]) assert.ok(tilt(false, u) < 1e-3, canopy + ' still at ' + u)
    assert.ok([.31, .47, .62].some(u => tilt(true, u) > .05), canopy + ' moves with Motion on')
  }
})

function structure(art: PieceArt, name: string) {
  return Float32Array.from(mesh(art, name).geometry.attributes.position.array)
}

test('a pad springs up behind the car, a balloon dimples where the car sprang off and a flag streams past the lip; none with Motion off', () => {
  const cases: [string, string, (spec: PieceSpec) => number][] = [
    ['villingadalur.sample-skip', 'hops · timber and canvas', spec => airMarks(spec, 0)[2].u * spec.span + 5],
    ['hals.sample-float', 'float · timber and canvas', spec => airMarks(spec, 0)[1].u * spec.span + 4],
    ['brekka.sample-big', 'big · timber and canvas', spec => airMarks(spec, 0)[1].u * spec.span + 10],
  ]
  for (const [id, name, metres] of cases) {
    const {track, spec} = sample(id)
    const art = airKind.build(track, [spec], day), built = structure(art, name)
    const racers = [racer(spec.start + metres(spec)), ...field(track, spec, []).slice(1)]
    art.update(1 / 60, scene(racers), false)
    assert.deepEqual(structure(art, name), built, id + ' with Motion off')
    art.update(1 / 60, scene(racers), true)
    const moved = structure(art, name)
    let changed = 0, most = 0
    for (let i = 0; i < moved.length; i++) if (moved[i] !== built[i]) { changed++; most = Math.max(most, Math.abs(moved[i] - built[i])) }
    assert.ok(changed > 30 && most > .15, id + ' reacts: ' + changed + ' values, ' + most + ' m')
    // The car well past: everything back as built.
    racers[0].distance = spec.start + spec.span + 300
    art.update(1 / 60, scene(racers), true)
    assert.deepEqual(structure(art, name), built, id + ' settles')
    racers[0].distance = spec.start + metres(spec)
    art.update(1 / 60, scene(racers), true)
    art.reset()
    assert.deepEqual(structure(art, name), built, id + ' resets')
  }
})

test('the lift\'s cleats run up the belt at the carry speed with Motion on, and stand with it off', () => {
  const {track, spec} = sample('saebol-3.sample-lift')
  const art = airKind.build(track, [spec], day), name = 'lift · timber and canvas', built = structure(art, name)
  const at = (time: number, motion = true) => { art.update(1 / 60, scene(field(track, spec, []), 0, time), motion); return structure(art, name) }
  assert.deepEqual(at(3.7, false), built)
  const a = at(.5 / minJumpSpeed), b = at((.5 + cleatPitch) / minJumpSpeed), c = at(1.5 / minJumpSpeed)
  assert.ok(a.some((x, i) => Math.abs(x - built[i]) > .3), 'the cleats moved')
  // One pitch on, the row stands where it stood: it never thins.
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 2e-3, 'periodic at ' + i)
  assert.ok(a.some((x, i) => Math.abs(x - c[i]) > .3))
  art.reset()
  assert.deepEqual(structure(art, name), built)
})

test('carriers add one draw to the glide and the swing in the kind\'s own material, and nothing after the line-up', () => {
  assert.equal(airBudgets.glide.draws, 3)
  assert.equal(airBudgets.swing.draws, 3)
  for (const id of ['hals.sample-glide', 'hraun.sample-swing']) {
    const {track, spec} = sample(id)
    const art = airKind.build(track, [spec], day)
    const materials = new Set<T.Material>(), nodes: T.Object3D[] = []
    art.root.traverse(n => { nodes.push(n); if ((n as T.Mesh).isMesh) materials.add((n as T.Mesh).material as T.Material) })
    assert.equal(materials.size, 2, id + ': timber and bulbs only')
    const count = nodes.length
    for (const u of [.2, .5, .8]) art.update(1 / 60, scene(field(track, spec, [[u, 1]], 1)), true)
    art.reset()
    let after = 0
    art.root.traverse(() => after++)
    assert.equal(after, count)
  }
})

test('a glide leaves its bare stretch without hoop or mast, and the validator holds the stretch and the masts to the piece', () => {
  const {track, spec} = sample('hals.sample-glide')
  const plate = airMarks(spec, 0)[1].u * spec.span, touch = airMarks(spec, 0)[3].u * spec.span
  // The structure's vertices standing over the flight line between two
  // stations of the piece, measured along the road.
  const standing = (piece: PieceSpec, from: number, to: number) => {
    const m = mesh(airKind.build(track, [piece], day), 'glide · timber and canvas')
    const array = m.geometry.attributes.position.array as Float32Array
    const points: T.Vector3[] = []
    for (let s = from; s <= to; s += .5) points.push(track.at(piece.start + s).position.clone())
    let count = 0
    for (let i = 0; i < array.length; i += 3) {
      const v = new T.Vector3(array[i], array[i + 1], array[i + 2])
      const near = points.reduce((best, p) => Math.min(best, Math.hypot(p.x - v.x, p.z - v.z)), Infinity)
      if (near < 12) count++
    }
    return count
  }
  const from = plate + 20, to = touch - 60
  assert.ok(standing(spec, from, to) > 100, 'hoops stand there by default')
  const clear = {...spec, params: {clearFrom: from, clearTo: to, masts: plate - 12}}
  assert.deepEqual(airKind.validate(track, clear), [])
  assert.equal(standing(clear, from, to), 0)
  // The masts move back along the plate.
  assert.ok(standing(spec, plate - 14, plate - 10) < standing(clear, plate - 14, plate - 10))
  const problems = (params: PieceSpec['params']) => airKind.validate(track, {...spec, params}).join(' ')
  assert.match(problems({clearFrom: 200, clearTo: 100}), /bare stretch/)
  assert.match(problems({clearFrom: 100}), /bare stretch/)
  assert.match(problems({clearFrom: 100, clearTo: spec.span + 1}), /bare stretch|outside/)
  assert.match(problems({masts: plate + 5}), /lip masts/)
  assert.match(problems({canopy: 'kite'}), /canopy kite is not one of wing, chute/)
  assert.match(airKind.validate(track, {...sample('hraun.sample-swing').spec, params: {carrier: 'net'}}).join(), /carrier net/)
})

test('on the silk game\'s glide the plate is painted in the lanes\' dyes and each canopy takes its car\'s lane', () => {
  const {track, spec} = sample('hals.sample-glide')
  const near = (c: T.Color, hex: number) => {
    const d = new T.Color(hex)
    return Math.abs(c.r / (c.g + c.b + c.r) - d.r / (d.g + d.b + d.r)) < .03 && Math.abs(c.g / (c.g + c.b + c.r) - d.g / (d.g + d.b + d.r)) < .03
  }
  const colours = (m: T.Mesh, from = 0, to = m.geometry.attributes.color.count) => {
    const c = m.geometry.attributes.color as T.BufferAttribute, out: T.Color[] = []
    for (let i = from; i < to; i++) out.push(new T.Color(c.getX(i), c.getY(i), c.getZ(i)))
    return out
  }
  for (const split of [2.4, 0]) {
    const read = {...airReader, silk: () => ({start: spec.start, split})}
    const silk = makeAirArt(track, [spec], {...day, prizes: 'all'}, read), plain = makeAirArt(track, [spec], {...day, prizes: 'all'}, {...airReader, silk: () => undefined})
    const painted = colours(mesh(silk, 'glide · timber and canvas')), bare = colours(mesh(plain, 'glide · timber and canvas'))
    const dyes = split ? laneDyes : [laneDyes[0], laneDyes[2]]
    for (const hex of dyes) assert.ok(painted.filter(c => near(c, hex)).length > bare.filter(c => near(c, hex)).length + 100, split + ': the plate wears ' + hex.toString(16))
    const at: [number, number][] = [[.5, -4], [.5, 0.5], [.5, 4]]
    const racers = field(track, spec, at)
    silk.update(1 / 60, scene(racers), false)
    const wings = mesh(silk, 'wings'), per = wings.geometry.attributes.position.count / riderCapacity
    at.forEach(([, lateral], i) => {
      const lane = lateral <= -split ? 0 : lateral >= split ? 2 : 1
      assert.ok(colours(wings, i * per, i * per + 12).every(c => near(c, laneDyes[lane])), split + ': lane ' + lane + ' at ' + lateral)
    })
    // The player's canopy follows the lane its silk chain chose at the lip.
    silk.update(1 / 60, {...scene(racers), flight: {silkLane: 1}} as unknown as Scene, false)
    assert.ok(colours(wings, 0, 12).every(c => near(c, laneDyes[2])), 'the chosen lane')
  }
})

// Review ask 6: once the silk game rides a float, its springboard stripes
// take the lanes' dyes as the glide's plate does.
test('on the silk game\'s float the springboard stripes wear the lanes\' dyes, and only there', () => {
  const {track, spec} = sample('hals.sample-float')
  const ratio = (c: T.Color, hex: number) => {
    const d = new T.Color(hex)
    return Math.abs(c.r / (c.g + c.b + c.r) - d.r / (d.g + d.b + d.r)) < .03 && Math.abs(c.g / (c.g + c.b + c.r) - d.g / (d.g + d.b + d.r)) < .03
  }
  const count = (art: PieceArt, hex: number) => {
    const c = mesh(art, 'float · timber and canvas').geometry.attributes.color as T.BufferAttribute
    let n = 0
    for (let i = 0; i < c.count; i++) if (ratio(new T.Color(c.getX(i), c.getY(i), c.getZ(i)), hex)) n++
    return n
  }
  const plain = makeAirArt(track, [spec], {...day, prizes: 'all'}, {...airReader, silk: () => undefined})
  for (const split of [2.4, 0]) {
    const silk = makeAirArt(track, [spec], {...day, prizes: 'all'}, {...airReader, silk: () => ({start: spec.start, split})})
    for (const hex of split ? laneDyes : [laneDyes[0], laneDyes[2]])
      assert.ok(count(silk, hex) >= count(plain, hex) + 48, split + ': the springboard wears ' + hex.toString(16))
  }
  const elsewhere = makeAirArt(track, [spec], {...day, prizes: 'all'}, {...airReader, silk: () => ({start: spec.start + 1, split: 2.4})})
  for (const hex of laneDyes) assert.equal(count(elsewhere, hex), count(plain, hex), 'no dyes on a float the silk game does not ride')
})
