import * as T from 'three'
import type { House } from './house'
import { clamp, floor, into, lump, mix, muck, settle, soft, Way, type Post } from './layout'
import type { Balance } from './litres'
import type { Heap, Lump } from './mousse'
import { Wave } from './muck'
import { atLump, corner, edge, Rider } from './riders'
import { both, type Beat, type Hand, type Hands, type View, type Visit, type Who } from './stage'
import { Glide, V, up, view, type Work } from './work'

// Beat 2. Two very small loaders and the other half of the floor, in three runs of two lanes.
// Hold: it drives, and the wave before the bucket grows. The first run brings it to the edge of the bucket.
// In the second it curls back over the loader until a brown heap drives there with two headlamps and a head on top;
// let go, and it whirls out of it. In the third two waves run into one wall: they push it towards the lens, which
// gives way backwards, out through the door and over the bed of the red lorry, and there it comes down.

const pi = Math.PI, wide = (muck.right - muck.left) / 6
const lane = (k: number) => [muck.left + wide * k - (k ? 0 : .1), muck.left + wide * (k + 1) + (k === 5 ? .1 : 0)] as const
/** Seconds of holding for one push, and to swallow a loader. */
const push = [6.4, 7.0, 5.2] as const, curl = { from: .5, full: 1.5 } as const
/** Seconds for the lens to come in again. */
const homeward = 3.2
const drop = { hang: .55, still: .42, fall: .44, look: .10 } as const
/** Between two runs they scurry: whoever plays has nothing to do until they push again. */
const hurry = 1.6
const wideView = view(-2.0, 2.42, 3.5, -2.0, .22, 9.2, 57), doorView = view(-1.15, 2.30, 5.9, -.55, .35, 11.9, 52), lowView = view(-2.45, 1.72, 3.5, -2.60, .62, 9.2, 54)
/** Run 3: beside the way they go, and round with them; then before them, outside at last. It ends where beat 3 begins. */
const beside_ = V(.62, 1.94, 8.9), outside = view(.70, 5.8, 19.4, .02, .20, 12.6, 54)
const home: readonly View[] = [outside, view(.22, 1.54, 12.9, -.45, .70, 8.2, 55), view(.35, 1.78, 9.7, -2.9, .80, 9.5, 54), corner]

interface Move {
  /** Along it; back: with the bucket behind. */
  way?: Way
  back?: boolean
  /** On the spot, so far round: minus is by the manger, plus by the window. */
  by?: number
  secs?: number
  /** Metres a second, by itself. Without it his key drives. */
  auto?: number
  /** The lane it clears on the way. */
  clears?: number
  wait?: number
}
const way = (...posts: Post[]) => new Way(posts)
/** From the ramp into the room for the next run, and the run itself: down towards the lens, round, and up to the ramp again. */
const runs: readonly (readonly [readonly Move[], readonly Move[]])[] = [
  [
    [{ way: way([.53, 13.25, -pi], [.15, 11.4, -2.5], [-1.38, 9.75, -pi]), auto: 3.0, clears: 3 }, { way: way([-1.38, 9.75, -pi], [-1.38, 6.30, -pi]), clears: 3 }, { by: -pi, secs: .75 }, { way: way([-1.38, 6.30, 0], [-1.42, 8.9, 0], [.53, 11.4, 0], [.53, 12.42, 0]) }],
    [{ way: way([-.53, 13.25, -pi], [-1.5, 11.0, -2.1], [-3.0, 10.1, -2.0], [-4.02, 8.9, -pi]), auto: 3.3, clears: 0 }, { way: way([-4.02, 8.9, -pi], [-4.02, 6.30, -pi]), clears: 0 }, { by: -pi, secs: .75 }, { way: way([-4.02, 6.30, 0], [-3.4, 8.3, .45], [-1.3, 10.4, .8], [-.53, 11.7, 0], [-.53, 12.42, 0]) }],
  ], [
    [{ wait: .40 / hurry }, { way: way([.53, 12.42, pi], [.53, 10.75, pi]), back: true, auto: 2.6 * hurry }, { by: -pi / 2, secs: .3 / hurry }, { way: way([.53, 10.75, -pi / 2], [-1.0, 10.8, -pi / 2], [-2.10, 9.75, -pi]), auto: 3.2 * hurry, clears: 2 }, { way: way([-2.10, 9.75, -pi], [-2.10, 6.30, -pi]), clears: 2 }, { by: -pi, secs: .8 }, { way: way([-2.10, 6.30, 0], [-1.7, 8.8, .4], [.53, 11.4, 0], [.53, 12.42, 0]) }],
    [{ way: way([-.53, 12.42, pi], [-.53, 10.75, pi]), back: true, auto: 2.6 * hurry }, { by: -pi / 2, secs: .3 / hurry }, { way: way([-.53, 10.75, -pi / 2], [-2.2, 10.65, -1.7], [-3.28, 9.35, -pi]), auto: 3.2 * hurry, clears: 1 }, { way: way([-3.28, 9.35, -pi], [-3.28, 6.30, -pi]), clears: 1 }, { by: pi, secs: .8 }, { way: way([-3.28, 6.30, 0], [-3.05, 8.4, .15], [-1.28, 10.62, .8], [-.53, 11.8, 0], [-.53, 12.42, 0]) }],
  ], [
    // Here they change sides, for the lens looks the other way: Aron Máni stays on the left of the picture.
    [{ wait: .75 / hurry }, { way: way([.53, 12.42, pi], [.53, 10.75, pi]), back: true, auto: 2.8 * hurry }, { by: -pi / 2, secs: .3 / hurry }, { way: way([.53, 10.75, -pi / 2], [-.9, 10.1, -2.2], [-1.75, 8.4, -pi], [-1.75, 6.4, -pi], [-1.25, 4.95, -1.5 * pi], [-.60, 4.85, -1.5 * pi]), auto: 4.0 * hurry }, { by: -pi / 2, secs: .32 / hurry }, { way: way([-.53, 4.85, pi], [-.53, 4.35, pi]), back: true, auto: 1.6 * hurry }, { way: way([-.53, 4.35, 0], [-.53, 12.42, 0]), clears: 4 }],
    [{ way: way([-.53, 12.42, pi], [-.53, 10.75, pi]), back: true, auto: 2.8 * hurry }, { by: -pi / 2, secs: .3 / hurry }, { way: way([-.53, 10.75, -pi / 2], [-1.4, 9.95, -2.5], [-1.85, 8.4, -pi], [-1.85, 6.4, -pi], [-.95, 4.9, -1.5 * pi], [.45, 4.85, -1.5 * pi]), auto: 4.0 * hurry }, { by: -pi / 2, secs: .32 / hurry }, { way: way([.53, 4.85, pi], [.53, 4.35, pi]), back: true, auto: 1.6 * hurry }, { way: way([.53, 4.35, 0], [.53, 12.42, 0]), clears: 5 }],
  ], [
    [{ wait: .3 }, { way: way([-.53, 12.42, pi], [-.58, 11.05, pi]), back: true, auto: 2.4 }, { by: -pi / 2, secs: .35 }, { way: way([-.58, 11.05, -pi / 2], [atLump[0].x, atLump[0].z, -pi / 2]), auto: 2.4 }],
    [{ wait: .25 }, { way: way([.53, 12.42, pi], [.45, 10.3, pi]), back: true, auto: 2.8 }, { by: -2.2, secs: .3 }, { way: way([.45, 10.3, -2.2], [-1.9, 8.75, -1.9], [-3.35, 8.5, -1.75]), auto: 3.2 }, { by: 1.75, secs: .45 }, { way: way([-3.35, 8.5, 0], [atLump[1].x, atLump[1].z, 0]), auto: 1.6 }],
  ],
]
/** How long the keys drive in a run: both are as quick, however far each has to go. */
const far = runs.map(r => r.map(list => list.reduce((s, m) => s + (m.auto || !m.way ? 0 : m.way.long), 0)))

class Pusher extends Rider {
  readonly wave: Wave
  /** The heap that has swallowed him: a picture only, his litres stay in the wave. */
  readonly cover: Heap
  list: readonly Move[] = []
  i = 0
  s = 0
  t = 0
  /** Seconds he has held it in one go, metres pushed in this run. */
  grip = 0
  gone = 0
  /** 0 the wave is ahead of him, 1 only a heap with a head. */
  swallowed = 0
  whirl = 0
  spin = 1
  /** Once a visit he comes out of it by himself, at the turn at the end of the lane: now he knows what letting go does. */
  flung = false
  /** The wall stands before him: he and his lamps look over it, 0 to 1. */
  tower = 0
  private winks = false
  done = false
  over = -1
  private from = 0
  private readonly p = { x: 0, z: 0, yaw: 0 }
  private swept = -99
  constructor(who: Who, work: Work) {
    super(who, work)
    this.wave = new Wave(work.paint, 1.18, 2.3 + who * 4.1)
    this.cover = work.big[who]
    work.house.root.add(this.wave.mesh)
  }
  begin(list: readonly Move[]) { this.list = list; this.i = 0; this.next(0); this.done = false; this.over = -1; this.grip = this.gone = 0; this.wave.hang = 0; this.wave.stand = 0; this.wave.went = 0; this.wave.millilitres = 0 }
  private next(i: number) { this.i = i; this.s = this.t = 0; this.swept = -99; const m = this.list[i]; if (m?.by !== undefined) this.from = this.yaw; if (!m) this.done = true }
  get move(): Move | undefined { return this.list[this.i] }
  /** His key drives now. */
  get his() { const m = this.move; return !!m && !m.auto && m.wait === undefined && this.i > 0 && this.list.slice(0, this.i).some(q => q.auto) && (m.way ? true : !this.list[this.i + 1]?.auto) }
  /** The last stretch with the wave before him. */
  get leaving() { return this.his && this.i === this.list.length - 1 }
  advance(dt: number, go: number, beat: Loaders) {
    const m = this.move
    if (!m) return
    this.t += dt
    if (m.wait !== undefined) { if (this.t >= m.wait) this.next(this.i + 1); return }
    if (m.by !== undefined) {
      const auto = !this.his
      if (!auto) this.t -= dt * (1 - Math.min(1, go))
      this.yaw = this.from + m.by * soft(this.t / m.secs!); this.pace *= .9
      if (this.t >= m.secs!) this.next(this.i + 1)
      return
    }
    const w = m.way!, want = m.auto ? m.auto * clamp((w.long - this.s) * 1.6 + .30, 0, 1) * clamp(this.t * 4 + .25) : go, k = 1 - Math.exp(-dt * (want > Math.abs(this.pace) ? 5 : 11))
    this.pace += (want - this.pace) * k
    const ds = Math.min(this.pace * dt, w.long - this.s)
    this.s += ds; this.roll(m.back ? -ds : ds)
    if (!m.auto) { this.gone += ds; this.wave.went += ds }
    w.read(this.s, this.p)
    this.x = this.p.x; this.z = this.p.z; this.yaw = m.back ? this.p.yaw + pi : this.p.yaw
    if (Math.abs(this.yaw) > 2 * pi) this.yaw -= Math.sign(this.yaw) * 2 * pi
    if (m.clears !== undefined) {
      const c = Math.cos(this.yaw), z = this.z + edge * c, last = this.s >= w.long - 1e-3
      if (Math.abs(z - this.swept) > .035 || last) { this.swept = z; const [x0, x1] = lane(m.clears); this.dig(beat, x0, x1, c, last ? c < 0 ? muck.back - .1 : 9.5 : z) }
    }
    if (this.s >= w.long - 1e-4 && !(m === this.list[this.list.length - 1] && this.his)) this.next(this.i + 1)
    else if (this.s >= w.long - 1e-4) this.arrived = true
  }
  arrived = false
  /** Seconds since his key was down. */
  since = 9
  private dig(beat: Loaders, x0: number, x1: number, c: number, z: number) {
    const ml = this.work.house.layer.sweep(x0, x1, c < 0 ? z : muck.back - .1, c < 0 ? 9.5 : z)
    if (ml) beat.dig(this.who, ml)
  }
  /** The heap over him. Two lamps on stalks look out of it, and his head with a cap of muck. */
  dress(dt: number) {
    const { cover, wave, work } = this, u = soft(this.swallowed)
    wave.mesh.position.set(this.x + Math.sin(this.yaw) * (edge - .04), this.work.house.foot(this.x, this.z) - floor, this.z + Math.cos(this.yaw) * (edge - .04)); wave.mesh.rotation.y = this.yaw
    if (wave.mesh.visible || wave.millilitres) wave.update(dt)
    // It comes from the bucket, over the bonnet and over his knees.
    cover.grow(u < .02 ? 0 : mix(.10, 1, u), true)
    this.at(0, 0, mix(.85, -.02, u), cover.root.position); cover.root.position.y += .03 * Math.abs(Math.sin(this.wave.went * 5)) * u; cover.root.rotation.y = this.yaw
    if (u > .02) cover.push(0, 0, this.pace * 1.2 * Math.sin(this.wave.went * 4))
    cover.update(dt)
    const peek = Math.max(soft((this.swallowed - .45) / .4), this.tower), much = this.whirl ? .12 : Math.max(.12, this.swallowed)
    this.peek = peek; this.rise = (this.who ? .0 : .08) * u + (this.who ? .10 : .48) * this.tower
    // Once they are out they blink.
    if (peek < .5) this.winks = true; else if (this.winks && peek > .98) { this.winks = false; this.blinks = -.35 }
    if (Math.abs(much - this.covered) > .01 || much !== this.covered && (much === .12 || much === 1)) work.stains[this.who].cover(this.covered = much)
  }
  private covered = -1
  dispose() { this.wave.dispose() }
}

interface Falling { t: number, ml: number, lumps: Lump[], from: T.Vector3[], to: T.Vector3[], strong: number, loud: number }

export class Loaders implements Beat {
  private visit!: Visit
  private house!: House
  private work!: Work
  private men!: readonly [Pusher, Pusher]
  private wall!: Wave
  private readonly lens_ = new Glide()
  private clock = 0
  private run = 0
  /** The two waves have become one wall: seconds ago. */
  private joined = -1
  /** 0 they look out over it, 1 it stands higher than both. */
  private grown = 0
  private readonly falling: Falling[] = []
  private readonly gazes = [V(), V()] as const
  private readonly a = V()
  private wasHeld = [false, false]
  private ended = 0
  private home_ = 0

  ready(visit: Visit) {
    if (this.work) return
    this.house = visit.house as House; this.work = this.house.work
    this.men = [new Pusher(0, this.work), new Pusher(1, this.work)]
    this.wall = new Wave(this.work.paint, 2.32, 7.7); this.wall.boost = 1.34
    this.house.root.add(this.wall.mesh)
    for (const o of [this.wall.mesh, ...this.men.map(m => m.wave.mesh)]) this.house.light.dress(o)
  }
  enter(visit: Visit, _litresIn: Balance) {
    this.visit = visit; this.ready(visit)
    const { house, work } = this
    house.inside(true); house.open(0); house.faces(0); house.strewn = 0; house.dim = 1; house.layer.reset('loaders')
    work.away(); work.corner(true, lump.young); work.heard(visit.sound)
    this.clock = this.ended = this.home_ = 0; this.back_ = -1; this.run = 0; this.joined = -1; this.falling.length = 0; this.wasHeld = [false, false]
    for (const m of this.men) { m.put(m.who ? -.53 : .53, 13.25, pi); m.show(false); m.swallowed = m.whirl = m.tower = 0; m.flung = m.arrived = false; m.begin(runs[0][m.who]) }
    work.boots()
    this.wall.millilitres = 0; this.wall.hang = 0
    this.lens_.set(wideView)
    visit.sound.door()
  }
  other(m: Pusher) { return this.men[m.who ? 0 : 1] }
  /** Off the floor into his wave. */
  dig(who: Who, ml: number) {
    const { litres } = this.visit, to = who ? 'tool1' : 'tool0'
    let got = litres.move('floor1', to, ml)
    if (got < ml - 1) got += litres.move('floor0', to, ml - got)
    return got
  }

  /** The last way home they drive by themselves. */
  sign() { return this.run === 3 ? 'none' as const : undefined }

  // ---------- one tick ----------
  step(dt: number, hands: Hands): 'playing' | 'complete' {
    this.clock += dt
    if (this.clock > .75) for (const m of this.men) { if (this.run < 3) this.drive(m, hands[m.who], hands[this.other(m).who], dt); else m.advance(dt, 0, this) }
    this.fall(dt)
    if (this.run === 2) this.join()
    if (this.men.every(m => m.over > drop.hang + drop.still + drop.fall + drop.look + (this.run === 2 ? .7 : 0)) && !this.falling.length && this.run < 3) {
      this.run++
      // Nobody sees the corner now: it has risen, like dough.
      if (this.run === 2) this.work.corner(true)
      if (this.run === 3) this.sweepUp()
      for (const m of this.men) { m.arrived = false; m.begin(runs[this.run][m.who]) }
      this.joined = -1
    }
    if (this.run === 3 && (this.home_ += dt) > homeward + 1.1 && this.men.every(m => m.done)) this.ended += dt
    return this.ended > .35 ? 'complete' : 'playing'
  }
  private drive(m: Pusher, hand: Hand, mate: Hand, dt: number) {
    const { run } = this, o = this.other(m)
    // Quick taps drive as well: it rolls on for a moment.
    m.since = hand.held ? 0 : m.since + dt
    const held = hand.held || (hand.works || m.since < .42) && m.swallowed < .35
    if (m.over >= 0) { this.tipOver(m, dt); if (hand.pressed && !hand.assisted && m.over > 1.6) this.hop(m); return }
    if (!m.his) { if (hand.pressed && !hand.assisted) this.hop(m); m.pull += (.45 - m.pull) * (1 - Math.exp(-dt * 6)); m.advance(dt, 0, this); return }
    // Let go: it stops, the wave quivers and he nods. Swallowed, he whirls out of it.
    if (this.wasHeld[m.who] && !held) { m.wave.knock(); m.jolt = 1; this.wall.knock(); if (m.swallowed > .35) this.whirl(m) }
    this.wasHeld[m.who] = held
    m.grip = held && !m.whirl ? m.grip + dt : 0
    // Whoever only holds would never see it: at the end of the lane it whirls out by itself, once.
    if (run === 1 && !m.whirl && !m.flung && m.swallowed > .35 && m.move?.by !== undefined) { this.whirl(m); m.spin = Math.sign(m.move.by) }
    if (m.whirl) { m.whirl = Math.max(0, m.whirl - dt); m.pace *= .8; if (m.move?.by !== undefined) m.advance(dt, 1, this); if (!m.whirl) { m.hop(.12); this.visit.sound.tick(m.who); m.cheer = 1.6 }; return }
    // How fast: both runs take as long, and whoever is behind is drawn up beside.
    const whole = far[run][m.who], base = whole / push[run], ahead = m.gone / whole - o.gone / far[run][o.who]
    let go = held ? base * clamp(1 - ahead * (run === 2 ? 5 : 1.4), run === 2 ? .15 : .55, 1.35) * mix(1.12, .94, m.gone / whole) : 0
    if (run === 2 && this.joined >= 0) go = base * (+held + +(mate.works || o.since < .42)) / 2 * clamp(1 - ahead * 9, .4, 1.6)
    // Down towards whoever plays the heap with a head and two lamps takes its time: that is the picture.
    if (run === 1 && !m.flung && m.swallowed > .5) go *= .70
    if (this.blocked(m, o)) go = 0
    m.pull += ((held ? 1 : .1) - m.pull) * (1 - Math.exp(-dt * 7))
    m.advance(dt, go, this)
    const share = clamp(m.gone / whole * 2.6), old = m.swallowed
    m.wave.stand += ((run ? 1 : .62) * share * (held ? 1 : .72) - m.wave.stand) * (1 - Math.exp(-dt * 4))
    if (run === 1) {
      const want = held ? clamp((m.grip - curl.from) / (curl.full - curl.from)) * clamp(m.gone / 1.1) : 0
      m.swallowed = want > m.swallowed ? want : m.swallowed
      if (old < .6 && m.swallowed >= .6) { this.visit.sound.schlupp(m.who, 1); m.cover.knock(1); m.cheer = 9 }
    }
    if (m.arrived && (run < 2 || o.arrived)) this.over(m)
  }
  private hop(m: Pusher) { if (m.hop()) this.visit.sound.tick(m.who) }
  /** Nobody drives into the other: whoever has him close ahead waits. */
  private blocked(m: Pusher, o: Pusher) {
    if (this.run === 2 || o.over >= 0) return false
    const x = o.x - m.x, z = o.z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw), ahead = x * s + z * c, beside = Math.abs(x * c - z * s), back = -(x * Math.sin(o.yaw) + z * Math.cos(o.yaw))
    return ahead > .2 && ahead < 1.9 && beside < .85 && !(back > .2 && m.who === 0)
  }
  private whirl(m: Pusher) {
    const { work, visit } = this
    m.whirl = .62; m.flung = true; m.spin = m.who ? -1 : 1; m.swallowed = 0; m.grip = 0
    m.at(0, .55, 0, this.a)
    work.spray(m.x, this.a.y, m.z, 22, 3.2, .15); work.spray(m.x, floor + 1, m.z, 10, 1.3, .16, 1.4)
    for (let k = 0; k < 6; k++) { const a = 1.05 * k + .4, far = .95 + .45 * (k % 3) / 2, x = clamp(m.x + Math.sin(a) * far, -4.45, .75) - m.x; work.fling(m.x, .6, m.z, x, Math.cos(a) * far, 1.9 + .3 * (k % 2), .34 + .07 * (k % 3), 2.4) }
    work.steam.puff(this.a, 1)
    visit.sound.splat(.9, m.who ? .3 : -.3)
    this.house.shake(.7); this.lens_.hit(1)
  }

  // ---------- over the ramp ----------
  private over(m: Pusher) { m.over = 0; m.pace = 0; m.pull = .1; this.wasHeld[m.who] = false }
  private tipOver(m: Pusher, dt: number) {
    const { visit, run, wall } = this, was = m.over, t = m.over += dt, pair = run === 2, wave = pair ? wall : m.wave, first = !pair || m.who === 0, at = (s: number) => was < s && t >= s
    const hang = clamp(t / drop.hang)
    if (t < drop.hang + drop.still) {
      if (first) { wave.hang = .52 * soft(hang) + .03 * Math.sin(t * 9) * hang; wave.stand = 1 }
      m.tip = .55 * soft(hang); m.jolt = Math.max(m.jolt, .5 * hang)
      // What lay on him goes over the edge with it.
      if (m.swallowed) m.swallowed = Math.max(0, m.swallowed - dt * 2.6)
    }
    if (at(drop.hang) && first) visit.sound.silence(drop.still + drop.fall - .02)
    if (at(drop.hang + drop.still)) {
      m.swallowed = 0; m.tip = 1
      if (first) this.letGo(m, pair)
    }
    if (t > drop.hang + drop.still + drop.fall) { const u = t - drop.hang - drop.still - drop.fall; m.rear = -.16 * settle(u, 1.8, 1.1) * (pair ? 1.7 : 1); m.tip = clamp(1 - (u - .35) * 3); m.lift = .12 * clamp(1 - u) }
  }
  private letGo(m: Pusher, pair: boolean) {
    const { visit: { litres }, work, run } = this, wave = pair ? this.wall : m.wave, from: ('tool0' | 'tool1')[] = pair ? ['tool0', 'tool1'] : [m.who ? 'tool1' : 'tool0']
    // The last wave has the crumbs as well.
    if (run === 2) { litres.all('floor0', 'tool0'); litres.all('floor1', 'tool0'); this.house.layer.reset('none') }
    let ml = 0
    for (const f of from) ml += litres.all(f, 'air')
    const n = pair ? 2 : 1, f: Falling = { t: 0, ml, lumps: [], from: [], to: [], strong: pair ? 5 : run ? 3.4 : 2.7, loud: pair ? 3.2 : run ? 2.6 : 2.2 }
    for (let k = 0; k < n; k++) {
      const l = work.lump(), side = pair ? k ? -.42 : .42 : 0
      l.size(ml / n * (pair ? 1.25 : 1)); l.knock(1); l.fresh()
      f.lumps.push(l); f.from.push(V((pair ? 0 : m.x) + side, floor + .12, 13.95)); f.to.push(V((pair ? into[1].x : mix(m.x, into[1].x, .5)) + side, into[1].y + .1, into[1].z + .1 * k))
    }
    this.falling.push(f)
    wave.millilitres = 0; wave.hang = 0; wave.stand = 0; wave.update(0)
    for (const q of this.men) if (pair) { q.wave.millilitres = 0; q.wave.update(0) }
  }
  private fall(dt: number) {
    const { falling, visit, work, house } = this
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i], u = clamp((f.t += dt) / drop.fall)
      f.lumps.forEach((l, k) => { l.mesh.position.lerpVectors(f.from[k], f.to[k], u); l.mesh.position.y = mix(f.from[k].y, f.to[k].y, u * u); l.shape(up, 1 + .45 * Math.sin(pi * u), 1) })
      if (u < 1) continue
      falling.splice(i, 1)
      visit.litres.move('air', 'bed1', f.ml)
      for (const l of f.lumps) { work.yard.crown(l.mesh.position, f.strong, (_x, z) => z > 13.5 ? into[1].y - .1 : floor); work.steam.puff(l.mesh.position, 1.4); work.free(l) }
      // The wall throws a second crown, higher, back over the ramp and up to the lens.
      if (f.lumps.length > 1) for (let k = 0; k < 14; k++) { const a = 2.4 * k; work.yard.toss(this.a.set(into[1].x + .8 * Math.sin(a), into[1].y + .1, into[1].z + .3 * Math.cos(a)), .9 * Math.sin(a), 4.9 + .9 * Math.sin(k * 1.7), .7 * Math.cos(a) + .5, .16 + .07 * Math.sin(k * 2.3), () => into[1].y) }
      visit.sound.splat(f.loud, .1); visit.sound.springs(1, f.strong > 4 ? 1 : .75)
      visit.fleet.impact(1, f.strong)
      house.shake(f.strong * .8); this.lens_.hit(f.strong * .8)
      for (const m of this.men) if (m.over >= 0) m.cheer = f.strong > 4 ? 2.6 : 1.7
    }
  }
  /** Side by side, the two waves run together and stand up as one. */
  private join() {
    const [a, b] = this.men, { wall } = this, both = a.leaving && b.leaving
    if (this.joined < 0) {
      if (!both || Math.min(a.gone, b.gone) < 2.3 || Math.abs(a.gone - b.gone) > .55) return
      this.joined = this.grown = 0; wall.knock(); wall.stand = .5; wall.went = 0
      this.visit.sound.schlupp(0, 1); this.house.shake(1); this.lens_.hit(1)
      a.cheer = b.cheer = 9
    }
  }
  private sweepUp() { const { litres } = this.visit; for (const p of ['floor0', 'floor1', 'tool0', 'tool1', 'air'] as const) litres.all(p, 'bed1'); this.house.layer.reset('none') }

  // ---------- what is seen ----------
  draw(dt: number) {
    const { men, house, work, visit: { litres, sound }, wall, clock, run } = this
    house.open(clamp((clock - .55) / .8))
    const one = this.joined >= 0 && run === 2
    if (one) {
      this.joined += dt
      if (men[0].over < drop.hang + drop.still) {
        const z = (men[0].z + men[1].z) / 2
        wall.millilitres = litres.of('tool0') + litres.of('tool1'); 
        // First they look out over it; then it grows up before their noses.
        const grown = soft(((men[0].gone + men[1].gone) / (far[2][0] + far[2][1]) - .55) / .25)
        if (this.grown < .5 && grown >= .5) { wall.knock(); sound.schlupp(1, 1) }
        this.grown = grown
        wall.stand += (mix(.30, 1, grown) - wall.stand) * (1 - Math.exp(-dt * 2.6))
        wall.mesh.position.set(0, house.foot(0, z) - floor, z + edge - .04); wall.went = (men[0].wave.went + men[1].wave.went) / 2
      }
    }
    if (one || wall.mesh.visible) wall.update(dt)
    // As long as the wall stands two faces and four lamps look over it at whoever plays.
    const tower = one && men[0].over < drop.hang + drop.still + drop.fall + .3 ? soft(this.joined / .5) : 0
    for (const m of men) {
      m.tower += (tower - m.tower) * (1 - Math.exp(-dt * 8))
      if (clock > .8 && !m.loader.root.visible) m.show(true)
      m.wave.millilitres = one || run === 3 || m.over >= drop.hang + drop.still ? 0 : litres.of(m.who ? 'tool1' : 'tool0')
      const spin = m.whirl ? m.spin * 2 * pi * (1 - soft(m.whirl / .62)) : 0
      this.gaze(m)
      // Out of the heap he looks round for whoever plays, also when he drives away.
      const round = Math.atan2(work.eye.x - m.x, work.eye.z - m.z) - m.yaw, side = Math.atan2(Math.sin(round), Math.cos(round))
      m.bearing = m.swallowed > .5 && Math.abs(side) > 1 ? { twist: Math.sign(side) * .9, quick: true } : {}
      m.arms = m.cheer > 0 && m.over > drop.hang + drop.still + drop.fall ? 1 : 0
      m.dress(dt); m.draw(dt, spin)
      const rolling = Math.min(1, Math.abs(m.pace) / 2.2), pushing = m.his && m.over < 0 && m.pace > .2
      sound.motor(m.who, 'loader', clock < .8 ? 0 : .15 + .85 * m.pull * +(m.over < 0)); sound.wheel(m.who, rolling * .5); sound.scrape(m.who, pushing ? .7 : 0)
    }
    this.look(dt)
    work.eye.copy(this.lens_.now.eye)
    house.sag(litres.share('bed0'), dt)
    work.update(dt); work.shade()
  }
  private gaze(m: Pusher) {
    const { run } = this, g = this.gazes[m.who], fallen = m.over > drop.hang
    if (m.tower > .5 && !fallen || m.cheer > 0 && !fallen || m.over > drop.hang + drop.still + drop.fall + (run === 2 ? .1 : .35)) g.copy(this.lens_.now.eye)
    else if (fallen) g.set(m.x, -.3, 14.6)
    else m.at(0, .55, 2.1, g)
    m.look = this.house.root.localToWorld(g)
  }
  private readonly want: View = view(0, 0, 0, 0, 0, 0, 50)
  private look(dt: number) {
    const { men: [a, b], want, run } = this, blend = (p: View, q: View, u: number) => { want.eye.lerpVectors(p.eye, q.eye, u); want.aim.lerpVectors(p.aim, q.aim, u); want.fov = mix(p.fov, q.fov, u) }
    if (run < 2) this.way_ = 0; else this.way_ += dt
    if (run === 3) {
      // In again behind them, and round to the corner where the last of it sits.
      if (this.back_ < 0) this.back_ = 0
      this.back_ += dt
      const s = 3 * soft(clamp((this.back_ - .7) / homeward)), k = Math.min(2, Math.floor(s))
      blend(home[k], home[k + 1], s - k)
      // From high up outside it is down under the lintel long before it gets there.
      if (!k) want.eye.y = mix(home[0].eye.y, home[1].eye.y, soft(clamp(s * 1.6)))
      this.lens_.to(want, dt, 4.2)
    } else if (run === 2) {
      this.back_ = -1
      const both = a.leaving && b.leaving || a.over >= 0 || b.over >= 0, z = (a.z + b.z) / 2
      if (!both) {
        // It stands by the manger and turns with them as they pass.
        want.eye.copy(beside_); want.fov = 57
        want.aim.set((a.x + b.x) / 2, .60, z)
        const x = want.aim.x - beside_.x, y = want.aim.z - beside_.z, far = Math.hypot(x, y) || 1, k = Math.max(1, 2.2 / far)
        want.aim.x = beside_.x + x * k; want.aim.z = beside_.z + y * k
        this.lens_.to(want, dt, 3.0)
      } else {
        const ahead = z + 4.55, u = soft((z - 4.35) / 1.6), v = soft((ahead - 13.0) / 3.2), fallen = a.over > drop.hang + drop.still ? soft((a.over - drop.hang - drop.still - drop.fall - .15) / .6) : 0
        // Through the door and as long as the lintel is between them it stays low; when they come out on the ramp it rises, and moves over so that the blue load does not fill the picture.
        want.eye.set(mix(mix(beside_.x, 0, u), .85, soft((ahead - 13.2) / 2.6)), mix(mix(beside_.y, 1.84, u), outside.eye.y, soft((z - 11.55) / .87)), Math.min(outside.eye.z, ahead + .4 * soft((z - 11) / 1.2)))
        want.aim.set(.22 * v, mix(mix(.62, .18, v), .72, fallen), z + mix(.3, .55, v))
        want.fov = mix(57, outside.fov, v)
        this.lens_.to(want, dt, 5.5)
      }
    } else {
      // Down to where the waves are, and over to the ramp with whoever is first there.
      const rise = (m: Pusher) => m.over >= 0 ? 1 : m.leaving ? soft(m.s / m.move!.way!.long * 1.5 - .35) : 0, u = this.clock < 2.4 ? 0 : (rise(a) + rise(b)) / 2
      blend(run ? lowView : wideView, doorView, u)
      this.lens_.to(want, dt, run ? 2.5 : 1.9)
    }
  }
  private way_ = 0
  private back_ = -1
  lens(out: View) { this.lens_.put(this.house, out) }

  // ---------- its end ----------
  private settle_() {
    this.sweepUp()
    for (const f of this.falling) for (const l of f.lumps) this.work.free(l)
    this.falling.length = 0; this.wall.millilitres = 0; this.wall.hang = 0; this.wall.update(0)
    for (const m of this.men) { m.wave.millilitres = 0; m.wave.hang = 0; m.wave.update(0); m.swallowed = m.whirl = 0; m.cover.grow(0, true); m.cover.update(0) }
  }
  leave() {
    this.settle_()
    const { sound } = this.visit
    for (const w of both) { sound.motor(w, 'loader', 0); sound.wheel(w, 0); sound.scrape(w, 0) }
    return this.visit.litres.now()
  }
  skip() { this.settle_(); return this.visit.litres.now() }
  dispose() { if (this.work) { for (const m of this.men) m.dispose(); this.wall.dispose() } }
}
