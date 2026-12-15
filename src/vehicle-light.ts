import type { SpotLight, Vector3 } from 'three'
import type { Vehicle } from './types'

// Local offsets per metre of travel, shared with light scattered in the air.
export const dip = .059, spread = .014

// Before Three updates matrixWorld, the suspension and the car already have
// their final poses. Use them for every receiver, including a hidden bonnet.
export function lensCentre(out: Vector3, car: Vehicle, pair: Vehicle['lamps']['front'], side = 0) {
  const { root, lamps: { frame } } = car
  return out.set(side*pair[0], pair[1], pair[2])
    .applyQuaternion(frame.quaternion).add(frame.position)
    .applyQuaternion(root.quaternion).add(root.position)
}

export function aimHeadlights(beams: readonly [SpotLight, SpotLight], car: Vehicle) {
  const { root, lamps: { frame, front, emission } } = car
  for (let i=0;i<2;i++) {
    const beam = beams[i], side = 2*i-1
    lensCentre(beam.position, car, front, side)
    // Light the direction the car is pointing, even on a slide or a crest.
    // The visibility of the next corner must not turn the lamps ahead of time.
    beam.target.position.set(side*spread, -dip, -1)
      .applyQuaternion(frame.quaternion).applyQuaternion(root.quaternion)
      .multiplyScalar(14).add(beam.position)
    beam.color.setHex(emission.y ? 0xffe2ab : 0xe1f4ff)
  }
}
