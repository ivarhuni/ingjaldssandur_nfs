import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { lampNumber } from '../src/lamp-light'
import type { SkyLight } from '../src/sky'
import type { VehicleModel } from '../src/types'
import { lampPower, lampStop, tailOf } from '../src/vehicle-light'

const at = new Vector3(), way = new Vector3()
/** The red on the ground belongs to the car as this picture shows it: its place on the springs and the brake of this frame. Returns how strong it is. */
export function lampsNow(model: VehicleModel, light: SkyLight) {
  const { emission } = model.lamps
  tailOf(at, way, model)
  assert.ok(Math.hypot(lampNumber(7, 0) - at.x, lampNumber(7, 1) - at.y, lampNumber(7, 2) - at.z) < 1e-3, 'the red lies where the lamps are now')
  const strong = lampStop() * lampPower[light] * (.055 * (1 + Math.min(0, emission.x)) + .16 * Math.max(0, emission.x))
  assert.ok(Math.abs(lampNumber(7, 3) - strong) < 1e-6, 'the brake of this frame: ' + lampNumber(7, 3) + ' for ' + strong)
  return strong
}
