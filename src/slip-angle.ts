// How far the tail hangs out, as a thing with weight. The road decides how
// quickly it moves, the driver how far, and past a point it goes on by itself.
// Rules 2 only: race.ts reads grip, drag and sweet from here. Radians, seconds.

const clamp = (v:number, lo:number, hi:number) => Math.max(lo, Math.min(hi, v))
const smooth = (x:number, a:number, b:number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u) }
const deg = Math.PI / 180

/** What a surface does to a slide. swing rad/s, rest and window in degrees, grip against dry gravel, drag m/s². */
export interface Footing { swing:number, rest:number, window:[from:number, to:number], over:number, grip:number, drag:number }
export const footings = {
  gravel:  {swing:9,   rest:22, window:[23, 34], over:39, grip:1,    drag:0},
  mud:     {swing:7,   rest:18, window:[17, 28], over:36, grip:.84,  drag:1.6},
  snow:    {swing:6,   rest:26, window:[26, 40], over:47, grip:.74,  drag:.3},
  // The verge already costs grip and speed in race.ts; here it only feels loose.
  grass:   {swing:6.5, rest:23, window:[22, 34], over:40, grip:.94,  drag:.3},
  asphalt: {swing:13,  rest:13, window:[11, 19], over:26, grip:1.18, drag:0},
  water:   {swing:6.5, rest:20, window:[18, 32], over:40, grip:.76,  drag:3.2},
} as const satisfies Record<string, Footing>

export interface Hands {
  speed:number
  /** Steering of the driver, right positive, -1 to 1. */
  steer:number
  throttle:number, brake:number, handbrake:boolean
  /** Curvature times speed squared, m/s². */
  across:number
  /** Side the slide was asked for with the handbrake, or 0. */
  asked:number
  assisted:boolean
}

export class SlipAngle {
  /** Nose into the bend, right positive. */
  angle = 0
  rate = 0
  /** The side of the slide, 0 with all four tyres rolling. */
  side = 0
  /** 0 to 1: held in the window that pays. */
  sweet = 0
  /** 0 to 1: past the point of return, the tail leads. */
  over = 0
  /** Seconds in the present slide. */
  time = 0
  /** How the slide began. */
  by:'none' | 'handbrake' | 'lift' | 'flick' = 'none'
  /** Grip across, against no slide. */
  grip = 1
  /** Speed the tyres scrub off, m/s². */
  drag = 0
  private gas = 0
  private wheel = 0
  private loaded = 0
  private idle = 0

  clear() {
    this.angle = this.rate = this.side = this.sweet = this.over = this.time = this.drag = 0
    this.grip = 1
    this.by = 'none'
  }

  private begin(side:number, by:SlipAngle['by'], kick:number) {
    this.side = side
    this.by = by
    this.time = 0
    this.rate += side * kick
  }

  step(dt:number, h:Hands, f:Footing) {
    const {speed:v, steer} = h, bend = Math.sign(h.across), hard = Math.abs(h.across)
    // Three ways in. The handbrake always works; a lift needs a loaded car and a
    // held wheel; a flick needs the wheel from lock to lock.
    this.gas = Math.max(h.throttle, this.gas - 5 * dt)
    if (Math.abs(this.wheel) < Math.abs(steer) || this.wheel * steer < 0) this.loaded = this.wheel * steer < 0 && Math.abs(this.wheel) > .55 ? .3 : this.loaded
    this.loaded = Math.max(0, this.loaded - dt)
    this.wheel += clamp(steer - this.wheel, -9 * dt, 9 * dt)
    if (!this.side && v > 13) {
      if (h.asked) this.begin(h.asked, 'handbrake', 1.9)
      else if (!h.assisted) {
        if (this.gas > .7 && h.throttle < .2 && steer * bend > .55 && hard > 14) this.begin(bend, 'lift', 1.5)
        else if (this.loaded > 0 && steer * bend > .6 && hard > 9) { this.begin(bend, 'flick', 2.1); this.loaded = 0 }
      }
    } else if (h.asked && h.asked !== this.side) { this.side = h.asked; this.by = 'handbrake'; this.time = 0 }
    if (this.side) {
      this.time += dt
      // Let go of the handbrake and the tail comes home, which is when it pays.
      // A slide begun without it ends when it is steered straight, when the
      // bend is over, or when the gas stays shut.
      this.idle = steer * this.side < .15 || h.across * this.side < 4 || h.throttle < .2 ? this.idle + dt : 0
      if (v < 9 || (this.by === 'handbrake' ? !h.handbrake : this.time > .4 && this.idle > .16)) { this.side = 0; this.by = 'none'; this.idle = 0 }
    }
    const s = this.side, out = this.angle * (s || Math.sign(this.angle)), into = steer * s
    let want = 0
    if (s) {
      const reach = f.window[1] - f.rest + 2
      want = f.rest + reach * (Math.max(0, into) - .9 * Math.max(0, -into) + .36 * (h.throttle - .5) + .3 * h.brake) + (this.time < .3 ? 4 : 0)
      // Past the mark the tail pulls itself further. The other lock brings it back.
      if (!h.assisted) want += .55 * Math.max(0, out / deg - f.over) * (1 - .8 * smooth(-into, .2, .8))
      want = clamp(want, 0, h.assisted ? f.window[1] : 72)
    }
    // From one side to the other it swings through once and is caught.
    const w = s ? f.swing : f.swing * 1.15, z = h.assisted ? .85 : s ? this.angle * s < .12 ? .86 : .56 : .62
    this.rate += (w * w * (s * want * deg - this.angle) - 2 * z * w * this.rate) * dt
    this.rate = clamp(this.rate, -2.9, 2.9)
    this.angle = clamp(this.angle + this.rate * dt, -1.35, 1.35)
    const open = Math.abs(this.angle) / deg
    this.sweet = s ? smooth(open, f.window[0] - 4, f.window[0]) * (1 - smooth(open, f.window[1], f.window[1] + 4)) : 0
    this.over = smooth(open, f.over, f.over + 12)
    const slide = smooth(open, 6, 18)
    this.grip = f.grip * (1 + .24 * slide + .06 * this.sweet - .42 * this.over)
    this.drag = f.drag + slide * (.5 + 7 * Math.max(0, Math.sin(Math.max(0, open - f.window[1]) * deg * 1.6))) + 5 * this.over
    return this
  }
}
