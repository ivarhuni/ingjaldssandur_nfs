import type { Drive } from './types'

// The drone of the round-up: guided while only the pedal is held, free as soon as
// somebody steers, and up or down by hand. Metres of the valley, forward (sin yaw, -cos yaw).

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const angle = (n: number) => Math.atan2(Math.sin(n), Math.cos(n))
// A hand on the height moves it at this many m/s between a floor and a ceiling. Let
// go, it stays; guidance takes the height back once the pedal flies it again.
const liftRate = 5, lowest = 2.5, highest = 24, handHold = 1.5
interface Spot { x: number; z: number }

export class Drone {
  x: number; z: number; altitude = 1; yaw: number; vx = 0; vz = 0
  guided = false
  private manual = 0
  private turn = 0
  private handAlt?: number
  private handIdle = 0
  private holding = false
  constructor(x: number, z: number, yaw: number) { this.x = x; this.z = z; this.yaw = yaw }
  heading(to: Spot) { return Math.atan2(to.x - this.x, this.z - to.z) }
  /** Back under guidance, looking at the target. */
  reset(target: Spot) {
    this.manual = this.turn = this.vx = this.vz = 0
    this.yaw = this.heading(target)
    this.handAlt = undefined
  }
  /** target: where guidance goes; watch: what it looks at; low: metres over the ground there. */
  step(dt: number, input: Drive & { lift?: number }, target: Spot, watch: Spot, low: number) {
    const raw = Number.isFinite(input.lift) ? clamp(input.lift!, -1, 1) : 0
    this.holding = Math.abs(raw) > (this.holding ? .06 : .1)
    const lift = this.holding ? raw : 0, steering = Math.abs(input.steer) > .08
    this.manual = steering ? .95 : Math.max(0, this.manual - dt)
    this.guided = !this.manual && input.throttle > .01 && !input.brake
    const throttle = input.throttle * (1 - input.brake), cruise = (input.boost ? 25 : 16) * (this.guided ? Math.max(.3, throttle) : throttle)
    let vx: number, vz: number
    if (this.guided) {
      // It can slide sideways while it looks at the sheep.
      const dx = target.x - this.x, dz = target.z - this.z, far = Math.hypot(dx, dz), k = Math.min(cruise, far * 2.2) / Math.max(.01, far)
      vx = dx * k; vz = dz * k
      this.turn = clamp(angle(this.heading(watch) - this.yaw) * 4, -2.6, 2.6)
    } else {
      this.turn += (input.steer * 2.36 - this.turn) * Math.min(1, dt * 12)
      vx = Math.sin(this.yaw) * cruise; vz = -Math.cos(this.yaw) * cruise
    }
    this.yaw = angle(this.yaw + this.turn * dt)
    const answer = Math.min(1, dt * (input.brake ? 10 : 4.4))
    this.vx += (vx - this.vx) * answer
    this.vz += (vz - this.vz) * answer
    this.x += this.vx * dt
    this.z += this.vz * dt
    if (lift) {
      this.handAlt = clamp((this.handAlt ?? this.altitude) + lift * liftRate * dt, lowest, highest)
      this.handIdle = 0
    } else if (this.handAlt !== undefined) {
      this.handIdle += dt
      if (this.guided && this.handIdle > handHold) this.handAlt = undefined
    }
    const height = this.handAlt ?? (input.boost ? 11 : input.brake ? 3.5 : low)
    this.altitude += (height - this.altitude) * Math.min(1, dt * 2)
  }
}
