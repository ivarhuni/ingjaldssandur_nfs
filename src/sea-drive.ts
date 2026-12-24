import { fixedStep, FixedClock } from './fixed-clock'
import { seaPoint, type SeaPoint } from './sea-waves'
import type { Drive } from './types'

// A boat for a four-year-old and for his grandfather. It really floats: five
// points of the hull feel the very sea that is drawn, so it climbs a swell,
// leaves its crest and comes down again. Everything else leans towards fun:
// it planes within two seconds, bites in its turns, throws its stern out on the
// handbrake and never turns over.

/** What the boat needs to know of its sea (src/sea-water.ts). */
export interface Swell {
  readonly now: number
  read(x: number, z: number, t: number, out: SeaPoint): SeaPoint
  depth(x: number, z: number): number
  offshore(x: number, z: number): number
  /** Planks and other things one may drive up on, if there are any here. */
  deck?(x: number, z: number): number | undefined
}

/** One boat's own ways, in metres and seconds. */
export interface BoatTune {
  top: number, thrust: number, turn: number, grip: number
  length: number, beam: number
  /** How deep it lies at rest, and how much of that it leaves behind once it planes. */
  draught: number, rise: number
  /** How high a crest throws it, 1 as nature has it. */
  leap: number
  /** 1 leans into its turns like a bike, 0 stays level like a ferry. */
  lean: number
}
export const boatTune: BoatTune = { top: 31, thrust: 13, turn: 1.32, grip: 2.7, length: 5.4, beam: 2.2, draught: .34, rise: .20, leap: 1, lean: 1 }

const approach = (a: number, b: number, step: number) => a + Math.max(-step, Math.min(step, b - a))
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

export interface Landing { /** Metres a second the hull met the water with. */ hard: number, /** Seconds it was off the water. */ air: number }

export class SeaDrive {
  x = 0; y = 0; z = 0
  vx = 0; vy = 0; vz = 0
  yaw = 0; pitch = 0; roll = 0
  /** How hard it turns right now, and where the wheel stands. */
  spin = 0; steer = 0
  nitro = 1
  boosting = false
  braking = false
  /** Seconds since the hull last touched water. */
  air = 0
  /** How far the hull is up on its own wave, 0 to 1. */
  planing = 0
  /** The surface below it. */
  level = 0
  /** Knock of the last frame, 0 to 1, for sound and shake. */
  impact = 0
  landed?: Landing
  /** Sideways speed through the water: what a turn throws up. */
  slip = 0
  /** Turned right round in the air, in radians. */
  whirl = 0
  /** Metres of water over the deck, 0 on the surface. */
  below = 0
  /** It went under, or shot out again, in this frame: how fast. */
  plunged = 0
  breached = 0
  /** A somersault in the air: how far round it is, in radians. */
  flip = 0
  tumble = 0
  /** A full turn that has just been finished, in the air and the right way up. */
  stunts = 0
  private diving = 0
  private pressed = false
  private wish = 0
  private rounds = 0
  private side = 0
  private lasting = 1
  private airborne = 0
  private readonly clock = new FixedClock()
  private readonly point = seaPoint()
  private before = 0
  private empty = false
  private pitchRate = 0
  private rollRate = 0
  private readonly touch: Landing = { hard: 0, air: 0 }

  constructor(private readonly sea: Swell, public tune: BoatTune = boatTune) {}

  get speed() { return this.vx * Math.sin(this.yaw) - this.vz * Math.cos(this.yaw) }
  get flying() { return this.air > .16 }

  /** Puts it into the air or on the water with a speed of its own. */
  launch(x: number, y: number, z: number, yaw: number, speed: number, up: number, nitro = 1) {
    this.x = x; this.y = y; this.z = z; this.yaw = yaw
    this.vx = Math.sin(yaw) * speed; this.vz = -Math.cos(yaw) * speed; this.vy = up
    this.pitch = this.roll = this.pitchRate = this.rollRate = this.spin = this.steer = this.slip = this.whirl = 0
    this.nitro = nitro
    this.air = up > 0 ? .17 : 0
    this.planing = smooth(6, 14, speed)
    this.landed = undefined
    this.wish = this.diving = this.below = this.flip = this.tumble = this.rounds = this.stunts = 0
    this.before = NaN
    this.clock.drop()
  }

  /** A shove from outside: a wave, a ramp, a rock. */
  push(vx: number, vy: number, vz: number) { this.vx += vx; this.vy += vy; this.vz += vz; if (vy > 1) this.air = Math.max(this.air, .17) }

  /** Is it on its way under water, or down there? */
  get submerged() { return this.diving > 0 }

  /** Down it goes, and out again further on with a leap. Too shallow for that, it hops. */
  dive() {
    if (this.diving > 0) { this.diving = Math.min(this.diving, .5); return true }
    if (this.air > .3) return false
    if (this.sea.depth(this.x, this.z) < 4.6) { this.vy = Math.max(this.vy, 6.4); this.air = .17; this.turnOver(6.4, false); return false }
    this.diving = 2.5
    this.plunged = Math.max(6, this.speed)
    this.vy = Math.min(this.vy, -3.5)
    return true
  }

  /** One full turn for as long as the leap lasts: round its length into the curve, or over its stern. */
  private turnOver(up: number, over: boolean) {
    if (this.rounds > 0) return
    const last = 2 * up / 11.4
    if (last < .85 || !over && Math.abs(this.steer) < .3) return
    this.side = Math.abs(this.steer) < .3 ? 0 : Math.sign(this.steer)
    this.lasting = last * .80; this.airborne = 0
    this.rounds = 1
  }

  update(dt: number, input: Drive, floor?: (x: number, z: number) => number) {
    this.impact = this.plunged = this.breached = this.stunts = 0
    this.landed = undefined
    if (input.item && !this.pressed) this.wish = .9
    this.pressed = !!input.item
    // Whoever asks for it in the air goes under where he comes down.
    this.wish -= dt
    if (this.wish > 0 && (this.diving > 0 || this.air < .12)) { this.wish = 0; this.dive() }
    this.clock.add(dt)
    let at = this.sea.now
    while (this.clock.step()) this.tick(fixedStep, at += fixedStep, input, floor)
    this.clock.settle()
  }

  private tick(dt: number, t: number, input: Drive, floor?: (x: number, z: number) => number) {
    const { sea, tune, point } = this
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), half = tune.length * .5, wide = tune.beam * .5
    let ahead = this.vx * sin - this.vz * cos, aside = this.vx * cos + this.vz * sin
    // Five points of the hull. What it stands on is a little more of the crests than of the troughs.
    let planks = false
    const probe = (f: number, s: number) => {
      const x = this.x + sin * f + cos * s, z = this.z - cos * f + sin * s, y = sea.read(x, z, t, point).y, deck = sea.deck?.(x, z)
      if (deck === undefined || deck + tune.draught < y) return y
      planks = true
      return deck + tune.draught
    }
    const bow = probe(half * .86, 0), sternL = probe(-half * .8, -wide * .7), sternR = probe(-half * .8, wide * .7), sideL = probe(half * .15, -wide), sideR = probe(half * .15, wide)
    const middle = probe(0, 0), flowX = point.vx, flowZ = point.vz, breaking = point.breaking
    const mean = (bow + sternL + sternR + sideL + sideR + middle) / 6, crest = Math.max(middle, (bow + sternL + sternR) / 3)
    const level = this.level = mean + .35 * Math.max(0, crest - mean)
    // A planing hull skips over the small stuff, and no wave throws it higher than is fun.
    const most = planks ? 15 : this.boosting ? 7.2 : 4.8 * tune.leap
    const rate = Number.isNaN(this.before) ? 0 : most * Math.tanh((level - this.before) / dt * (planks ? 1.05 : 1 - .34 * this.planing) / most)
    this.before = level

    // Engine and fuel, as on land.
    this.braking = input.brake > .05 || input.handbrake
    if (!input.boost || this.nitro >= .18) this.empty = false
    this.boosting = input.boost && !this.empty && this.nitro > 0 && input.throttle > .05
    if (this.boosting) {
      this.nitro = Math.max(0, this.nitro - dt * .20)
      if (!this.nitro) this.empty = true
    } else this.nitro = Math.min(1, this.nitro + dt * (this.flying ? .22 : .10))

    const lie = level - tune.draught + tune.rise * this.planing, deep = lie - this.y, down = this.diving > 0
    const wet = down || deep > -.06 - .10 * this.planing
    this.below = down ? Math.max(0, deep - .9) : 0
    if (this.rounds > 0) {
      // Slow, fast, slow: it is always the right way up before it meets the water.
      const u = Math.min(1, (this.airborne += dt) / this.lasting), a = u * u * (3 - 2 * u) * Math.PI * 2
      if (this.side) this.tumble = -this.side * a; else this.flip = a
      if (u >= 1) { this.rounds = this.flip = this.tumble = 0; this.stunts = 1 }
      else if (wet && this.airborne > .3) {
        // A crest came up to meet it: it swings on to the right way up as it lies on the water.
        if (u > .66) { this.flip -= this.flip ? Math.PI * 2 : 0; this.tumble -= Math.sign(this.tumble) * Math.PI * 2; this.stunts = 1 }
        this.rounds = 0
      }
    } else if (this.flip || this.tumble) {
      const k = Math.exp(-dt * 13)
      this.flip = Math.abs(this.flip) < .01 ? 0 : this.flip * k; this.tumble = Math.abs(this.tumble) < .01 ? 0 : this.tumble * k
    }
    if (wet) {
      if (this.air > .22) {
        const hard = Math.max(0, rate - this.vy)
        this.touch.hard = hard; this.touch.air = this.air
        this.landed = this.touch
        this.impact = Math.max(this.impact, clamp((hard - 1.5) / 8, 0, 1))
        // It smacks down flat and springs once. Never a dead stop.
        if (hard > 4) this.vy = rate + (hard - 4) * .16
      }
      this.air = 0
      this.whirl = 0
    } else {
      if (this.air < .1 && this.air + dt >= .1 && this.vy > 5.2) this.turnOver(this.vy + this.y - lie, this.boosting)
      this.air += dt
    }

    // Up and down: weight, and the water's push for as much as is in it.
    let lift = -9.81 * (this.flying ? this.boosting ? .86 : 1.14 : 1)
    if (down) {
      // Under water it is a dolphin: down in an arc, level over the ground, and then straight for the light.
      const room = Math.min(sea.depth(this.x, this.z), sea.depth(this.x + this.vx * .5, this.z + this.vz * .5)) - 1.5
      this.diving = Math.max(room < 2.4 ? Math.min(this.diving, .5) : this.diving, .02) - dt
      if (this.diving > .5) lift = (level - Math.min(3.5, room) - this.y) * 9 - this.vy * 4.6
      else {
        lift = (13 - this.vy) * 7
        this.diving = Math.max(this.diving, .02)
        if (this.y > lie - .3) {
          this.diving = 0
          this.vy = clamp(this.vy, 9.2, 11.5)
          this.air = .17
          this.breached = this.vy
          this.turnOver(this.vy, this.boosting)
        }
      }
    } else if (deep > 0) {
      const push = clamp(deep, 0, .9)
      lift += 9.81 + push * 70 - (this.vy - rate) * (this.vy > rate ? 8.5 : 10.5)
    } else if (deep > -.35) lift += 9.81 * (1 + deep / .35) * .8 - this.vy * 1.2
    this.vy = clamp(this.vy + lift * dt, -22, 16)
    this.y += this.vy * dt
    if (!down && this.y < lie - .85) { this.y = lie - .85; this.vy = Math.max(this.vy, rate) }

    // Along. It squats, climbs its own bow wave and then flies over it.
    const running = Math.abs(ahead)
    this.planing += (smooth(5, 13, running) - this.planing) * Math.min(1, dt * 3)
    const top = tune.top * (this.boosting ? 1.42 : 1), hump = 1 - .28 * smooth(3, 6, running) * (1 - smooth(8, 12, running))
    const back = input.brake > .05 && input.throttle < .05
    const goal = back ? -6 * input.brake : top * input.throttle
    const grip = this.air < .06 ? 1 : 0
    if (grip) {
      const pull = goal > ahead ? (tune.thrust * (ahead < 9 ? 1.25 : 1) + (this.boosting ? 13 : 0)) * hump * (.35 + .65 * (1 - ahead / Math.max(1, top)) + .3) : this.braking && !(input.handbrake && input.throttle > .3) ? 15 : 3.2 + ahead * .085
      ahead = approach(ahead, goal, pull * dt)
      const hold = tune.grip * (input.handbrake ? .26 : 1) * (.5 + .5 * smooth(1, 6, running))
      // What it loses sideways it gets back along its new way: a turn never kills the fun.
      const held = aside * Math.exp(-hold * dt)
      if (ahead > 2) ahead = Math.sqrt(ahead * ahead + (aside * aside - held * held) * (input.handbrake ? .5 : .93))
      aside = held
      // Downhill is faster: whoever sits on a wave's face rides it.
      const down = (bow - (sternL + sternR) * .5) / (half * 1.66)
      ahead -= clamp(down, -.5, .5) * 9.81 * .75 * dt
      // And the water takes it along, most of all where it breaks.
      const drift = (.10 + .8 * breaking) * dt
      this.vx = ahead * sin + aside * cos + (flowX) * drift
      this.vz = -ahead * cos + aside * sin + (flowZ) * drift
    } else if (this.boosting) { this.vx += sin * 5 * dt; this.vz -= cos * 5 * dt }

    // The wheel. Quick at any speed, tightest in the middle, and it still answers in the air.
    this.steer = approach(this.steer, input.steer, 4.6 * dt)
    const bite = Math.min(1, running * .16) * (1 - .32 * smooth(12, 40, running)) * (input.handbrake ? 1.75 : 1)
    const want = this.steer * tune.turn * bite * (ahead < -.5 ? -1 : 1) * (grip ? 1 : .42)
    this.spin += (want - this.spin) * Math.min(1, dt * (grip ? 5.5 : 2.2))
    this.yaw += this.spin * dt
    if (!grip) this.whirl += this.spin * dt
    this.slip = aside

    this.x += this.vx * dt
    this.z += this.vz * dt

    // The hull lies on the water, lifts its bow at the hump and under boost, and leans into its turns.
    const along = clamp(Math.atan2(bow - (sternL + sternR) * .5, half * 1.66), -.5, .5), across = clamp(Math.atan2((sternR + sideR - sternL - sideL) * .5, wide * 1.7), -.5, .5)
    const nose = .15 * smooth(2, 7, ahead) * (1 - .55 * smooth(9, 17, ahead)) + (this.boosting ? .13 : 0) - (this.braking ? .05 * smooth(4, 12, ahead) : 0)
    const hang = clamp(Math.atan2(this.vy, Math.max(8, running)) * .8 + .05, -.34, .55)
    const lean = -this.steer * .46 * tune.lean * smooth(3, 17, running)
    const pitchTo = down ? clamp(Math.atan2(this.vy, Math.max(9, running)) * 1.15, -.62, .82) : grip ? along * (1 - .35 * this.planing) + nose : hang, rollTo = grip ? across * .75 + lean : lean * 1.1
    const stiff = grip ? 62 : 14, calm = grip ? 9.5 : 5.5
    this.pitchRate += ((pitchTo - this.pitch) * stiff - this.pitchRate * calm) * dt
    this.rollRate += ((rollTo - this.roll) * stiff - this.rollRate * calm) * dt
    this.pitch += this.pitchRate * dt
    this.roll += this.rollRate * dt

    // Nothing here is ever driven through: a cliff or a rock turns the boat round and lets it go on.
    if (floor) for (let i = 0; i < 4; i++) {
      // Its bow, its middle and both its sides.
      const along = i === 0 ? half + .4 : i === 1 ? 0 : half * .2, side = i < 2 ? 0 : (i === 2 ? -1 : 1) * (wide + .25), x = this.x + sin * along + cos * side, z = this.z - cos * along + sin * side
      if (floor(x, z) <= this.y + .75) continue
      const e = 1.6, gx = floor(x + e, z) - floor(x - e, z), gz = floor(x, z + e) - floor(x, z - e), long = Math.hypot(gx, gz)
      // Right inside there is no slope: back the way it came.
      const nx = long > .01 ? -gx / long : -sin, nz = long > .01 ? -gz / long : cos, into = Math.min(0, this.vx * nx + this.vz * nz)
      this.vx -= 1.45 * into * nx; this.vz -= 1.45 * into * nz
      this.x += nx * (i ? .30 : .16); this.z += nz * (i ? .30 : .16)
      this.impact = Math.max(this.impact, clamp(-into / 20, 0, 1))
      if (!i) this.yaw += clamp(Math.atan2(sin * nz + cos * nx, 1), -1, 1) * dt * 3.4
    }
  }
}
