import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { cars } from '../src/cars'
import { ChaseRig, type RigInput } from '../src/chase-rig'
import { coursePieces, deckAt, flownHigh, makeRide, rideAt } from '../src/set-piece-director'
import { makeJumpPose, stuntFrame } from '../src/stunt-pose'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Racer } from '../src/types'

const ramps = racingTracks.flatMap(track => coursePieces(track).filter(p => p.kind === 'air').map(piece => ({ track, piece })))

test('the lens behind the car goes over every ramp and never through its planks', () => {
  assert.ok(ramps.length > 12)
  for (const { track, piece } of ramps) for (const id of ['cx30', 'massey']) for (const speed of [45, 64]) {
    const rig = new ChaseRig(), frame = makeTrackFrame(), far = makeTrackFrame(), pose = makeJumpPose(), ride = makeRide(), car = cars.find(c => c.id === id)!
    const eye = new Vector3(), target = new Vector3(), shot = { fov: 59, roll: 0 }, cam = new PerspectiveCamera(59, 16 / 9), what = piece.id + ', ' + id + ' at ' + speed + ' m/s: '
    let over = 99, last: number | undefined, rate = 0, jerk = 0, decks = 0
    for (let s = piece.start - 120; s < piece.start + piece.span + 40; s += speed / 60) {
      const lift = stuntFrame(track, s, 0, speed, frame, pose) ? pose.lift : 0, here = track.at(s)
      rideAt(track, s, ride)
      rig.place(1 / 60, { r: { car, speed, distance: s, lateral: 0, yaw: 0 } as Racer, track, here, far: track.at(s + ChaseRig.reach(speed), far),
        attitude: { yaw: 0, load: { lift: 0, air: pose.airborne } } as RigInput['attitude'], boost: false, lift, impact: 0, impactSide: 0, carry: 0,
        aspect: cam.aspect, wide: false, running: true, ramp: !!ride.spec, high: flownHigh(ride) }, here.position, eye, target, shot)
      const at = s - here.position.clone().sub(eye).dot(here.forward), deck = deckAt(track, at, 0, speed)
      if (deck > .05) { decks++; over = Math.min(over, eye.y - track.at(at).position.y - deck) }
      if (lift > .05) {
        cam.position.copy(eye)
        cam.lookAt(target)
        cam.fov = shot.fov
        cam.updateProjectionMatrix()
        cam.updateMatrixWorld()
        const { y } = here.position.clone().setY(here.position.y + lift + .7).project(cam)
        assert.ok(y > -.45 && y < .36, what + 'the car stands at ' + y.toFixed(2))
      }
      const look = Math.asin(target.clone().sub(eye).normalize().y), turn = last === undefined ? 0 : (look - last) * 60
      if (s > piece.start - 100) jerk = Math.max(jerk, Math.abs(turn - rate))
      rate = turn
      last = look
    }
    assert.ok(decks > 5, what + 'the lens never came over the deck')
    assert.ok(over > 1.1, what + over.toFixed(2) + ' m over the planks')
    assert.ok(jerk < .6, what + 'the look jumps by ' + jerk.toFixed(2) + ' rad/s in one frame')
  }
})
