import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, type Material, type Object3D, type Vector3 } from 'three'
import { makeForkArt } from '../src/race-fork-art'
import { makeFords } from '../src/race-fords'
import { makeJumpArt } from '../src/race-jump-art'
import { makeRaceLoops } from '../src/race-loop-art'
import { makeJumpPose, sampleJump } from '../src/race-jumps'
import { aimRaceLoop, applyRaceLoop, inRaceLoop } from '../src/race-loops'
import { raceStunts } from '../src/race-stunts'
import { trickPlaces } from '../src/race-tricks'
import { makePiecePose } from '../src/set-piece'
import { coursePieces, directCamera, jumpPullback, liftOffRoad, longLayout, makeLens, makeRide, pointerFrame,
  quietsHints, rideAt } from '../src/set-piece-director'
import { stuntCourse } from '../src/stunt-course'
import { stuntFrame } from '../src/stunt-pose'
import { terrainFor } from '../src/terrain-height'
import { makeTrackFrame, racingTracks, tracks } from '../src/tracks'
import type { SceneState } from '../src/replay'
import type { Track, TrackFrame } from '../src/types'

// Golden display equivalence: on today's layouts every reader routed
// through the set-piece registry draws, aims and hears exactly what the
// jump and loop code it replaced did. Each reference below is that code.

function previousFrame(track: Track, distance: number, lateral: number, speed: number, frame: TrackFrame,
                       pose: ReturnType<typeof makeJumpPose>) {
  if (sampleJump(track, distance, speed, pose, frame, lateral)) {
    frame.position.y += pose.lift
    frame.forward.applyAxisAngle(frame.right, pose.pitch)
    return true
  }
  return applyRaceLoop(track, distance, frame, lateral)
}

const read = (f: TrackFrame) => [f.position.x, f.position.y, f.position.z, f.forward.x, f.forward.y, f.forward.z,
  f.right.x, f.right.y, f.right.z, f.curvature]
const ends = (track: Track) => {
  const {jumps, loops, fords} = raceStunts(track)
  return [...jumps, ...loops, ...fords].map(s => s.end).sort((a, b) => a - b)
}
// The great places of network version 9 came after that code: test/great-places.test.ts.
const earlier = (track: Track) => coursePieces(track).filter(p => !trickPlaces(track).some(({spec}) => spec.start === p.start))
// Every station a piece covers, a little beyond each end, on two laps.
function* stations(track: Track, step = .37) {
  for (const spec of earlier(track)) for (const lap of [0, 1]) {
    for (let d = spec.start - 2; d < spec.start + spec.span + 2; d += step) yield lap * track.length + d
    yield lap * track.length + spec.start
    yield lap * track.length + spec.start + spec.span
  }
}
const drives = [[0, 31], [-3.5, 18], [6.2, 44]] as const

test('every circuit poses, lifts and marks its pieces as the jump and loop code did', () => {
  let inside = 0
  for (const track of racingTracks) {
    const old = makeJumpPose(), now = makePiecePose(), level = makePiecePose(), hud = makePiecePose()
    for (const distance of stations(track)) for (const [lateral, speed] of drives) {
      const a = track.at(distance, makeTrackFrame()), b = track.at(distance, makeTrackFrame())
      const hit = previousFrame(track, distance, lateral, speed, a, old)
      assert.equal(stuntFrame(track, distance, lateral, speed, b, now), hit, track.id + ' ' + distance)
      assert.deepEqual([...read(b), now.lift, now.pitch, now.airborne, now.compression],
        [...read(a), old.lift, old.pitch, old.airborne, old.compression], track.id + ' ' + distance)
      if (hit) inside++
      // The frameless jump reading of the HUD, spray and stunt sound.
      const jump = sampleJump(track, distance, speed, old)
      const ring = inRaceLoop(track, distance)
      const lift = liftOffRoad(track, distance, lateral, speed, level)
      assert.equal(lift, ring ? 0 : jump && old.lift > 0 ? old.lift : -1, track.id + ' ' + distance)
      if (!ring) for (const key of ['lift', 'pitch', 'airborne', 'compression'] as const)
        assert.ok(level[key] === old[key], track.id + ' ' + distance + ' ' + key)
      assert.equal(quietsHints(track, distance, lateral, speed, hud), jump && old.lift > .15)
      // The HUD's chassis pointer on the ring.
      const ringA = makeTrackFrame(), ringB = makeTrackFrame()
      assert.equal(pointerFrame(track, distance, lateral, speed, ringB, hud), applyRaceLoop(track, distance, ringA, lateral))
      assert.deepEqual(read(ringB), read(ringA))
    }
  }
  assert.ok(inside > 20000)
})

test('the off-circuit stages and older valley layouts have no pieces to pose or draw', () => {
  for (const track of tracks.filter(t => !racingTracks.includes(t))) {
    assert.deepEqual(coursePieces(track), [], track.id)
    assert.equal(stuntFrame(track, 300, 0, 30, track.at(300), makePiecePose()), false)
  }
})

test('fork signs keep clear of the same piece ends as before', () => {
  for (const track of racingTracks) {
    assert.deepEqual(coursePieces(track).map(p => p.start + p.span).sort((a, b) => a - b), ends(track), track.id)
  }
})

test('the chase, bumper and LAN lenses aim as the jump and loop camera did, and never lose the own car in a ring', () => {
  const ride = makeRide(), lens = makeLens()
  let ringed = 0, lifted = 0, turned = 0
  for (const track of racingTracks) for (const distance of stations(track, 1.3)) {
    const speed = 36, lateral = 2.1
    const pose = makePiecePose(), frame = track.at(distance, makeTrackFrame())
    stuntFrame(track, distance, lateral, speed, frame, pose)
    const road = track.at(distance)
    const {forward: f, right} = road
    const here = road.position.clone().addScaledVector(right, lateral)
    here.y += pose.lift
    rideAt(track, distance, ride)
    assert.equal(ride.side, inRaceLoop(track, distance), track.id + ' ' + distance)
    assert.equal(ride.chase, ride.side)
    assert.equal(ride.level, ride.side)
    if (ride.side) ringed++
    if (pose.lift) lifted++
    for (const lensKind of ['chase', 'bumper', 'rider', 'lan'] as const) for (const split of [false, true])
      for (const motion of [true, false]) {
        const start = here.clone().addScaledVector(f, -6.5), aim = here.clone().addScaledVector(f, 12)
        start.y += 2.7
        // Before: the stage's and the LAN client's own hunks.
        const eyeA = start.clone(), targetA = aim.clone()
        const bumper = lensKind === 'bumper' || lensKind === 'rider', rider = lensKind === 'rider', reach = 1.2
        const {lift, pitch} = pose
        if (lensKind === 'lan') {
          if (!aimRaceLoop(track, distance, here, eyeA, targetA)) {
            eyeA.addScaledVector(f, -jumpPullback(lift, pitch))
            eyeA.y += lift + Math.min(1.35, lift * .13)
            targetA.y += lift - Math.max(0, pitch) * 2.3 - Math.min(lift * .18, 2.1)
          }
        } else if (inRaceLoop(track, distance)) aimRaceLoop(track, distance, here, eyeA, targetA)
        else if (lift) {
          if (bumper) {
            eyeA.y += rider ? Math.max(0, pitch) * 1.6 * reach / 1.73 : pitch * 1.6
            targetA.y += pitch * 12 - Math.min(lift * .22, 2.4)
          } else {
            eyeA.addScaledVector(f, -jumpPullback(lift, pitch))
            eyeA.y += Math.min(1.35, lift * .13)
            targetA.y -= Math.max(0, pitch) * 2.3 + Math.min(lift * .18, 2.1)
          }
        }
        // After: the director.
        const eyeB = start.clone(), targetB = aim.clone()
        const fov = directCamera(track, distance, ride, Object.assign(lens, {here, eye: eyeB, target: targetB, forward: f,
          right, lift, pitch, raise: lensKind === 'lan' ? lift : 0, bumper, rider, reach,
          split, motion}))
        assert.equal(fov, 0)
        assert.deepEqual(eyeB.toArray(), eyeA.toArray(), track.id + ' ' + distance + ' ' + lensKind)
        const beside = (target: Vector3) => {
          const x = target.x - eyeB.x, z = target.z - eyeB.z, bx = here.x - eyeB.x, bz = here.z - eyeB.z
          return Math.abs(Math.atan2(x * bz - z * bx, x * bx + z * bz))
        }
        // Since the calm of 1.6.0 the lens turns in a ring as far as it must to keep the own car in the middle third.
        const most = Math.atan(split ? .13 : .26)
        if (ride.side && beside(targetA) > most) {
          turned++
          assert.ok(Math.abs(beside(targetB) - most) < 1e-9, track.id + ' ' + distance + ' ' + lensKind)
          assert.ok(Math.abs(targetB.distanceTo(eyeB) - targetA.distanceTo(eyeA)) < 1e-9 && targetB.y === targetA.y)
        } else assert.deepEqual(targetB.toArray(), targetA.toArray(), track.id + ' ' + distance + ' ' + lensKind)
      }
  }
  assert.ok(turned > 50, turned + ' turned')
  assert.ok(ringed > 500 && lifted > 1000, ringed + ' ' + lifted)
})

// Meshes in draw-list order with what a frame of them shows.
function meshes(root: Object3D) {
  root.updateMatrixWorld(true)
  const out: unknown[] = []
  root.traverse(node => {
    if (!(node instanceof Mesh)) return
    const material = node.material as Material & { color?: { getHex(): number } }
    const position = node.geometry.attributes.position
    let sum = 0
    for (let i = 0; i < position.array.length; i += 7) sum += position.array[i] * (1 + i % 5)
    out.push([node.name, node.visible, node.renderOrder, material.type, material.name, material.color?.getHex(),
      material.transparent, position.count, node.geometry.index?.count, sum, ...node.matrixWorld.elements])
  })
  return out
}

// Today's course root, built as it was before the registry drew it.
function previousCourse(track: Track, prizes: 'none' | 'forks' | 'all') {
  const root = new Group()
  const water = makeFords(track, 'day', false)
  const loops = makeRaceLoops(track)
  const jumps = makeJumpArt(track, prizes === 'all', undefined, {ground: (x, z) => terrainFor(track).height(x, z)})
  root.add(makeForkArt(track, prizes !== 'none'), jumps, loops, water.root)
  return {root, update(dt: number, scene: SceneState, motion: boolean) {
    water.update(dt, scene, motion)
    loops.update(scene, motion)
  }}
}

// Where a great place stands its own art comes on top, and everything else is as it was.
function matches(now: unknown[], old: unknown[], track: Track, message: string) {
  if (!trickPlaces(track).length) return assert.deepEqual(now, old, message)
  const rows = now.map(row => JSON.stringify(row))
  let from = 0
  for (const row of old) {
    from = rows.indexOf(JSON.stringify(row), from) + 1
    assert.ok(from, message + ' ' + String((row as unknown[])[0]))
  }
}

test('the course art the registry builds matches today\'s ramps, rings, fords and forks', () => {
  for (const track of racingTracks) for (const prizes of ['none', 'all'] as const) {
    const before = previousCourse(track, prizes), after = stuntCourse(track, 'day', false, prizes)
    matches(meshes(after.root), meshes(before.root), track, track.id + ' ' + prizes)
    const scene = {player: {distance: 0, lateral: 0, speed: 30}, racers: [], track, time: 4, countdown: 0, impact: 0,
      drifting: false} as unknown as SceneState
    for (const spec of earlier(track)) for (const u of [.3, .5, .8]) {
      scene.player.distance = spec.start + u * spec.span
      before.update(1 / 60, scene, true)
      after.update(1 / 60, scene, true)
    }
    matches(meshes(after.root), meshes(before.root), track, track.id + ' ' + prizes + ' after a lap')
  }
})

test('today\'s circuits race their v4 layouts, so the minimap draws no piece glyphs yet', () => {
  for (const track of racingTracks) assert.equal(longLayout(track), false, track.id)
})
