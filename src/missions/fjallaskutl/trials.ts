import { boulders, clamp, clefts, curveAt, ease, halfAt, hops, lineAt, mix, paceAt, part, partAt, planks, smooth, spotAt, windAt, type Hop, type Trail } from './trail'

// A trials bike with two people and a cake on it: slow, springy, and always a
// little about to fall over. It keeps to the way by itself. What is left to the
// riders is the balance, the hops and how gently all of it is done.

const g = 9.81, axleF = .76, axleR = .72, travel = .31
export const sagOf = .095
const stiff = g / (2 * sagOf), soak = 5.4, inertia = .5

export interface Hands { steer: number, gas: number, brake: number, press: boolean, boost: boolean, /** The other one leans, too. */ sway?: number }
export const noHands = (): Hands => ({ steer: 0, gas: 0, brake: 0, press: false, boost: false })
export type Event =
  | { kind: 'hop', clean: boolean, hop?: Hop }
  | { kind: 'land', hard: number, air: number, clean: boolean, hop?: Hop }
  | { kind: 'dab', side: number }
  | { kind: 'off', side: number }
  | { kind: 'wet', speed: number }
  | { kind: 'crack', bridge: number }
  | { kind: 'part', id: string }

export class Trials {
  s = 0; lat = 0; vs = 0; vl = 0
  y = 0; vy = 0; pitch = 0; spin = 0
  front = sagOf; rear = sagOf
  air = false; airTime = 0
  /** How far they have tipped over, radians to the right, and how fast. */
  lean = 0; tip = 0
  yaw = 0; gas = 0; slip = 0; duck = 0
  /** A foot on the ground: seconds left, and which side. */
  dab = 0; side = 1
  /** Seconds beside the wall, the plank or the rock. */
  off = 0
  /** Metres a second and second, felt on the rack: to the right, up, forward. */
  readonly felt = { x: 0, y: 0, z: 0 }
  events: Event[] = []
  /** The next edge that asks for a hop, and metres to it. */
  next?: Hop
  far = 99
  time = 0
  wind = 0
  held = false
  /** Below 1: whoever films wants them slower. */
  calm = 1
  hopping?: Hop
  /** Something has hold of them, a rocket or a wave, and brings them to this speed. */
  carried = 0
  private clean = false
  /** 1 while they land with bent knees, and fading. */
  private knees = 0
  private was = false
  private wishS = 0
  private done = -1
  private noise = 0
  private readonly rack = { vx: 0, vy: 0, vz: 0, fresh: true }
  private bridge = -1
  private lastPart = ''
  private wetAt = -9

  constructor(readonly trail: Trail) {}

  put(s: number, speed = 0) {
    this.s = s; this.lat = lineAt(s); this.vs = speed; this.vl = this.vy = this.spin = this.lean = this.tip = this.dab = this.off = 0
    const a = this.trail.height(s + axleF, this.lat), b = this.trail.height(s - axleR, this.lat)
    this.pitch = Math.atan2(a - b, axleF + axleR); this.y = (a * axleR + b * axleF) / (axleF + axleR)
    this.front = this.rear = sagOf; this.air = false; this.rack.fresh = true
    this.done = hops.filter(h => h.at < s).length - 1; this.bridge = clefts.filter(c => c[0] < s).length - 1
    this.lastPart = partAt(s).id
  }

  update(dt: number, hands: Hands) {
    this.time += dt
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n
    this.think(dt, hands)
    for (let k = 0; k < n; k++) this.step(h, hands)
    this.balance(dt, hands)
    this.feel(dt)
  }

  private think(dt: number, hands: Hands) {
    const i = this.done + 1
    while (this.done + 1 < hops.length && hops[this.done + 1].to < this.s) this.done++
    const next = this.next = hops[Math.max(i, this.done + 1)]
    this.far = next ? next.at - this.s : 99
    const fresh = hands.press && !this.was, let_ = !hands.press && this.was
    this.was = hands.press
    this.held = hands.press && !this.air
    this.duck = ease(this.duck, this.held ? 1 : 0, this.held ? 12 : 18, dt)
    // Let go: up they go, wherever they are. Close to an edge it carries them over.
    if (let_ && !this.air && this.dab <= 0) this.leap(next && this.far < Math.max(2.6, this.vs * .8) && this.far > -.5 ? next : undefined, true)
    // Whoever forgets is helped at the last moment, and lands like a sack.
    else if (!this.air && next && this.far < Math.max(.2, this.vs * .05) && this.far > -.6 && this.off <= 0) this.leap(next, false)
    void fresh
    // Back up on whatever they fell from.
    if (this.off > 1.1 && !this.air) this.leap(undefined, false, true)
    const p = partAt(this.s).id
    if (p !== this.lastPart) { this.lastPart = p; this.events.push({ kind: 'part', id: p }) }
    // The bridge holds for as long as they are on it.
    for (const [k, [at, half]] of clefts.entries()) if (k > this.bridge && this.s > at + half * .2) { this.bridge = k; this.events.push({ kind: 'crack', bridge: k }) }
  }

  private leap(hop: Hop | undefined, clean: boolean, back = false) {
    if (hop && this.done >= hops.indexOf(hop)) hop = undefined
    this.hopping = hop
    this.clean = clean
    this.air = true
    this.airTime = 0
    if (hop) {
      const goal = hop.to + (clean ? .35 : 0), up = this.trail.height(goal, lineAt(goal)) - this.y + sagOf, dist = Math.max(.8, goal - this.s)
      const v = clamp(this.vs, 3.2, 30), top = clean ? .34 : .16
      // High enough to clear the edge, and then as long as it takes.
      const vy = Math.max(Math.sqrt(2 * g * (Math.max(0, up) + top)), hop.big > .55 ? 2.2 : 0), t = (vy + Math.sqrt(Math.max(.02, vy * vy - 2 * g * up))) / g
      this.vy = vy
      this.wishS = clamp(dist / t, v * .5, v * 1.7) - this.vs
    } else { this.vy = back ? Math.sqrt(2 * g * Math.max(.5, this.trail.height(this.s + 1, lineAt(this.s + 1)) - this.y + .5)) : 2.9; this.wishS = back ? 2.4 - this.vs * .4 : 0 }
    if (back) this.off = 0
    this.events.push({ kind: 'hop', clean, hop })
  }

  /** Off an edge that nobody sees the other side of. */
  fling(up: number, speed: number) { this.air = true; this.airTime = 0; this.clean = true; this.hopping = undefined; this.vy = up; this.wishS = speed - this.vs; this.events.push({ kind: 'hop', clean: true }) }
  private step(h: number, hands: Hands) {
    const { trail } = this, c = Math.cos(this.pitch), sn = Math.sin(this.pitch), sf = this.s + axleF * c, sr = this.s - axleR * c
    const hf = trail.height(sf, this.lat) + trail.wave(sf), hr = trail.height(sr, this.lat) + trail.wave(sr)
    const slope = (at: number) => clamp((trail.height(at + .16, this.lat) + trail.wave(at + .16) - trail.height(at - .16, this.lat) - trail.wave(at - .16)) / .32, -1.5, 1.5)
    const slopeF = slope(sf), slopeR = slope(sr), rest = sagOf + .06 * this.duck
    const cf = this.air && this.vy > 0 ? -1 : hf + rest - (this.y + axleF * sn), cr = this.air && this.vy > 0 ? -1 : hr + rest - (this.y - axleR * sn)
    let as = 0, ay = -g, torque = 0
    const spring = (deep: number, slope: number, lever: number) => {
      if (deep <= 0) return 0
      const vn = this.vy + lever * this.spin * c - slope * this.vs, past = deep - travel
      let f = stiff * deep - clamp(vn, -4, 6) * (vn > 0 ? soak * 1.7 : soak)
      if (past > 0) f += 900 * past
      f = clamp(f, 0, 95)
      const l = Math.hypot(1, slope)
      as -= f * slope / l * .55; ay += f / l; torque += f * lever
      return f
    }
    const ff = spring(cf, slopeF, axleF), fr = spring(cr, slopeR, -axleR), touching = ff > 0 || fr > 0
    this.front = ease(this.front, clamp(cf, 0, travel + .03), 90, h)
    this.rear = ease(this.rear, clamp(cr, 0, travel + .03), 90, h)
    if (touching) {
      const p = partAt(this.s), wide = p.id === 'sand' || p.id === 'heath' || p.id === 'scree'
      let cap = paceAt(this.s + .4) * this.calm * (hands.gas > .02 ? 1 : 0)
      if (hands.boost && hands.gas > .02) cap *= wide ? 1.3 : 1.45
      if (this.dab > 0) cap = Math.min(cap, 1.2)
      if (this.off > 0) cap = Math.min(cap, 3)
      const taken = this.carried > cap && this.dab <= 0
      if (taken) cap = this.carried
      const need = clamp((cap - this.vs) * 3.2, -7, taken ? 13 : wide ? 8 : 6.5)
      // The slope pulls, the engine holds against it: they never have to know.
      as += need - hands.brake * 7 * (this.vs > .15 ? 1 : 0)
      as += .5 * ((ff > 0 ? slopeF : 0) + (fr > 0 ? slopeR : 0)) * (ff + fr) * .5 * .55
      torque += clamp(need, -5, 5) * .28
      this.slip = ease(this.slip, clamp(Math.abs(need) / 7 * hands.gas + (hands.boost ? .5 : 0)), 8, h)
      this.spin *= Math.exp(-3.4 * h)
    } else {
      const d = this.wishS * Math.min(1, h * 8)
      this.vs += d; this.wishS -= d
      const ahead = this.s + this.vs * .3, want = Math.atan((trail.height(ahead + .7, this.lat) - trail.height(ahead - .7, this.lat)) / 1.4) * .7 + clamp(this.vy * .05, -.2, .25)
      this.spin += ((want - this.pitch) * 42 - this.spin * 9) * h
    }
    this.spin = clamp(this.spin + torque / inertia * h, -7, 7)
    this.pitch = clamp(this.pitch + this.spin * h, -1.1, 1.1)
    this.vs = clamp(this.vs + as * h, 0, 32)
    this.vy = clamp(this.vy + ay * h, -18, 9)
    this.y += this.vy * h
    this.s += this.vs * h * Math.min(1, 1.15 - .3 * Math.abs(sn))
    this.lat += this.vl * h
    if (this.air) this.airTime += h
    if (!touching && !this.air && this.y - Math.max(hf, hr) > .16) { this.air = true; this.airTime = 0; this.hopping = undefined; this.clean = false }
    else if (touching && this.air && (this.airTime > .06)) {
      const hard = Math.max(0, clamp(slopeR, -.8, .5) * this.vs - this.vy)
      this.air = false
      this.wishS = 0
      if (this.airTime > .12) this.events.push({ kind: 'land', hard, air: this.airTime, clean: this.clean, hop: this.hopping })
      this.hopping = undefined
      // Four bent knees under the tray, or none.
      this.knees = this.clean ? 1 : 0
      this.tip += (this.clean ? .25 : .9) * (Math.sin(this.time * 71) > 0 ? 1 : -1) * smooth(1, 5, hard)
    }
    const floor = Math.min(this.y + axleF * sn - trail.height(this.s + axleF * c, this.lat), this.y - axleR * sn - trail.height(this.s - axleR * c, this.lat))
    if (floor < -.36) { this.y += -.36 - floor; this.vy = Math.max(this.vy, 0) }
  }

  private balance(dt: number, hands: Hands) {
    const p = partAt(this.s), wide = halfAt(this.s), free = p.id === 'sand' || p.id === 'heath' || p.id === 'scree'
    const narrow = p.narrow * (this.s > p.from - 3 && this.s < p.to + 3 ? 1 : 0), t = this.time
    this.wind = windAt(this.s, t)
    this.noise = ease(this.noise, Math.sin(t * 1.9) + .8 * Math.sin(t * 3.1 + 1) + .5 * Math.sin(t * 5.7 + 2), 5, dt)
    const push = narrow * (1.35 * this.noise + 1.6 * Math.sin(t * .83 + 2)) * smooth(.4, 2.5, this.vs) + this.wind * 4.4
    const steer = hands.steer + .7 * (hands.sway ?? 0)
    // Two people who want to stay up, and one who presses the key.
    this.tip += (push - this.lean * (free ? 34 : 13.5) - this.tip * 3.6 + (free ? 0 : steer * 4.6)) * dt
    this.lean = clamp(this.lean + this.tip * dt, -.75, .75)
    if (this.air) this.tip *= Math.exp(-2 * dt)
    const line = lineAt(this.s + .5 + this.vs * .12)
    let want: number
    if (free) {
      const room = wide - .8
      want = Math.abs(hands.steer) > .1 ? hands.steer * (2.2 + .28 * this.vs) : clamp((clamp(this.lat, -room, room) * .6 - this.lat) * .7, -2, 2)
      if (Math.abs(this.lat) > room) want = -Math.sign(this.lat) * 2.4
    } else want = clamp((line - this.lat) * 3.2, -2.6, 2.6) + this.lean * (narrow > .3 ? 3.4 : 1.4) + (Math.abs(steer) > .1 && narrow < .3 ? steer * 1.1 : 0)
    this.vl = ease(this.vl, this.dab > 0 ? 0 : want, this.air ? 2.5 : 7, dt)
    // Too far over: a foot goes down, somebody laughs, on they go.
    const limit = narrow > .5 ? .40 : .52
    if (this.dab <= 0 && !this.air && !free && Math.abs(this.lean) > limit) { this.dab = .75; this.side = Math.sign(this.lean); this.events.push({ kind: 'dab', side: this.side }) }
    if (this.dab > 0) { this.dab -= dt; this.lean = ease(this.lean, this.side * .22, 5, dt); this.tip *= Math.exp(-6 * dt); if (this.dab <= 0) this.tip = -this.side * .8 }
    // Beside what they rode on.
    const ground = this.trail.height(this.s, this.lat), top = this.trail.height(this.s, line)
    if ((p.id === 'wall' || p.id === 'bog' || p.id === 'rocks') && top - ground > .28 && !this.air && this.s > p.from + 4 && this.s < p.to - 4) { if (this.off <= 0) this.events.push({ kind: 'off', side: Math.sign(this.lat - line) || 1 }); this.off += dt } else if (!this.air) this.off = 0
    if (!this.air && this.vs > 1.2 && this.trail.wet(this.s, this.lat) && t - this.wetAt > .35) { this.wetAt = t; this.events.push({ kind: 'wet', speed: this.vs }) }
    this.yaw = ease(this.yaw, Math.atan2(this.vl, Math.max(4, this.vs)) * .8, 7, dt)
    this.gas = ease(this.gas, hands.gas, 8, dt)
    for (const q of planks) if (q.dip > .001 || (this.s > q.from && this.s < q.to)) q.dip = ease(q.dip, this.s > q.from && this.s < q.to && !this.air ? 1 : 0, 9, dt)
  }

  /** What the rack goes through, for whatever stands on it. */
  private feel(dt: number) {
    if (dt < 1e-4) return
    const b = this.rack, up = .95, vx = this.vl + this.tip * up, vy = this.vy - this.spin * .62, vz = this.vs + this.spin * up * .6
    if (b.fresh) { b.fresh = false; b.vx = vx; b.vy = vy; b.vz = vz }
    const k = 1 - Math.exp(-28 * dt), bent = curveAt(this.s) * this.vs * this.vs
    this.knees = Math.max(0, this.knees - dt * 1.4)
    const soft = 1 - .62 * Math.max(clamp(this.knees * 1.6), this.duck), rough = this.dab > .4 || (this.off > 0 && this.off < .3) ? 1.5 : 1
    this.felt.x += ((vx - b.vx) / dt + bent * .4 * rough - g * Math.sin(this.lean) - this.felt.x) * k
    this.felt.y += (clamp((vy - b.vy) / dt, -60, 90) * soft - this.felt.y) * k
    this.felt.z += ((vz - b.vz) / dt * soft + g * Math.sin(this.pitch) - this.felt.z) * k
    b.vx = vx; b.vy = vy; b.vz = vz
  }
}
void boulders; void mix; void part; void spotAt
