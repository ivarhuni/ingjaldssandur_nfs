import { MathUtils } from 'three'

// What a bottle does from the moment it opens to the last pop. It lights with a
// bang, and as long as nobody lets go it climbs in three steps: a jet, a jet with
// burning tyres, and a car that is itself on fire. A gear change shuts it for an
// eighth of a second and does not count. Pictures, lens, springs and sound each
// keep one of these and feed it the same, so all of them turn on the same frame.

/** Seconds after lighting at which each step begins. */
export const nitroSteps = [0, .7, 1.6] as const
/** A gap no longer than this is a gear change. */
export const nitroGap = .24
/** Seconds after the green light, and after the tyres let go of a slide, in which lighting is perfect. */
export const perfectWindow = { start: .5, slide: .45 } as const

const { smoothstep } = MathUtils
export type NitroNews = 'lit' | 'step' | 'out' | undefined

export class NitroBurn {
  on = false
  /** Seconds since it lit. After it went out: how long it had burned. */
  age = 0
  /** 0 while cold, then 1, 2 and 3. */
  step = 0
  /** 1 as it lights, gone after a third of a second. */
  strike = 0
  /** The same at each later step. */
  rise = 0
  /** 1 as it goes out, gone after most of a second. */
  out = 0
  /** 1 when it was lit at the right moment, gone after a second. */
  perfect = 0
  /** Follows the steps without a jump, 0 to 1. */
  heat = 0
  private off = 0

  reset() {
    this.on = false
    this.age = this.step = this.strike = this.rise = this.out = this.perfect = this.heat = this.off = 0
  }

  /** Whether gas flows this very moment. */
  get flowing() { return this.on && this.off === 0 }

  update(dt: number, boosting: boolean, perfect = false): NitroNews {
    if (!(dt > 0)) return
    this.strike = Math.max(0, this.strike - dt / .34)
    this.rise = Math.max(0, this.rise - dt / .42)
    this.out = Math.max(0, this.out - dt / .85)
    this.perfect = Math.max(0, this.perfect - dt / 1.1)
    let news: NitroNews
    if (boosting) {
      this.off = 0
      if (!this.on) {
        this.on = true
        this.age = 0
        this.step = 1
        this.strike = 1
        this.out = 0
        if (perfect) this.perfect = 1
        news = 'lit'
      } else {
        this.age += dt
        if (perfect && !this.perfect && this.age < .3) this.perfect = 1
        const step = this.age >= nitroSteps[2] ? 3 : this.age >= nitroSteps[1] ? 2 : 1
        if (step > this.step) {
          this.step = step
          this.rise = 1
          news = 'step'
        }
      }
    } else if (this.on && (this.off += dt) > nitroGap) {
      this.on = false
      this.step = 0
      // A tap goes out with a cough, a whole bottle with a roar.
      this.out = .35 + .65 * smoothstep(this.age, .15, 1.4)
      news = 'out'
    }
    const aim = this.on ? .30 + .30 * smoothstep(this.age, nitroSteps[1] - .1, nitroSteps[1] + .3) + .40 * smoothstep(this.age, nitroSteps[2] - .1, nitroSteps[2] + .5) : 0
    this.heat += (aim - this.heat) * -Math.expm1(-dt * (aim > this.heat ? 7 : 3.2))
    if (!this.on && this.heat < .004) this.heat = 0
    return news
  }
}

/** Lit with the green light, or as the tyres let go of a slide. pushing is what a slide pays out by itself: it runs before the bottle opens. */
export function perfectMoment(sinceGreen: number, released = Infinity, pushing = 0) {
  return sinceGreen >= 0 && sinceGreen < perfectWindow.start || released < pushing + perfectWindow.slide
}
