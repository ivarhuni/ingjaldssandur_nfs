import type { Race } from './race'
import type { Car } from './types'

// Compressor tone (Hz), time to spool (seconds), pressure-relief pulses,
// casing resonance (Hz) and stereo placement. The two triples have a
// single stack, the chopped headers bark sooner and the six carries boost.
type Voice = { whistle: number, rise: number, taps: number, knock: number, side: number }
const voices: Partial<Record<Car['id'], Voice>> = {
  massey:         { whistle: 698, rise: .39, taps: 2, knock: 134, side: -.29 },
  'massey-rally': { whistle: 915, rise: .17, taps: 3, knock: 181, side: -.24 },
  'massey-rod':   { whistle: 776, rise: .22, taps: 2, knock: 118, side: .27 },
  'massey-super': { whistle: 988, rise: .14, taps: 4, knock: 166, side: .19 },
  'massey-max':   { whistle: 863, rise: .28, taps: 3, knock: 146, side: -.18 },
}

const clamp = (x: number) => Math.max(0, Math.min(1, x))

// A sound envelope driven only by the public simulation state. Keep a
// single instance per driver so high-refresh frames never allocate voices.
export class Induction {
  private armed = false
  private cutLeft = 0
  private cooldown = 0
  private gear: number
  private boost: boolean
  private speed: number
  pressure = 0
  cut = 0
  kick = false
  vent = 0
  shift = 0

  static fits(car: Car) {
    return !!voices[car.id]
  }

  static for(race: Race) {
    const voice = voices[race.player.car.id]
    return voice && new Induction(voice, race)
  }

  private constructor(readonly voice: Voice, race: Race) {
    this.gear = race.gear
    this.boost = race.player.boost
    this.speed = race.player.speed
  }

  update(race: Race, dt: number, bottleOpen = race.player.boost) {
    const { player, throttle, gear, rpm } = race
    this.shift = 0
    this.kick = false
    this.vent = 0
    if (dt <= 0) return
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.cutLeft = Math.max(0, this.cutLeft - dt)
    const moving = race.countdown <= 0 && player.speed > 4 && player.finished === null
    // Recovery can drop directly from top gear to first while still rolling.
    // Discard the old load to keep that cut quiet.
    const reset = gear === 1 && player.speed < 11 && this.speed - player.speed > 3 + 30 * dt
    if (reset) this.pressure = this.cooldown = 0
    if (moving && !reset && dt < .2) {
      this.shift = Math.sign(gear - this.gear)
      if (this.shift) this.cutLeft = this.shift > 0 ? .105 : .078
      // Require a loaded intake before a lift. Wide hysteresis suppresses
      // repeated flutter from small analogue pedal movements.
      if (throttle > .66 && this.pressure > .33) this.armed = true
      const lift = this.armed && throttle < .32 && !bottleOpen
      const off = this.boost && !bottleOpen
      if (lift || off) {
        if (!this.cooldown && this.pressure > .22) {
          this.vent = this.pressure * (lift ? 1 : .72)
          this.pressure *= lift ? .34 : .66
          this.cooldown = .19
        }
        this.armed = false
      }
      this.kick = bottleOpen && !this.boost && !this.cooldown
      if (this.kick) this.cooldown = .10
    } else {
      this.armed = false
      this.cutLeft = 0
    }
    this.gear = gear
    this.boost = bottleOpen
    this.speed = player.speed
    this.cut = clamp(this.cutLeft / .056)
    const target = moving ? throttle * clamp((rpm - 1200) / 4900) * (player.boost ? 1 : .73) : 0
    const tau = target > this.pressure ? this.voice.rise : .21
    this.pressure += (target - this.pressure) * (1 - Math.exp(-dt / tau))
  }
}
