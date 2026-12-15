// Render-only sprung mass. Axles, contact shadows and race physics stay in
// the road frame. Positive roll leans left and positive pitch lifts the nose.
export class Suspension {
  roll = 0
  pitch = 0
  heave = 0
  private rollRate = 0
  private pitchRate = 0
  private heaveRate = 0
  private speed?: number
  private acceleration = 0
  private previousRpm = 900

  constructor(private readonly tractor: boolean) {}

  update(dt: number, speed: number, steer: number, brake: boolean, boost: boolean, gridRpm?: number): void {
    if (!(dt > 0)) {
      this.roll = this.pitch = this.heave = 0
      this.rollRate = this.pitchRate = this.heaveRate = 0
      this.previousRpm = gridRpm ?? 900
      this.acceleration = 0
      this.speed = speed
      return
    }

    // Speed advances on 120 Hz ticks, sometimes twice or zero times per
    // render. Smooth its derivative before limiting the weight transfer.
    // A collision, recovery or replay seek must not launch the suspension.
    const delta = speed - (this.speed ?? speed)
    this.speed = speed
    const raw = Math.max(-70, Math.min(70, delta / dt))
    const change = (raw - this.acceleration) * -Math.expm1(-32 * dt)
    this.acceleration += change
    const average = raw - change / (32 * dt)
    const moving = Math.min(1, speed / 5)
    let load = Math.max(-1, Math.min(1, average / 17))
    if (brake) load = Math.min(load, -.52 * moving)
    else if (boost) load = Math.max(load, .6 * moving)

    // Steering authority ramps up to 22 m/s in Race.control. Limit the
    // combined travel at the loaded corner, where brake dive and roll add.
    const lean = Math.max(-1, Math.min(1, steer)) * Math.min(1, speed / 22)
    // A blip spins up the unloaded engine. Apply the reaction torque to
    // the body spring, never to the steering or tyre contact transforms.
    // A steady throttle settles back to level and lifting reverses the kick.
    const omega = this.tractor ? 13.5 : 18.5
    const impulse = gridRpm === undefined ? 0 : (gridRpm-this.previousRpm) / 5450
    this.previousRpm = gridRpm ?? 900
    const torque = Math.max(-.026, Math.min(.026, impulse*.62 / (dt*omega*omega)))
    const roll = lean * (this.tractor ? .036 : .031) + torque
    const pitch = load * (this.tractor ? .029 : .019)
    const travel = this.tractor
      ? 1.27 * Math.abs(roll) + 1.18 * Math.abs(pitch)
      : .95 * Math.abs(roll) + 1.41 * Math.abs(pitch)
    const limit = this.tractor ? .046 : .031
    const scale = travel > limit ? limit / travel : 1
    const heave = Math.max(-.14 * travel, travel * scale - (this.tractor ? .034 : .019))

    // Exact damped oscillator for a fixed target over this frame. Use the
    // same transition matrix for all three axes. Damping ratio 0.8 gives
    // a single small rebound, with slower settling on the taller tractors.
    const decay = Math.exp(-.8 * omega * dt)
    const c = decay * Math.cos(.6 * omega * dt)
    const s = decay * Math.sin(.6 * omega * dt) / (.6 * omega)
    const position = c + .8 * omega * s
    const velocity = c - .8 * omega * s
    const stiffness = omega * omega * s
    const dr = this.roll - roll * scale
    const dp = this.pitch - pitch * scale
    const dh = this.heave - heave
    this.roll += (position - 1) * dr + s * this.rollRate
    this.pitch += (position - 1) * dp + s * this.pitchRate
    this.heave += (position - 1) * dh + s * this.heaveRate
    this.rollRate = velocity * this.rollRate - stiffness * dr
    this.pitchRate = velocity * this.pitchRate - stiffness * dp
    this.heaveRate = velocity * this.heaveRate - stiffness * dh
  }
}
