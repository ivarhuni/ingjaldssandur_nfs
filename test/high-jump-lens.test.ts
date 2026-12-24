import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { cars } from '../src/cars'
import { ChaseRig, type RigInput } from '../src/chase-rig'
import { flownHigh, makeRide, rideAt } from '../src/set-piece-director'
import { makeJumpPose, stuntFrame } from '../src/stunt-pose'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Racer } from '../src/types'

const track = racingTracks.find(t => t.id === 'saebol')!

/** Where the car stands in a wide picture while it is high over the valley, driven over the second ramp at this speed. */
function flight(speed: number) {
  const rig = new ChaseRig(), frame = makeTrackFrame(), far = makeTrackFrame(), pose = makeJumpPose(), ride = makeRide()
  const eye = new Vector3(), target = new Vector3(), shot = { fov: 59, roll: 0 }, cam = new PerspectiveCamera(59, 16 / 9), places: Vector3[] = []
  let nod = 0, last: number | undefined
  for (let s = 1700; s < 2060; s += speed / 60) {
    const lift = stuntFrame(track, s, 0, speed, frame, pose) ? pose.lift : 0, here = track.at(s)
    rideAt(track, s, ride)
    const r = { car: cars[0], speed, distance: s, lateral: 0, yaw: 0 } as Racer
    rig.place(1 / 60, { r, track, here, far: track.at(s + ChaseRig.reach(speed), far), attitude: { yaw: 0, load: { lift: 0, air: lift > 0 } } as RigInput['attitude'],
      boost: false, lift, impact: 0, impactSide: 0, carry: 0, aspect: cam.aspect, wide: false, running: true, ramp: !!ride.spec, high: flownHigh(ride) }, here.position, eye, target, shot)
    cam.position.copy(eye)
    cam.lookAt(target)
    cam.fov = shot.fov
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const look = Math.asin(target.sub(eye).normalize().y)
    nod = Math.max(nod, Math.abs(look - (last ?? look)) * 60)
    last = look
    if (lift > 7.5) places.push(here.position.clone().setY(here.position.y + lift + .7).project(cam))
  }
  return { places, nod }
}

test('over the second ramp of Sæból the car hangs in the upper middle of the picture, on every lap the same', () => {
  const heights: number[] = []
  for (const speed of [54, 65, 74]) {
    const { places, nod } = flight(speed)
    assert.ok(places.length > 15, speed + ' m/s: ' + places.length + ' pictures high up')
    for (const { x, y } of places) {
      assert.ok(Math.abs(x) < .2, 'across ' + x.toFixed(2))
      assert.ok(y > .18 && y < .4, speed + ' m/s: up ' + y.toFixed(2))
    }
    assert.ok(nod < 2.6, 'the lens nods ' + nod.toFixed(2) + ' rad/s')
    heights.push(places.reduce((sum, p) => sum + p.y, 0) / places.length)
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) < .06, heights.map(h => h.toFixed(2)).join(' '))
})
