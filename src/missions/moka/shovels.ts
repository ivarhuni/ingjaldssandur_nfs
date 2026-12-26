import * as T from 'three'
import { Glide, V, Work, between, up, view, wallFrom, wield, type Hold } from './work'
import type { House } from './house'
import { ceiling, clamp, dice, floor, hatch, into, lump, mix, muck, settle, soft } from './layout'
import type { Lump } from './mousse'
import { both, type Beat, type Hand, type Hands, type View, type Visit, type Who } from './stage'
import type { Balance } from './litres'

// Beat 1. Two shovels, a floor of a whole winter, and a white hatch with a very large lorry behind it.
// Hold: the blade goes under, the slab hangs on by threads, lets go with a schlupp and lies there wobbling;
// it grows as long as he holds. Let go: it flies out through the hatch, there is a breath of silence, SPLAT.
// Too short, and it slaps on the wall beside the hatch, slides down and drops into the bed all the same.
// Both together, and the two become one giant in the air.

const playing = view(-1.95, 2.0, 4.75, -2.22, .92, 10.5, 47), boot = view(-2.05, 1.04, 3.72, -2.05, .95, 7.9, 33)
/** They look at whoever plays, up to the ankles in it. The boy's boots are pulled and come out of it, then those of Jói Afi: seconds, and how much later his. */
const step1 = { pull: .5, out: 1.0, later: .36, x: [-1.42, -2.72], z: 7.9 } as const
/** Seconds: under it, along the boards, up until it lets go; back, throw, after it. */
const time = { dip: .2, slide: .3, stretch: .34, back: .2, throw: .18, after: .26 } as const
/** To whoever plays. */
const TOWARDS = V(0, 0, -1)
/** Metres of a column that go on the blade at once, and at most; how long he has to hold for that. */
const least = .52, most = 1.08, fullAfter = 1.4
/** The last strip, before the hatch: one half of it for each, and both at once. */
const finale = 1.06, last = [4, 2] as const
const giants = [3, 6] as const
const flight = .98, giant = { gather: .36, hover: .42, fall: .52 } as const

type State = 'greet' | 'come' | 'ready' | 'dip' | 'slide' | 'stretch' | 'hold' | 'back' | 'throw' | 'after' | 'rest'
class Digger {
  state: State = 'come'
  t = 0
  col = -1
  ml = 0
  /** Seconds he has held it, and whether he has let go already. */
  held = 0
  early = false
  gone = false
  count = 0
  short = 0
  /** He pressed on the way there: that counts as soon as he stands. */
  asked = false
  lump?: Lump
  /** The seconds of the beat at which he last let go. */
  let_ = -9
  private readonly hold: Hold
  private readonly low: Hold
  private readonly carry: Hold
  private from = 0
  private lift = 0
  readonly tip = V()
  private readonly at = V()
  private readonly look = V()
  private readonly spot = V()
  cheer = 0
  /** Seconds he still stands there after a giant: first he looks after it, then they turn to each other. */
  proud = 0
  /** Seconds he has had nothing to do: he turns to the other and to whoever plays, and scrapes with the shovel. */
  idle = 0
  /** The last strip: he lets go only together with the other. */
  final = false
  constructor(readonly who: Who, readonly work: Work, private readonly foot: (x: number, z: number) => number) {
    const s = work.shovels[who], child = !who
    this.low = { y: s.high.y + .01, z: child ? .15 : .18, dip: s.rise, twist: 0 }
    this.carry = child ? { y: .74, z: .00, dip: .14, twist: 0 } : { y: 1.02, z: .03, dip: .20, twist: 0 }
    this.hold = { ...this.carry }
  }
  get man() { return this.work.men[this.who] }
  get shovel() { return this.work.shovels[this.who] }
  private get reach() { return this.shovel.blade - this.shovel.high.z - this.low.z }
  go(state: State) { this.state = state; this.t = 0 }
  /** Where he stands with the edge of the blade at z. */
  standAt(z: number) { return z - this.reach }
  put(col: number, x: number, z: number) { this.man.place(x, this.foot(x, z), z, this.greeting); this.col = col; Object.assign(this.hold, { ...this.carry, ...this.down }); this.go('greet') }
  /** Turned to the lens, the shovels a little apart. */
  private get greeting() { return this.who ? -2.85 : 2.85 }
  /** The shovel put down before him: the blade lies on top of whatever is there. */
  private get down() {
    const { man: { at, yaw }, low, reach, work: { house: { layer } } } = this, s = Math.sin(yaw), c = Math.cos(yaw)
    let top = 0
    for (const d of [0, .27, .54]) for (const w of [-.3, 0, .3]) top = Math.max(top, layer.top(at.x + s * (reach - d) + c * w, at.z + c * (reach - d) - s * w))
    return { ...low, y: low.y + top + .01 }
  }  private ease(to: Hold, dt: number, rate: number) { const { hold } = this, k = 1 - Math.exp(-dt * rate); for (const n of ['y', 'z', 'dip', 'twist'] as const) hold[n] += (to[n] - hold[n]) * k }
  /** The column he takes next: the nearest of his own half whose edge has come least far, then one of the other's; never beside the other man. */
  choose(other: Digger) {
    // Jói Afi has the three by the window, so that his back never stands before the hatch.
    const { layer } = this.work.house, half = 3, old = this.col
    let best = -1, price = Infinity
    this.final = false
    if (this.lastOnly) { const k = last[this.who]; if (layer.edge[k] > 90 || (this.who ? other.col <= k : other.col >= k)) return -1; this.final = true; return k }
    for (let k = 0; k < muck.columns; k++) {
      // Aron Máni is always on the left, his grandfather always on the right.
      if (this.who ? k >= other.col : k <= other.col) continue
      if (layer.edge[k] >= this.stop(k) - 1e-6 || k === other.col && other.state !== 'rest' && other.state !== 'after') continue
      const own = this.who ? k < half : k >= half, near = other.state !== 'rest' && Math.abs(k - other.col) < 2, cost = (layer.edge[k] - muck.split) * 1.5 + +!own * 2.2 + Math.abs(k - old) * .28 + +near * 1.6 + +(k === old) * .35 + (this.who ? k : muck.columns - k) * .06
      if (cost < price) { price = cost; best = k }
    }
    return best
  }
  /** How far a column may be cut before its turn: the last strip stays to the end. */
  stop(k: number) { return !this.final && (last as readonly number[]).includes(k) ? muck.front - finale : 98 }
  /** Nothing is left but that. */
  get lastOnly() { const { layer } = this.work.house; for (let k = 0; k < muck.columns; k++) if (layer.edge[k] < ((last as readonly number[]).includes(k) ? muck.front - finale - 1e-6 : 90)) return false; return true }
  /** One tick. hand: what he does with his key. */
  step(dt: number, hand: { held: boolean, pressed: boolean }, beat: Shovels) {
    const { work, man, shovel, low, carry, hold, at } = this, { layer } = work.house
    this.t += dt
    const { t } = this, idle = this.idle
    if (hand.pressed && (this.state === 'come' || this.state === 'after')) this.asked = true
    let lean = .16, drop = 1, twist = 0, shake = 0
    switch (this.state) {
      case 'greet': {
        this.ease({ ...carry, ...this.down }, dt, 9); lean = .02; drop = 0
        man.at.y = this.foot(man.at.x, man.at.z) + beat.lifted(this.who); man.turn(dt, this.greeting, 6)
        if (beat.begun) this.go('come')
        break
      }
      case 'come': {
        const x = layer.column(this.col), z = this.standAt(layer.edge[this.col] - .02), there = man.walk(dt, x, z, 3.3, this.foot, 0, .4), near = clamp(1 - Math.hypot(x - man.at.x, z - man.at.z) / .6)
        this.ease({ y: mix(carry.y, low.y, soft(near)), z: mix(carry.z, low.z, soft(near)), dip: mix(carry.dip + .15, low.dip, soft(near)), twist: 0 }, dt, 11)
        lean = mix(.10, .30, near)
        // What he threw has just landed: one look over his shoulder, a grin, and on.
        if (this.cheer > 0 && (near < .7 || !hand.held && !this.asked && t < .7)) { man.turn(dt, Math.sign(this.aside) * 1.35, 13); twist = Math.sign(this.aside) * .35; lean = .02; break }
        if (there && t > .1) this.go('ready')
        break
      }
      case 'ready': {
        // Nobody presses: he looks round for the other and for you, and scrapes a little.
        if (t > .3) this.idle += dt
        const scrape = this.scrapes(beat)
        this.ease({ ...low, z: low.z - .16 * scrape, dip: low.dip + .05 * scrape }, dt, 14)
        lean = .30 + .02 * Math.sin(t * 3) - .10 * soft(this.idle * 3); twist = Math.sign(this.aside) * .30 * soft(this.idle * 3)
        man.turn(dt, t > .5 ? this.aside * .45 : 0, 6)
        if (hand.held || this.asked) { this.asked = false; this.held = 0; this.early = false; this.go('dip'); work.lumps }
        break
      }
      case 'dip': {
        man.turn(dt, 0, 14)
        // The blade bites, his knees bend.
        const u = clamp(t / time.dip)
        hold.dip = low.dip + .10 * Math.sin(Math.PI * u); hold.y = low.y; hold.z = low.z
        lean = .30 + .16 * u; drop = 1 + (this.who ? 13 : 8) * soft(u)
        if (u >= 1) { this.from = layer.edge[this.col]; this.lump = work.lump(); this.lump.size(3000); this.go('slide'); beat.sound('scrape', this.who, 1) }
        break
      }
      case 'slide': {
        const u = clamp(t / time.slide), z = this.from + least * soft(u) ** .8
        Object.assign(hold, low)
        man.at.z = this.standAt(Math.max(z, this.from - .02)); man.at.y = this.foot(man.at.x, man.at.z)
        this.take(z, beat)
        lean = .46 + .06 * u; drop = this.who ? 14 : 9
        if (u >= 1) { this.go('stretch'); beat.sound('scrape', this.who, 0) }
        break
      }
      case 'stretch': {
        // Up it comes and the floor will not let go of it.
        const u = clamp(t / time.stretch), k = u ** 1.6
        this.lift = k
        hold.y = mix(low.y, carry.y, k * .62); hold.z = mix(low.z, carry.z, k * .5); hold.dip = mix(low.dip, carry.dip + .12, soft(u))
        man.turn(dt, this.aside * .75 * soft(u * 1.3 - .3), 9)
        lean = mix(.52, .24, k); drop = mix(this.who ? 14 : 9, 7, k); shake = .5 * u
        if (u >= 1) { this.go('hold'); beat.schlupp(this) }
        break
      }
      case 'hold': {
        const u = clamp(this.held / fullAfter), big = this.weight
        // It jumps up a little as it comes free, and is heavier the larger it is.
        this.ease({ y: carry.y - .07 * big + .05 * settle(t, 2.2, .8), z: carry.z, dip: carry.dip + .05 * big, twist: 0 }, dt, 16)
        man.turn(dt, this.aside, 6)
        this.take(this.final ? mix(this.from + least, muck.front + .1, u) : this.from + mix(least, most, u), beat)
        lean = -.02 - .10 * big; drop = (this.who ? 9 : 5) * big + 1; shake = .35 * big * big + .5 * soft(this.held * 3 - 4)
        break
      }
      case 'back': {
        const u = soft(t / time.back)
        this.ease({ y: carry.y - .12, z: carry.z - .16, dip: carry.dip + .42, twist: (this.who ? -1 : 1) * .55 }, dt, 18)
        lean = mix(0, .12, u); drop = mix(2, this.who ? 13 : 8, u); twist = (this.who ? -1 : 1) * .32 * u; man.turn(dt, this.aim + (this.aside > 0 ? .55 : -.55), 14)
        if (t >= time.back) this.go('throw')
        break
      }
      case 'throw': {
        const u = clamp(t / time.throw), side = this.who ? -1 : 1
        hold.y = mix(carry.y - .12, carry.y + .20, u * u); hold.z = mix(carry.z - .16, carry.z + .20, u * u); hold.dip = mix(carry.dip + .42, carry.dip - .50, u * u); hold.twist = side * .55 * (1 - u * 1.25)
        lean = mix(.12, -.14, u); drop = mix(this.who ? 13 : 8, 0, u); twist = side * .32 * (1 - 2 * u); man.turn(dt, this.aim, 26)
        if (u >= 1) { this.release(beat); this.go('after') }
        break
      }
      case 'after': {
        const u = clamp(t / time.after)
        if (t > .15) { if (this.proud <= 0 || this.proud >= .95) this.ease({ y: carry.y - .24, z: carry.z + .02, dip: carry.dip + .42, twist: 0 }, dt, 15) } else { hold.y = carry.y + .20 - .10 * u; hold.dip = carry.dip - .50 + .12 * u; hold.twist = 0 }
        lean = -.14 + .10 * u; drop = 0
        if (this.proud > 0) {
          this.proud -= dt
          if (this.proud < .95) { const o = beat.other(this).man; man.turn(dt, (o.at.x > man.at.x ? 1 : -1) * 2.2, 7); this.cheer = Math.max(this.cheer, .1); this.ease({ ...carry, ...this.down }, dt, 9) } else man.turn(dt, this.aim, 8)
          break
        }
        // Up on his toes: he looks after it.
        if (t > time.after + (this.gone ? .35 : 0)) { const k = this.choose(beat.other(this)); if (k >= 0) { this.col = k; this.go('come') } else if (this.lastOnly || t > 3) this.go('rest'); else { this.wait(dt, beat); lean = .02 } }
        break
      }
      case 'rest': if (!this.lastOnly) this.wait(dt, beat)
        if (this.lastOnly ? work.house.layer.edge[last[this.who]] < 90 : t > .3) { const k = this.choose(beat.other(this)); if (k >= 0) { this.col = k; this.go('come') } } if (this.lastOnly) this.ease({ y: carry.y - .1, z: carry.z + .02, dip: carry.dip + .45, twist: 0 }, dt, 5)
        lean = .04; drop = 0; man.at.y = this.foot(man.at.x, man.at.z)
        // Done. They turn round to whoever plays, shovel in hand.
        if (this.lastOnly && this.work.house.layer.edge.every(e => e > 90) && t > .35) { man.turn(dt, this.who ? 2.5 : -2.5, 5); this.cheer = Math.max(this.cheer, .1) }
    }
    if (this.state === 'slide' || this.state === 'stretch' || this.state === 'hold' || this.state === 'dip') {
      if ((hand.held || this.final) && !this.early) this.held += dt; else if (this.state !== 'hold') this.early = true
      // Let go, or as much as he can carry: it flies.
      if (this.state === 'hold' && (this.final ? beat.together(this) : !hand.held || this.early || this.held > fullAfter + .35 && !beat.awaits(this))) { this.let_ = beat.clock; this.go('back') }
    }
    if (idle && this.idle === idle) { this.idle = 0; beat.sound('scrape', this.who, this.state === 'slide' ? 1 : 0) }
    this.lean = lean; this.drop = drop; this.twist = twist; this.shake = shake
    if (this.lump) this.lay()
    void at; void shovel
  }
  /** No strip is free for him: he turns round, the blade on the boards, and pushes it to and fro. */
  private wait(dt: number, beat: Shovels) {
    const { man, carry, down } = this
    this.idle += dt
    man.turn(dt, (beat.other(this).man.at.x > man.at.x ? 1 : -1) * 2.0, 7)
    this.ease({ ...carry, ...down, z: down.z + .14 * this.scrapes(beat) }, dt, 10)
  }
  /** 0 to 1: how far the blade is drawn along the boards just now, twice and then a rest. */
  private scrapes(beat: Shovels) {
    const u = this.idle % 2.1, on = this.idle > .45 && u > .45 && u < 1.55, s = on ? Math.sin(Math.PI * (u - .45) / .55) ** 2 : 0
    if (this.idle) beat.sound('scrape', this.who, .3 * s)
    return s
  }
  lean = 0
  drop = 0
  twist = 0
  private shake = 0
  get weight() { return clamp((this.ml / 1e6 - .05) / .11) }
  /** The edge of the layer goes back to z: what lay there comes on the blade. */
  /** Which way he turns with a full blade: to the middle of the room, so that one sees his cheek and what he carries. Two who stand close turn away from each other. */
  private get aside() { const x = this.man.at.x + 1.85, s = this.who ? 1 : -1; return Math.abs(x) > .75 ? .80 * s : -.72 * s }
  /** To the opening. */
  private get aim() { return Math.atan2(hatch.x - this.man.at.x, 12.6 - this.man.at.z) }
  private take(z: number, beat: Shovels) {
    const got = this.work.house.layer.cut(this.col, Math.min(z, this.stop(this.col)))
    if (got) this.ml += beat.dig(this.who, got)
    if (this.ml) this.lump!.size(this.ml)
  }
  /** The slab on the blade, and the threads down to the floor. */
  private lay() {
    const { shovel, lump: l, tip, work } = this, mesh = l!.mesh, r = mesh.scale.x
    wield(this.man, shovel, this.hold)
    const s = this.state, on = s === 'slide' ? mix(.52, .34, soft(this.t / time.slide)) : .30
    tip.set(0, .025 + .31 * r * (s === 'slide' ? .75 : .96), on).applyMatrix4(shovel.root.matrix)
    mesh.position.copy(tip); mesh.quaternion.copy(shovel.root.quaternion)
    if (s === 'stretch') { const u = this.t / time.stretch; l!.shape(up, 1 + .55 * Math.sin(Math.PI * clamp(u) ** 1.4 * .62), 1) } else if (s === 'slide') l!.shape(up, 1, mix(.62, .92, this.t / time.slide)); else l!.shape(up, 1, 1)
  }
  threads() {
    if (this.state !== 'stretch' && !(this.state === 'hold' && this.t < .4)) return
    const { work, lump: l, spot, at } = this, r = l!.mesh.scale.x, z = this.from + least, x = work.house.layer.column(this.col)
    for (let k = 0; k < 4; k++) {
      const s = (k - 1.5) / 1.5, near = k % 2
      at.copy(l!.mesh.position); at.x += s * r * .36; at.y -= r * .24; at.z += r * (near ? -.05 : .30)
      spot.set(x + s * .27, floor + (near ? .01 : .16), near ? z - .30 : z + .02)
      work.threads.pull(this.who * 4 + k, at, spot)
    }
  }
  private release(beat: Shovels) {
    const l = this.lump!
    this.count++
    const small = this.early && !this.final && this.short++ % 3 === 0
    this.gone = !small
    beat.launch(this, l, this.ml, small)
    this.lump = undefined; this.ml = 0
  }
  draw(dt: number, eye: T.Vector3, watch: T.Vector3 | undefined) {
    const { man, look, shovel, work } = this
    this.cheer = Math.max(0, this.cheer - dt)
    const hands = wield(man, shovel, this.hold)
    // First they look at you, then each at his boots; the one who is free grins at the other.
    const stuck = this.state === 'greet' && this.t > step1.pull - .15 && this.t < step1.out + (this.who ? step1.later : 0), free = this.state === 'greet' && !stuck
    if (stuck && (!this.who || this.t > step1.out)) look.set(man.at.x, man.at.y, man.at.z).addScaledVector(TOWARDS, .35)
    else if (stuck) look.copy(work.men[0].at).setY(man.at.y + .3)
    else if (free && this.t > step1.out && !this.who) look.copy(work.men[1].at).setY(man.at.y + (this.t > step1.out + step1.later ? 1.5 : .3))
    else if (this.cheer > 0 || free || this.idle > .25 && this.idle % 2.1 > 1.0) look.copy(eye); else if (this.idle > .25) { const o = work.men[this.who ? 0 : 1]; look.copy(o.at).setY(o.at.y + (o.child ? .95 : 1.5)) } else if (this.state === 'hold' && this.t > .25) { const o = work.men[this.who ? 0 : 1]; look.copy(o.at).setY(o.at.y + (o.child ? .95 : 1.5)) } else if (watch) look.copy(watch); else look.set(0, .1, .3).applyMatrix4(shovel.root.matrix)
    work.house.root.localToWorld(look)
    const busy = this.state === 'hold' || this.state === 'stretch'
    man.pose(dt, { lean: this.lean, drop: this.drop, twist: this.twist, look, hands, shake: this.shake, quick: this.cheer > 0 || this.idle > .25 || !!watch || stuck || free, face: this.cheer > 0 || free || this.idle > 1.0 ? 'grin' : stuck ? this.t > step1.out - .12 + (this.who ? step1.later : 0) ? 'oh' : 'smile' : busy ? this.who && this.held > .8 ? 'grin' : 'set' : watch ? 'oh' : 'smile', brows: this.cheer > 0 ? .7 : watch ? .9 : 0 })
  }
}

interface Flying { who: Who, ml: number, lump: Lump, t: number, from: T.Vector3, to: T.Vector3, kind: 'hatch' | 'wall' | 'meet' | 'giant', spin: number, slot: number, stuck: boolean, hushed: boolean, last: boolean, turn0: T.Quaternion }

export class Shovels implements Beat {
  private visit!: Visit
  private house!: House
  private work!: Work
  private men!: readonly [Digger, Digger]
  private readonly lens_ = new Glide()
  private readonly want: View = view(0, 0, 0, 0, 0, 0, 40)
  private readonly flying: Flying[] = []
  private readonly roll = dice(31)
  clock = 0
  /** Their boots are free: to work. */
  begun = false
  private over = 0
  private spoke = false
  /** What the game does for whoever has no hand on his key. */
  private readonly own = both.map(() => ({ held: false, pressed: false, t: 0, wait: 0, turn: 0 }))
  private readonly a = V()
  private readonly b = V()
  private readonly c = V()
  private readonly q = new T.Quaternion()
  private lastSplat = -9

  ready(visit: Visit) { this.house = visit.house as House; this.work = this.house.work }
  enter(visit: Visit, _litresIn: Balance) {
    this.visit = visit; this.ready(visit)
    const { house, work } = this
    house.inside(true); house.open(0); house.faces(0); house.strewn = 0; house.dim = 1; house.layer.reset('all')
    work.away(); work.corner(true, lump.young); work.heard(visit.sound); work.boots()
    const foot = (x: number, z: number) => house.foot(x, z) + house.layer.top(x, z) * .42
    this.men = [new Digger(0, work, foot), new Digger(1, work, foot)]
    for (const d of this.men) { d.man.root.visible = d.shovel.root.visible = true; d.put(d.who ? 1 : 5, step1.x[d.who], step1.z) }
    this.clock = 0; this.begun = false; this.over = 0; this.made = 0; this.spoke = false; this.flying.length = 0
    for (const o of this.own) { o.held = o.pressed = false; o.t = o.wait = 0; o.turn = 0 }
    this.lens_.set(boot); this.room.z = -1; this.near = 0
    visit.sound.roof?.(1)
  }
  /** The last one of all goes only when both have theirs on the blade, and each as much as he can carry. */
  together(d: Digger) { const o = this.other(d); return o.final && (o.state === 'hold' && Math.min(d.held, o.held) > fullAfter + .25 || o.state === 'back' || o.state === 'throw') || d.t > 9 }
  /** The boy still holds it and Jói Afi will have his in a moment: it is worth waiting for. */
  awaits(d: Digger) { const o = this.other(d); return !this.pair && this.owed(this.men[0].count + 1) && d.held < fullAfter + 1.7 && o.state !== 'hold' && o.state !== 'rest' }
  other(d: Digger) { return this.men[d.who ? 0 : 1] }
  /** Out of the floor onto a blade: as much as the books still have for the shovels. */
  dig(who: Who, ml: number) {
    const { litres } = this.visit, left = litres.of('floor0') - 420_000
    // The last piece takes what rounding left over.
    return litres.move('floor0', who ? 'tool1' : 'tool0', this.house.layer.edge.every(e => e > 90) ? left : Math.min(left, ml))
  }
  sound(what: 'scrape', who: Who, level: number) { this.visit.sound[what](who, level) }
  schlupp(d: Digger) {
    this.visit.sound.schlupp(d.who, d.weight)
    d.lump!.knock(1.1); this.work.steam.puff(this.a.copy(d.lump!.mesh.position), .7)
    ;(d.lump as { fresh?(): void }).fresh?.()
  }

  // ---------- in the air ----------
  launch(d: Digger, l: Lump, ml: number, small: boolean) {
    this.visit.litres.move(d.who ? 'tool1' : 'tool0', 'air', ml)
    this.visit.sound.tick(d.who)
    const from = l.mesh.position.clone(), n = d.count, mate = this.flying.find(f => f.who !== d.who && f.kind === 'hatch' && f.t < .56 && this.one(d, f))
    const f: Flying = { who: d.who, ml, lump: l, t: 0, from, to: V(), kind: small && !mate ? 'wall' : 'hatch', spin: (this.roll() < .5 ? -1 : 1) * Math.PI, slot: 0, stuck: false, hushed: false, last: d.final, turn0: l.mesh.quaternion.clone() }
    l.knock(.7, 0, 0, 1)
    if (f.kind === 'wall') f.to.set(d.who ? hatch.x - hatch.wide / 2 - .40 : hatch.x + hatch.wide / 2 + .33, d.who ? 1.62 : 1.72, 11.98)
    else this.landing(f.to, n + d.who * 3)
    this.flying.push(f)
    if (mate) {
      // The two steer towards each other, and are one.
      if (!this.pair && !d.final) this.made++
      const u = clamp(mate.t / flight)
      this.path(mate, u, this.a)
      for (const g of [mate, f]) { g.kind = 'meet'; g.t = 0; g.slot = g.who; g.turn0.copy(g.lump.mesh.quaternion) }
      mate.from.copy(this.a); mate.to.copy(this.b.set(-2.34, 1.54, 11.40)); f.to.copy(this.b)
      for (const d of this.men) d.proud = giant.gather + giant.hover + giant.fall + .95
    }
  }
  /** Alone the boy gets a giant with his third throw, his sixth and the last of all; two who play get one whenever they manage it. */
  private one(d: Digger, f: Flying) { return this.pair || d.final && f.last || this.owed(this.men[0].count) }
  private pair = false
  /** Two of them on the way, and he waits for the boy until each has come. */
  private made = 0
  private owed(count: number) { return this.made < giants.length && count >= giants[this.made] }
  private landing(out: T.Vector3, n: number) {
    const { visit } = this
    this.house.home(visit.fleet.rim(0, out), out)
    out.x = clamp(out.x, -3.4, into[0].x) + .55 * Math.sin(n * 2.4); out.z += .35 * Math.cos(n * 2.4)
    out.y = into[0].y - this.house.low - .55 + 1.0 * visit.litres.share('bed0')
    return out
  }
  /** High and slow, under the roof and out through the middle of the hatch. */
  private path(f: Flying, u: number, out: T.Vector3) {
    const r = f.lump.mesh.scale.y * .42, under = Math.min(ceiling(Math.min(f.from.x, hatch.x)) - .16 - r, f.kind === 'wall' ? 9 : hatch.top + .05 - r)
    const top = Math.max(f.from.y + .06, Math.min(under, Math.max(f.from.y, f.to.y) + (f.kind === 'wall' ? .28 : .62))), rise = Math.sqrt(top - f.from.y), fall = Math.sqrt(Math.max(.01, top - f.to.y)), t = u * (rise + fall)
    out.y = top - (t - rise) ** 2
    out.z = mix(f.from.z, f.to.z, u)
    // First to the middle of the opening, then to its place in the bed.
    const gate = clamp((hatch.z - f.from.z) / Math.max(.1, f.to.z - f.from.z), .1, .95), through = clamp(mix(f.from.x, f.to.x, gate), hatch.x - .72, hatch.x + .72)
    out.x = f.kind === 'wall' ? mix(f.from.x, f.to.x, u) : u < gate ? mix(f.from.x, through, u / gate) : mix(through, f.to.x, (u - gate) / (1 - gate))
    return out
  }
  private fly(dt: number) {
    const { flying, a, visit, work, house } = this
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]
      // What has just become part of a giant is gone.
      if (!f) continue
      f.t += dt
      const { mesh } = f.lump, before = this.c.copy(mesh.position)
      if (f.kind === 'hatch') {
        const u = Math.min(1, f.t / flight)
        this.path(f, u, a)
        mesh.position.copy(a)
        this.turn(f, u)
        f.lump.shape(this.b.copy(a).sub(before), 1 + .42 * Math.sin(Math.PI * Math.min(1, u * 1.25)), 1)
        if (!f.hushed && f.t > flight - .2) { f.hushed = true; visit.sound.silence(.2) }
        if (u >= 1) this.land(f, 1 + .6 * clamp(f.ml / 160_000))
      } else if (f.kind === 'meet') {
        const u = Math.min(1, f.t / giant.gather), side = f.who ? -1 : 1
        a.lerpVectors(f.from, f.to, soft(u)); a.y += .18 * Math.sin(Math.PI * u); a.x += side * .34 * f.lump.mesh.scale.x * (1 - u ** 4)
        mesh.position.copy(a)
        f.lump.shape(this.b.set(-side, 0, .2), 1 + .5 * u, 1)
        if (u >= 1) {
          const other = flying.find(g => g !== f && g.kind === 'meet')
          if (other) { work.free(other.lump); flying.splice(flying.indexOf(other), 1); f.ml += other.ml }
          f.kind = 'giant'; f.t = 0; f.from.copy(f.to); this.landing(f.to, 0); f.to.x = into[0].x; f.lump.size(f.ml * 1.25); f.lump.knock(1.6, 1, 0, 0); f.turn0.copy(mesh.quaternion); f.spin = Math.PI * .5
          visit.sound.flap(0); visit.sound.silence(giant.hover + giant.fall)
          work.yard.ring(a, 1.1, 8, (_x, z) => z > 12.2 ? .4 : floor)
          for (const d of this.men) d.gone = true
        }
      } else if (f.kind === 'giant') {
        // It hangs in the white frame and wobbles. Nothing is heard.
        const h = clamp(f.t / giant.hover), u = clamp((f.t - giant.hover) / giant.fall)
        a.copy(f.from); a.z += .32 * h; a.y += .10 * Math.sin(Math.PI * h * .5)
        a.x = mix(a.x, f.to.x, u); a.z = mix(a.z, f.to.z, u); a.y = mix(a.y, f.to.y + .1, u * u)
        mesh.position.copy(a)
        this.turn(f, u)
        f.lump.shape(this.b.set(0, u ? -1 : 0, u ? .6 : 1), 1 + .12 * Math.sin(f.t * 8.2) * (1 - u) + .35 * u, 1)
        if (u >= 1) this.land(f, f.last ? 4 : 2)
      } else this.wall(f)
    }
    void house
  }
  private turn(f: Flying, u: number) { this.q.setFromAxisAngle(this.b.set(1, .25, 0).normalize(), f.spin * .5 * u); f.lump.mesh.quaternion.copy(f.turn0).premultiply(this.q) }
  /** A perfect flat star beside the hatch. It hangs there, thinks, slides to the sill and plips in. */
  private wall(f: Flying) {
    const { visit, work, a } = this, { mesh } = f.lump, reach_ = .62, side = f.who ? 1 : -1
    if (f.t < reach_) {
      const u = f.t / reach_, before = this.c.copy(mesh.position)
      this.path(f, u, a); mesh.position.copy(a); this.turn(f, u * .6)
      f.lump.shape(this.b.copy(a).sub(before), 1.25, 1)
      return
    }
    const t = f.t - reach_
    if (!f.stuck) {
      f.stuck = true
      mesh.position.copy(f.to); mesh.quaternion.identity()
      visit.sound.splat(.8, f.who ? .4 : -.4)
      work.spray(f.to.x, f.to.y, 11.85, 9, .9, .09, .8); work.splats.star(a.copy(f.to).setZ(12.045), this.b.set(0, 0, -1), 1.05, .50, .55, .75)
      mesh.visible = false
      this.pleased(.5)
    }
    const slide = soft((t - .55) / .75), drop = clamp((t - 1.3) / .42), squash = .40
    a.set(f.to.x + side * slide * (f.who ? .62 : .50), f.to.y - .50 * slide, f.to.z)
    if (drop > 0) { a.x += side * .30 * drop; a.z += 1.35 * drop; a.y += .40 * Math.sin(Math.PI * drop * .8) - .55 * drop * drop }
    // It lets go of the wall in one piece again.
    mesh.visible = drop > 0
    mesh.position.copy(a)
    f.lump.shape(this.b.set(0, 0, 1), mix(squash, 1, clamp(drop * 2)), 1)
    if (drop >= 1) this.land(f, .55)
  }
  private land(f: Flying, strength: number) {
    const { visit, work, flying, house, a } = this, { litres, sound, fleet } = visit
    litres.move('air', 'bed0', f.ml)
    work.free(f.lump)
    flying.splice(flying.indexOf(f), 1)
    a.copy(f.lump.mesh.position)
    fleet.impact(0, strength)
    const high = a.y - .12
    work.yard.crown(a, strength, (_x, z) => z > 12.3 ? high : floor); work.steam.puff(a, Math.min(1.6, strength))
    if (strength > 2) { this.b.copy(a).x += .7; work.steam.puff(this.b, 1.2); this.b.x -= 1.4; work.steam.puff(this.b, 1.2) }
    // The last lump of beat 3 is a 4: this one stays under it, however it looks.
    sound.splat(Math.min(2.9, strength), -.1); sound.springs(0, strength > 3 ? 1 : Math.min(.55, strength * .32))
    this.lens_.hit(strength); house.shake(strength)
    this.lastSplat = this.clock
    this.pleased(strength > 2 ? 1.3 : .6, strength > 2 ? undefined : f.who)
  }
  /** They turn round and grin. */
  private pleased(secs: number, who?: Who) { for (const d of this.men) if (who === undefined || d.who === who) d.cheer = Math.max(d.cheer, secs) }

  // ---------- whoever has no hand on his key ----------
  /** One plays: Jói Afi throws one by himself, and for the next he waits for the boy, so that a child alone gets giants. */
  private help(who: Who, hand: Hand, hands: Hands, dt: number): { held: boolean, pressed: boolean } {
    const o = this.own[who], d = this.men[who], mate = this.men[who ? 0 : 1], real = !hands[mate.who].assisted
    if (!hand.assisted) {
      // He has thrown one and forgets the key: a second later his man takes the next by himself, till he presses again.
      if (hand.held || !d.count) { o.held = false; return hand }
      if (d.state === 'ready' && d.t > 1.1) { o.held = true; o.wait = 0 } else if (d.state === 'hold' && o.held && (o.wait += dt) > .8) o.held = false
      return o.held ? o : hand
    }
    if (d.state === 'ready') { o.t += dt; if (o.t > (real && this.owed(mate.count + 1) ? .02 : .3)) { o.held = true; o.wait = 0 } } else o.t = 0
    if (d.state === 'hold') {
      o.wait += dt
      // The boy's third and sixth: for those he waits, however long his arms shake. The others he throws by himself.
      const due = this.owed((who ? mate : d).count + 1)
      if (due && d.held > fullAfter + .5) d.held = fullAfter + .5
      if (due ? mate.state === 'back' && mate.t > .08 || mate.state === 'throw' || !real && who === 0 && mate.state === 'hold' && o.wait > .9 || o.wait > 5 : o.wait > .7 + .35 * (d.count % 2)) { o.held = false; o.turn++ }
    }
    return o
  }

  // ---------- the beat ----------
  step(dt: number, hands: Hands): 'playing' | 'complete' {
    const { men, visit } = this
    this.clock += dt; this.pair = !hands[0].assisted && !hands[1].assisted
    for (const w of both) { const out = step1.out + w * step1.later; if (this.clock >= out && this.clock - dt < out) { visit.sound.schlupp(w, w ? .5 : .3); this.work.splats.crown(this.a.copy(men[w].man.at), .5, () => men[w].man.at.y) } }
    if (this.clock > 1.75) this.begun = true
    if (this.begun) for (const w of both) men[w].step(dt, this.help(w, hands[w], hands, dt), this)
    // Whoever presses while they still stand there gets his shovelful for it as soon as his man is at the edge.
    else for (const d of men) { if (hands[d.who].pressed && !hands[d.who].assisted) d.asked = true; d.step(dt, { held: false, pressed: false }, this) }
    if (!this.spoke && this.clock > 2.4) { this.spoke = true; if (visit.turn % 2 === 0) visit.kit.say('mk-1') }
    this.fly(dt)
    const done = men.every(d => d.state === 'rest') && !this.flying.length
    if (done) { if (!this.over) this.pleased(2); this.over += dt }
    return done && this.over > 1.6 ? 'complete' : 'playing'
  }
  draw(dt: number) {
    const { work, men, house, flying } = this
    work.eye.copy(this.lens_.now.eye)
    for (const d of men) {
      const own = flying.find(f => f.who === d.who || f.kind === 'giant')
      d.draw(dt, work.eye, own?.lump.mesh.position)
      d.threads()
    }
    if (!this.begun) for (const d of men) this.step_(d)
    // ---- the lens: his boot first, then all of it
    const u = soft((this.clock - step1.out - .1) / 1.9)
    if (this.clock < 3.1) { between(boot, playing, u, this.want); this.lens_.set(this.want) } else this.follow(dt)
    house.sag(this.visit.litres.share('bed0'), dt)
    work.update(dt); work.shade()
    void house
  }
  /** Seconds the lens still stays with a giant. */
  private near = 0
  /** It walks after them as the floor gets clean: always so near that both of them just fill the picture. */
  private follow(dt: number) {
    const { men: [a, b], want, room } = this, x = clamp((this.goal(a) + this.goal(b)) * .42 + hatch.x * .16, -3.0, -1.3), half = Math.max(this.off(a, x), this.off(b, x)) + .72, back = Math.max(2.9, half / .74)
    const z = clamp(Math.min(a.man.at.z, b.man.at.z) - back, 4.7, 7.7)
    // What they do from second to second must not move it: only where they are on the whole.
    if (room.z < 0) { room.x = x; room.z = playing.eye.z }
    // It gives way sooner than it comes nearer.
    room.x += (x - room.x) * (1 - Math.exp(-dt * 2.6)); room.z += (z - room.z) * (1 - Math.exp(-dt * (z < room.z ? 4 : .5)))
    want.eye.set(mix(playing.eye.x, room.x, .9), mix(playing.eye.y, 1.82, clamp((room.z - 4.75) / 2.2)), room.z)
    want.aim.set(mix(playing.aim.x, room.x, .75), .92, room.z + 5.75); want.fov = playing.fov
    // A giant hangs in the white frame: it goes in there with it, hangs, falls, and comes back when the splat is over.
    this.near = this.flying.some(f => f.kind === 'giant') ? .4 : Math.max(0, this.near - dt)
    if (this.near) { want.aim.set(hatch.x, 1.3, 12.6); want.fov = 36 }
    this.lens_.to(want, dt, this.near ? 4.6 : 2.2)
  }
  /** How far he is from the middle of the picture, or will be when he gets where he goes. */
  private off(d: Digger, x: number) { return Math.max(Math.abs(d.man.at.x - x), Math.abs(this.goal(d) - x)) }
  private goal(d: Digger) { return d.state === 'come' ? this.house.layer.column(d.col) : d.man.at.x }
  private readonly room = { x: 0, z: -1 }
  /** How far his boots have come out of it at the start, metres: all of him rises, and his hands stay on the shovel. */
  lifted(who: Who) { const clock = this.clock - who * step1.later, k = soft((clock - step1.pull) / (step1.out - step1.pull)); return (.20 * k - .05 * (1 - k)) * (clock < step1.out + .05 ? 1 : 1 - soft((clock - step1.out - .05) / .25)) }
  /** The very first thing: his boots stand in it, come up, three threads stretch, schlupp. */
  private step_(d: Digger) {
    const { work, a, b } = this, clock = this.clock - d.who * step1.later, { man } = d, k = soft((clock - step1.pull) / (step1.out - step1.pull))
    man.root.rotation.z = -.05 * k
    if (clock > step1.pull && clock < step1.out + .05) for (let i = 0; i < 3; i++) { a.set(man.at.x - .10 + .10 * i, man.at.y + .01, man.at.z + .06 * (i - 1)); b.set(man.at.x - .13 + .13 * i, man.at.y - this.lifted(d.who) - .02, man.at.z + .08 * (i - 1)); work.threads.pull(i + 3 * d.who, a, b) }
  }
  lens(out: View) { this.lens_.put(this.house, out) }
  private settle_() {
    const { litres } = this.visit
    for (const t of ['tool0', 'tool1', 'air'] as const) litres.all(t, 'bed0')
    litres.move('floor0', 'bed0', litres.of('floor0') - 420_000)
    for (const f of this.flying) this.work.free(f.lump)
    this.flying.length = 0
    for (const d of this.men) if (d.lump) { this.work.free(d.lump); d.lump = undefined; d.ml = 0 }
    this.house.layer.reset('loaders')
  }
  leave() { this.settle_(); for (const d of this.men) d.shovel.root.visible = false; this.visit.sound.scrape(0, 0); this.visit.sound.scrape(1, 0); return this.visit.litres.now() }
  skip() { this.settle_(); return this.visit.litres.now() }
}
void wallFrom
