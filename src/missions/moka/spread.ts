import * as T from 'three'
import { Fleet } from './fleet'
import { hitch, plot, tipAt, type Field } from './field'
import type { Growth } from './growth'
import { kickTimes, type Kicked, type Landed } from './spread-fan'
import { places, type Goal } from './targets'
import { spread, type Balance } from './litres'
import { both, type Beat, type Hands, type View, type Visit } from './stage'

// Beat 6. The field is grey after the winter. The tractor rolls along three lanes; Jói afi's key drives it on. Aron Máni has the
// great lever: held, the fan behind them goes up and wide. And every press, whoever's it is, kicks one whole lump out of the wagon.
// Two seconds after it has come down the grass shoots up. In every lane one thing answers, and the last dollop has a nose waiting.
// Where the blue key was held and where a red lump fell is kept in the field; nobody sees it before the flowers open in beat 7.

const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const soft = (u: number) => { const v = clamp(u); return v * v * (3 - 2 * v) }
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * -Math.expm1(-rate * dt)
/** Metres a second with the key down, and without: it never stops. While something funny has the picture; while it waits for his press; and round the bends, where one looks back. */
const pace = { held: 6.2, free: 4.4, look: 1.6, creep: .6, bend: 4.6 } as const
/** Metres before a thing where the tractor begins to creep, and seconds it waits there for a press before it throws by itself. */
const gate = 1.5, waits = 2.5
/** Every lane is bigger than the one before: how many are thrown, and how high. */
const grows = [1, 1.25, 1.6] as const
/** Seconds without a kick after which the game kicks, so that there are red beds in every field. */
const byItself = 4.5
/** The middles of the three lanes. Each is as wide as the fan at its widest. */
export const lanes = [22 / 3, 22, 110 / 3] as const
const between = 22 / 3
/** One lump: its millilitres, seconds until the next one can go, and metres round it that bloom red. */
/** Seconds until the line at the beginning has been said. */
const spoken = 4.4
const lumpHas = 240_000, again = .8, bed = 3.0
/** The first still picture lasts so long, unless somebody cannot wait; then the beaters flick, and so long after that it goes. */
const still = 1.8, flicks = 1.1
/** Seconds the lens needs to a thing: only then is it asked who throws at it. */
const there = .8
/** The window that was rubbed clear is shut again: seconds that Siggi is looked at afterwards, and after which the car is left in any case. */
const after = 2.3, enough = 13

/** The way of the tractor: a list of points half a metre apart, in metres from its beginning. */
export function drawWay() {
  const at: number[] = [], add = (x: number, z: number) => at.push(x, z)
  const line = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / .5)); for (let i = 0; i < n; i++) add(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n) }
  const bend = (x: number, z: number, r: number, from: number, to: number) => { const n = Math.round(Math.abs(to - from) * r / .5); for (let i = 0; i < n; i++) { const a = from + (to - from) * i / n; add(x + r * Math.cos(a), z + r * Math.sin(a)) } }
  const w = plot.x0 - 1, e = plot.x1 + 1, [a, b, c] = lanes
  // From the tip place it comes in through the gate and turns west.
  line(tipAt.x, tipAt.z - 1, tipAt.x, a - 7)
  bend(tipAt.x - 7, a - 7, 7, 0, Math.PI / 2)
  line(tipAt.x - 7, a, w, a); bend(w, (a + b) / 2, between, -Math.PI / 2, -Math.PI * 1.5)
  line(w, b, e, b); bend(e, (b + c) / 2, between, -Math.PI / 2, Math.PI / 2)
  line(e, c, plot.x0 + 1, c); add(plot.x0 + 1, c)
  return Float64Array.from(at)
}
export class Way {
  private readonly p = drawWay()
  private readonly s: Float64Array
  readonly long: number
  constructor() {
    const n = this.p.length / 2; this.s = new Float64Array(n)
    for (let i = 1; i < n; i++) this.s[i] = this.s[i - 1] + Math.hypot(this.p[i * 2] - this.p[i * 2 - 2], this.p[i * 2 + 1] - this.p[i * 2 - 1])
    this.long = this.s[n - 1]
  }
  at(s: number, out: { x: number, z: number }) {
    const { p } = this, n = this.s.length
    let a = 0, b = n - 1
    while (b - a > 1) { const m = (a + b) >> 1; if (this.s[m] <= s) a = m; else b = m }
    const u = (s - this.s[a]) / Math.max(1e-6, this.s[b] - this.s[a])
    out.x = p[a * 2] + (p[b * 2] - p[a * 2]) * u; out.z = p[a * 2 + 1] + (p[b * 2 + 1] - p[a * 2 + 1]) * u
  }
  /** The metre at which it comes past x in this lane. */
  past(x: number, z: number) { let best = 0, d = Infinity; for (let i = 0; i < this.s.length; i++) { const e = (this.p[i * 2] - x) ** 2 + (this.p[i * 2 + 1] - z) ** 2; if (e < d) { d = e; best = this.s[i] } } return best }
}

/** Both lorries stand empty where they tipped, also when nobody played the tipping. */
export function lorries({ fleet, field }: Visit) {
  if (!(fleet instanceof Fleet)) return
  for (const w of both) { const { x, z, yaw } = field.dock(w), t = fleet.trucks[w]; fleet.reset(t); fleet.toDock(w, x, z, yaw) }
}

/** What stands in the field for whoever begins with the last picture: as if the game had held both keys. */
export function drawnByTheGame(growth: Growth, way: Way) {
  const p = { x: 0, z: 0 }, q = { x: 0, z: 0 }
  let side = 1
  for (let s = 14; s < way.long - 4; s++) {
    way.at(s, p); way.at(s + .5, q)
    const u = (s - 14) % 38
    if (u < 31) growth.splash(p.x, p.z, 4.2, 0, 1)
    if (u === 12 || u === 30) { growth.splash(p.x + (q.z - p.z) * 12.4 * side, p.z - (q.x - p.x) * 12.4 * side, bed, 0, 2); side = -side }
  }
}

/** One joke of the field: how far the tractor is when it is hit, how many metres before that the lens goes there, and how long it stays afterwards. */
interface Joke { readonly goal: Goal, readonly at: number, readonly from: number, readonly hold: number }

export class Spread implements Beat {
  private visit!: Visit
  private field!: Field
  readonly way = new Way()
  /** Metres of the way the tractor has behind it. */
  s = 0
  private speed = 0
  private t = 0
  /** Second at which the beaters flick, and the tractor starts a little later; or -1. */
  private flick = -1
  private popped = 0
  /** Seconds since the tractor stood still at the end, or -1. */
  end = -1
  private ended = 0
  /** 0 a narrow fan, 1 wide and high. */
  private wide = 0
  private pulse = 0
  private throws = 0
  private lever = false
  /** He draws his colour: with the lever, and whoever plays alone also with taps. */
  private paints = false
  private jokes: readonly Joke[] = []
  joke = 0
  /** Seconds in the joke that has the picture, or -1. */
  look = -1
  private thrown = false
  /** He has pressed for what this moment waits for; and how long it has waited. */
  private asks = false
  private waited = 0
  /** The rubbed window: 0 not clear yet, 1 it waits for one more dollop, 2 that is on its way. */
  private lid: 0 | 1 | 2 = 0
  /** Seconds since the last kick. */
  private idle = 0
  /** How big the fan of this lane is, and the metre at which it threw last. */
  private strong = 1
  private threw = 0
  /** The two bends: from and to which metre, where they are, which way the field lies, and the lane that is just done. */
  private readonly bends: readonly { from: number, to: number, x: number, into: 1 | -1, z: number }[]
  private hitAt = 0
  /** How long a press of the red key is still remembered, and until the next lump can go. */
  private asked = 0
  private rest = 0
  private side = 1
  /** Lumps that went up so far. */
  kicked = 0
  private readonly p = { x: 0, z: 0 }
  private readonly q = { x: 0, z: 0 }
  private readonly hole = { x: 0, z: 0 }
  private readonly from = new T.Vector3()
  private readonly to = new T.Vector3()
  private readonly eye = new T.Vector3()
  private readonly aim = new T.Vector3()
  private readonly there = new T.Vector3()
  private dx = 0
  private dz = 1
  private fresh = true
  private grew = 0
  private heard = -1
  constructor() {
    const { way } = this, [a, b, c] = lanes
    const w = plot.x0 - 1, e = plot.x1 + 1
    this.bends = [{ from: way.past(w, a) - 5, to: way.past(w, b) + 2, x: w, into: 1, z: a }, { from: way.past(e, b) - 5, to: way.past(e, c) + 2, x: e, into: -1, z: b }]
    this.list(false)
  }
  /** What answers in which lane. The wagon is five metres behind, and what it throws another three. */
  private list(turned: boolean) {
    const { way } = this, [a, b, c] = lanes, stone: Joke = { goal: 0, at: way.past(places.stone.x, turned ? b : a) + 9.6, from: 7, hold: 4.3 }, car: Joke = { goal: 1, at: way.past(places.car.x, turned ? a : b) + 8.2, from: 12, hold: enough }
    this.jokes = [...turned ? [car, stone] : [stone, car], { goal: 2, at: way.past(places.neighbour.x, c) + 2.5, from: 10, hold: 99 }]
  }
  ready(visit: Visit) { const f = this.field = visit.field as Field, turned = visit.turn % 2 === 1; f.know(visit.litres); f.targets.arrange(turned, visit.ctx.ground); this.list(turned) }
  enter(visit: Visit, _litresIn: Balance) {
    this.visit = visit; const f = this.field = visit.field as Field
    this.t = this.speed = this.wide = this.pulse = this.throws = this.joke = this.grew = this.popped = this.ended = this.asked = this.rest = this.kicked = this.waited = this.idle = this.lid = 0; this.strong = 1
    this.end = this.look = this.flick = this.heard = -1; this.side = 1; this.fresh = true; this.thrown = this.lever = this.asks = false
    this.s = this.threw = hitch.bar + hitch.pin + 1; this.along = -1; this.high = 0
    f.grown(false); f.know(visit.litres); f.board(true, true); f.flock.hide(); lorries(visit)
    f.whirl = 0; f.pull = 0
    Object.assign(f.ride, { bounce: 0, up: false, leans: true, aronLooks: undefined, joiLooks: undefined })
    this.place()
  }
  private place() {
    const { way, s, p, q, field } = this
    way.at(s, p); way.at(Math.min(way.long, s + .6), q)
    let dx = q.x - p.x, dz = q.z - p.z
    if (Math.hypot(dx, dz) < .05) { way.at(s - .6, q); dx = p.x - q.x; dz = p.z - q.z }
    const n = Math.hypot(dx, dz); dx /= n; dz /= n
    this.dx = dx; this.dz = dz
    way.at(Math.max(0, s - hitch.pin - hitch.bar), q)
    field.park(p.x, p.z, dx, dz, q.x, q.z)
  }

  step(dt: number, hands: Hands): 'playing' | 'complete' {
    const { visit, field, way, jokes } = this, { sound, litres, kit } = visit, was = this.t
    this.t += dt
    if (was < .35 && this.t >= .35) kit.say('mk-8')
    sound.motor(1, 'massey', this.end < 0 ? .2 + .8 * clamp(this.speed / pace.held) : .15)
    sound.wheel(1, .45 * clamp(this.speed / pace.held))
    // One plays: his key does both.
    const lever = this.lever = hands[0].held, foot = visit.alone ? hands[0] : hands[1]
    this.paints = lever || visit.alone && hands[0].works
    if (this.flick < 0) { if (this.t > still || this.t > .6 && both.some(w => (hands[w].pressed || this.t > 1.2 && hands[w].held) && !hands[w].assisted)) this.flick = this.t; return 'playing' }
    // A flick of the beaters, three dollops pop up, silence. Then it goes.
    const go = this.t - this.flick
    if (go < flicks) {
      field.whirl = go < .35 ? 1 : 0
      if (!this.popped) { this.popped = 1; const m = field.mouth(this.from); for (let k = 0; k < 3; k++) field.fan.throw(m, m.x + (k - 1) * .7, field.inlet(this.to).y + .1, m.z + 1.2, m.y + 1.5 + .4 * k, .28, 0, -3, k * .09); sound.kick() }
      if (go >= .6 && this.popped < 2) { this.popped = 2; sound.silence(.45) }
      field.fan.step(dt, this.land)
      return 'playing'
    }
    const throwing = this.end < 0, real = both.some(w => hands[w].pressed && !hands[w].assisted)
    // It holds its breath while it stands beside something and waits for him.
    const hush = this.look >= 0 && !this.thrown && this.waited > 0
    this.strong = ease(this.strong, grows[field.tractor.root.position.z < (lanes[0] + lanes[1]) / 2 ? 0 : field.tractor.root.position.z < (lanes[1] + lanes[2]) / 2 ? 1 : 2], 1.5, dt)
    this.wide = ease(this.wide, lever && throwing ? 1 : 0, lever ? 3.4 : 2.2, dt)
    field.pull = ease(field.pull, lever && throwing ? 1 : 0, 9, dt)
    field.whirl = ease(field.whirl, hush ? .10 : throwing ? (.5 + .5 * this.wide) * (.6 + .4 * this.strong) : this.ended === 3 ? .6 : 0, 5, dt)
    // ---- the joke of this lane
    const joke = this.joke < jokes.length ? jokes[this.joke] : undefined
    if (joke && this.look < 0 && this.s > joke.at - joke.from) { this.look = this.waited = this.lid = 0; this.thrown = this.asks = false; if (joke.goal === 1) { field.targets.polished.proud = 0; this.jump() } }
    // What he presses for here kicks no lump.
    let used = false
    if (this.look >= 0 && joke) {
      this.look += dt
      if (!this.thrown) {
        used = true; this.asks ||= real
        if (this.s >= joke.at - gate) this.waited += dt
        // His press throws, as soon as one sees what at. After a while it goes by itself.
        if (this.asks && this.look > 1 || this.waited > waits) { this.thrown = true; this.hitAt = this.look; if (joke.goal === 2) { field.targets.neighbour.open = 0; sound.umbrella() } else this.hitThing(joke.goal) }
      } else if (joke.goal === 2 && throwing) { used = true; if (real) this.pelt() }
      else if (joke.goal === 1) {
        // He has rubbed himself a window and is proud of it. One more, and it is shut again.
        const { polished } = field.targets
        if (!this.lid && polished.clear) { this.lid = 1; this.waited = 0; this.asks = false }
        if (this.lid) used = true
        if (this.lid === 1) { this.waited += dt; if (real || this.waited > waits) { this.lid = 2; this.shutIt() } }
      }
      if (this.thrown && (this.look > this.hitAt + joke.hold || joke.goal === 1 && field.targets.polished.shut > after)) { this.look = -1; this.joke++; if (joke.goal === 1) this.jump() }
    }
    // ---- the tractor: it always rolls, and the key drives it on
    const left = way.long - this.s, shown = this.look >= 0 && joke
    // Up to the thing it hurries by itself, and once it is hit there is time to look.
    const drives = foot.held ? pace.held : pace.free, bends = this.bends.some(b => this.s > b.from && this.s < b.to)
    const want = Math.min(!shown ? bends ? Math.min(pace.bend, drives) : drives : !this.thrown ? Math.min(drives, Math.sqrt(pace.creep ** 2 + 6 * Math.max(0, joke.at - gate - this.s))) : joke.goal < 2 || this.look < this.hitAt + 3 ? pace.look : drives, Math.sqrt(Math.max(0, 2 * 2.4 * left)) + .05)
    this.speed = ease(this.speed, want, want < this.speed ? 3.2 : 2.2, dt)
    if (throwing) { this.s = Math.min(way.long, this.s + this.speed * dt); if (left < .06) { this.end = 0; this.speed = 0 } } else this.end += dt
    // ---- every press kicks one lump out of the wagon
    // The boy kicks as well as his grandfather: a tap of his is a lump, and what he holds is still the lever.
    this.rest -= dt; this.idle += dt; this.asked = (foot.pressed || real) && !used ? .9 : this.asked - dt
    if (throwing && left > 9 && this.rest <= 0 && (this.asked > 0 || this.idle > byItself && this.look < 0)) {
      // Never so much that nothing is left for the lanes to come, however often he kicks.
      const ml = Math.floor(Math.min(lumpHas, litres.of('wagon') * .022))
      if (field.kicks.kick(ml, this.side, this.big)) { litres.move('wagon', 'air', ml); this.asked = this.idle = 0; this.rest = again; this.side = -this.side; this.kicked++; field.kick(); sound.kick() }
    }
    // ---- the neighbour strolls in while nobody looks
    const { neighbour } = field.targets
    if (neighbour.walked < 0 && this.s > way.past(plot.x1 - 20, lanes[1])) neighbour.walked = 0
    // ---- three throws a second
    if (this.end < 0) { if (!hush) this.pulse += dt * 3; if (this.pulse >= 1) { this.pulse -= 1; this.throwOne() } } else this.last(real)
    field.fan.step(dt, this.land)
    this.place()
    field.inlet(this.there); this.there.y += .5
    field.kicks.step(dt, this.there, this.whereto, this.hangs, this.bump)
    sound.throwing(this.end < 0 && !hush ? (.35 + .65 * this.wide) * clamp(.16 + .525 * this.strong) : 0)
    this.rubs()
    if (this.look < 0) { this.grew += field.growth.heard(); if (this.grew > 1.6) { this.grew = 0; sound.grow(field.growth.share) } } else field.growth.heard()
    return neighbour.nosed > 5 || this.end > 22 ? 'complete' : 'playing'
  }
  /** The car is on the far side of the lane: there and back the picture jumps, instead of flying through the wagon. */
  private jump() { this.fresh = true; this.visit.kit.cuts.here() }
  /** Cloth on glass, and the second storey of the cake: what is heard a while after the blow. */
  private rubs() {
    const { stone, polished } = this.field.targets, { sound } = this.visit, joke = this.jokes[this.joke], t = this.look < 0 || !joke ? -1 : joke.goal === 0 ? stone.since : joke.goal === 1 ? polished.since : -1, was = this.heard, at = (s: number) => was < s && t >= s
    if (joke?.goal === 0 && at(.62)) sound.splat(1, 0)
    if (joke?.goal === 1 && (at(2.0) || at(2.8))) sound.polish(0)
    this.heard = t
  }
  sign() {
    if (this.end >= 0) return this.ended === 2 ? 'throw' as const : 'none' as const
    // It is asked for when one sees what at, and not over the wall of the wagon.
    if (this.look >= 0) return !this.thrown ? this.look > there ? 'throw' as const : 'none' as const : this.lid === 1 ? 'throw' as const : this.lid === 2 ? 'none' as const : undefined
    // A tap is a lump, and that is said to both: when it goes and the line at the beginning is over. Before that a tap kicks nothing, and nobody looks at a sign.
    return this.flick < 0 || this.t < spoken ? 'none' as const : 'kick' as const
  }
  /** Of what is in the wagon as much as the way it has gone since the last throw is of the way that is left: never nothing, and nothing over at the end. */
  private share() { const u = clamp((this.s - this.threw) / Math.max(.5, this.way.long - this.threw)); this.threw = this.s; return Math.ceil(this.visit.litres.of('wagon') * u) }
  private throwOne() {
    const { field, visit: { litres, ctx }, wide, from, to, hole, dx, dz, strong } = this, { fan, growth, targets } = field, w = field.wagon.root.position
    field.mouth(from)
    // Behind the wagon and to both sides of it.
    this.way.at(Math.max(0, this.s - hitch.pin - hitch.bar - 1), this.q); this.way.at(Math.max(0, this.s - hitch.pin - hitch.bar + .2), this.p)
    let bx = this.q.x - this.p.x, bz = this.q.z - this.p.z
    const n = Math.hypot(bx, bz) || 1; bx = n > .1 ? bx / n : -dx; bz = n > .1 ? bz / n : -dz
    const half = (3.2 + 4.3 * wide) * strong ** .4, top = (3.4 + 4.6 * wide) * strong ** .8, many = Math.round((16 + 15 * wide) * strong), ml = litres.move('wagon', 'air', this.share()), own = Math.floor(ml / many)
    const turn = this.throws++ % 2 ? 1 : -1
    let rest = ml
    for (let k = 0; k < many; k++) {
      // One arch from side to side, highest in its middle, thrown as one.
      const u = clamp((k + .5) / many * 2 - 1 + 2 * (Math.random() - .5) / many, -1, 1) * turn, side = u * half * (.96 + .08 * Math.random()), back = 2.6 + (3.6 + 1.6 * wide) * (1 - u * u) + .9 * Math.random()
      let x = w.x + bx * (2.2 + back) - bz * side, z = w.z + bz * (2.2 + back) + bx * side
      if (growth.bare(x, z, 1.6, hole) && Math.random() < .5) { x = hole.x; z = hole.z }
      if (!growth.on(x, z) || targets.near(x, z) || Math.hypot(x - this.now.eye.x, z - this.now.eye.z) < 3.4) continue
      growth.claim(x, z, 1)
      // They leave from the whole width of the beaters, not from one hole, and never quite together.
      const off = (Math.random() - .5) * 1.7, leaves = to.set(from.x - bz * off, from.y + .35 * Math.random(), from.z + bx * off)
      const flies = fan.throw(leaves, x, ctx.ground(x, z), z, from.y + (top - 1.7) * (.62 + .38 * (1 - u * u)) * (.94 + .10 * Math.random()), .40 + .42 * Math.random() ** 2, own, this.paints && Math.abs(side) < 4.4 ? -2 : -1, .08 * Math.random())
      if (flies) rest -= own
    }
    // What found no place is still in the wagon.
    if (rest) litres.move('air', 'wagon', rest)
    for (let k = 0; k < 5 + 5 * wide; k++) { const u = Math.random() * 2 - 1; fan.stalk(from, w.x + bx * (4 + 4 * Math.random()) - bz * u * half, w.z + bz * (4 + 4 * Math.random()) + bx * u * half, from.y + (top - 1.4) * (.7 + .5 * Math.random())) }
    field.load.knock(.2)
    // Whoever is under the umbrella gets his share of it.
    const { neighbour } = targets
    if (neighbour.open >= .15 && neighbour.peeks < 0) for (let k = 0; k < 3; k++) { neighbour.aim(this.throws * 3 + k, to); fan.throw(from, to.x, to.y, to.z, from.y + 5, .30, 0, 2, .10 * k) }
  }
  /** One press more onto the umbrella. */
  private pelt() {
    const { field, from, to } = this, { neighbour } = field.targets
    field.mouth(from); field.kick(); this.visit.sound.kick()
    for (let k = 0; k < 4; k++) { neighbour.aim(this.throws++ * 3 + k, to); field.fan.throw(from, to.x, to.y, to.z, from.y + 5.6, .52, 0, 2, .05 * k) }
  }
  /** The whole throw goes to one thing. */
  private hitThing(goal: 0 | 1 | 2 | 3) {
    const { field, from, to } = this, thing = field.targets.all[goal], many = goal ? 14 : 7
    field.mouth(from)
    this.visit.sound.silence(goal ? .5 : .3)
    for (let k = 0; k < many; k++) { thing.aim(k, to); field.fan.throw(from, to.x, to.y, to.z, from.y + 4.2, goal ? .54 : .46, 0, goal, k ? .03 * k : 0) }
  }
  /** One great dollop, high over his cap, onto the window he has just rubbed clear. */
  private shutIt() {
    const { field, from, to } = this, { polished } = field.targets
    field.mouth(from); polished.pane(to); field.kick(); this.visit.sound.kick()
    field.fan.throw(from, to.x, to.y, to.z, from.y + 3.6, .86, 0, 1)
  }
  private readonly land = (at: Landed) => {
    const { field, visit: { litres, sound } } = this, { targets, growth } = field
    if (at.ml) litres.move('air', 'field', at.ml)
    if (at.goal < 0) { if (at.goal > -3) growth.splash(at.x, at.z, .62 + at.size * 1.5, undefined, at.goal === -2 ? 1 : 0); return }
    if (at.goal === 3) { targets.neighbour.nosed = 0; sound.flap(0); return }
    if (at.goal === 2) { targets.neighbour.drum(); sound.pat(0, .8); return }
    const thing = targets.all[at.goal]
    if (at.goal === 1 && this.lid === 2 && targets.polished.shut < 0) { targets.polished.slam(); sound.silence(.3); sound.splat(1.6, 0); this.cheer(2.4); for (let k = 0; k < 3; k++) field.steam.puff(this.to.set(at.x + (k - 1) * .3, at.y + .3, at.z), .6) }
    if (thing.since < 0) { thing.hit(); if (at.goal) sound.flap(0); sound.splat(at.goal ? 2 : 1.5, 0); this.cheer(2.4); for (let k = 0; k < 4; k++) field.steam.puff(this.to.set(at.x + (k - 1.5) * .4, at.y + .3, at.z), .7) }
  }
  // ---------- the lump ----------
  /** In the last lane they are a third larger, and so is what grows out of them. */
  private get big() { return this.field.tractor.root.position.z > (lanes[1] + lanes[2]) / 2 ? 4 / 3 : 1 }
  private get bed() { return this.big > 1 ? bed * 1.5 : bed }
  /** Out beside the lane, now on this side, now on that, and never onto something that stands there. */
  private readonly whereto = (side: number, out: T.Vector3) => {
    const { field, dx, dz } = this, w = field.wagon.root.position, s = dx > 0 ? -1 : 1
    for (const [a, back] of [[side, 4.5], [-side, 4.5], [side, 9], [-side, 9], [side, 13], [-side, 15], [side, 19], [-side, 24]] as const) {
      out.x = clamp(w.x - dx * back + dz * s * a * 6.4, plot.x0 + 1, plot.x1 + 2); out.z = clamp(w.z - dz * back - dx * s * a * 6.4, plot.z0 + 1, plot.z1 - 1)
      if (field.growth.on(out.x, out.z) && !field.targets.near(out.x, out.z, 1.6)) break
    }
    out.y = this.visit.ctx.ground(out.x, out.z)
    field.growth.claim(out.x, out.z, this.bed)
    return out
  }
  private readonly hangs = () => { this.visit.sound.silence(kickTimes.hang + .1) }
  private readonly bump = ({ x, y, z, ml, size }: Kicked) => {
    const { field, visit: { litres, sound, ctx }, to } = this
    litres.move('air', 'field', ml)
    field.growth.splash(x, z, size > 1 ? bed * 1.5 : bed, undefined, 2)
    field.fan.lay(x, z, 3.7 * size); field.splats.crown(to.set(x, y, z), 2.2 * size, ctx.ground)
    for (let k = 0; k < 3; k++) field.steam.puff(to.set(x + k - 1, y + .5, z), 1)
    sound.splat(1.2, clamp((this.now.eye.x - x) / 12, -1, 1)); this.cheer(1.1)
  }
  private cheer(seconds: number) { const { aron, joi } = this.field; aron.joy = Math.max(aron.joy, seconds); joi.joy = Math.max(joi.joy, seconds) }
  /** The fan dies, the wagon shakes itself, he puts his umbrella aside. Silence. One more. */
  private last(real: boolean) {
    const { field, visit: { litres, sound, kit }, from, to, end } = this, { neighbour } = field.targets
    if (end >= .9 && !this.ended) { this.ended = 1; litres.all('wagon', 'field'); field.wagon.shake(); sound.shake(); field.growth.wave(field.wagon.root.position.x, field.wagon.root.position.z, 9, 18) }
    if (end >= 2.8 && this.ended === 1) { this.ended = 2; neighbour.peeks = 0; this.asks = false }
    if (this.ended === 2) this.asks ||= real
    // His press sends the last one up. After a while it goes by itself.
    if (this.ended === 2 && (this.asks && end >= 3.7 || end >= 6)) {
      this.ended = 3; sound.silence(1.5); neighbour.nose(to); field.mouth(from)
      // High up and straight down onto the tip of his nose.
      field.fan.throw(from, to.x, to.y, to.z, from.y + 5.2, .17, 0, 3)
    }
    if (neighbour.nosed > .75 && this.ended === 3) { this.ended = 4; litres.all('air', 'field'); kit.say('mk-6') }
    // Two seconds after it has landed something comes up, as everywhere in this field.
    if (neighbour.nosed > 2.1 && this.ended === 4) { this.ended = 5; neighbour.bloomed = 0; sound.pling(0); this.cheer(4) }
  }
  draw(_dt: number) {
    const { field } = this, { ride, targets } = field, joke = this.jokes[this.joke], up = field.kicks.up
    field.load.push(-this.dz * this.speed * .1, 0, 0)
    ride.bounce = this.look < 0 && this.end < 0 ? .5 * Math.max(0, Math.sin(this.t * 6.2)) * this.wide : 0
    ride.aronLooks = ride.joiLooks = undefined
    if (up && this.end < 0) ride.aronLooks = ride.joiLooks = up
    else if (this.end >= 0) ride.aronLooks = ride.joiLooks = this.heads.set(targets.neighbour.x, targets.neighbour.y + 1.7, targets.neighbour.z)
    else if (this.look > 0 && joke) { const thing = targets.all[joke.goal]; ride.aronLooks = ride.joiLooks = this.heads.set(thing.x, thing.y + 1.2, thing.z) }
    this.fly(_dt)
  }
  private readonly heads = new T.Vector3()
  // ---------- the lens ----------
  /** Where the lens runs: metres ahead of the tractor, beside it, over the ground of the wagon; and what it looks at: metres behind the tractor, up. */
  readonly stand = { ahead: 2.2, side: 3.6, high: 2.8, back: 4.2, look: 2.0, fov: 48 }
  private readonly now: View = { eye: new T.Vector3(), aim: new T.Vector3(), fov: 50 }
  private readonly goal: View = { eye: new T.Vector3(), aim: new T.Vector3(), fov: 50 }
  private along = -1
  private high = 0
  private fly(dt: number) {
    const { field, goal, now, stand } = this, { targets } = field, w = field.wagon.root.position, t = field.tractor.root.position, joke = this.jokes[this.joke], k = (r: number) => this.fresh ? 1 : -Math.expm1(-r * dt)
    this.along += ((Math.abs(this.dx) > .3 ? Math.sign(this.dx) : this.along) - this.along) * k(1.1)
    this.high += (+!!field.kicks.up - this.high) * k(4)
    // It runs ahead of them on the sunny side and looks back: two faces, over them the brown arch, and under it the green that comes.
    const start = soft((this.s - 7) / 13), along = this.along, turn = 1 - Math.min(1, Math.abs(along) * 1.2)
    goal.eye.set(t.x + along * (stand.ahead + .8 * this.high), t.y + stand.high + 2.6 * turn, t.z - stand.side - 8.5 * turn - .8 * this.high)
    goal.aim.set(t.x - along * stand.back, t.y + stand.look + .7 * this.wide + .8 * this.high, t.z + .3)
    goal.fov = stand.fov + 4 * this.high
    // The first still: close behind the full wagon, the boy up on it and the red bonnet before him, and over them the whole grey field.
    if (start < 1) { const up = soft((this.t - .2) / 2.6); goal.eye.lerp(this.eye.set(tipAt.x + 1.0 + 1.2 * up, w.y + 5.6 + 4.6 * up, tipAt.z - 7.2 - 2.0 * up), 1 - start); goal.aim.lerp(this.aim.set(tipAt.x - .6 - 8.4 * up, w.y + 2.4 - .8 * up, tipAt.z + 6 + 7 * up), 1 - start); goal.fov += 5 * up * (1 - start) }
    // Over a bend it rises and looks back down the lane that is just done, with the two coming round below.
    const bend = this.bends.find(b => this.s > b.from && this.s < b.to)
    if (bend) { const g = this.visit.ctx.ground(bend.x, bend.z); goal.eye.set(bend.x - bend.into * 9, g + 10.5, bend.z - 13); goal.aim.set(bend.x + bend.into * 10, g + .6, bend.z + 6); goal.fov = 56 }
    let rate = bend ? 2.2 : 3.2, runs = bend ? 0 : this.speed
    if (this.look >= 0 && joke) {
      const g = targets.all[joke.goal]
      // The car and its owner before anything has happened, close, and the wagon goes by behind the lens; the stone when the wagon has just gone past.
      if (joke.goal === 1) { const near = soft((g.since - 1.7) / 1.4); goal.eye.set(g.x - 1.7 + .3 * near, g.y + 1.55, g.z - 4.5 + .2 * near); goal.aim.set(g.x + .15 - .55 * near, g.y + 1.0 + .25 * near, g.z - .8); goal.fov = 50 - 9 * near }
      else if (joke.goal === 0) { goal.eye.set(g.x + 2.0, g.y + 2.2, g.z - 5.4); goal.aim.set(g.x, g.y + 1.15, g.z); goal.fov = 38 }
      else if (targets.neighbour.peeks < .5) { goal.eye.set(g.x + 2.9, g.y + 1.75, g.z - 4.7); goal.aim.set(g.x - 1.7, g.y + 1.8, g.z + 1.6); goal.fov = 42 }
      else { goal.eye.set(g.x - .30, g.y + 1.70, g.z - 2.6); goal.aim.set(g.x - .13, g.y + 1.66, g.z); goal.fov = 25 }
      rate = joke.goal === 2 && targets.neighbour.peeks >= .5 ? 2.4 : 3.6; runs = 0
    }
    else if (!bend && start >= 1 && Math.abs(this.dx) > .6 && (now.eye.z - w.z) > -1.8) {
      // It is still on the dark side after a joke: round the back of the wagon, over to the sunny side.
      goal.eye.set(w.x - along * 5.6, w.y + 2.2, w.z - 4.2); rate = 4.2
    }
    // Beside something that runs it runs along, and does not trail behind.
    if (!this.fresh) { goal.eye.x += this.dx * runs / rate; goal.eye.z += this.dz * runs / rate; goal.aim.x += this.dx * runs / (rate * 1.15); goal.aim.z += this.dz * runs / (rate * 1.15) }
    now.eye.lerp(goal.eye, k(rate)); now.aim.lerp(goal.aim, k(rate * 1.15)); now.fov += (goal.fov - now.fov) * k(rate)
    if (start >= 1) { this.beside(t, field.tractor.root.rotation.y, 2.4, 2.7); this.beside(w, field.wagon.root.rotation.y, 3.3, 3.0) }
    const low = this.visit.ctx.ground(now.eye.x, now.eye.z) + .7; if (now.eye.y < low) now.eye.y = low
    this.fresh = false
    field.eye.copy(now.eye)
  }
  /** Round the machines, never through them: this one is so long to each side of its middle. */
  private beside(at: T.Vector3, yaw: number, half: number, wide: number) {
    const { eye } = this.now, fx = -Math.sin(yaw), fz = -Math.cos(yaw), x = eye.x - at.x, z = eye.z - at.z, a = x * fx + z * fz, b = x * -fz + z * fx, need = wide * soft((half + 2.2 - Math.abs(a)) / 1.6)
    if (Math.abs(b) >= need || eye.y > at.y + 5) return
    // Out on the side where it is, and from the middle on the sunny one.
    const more = (Math.abs(b) > .5 ? Math.sign(b) : fx < 0 ? 1 : -1) * need - b
    eye.x += -fz * more; eye.z += fx * more
  }
  lens(out: View) { if (this.fresh) this.fly(0); out.eye.copy(this.now.eye); out.aim.copy(this.now.aim); out.fov = this.now.fov }
  leave(): Balance { const { field, visit: { litres, sound } } = this; field.whirl = 0; field.kicks.clear(); sound.throwing(0); sound.motor(1, 'massey', 0); sound.wheel(1, 0); if (this.end >= 0) { litres.all('wagon', 'field'); litres.all('air', 'field') } return litres.now() }
  skip(): Balance {
    const { field, visit: { litres }, way } = this
    this.s = way.long; this.end = 20; this.ended = 5; this.joke = 2; this.look = 9; this.place(); field.grown(true); field.board(true); drawnByTheGame(field.growth, way)
    litres.all('wagon', 'air'); litres.all('air', 'field'); field.know(litres)
    return litres.now()
  }
}
