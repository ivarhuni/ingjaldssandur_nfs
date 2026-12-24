import type { Object3D } from 'three'
import type { Car } from './types'

// A body on four springs. Drawing only: the simulation stays a point on the
// road, and this is what its weight looks like. The wheels follow the ground,
// the body follows the wheels, late. Positive roll leans left, positive pitch
// lifts the nose, positive heave lifts the body; metres, radians, seconds.

/** What pushes a body about in one frame. Wheels in the order front left, front right, rear left, rear right. */
export interface BodyLoad {
  along:number          // m/s² forwards
  across:number         // m/s² to the right: a bend to the right is positive
  lift:number           // m/s² of the road's long waves
  tip:number            // the same, right side against left
  wheels:[number, number, number, number]   // ground under each tyre, metres
  air:boolean           // no tyre touches the ground
  slam:number           // m/s downwards at the frame of touchdown, else 0
  lock:number           // radians the front wheels point away from the nose, right positive
  knock?:number         // m/s sideways that another car has just given it, right positive
  shunt?:number         // the same along the road
}
export const restingLoad = ():BodyLoad => ({along:0, across:0, lift:0, tip:0, wheels:[0, 0, 0, 0], air:false, slam:0, lock:0})

const deg = Math.PI / 180, tau = 2 * Math.PI
/** Spring rates in hertz, damping as a share of critical, the most it moves, and where the tyres stand. */
export interface Springs {
  heave:[hz:number, damping:number], pitch:[hz:number, damping:number], roll:[hz:number, damping:number]
  lean:number, squat:number, dive:number     // radians at the limit
  bump:number, droop:number                  // metres of travel up and down
  half:number, front:number, rear:number     // tyre positions
}
const springs = {
  car:     {heave:[1.8, .38], pitch:[2.0, .44], roll:[1.8, .44], lean:4.6 * deg, squat:2.5 * deg, dive:2.9 * deg, bump:.075, droop:.105, half:.77, front:1.3, rear:1.33},
  low:     {heave:[2.2, .42], pitch:[2.4, .48], roll:[2.2, .48], lean:3.1 * deg, squat:1.9 * deg, dive:2.2 * deg, bump:.055, droop:.08, half:.8, front:1.2, rear:1.2},
  tall:    {heave:[1.4, .3], pitch:[1.5, .34], roll:[1.3, .34], lean:6.4 * deg, squat:3.4 * deg, dive:4 * deg, bump:.12, droop:.17, half:.78, front:1.3, rear:1.33},
  tractor: {heave:[1.35, .17], pitch:[1.2, .2], roll:[.95, .28], lean:7 * deg, squat:4.8 * deg, dive:3.4 * deg, bump:.08, droop:.04, half:.88, front:1.7, rear:1.15},
  // The lean of a motorbike is its own affair (motorbike.ts). These are its forks.
  bike:    {heave:[2.1, .36], pitch:[2.3, .4], roll:[2, .5], lean:0, squat:3.2 * deg, dive:4.4 * deg, bump:.07, droop:.1, half:.05, front:.74, rear:.72},
} as const satisfies Record<string, Springs>
export function springsFor(id:Car['id']):Springs {
  return id === 'motorbike' ? springs.bike : id.startsWith('massey') ? springs.tractor : id === 'rover' || id === 'toggi' ? springs.tall : id === 'lancer' || id === 'lundi' ? springs.low : springs.car
}

export class Spring {
  at = 0
  rate = 0
  constructor(private readonly hz:number, private readonly damping:number) {}
  // The exact motion towards a target that holds still for this frame: the same at 30 and at 240 frames a second.
  to(target:number, dt:number) {
    const w = tau * this.hz, z = this.damping, wd = w * Math.sqrt(1 - z * z), decay = Math.exp(-z * w * dt)
    const c = Math.cos(wd * dt), s = Math.sin(wd * dt) / wd, x = this.at - target, v = this.rate
    this.at = target + decay * (x * (c + z * w * s) + v * s)
    this.rate = decay * (v * (c - z * w * s) - x * w * w * s)
  }
  still() { this.at = this.rate = 0 }
}
/** The springs under the body of a machine, by its root: whoever knocks it from outside asks here. */
export const springsOf = new WeakMap<Object3D, SprungBody>()

const soft = (x:number, limit:number) => limit * Math.tanh(x / limit)

export class SprungBody {
  roll = 0
  pitch = 0
  heave = 0
  /** Height of each hub over its place at rest, and how far each wheel leans in at the top. */
  readonly hub:[number, number, number, number] = [0, 0, 0, 0]
  readonly camber:[number, number, number, number] = [0, 0, 0, 0]
  /** Above 0 in the frame the belly meets the road, up to 1. */
  bottomed = 0
  private readonly up:Spring
  private readonly nod:Spring
  private readonly lean:Spring
  private along = 0
  private across = 0

  constructor(readonly springs:Springs) {
    this.up = new Spring(...springs.heave)
    this.nod = new Spring(...springs.pitch)
    this.lean = new Spring(...springs.roll)
  }

  reset() {
    this.up.still(); this.nod.still(); this.lean.still()
    this.roll = this.pitch = this.heave = this.along = this.across = this.bottomed = 0
    this.hub.fill(0); this.camber.fill(0)
  }

  /** A shove from outside: a boost that lights, a hit, a shot. Radians and metres a second. */
  kick(pitch:number, roll = 0, heave = 0) { this.nod.rate += pitch; this.lean.rate += roll; this.up.rate += heave }

  update(dt:number, load:Readonly<BodyLoad>) {
    this.bottomed = 0
    if (!(dt > 0)) return
    const {lean, squat, dive, bump, droop, half, front, rear} = this.springs, {hub, camber} = this
    // A hit takes thirty metres a second in one tick. The springs hear a short, bounded push instead.
    const ease = -Math.expm1(-26 * dt)
    this.along += (Math.max(-34, Math.min(26, load.along)) - this.along) * ease
    this.across += (Math.max(-60, Math.min(60, load.across)) - this.across) * ease
    const wUp = tau * this.springs.heave[0], wLean = tau * this.springs.roll[0], share = load.air ? 0 : 1
    for (let i = 0; i < 4; i++) {
      const want = load.air ? -droop : load.wheels[i]
      hub[i] += (want - hub[i]) * -Math.expm1(-dt * (load.air ? 11 : 95))
    }
    const mean = share * (hub[0] + hub[1] + hub[2] + hub[3]) * .25
    const tilt = share * (hub[0] + hub[1] - hub[2] - hub[3]) * .5 / (front + rear), twist = share * (hub[1] + hub[3] - hub[0] - hub[2]) * .25 / half
    const push = this.along, pull = push > 0 ? squat * Math.tanh(push / 9) : -dive * Math.tanh(-push / 11)
    // Cornering presses the body down a little as well as over.
    const side = Math.tanh(this.across / 17)
    this.nod.to(share * pull + tilt, dt)
    this.lean.to(share * (lean * side + soft(load.tip / (half * wLean * wLean), .03)) + twist, dt)
    this.up.to(share * (soft(load.lift / (wUp * wUp), .05) - .012 * side * side) + mean, dt)
    if (load.slam > 0) {
      this.up.rate -= Math.min(2.6, .34 * load.slam)
      this.nod.rate -= Math.min(.5, .05 * load.slam)
    }
    // Another car throws the body over the way a hand rocks a boat: over at once, and back twice.
    if (load.knock) { this.lean.rate += Math.max(-1.5, Math.min(1.5, .42 * load.knock)); this.up.rate += Math.min(.5, .12 * Math.abs(load.knock)) }
    if (load.shunt) this.nod.rate += Math.max(-.8, Math.min(.8, .12 * load.shunt))
    // The bump stop gives a quarter back.
    if (this.up.at < -bump) {
      if (this.up.rate < 0) { this.bottomed = Math.min(1, -this.up.rate / 1.6); this.up.rate *= -.25 }
      this.up.at = -bump
    }
    this.up.at = Math.min(this.up.at, droop * .8)
    this.heave = this.up.at
    this.pitch = Math.max(-1.9 * dive, Math.min(1.9 * squat, this.nod.at))
    this.roll = Math.max(-1.7 * lean, Math.min(1.7 * lean, this.lean.at))
    // A wheel that is pressed into its arch leans in at the top, one that hangs leans out.
    for (let i = 0; i < 4; i++) {
      const x = i % 2 ? half : -half, z = i < 2 ? front : -rear
      const into = hub[i] - (this.heave + this.pitch * z + this.roll * x)
      camber[i] = Math.max(-.05, Math.min(.085, .62 * into)) * (i % 2 ? 1 : -1)
    }
  }
}
