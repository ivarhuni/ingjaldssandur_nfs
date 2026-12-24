import { MathUtils, type Vector3 } from 'three'
import { roughness } from './ground-feel'
import { NitroBurn } from './nitro-burn'
import { deckAt } from './set-piece-director'
import type { Attitude } from './attitude'
import type { Racer, Track, TrackFrame } from './types'

const { clamp, lerp, smoothstep, smootherstep } = MathUtils
const tau = 2 * Math.PI

// The chase lens on a crane behind the car: low, close and late. It stands
// where a driver's eye wants the car, big in the lower half with the road open
// over its roof, and it is the last thing to hear about whatever the car does.

/** Metres from the middle of the car, metres over the road, radians down. */
export interface RigFit { arm:number, rise:number, dip:number }
const fits = {
  car:     {arm:6.20, rise:2.20, dip:.126},
  tall:    {arm:6.70, rise:2.68, dip:.138},
  tractor: {arm:7.90, rise:3.46, dip:.156},
  bike:    {arm:5.05, rise:1.98, dip:.122},
} as const satisfies Record<string, RigFit>
export function rigFor(id:string):RigFit {
  return id.startsWith('massey') ? fits.tractor : id === 'rover' || id === 'toggi' ? fits.tall : id === 'motorbike' ? fits.bike : fits.car
}

/** Degrees up and down in a 16:9 picture, at the third step of a bottle. */
export const widest = 72

class Spring {
  at = 0
  rate = 0
  constructor(private readonly hz:number, private readonly damping:number) {}
  to(target:number, dt:number) {
    const w = tau * this.hz, z = Math.min(.999, this.damping), wd = w * Math.sqrt(1 - z * z), decay = Math.exp(-z * w * dt)
    const c = Math.cos(wd * dt), s = Math.sin(wd * dt) / wd, x = this.at - target, v = this.rate
    this.at = target + decay * (x * (c + z * w * s) + v * s)
    this.rate = decay * (v * (c - z * w * s) - x * w * w * s)
    return this.at
  }
  set(at:number) { this.at = at; this.rate = 0 }
}

// Smooth noise along the road, so the shake runs faster as the car does and stands still with it.
function wander(x:number, seed:number) {
  const i = Math.floor(x), u = x - i, h = (n:number) => { const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1 }
  return lerp(h(i), h(i + 1), u * u * (3 - 2 * u))
}

export interface RigInput {
  r:Racer & {sideSpeed?:number}
  track:Track
  here:TrackFrame          // the road under the car
  far:TrackFrame           // the road at reach() metres ahead
  attitude:Attitude
  boost:boolean
  /** The bottle was opened at the right moment. */
  perfect?:boolean
  /** Metres a jump holds the car up. */
  lift:number
  impact:number, impactSide:number
  /** 0 to 1: something stands on the roof, and the lens has to see over it. */
  carry:number
  aspect:number
  wide:boolean
  running:boolean
  /** 0 on the road, 1 out in the heath: lower, closer and wider there. */
  heath?:number
  /** The car is on a ramp or just off it: the lens keeps over the planks that it has left behind. */
  ramp?:boolean
  /** This jump is flown with the car: behind it and a little below, so that it hangs in the upper middle over the valley until it comes down. */
  high?:boolean
}

/** Seconds that the lens looks ahead for a deck. */
const lead = .12
/** Metres over the car's wheels, and radians down, that a high jump is seen from. */
const high = {rise:.2, dip:.095}

export class ChaseRig {
  private readonly arm = new Spring(1.5, .82)
  private readonly rise = new Spring(1.6, .9)
  // A nitro bottle throws the lens back, and then pulls it along: the picture
  // opens and the world stretches past, with road enough below the car for its
  // whole flame. It is thrown again at each step, and runs up on the car as the
  // bottle goes out.
  readonly nitro = new NitroBurn()
  private readonly thrown = new Spring(1.75, .62)
  private readonly gape = new Spring(2.3, .7)
  private readonly swing = new Spring(1.25, .8)
  private readonly look = new Spring(1.05, .95)
  private readonly tilt = new Spring(1.3, .7)
  private readonly climb = new Spring(1.35, .85)  // follows the car into the air, late
  private readonly gaze = new Spring(7, .95)    // looks after the car, never with a jerk
  private readonly bob = new Spring(1.5, .4)
  private readonly nod = new Spring(2.1, .55)
  private readonly knock = new Spring(2.6, .42)
  private readonly over = new Spring(.9, .95)
  private settled = 0
  private speed?:number
  private push = 0
  private impact = 0
  private fresh = true

  /** Metres ahead of the car that the lens looks at. */
  static reach(speed:number) { return clamp(8 + .36 * speed, 10, 27) }

  reset() {
    for (const s of [this.arm, this.rise, this.thrown, this.gape, this.swing, this.look, this.tilt, this.climb, this.gaze, this.bob, this.nod, this.knock, this.over]) s.set(0)
    this.nitro.reset()
    this.settled = this.push = this.impact = 0
    this.speed = undefined
    this.fresh = true
  }

  /** A landing, 0 to 1: the lens sinks after the car and nods. */
  land(weight:number) { this.bob.rate -= 3.6 * weight; this.nod.rate += .34 * weight }

  /**
   * Places eye and target. here is the point on the road under the car, before
   * any lift. Returns the field of view of a 16:9 picture and the roll of the lens.
   */
  place(dt:number, q:RigInput, spot:Vector3, eye:Vector3, target:Vector3, out:{fov:number, roll:number}) {
    const {r, here, far, attitude, track} = q, v = r.speed, fit = rigFor(r.car.id), {load} = attitude
    const pace = smootherstep(v, 3, 58), first = this.fresh
    const push = dt > 0 ? clamp((v - (this.speed ?? v)) / (dt * 15), -1.2, 1) : 0
    if (dt > 0) { this.push += (push - this.push) * -Math.expm1(-7 * dt); this.speed = v }
    const boost = q.running && q.boost ? 1 : 0
    if (dt > 0) this.settled += (boost - this.settled) * -Math.expm1(-2.6 * dt)
    const {nitro} = this, news = nitro.update(dt, !!boost, q.perfect)
    if (news) {
      const size = news === 'lit' ? 1 + .35 * nitro.perfect : news === 'step' ? nitro.step === 3 ? .62 : .42 : -.55 * nitro.out
      this.thrown.rate += 21 * size
      this.gape.rate += 150 * size
    }
    const thrown = this.thrown.to(0, dt), gape = this.gape.to(0, dt), heat = nitro.heat
    const step = Math.max(dt, first ? 9 : 0)   // the first frame starts settled
    this.fresh = false

    // A portrait half of a split picture needs a longer arm. A letterbox half takes the single one as it is.
    const tall = clamp((1.3 - q.aspect) / .53, 0, 1)
    const wide = q.wide ? 1.42 : 1
    const arm = this.arm.to(fit.arm * wide * (1 + .28 * tall) - .34 * pace - .30 * heat * (1 - .4 * tall) + .55 * Math.max(0, this.push) + .42 * Math.min(0, this.push) + Math.min(1.1, .3 * q.lift), step) + thrown - .5 * (q.heath ?? 0)
    const rough = roughness(track, r.distance, r.lateral) * (load.air ? 0 : 1)
    const crest = smoothstep(here.forward.y - far.forward.y, .015, .14)
    const rise = this.rise.to(fit.rise * (q.wide ? 1.5 : 1) * (1 + .1 * tall) - .17 * pace - .24 * heat + .55 * crest, step) - .07 * thrown
      - .35 * (q.heath ?? 0)
    const carry = this.over.to(q.carry, step)
    // The car leaves the ground first, the lens a moment later. It climbs half as
    // far out of a small jump and stays 2.6 m below a big one, so the landing is in the picture.
    const from = this.climb.at
    // A steep deck rises faster than the lens does. It sees the planks coming, and may be nearer to them than to the road, never under them.
    const planks = q.ramp ? deckAt(track, r.distance - arm, r.lateral, v) - .3 * rise : 0
    const coming = q.ramp ? deckAt(track, r.distance - arm + lead * v, r.lateral, v) : 0
    this.climb.to(Math.max(q.lift - 2.6 * -Math.expm1(-q.lift / 5.2), coming), step)
    if (planks > this.climb.at) {
      if (dt > 0) this.climb.rate = Math.max(this.climb.rate, (planks - from) / dt)
      this.climb.at = planks
    }
    const flown = q.high ? smoothstep(q.lift, .6, 8) : 0
    this.climb.at = lerp(this.climb.at, Math.max(q.lift + high.rise - rise, .5 * q.lift), flown)
    const climb = this.climb.at, above = this.gaze.to(Math.atan2(q.lift - climb, fit.arm + 1), step)
    const bob = this.bob.to(clamp(load.lift * .0052, -.05, .05), dt)

    // In a bend the lens hangs back on the old line and looks into the new one.
    const yaw = r.yaw + attitude.yaw, bend = here.curvature * v
    const swing = this.swing.to(clamp(bend * .17, -.16, .16) - .12 * yaw, step)
    if (q.impact > this.impact + .05) this.knock.rate += q.impactSide * -1.9 * q.impact
    this.impact = q.impact
    const knock = this.knock.to(0, dt)
    const reach = ChaseRig.reach(v), {right, forward} = here
    const curve = (far.position.x - here.position.x) * right.x + (far.position.z - here.position.z) * right.z
    const look = this.look.to((clamp(.52 * curve, -4.6, 4.6) + 2.5 * yaw - .1 * r.lateral) * (1 - .45 * tall), step)
    const nod = this.nod.to(0, dt)
    const dip = lerp(fit.dip * (q.wide ? 1.12 : 1) + .012 * tall + .018 * Math.min(0, this.push) * -1 + .016 * heat + .45 * clamp(here.forward.y - far.forward.y, -.08, .12) + nod - .82 * above + .022 * carry, high.dip, flown)

    const c = Math.cos(swing), s = Math.sin(swing), height = rise + climb + bob + .34 * carry
    eye.copy(spot).addScaledVector(forward, -arm * c).addScaledVector(right, arm * s + knock)
    eye.y += height
    // Shake: the lens rides the same stones as the car.
    const hum = smoothstep(v, 10, 56) * (rough * (1 + .5 * this.settled) + .75 * heat * heat)
    const shakeUp = .0021 * hum * (wander(r.distance / 1.9, 3) + .5 * wander(r.distance / .83, 5)), shakeSide = .0011 * hum * wander(r.distance / 2.7, 8)
    target.copy(spot).addScaledVector(forward, reach).addScaledVector(right, look + knock * .4 + shakeSide * (reach + arm))
    target.y += height - (reach + arm) * Math.tan(dip + shakeUp)

    out.fov = Math.min(widest, 50 + 7 * pace + 9.5 * heat + gape) + 2 * tall + 3 * (q.heath ?? 0)
    // Into the bend, against the body, so that the body's lean shows twice.
    out.roll = -this.tilt.to(.021 * Math.tanh(bend * v / 22) + .05 * yaw, step)
    return out
  }
}
