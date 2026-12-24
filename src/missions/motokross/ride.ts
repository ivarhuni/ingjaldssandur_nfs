import { bagFrom, bagTo, bankAt, curveAt, earthAt, jumps, lapLength, lineAt, paceAt, smooth, wrap, type Jump, type Pit } from './course'
import { sagOf } from './ride-shape'
import { trickFor, type Trick } from './tricks'

// How a motocross bike moves: two wheels on long springs, a rider who ducks and
// springs up, a lip that throws, and the air. All of it in the plane of the lane
// (along it and up), with a simple answer for sideways, so that it holds for nine
// riders at a hundred and twenty steps a second and nobody can ever get lost.

const g = 9.81, floats = 8.9
const axleF = .76, axleR = .72, travel = .31, sag = sagOf
const stiff = g / (2 * sag), soak = 5.2, inertia = .46
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * -Math.expm1(-rate * dt)
export const topSpeed = 21.5, burning = 27

export interface Hands { steer: number, gas: number, brake: number, /** The one button: duck on the ground, trick in the air. */ press: boolean, boost: boolean, /** Which trick, when somebody else than the driver picks it. */ wish?: { steer: number, brake: number } }
export const noHands = (): Hands => ({ steer: 0, gas: 0, brake: 0, press: false, boost: false })

export type RideEvent =
  | { kind: 'leave', jump?: Jump, up: number, pop: 0 | 1 | 2, scrub: boolean }
  | { kind: 'land', /** Metres a second into the ground. */ hard: number, soft: boolean, air: number, high: number, trick?: Trick, turns: number, jump?: Jump }
  | { kind: 'trick', trick: Trick }
  | { kind: 'splash', speed: number }
  | { kind: 'rub', side: number, hard: number }
  | { kind: 'fall', why: 'flip' | 'digger' | 'short' }
  | { kind: 'up' }
  | { kind: 'burn' }
  /** In the show: one trick is over and there is still sky left. */
  | { kind: 'did', trick: Trick }

export class Ride {
  s = 0; lat = 0; lap = 0
  vs = 0; vl = 0
  y = 0; vy = 0
  pitch = 0; spin = 0
  /** How far each fork is pushed in, metres. */
  front = sag; rear = sag
  air = false; airTime = 0; high = 0
  /** -1 to 1: lying over in a bend (radians) and laid flat in the air. */
  lean = 0; whip = 0; yaw = 0
  duck = 0; charge = 0
  gas = 0; slip = 0
  fuel = 0; burn = false
  trick?: Trick
  /** 0 to 1, how far into the trick the riders are. */
  pose = 0
  turns = 0
  /** Seconds left on the ground after a fall. */
  down = 0
  grip = 1
  wet = 0
  /** Metres beside the good line, for whoever leaves room for others. */
  bias = 0
  /** How far grandfather hangs out by his own will, -1 to 1: with the bend it grips, against it they slide. */
  sway = 0
  /** 0 to 1: how well it has gone lately. Clean take-offs and landings make them fly. */
  flow = 0
  /** Below 1 while somebody else is in front by too much, above when behind. */
  help = 1
  events: RideEvent[] = []
  jump?: Jump
  /** Seconds to touch down, as it looks now. */
  toGround = 0
  /** The show: how fast the lip of the digger throws them up, and where they come down. One trick after the other, as long as there is air. */
  soar?: { up: number, to: number }
  private kept = 0
  private popped: 0 | 1 | 2 = 0
  private held = false
  private wasPressed = false
  private released = 9
  private leftAt = 0
  private from = 0
  private flip = 0
  private forceF = 0
  private forceR = 0
  private wantS = 0
  private wanted = 0
  private look = 0

  constructor(readonly pit: Pit, readonly skill = 1) {}

  put(s: number, lat: number, speed = 0) {
    this.s = wrap(s); this.lat = lat; this.vs = speed; this.vl = this.vy = this.spin = this.whip = this.lean = this.duck = this.charge = 0
    const a = this.pit.height(this.s + axleF, lat), b = this.pit.height(this.s - axleR, lat)
    this.pitch = Math.atan2(a - b, axleF + axleR)
    this.y = (a * axleR + b * axleF) / (axleF + axleR)
    this.front = this.rear = sag
    this.air = false; this.airTime = 0; this.trick = undefined; this.pose = 0; this.down = 0; this.turns = 0; this.flip = 0
  }
  /** Metres since the start of the first lap. */
  get far() { return this.lap * lapLength + this.s }

  update(dt: number, hands: Hands) {
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n
    this.control(dt, hands)
    for (let k = 0; k < n; k++) this.step(h, hands)
    this.shape(dt, hands)
  }

  private control(dt: number, hands: Hands) {
    const fresh = hands.press && !this.wasPressed, let_ = !hands.press && this.wasPressed
    this.wasPressed = hands.press
    this.released += dt
    this.flow = Math.max(0, this.flow - dt * .035)
    if (this.down > 0) {
      this.down -= dt
      if (this.down <= 0) {
        this.put(this.s, clamp(this.lat, -3, 3), 9)
        this.fuel = Math.min(1, this.fuel + .35)
        this.events.push({ kind: 'up' })
      }
      return
    }
    if (!this.air) {
      if (fresh) this.held = true
      if (hands.press && this.held) this.charge = Math.min(1, this.charge + dt / .38)
      if (let_ && this.held) { this.held = false; this.released = 0; this.spring(false) }
    } else if ((fresh || this.soar && hands.press && this.airTime > .15) && !this.trick) {
      const left = this.toGround
      const trick = trickFor((hands.wish ?? hands).steer, (hands.wish ?? hands).brake, left, this.look++)
      if (trick && left > .32) {
        this.trick = trick
        this.turns = 0
        this.flip = trick.id === 'flip' ? 1 : 0
        this.events.push({ kind: 'trick', trick })
      }
    }
    this.duck = ease(this.duck, this.air ? 0 : hands.press && this.held ? 1 : 0, hands.press ? 11 : 16, dt)
    if (hands.boost && this.fuel > .02 && !this.burn && this.fuel > .12) { this.burn = true; this.events.push({ kind: 'burn' }) }
    if (this.burn) {
      this.fuel = Math.max(0, this.fuel - dt * .42)
      if (this.fuel <= 0 || !hands.boost) this.burn = false
    }
  }

  /** Legs and springs let go together. On the lip it throws them high. */
  private spring(atLip: boolean) {
    if (this.charge < .15) { this.charge = 0; return }
    const next = this.nextLip(), near = next !== undefined && next < Math.max(2.6, this.vs * .2)
    const perfect = atLip || near
    this.popped = perfect ? 2 : 1
    this.vy += (perfect ? 2.1 : 1.5) * this.charge
    this.charge = 0
  }
  /** Metres to the next edge that throws, if there is one close by. */
  nextLip(reach = 9) { for (const j of jumps) { const d = wrap(j.lip - this.s); if (d < reach) return d } return undefined }
  nextJump(reach: number) { for (const j of jumps) { const d = wrap(j.lip - this.s); if (d < reach) return j } return undefined }

  private step(h: number, hands: Hands) {
    const { pit } = this
    if (this.down > 0) {
      this.vs *= Math.exp(-2.4 * h)
      this.move(h)
      const ground = pit.height(this.s, this.lat)
      this.vy -= g * h
      this.y += this.vy * h
      if (this.y < ground) { this.y = ground; this.vy = Math.max(0, -this.vy * .25) }
      return
    }
    const c = Math.cos(this.pitch), sn = Math.sin(this.pitch)
    const sf = this.s + axleF * c, sr = this.s - axleR * c
    const hf = pit.height(sf, this.lat), hr = pit.height(sr, this.lat)
    const slopeF = (pit.height(sf + .22, this.lat) - pit.height(sf - .22, this.lat)) / .44, slopeR = (pit.height(sr + .22, this.lat) - pit.height(sr - .22, this.lat)) / .44
    const rest = sag + .075 * this.duck
    const cf = hf + rest - (this.y + axleF * sn), cr = hr + rest - (this.y - axleR * sn)
    let as = 0, ay = -(this.air ? floats : g), torque = 0
    const spring = (deep: number, slope: number, lever: number) => {
      if (deep <= 0) return 0
      const vn = this.vy + lever * this.spin * c - slope * this.vs
      // Slow oil on the way back, or a landing would throw them off again.
      let f = stiff * deep - vn * (vn > 0 ? soak * 1.75 : soak)
      const past = deep - travel
      if (past > 0) f += 1100 * past - 26 * Math.min(0, vn)
      f = clamp(f, 0, 105)
      const l = Math.hypot(1, slope)
      as -= f * slope / l
      ay += f / l
      torque += f * lever
      return f
    }
    const ff = spring(cf, slopeF, axleF), fr = spring(cr, slopeR, -axleR)
    this.forceF = ease(this.forceF, ff, 60, h)
    this.forceR = ease(this.forceR, fr, 60, h)
    this.front = ease(this.front, clamp(cf, 0, travel + .03), 90, h)
    this.rear = ease(this.rear, clamp(cr, 0, travel + .03), 90, h)
    const touching = ff > 0 || fr > 0, v = this.vs

    if (touching) {
      const cap = this.pace(hands), hold = clamp(fr / 6, 0, 1.3), mud = this.grip
      const room = clamp((cap - v) / 2.2, -1, 1)
      let push = hands.gas * (this.burn ? 13 : 9.6 * (1 - .55 * v / topSpeed)) * mud * Math.max(this.burn ? .5 : 0, clamp(room, 0, 1))
      // The engine can also hold back. Nobody has to know what a brake is.
      if (room < 0 && !this.burn) push = 8.5 * room * clamp(hold + ff / 8, 0, 1)
      as += push * Math.min(1, hold) - .28 - .018 * v - this.wet * .11 * v
      as -= hands.brake * 9 * mud * Math.min(1, (ff + fr) / 7) * (v > .2 ? 1 : 0)
      this.slip = ease(this.slip, clamp(hands.gas * (push > 0 ? push / 9 : .15) * (1.4 - mud * .6) + (this.burn ? .6 : 0)), 12, h)
      // The front comes up under power and goes down under the brake.
      torque += (push > 0 ? push : push * .55) * .34 * Math.min(1, hold) - hands.brake * 9 * .20
      if (this.pitch - Math.atan(slopeR) > .32) torque -= 26 * (this.pitch - Math.atan(slopeR) - .32) + 3 * this.spin
    } else {
      as -= .012 * v
      this.aloft(h, hands)
    }
    this.spin += torque / inertia * h
    if (touching) this.spin *= Math.exp(-3.2 * h)
    this.spin = clamp(this.spin, -7.5, 7.5)
    this.vs = Math.max(0, this.vs + as * h)
    this.vy = clamp(this.vy + ay * h, -26, 15)
    this.pitch += this.spin * h
    if (!this.flip) this.pitch = clamp(this.pitch, -1.15, 1.15)
    this.y += this.vy * h
    this.move(h)

    if (!touching && !this.air) this.leave(hands)
    else if (touching && this.air && (this.airTime > .05 || ff + fr > 4)) this.touch(slopeR, slopeF)
    if (this.air) {
      this.airTime += h
      this.high = Math.max(this.high, this.y - pit.height(this.s, this.lat))
    }
    // Never through the floor, whatever the numbers say.
    const under = Math.min(this.y + axleF * Math.sin(this.pitch) - pit.height(this.s + axleF * c, this.lat), this.y - axleR * Math.sin(this.pitch) - pit.height(this.s - axleR * c, this.lat))
    if (under < -.42 && !this.flip) { this.y += -.42 - under; this.vy = Math.max(this.vy, slopeR * this.vs) }
  }

  private pace(hands: Hands) {
    const cap = paceAt(this.s + .1 * this.vs) * this.skill * this.help * (1 + .085 * this.flow) * (1 + clamp(this.sway * Math.sign(curveAt(this.s)) * Math.min(1, Math.abs(curveAt(this.s)) * 26), -.05, .09))
    return this.burn ? Math.min(burning, Math.max(cap * 1.18, paceAt(this.s) > 17 ? burning : cap * 1.18)) : Math.max(4, cap) * (hands.gas > .02 ? 1 : 0)
  }

  private move(h: number) {
    const before = this.s
    // In a bend the inside is shorter.
    this.s += this.vs * h / Math.max(.6, 1 - this.lat * curveAt(this.s))
    if (this.s >= lapLength) { this.s -= lapLength; this.lap++ }
    this.lat += this.vl * h
    const wide = Math.abs(this.lat)
    if (wide > 5.4) {
      const side = Math.sign(this.lat)
      if (this.vl * side > 1.2 && !this.air) this.events.push({ kind: 'rub', side, hard: Math.abs(this.vl) })
      this.lat = side * Math.min(wide, 5.9)
      this.vl = -side * Math.max(.6, Math.abs(this.vl) * .3)
    }
    void before
  }

  private leave(hands: Hands) {
    this.air = true
    this.airTime = this.high = this.turns = 0
    this.leftAt = this.s
    this.from = this.y
    const j = this.jump = jumps.find(j => { const d = this.s - j.lip; return d > -3.2 && d < 5 })
    let scrub = false
    if (j && this.held && hands.press && this.charge > .3) {
      // Still ducked over the lip: they stay low and fast.
      scrub = true
      this.vy *= .78
      this.whip = clamp(hands.steer || (this.lat > 0 ? -.7 : .7), -1, 1)
      this.fuel = Math.min(1, this.fuel + .1)
    } else if (this.released < .22 && this.popped < 2 && j) this.popped = 2
    this.held = false
    this.charge = 0
    if (j && this.soar && j.id === 'digger') {
      const { up, to } = this.soar, ground = this.pit.height(to, 0) + sag * .4
      this.vy = up
      const t = (up + Math.sqrt(Math.max(.01, up * up + 2 * floats * (this.y - ground)))) / floats
      this.wantS = (to - this.s) / t - this.vs
      this.kept = 0
    } else if (j) this.aim(j)
    if (this.vy > 1.4 || j) this.events.push({ kind: 'leave', jump: j, up: this.vy, pop: this.popped, scrub })
    this.toGround = this.fall(this.vs, this.vy).t
  }

  /** Where an arc from here would come down. */
  private fall(vs: number, vy: number) {
    const { pit } = this
    let t = 0
    for (; t < 4; t += .04) if (this.y + vy * t - .5 * floats * t * t < pit.height(this.s + vs * t, this.lat)) break
    return { t, s: this.s + vs * t }
  }
  /** The wind helps: whoever comes to the lip at a fair speed also comes down on the slope that was heaped for it. */
  private aim(j: Jump) {
    const start = j.lip > this.s + 100 ? this.s + lapLength : this.s
    const goal = this.fall(this.vs, this.vy), at = goal.s - this.s + start
    this.wantS = 0
    const best = clamp(at, j.land[0] + (j.id === 'leap' ? 3.4 : 1.4) + 1.5 * this.skill, j.land[0] + .62 * (j.land[1] - j.land[0]))
    if (Math.abs(best - at) < .3) return
    const ground = this.pit.height(best, this.lat) + sag * .4, up = this.vy, far = best - start
    const t = (up + Math.sqrt(Math.max(.01, up * up + 2 * floats * (this.y - ground)))) / floats
    // First with the wind from behind or in front, and what that cannot do the lip gives.
    const vs = clamp(far / t, this.vs * .84, this.vs * 1.28), time = far / vs
    this.wantS = vs - this.vs
    this.vy = clamp((ground - this.y) / time + .5 * floats * time, up * .35, up + 3.4)
  }

  private aloft(h: number, hands: Hands) {
    if (this.wantS) {
      const d = this.wantS * Math.min(1, h * 7)
      this.vs += d
      this.wantS -= d
    }
    this.toGround -= h
    this.wanted -= h
    if (this.wanted <= 0) { this.wanted = .09; this.toGround = this.fall(this.vs, this.vy).t }
    const { trick } = this, left = this.toGround
    if (trick) {
      this.kept = this.pose > .98 ? this.kept + h : this.kept
      const over = !!this.soar && (trick.id === 'flip' ? !this.flip : this.kept > .20), out = over || left < trick.back + .05
      this.pose = clamp(this.pose + (out ? -h / trick.back : hands.press || this.soar || this.pose < .999 && this.airTime < 3 ? h / trick.into : 0))
      if (!hands.press && this.pose >= .999 && trick.id !== 'flip' && left < .55) this.pose -= h / trick.back
      if (over && this.pose <= 0) { this.events.push({ kind: 'did', trick }); this.trick = undefined; this.kept = 0 }
    }
    const slope = Math.atan((this.pit.height(this.s + this.vs * left + .8, this.lat) - this.pit.height(this.s + this.vs * left - .8, this.lat)) / 1.6)
    if (this.flip) {
      // Once round and on to the slope, in the time there is.
      const goal = 2 * Math.PI + (this.soar ? .1 : slope), need = (goal - this.pitch) / Math.max(.12, left - .08)
      const rate = this.soar ? 6.6 : clamp(need * 1.12, .5, 6.4)
      this.spin += (rate - this.spin) * Math.min(1, h * 9)
      if (this.pitch > goal - .35) { this.flip = 0; this.turns++; this.pitch -= 2 * Math.PI; this.spin *= .35 }
      return
    }
    // Nose up on the way up, nose down on the way down, and a little as the rider wants it.
    const path = Math.atan2(this.vy, Math.max(4, this.vs)), want = path * .75 + (slope - path * .75) * smooth(.75, .12, left)
    this.spin += ((want - this.pitch) * 30 - this.spin * 8.5) * h
  }

  private touch(slopeR: number, slopeF: number) {
    const slope = (slopeR + slopeF) / 2, hard = Math.max(0, (slope * this.vs - this.vy) / Math.hypot(1, slope)) * (this.pit.bag > .5 && this.s > bagFrom && this.s < bagTo ? .3 : 1)
    const short = this.flip === 1 && this.pitch > 1.2 && this.pitch < 5.2
    this.air = false
    if (this.flip) { if (this.pitch > 4) this.turns++; this.pitch -= 2 * Math.PI * Math.round(this.pitch / (2 * Math.PI)); this.flip = 0 }
    if (short) this.fall_('flip')
    else {
      const soft = hard < 6.2 && this.airTime > .45, trick = this.trick
      this.events.push({ kind: 'land', hard, soft, air: this.airTime, high: this.high, trick, turns: this.turns, jump: this.jump })
      if (soft) { this.vs += 1.4; this.fuel = Math.min(1, this.fuel + .14) }
      if (this.popped === 2 || trick) this.flow = Math.min(1, this.flow + (this.popped === 2 ? .24 : 0) + (trick ? .10 + .16 * trick.worth : 0) + (soft ? .08 : 0))
      else if (hard > 7) this.vs *= .9
      if (trick) this.fuel = Math.min(1, this.fuel + trick.worth * .3)
      this.spin *= .3
      this.duck = Math.max(this.duck, clamp(hard / 9))
    }
    this.trick = undefined
    this.pose = 0
    this.popped = 0
    this.airTime = 0
    this.wantS = 0
  }
  /** Off they come. It looks worse than it is. */
  fall_(why: 'flip' | 'digger' | 'short') {
    if (this.down > 0) return
    this.down = 2.1
    this.air = false
    this.flip = 0
    this.trick = undefined
    this.pose = 0
    this.pitch = this.spin = 0
    this.burn = false
    this.vy = 3.2
    this.vs = Math.min(this.vs, 13)
    this.flow = 0
    this.events.push({ kind: 'fall', why })
  }

  private shape(dt: number, hands: Hands) {
    const { vs } = this, k = curveAt(this.s), busy = Math.abs(hands.steer) > .12
    // Left alone they find the good line by themselves.
    const line = clamp((clamp(lineAt(this.s + vs * .25) * .92 + this.bias, -4.2, 4.2) - this.lat) * 1.5, -3.4, 3.4)
    const over = k ? clamp(Math.abs(k) * vs * vs / (6 + 9 * Math.abs(bankAt(this.s))) - 1) * 2.6 * -Math.sign(k) : 0
    const want = this.down > 0 ? 0 : (busy ? hands.steer * (2.6 + .25 * vs) * clamp(vs / 5) : line * clamp(vs / 6)) + over
    this.vl = ease(this.vl, want, this.air ? 1.1 : 6.5, dt)
    // They lie into the bend against its wall.
    const bank = Math.atan((earthAt(this.s, this.lat + .4) - earthAt(this.s, this.lat - .4)) / .8)
    const force = k * vs * vs + (want - this.vl) * 3
    const lean = this.air ? this.whip * .95 * smooth(0, .3, this.airTime) * smooth(.1, .4, this.toGround) : clamp(Math.atan(force / g) * .84, -.92, .92) + (busy ? .1 * hands.steer : 0) + bank * .12
    this.lean = ease(this.lean, this.down > 0 ? 0 : lean, this.air ? 7 : 9, dt)
    if (this.air && this.airTime > .12 && !this.whip && busy && !this.trick) this.whip = hands.steer * .6
    if (!this.air) this.whip = ease(this.whip, 0, 12, dt)
    const slide = this.air ? this.whip * .5 : clamp((hands.brake > .3 ? .5 : .22) * Math.abs(bankAt(this.s)) * Math.sign(k) * smooth(6, 14, vs), -.6, .6)
    this.yaw = ease(this.yaw, Math.atan2(this.vl, Math.max(5, vs)) * .8 + slide, 7, dt)
    this.gas = ease(this.gas, hands.gas, 10, dt)
    if (this.y < this.pit.floor(this.s) - .95 && !this.air && this.down <= 0 && this.heard !== Math.floor(this.s / 9)) { this.heard = Math.floor(this.s / 9); this.events.push({ kind: 'splash', speed: vs }) }
  }
  private heard = -1
  /** The height it left from, for whoever films it. */
  get tookOff() { return { s: this.leftAt, y: this.from } }
}
