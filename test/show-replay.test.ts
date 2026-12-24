import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { runwayFraction } from '../src/airstrip'
import { cars, makeTune } from '../src/cars'
import { takeFocus } from '../src/focus'
import { localGridSize, Race } from '../src/race'
import { makePiecePose } from '../src/set-piece'
import { coursePieces, posePieceAt } from '../src/set-piece-director'
import { loopHalfWidth } from '../src/race-loops'
import { rampDecks, rampHalf } from '../src/race-jump-art'
import { jumpLip } from '../src/race-jumps'
import { trickPlaces } from '../src/race-tricks'
import type { SceneState } from '../src/replay'
import { pace, programme } from '../src/show/programme'
import { Rerun } from '../src/show/rerun'
import { Scout } from '../src/show/tv-cameras'
import { RaceTape, spot, type Twin } from '../src/show/tape'
import { roundTheStunt } from '../src/open-track'
import { roughPlan, trailAt } from '../src/rough-plan'
import { SplitRace } from '../src/split-race'
import { skyDirection } from '../src/sky'
import { makeJumpPose, stuntFrame } from '../src/stunt-pose'
import { terrainFor } from '../src/terrain-height'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Drive, Track, VehicleModel } from '../src/types'

const cx30 = cars.find(c => c.id === 'cx30')!, massey = cars.find(c => c.id === 'massey')!
function drive(track: Track, split: boolean, wild = false) {
  const build = (): Twin => {
    const first = new Race(track, cx30, makeTune(cx30), false, 'club', 0, true, undefined, undefined, false, localGridSize)
    first.items.setSeed(624)
    first.seedGrid(624)
    if (!split) return { first, step: a => first.step(1 / 120, a) }
    const both = new SplitRace(first, makeTune(massey))
    return { first, second: both.second, step: (a, b) => both.step(1 / 120, a, b!) }
  }
  const twin = build(), race = twin.first, tape = new RaceTape(race, build)
  const hands = (r: Race, k: number): Drive => {
    const p = r.player, s = p.distance % track.length, trail = wild && r.rough?.plan.trails.find(l => s > l.start && s < l.end)
    if (trail) return { throttle: 1, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false, reset: false, boost: false, item: false,
      steer: Math.max(-1, Math.min(1, (trailAt(trail.line, s + p.speed * .5).x - p.lateral) * .5 - .12 * p.sideSpeed)) }
    const c = track.at(p.distance + p.speed * .14).curvature * p.speed * p.speed
    return { throttle: 1, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false, reset: false, boost: Math.sin(k * .0026) > .55, item: k % 300 === 0,
      steer: Math.max(-1, Math.min(1, (c * .46 + 9 * (Math.sin(k * .003) * 2.4 - p.lateral) - 3.2 * p.sideSpeed) / (22 * p.car.grip))) }
  }
  const home = () => race.player.finished !== null && (!twin.second || twin.second.player.finished !== null)
  for (let k = 0; k < 120 * 400 && !home(); k++) {
    const a = hands(race, k), b = twin.second && hands(twin.second, k)
    twin.step(a, b)
    tape.record(a, b)
  }
  assert.ok(home(), track.id)
  return { race, tape }
}
// Cars as Stage would stand them, and nothing else of it.
function stand(track: Track, race: SceneState, models: VehicleModel[]) {
  const frame = makeTrackFrame(), pose = makeJumpPose(), basis = new T.Matrix4()
  race.racers.forEach((r, i) => {
    track.at(r.distance, frame)
    if (!roundTheStunt(track, r)) stuntFrame(track, r.distance, r.lateral, r.speed, frame, pose)
    const { root } = models[i] ??= { root: new T.Group(), axles: { front: -1.3, rear: 1.33, radius: .33 }, lamps: { halfWidth: .9 } } as unknown as VehicleModel
    root.position.copy(frame.position).addScaledVector(frame.right, r.lateral)
    if (r.stand !== undefined && Math.abs(r.lateral) > track.width / 2) root.position.y = r.stand
    root.quaternion.setFromRotationMatrix(basis.makeBasis(frame.right, new T.Vector3().crossVectors(frame.right, frame.forward), frame.forward.clone().negate()))
    root.updateMatrixWorld()
  })
  return models
}

// The road of the ring with the way up and down again, as something one cannot see through.
function ringRoad(track: Track) {
  const spots: T.Vector3[] = [], frame = makeTrackFrame(), pose = makePiecePose(), half = loopHalfWidth(track)
  for (const { kind, start, span } of coursePieces(track)) if (kind === 'orbit') for (let d = start; d < start + span; d += 3) {
    const [a, b, c, e] = [d, d + 3].flatMap(s => {
      track.at(s, frame)
      posePieceAt(track, s, 0, 40, frame, pose)
      return [-half, half].map(x => frame.position.clone().addScaledVector(frame.right, x))
    })
    spots.push(a, b, c, b, e, c)
  }
  return new T.Mesh(new T.BufferGeometry().setFromPoints(spots), new T.MeshBasicMaterial({ side: T.DoubleSide }))
}

for (const [id, split, wild] of [['brekka', false, false], ['hraun', true, false], ['saebol', false, true]] as const) test('the replay of ' + id + (split ? ' for two' : wild ? ' through the heath' : '') + ' is a programme, filmed from places a camera can stand', () => {
  const track = racingTracks.find(t => t.id === id)!, { race, tape } = drive(track, split, wild), own = split ? [0, 1] : [0]
  const chapters = programme(tape, track, own)
  assert.equal(chapters[0].kind, 'start')
  assert.equal(chapters.at(-1)!.kind, 'finish')
  assert.ok(chapters.length >= 5 && chapters.length <= 7, chapters.map(c => c.kind).join(' '))
  if (wild) {
    // No lens in a haystack.
    const land = terrainFor(track), scout = new Scout({ track, tape, height: (x, z) => land.height(x, z), sun: skyDirection(track, 'day') })
    for (const chapter of chapters) for (const { eye } of scout.walk(chapter)) for (const toy of eye ? roughPlan(track, false).toys : []) {
      if (toy.kind !== 'haystack' && toy.kind !== 'pyramid' && toy.kind !== 'bale') continue
      const { position, right } = track.at(toy.s), away = Math.hypot(position.x + right.x * toy.x - eye!.x, position.z + right.z * toy.x - eye!.z)
      assert.ok(away > toy.length / 2 + .8, chapter.kind + ' is filmed from inside a ' + toy.kind)
    }
  }
  if (wild) assert.ok(chapters.some(c => c.kind === 'wild'), 'the heath is in the programme: ' + chapters.map(c => c.kind).join(' '))
  let seconds = 0, end = 0
  for (const chapter of chapters) {
    const { cuts } = chapter
    assert.ok(cuts[0].from >= end, chapter.kind + ' starts before the last one ends')
    cuts.forEach((cut, i) => {
      if (i) assert.equal(cut.from, cuts[i - 1].to)
      assert.ok(cut.to - cut.from >= 50, chapter.kind + ' ' + cut.kind + ' is too short to see')
    })
    end = cuts.at(-1)!.to
    for (let tick = cuts[0].from; tick < end; tick++) seconds += 1 / 120 / pace(chapter, tick)
  }
  assert.ok(seconds > 30 && seconds < 75, seconds.toFixed(0) + ' s')
  const laps = chapters.filter(c => c.slow && c.kind !== 'finish').map(c => Math.floor(tape.pose(c.peak, c.car, spot()).distance / track.length))
  assert.equal(new Set(laps).size, laps.length, 'one slow motion a lap')

  const land = terrainFor(track), before = JSON.stringify(race.racers.map(r => [r.distance, r.lateral, r.finished]))
  const show = new Rerun({ race, own, height: (x, z) => land.height(x, z), sun: skyDirection(track, 'day'), tape }), cam = new T.PerspectiveCamera(50, 1.6), models: VehicleModel[] = [], local = new T.Vector3()
  const road = ringRoad(track), sight = new T.Raycaster()
  let frames = 0, seen = 0, shots = 0, near = Infinity, nearest = '', ring = 0, hidden = 0
  for (; frames < 60 * 120 && !show.done; frames++) {
    show.step(1 / 60)
    if (show.cues.includes('cut') || show.cues.includes('open')) shots++
    if (show.done || show.blind) continue
    show.pose(stand(track, show.state, models))
    show.aim(cam)
    cam.updateMatrixWorld()
    const { x, y, z } = cam.position, at = show.chapter.kind + ' ' + show.kind
    assert.ok(Number.isFinite(x + y + z + cam.fov) && cam.fov > 3 && cam.fov < 80, at)
    assert.ok(y > land.height(x, z) - .4, at + ' stands in the ground')
    assert.ok(show.glare > .1 && show.glare <= 1, at + ' takes ' + show.glare + ' of the lamps')
    const sharp = takeFocus()!
    assert.ok(sharp.at > .3 && sharp.lens > 0)
    models.forEach((m, i) => {
      local.copy(cam.position)
      m.root.worldToLocal(local)
      // Three metres from its panels, and from the flame behind it.
      const tall = show.state.racers[i].car.id === 'massey' ? 2.7 : 1.5
      const away = Math.hypot(Math.max(0, Math.abs(local.x) - .9), Math.max(0, -local.z - 2.3, local.z - 4.3), Math.max(0, local.y - tall, -local.y))
      if (away < near) { near = away; nearest = at + ' ' + away.toFixed(2) + ' m from car ' + i }
    })
    if (show.kind === 'ring') {
      const car = models[show.cut.car].root, way = car.position.clone().addScaledVector(local.set(0, 1, 0).applyQuaternion(car.quaternion), .9).sub(cam.position)
      sight.far = way.length() - 1.5
      sight.set(cam.position, way.normalize())
      ring++
      if (sight.intersectObject(road).length) hidden++
    }
    // Whoever it is about is in the picture.
    local.copy(models[show.cut.car].root.position).project(cam)
    if (local.z < 1 && Math.abs(local.x) < 1.25 && Math.abs(local.y) < 1.25) seen++
  }
  assert.ok(show.done)
  assert.ok(near > 2.8, nearest)
  if (chapters.some(c => c.kind === 'ring')) assert.ok(ring > 60 && hidden / ring < .1, 'behind the road of the ring in ' + hidden + ' of ' + ring + ' pictures')
  assert.equal(shots, chapters.reduce((n, c) => n + c.cuts.length, 0))
  assert.ok(seen / frames > .7, 'in the picture ' + (seen / frames).toFixed(2))
  assert.equal(JSON.stringify(race.racers.map(r => [r.distance, r.lateral, r.finished])), before, 'the race itself has not moved')
})

test('the crew looks for him where he is: over a jump and all the way round a ring', () => {
  let high = 0
  for (const track of racingTracks.filter(t => ['brekka', 'saebol', 'hals', 'airport'].includes(t.id))) {
    const land = terrainFor(track), frame = makeTrackFrame(), pose = makeJumpPose(), seen = new T.Vector3(), up = new T.Vector3()
    let distance = 0
    const tape = { pose: (_: number, __: number, at: ReturnType<typeof spot>) => Object.assign(at, { distance, lateral: 1, speed: 45, stand: NaN }) } as unknown as RaceTape
    const scout = new Scout({ track, height: (x, z) => land.height(x, z), sun: skyDirection(track, 'day'), tape })
    for (const { kind, start, span } of coursePieces(track)) if (kind === 'air' || kind === 'orbit') for (distance = start + 1; distance < start + span; distance += 7) {
      track.at(distance, frame)
      const road = frame.position.y
      stuntFrame(track, distance, 1, 45, frame, pose)
      const real = frame.position.clone().add(frame.right).addScaledVector(up.crossVectors(frame.right, frame.forward), .8)
      assert.ok(scout.where(0, 0, seen).distanceTo(real) < .01, track.id + ' ' + kind + ' ' + distance.toFixed(0))
      high = Math.max(high, real.y - road)
    }
  }
  assert.ok(high > 25, 'up there: ' + high.toFixed(0) + ' m')
})

test('no lens on legs stands behind a board at a lip or at the foot of a gantry, and none looks through one', () => {
  for (const track of racingTracks.filter(t => ['brekka', 'saebol', 'hals', 'airport'].includes(t.id))) {
    const land = terrainFor(track), scout = new Scout({ track, height: (x, z) => land.height(x, z), sun: skyDirection(track, 'day'), tape: undefined as unknown as RaceTape })
    const places = [...rampDecks(track).map(({ start, end }) => [start + jumpLip * (end - start) - .45, rampHalf(track, start) + 1.3]), ...trickPlaces(track).map(({ spec }) => [spec.start - 84, track.width / 2 + 5.1])]
    assert.ok(places.length > 1, track.id)
    for (const [distance, out] of places) for (const side of [-1, 1]) {
      const { position, right, forward } = track.at(distance), foot = position.clone().addScaledVector(right, side * out)
      const eye = foot.clone().addScaledVector(right, side * 2).addScaledVector(forward, -2)
      assert.equal(scout['free'](eye.x, eye.z), false, track.id + ' a lens at the mast at ' + distance.toFixed(0))
      const from = foot.clone().addScaledVector(right, side * 12), over = foot.clone().addScaledVector(right, -side * 9)
      from.y = over.y = position.y + 5
      assert.equal(scout['clear'](from, [over]), 0, track.id + ' looks through the mast at ' + distance.toFixed(0))
    }
  }
})

test('no replay lens looks through an arrow board from behind, or up at the underside of a ring', () => {
  for (const track of racingTracks.filter(t => ['brekka', 'saebol', 'hals', 'airport'].includes(t.id))) {
    const land = terrainFor(track), scout = new Scout({ track, height: (x, z) => land.height(x, z), sun: skyDirection(track, 'day'), tape: undefined as unknown as RaceTape })
    let bends = 0
    for (let d = 40; d < track.length - 40; d += 20) {
      const { position, right, curvature } = track.at(d), side = -Math.sign(curvature)
      if (Math.abs(curvature) < .0065 || track.id === 'airport' && runwayFraction(track, d)) continue
      const eye = position.clone().addScaledVector(right, side * (track.width / 2 + 10)), car = position.clone()
      eye.y = position.y + .7; car.y += .8
      assert.equal(scout['clear'](eye, [car]), 0, track.id + ' sees through a board at ' + d)
      assert.equal(scout['free'](position.x + right.x * side * (track.width / 2 + 3.2), position.z + right.z * side * (track.width / 2 + 3.2)), false, track.id + ' stands among the boards at ' + d)
      bends++
    }
    assert.ok(bends > 3, track.id + ' has ' + bends + ' bends')
    for (const { strip } of scout['decks']) {
      // Where the road is three metres and more off the ground.
      const high = strip.findIndex(([a, b]) => (a.y + b.y) / 2 - land.height((a.x + b.x) / 2, (a.z + b.z) / 2) > 3), [a, b] = strip[high]
      const across = b.clone().sub(a).setY(0).normalize(), car = a.clone().add(b).multiplyScalar(.5), low = b.clone().addScaledVector(across, 12), level = low.clone()
      car.y += .8
      low.y = car.y - 3
      level.y = car.y + 1.5
      assert.equal(scout['through'](low, [car], strip), 0, track.id + ' films the ring from under it')
      assert.equal(scout['through'](level, [car], strip), 1, track.id)
    }
  }
})

test('a replay goes on at a press and stops at another', () => {
  const track = racingTracks[0], { race, tape } = drive(track, false), land = terrainFor(track)
  const make = () => new Rerun({ race, own: [0], height: (x, z) => land.height(x, z), sun: skyDirection(track, 'day'), tape })
  const until = (show: Rerun, stop: () => boolean) => { for (let k = 0; k < 4000 && !stop(); k++) show.step(1 / 60); assert.ok(stop()) }
  const a = make()
  until(a, () => a.cues.includes('open'))
  a.next()
  until(a, () => a.index === 1 && a.cues.includes('open'))
  a.end()
  until(a, () => a.done)
  assert.equal(a.index, 1)
  // Before the first picture is up there is nothing to close.
  const b = make()
  b.end()
  b.step(1 / 60)
  assert.ok(b.done)
})
