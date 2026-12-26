import * as T from 'three'
import type { EarthSite } from './earth-site'
import { scoop } from './earth-field'
import type { Blow, RockPiece, Rocks } from './rock-body'
import { bucketRoom, Digger, reachLeast, reachMost } from './roadworks-digger'

// How a digger is played with one stick and one button. The stick moves the
// bucket: out and in, round to both sides, and when the arm is at its end the
// tracks go along. The button does what is wanted where the bucket is: it digs
// when the bucket is empty, and lets go when it is full. The arm finds the
// ground, and what stands in the way, by itself. Over a boulder the bucket makes
// way for the hammer, and pieces that lie loose come along in the bucket.

export interface Hands { /** -1 in to 1 out. */ reach: number, /** -1 left to 1 right. */ swing: number, press: boolean, held: boolean }
export type DigMode = 'free' | 'dig' | 'tip' | 'strike'
const clamp = (x: number, lo = 0, hi = 1) => T.MathUtils.clamp(x, lo, hi), ease = T.MathUtils.smoothstep
/** Where pieces of rock lie in the bucket. */
const seats = [new T.Vector3(0, .40, .50), new T.Vector3(-.30, .62, .40), new T.Vector3(.32, .66, .58), new T.Vector3(.02, .95, .48)]
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** How the bucket lies when it is empty and waits, when it goes in, when it carries, and when it lets go. */
const lies = { open: .72, bite: 1.22, carry: -.46, shed: 2.25 } as const

export class DigControl {
  mode: DigMode = 'free'
  /** Seconds into it. */
  t = 0
  /** Litres gone into the last bite, and out of the last tip, in cubic metres. */
  bite = 0
  /** What the arm and engine do, 0 to 1, for sound and smoke. */
  whine = 0; strain = 0
  speed = 0
  /** Where the bucket goes that is full: the bed of the lorry. Its middle, how high its rim is, how far it reaches. */
  bed?: { x: number, z: number, rim: number, radius: number }
  /** Nobody digs lower than this. */
  limit?: (x: number, z: number) => number
  /** What stands there besides the ground, for a bucket that passes over. */
  over?: (x: number, z: number) => number
  dug?: (volume: number) => void
  tipped?: (volume: number) => void
  struck?: (blow: Blow | undefined, at: T.Vector3) => void
  /** Pieces of rock came into the bucket, or went to gravel under the tracks: how much. */
  caught?: (volume: number) => void
  crushed?: (volume: number) => void
  swapped?: () => void
  /** What there is to break and to carry off. */
  rocks?: Rocks
  /** The boulder the tracks have run up against. As long as one pushes on, the arm goes to it by itself. */
  barrier?: RockPiece
  /** The hammer only where somebody wants it. */
  auto = true
  private noRock = 0
  /** Seconds into a blow; less than nothing while the hammer is not over the stone yet. */
  private blow = -1
  /** The boulder the hammer is meant for, for whoever leads it. */
  stone?: RockPiece
  /** It stays where it stands: the arm does it all. */
  stand = false
  /** How full the bucket comes up, of its room. */
  most = .97
  private readonly hand = new T.Vector3()
  private rv = 0; private yv = 0; private lv = 0; private wv = 0
  private from = { r: 0, y: 0, lie: 0 }
  private readonly tip = new T.Vector3()
  private readonly last = new T.Vector3()
  private readonly up = new T.Vector3(0, 1, 0)
  private readonly want = new T.Vector3()
  private readonly load = scoop()
  /** The piece of rock this bite is for. */
  goal?: RockPiece
  private carried = 0
  private printL = 0; private printR = 0
  private grit = 0
  /** The bucket is being emptied over the bed. */
  private over_ = false
  private fromR = 0; private pourR = 0; private pinY = 0
  private readonly spill

  constructor(readonly site: EarthSite, x: number, z: number, heading: number, readonly digger = new Digger()) {
    digger.heading = digger.look = heading
    digger.root.position.set(x, site.height(x, z), z)
    digger.r = 5 * digger.size
    digger.y = 1.6
    digger.lie = lies.open
    digger.place()
    this.spill = (x: number, y: number, z: number, vx: number, vy: number, vz: number, volume: number, mix: ArrayLike<number>, wet: number) => {
      const { bed } = this
      if (this.mode === 'tip') {
        // It slides out, it is not thrown; and over the bed all of it goes in.
        vx *= .22; vz *= .22
        if (bed && this.over_) {
          const t = Math.max(.15, (vy + Math.sqrt(vy * vy + 19.62 * Math.max(.1, y - bed.rim + .5))) / 9.81), dx = x - bed.x, dz = z - bed.z, far = Math.hypot(dx, dz), k = far > bed.radius ? bed.radius * (.6 + .4 * Math.random()) / far : 1
          vx = vx * k + (dx * k - dx) / t; vz = vz * k + (dz * k - dz) / t
        }
      }
      site.fall.pour(x, y, z, vx, vy, vz, volume, mix, wet, .09)
    }
    digger.point(this.last)
  }
  /** Somebody else has moved the arm: go on from where it is. */
  settle() { this.rv = this.yv = this.lv = 0; this.mode = 'free'; this.digger.point(this.last) }
  /** Somebody else leads the arm for a while: which way it looks, how far out and how high the point is, and how the bucket lies. */
  lead(dt: number, look: number, r: number, y: number, lie: number, quick = 3.4) {
    const { digger } = this, before = this.wv, off = angle(look - digger.look)
    this.mode = 'free'; this.t = 0; this.strain = 0; digger.strike = 0
    this.wv += clamp(clamp(off * 1.8, -.8, .8) - this.wv, -1.6 * dt, 1.6 * dt)
    digger.look += this.wv * dt
    digger.shove(0, (this.wv - before) * -.2)
    ;[digger.r, this.rv] = this.spring(digger.r, this.rv, clamp(r, reachLeast * digger.size, reachMost * digger.size), quick, dt)
    ;[digger.y, this.yv] = this.spring(digger.y, this.yv, y, quick, dt)
    ;[digger.lie, this.lv] = this.spring(digger.lie, this.lv, lie, quick, dt)
    this.crawl(dt, 0)
    digger.place(dt, this.up)
    digger.point(this.tip)
    digger.box.step(dt, this.spill)
    this.last.copy(this.tip)
    this.whine += (clamp(Math.abs(this.rv) * .3 + Math.abs(this.yv) * .35 + Math.abs(this.wv) * .5) - this.whine) * (1 - Math.exp(-dt * 10))
    return Math.abs(off)
  }
  get full() { return this.digger.earth + (this.rocks?.carried(this.digger.scoop) ?? 0) }
  get loaded() { return this.full > .18 }
  /** Cubic metres it holds. */
  get room() { return bucketRoom * this.digger.size ** 3 }
  /** So much it takes now. It leaves room for the piece it is on its way to. */
  private get brim() { return this.room * (this.goal?.state === 'loose' ? .4 : this.most) }
  /** Where the bucket is over the ground. */
  get at() { return this.tip }
  private reachAt(r: number, into: T.Vector3) {
    const { root, look } = this.digger
    return into.set(root.position.x + Math.sin(look) * r, 0, root.position.z - Math.cos(look) * r)
  }
  private spring(now: number, v: number, want: number, stiff: number, dt: number): [number, number] {
    // Never over the mark by much, and never at once.
    const a = stiff * stiff * (want - now) - 2 * stiff * .92 * v
    v += a * dt
    return [now + v * dt, v]
  }

  update(dt: number, hands: Hands) {
    if (!(dt > 0)) return
    const { digger, site } = this, { root, size } = digger, most = reachMost * size, least = reachLeast * size
    this.t += dt
    if (this.auto && this.rocks && this.mode === 'free' && !this.loaded) this.choose(dt)
    const hammer = digger.tool === 'hammer', busy = this.mode === 'dig' || this.mode === 'tip'
    // The house swings: heavy to start, heavy to stop.
    let swing = hands.swing * (busy ? .25 : 1) * (this.loaded ? .92 : 1.12), wall = 0
    const { bed } = this
    if (this.barrier) {
      const p = this.barrier, off = angle(Math.atan2(p.at.x - root.position.x, root.position.z - p.at.z) - digger.look), far = Math.hypot(p.at.x - root.position.x, p.at.z - root.position.z)
      // Whoever pulls back when the arm is there already, or turns away, wants something else.
      if (p.state === 'gone' || p.state === 'held' || !this.rocks?.pieces.includes(p) || this.loaded || hands.reach < -.2 && digger.r < far + .2 || Math.abs(off) > 1) this.barrier = undefined
      else if (this.mode === 'free') { wall = Math.max(least, far); if (Math.abs(hands.swing) < .3) swing += clamp(off * 2.6, -.6, .6) }
    }
    if (bed && this.loaded && this.mode === 'free') {
      // Near the bed it finds the middle by itself.
      const to = Math.atan2(bed.x - root.position.x, root.position.z - bed.z), off = angle(to - digger.look)
      if (Math.abs(off) < .34 && (Math.abs(hands.swing) < .2 || Math.sign(hands.swing) === Math.sign(off))) swing += clamp(off * 3.2, -.6, .6)
    }
    const before = this.wv
    this.wv += clamp(swing - this.wv, -2.6 * dt, 2.6 * dt)
    digger.look += this.wv * dt
    digger.shove(0, (this.wv - before) * -.16)

    // Out and in, and the tracks at both ends.
    let drive = 0
    const aim = this.want
    if (this.mode === 'free') {
      const push = hands.reach
      let to = wall ? wall : digger.r + push * .62
      if (push > .2 && digger.r > most - .5 && !wall) drive = push
      if (push < -.2 && digger.r < least + .75) drive = push
      if (this.stand) drive = 0
      // What lies right before the tracks is too near for the arm: back, until it reaches it.
      if (this.barrier && Math.hypot(this.barrier.at.x - root.position.x, this.barrier.at.z - root.position.z) < least + .1) drive = -.6
      if (bed && this.loaded) {
        const d = Math.hypot(bed.x - root.position.x, bed.z - root.position.z), off = Math.abs(angle(Math.atan2(bed.x - root.position.x, root.position.z - bed.z) - digger.look))
        if (off < .4 && d < most + .8) to += (d - to) * ease(.4 - off, 0, .3)
      }
      to = clamp(to, least, most)
      this.reachAt(to, aim)
      // Over whatever is there, with the load safely above it.
      let ground = -1e9
      // Where it swings to counts as well: it is up before it is there.
      const on = Math.abs(this.wv) > .15 ? Math.sign(this.wv) : 0
      if (on) for (const a of [.28, .56, .84]) { const s = digger.look + a * on, x = root.position.x + Math.sin(s) * digger.r, z = root.position.z - Math.cos(s) * digger.r; ground = Math.max(ground, site.height(x, z) - .3, this.over?.(x, z) ?? -1e9) }
      for (const d of [-1.1, -.4, .4, 1.1]) { this.reachAt(digger.r + d, this.tip); ground = Math.max(ground, site.height(this.tip.x, this.tip.z), this.over?.(this.tip.x, this.tip.z) ?? -1e9, d < .5 && d > -.5 || hammer ? this.rocks?.top(this.tip.x, this.tip.z) ?? -1e9 : -1e9) }
      const y = ground - root.position.y + (hammer ? .55 : this.loaded ? 1.05 : .5), lie = hammer ? Math.PI / 2 : this.loaded ? lies.carry : lies.open
      const rv = this.rv
      ;[digger.r, this.rv] = this.spring(digger.r, this.rv, to, 5.2, dt)
      ;[digger.y, this.yv] = this.spring(digger.y, this.yv, y, 6.2, dt)
      ;[digger.lie, this.lv] = this.spring(digger.lie, this.lv, lie, 6, dt)
      digger.shove((this.rv - rv) * .035, 0)
      if (hands.press) {
        this.t = 0
        if (hammer) { this.mode = 'strike'; this.blow = -1 }
        else if (this.loaded) {
          this.mode = 'tip'
          this.carried = this.full
          this.pinY = this.pinOf(digger.r, digger.y, digger.lie)[1]
          this.fromR = digger.r
          // What it holds runs off over the teeth: they stay over the bed while the bucket turns, or a little further out than it hung.
          const d = bed ? Math.hypot(bed.x - root.position.x, bed.z - root.position.z) : 0
          this.over_ = !!bed && Math.abs(digger.r - d) < 2.2 && Math.abs(angle(Math.atan2(bed.x - root.position.x, root.position.z - bed.z) - digger.look)) < .5
          this.pourR = this.over_ ? d + .55 : Math.min(most, digger.r + .7)
        } else {
          this.mode = 'dig'
          this.bite = 0
          this.from.r = clamp(digger.r, least + 1.7, most)
        }
      }
    } else if (this.mode === 'dig') this.dig(dt)
    else if (this.mode === 'tip') this.shed(dt, hands)
    else drive = this.hit(dt, hands)

    this.crawl(dt, drive)
    digger.place(dt, this.up)
    digger.point(this.tip)
    if (this.mode === 'dig') this.cut(dt)
    digger.box.step(dt, this.spill)
    this.whine += (clamp(Math.abs(this.rv) * .3 + Math.abs(this.yv) * .35 + Math.abs(this.lv) * .22 + Math.abs(this.wv) * .35, 0, 1) - this.whine) * (1 - Math.exp(-dt * 10))
    this.last.copy(this.tip)
  }

  /** The pin for a point and back again; the point turns round the pin when the bucket opens. */
  private pinOf(r: number, y: number, lie: number): [number, number] {
    const { size } = this.digger, c = Math.cos(lie) * size, s = Math.sin(lie) * size
    return [r + c * 1.15 - s * .70, y + s * 1.15 + c * .70]
  }
  private hang(lie: number, k: number) {
    const { digger } = this, c = Math.cos(lie) * digger.size, s = Math.sin(lie) * digger.size
    digger.lie = lie
    digger.r = this.fromR + (this.pourR - this.fromR) * k
    digger.y = this.pinY - s * 1.15 - c * .70
  }

  /** One bite: open and reach down, draw it in under the surface, curl and lift. */
  private dig(dt: number) {
    const { digger, site, t, from } = this, base = digger.root.position.y, down = .55, draw = 1.15, curl = .62
    const { size } = digger, start = from.r, end = Math.max(reachLeast * size - .1, start - 2.35 * size)
    const surface = (r: number) => { this.reachAt(r, this.want); return site.height(this.want.x, this.want.z) }
    let r = start, y: number, lie: number, stiff = 9
    if (t < down) {
      const k = ease(t, 0, down)
      r = start + .10 * (1 - k)
      y = surface(start) - base + .5 * (1 - k) - .16 * k
      lie = lies.open + (lies.bite - lies.open) * ease(t, 0, down * .8)
    } else if (t < down + draw) {
      const k = (t - down) / draw
      r = start + (end - start) * ease(k, -.08, 1.05)
      const deep = (.30 + .36 * Math.sin(Math.PI * Math.min(1, k * 1.15) ** .8)) * size
      y = surface(r + .12) - base - deep
      if (this.limit) { this.reachAt(r, this.want); y = Math.max(y, this.limit(this.want.x, this.want.z) - base) }
      lie = lies.bite + (.05 - lies.bite) * ease(k, .05, 1)
      stiff = 15
      // Full before the end: up with it.
      if (this.full > this.brim && k < .86) this.t = down + draw * .86
    } else {
      const k = ease(t, down + draw, down + draw + curl)
      r = digger.r
      y = surface(digger.r) - base + 1.15 * k
      lie = .05 + (lies.carry - .05) * ease(t, down + draw, down + draw + curl * .7)
      stiff = 8
      if (t > down + draw + curl) { this.mode = 'free'; this.t = 0; this.bite = this.full; this.dug?.(this.bite) }
    }
    const rv = this.rv, yv = this.yv
    ;[digger.r, this.rv] = this.spring(digger.r, this.rv, r, stiff, dt)
    ;[digger.y, this.yv] = this.spring(digger.y, this.yv, y, stiff, dt)
    ;[digger.lie, this.lv] = this.spring(digger.lie, this.lv, lie, stiff * 1.1, dt)
    digger.shove((this.rv - rv) * .06, 0)
    void yv
  }
  private cut(dt: number) {
    const { digger, site, last, tip, load } = this
    this.strain *= Math.exp(-dt * 5)
    if (this.t > .35 && this.rocks) {
      // The piece it came for rolls in over the teeth; what else lies there comes with it.
      const { goal } = this
      if (goal?.state === 'loose' && goal.at.distanceTo(digger.mouth(this.hand)) < .9 * digger.size + goal.radius * .4 && this.rocks.take(goal, digger.scoop, seats)) { digger.shove(-.25, (Math.random() - .5) * .3); this.caught?.(goal.volume) }
      const got = this.rocks.grab(digger.scoop, digger.mouth(this.hand), .5 * digger.size, this.room + .3 - this.full, seats)
      if (got) { digger.shove(-.25, (Math.random() - .5) * .3); this.caught?.(got) }
    }
    if (digger.lie < -.05 || this.t < .3) return
    const { size } = digger, room = this.brim - this.full + .02
    if (room <= .001) return
    load.volume = 0; load.mix.fill(0); load.wet = 0
    let y = tip.y
    if (this.limit) y = Math.max(y, this.limit(tip.x, tip.z))
    site.field.cut(last.x, last.z, Math.max(last.y, this.limit?.(last.x, last.z) ?? -1e9), tip.x, tip.z, y, 1.34 * size, room, 1.15 * size, load)
    if (load.volume < 1e-5) return
    // It comes in over the lip and is pushed back by what follows.
    const back = .18 + .5 * (1 - digger.earth / this.room)
    for (let i = 0; i < 6; i++) digger.fill((i - 2.5) * .2 + (Math.random() - .5) * .1, clamp(1.02 - back * Math.random() * 1.2, .1, 1.02), load.volume / 6, load.mix, load.wet, .24)
    const pull = clamp(load.volume / dt / 2, 0, 1)
    this.strain = Math.max(this.strain, pull)
    digger.shove(-pull * dt * 1.5, (Math.random() - .5) * pull * dt * 3)
    const dx = tip.x - last.x, dz = tip.z - last.z, long = Math.hypot(dx, dz)
    if (long > .004) site.ground.teeth({ x: tip.x, z: tip.z, dx: dx / long, dz: dz / long, long: long + .09, width: 1.34 * size })
    this.grit += dt * 60 * pull
    while (this.grit > 1) {
      this.grit--
      const s = (Math.random() - .5) * 1.4 * size, c = Math.cos(digger.look), n = Math.sin(digger.look), x = tip.x + c * s, z = tip.z + n * s, h = site.height(x, z)
      site.grit(x, h + .08, z, 3, 1.1, 1.5, load.mix, load.wet, .022)
      if (Math.random() < .3) site.fall.burst(x, h + .1, z, 1, .8, 1.3, load.mix, load.wet, .06)
      site.dust(x, z, .6, .034 * (1 - load.wet * .6), .8)
    }
  }

  /** The bucket opens and shakes, and the earth runs out of it. */
  private shed(dt: number, hands: Hands) {
    const { digger, t } = this, open = .95
    const k = ease(t, 0, open), shake = t > open * .7 && digger.earth > .008 ? .07 * Math.sin(t * 41) * ease(t, open * .7, open) : 0
    this.lv = 0
    const lie = lies.carry + (lies.shed - lies.carry) * k + shake
    if (t > open * .62) this.rocks?.release(digger.scoop, 0, -.6, 0, this.bed)
    this.hang(lie, k)
    digger.shove(shake * dt * 6, 0)
    if (t > open && (digger.earth < .02 || t > 2.6)) {
      digger.box.empty()
      this.mode = 'free'
      this.t = 0
      this.rv = this.yv = 0
      this.tipped?.(this.carried)
    }
    void hands
  }

  /** The hammer: it rises, drops, and the chisel goes in. Three slow blows, and the stone falls apart. */
  private hit(dt: number, hands: Hands): number {
    const { digger, site } = this, { root } = digger, base = root.position.y, rise = .5, drop = .12, round = .95
    this.reachAt(digger.r, this.want)
    // It finds the middle of what it breaks.
    const stone = this.stone?.tough ? this.stone : this.rocks?.near(this.hand.copy(this.tip), 1.7), sound = !!stone?.tough
    if (stone && sound) {
      const dx = stone.at.x - root.position.x, dz = stone.at.z - root.position.z, off = angle(Math.atan2(dx, -dz) - digger.look), far = clamp(Math.hypot(dx, dz), reachLeast * digger.size, reachMost * digger.size)
      if (Math.abs(off) < .9) { digger.look += clamp(off * 2.4, -.5, .5) * dt; digger.r += clamp(far - digger.r, -1, 1) * dt * 1.4 }
    }
    const top = Math.max(site.height(this.want.x, this.want.z), this.over?.(this.want.x, this.want.z) ?? -1e9, this.rocks?.top(this.want.x, this.want.z) ?? -1e9) - base - .02
    ;[digger.lie, this.lv] = this.spring(digger.lie, this.lv, Math.PI / 2, 8, dt)
    this.rv *= Math.exp(-dt * 8); this.wv *= Math.exp(-dt * 8)
    this.strain = 0
    if (this.blow < 0) {
      // Not over it yet.
      ;[digger.y, this.yv] = this.spring(digger.y, this.yv, top + .42, 8, dt)
      if (Math.abs(digger.y - top - .42) < .06 && this.t > .25) this.blow = rise
      digger.strike = 1
    } else {
      const was = this.blow, at = this.blow += dt
      digger.y = top + .42 * (at < rise ? ease(at, .12, rise) : at < rise + drop ? 1 - ((at - rise) / drop) ** 2 : 0)
      this.yv = 0
      digger.strike = at < rise + drop ? ease(at, .1, rise) : 0
      if (was < rise + drop && at >= rise + drop) {
        // A blow that lands beside it counts as well.
        const hit = this.rocks?.strike(this.tip, 1, .8) ?? (stone && sound ? this.rocks!.strike(this.hand.copy(stone.at), 1, .8) : undefined)
        if (!hit) site.dust(this.tip.x, this.tip.z, .4, .05, .8)
        digger.shove(-.35, 0)
        this.strain = 1
        this.struck?.(hit, this.tip)
      }
      if (at > round) this.blow = 0
      if (at > rise + drop + .25 && !(stone && sound)) { this.mode = 'free'; this.t = 0; this.blow = -1; digger.strike = 0; this.yv = 0; return 0 }
    }
    if (!hands.held && this.t > .7) { this.mode = 'free'; this.t = 0; digger.strike = 0 }
    if (this.stand) return 0
    // The top of a tall one is out of the arm's reach from here: it creeps up to it while it strikes.
    // One that lies right before the tracks is too near for the arm: back a little.
    if (stone && sound && this.t > .3 && Math.hypot(stone.at.x - root.position.x, stone.at.z - root.position.z) < reachLeast * digger.size - .25) return -.6
    return stone && this.t > .5 && this.blow < 0 && top + base - this.tip.y > .22 ? .55 : 0
  }

  /** The hammer comes out over rock that is too big for the bucket. */
  private choose(dt: number) {
    const { digger, rocks } = this
    this.reachAt(digger.r, this.hand)
    this.hand.y = Math.max(this.site.height(this.hand.x, this.hand.z), rocks!.top(this.hand.x, this.hand.z))
    const p = rocks!.near(this.hand, digger.tool === 'hammer' ? 1.0 : .55)
    if (p?.tough) { this.noRock = 0; if (digger.equip('hammer')) this.swapped?.() }
    else if ((this.noRock += dt) > .45 && digger.equip('bucket')) this.swapped?.()
  }
  /** A boulder stops it. */
  private stop(drive: number) {
    const { rocks, digger, site, hand } = this
    if (!rocks || !drive || !this.speed) return
    const { x, z } = digger.root.position, s = Math.sin(digger.look) * Math.sign(this.speed), c = -Math.cos(digger.look) * Math.sign(this.speed)
    for (const side of [-1, 0, 1]) {
      hand.set(x + s * 2.9 - c * side * 1.4, 0, z + c * 2.9 + s * side * 1.4)
      const top = rocks.top(hand.x, hand.z)
      if (top < site.height(hand.x, hand.z) + .55) continue
      hand.y = top
      const p = rocks.near(hand, .4)
      if (!p?.tough) continue
      if (Math.abs(this.speed) > .5) digger.shove(-this.speed * .8, 0)
      if (this.speed > 0 && this.auto && !this.loaded) this.barrier = p
      this.speed = 0
      return
    }
  }

  /** On its tracks: it turns the way the house looks and climbs what is in front of it. */
  private crawl(dt: number, drive: number) {
    const { digger, site } = this, { root } = digger, want = drive * 1.7
    this.speed += clamp(want - this.speed, -3.4 * dt, 2.2 * dt)
    if (Math.abs(this.speed) < .004 && !drive) this.speed = 0
    let turn = 0
    if (this.speed) {
      const off = angle(digger.look - digger.heading)
      // Either end of the tracks may lead.
      turn = clamp((Math.abs(off) > Math.PI / 2 ? angle(off + Math.PI) : off) * 1.6, -.55, .55) * Math.min(1, Math.abs(this.speed))
      digger.heading += turn * dt
    }
    this.stop(drive)
    const ahead = Math.abs(angle(digger.look - digger.heading)) > Math.PI / 2 ? -1 : 1, go = this.speed * ahead * dt
    root.position.x += Math.sin(digger.heading) * go
    root.position.z -= Math.cos(digger.heading) * go
    const k = digger.size, track = 1.18 * k, l = go + turn * dt * track, r = go - turn * dt * track
    digger.roll_(l, r)
    // Four corners on the ground.
    const fx = Math.sin(digger.heading), fz = -Math.cos(digger.heading), rx = -fz, rz = fx, h = (a: number, b: number) => site.height(root.position.x + fx * a + rx * b, root.position.z + fz * a + rz * b)
    const e = 1.5 * k, fl = h(e, -track), fr = h(e, track), bl = h(-e, -track), br = h(-e, track), ml = h(0, -track), mr = h(0, track)
    const rise = (fl + fr - bl - br) / (4 * e), bank = (fr + br + mr - fl - bl - ml) / (6 * track), mean = Math.max((fl + fr + bl + br) / 4, (ml + mr) / 2 - .05), soft = 1 - Math.exp(-dt * 6)
    root.position.y += (mean - .02 - root.position.y) * soft
    this.want.set(-fx * rise - rx * bank, 1, -fz * rise - rz * bank).normalize()
    this.up.lerp(this.want, soft).normalize()
    // What it leaves behind: a bed pressed by the shoes, and their bars in it.
    if (Math.abs(l) + Math.abs(r) > 1e-4) for (const side of [-1, 1]) {
      const x = root.position.x + rx * side * track, z = root.position.z + rz * side * track
      site.field.press(x, z, fx, fz, 3.2 * k, .60 * k, .10, 105)
      const rubble = this.rocks?.crushUnder(x, z, fx, fz, 3.1 * k, .62 * k) ?? 0
      if (rubble) { digger.shove(Math.sign(go) * -.5, side * .7); root.position.y += .06; this.crushed?.(rubble) }
      const run = side < 0 ? this.printL += l : this.printR += r, tail = -Math.sign(go || 1) * 1.5 * k, ex = x + fx * tail, ez = z + fz * tail
      if (site.field.inside(ex, ez, .4) && site.field.state[4 * Math.max(0, site.field.index(ex, ez)) + 1]) site.ground.tracks({ x: ex, z: ez, dx: fx, dz: fz, long: Math.abs(side < 0 ? l : r) + .06, width: .58 * k }, run + tail)
      if (Math.random() < dt * 14 * Math.abs(this.speed)) site.dust(ex, ez, .5, .02, .6)
    }
  }
}
