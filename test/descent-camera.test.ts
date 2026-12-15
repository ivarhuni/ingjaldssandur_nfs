import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { cars } from '../src/cars'
import { bridge, descentWidth } from '../src/descent'
import { DescentCamera } from '../src/descent-camera'
import { road624 as road } from '../src/road-624'
import { makeTrackFrame } from '../src/tracks'
import type { Racer } from '../src/types'

function rig(tractor: boolean) {
  const cam = new PerspectiveCamera(59, 16/9, .11, 6500)
  const camera = new DescentCamera()
  const car = cars.find(c => c.id === (tractor ? 'massey-max' : 'cx30'))!
  const driver: Racer = { car, distance: 0, lateral: 0, speed: 0, yaw: 0, steer: 0, brake: false, boost: false, finished: null }
  const here = new Vector3(), frame = makeTrackFrame(), ahead = makeTrackFrame()
  function view(distance: number, lane: number, mode: number) {
    driver.distance = distance
    driver.lateral = lane * (descentWidth(distance) / 2 - (tractor ? 1.43 : 1.15))
    road.at(distance, frame)
    road.at(distance + 14, ahead)
    here.copy(frame.position).addScaledVector(frame.right, driver.lateral)
    const back = mode === 2 ? -1.73 : mode === 1 ? 10.3 : tractor ? 8.65 : 6.55
    const height = mode === 2 ? 1.2 : mode === 1 ? (tractor ? 4.95 : 4.16) : tractor ? 4 : 2.68
    cam.fov = mode === 2 ? 68 : 59
    camera.follow(cam, road, driver, frame, ahead, here, back, height, 0, distance === 0 ? 1 : 0)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  return { camera, cam, view, driver, here }
}

test('Sandsheiði grid shows the raised banner from both chase views', () => {
  const top = road.at(2.5).position
  top.y += 7.69
  for (const tractor of [false, true]) {
    const { cam, view } = rig(tractor)
    for (const mode of [0, 1]) {
      view(0, 0, mode)
      const y = top.clone().project(cam).y
      assert.ok(y > .45 && y < .92)
      view(14, 0, mode)
      assert.ok(cam.position.y < top.y - 2.3)
    }
  }
})

test('the camera stays inside the posts and sees nine metres ahead across the descent', () => {
  const sample = makeTrackFrame(), point = new Vector3(), previous = new Quaternion()
  for (const tractor of [false, true]) {
    const { cam, view, here } = rig(tractor)
    for (const lane of [-1, 0, 1]) for (const mode of [0, 1, 2]) {
      // Sweep the full route and tighten the sampling over the steepest
      // switchback, bridge tapers and the short turn onto the valley floor.
      for (const [start, end, step] of [[0, road.length, 25], [3830, 3910, .5], [bridge - 60, 6260, 1]]) {
        for (let distance = start; distance <= end; distance += step) {
          view(distance, lane, mode)
          if (distance > start && step <= 1) assert.ok(previous.angleTo(cam.quaternion) < .12 * step)
          previous.copy(cam.quaternion)
          const next = road.at(distance + 9, sample).position.project(cam)
          assert.ok(next.z < 1 && Math.abs(next.x) < .37 && Math.abs(next.y) < .38)
          if (mode !== 2) {
            const centre = point.copy(here)
            centre.y += tractor ? 1.22 : .8
            centre.project(cam)
            assert.ok(Math.abs(centre.x) < .25 && centre.y < -.11 && centre.y > -.4)
          }
          // Find a safe point on the road directly below the lens, without
          // relying on the actual arm length used by the production camera.
          let station = distance + [ -7, -10, 1.73 ][mode]
          for (let pass = 0; pass < 5; pass++) {
            road.at(station, sample)
            point.copy(cam.position).sub(sample.position).setY(0)
            station += point.dot(sample.forward)
          }
          assert.ok(point.length() < descentWidth(station) * .5 - .45)
          assert.ok(cam.position.y - sample.position.y > 1)
        }
      }
    }
  }
})

test('the replay eye follows the runout and clears roadside furniture on either side', () => {
  for (const tractor of [false, true]) {
    const { camera, cam, driver } = rig(tractor)
    for (const side of [-1, 1]) for (const lateral of [-2, 0, 2]) {
      driver.lateral = lateral
      for (const offset of [-260, -60, -6, 0, 85]) {
        driver.distance = road.length + offset
        camera.replay(cam.position, road, driver, side * 4.5, tractor ? 5.4 : 4.8, tractor ? 1.45 : 1.1)
        const { position, right, forward } = road.at(driver.distance)
        const eye = cam.position.clone().sub(position)
        assert.ok(Math.abs(eye.dot(right)) < 3.25)
        assert.ok(eye.dot(forward) > 5 && eye.dot(forward) < 10)
      }
    }
  }
})
