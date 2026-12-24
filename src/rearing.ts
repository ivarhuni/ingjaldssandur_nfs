import { MathUtils } from 'three'
import { NitroBurn } from './nitro-burn'
import { springsFor, type SprungBody } from './sprung-body'
import type { Car } from './types'

// How a machine rears up as its nitro bottle lights: a car squats and lets its
// front wheels hop, a tractor stands up like a horse, and the motorbike rides on
// its hind wheel for as long as the bottle lasts. Drawing only.

/** Radians the nose stands up: as it lights, while it burns, and at the third step. */
type Rear = [lit:number, burning:number, third:number]
const rears:Partial<Record<Car['id'], Rear>> = {
  motorbike:[.30, .24, .40],
  massey:[.15, .035, .07], 'massey-rally':[.17, .04, .09], 'massey-rod':[.20, .06, .13], 'massey-super':[.21, .07, .15], 'massey-max':[.19, .05, .12],
  rover:[.055, .010, .018], toggi:[.055, .010, .018], volvo:[.045, .008, .016],
  lundi:[.028, .004, .008], lancer:[.038, .006, .012],
}
const usual:Rear = [.040, .007, .014]

export class Rearing {
  readonly burn = new NitroBurn()
  /** Radians the nose stands up now, over whatever the springs do. */
  up = 0
  /** Metres from the middle back to the rear axle, and from axle to axle. */
  readonly rear:number
  readonly reach:number
  private rate = 0
  private readonly how:Rear

  constructor(id:Car['id']) {
    const s = springsFor(id)
    this.rear = s.rear
    this.reach = s.front + s.rear
    this.how = rears[id] ?? usual
  }
  reset() { this.burn.reset(); this.up = this.rate = 0 }

  update(dt:number, boosting:boolean, air:boolean, springs?:SprungBody) {
    if (!(dt > 0)) return this.up
    const {burn, how} = this, news = burn.update(dt, boosting)
    if (news === 'lit') springs?.kick(.95, 0, -.55)
    else if (news === 'step') springs?.kick(burn.step === 3 ? .62 : .42, 0, -.32)
    else if (news === 'out') springs?.kick(-.65 * burn.out, 0, -.2)
    // It is thrown up as it lights, sinks to what the bottle can hold, and climbs again at the last step.
    const third = MathUtils.smoothstep(burn.age, 1.5, 2)
    const aim = !burn.on || air ? 0 : MathUtils.lerp(MathUtils.lerp(how[0], how[1], MathUtils.smoothstep(burn.age, .22, .75)), how[2], third)
    // The exact motion of a spring towards aim, alike at every frame rate: up at once, down like a weight.
    const w = 2 * Math.PI * (aim > this.up ? 1.9 : 1.5), z = .72, wd = w * Math.sqrt(1 - z * z), decay = Math.exp(-z * w * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt) / wd, x = this.up - aim, v = this.rate
    this.up = aim + decay * (x * (c + z * w * s) + v * s)
    this.rate = decay * (v * (c - z * w * s) - x * w * w * s)
    // The front wheels come down on the road, and the springs take them.
    if (this.up < 0) {
      if (this.rate < -.12) springs?.kick(Math.max(-.6, this.rate * .7), 0, Math.max(-.5, this.rate * .35))
      this.up = this.rate = 0
    }
    return this.up
  }
}
