import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { makeTrackFrame } from './tracks'
import { descentWidth } from './descent'
import { hasTallCab } from './cars'
import type { Racer, Track, TrackFrame } from './types'

// The valley's smallest hairpin has a radius close to the length of a chase
// arm. Sample the road *under the lens* so it stays between the marker poles.
// The rig is distance driven, including on recovery and in a paused frame.
export class DescentCamera {
  private station = makeTrackFrame()
  private aim = new Vector3()

  follow(cam:PerspectiveCamera, track:Track, driver:Racer, frame:TrackFrame, ahead:TrackFrame,
         here:Vector3, back:number, height:number, sway:number, intro:number, slide=0) {
    const { distance, lateral, yaw } = driver
    const { position, forward, right } = frame
    const eye = cam.position
    const aim = this.aim
    if (back < 0) {
      // The road can double back inside the usual bumper sight distance.
      // The chord to the next short section keeps the apex in the windscreen.
      const road = track.at(distance + 9.5, this.station)
      eye.copy(here).addScaledVector(forward, -back).addScaledVector(right, sway)
      eye.y += height + sway * .6
      aim.copy(road.position).addScaledVector(road.right, .79 * lateral + yaw * 1.38)
      aim.y += 1.1
      cam.lookAt(aim)
      return
    }

    // Integrate heading change across the car. This responds before turn-in
    // and suppresses short spikes in instantaneous centreline curvature.
    const rear = track.at(distance - 9, this.station)
    const tight = MathUtils.smoothstep(1 - rear.forward.dot(ahead.forward), .08, 1.45)
    const opening = 1 - MathUtils.smootherstep(distance, 0, 32)
    const tall = hasTallCab(driver.car)
    const reach = MathUtils.lerp(back, MathUtils.clamp(back, 7.16, tall ? 7.92 : 7.55), tight)
    const arm = MathUtils.lerp(reach, Math.max(back, 11.5), opening)
    const station = track.at(distance - arm, this.station)
    const desired = (here.x - arm * forward.x - station.position.x) * station.right.x
      + (here.z - arm * forward.z - station.position.z) * station.right.z
      + sway + slide - .52 * yaw - 1.36 * intro
    const limit = descentWidth(distance - arm) * .5 - .53
    eye.copy(station.position).addScaledVector(station.right, limit * Math.tanh(desired / limit))
    eye.y += height + 2.55 * tight + .6 * sway + opening * Math.max(0, 3.22 - height)

    // A small yaw lead reveals the exit while the car stays near the lower
    // centre. Aim relative to its body so a steep downhill never crops it.
    const bend = (ahead.position.x - position.x) * right.x + (ahead.position.z - position.z) * right.z
    const lead = Math.tanh(bend * .15) * (.15 + .185 * tight) + yaw * .106
    aim.copy(here)
    aim.x -= (here.z - eye.z) * lead
    aim.z += (here.x - eye.x) * lead
    aim.y += tall ? 1.22 : .8
    cam.lookAt(aim)
    cam.rotateX(.127 + .029 * tight)
    cam.fov += 6 * tight
  }

  replay(eye:Vector3, track:Track, driver:Racer, side:number, lead:number, height:number) {
    // Track just inside the finish posts and continue along the runout.
    // Pull forward if the car moves toward the lens to preserve its size.
    const limit = descentWidth(driver.distance) * .5 - .55
    const x = MathUtils.clamp(driver.lateral + side, -limit, limit)
    const clearance = Math.abs(side) - Math.abs(x - driver.lateral)
    const road = track.at(driver.distance + lead + .82 + .52 * clearance, this.station)
    eye.copy(road.position).addScaledVector(road.right, x)
    eye.y += height
  }
}
