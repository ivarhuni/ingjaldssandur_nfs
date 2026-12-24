import type { Race } from './race'

type Driven = Pick<Race, 'rpm' | 'throttle' | 'gear' | 'powerCut' | 'countdown' | 'time' | 'player' | 'items'>

// What the driver does with the player's engine, from the state of the race.
// The kernel in engine-core-worklet.js turns these into sound.
export class EngineDriver {
  rpm = 900
  pedal = 0      // 0 to 1, and 1.15 for a moment after a gear change
  cut = 0        // ignition off, 0 to 1
  boost = 0
  stall = 0      // the engine misses after a hit
  private gear: number
  private remote?: number
  private followsGearbox = false
  private surge = 0
  private blip = 0
  private react = -1
  private hurt = Infinity
  private flight = 0
  private touch = 0

  constructor(race: Driven) { this.gear = race.gear }

  // cut and boost come from the gearbox and the bottle: RaceFoley or Induction.
  // flying: the wheels hang in the air.
  update(race: Driven, dt: number, cut: number, boost: boolean, flying = false) {
    const p = race.player, {gear} = race
    if (gear !== this.gear) {
      // A jump in time, such as a resumed race, is not a gear change.
      if (dt < .18 && p.speed > 5) {
        if (gear > this.gear) this.surge = .07
        else this.blip = .09
      }
      this.gear = gear
    }
    // Only LAN seats carry a crank speed on the chassis. Keep smoothing
    // in the ear so this cannot alter the HUD, replay or network interpolation.
    if (p.rpm !== undefined) {
      const last = this.remote ?? race.rpm
      this.remote = last + (race.rpm - last) * (1 - Math.exp(-dt / .09))
    } else this.remote = undefined
    this.rpm = this.remote ?? race.rpm
    this.pedal = race.throttle
    // On a live gearbox, let the clutch decide exactly when the engine
    // catches. A field ride or a LAN replay supplies gear changes alone,
    // so keep the selector's envelope there.
    if (race.powerCut) this.followsGearbox = true
    else if (!cut) this.followsGearbox = false
    this.cut = this.followsGearbox ? Number(race.powerCut) : cut
    this.boost = Number(boost)
    this.stall = 0

    // The next gear bites and the load comes back harder than it left.
    if (this.surge > 0 && this.cut <= 0) {
      this.surge -= dt
      this.pedal *= 1.15
    }
    // Braking down the gears: a blip to match the revs.
    if (this.blip > 0) {
      this.blip -= dt
      if (race.throttle < .6) { this.pedal = .6; this.cut = 0 }
    }
    // Nothing holds the wheels back up there: the revs climb towards a fifth above
    // and the load goes out of the note. The ground takes it all back at once.
    if (flying) { this.flight = Math.min(1, this.flight + dt / .42); this.touch = this.flight > .35 ? .16 : 0 }
    else { this.flight = Math.max(0, this.flight - dt / .08); this.touch = Math.max(0, this.touch - dt) }
    if (this.flight) {
      this.rpm = Math.max(this.rpm, Math.min(7120, this.rpm * (1 + .5 * this.flight ** .75)))
      if (flying) this.pedal *= 1 - .5 * this.flight
    }
    if (!flying && this.touch) this.pedal = Math.max(this.pedal, 1.15 * race.throttle)
    // At top speed in the last gear the simulation rests on the red line. Stay
    // a breath under the limiter there, or a long straight stutters to its end.
    if (gear >= 6) this.rpm = Math.min(7120, this.rpm)

    // A hit takes the load away, the revs sag, and the engine stumbles and catches.
    const state = race.items?.player, react = state?.reaction ? state.react : -1
    // A light knock only has the stumble.
    if (react >= 0 && (this.react < 0 || react < this.react - .05)) this.hurt = state!.reaction!.pose === 'shake' ? .4 : 0
    else this.hurt += dt
    this.react = react
    if (this.hurt < .25) { this.pedal = 0; this.cut = 1 }
    if (this.hurt < .85) {
      this.stall = this.hurt < .25 ? 1 : 1 - (this.hurt - .25) / .6
      this.rpm = Math.max(Math.min(700, this.rpm), this.rpm * (1 - .28 * this.stall))
    }

    // On the grid the child's own engine starts first: the starter, then a flare.
    const turned = 3 - race.countdown
    if (race.time === 0 && turned >= 0 && turned < .6) {
      if (turned < .34) { this.rpm = 230 + 60 * Math.sin(turned * 46); this.pedal = .3; this.cut = 1 }
      else { this.rpm = Math.max(this.rpm, 2700); this.pedal = Math.max(this.pedal, .55) }
    }
  }
}
