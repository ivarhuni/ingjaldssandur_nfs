import { roadHeave, roughness, tyreBump } from './ground-feel'
import { rules } from './rules'
import { restingLoad, type BodyLoad } from './sprung-body'
import type { Racer, Track, TrackFrame } from './types'

// How a machine stands on the road, for the picture only: how far its tail hangs
// out, where its front wheels point, and what pushes its springs. Read from the
// same few numbers that a replay, a ghost and a guest on the network have, so
// every car in the valley slides, not just the one that is being driven.

const clamp = (v:number, lo:number, hi:number) => Math.max(lo, Math.min(hi, v))
const smooth = (x:number, a:number, b:number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u) }

/** Radians the tail hangs out in an ordinary fast bend on gravel, and on top of the simulation's own yaw in a slide. */
export const slides = {bend:.135, drift:.235, most:.72, lock:.62} as const

export class Attitude {
  /** Yaw to add to the racer's own, nose to the right positive. */
  yaw = 0
  /** Radians the front wheels point away from the nose, right positive. */
  lock = 0
  /** 0 rolling cleanly, 1 fully sideways. */
  slide = 0
  readonly load:BodyLoad = restingLoad()
  private rate = 0
  private speed?:number
  private side = 0
  private height = 0
  private fall = 0
  private flying = false
  private readonly heave = {lift:0, tip:0}

  reset() {
    this.yaw = this.lock = this.slide = this.rate = this.side = this.height = this.fall = 0
    this.speed = undefined
    this.flying = false
    Object.assign(this.load, restingLoad())
  }

  /**
   * room is how many metres are free beside the tail: it never swings into a rail
   * or a neighbour. lift is the metres a jump holds the car up, air whether it flies.
   */
  update(dt:number, r:Racer & {sideSpeed?:number}, track:Track, frame:TrackFrame, room:number, lift:number, air:boolean, half:number, front:number, rear:number) {
    const v = r.speed, side = r.sideSpeed ?? 0, {load} = this
    load.slam = 0
    if (!(dt > 0)) {
      this.speed = v; this.side = side
      return
    }
    const bend = frame.curvature * v * v
    // More in one frame than any tyre could: somebody has knocked it.
    const sideways = side - this.side, forwards = v - (this.speed ?? v)
    load.knock = Math.abs(sideways) > .8 + 45 * dt ? sideways : 0
    load.shunt = Math.abs(forwards) > .8 + 45 * dt ? forwards : 0
    load.along = clamp((v - (this.speed ?? v)) / dt, -70, 70)
    load.across = clamp(bend + clamp((side - this.side) / dt, -40, 40), -70, 70)
    this.speed = v; this.side = side
    // In the air nothing pushes sideways or forwards. The fastest fall of the flight is what the springs meet at the end.
    if (air) this.fall = Math.max(this.fall, (this.height - lift) / dt)
    if (this.flying && !air) { load.slam = clamp(this.fall, 0, 14); this.fall = 0 }
    this.height = lift
    this.flying = load.air = air
    if (air) load.along = load.across = load.knock = load.shunt = 0

    // A slide shows as yaw that the path does not explain.
    const path = Math.atan2(side, Math.max(4, v)), own = r.yaw - path
    const sliding = smooth(Math.abs(own), .13, .33), loose = clamp(roughness(track, r.distance, r.lateral), .35, 1.25)
    this.slide = sliding
    const lean = slides.bend * Math.tanh(bend / 19) * smooth(v, 7, 19) * loose
    // Under rules 2 the simulation swings the tail itself, and all of it shows.
    let want = lean * (1 - .4 * sliding) * (rules.version === 2 ? 1 - .6 * sliding : 1) + (rules.version === 2 ? 0 : Math.sign(own) * slides.drift * sliding)
    const free = clamp((room - .1) / 1.5, 0, 1), most = Math.max(0, Math.min(slides.most, .1 + .9 * free) - Math.abs(r.yaw))
    want = clamp(want, -most, most)
    // Under-damped on purpose: the tail steps out, passes its mark and is caught.
    const w = air ? 2 : 8.6, z = .5
    for (let left = dt; left > 1e-6;) {
      const step = Math.min(left, 1 / 120)
      this.rate += ((want - this.yaw) * w * w - 2 * z * w * this.rate) * step
      this.yaw += this.rate * step
      left -= step
    }
    this.yaw = clamp(this.yaw, -most, most)
    // Front wheels look where the car is going, plus what the driver asks for.
    const steer = r.steer * .40 * (1 - .55 * smooth(v, 12, 50)), away = -(r.yaw + this.yaw - path)
    const aim = clamp(steer * (1 - .75 * sliding) + away * (.35 + .6 * sliding), -slides.lock, slides.lock)
    this.lock += (aim - this.lock) * -Math.expm1(-dt * 17)
    load.lock = this.lock

    if (air) { load.lift = load.tip = 0; load.wheels.fill(0); return }
    roadHeave(track, r.distance, r.lateral, v, this.heave, half)
    load.lift = this.heave.lift
    load.tip = this.heave.tip
    const yaw = r.yaw + this.yaw, c = Math.cos(yaw), s = Math.sin(yaw)
    for (let i = 0; i < 4; i++) {
      const x = i % 2 ? half : -half, ahead = i < 2 ? front : -rear
      load.wheels[i] = tyreBump(track, r.distance + ahead * c - x * s, r.lateral + x * c + ahead * s)
    }
  }
}
