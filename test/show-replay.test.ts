import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { takeFocus } from '../src/focus'
import { localGridSize, Race } from '../src/race'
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
    if (roundTheStunt(track, r) || !stuntFrame(track, r.distance, r.lateral, r.speed, frame, pose)) track.at(r.distance, frame)
    const { root } = models[i] ??= { root: new T.Group(), axles: { front: -1.3, rear: 1.33, radius: .33 }, lamps: { halfWidth: .9 } } as unknown as VehicleModel
    root.position.copy(frame.position).addScaledVector(frame.right, r.lateral)
    if (r.stand !== undefined && Math.abs(r.lateral) > track.width / 2) root.position.y = r.stand
    root.quaternion.setFromRotationMatrix(basis.makeBasis(frame.right, new T.Vector3().crossVectors(frame.right, frame.forward), frame.forward.clone().negate()))
    root.updateMatrixWorld()
  })
  return models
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
  let frames = 0, seen = 0, shots = 0
  for (; frames < 60 * 120 && !show.done; frames++) {
    show.step(1 / 60)
    if (show.cues.includes('cut') || show.cues.includes('open')) shots++
    if (show.done || show.blind) continue
    show.pose(stand(track, show.state, models))
    show.aim(cam)
    cam.updateMatrixWorld()
    const { x, y, z } = cam.position, at = show.chapter.kind + ' ' + show.kind
    assert.ok(Number.isFinite(x + y + z + cam.fov) && cam.fov > 3 && cam.fov < 80, at)
    assert.ok(y > land.height(x, z) - .4 || show.kind === 'board' || show.kind === 'back', at + ' stands in the ground')
    const sharp = takeFocus()!
    assert.ok(sharp.at > .3 && sharp.lens > 0)
    models.forEach((m, i) => {
      local.copy(cam.position)
      m.root.worldToLocal(local)
      if (show.kind !== 'edge' && show.kind !== 'lamps' && show.kind !== 'line') assert.ok(Math.abs(local.x) > .9 || Math.abs(local.z) > 2 || local.y > 1.5 || local.y < 0, at + ' films from inside car ' + i)
    })
    // Whoever it is about is in the picture.
    local.copy(models[show.cut.car].root.position).project(cam)
    if (local.z < 1 && Math.abs(local.x) < 1.25 && Math.abs(local.y) < 1.25) seen++
  }
  assert.ok(show.done)
  assert.equal(shots, chapters.reduce((n, c) => n + c.cuts.length, 0))
  assert.ok(seen / frames > .7, 'in the picture ' + (seen / frames).toFixed(2))
  assert.equal(JSON.stringify(race.racers.map(r => [r.distance, r.lateral, r.finished])), before, 'the race itself has not moved')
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
