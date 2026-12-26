import * as T from 'three'
import { Lens, type Driver, type Fleet, type Shot, type Truck } from './fleet'
import type { Balance } from './litres'
import { Lump } from './mousse'
import { humps, lane, stagger, type Place } from './route'
import { both, type Beat, type Hands, type View, type Visit, type Who } from './stage'

// Beat 4: two very large lorries, filled over the brim, drive side by side along the river to the home field.
// Three humps, each larger than the last. On the third everything flies.

const V = () => new T.Vector3()
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const cruise = 8.8, crawl = 3.4
/** What the first two do to a load: metres out of the bed, seconds out of it, seconds of silence at the end of them, and how hard it comes back. */
const hops = [{ up: .6, secs: .95, hush: .2, hit: 1.5 }, { up: 1.35, secs: 1.45, hush: .4, hit: 2.6 }] as const
/** The third. Seconds of the world, which then goes at half its pace: in the air, and how long the loads hang over their beds when the wheels are down again. */
const flight = { secs: .92, high: 2.3, load: 2.7, hang: .36, drop: .07, pace: 10.5, slow: .5 } as const
const lip = humps[2].s - 3.1
/** So far past the third crest it is over: when it is best. */
const last = humps[2].s + 75
/** One lump thrown from bed to bed: seconds in the air, and how near together two throws have to be to meet up there. */
const throwing = { secs: .92, high: 4.3, pair: .5, meet: .42, whole: .3, part: .44 } as const
/** They fly from the hind part of one load to the hind part of the other, where the lens is near. */
const brink = .30
/** Metres before the great lip where the key begins to count for it. */
const nearly = 9
/** Where a pole of the power line stands, seven metres to the right of the way. */
const pole = 202
/** From whom, since when, where it was when it set out for the other one; it lands at whoever 'to' says. */
interface Toss { readonly id: number, lump: Lump, from: Who, to: Who, t: number, does: 'off' | 'flies' | 'meets' | 'one' | 'falls', readonly at: T.Vector3, /** How far it has tumbled. */ turn: number }

/** A clod in the air is as high as it is wide; one that lies somewhere is a loaf. */
const clod = (lump: Lump, ml: number) => { lump.size(ml); const { scale } = lump.mesh; scale.set(scale.x * .86, scale.y * 1.42, scale.z * .86) }
const tumble = [new T.Vector3(.82, .30, .48), new T.Vector3(-.55, .35, .76), new T.Vector3(.40, -.30, -.87)].map(v => v.normalize())

export class Drive implements Beat {
  private visit!: Visit
  private fleet!: Fleet
  private lens_!: Lens
  private dollop!: Lump
  private tosses: Toss[] = []
  /** Seconds until the one the game plays for throws back, and how many times he has. */
  /** For every throw that found nobody at the other key: seconds until his is thrown back, and by whom. */
  private readonly owed: { by: Who, left: number }[] = [0, 1, 2, 3].map(() => ({ by: 1 as Who, left: -1 }))
  private answers = 0
  private readonly rest: [number, number] = [0, 0]
  /** Somebody may put a dollop on the other one's glass now: who, and for how many seconds the lorries wait for his press. */
  private offer?: { by: Who, left: number }
  private over = false
  /** Seconds, metres of the middle of the two, metres a second, how far the red one is ahead and how fast that changes. */
  private time = 0
  mid = 0
  private speed = 0
  private lead = 0
  private drift = 0
  private slow = 1
  /** The load that is out of its bed: which hump, and since when. */
  private readonly hop: [{ n: number, t: number } | undefined, { n: number, t: number } | undefined] = [undefined, undefined]
  private readonly passed: [number, number] = [0, 0]
  private readonly foot: [number, number] = [0, 0]
  /** The great flight: seconds since the lip, or -1. */
  private fly = -1
  private readonly from: [number, number] = [0, 0]
  private readonly nose: [number, number] = [0, 0]
  private touched = false
  private slapped = false
  private since = 0
  /** A dollop on somebody's windscreen: whose, and since when. */
  private joke?: { on: Who, t: number }
  /** The lens is still before his cab: he keeps in to the shoulders and shows his face, instead of hanging out with his back to it. */
  private shy?: Who
  private jokes = 0
  private shake = 0
  private readonly spun: [number, number] = [0, 0]
  private readonly at: Place = { x: 0, y: 0, z: 0, yaw: 0 }
  private readonly a = V()
  private readonly b = V()
  private readonly c = V()
  private readonly eye = V()
  private readonly start: View = { eye: V(), aim: V(), fov: 50 }

  ready(visit: Visit) {
    const fleet = this.fleet = visit.fleet as Fleet
    fleet.know(visit)
    this.dollop = new Lump(fleet.paint, 7)
    clod(this.dollop, 420_000)
    this.dollop.mesh.visible = false
    fleet.root.add(this.dollop.mesh)
    this.tosses = [0, 1, 2, 3, 4, 5].map(k => { const lump = new Lump(fleet.paint, 21 + k); lump.size(650_000); lump.mesh.visible = false; fleet.root.add(lump.mesh); return { id: k, lump, from: 0, to: 1, t: 0, does: 'off', at: V(), turn: 0 } })
  }
  // ---------- where the lens stands ----------
  /** One shot for all of them: the lens copies it before the next one is asked for. */
  private readonly shot: Shot = { along: 0, right: 0, up: 0, round: 0, far: 0, high: 0, fov: 50 }
  private see(along: number, right: number, up: number, round: number, far: number, high: number, fov: number) {
    const s = this.shot
    s.along = along; s.right = right; s.up = up; s.round = round; s.far = far; s.high = high; s.fov = fov
    return s
  }
  private readonly first = () => this.see(.7, 0, 2.75, 1.60, 16.2, 3.4, 49)
  /** Where one is far behind the other the lens steps back, so that the hind one's cab stays in the picture. */
  private get apart() { return Math.max(0, Math.abs(this.lead) / 2 - .4) * 1.35 }
  /** Behind the two, and by turns a little to his side and a little to his grandfather's: there each leans out of his window and looks back. In the first bend one sees the old man, in the second the boy. */
  private readonly behind = () => this.see(3.5, 0, 3.0, -.62 * Math.tanh(2 * Math.cos(this.mid / 17)), 15.2 + this.apart, 4.8 + .22 * this.apart, 51)
  private readonly beside = () => this.see(.6, 1, 3.3 + (1.1 + 1.6 * this.higher[1]) * Math.sin(Math.PI * clamp(this.fly / flight.secs)), 1.60, 15.4, 2.2, 56 + 11 * this.higher[1] - 4 * this.shake)
  /** From his grandfather's side: both faces, and what flies between them flies across the whole picture. */
  private readonly flank = () => this.see(0, 0, 3.7, 1.53, 20.5, 2.6, 43)
  /** Before his windscreen. His grandfather sits so high that the visor hid his eyes: there the lens looks up at him. */
  private readonly before = (w: Who) => () => { const t = this.fleet.trucks[w]; return this.see(t.s - this.mid + 3.6, t.right + (w ? -.15 : .15), w ? 2.95 : 2.85, w ? Math.PI - .47 : .47 - Math.PI, 5.7, w ? 2.25 : 3.35, 43) }

  enter(visit: Visit, _litresIn: Balance) {
    this.visit = visit
    const fleet = this.fleet = visit.fleet as Fleet
    this.time = this.speed = this.drift = this.since = this.shake = 0
    this.lead = stagger; this.mid = 15; this.slow = 1; this.fly = -1; this.jokes = 0; this.joke = this.shy = undefined
    this.touched = this.slapped = this.over = false; this.answers = 0; this.offer = undefined; for (const o of this.owed) o.left = -1
    for (const t of this.tosses) this.clear(t)
    for (const w of both) { this.hop[w] = undefined; this.early[w] = false; this.kicked[w] = this.higher[w] = 0; this.follows[w] = -1; this.passed[w] = this.foot[w] = 0; this.spun[w] = 0 }
    this.dollop.mesh.visible = false
    fleet.toRoad(this.mid, 0)
    this.put(0)
    this.lens_ = new Lens(this.first)
    // The very first thing one sees: both of them at their windows, waving.
    for (const w of both) { this.glad[w] = 2.3; const driver = fleet.drivers?.[w]; if (driver) { this.lens(this.start); this.watch(w, fleet.trucks[w], driver, this.eye); driver.update(0) } }
  }
  private put(dt: number) {
    const { fleet, mid, lead } = this
    for (const w of both) {
      const t = fleet.trucks[w], was = t.s
      t.s = mid + (w ? .5 : -.5) * lead
      if (dt && this.fly < 0) t.went += t.s - was
      if (dt && this.fly >= 0) t.went += (t.s - was) * 1.8
      t.onRoad(fleet.route)
    }
  }
  /** A load is back in its bed. */
  private slap(w: Who, hit: number) {
    const { fleet, visit: { sound }, a } = this, t = fleet.trucks[w]
    t.lift = 0
    t.load.knock(hit); t.rig.bump(1.3 * hit); t.mirrors = Math.min(1, .3 * hit)
    t.mouth(a, .1)
    const { root } = t.rig, on = this.speed * this.slow * .85, fx = -Math.sin(root.rotation.y) * on, fz = -Math.cos(root.rotation.y) * on
    fleet.burst(a, Math.round(8 + 5 * hit), 2.4 + 1.0 * hit, 1.6 + .55 * hit, .20 + .08 * hit, fx, fz, 1.7)
    for (const k of [-1.6, 0, 1.6]) { t.spot(0, 3.4, k + 1.4, this.b); fleet.steam.puff(this.b, hit * .5) }
    sound.splat(hit, w ? .35 : -.35); sound.springs(w, Math.min(1, hit / 3))
    this.shake = Math.max(this.shake, Math.min(1, hit / 4))
    this.glee(w, 1 + .35 * hit)
  }
  private readonly glad: [number, number] = [0, 0]
  private glee(w: Who, secs: number) { this.glad[w] = secs + .3 }

  step(dt: number, hands: Hands): 'playing' | 'complete' {
    const { fleet, visit: { sound } } = this, { trucks, route } = fleet
    this.time += dt
    const end = route.length - 7, left = end - this.mid
    if (this.mid >= last) { this.over = true; return 'complete' }
    // ---- the pace: both keys drive both, so nobody is left behind and nobody ever stands
    const far = lip - this.mid, blue = hands[0].works, red = hands[1].works, alive = this.time > 2.1
    let want = (blue ? cruise : crawl) * .5 + (red ? cruise : crawl) * .5
    if (this.joke) want = 6.4
    if (far < 26 && far > -30 && !this.slapped) want = flight.pace
    else for (let n = 0; n < 2; n++) if (Math.abs(humps[n].s - 6 - this.mid) < 9) want = Math.max(want, 6.6)
    if (!alive) want = 0
    want = Math.min(want, Math.sqrt(2 * 2.4 * Math.max(0, left)))
    const flying = this.fly >= 0 && !this.slapped
    this.slow += ((flying ? flight.slow : 1) - this.slow) * (1 - Math.exp(-dt * (flying ? 16 : 7)))
    const d = dt * this.slow, grip = want > this.speed ? 3.6 + .5 * Math.max(0, want - this.speed) : 4.2
    this.speed += clamp(want - this.speed, -grip * d, grip * d)
    this.mid = Math.min(end, this.mid + this.speed * d)
    // ---- who is ahead: the hands a little, the jokes and the flight what they need
    const script = this.time < 1.7 ? stagger : this.joke && !(this.joke.on && this.joke.t > 3.05) ? (this.joke.on ? -7 : 7.5) : this.flanks ? stagger + 1.4 : far < 45 && far > -20 && (!this.slapped || this.fly >= 0) ? stagger : 0
    const free = this.fly >= 0 || this.joke || script >= stagger || far < 40 && !this.slapped ? 0 : 1
    this.drift += ((script + free * 1.3 * (+red - +blue) - this.lead) * 2.4 - this.drift * 3) * d
    this.lead += clamp(this.drift, -5, this.flanks || this.joke ? 7.5 : 5) * d
    if (far < 14 && !this.slapped) this.lead += (stagger - this.lead) * (1 - Math.exp(-dt * 5))
    for (const w of both) {
      const t = trucks[w], out = w ? 1 : -1, nudge = free && this.fly < 0 ? hands[w].steer : 0
      t.steer += (nudge - t.steer) * (1 - Math.exp(-d * 5))
      // Outwards as far as the bank, inwards a hand's breadth.
      t.right += (out * lane + clamp(nudge * .8, out > 0 ? -.15 : -.7, out > 0 ? .7 : .15) - t.right) * (1 - Math.exp(-d * 2.2))
      this.rest[w] = Math.max(0, this.rest[w] - dt)
      if (hands[w].pressed && !hands[w].assisted) { if (alive) this.press(w, hands); else this.nudge(w) }
    }
    if (this.fly < 0 && this.mid >= lip && !this.slapped) this.launch()
    for (const w of both) {
      this.higher[w] += (this.kicked[w] - this.higher[w]) * (1 - Math.exp(-d * 16))
      // He pressed as the wheels took the hump: it is kicked as soon as one sees it leave its bed.
      if (this.early[w] && this.flies(w) && (this.hop[w]?.t ?? this.fly) > .07) this.send(w, hands)
      // His grandfather's follows the boy's: at once, or as soon as his own is out of its bed.
      if (this.follows[w] < 0) continue
      this.follows[w] += dt
      if (!hands[w].assisted || this.follows[w] > 1.6) this.follows[w] = -1
      else if (this.follows[w] > .15 && this.flies(w)) { this.follows[w] = -1; this.kick(w) }
    }
    this.put(d)
    if (this.fly >= 0) this.air(d, dt)
    else for (const w of both) this.road(w, d)
    for (const w of both) trucks[w].sense(dt)
    this.throws(dt, hands)
    this.jest(dt)
    for (const w of both) this.glad[w] = Math.max(0, this.glad[w] - dt)
    // ---- off they go
    if (this.time > 2.6 && !this.lens_glided) { this.lens_glided = true; this.lens_.glide(this.behind, 2.4) }
    return 'playing'
  }
  private lens_glided = false

  /** The first two humps: up it goes as one piece, a breath of nothing, and down. */
  private road(w: Who, d: number) {
    const { fleet, visit: { sound } } = this, t = fleet.trucks[w], n = this.passed[w]
    if (n < 2) {
      const { s, long } = humps[n]
      if (this.foot[w] === n && t.s > s - long + 1) { this.foot[w] = n + 1; t.rig.bump(.9 + .5 * n); sound.springs(w, .25) }
      if (t.s > s - .6) { this.passed[w] = n + 1; this.hop[w] = { n, t: 0 }; this.kicked[w] = this.higher[w] = 0 }
    }
    const hop = this.hop[w]
    if (!hop) return
    const { up, secs, hush, hit } = hops[hop.n], before = hop.t
    hop.t += d
    if (before < secs - hush && hop.t >= secs - hush) sound.silence(hush)
    const u = hop.t / secs
    // Quickly up, a while at the top, and then like a stone.
    t.lift = up * (1 + this.higher[w]) * (u < .36 ? 1 - (1 - u / .36) ** 2 : 1 - clamp((u - .72) / .28) ** 2)
    if (u >= 1) { this.hop[w] = undefined; this.slap(w, hit + +(this.kicked[w] > 0)); this.kicked[w] = 0; this.since = 0; if (hop.n < 2 && !this.hop[1 - w] && this.passed[1 - w] > hop.n) this.due = .55 }
  }
  private due = -1

  // ---------- the third ----------
  private launch() {
    const { fleet, visit: { sound } } = this
    this.fly = 0
    for (const w of both) {
      this.kicked[w] = this.higher[w] = 0
      const { root } = fleet.trucks[w].rig
      this.from[w] = root.position.y; this.nose[w] = root.rotation.x
      sound.springs(w, .4)
      fleet.trucks[w].rig.bump(-2.2)
    }
  }
  private air(d: number, dt: number) {
    const { fleet, visit: { sound, kit } } = this, { secs, high, load, hang, drop } = flight, before = this.fly
    this.fly += this.slapped ? dt : d
    const now = this.fly, u = clamp(now / secs)
    for (const w of both) {
      const t = fleet.trucks[w], { root } = t.rig
      if (!this.touched) {
        const land = root.position.y, y = this.from[w] + (land - this.from[w]) * u + 4 * high * u * (1 - u)
        t.air = Math.max(0, y - land); t.tip = (this.nose[w] + .05) * (1 - u) - .07 * u - root.rotation.x
        root.position.y = land + t.air; root.rotation.x += t.tip
        t.rig.float(Math.sin(Math.PI * u))
        t.roll = (w ? -1 : 1) * .035 * Math.sin(Math.PI * u)
        t.tip = t.air = 0
      }
      if (!this.slapped) { const v = clamp((now - .08) / (secs * .62)), fall = clamp((now - secs - hang) / drop); t.lift = load * (1 + this.higher[w]) * (1 - (1 - v) ** 2.4) * (1 - fall * fall) }
    }
    if (!this.touched && now >= secs) {
      // The wheels are down. The loads have not noticed yet.
      this.touched = true
      for (const w of both) { const t = fleet.trucks[w]; t.roll = 0; t.rig.float(0); t.rig.bump(4.5); sound.springs(w, .5); if (fleet.drivers) fleet.drivers[w].duck = .001 }
    }
    if (before < secs + .02 && now >= secs + .02) sound.silence(.8)
    if (!this.slapped && now >= secs + hang + drop) {
      this.slapped = true; this.since = 0
      for (const w of both) this.slap(w, 5 + +(this.kicked[w] > 0))
    }
    if (this.slapped && this.since > 1.2 && !this.told) { this.told = true; if (this.visit.turn % 2 === 1) kit.say('mk-5') }
    if (this.slapped && this.since > 1.9) { this.fly = -1; this.lens_.glide(this.behind, 1.8) }
  }
  private told = false
  private sided = false
  private flanks = false
  /** The lens still waits to go there. */
  private turns = false
  /** Seconds until his grandfather, when the game plays him, throws the first one there. */
  private invites = -1

  // ---------- the windscreens ----------
  private jest(dt: number) {
    const { fleet, visit: { sound } } = this, far = lip - this.mid
    this.since += dt
    // After the first hump the boy may do it to his grandfather, after the second it comes back. Whoever does not press has it done for him.
    if (this.due > 0 && (this.due -= dt) <= 0) this.offer = { by: this.jokes ? 1 : 0, left: this.jokes ? 1.2 : 3 }
    if (this.offer && (this.offer.left -= dt) <= 0) this.onGlass(this.offer.by)
    if (!this.sided && far < flight.pace * 1.7) { this.sided = true; this.lens_.glide(this.beside, 1.55) }
    // The one pole of the power line there is behind them before the lens goes round.
    if (this.turns && this.mid > pole - 4) { this.turns = false; this.lens_.glide(this.flank, 1.4); this.invites = 1.1 }
    if (this.flanks && this.mid > 241) { this.flanks = false; this.lens_.glide(this.behind, 1.7) }
    const { joke } = this
    // Until the lens stands somewhere else.
    if (!joke) { if (this.shy !== undefined && !this.turns && !this.flanks && this.lens_.still) this.shy = undefined; return }
    const { on } = joke, t = fleet.trucks[on], other = fleet.trucks[1 - on], was = joke.t, now = joke.t += dt, hits = 1.65, over = (x: number) => was < x && now >= x
    if (over(.02)) { other.mouth(this.a, .7); this.c.copy(this.a); this.dollop.mesh.position.copy(this.a); this.dollop.still(); this.dollop.fresh(); this.dollop.mesh.visible = true; other.load.knock(.8); sound.toss(on ? 0 : 1) }
    if (now >= .02 && now < hits) {
      const u = (now - .02) / (hits - .02)
      other.mouth(this.a, .7); t.rig.glass.getWorldPosition(this.b)
      const { mesh } = this.dollop, y = this.a.y + (this.b.y - this.a.y) * u + 4 * 3.6 * u * (1 - u)
      this.c.copy(mesh.position)
      mesh.position.set(this.a.x + (this.b.x - this.a.x) * u, y, this.a.z + (this.b.z - this.a.z) * u)
      mesh.quaternion.setFromAxisAngle(tumble[on], now * 6.5)
      this.dollop.shape(this.c.subVectors(mesh.position, this.c).normalize(), 1.15, 1)
    }
    if (over(hits - .12)) sound.silence(.12)
    if (over(hits)) {
      this.dollop.mesh.visible = false
      t.rig.flapped(); t.rig.bump(.9); sound.flap(on ? .2 : -.2)
      t.rig.glass.getWorldPosition(this.b); fleet.splats.crown(this.b, .8, fleet.floor)
      if (fleet.drivers) fleet.drivers[on].duck = .75
      this.shake = Math.max(this.shake, .35)
    }
    if (over(hits + .46)) sound.wiper(on)
    if (over(hits + 1.05)) this.glee(on, 1.9)
    // The red one is polite: once more over the clean glass.
    if (on && over(hits + 1.70)) sound.wiper(on)
    if (over(hits + 2.55)) { this.flanks = on === 1 && this.mid < 212; this.turns = this.flanks; if (!this.flanks) this.lens_.glide(this.behind, 1.5) }
    if (now > hits + 2.75) { this.joke = undefined; this.since = 0 }
  }

  private onGlass(by: Who) { const on: Who = by ? 0 : 1; this.offer = undefined; this.joke = { on, t: 0 }; this.shy = on; this.jokes++; this.lens_.glide(this.before(on), 1.15) }

  // ---------- from bed to bed ----------
  private clear(t: Toss) { t.does = 'off'; t.lump.mesh.visible = false }
  /** Both loads lie in their beds, nobody is making a joke, and the great flight is not near. */
  /** Once the first bend is behind them, and until the great ramp. */
  sign() {
    if (this.offer) return { sign: 'throw' as const, who: this.offer.by }
    if (this.fly >= 0 && this.touched && !this.slapped) return 'none' as const
    // Now, and at every hump anew: whose load has not been kicked yet.
    const mine = this.ripe(0), his = !this.visit.alone && this.ripe(1)
    if (mine || his) return { sign: 'kick' as const, now: true, who: mine && his ? undefined : mine ? 0 as Who : 1 as Who }
    if (both.some(w => this.flies(w) || this.soon(w)) || !this.slapped && this.mid > lip - 26) return 'none' as const
    if (this.joke || this.mid < 60) return
    return this.may && this.mid < lip - 60 ? 'toss' as const : undefined
  }
  private get may() { return !this.joke && !this.hop[0] && !this.hop[1] && this.fly < 0 && (this.slapped || lip - this.mid > 26) }
  /** His load is out of its bed: on a hump, or in the great flight before the wheels are down. */
  private flies(w: Who) { return !!this.hop[w] || this.fly >= 0 && !this.touched }
  /** The wheels are on the hump, or on the last metres of the ramp, and the load leaves in a moment: a child of four presses when he sees it, or a little before. */
  private soon(w: Who) { return this.fly < 0 && !this.hop[w] && (this.passed[w] < 2 ? this.foot[w] > this.passed[w] : !this.slapped && lip - this.mid < nearly) }
  private ripe(w: Who) { return !this.kicked[w] && !this.early[w] && (this.flies(w) || this.soon(w)) }
  /** He has pressed a little before. */
  private readonly early: [boolean, boolean] = [false, false]
  /** How much higher a press has sent it, how much of that it has got, and since when he is to do as the other did. */
  private readonly kicked: [number, number] = [0, 0]
  private readonly higher: [number, number] = [0, 0]
  private readonly follows: [number, number] = [-1, -1]
  /** Just now, of all moments: it goes up once more, throws its crumbs about, and comes down one step harder. */
  private kick(w: Who) {
    const { fleet, visit: { sound }, a } = this, t = fleet.trucks[w], { root } = t.rig, on = this.speed * this.slow
    this.kicked[w] = this.fly >= 0 ? .6 : .8
    t.load.knock(2.4); t.rig.bump(1.6); t.mouth(a, .3 + t.lift)
    fleet.burst(a, 16, 5.6, 2.9, .42, -Math.sin(root.rotation.y) * on, -Math.cos(root.rotation.y) * on, 1.3)
    sound.toss(w); this.glad[w] = Math.max(this.glad[w], 1.5)
  }
  private send(w: Who, hands: Hands) { this.early[w] = false; this.kick(w); if (hands[1 - w].assisted && !this.kicked[1 - w]) this.follows[1 - w] = 0 }
  /** No press is lost: where there is nothing to throw, the heap jumps under it and he grins. */
  private nudge(w: Who) {
    const t = this.fleet.trucks[w]
    t.load.knock(.8); this.glad[w] = Math.max(this.glad[w], .7)
    if (this.fly >= 0 && !this.slapped) return
    t.rig.bump(.8); this.visit.sound.springs(w, .3)
  }
  private press(w: Who, hands: Hands) {
    if (this.offer) { if (this.offer.by === w || hands[this.offer.by].assisted) this.onGlass(this.offer.by); else this.nudge(w); return }
    if (this.flies(w) && !this.kicked[w]) { this.send(w, hands); return }
    if (this.soon(w)) { this.early[w] = true; this.nudge(w); return }
    if (!this.may || this.rest[w] > 0 || !this.toss(w)) return this.nudge(w)
    if (!hands[1 - w].assisted) return
    const o = this.owed.find(x => x.left < 0)
    if (o) { o.by = w ? 0 : 1; o.left = ++this.answers % 3 === 2 ? .22 : 1.05 }
  }
  private toss(w: Who) {
    const { fleet, visit: { sound } } = this, t = this.tosses.find(x => x.does === 'off'), mine = fleet.trucks[w]
    if (!t) return false
    this.rest[w] = .3
    t.from = w; t.to = w ? 0 : 1; t.t = 0; t.does = 'flies'
    mine.mouth(t.at, .5, brink)
    clod(t.lump, 1_300_000); t.lump.mesh.position.copy(t.at); t.lump.mesh.visible = true; t.lump.still(); t.lump.fresh(); t.lump.knock(1)
    mine.load.knock(1.1); mine.rig.bump(-.9); sound.toss(w)
    { const { root } = mine.rig, on = this.speed * .95; fleet.burst(t.at, 4, 6.5, 1.1, .42, -Math.sin(root.rotation.y) * on, -Math.cos(root.rotation.y) * on, .4) }
    this.glad[w] = Math.max(this.glad[w], .75)
    // The other one's is still on its way up: they meet.
    const met = this.tosses.find(x => x !== t && x.does === 'flies' && x.from !== w && x.t < throwing.pair)
    if (met) for (const x of [met, t]) { x.does = 'meets'; x.t = 0; x.at.copy(x.lump.mesh.position) }
    return true
  }
  private throws(dt: number, hands: Hands) {
    if (this.invites > 0 && !this.joke && (this.invites -= dt) <= 0 && hands[1].assisted && this.may) this.toss(1)
    const { fleet, a, b, visit: { sound } } = this, { trucks } = fleet, { secs, high, meet, whole, part } = throwing
    for (const o of this.owed) {
      if (o.left < 0) continue
      // Somebody took that key in the meantime: from now on he throws himself.
      if (!hands[o.by].assisted) o.left = -1
      // On a hump or during a joke he keeps it until he can throw it.
      else if ((o.left = Math.max(0, o.left - dt)) === 0 && this.may && !this.offer && this.rest[o.by] <= 0 && this.toss(o.by)) o.left = -1
    }
    for (const t of this.tosses) {
      if (t.does === 'off') continue
      const { mesh } = t.lump, before = this.c.copy(mesh.position)
      t.t += dt
      // Round and round it goes: a clod, not a bun that keeps its flat side down.
      t.turn += dt * (t.does === 'one' ? 2.4 : 6.5); mesh.quaternion.setFromAxisAngle(tumble[t.id % 3], t.turn)
      trucks[t.to].mouth(b, .35, brink)
      if (t.does === 'flies') {
        trucks[t.from].mouth(a, .5, brink)
        const u = Math.min(1, t.t / secs)
        mesh.position.lerpVectors(a, b, u); mesh.position.y += 4 * high * u * (1 - u)
        // For a moment it hangs on to where it came from.
        if (t.t < .3) { trucks[t.from].mouth(a, .1, brink); fleet.threads.pull(t.id, a, mesh.position, 1.3) }
        if (u >= 1) { this.caught(t, 1); continue }
      } else {
        // High up in the middle between the two, wherever they are by now.
        trucks[0].mouth(a, 0, brink); trucks[1].mouth(this.eye2, 0, brink); a.lerp(this.eye2, .5); a.y += 4.4
        if (t.does === 'meets') {
          const u = Math.min(1, t.t / meet); mesh.position.lerpVectors(t.at, a, 1 - (1 - u) ** 2)
          if (u >= 1) { t.does = 'one'; t.t = 0; if (t.from) mesh.visible = false; else { clod(t.lump, 2_600_000); t.lump.knock(1.1); sound.silence(whole - .05, true); sound.flap(0) } }
        } else if (t.does === 'one') {
          mesh.position.copy(a)
          if (t.t >= whole) { t.does = 'falls'; t.t = 0; mesh.visible = true; clod(t.lump, 1_400_000); t.lump.knock(1.4) }
        } else {
          const u = Math.min(1, t.t / part); mesh.position.lerpVectors(a, b, u); mesh.position.y = a.y + (b.y - a.y) * u * u
          if (u >= 1) { this.caught(t, 1.5); continue }
        }
      }
      t.lump.shape(before.subVectors(mesh.position, before).normalize(), t.does === 'one' ? 1 : 1.15, 1)
    }
  }
  private readonly eye2 = V()
  /** It is in: the load dips and swings, a small crown, a nod of the lorry. */
  private caught(t: Toss, hit: number) {
    const { fleet, visit: { sound }, b } = this, truck = fleet.trucks[t.to]
    this.clear(t)
    truck.load.knock(1.5 * hit); truck.rig.bump(1.3 * hit); truck.mirrors = Math.max(truck.mirrors, .3 * hit)
    const { root } = truck.rig, on = this.speed * .85
    fleet.burst(b, 5 + Math.round(3 * hit), 2.6, 1.5, .17 * hit, -Math.sin(root.rotation.y) * on, -Math.cos(root.rotation.y) * on); fleet.steam.puff(b, .5)
    sound.splat(.55 * hit, t.to ? .35 : -.35)
    this.glad[t.to] = Math.max(this.glad[t.to], .9)
  }

  draw(dt: number) {
    const { fleet, visit: { sound }, eye } = this
    for (const t of this.tosses) t.lump.update(dt)
    // It is over, and something passes in front of the lens: they drive on behind it.
    if (this.over) { this.mid += this.speed * dt; this.put(dt) }
    this.dollop.update(dt)
    for (const w of both) {
      const t = fleet.trucks[w], driver = fleet.drivers?.[w]
      sound.motor(w, 'lorry', .2 + .6 * clamp(this.speed / cruise)); sound.wheel(w, this.fly >= 0 && !this.touched ? 0 : .8 * clamp(this.speed / cruise))
      if (driver) this.watch(w, t, driver, eye)
    }
    this.lens_.step(dt)
    this.shake *= Math.exp(-dt * 7)
  }
  /** He leans out and looks back at his heap; at the road when it gets steep; and after every slap into the lens or over to the other one. */
  private watch(w: Who, t: Truck, driver: Driver, eye: T.Vector3) {
    const { fleet } = this, joking = this.joke?.on === w, shy = !joking && this.shy === w, waves = shy && this.turns, turn = Math.sin(this.time * .55 + w * 1.7)
    driver.joy = this.glad[w] > .3 && this.glad[w] < 9 && !(this.glad[w] > 1.6 && this.fly >= 0 && !this.slapped) ? 1 : this.fly >= 0 && !this.slapped ? .7 : shy ? waves ? .9 : .36 : 0
    // Seen from his grandfather's side the boy leans over to the near window: nobody drives an empty cab.
    driver.out = joking ? 0 : shy ? waves ? .8 : .3 : !w && (this.sided && !(this.slapped && this.fly < 0) || this.flanks || this.time < 2.6) ? -.9 : 1
    driver.raise = this.fly >= 0 && !this.slapped ? .34 : -.20
    if (joking || this.time < 3.4 || this.glad[w] > 0 || waves || shy && turn > -.5) driver.look.copy(eye)
    else if (this.fly >= 0) t.mouth(driver.look, 2)
    else if (turn > -.55 && !shy) t.mouth(driver.look, .8)
    else if (turn > -.85 || shy) fleet.trucks[1 - w].spot(0, 3.2, -3, driver.look)
    else t.spot(0, 2.6, -30, driver.look)
  }
  lens(out: View) {
    const { fleet, at, eye } = this, { route } = fleet
    let x = 0, z = 0, y = 0, yaw = 0
    for (const k of [-6, -3, 0, 3, 6]) { route.at(this.mid + k, 0, at, false); x += at.x; y += at.y; z += at.z; yaw += at.yaw }
    route.at(this.mid, 0, at, false); at.y = y / 5; at.yaw = yaw / 5
    this.lens_.place(at, this.visit.ctx.ground, out)
    out.eye.y += .04 * this.shake * Math.sin(this.time * 46)
    eye.copy(out.eye)
  }
  leave() { this.hush(); return this.visit.litres.now() }
  skip() {
    const { fleet } = this
    this.mid = last; this.lead = 0; this.speed = 0; this.fly = -1; this.joke = undefined
    for (const w of both) fleet.reset(fleet.trucks[w])
    this.put(0); this.hush()
    return this.visit.litres.now()
  }
  private hush() { this.over = false; this.offer = this.shy = undefined; for (const t of this.tosses) this.clear(t); this.dollop.mesh.visible = false; this.lens_glided = this.told = this.sided = this.flanks = this.turns = false; this.invites = -1; this.due = -1; for (const w of both) { this.visit.sound.motor(w, 'lorry', 0); this.visit.sound.wheel(w, 0); this.glad[w] = 0; const t = this.fleet.trucks[w]; t.lift = 0; t.rig.float(0) } }
  dispose() { for (const l of [this.dollop, ...this.tosses.map(t => t.lump)]) { l.mesh.removeFromParent(); l.dispose() } }
}
const up = new T.Vector3(0, 1, 0)
