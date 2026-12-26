import { Vector3 } from 'three'
import type { FieldContext } from './field'
import type { Vehicle } from './types'
import { aimLamps, coneLies, lampPower, lampsOff } from './vehicle-light'

/**
 * The lamps of whatever is driven in a mission or in the open valley: the same cone
 * a race has (lamp-light.ts), on snow, gravel, grass and on what stands up in it.
 * Nothing is painted on the ground and nothing hangs in the air. Call it once the
 * machine stands where it stands in this frame; off() when it is out of the picture.
 */
export function dippedBeams(ctx: Pick<FieldContext, 'light' | 'ground'>, car: Vehicle | (() => Vehicle)) {
  const power = lampPower[ctx.light], road = new Vector3()
  /** lit: a dimmer. afloat: nothing under it to lay the light on. */
  const shine = (run: { readonly x: number, readonly z: number, readonly yaw: number }, lit = 1, afloat = false) => {
    if (!power) return
    const s = Math.sin(run.yaw), c = -Math.cos(run.yaw)
    road.set(run.x + s * coneLies, 0, run.z + c * coneLies)
    road.y = ctx.ground(road.x, road.z)
    aimLamps(typeof car === 'function' ? car() : car, { power: power * lit, road: afloat ? undefined : road })
  }
  return Object.assign(shine, { off() { if (power) lampsOff() } })
}
