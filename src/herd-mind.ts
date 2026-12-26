import { lots } from './creatures/flock'

// The mind of a flock. Eighty sheep that see, startle, pass a fright on to each
// other, stay with their friends, follow the one in front and pour through a gap.
// It knows nothing of pictures: a mission tells it what frightens them and where
// the walls are, moves it on, and reads where everybody went (herd-body.ts draws it).
//
// Metres and seconds of the valley. A sheep looks along (sin yaw, cos yaw).
// Rule of the house: nothing that drives or flies ever touches one of them.

export type Kind = 'ewe' | 'lamb' | 'ram' | 'leader'
export type Act = 'perch' | 'graze' | 'stand' | 'lie' | 'go' | 'balk' | 'wade' | 'play' | 'charge' | 'kept'
/** Something they keep away from: a quad, a drone, a dog, a bus. */
export interface Threat {
  x: number; z: number; vx: number; vz: number
  /** Metres at which they begin to mind it when it stands still, and how much, 0 to 1. */
  reach: number; force: number
  /** Half its breadth: nobody is ever nearer than this and half a metre more. */
  half?: number
}
/** A straight piece of wall or fence. Over a low one they jump, one after the other. */
export interface Wall { ax: number; az: number; bx: number; bz: number; low?: number; open?: boolean }
/** A place to cross water: from the near bank to the far one. They stop here until the first one jumps. */
export interface Ford {
  ax: number; az: number; bx: number; bz: number
  /** Half the breadth of the lane they swim in. */
  half: number
  /** How far the stream carries them on the way, metres to the right as they swim. */
  drift?: number
  /** Seconds between one and the next. */
  every: number
  open: boolean
}
export interface Ground2 { height(x: number, z: number): number; wet?(x: number, z: number): boolean }
/** Those that stand together. Two that meet become one. */
export interface Band {
  /** For counting. */
  now?: Float64Array
  x: number; z: number; vx: number; vz: number
  /** How many, and the distance within which three in four of them stand. */
  n: number; r: number
  /** They run there together, without anybody behind them. pace in metres a second. */
  errand?: { x: number; z: number; pace: number; near: number; /** A lane on the way: whoever is not through goes to its mouth first. dx, dz point through it, half is half its breadth. */ gate?: { x: number; z: number; dx: number; dz: number; half: number } }
}
/** What just happened to one of them, for ears, water and dust. */
export interface News { what: 'bleat' | 'leap' | 'land' | 'splash' | 'shore' | 'bolt' | 'back' | 'startle' | 'butt' | 'kept'; id: number; force: number }

const turn = 2 * Math.PI
export const angle = (a: number) => a - turn * Math.round(a / turn)
const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
const pull = 11

/** One of them. */
export class Sheep {
  x = 0; z = 0; vx = 0; vz = 0; yaw = 0
  /** How far along its own nose it goes, metres a second. */
  pace = 0
  /** 0 at ease, 1 beside itself. It jumps from one to the next. */
  fear = 0
  /** Head up, ears forward: something is going on over there. */
  heed = 0
  seenX = 0; seenZ = 0
  act: Act = 'graze'
  until = 0
  /** Metres off the ground in a jump, and the speed of it. */
  air = 0; vy = 0
  /** A lamb's stiff-legged hop: no legs tucked in. */
  stiff = false
  wet = 0; dry = 0; shake = 0; mud = 0
  /** Seconds until the great shake reaches it, or 0. */
  quake = 0
  /** Seconds it still runs off on its own, and where to. */
  bolt = 0; boltYaw = 0
  /** Out on its own, and since when. */
  astray = false; alone = 0
  /** Across the ford already. */
  over = false
  /** Its way through the water, 0 to 1. */
  swim = 0; laneX = 0
  /** How fast it goes when it charges, metres a second. */
  rush = 8.4
  /** Up on whose back it stands, and how far up it is, 0 to 1. Lambs do that. */
  host = -1; up = 0
  /** Scrapes the ground, 0 to 1. */
  paw = 0
  /** Seconds until it jumps for joy in its pen, or 0. */
  pop = 0
  /** How quick it is on its way to its place in the pen. */
  haste = 1
  /** In which part of the pen it is kept, or -1. */
  kept = -1; keptX = 0; keptZ = 0; viaX = NaN; viaZ = NaN
  /** Where it was put to graze. */
  homeX = 0; homeZ = 0
  group = 0
  /** Its size against a grown ewe, and half its breadth. */
  size = 1; half = .42
  private cry = 0
  constructor(readonly id: number, readonly kind: Kind, readonly friend: number, readonly seed: number, readonly coat: string) {
    this.size = kind === 'lamb' ? .66 + .1 * seed : kind === 'ram' ? 1.2 : kind === 'leader' ? 1.12 : .95 + .12 * seed
    this.half = .43 * this.size
    this.yaw = seed * turn
    this.cry = 2 + 14 * seed
  }
  /** Counts down to its next word. */
  speaks(dt: number, eager: number, again: number) {
    this.cry -= dt * eager
    if (this.cry > 0) return false
    this.cry = again
    return true
  }
}

export interface Members { count?: number; seed?: number; lambs?: number; rams?: number; /** The coat of each, by its number, instead of a drawn one. */ coats?: readonly string[]; groups?: readonly { x: number; z: number; count: number; spread?: number }[] }
// More than half are white, as in the valley.
const colours = ['white', 'clean', 'white', 'clean', 'grey', 'white', 'clean', 'black', 'brown', 'badger', 'mouflon', 'white', 'piedBrown', 'hooded', 'darkMouflon', 'white', 'clean', 'black', 'white', 'clean']
/** Some have a blaze and white socks. */
const kinds: Readonly<Record<string, readonly string[]>> = { black: ['black', 'blackBlaze', 'blackSocks'], brown: ['brown', 'brownBlaze'], grey: ['grey', 'greyBlaze'] }
export const isWhite = (coat: string) => coat === 'white' || coat === 'clean'
/** The three heaps they are sorted into at the end. */
export const heapOf = (coat: string): 0 | 1 | 2 => isWhite(coat) ? 0 : /^(black|grey|dark|hooded)/.test(coat) ? 1 : 2

export class Flock {
  readonly sheep: Sheep[] = []
  readonly threats: Threat[] = []
  readonly walls: Wall[] = []
  readonly news: News[] = []
  /** Where they would rather go when they have to go somewhere: the way home. pull 0 to 1. */
  goal?: { x: number; z: number; pull: number; /** A gap on the way: whoever is not through goes there first. dx, dz point through it. */ gate?: { x: number; z: number; dx: number; dz: number } }
  ford?: Ford
  /** How often one of them runs off on its own: seconds between two, or 0 for never. */
  restless = 0
  clock = 0
  /** Every band by its number, and the one the leader is in. */
  readonly bands: Band[] = []
  middle: Band = { x: 0, z: 0, r: 0, n: 0, vx: 0, vz: 0 }
  private readonly random: () => number
  private spare = 0
  private nextBolt = 14
  private nextJump = 0
  private nextPlay = 9
  private nextClimb = 4
  private readonly fx: Float64Array
  private readonly fz: Float64Array
  private readonly scare: Float64Array
  private readonly note: Float64Array

  constructor(readonly land: Ground2, { count = 80, seed = 7, lambs = .34, rams = 1, coats, groups }: Members = {}) {
    const random = this.random = lots(seed), young = Math.round(count * lambs)
    for (let i = 0; i < count; i++) {
      // The leader is the first, the rams come next. Every lamb keeps to one ewe.
      const kind: Kind = i === 0 ? 'leader' : i <= rams ? 'ram' : i >= count - young ? 'lamb' : 'ewe'
      const friend = kind === 'lamb' ? 1 + rams + (i - (count - young)) % Math.max(1, count - young - rams - 1) : kind === 'ewe' ? clamp(i ^ 1, 1, count - 1) : i
      const drawn = colours[Math.floor(random() * colours.length)], more = kinds[drawn]
      const coat = coats?.[i] ?? (kind === 'leader' ? 'badger' : kind === 'ram' ? 'clean' : more ? more[i % more.length] : drawn)
      this.sheep.push(new Sheep(i, kind, friend, random(), coat))
    }
    this.fx = new Float64Array(count)
    this.fz = new Float64Array(count)
    this.scare = new Float64Array(count)
    this.note = new Float64Array(count)
    this.scatter(groups ?? [{ x: 0, z: 0, count }])
  }
  get leader() { return this.sheep[0] }
  /** Puts them down in groups, everybody at ease. */
  scatter(groups: readonly { x: number; z: number; count: number; spread?: number }[]) {
    let i = 0
    this.bands.length = 0
    for (const g of groups) this.bands.push({ x: g.x, z: g.z, r: 0, n: 0, vx: 0, vz: 0 })
    const order = this.sheep.map(s => s.id)
    // A lamb stands in the group of its mother.
    order.sort((a, b) => this.key(a) - this.key(b))
    groups.forEach((g, group) => {
      const spread = g.spread ?? .95 * Math.sqrt(g.count) + 1.5
      for (let k = 0; k < g.count && i < order.length; k++, i++) {
        const s = this.sheep[order[i]], a = this.random() * turn, r = Math.sqrt((k + .5) / g.count) * spread
        Object.assign(s, { group, x: g.x + r * Math.cos(a + k * 2.4), z: g.z + r * Math.sin(a + k * 2.4), vx: 0, vz: 0, pace: 0, fear: 0, heed: 0, air: 0, vy: 0, act: 'graze', until: this.clock + 1 + 6 * this.random(),
          bolt: 0, host: -1, up: 0, paw: 0, pop: 0, astray: false, alone: 0, over: false, swim: 0, kept: -1, wet: 0, shake: 0, yaw: this.random() * turn })
        s.homeX = s.x
        s.homeZ = s.z
      }
    })
    this.measure()
  }
  private key(i: number) { const s = this.sheep[i]; return s.kind === 'leader' ? -1 : s.kind === 'lamb' ? s.friend * 2 + 1 : i * 2 }

  /** A bang, a horn, a bark: everybody within reach jumps, and the fright runs on through the rest. */
  startle(x: number, z: number, reach: number, force: number) {
    for (const s of this.sheep) {
      if (s.kept >= 0) continue
      const d = Math.hypot(s.x - x, s.z - z)
      if (d > reach) continue
      const k = force * (1 - .55 * d / reach)
      if (k > .55 && s.fear < .45 && s.air === 0 && s.act !== 'wade') { s.vy = 1.3 + 1.1 * s.seed; s.air = 1e-3; s.stiff = s.kind === 'lamb' }
      s.fear = Math.max(s.fear, k)
      s.seenX = x
      s.seenZ = z
      s.heed = 1
      if (k > .5) this.tell('startle', s.id, k)
    }
  }
  /** Somebody whistles: heads up, and nobody minds. */
  hark(x: number, z: number, reach: number) {
    for (const s of this.sheep) if (Math.hypot(s.x - x, s.z - z) < reach) { s.seenX = x; s.seenZ = z; s.heed = Math.max(s.heed, 1) }
  }
  private tell(what: News['what'], id: number, force = 1) { if (this.news.length < 64) this.news.push({ what, id, force }) }

  /** Sends one of the outer ones off on its own. */
  stray(yaw?: number, id?: number) {
    const { middle, sheep } = this
    let best: Sheep | undefined = id === undefined ? undefined : sheep[id], far = 0
    if (!best) for (const s of sheep) {
      if (s.kept >= 0 || s.kind === 'leader' || s.kind === 'ram' || s.bolt > 0 || s.act === 'wade' || s.act === 'balk' || this.bands[s.group] !== middle) continue
      const d = Math.hypot(s.x - middle.x, s.z - middle.z) * (.6 + s.seed)
      if (d > far && d < 30) { far = d; best = s }
    }
    if (!best) return undefined
    const out = Math.atan2(best.x - middle.x, best.z - middle.z)
    best.bolt = 2.6 + 1.6 * best.seed
    best.boltYaw = yaw ?? out + (this.random() - .5) * .9
    best.astray = true
    best.alone = 0
    best.fear = Math.max(best.fear, .5)
    this.tell('bolt', best.id)
    return best.id
  }

  /** Moves everybody on. */
  update(dt: number) {
    this.spare = Math.min(.1, this.spare + dt)
    while (this.spare >= flockStep) { this.spare -= flockStep; this.step(flockStep) }
  }
  private measure() {
    const { sheep, bands } = this
    for (const b of bands) { this.sum(b, 0); b.n = 0 }
    for (const s of sheep) if (s.kept < 0 && !s.astray) { const b = bands[s.group], t = b.now!; b.n++; t[0] += s.x; t[1] += s.z; t[2] += s.vx; t[3] += s.vz }
    for (const b of bands) if (b.n) { const t = b.now!; b.x = t[0] / b.n; b.z = t[1] / b.n; b.vx = t[2] / b.n; b.vz = t[3] / b.n }
    for (const s of sheep) if (s.kept < 0 && !s.astray) { const b = bands[s.group]; b.now![4] += (s.x - b.x) ** 2 + (s.z - b.z) ** 2 }
    for (const b of bands) if (b.n) b.r = Math.sqrt(b.now![4] / b.n) * 1.22
    let home = bands[this.leader.group]
    if (!home.n) for (const b of bands) if (b.n > home.n) home = b
    this.middle = home
    for (const a of bands) if (a !== home && a.n && Math.hypot(a.x - home.x, a.z - home.z) < a.r + home.r + 5) {
      const from = bands.indexOf(a), to = bands.indexOf(home)
      for (const s of sheep) if (s.group === from) s.group = to
      a.n = 0
      a.errand = undefined
      this.joined++
      this.measure()
      return
    }
  }
  private sum(b: Band, v: number) { (b.now ??= new Float64Array(5)).fill(v) }
  /** Bands that have come to the others so far. */
  joined = 0
  /** How uneasy the leader's band is, 0 to 1. */
  get unrest() { let n = 0, f = 0; for (const s of this.sheep) if (s.kept < 0 && !s.over) { n++; f += s.fear } return n ? f / n : 0 }

  private step(dt: number) {
    const { sheep, threats, fx, fz, scare, note, random, middle, goal, ford } = this, n = sheep.length, clock = this.clock += dt
    this.measure()
    fx.fill(0); fz.fill(0); scare.fill(0); note.fill(0)
    // ---- what each of them sees
    for (let i = 0; i < n; i++) {
      const s = sheep[i]
      if (s.kept >= 0) continue
      for (const t of threats) {
        const dx = s.x - t.x, dz = s.z - t.z, d = Math.hypot(dx, dz) + 1e-6, coming = (t.vx * dx + t.vz * dz) / d
        // What comes at them quickly is minded from farther off.
        const reach = t.reach * (1 + clamp(coming / 12, -.25, .8))
        if (d < reach * 3.2 && s.heed < .8 && random() < dt * (d < reach * 1.8 ? 6 : .8)) { s.heed = 1; s.seenX = t.x; s.seenZ = t.z }
        if (d >= reach) continue
        const k = (1 - d / reach), push = t.force * Math.min(1, 1.6 * k)
        // Away from where it will be in a moment, and a little to the side they are on already.
        const px = s.x - t.x - t.vx * .3, pz = s.z - t.z - t.vz * .3, p = Math.hypot(px, pz) + 1e-6
        fx[i] += px / p * push * 7.5
        fz[i] += pz / p * push * 7.5
        if (push > scare[i]) { scare[i] = push; s.seenX = t.x; s.seenZ = t.z }
      }
    }
    // ---- what each of them gets from the others
    for (let i = 0; i < n; i++) {
      const s = sheep[i]
      if (s.kept >= 0 || s.act === 'wade') continue
      let cx = 0, cz = 0, vx = 0, vz = 0, w = 0, most = 0, heard = 0, looks = 0
      for (let j = 0; j < n; j++) {
        if (i === j) continue
        const o = sheep[j]
        if (o.kept >= 0 || o.host === i || s.host === j) continue
        const dx = o.x - s.x, dz = o.z - s.z, d2 = dx * dx + dz * dz
        if (d2 > 196) continue
        const d = Math.sqrt(d2) + 1e-6
        if (d < 5.5) {
          if (o.fear > most) { most = o.fear; looks = j }
          if (o.heed > heard) heard = o.heed
        }
        // The ones ahead count for more than the ones behind.
        const ahead = .55 + .45 * (dx * s.vx + dz * s.vz) / (d * (s.pace + .5)), k = Math.max(.12, ahead) / (3 + d)
        cx += dx * k; cz += dz * k; vx += o.vx * k; vz += o.vz * k; w += k
        const room = (s.half + o.half) * 1.32 + .22
        if (d < room) {
          const k = (room - d) / d * 7
          fx[i] -= dx * k
          fz[i] -= dz * k
        }
      }
      // A fright runs through them like wind over grass: a third of it is lost on the way.
      if (most * .93 > s.fear && most > .12) { s.fear += (most * .93 - s.fear) * (1 - Math.exp(-11 * dt)); if (s.heed < .5) { s.seenX = sheep[looks].seenX; s.seenZ = sheep[looks].seenZ } }
      if (heard > .55 && s.heed < heard * .8 && random() < 7 * dt) { s.heed = heard * .92; s.seenX = sheep[looks].seenX || s.seenX; s.seenZ = sheep[looks].seenZ || s.seenZ }
      const run = Math.max(s.fear, scare[i], this.bands[s.group].errand && s.act !== 'charge' ? .42 : 0)
      if (w > 0) {
        cx /= w; cz /= w; vx /= w; vz /= w
        const together = s.act === 'graze' || s.act === 'lie' || s.act === 'play' ? 0 : .35 + 1.0 * run
        fx[i] += cx * .34 * together + vx * .62 * run
        fz[i] += cz * .34 * together + vz * .62 * run
      }
      // A lamb wants its mother, a ewe her friend.
      const f = sheep[s.friend], fx0 = f.x - s.x, fz0 = f.z - s.z, fd = Math.hypot(fx0, fz0)
      if (f !== s && f.kept < 0 && fd > (s.kind === 'lamb' ? 2.2 : 4) && fd < 60) {
        const k = (s.kind === 'lamb' ? 1.1 : .35) * Math.min(1, fd / 12) / fd * (s.bolt > 0 ? 0 : 1)
        fx[i] += fx0 * k
        fz[i] += fz0 * k
      }
      note[i] = run
    }
    // ---- where they go
    if (this.restless > 0) this.nextBolt = Math.min(this.nextBolt, this.restless * 1.3)
    if (this.restless > 0 && (this.nextBolt -= dt * (middle.r < 14 ? 1 : .4)) < 0 && Math.hypot(middle.vx, middle.vz) > 1.2) {
      this.nextBolt = this.restless * (.7 + .6 * random())
      this.stray()
    }
    if ((this.nextPlay -= dt) < 0) { this.nextPlay = 5 + 8 * random(); this.gambol() }
    if ((this.nextClimb -= dt) < 0) { this.nextClimb = 2.5 + 3 * random(); this.climb() }
    this.nextJump -= dt
    if (ford) this.cross(ford, dt)
    this.elbows(dt)
    for (let i = 0; i < n; i++) this.walk(sheep[i], fx[i], fz[i], Math.max(note[i], scare[i]), scare[i], dt, clock, goal)
  }

  /** A few lambs race each other for the joy of it. */
  private gambol() {
    const calm = this.sheep.filter(s => s.kind === 'lamb' && s.kept < 0 && s.fear < .08 && (s.act === 'graze' || s.act === 'stand' || s.act === 'lie'))
    if (calm.length < 2) return
    const first = calm[Math.floor(this.random() * calm.length)], way = this.random() * turn
    for (const s of calm) if (Math.hypot(s.x - first.x, s.z - first.z) < 9) { s.act = 'play'; s.until = this.clock + 2.2 + 1.8 * this.random(); s.boltYaw = way }
  }

  /** A lamb climbs the nearest ewe that lies down, and is king of the hill until she has had enough. */
  private climb() {
    const { sheep } = this
    for (let k = 0, i = Math.floor(this.random() * sheep.length); k < sheep.length; k++) {
      const s = sheep[(i + k) % sheep.length]
      if (s.kind !== 'lamb' || s.fear > .08 || s.act !== 'graze' && s.act !== 'stand' && s.act !== 'play') continue
      let host = -1, far = 7
      for (const o of sheep) {
        if (o.act !== 'lie' || o.kind === 'lamb' || o.pace > .1 || o.kept !== s.kept) continue
        const d = Math.hypot(o.x - s.x, o.z - s.z)
        if (d < far && !sheep.some(q => q.host === o.id)) { far = d; host = o.id }
      }
      if (host < 0) continue
      s.act = 'perch'; s.host = host; s.until = this.clock + 9 + 8 * this.random()
      sheep[host].until = s.until + 1
      return
    }
  }
  private perch(s: Sheep, dt: number, clock: number) {
    const o = this.sheep[s.host]
    s.fear = Math.max(0, s.fear - dt * .3); s.heed = Math.max(0, s.heed - dt * .3)
    if (!o || o.act !== 'lie' || s.fear > .25 || o.fear > .2 || clock > s.until) {
      s.up = Math.max(0, s.up - 3.2 * dt)
      if (s.up > 0) return
      s.host = -1
      s.act = s.kept >= 0 ? 'kept' : 'play'; s.until = clock + (s.kept >= 0 ? 60 : 1.6)
      s.vy = 1.6; s.air = 1e-3; s.stiff = true
      return
    }
    const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz) + 1e-6
    if (d > .75 && !s.up) {
      s.yaw = angle(s.yaw + clamp(angle(Math.atan2(dx, dz) - s.yaw), -5 * dt, 5 * dt))
      s.pace = Math.min(1.8, s.pace + 4 * dt)
      s.vx = Math.sin(s.yaw) * s.pace; s.vz = Math.cos(s.yaw) * s.pace
    } else {
      // One jump, and then it looks about.
      if (!s.up) this.tell('leap', s.id, .4)
      s.up = Math.min(1, s.up + 2.9 * dt)
      s.pace = Math.max(0, s.pace - 5 * dt)
      s.vx = dx * Math.min(1, 7 * dt) / dt; s.vz = dz * Math.min(1, 7 * dt) / dt
      s.yaw = angle(s.yaw + clamp(angle(o.yaw + 1.2 * Math.sin(clock * .35 + s.seed * 9) - s.yaw), -2 * dt, 2 * dt))
      if (s.up >= 1 && s.speaks(dt, 2, 5 + 5 * this.random())) this.tell('bleat', s.id, .3)
    }
    s.x += s.vx * dt; s.z += s.vz * dt
  }

  private walk(s: Sheep, fx: number, fz: number, run: number, near: number, dt: number, clock: number, goal: Flock['goal']) {
    const { random } = this, middle = this.bands[s.group], errand = s.over && this.ford && !this.onward ? undefined : middle.errand
    s.shake = Math.max(0, s.shake - dt)
    s.dry = Math.max(0, s.dry - dt)
    if (s.wet > 0 && s.act !== 'wade') {
      s.wet = Math.max(0, s.wet - dt / 60)
      if (s.pace > .5) s.mud = Math.min(.46, s.mud + dt * .10 * s.wet)
      if (s.wet > .55 && s.dry <= 0 && s.air === 0) { s.shake = 1.1; s.dry = 6 + 5 * s.seed; s.wet -= .16 }
    }
    if (s.quake > 0) {
      // It stands still, and then the water flies.
      s.pace = Math.max(0, s.pace - 6 * dt)
      if (s.act !== 'wade') { s.act = 'stand'; s.until = clock + 3 }
      if ((s.quake -= dt) <= 0) { s.quake = 0; s.shake = 1.5 + .4 * s.seed; s.dry = 9; s.wet = Math.max(.35, s.wet - .3) }
    }
    if (s.act === 'perch') { this.perch(s, dt, clock); return }
    if (s.up > 0) s.up = Math.max(0, s.up - 3.2 * dt)
    if (s.kept >= 0) { this.settle(s, dt, clock); return }
    if (s.act === 'wade') return
    s.fear = Math.max(near, s.fear - dt * (s.fear > .5 ? .34 : .22))
    s.heed = Math.max(0, s.heed - dt * .30)
    if (s.speaks(dt, 1 + 5 * s.fear + (s.astray ? 3 : 0), 9 + 22 * random())) this.tell('bleat', s.id, s.fear)
    let wantX = fx, wantZ = fz, most: number
    if (s.bolt > 0) {
      s.bolt -= dt
      wantX = Math.sin(s.boltYaw) * 7 + fx * .5
      wantZ = Math.cos(s.boltYaw) * 7 + fz * .5
      most = 6.4
      s.act = 'go'
    } else if (s.act === 'charge') {
      wantX = Math.sin(s.boltYaw) * s.rush
      wantZ = Math.cos(s.boltYaw) * s.rush
      most = s.rush
      if (clock > s.until) s.act = 'stand'
    } else if (errand && s.fear < .75 && !s.astray && Math.hypot(errand.x - s.x, errand.z - s.z) > errand.near * (.35 + .8 * s.seed)) {
      const g = errand.gate, to = g ? (s.x - g.x) * g.dx + (s.z - g.z) * g.dz : 9
      let ex = errand.x, ez = errand.z
      if (g && to < 1.5) {
        // Side by side through the lane, each in its own file.
        const file = (s.seed * 2 - 1) * g.half, on = to < -4 ? 0 : 4
        ex = g.x - g.dz * file + g.dx * on; ez = g.z + g.dx * file + g.dz * on
      }
      const dx = ex - s.x, dz = ez - s.z, d = Math.hypot(dx, dz) + 1e-6
      s.act = 'go'
      // Whoever has farther to a narrow place than the others comes running, so that nobody waits there for the last three.
      const pace = errand.pace * (g && to < 1.5 ? 1 + .55 * clamp((d - Math.hypot(ex - middle.x, ez - middle.z) - 2) / 8) : 1)
      most = pace * (.86 + .3 * s.seed) * (s.kind === 'leader' ? 1.12 : 1)
      wantX += dx / d * pace * 1.3
      wantZ += dz / d * pace * 1.3
    } else if (run > .1 && !(errand && s.fear < .1)) {
      s.act = 'go'
      most = .7 + 6.3 * Math.min(1, run * 1.15)
      if (goal && goal.pull > 0) {
        const g = goal.gate, before = g ? (s.x - g.x) * g.dx + (s.z - g.z) * g.dz : 9
        // First to the mouth of the gap, then through it.
        const tx = before < .6 ? g!.x + (before < -3 ? 0 : g!.dx * 2.4) : goal.x, tz = before < .6 ? g!.z + (before < -3 ? 0 : g!.dz * 2.4) : goal.z
        const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz) + 1e-6, k = (before < .6 ? 6.5 : 3.4) * goal.pull * Math.min(1, d / 5)
        wantX += dx / d * k
        wantZ += dz / d * k
      }
    } else {
      // At ease. It eats, looks, moves on by a step or two, lies down.
      most = 1.1
      const back = Math.hypot(s.homeX - s.x, s.homeZ - s.z), far = Math.hypot(middle.x - s.x, middle.z - s.z)
      if (s.act === 'go') { s.act = 'stand'; s.until = clock + 1.5 + 3 * random(); s.homeX = s.x; s.homeZ = s.z }
      if (s.act === 'play') {
        most = 4.4
        wantX = Math.sin(s.boltYaw + 1.1 * Math.sin(clock * 2 + s.seed * 6)) * 4
        wantZ = Math.cos(s.boltYaw + 1.1 * Math.sin(clock * 2 + s.seed * 6)) * 4
        if (s.air === 0 && random() < 3.2 * dt) { s.vy = 1.9 + .9 * random(); s.air = 1e-3; s.stiff = true }
        if (clock > s.until) { s.act = 'graze'; s.homeX = s.x; s.homeZ = s.z }
      } else if (clock > s.until) {
        const lot = random()
        s.act = lot < .66 ? 'graze' : lot < .92 ? 'stand' : 'lie'
        s.until = clock + (s.act === 'lie' ? 14 : 3) + 8 * random()
        s.boltYaw = random() * turn
      } else if (s.act === 'graze' && back < 6) {
        const step = Math.sin(clock * .55 + s.seed * 20)
        if (step > .72) { wantX += Math.sin(s.boltYaw) * .6; wantZ += Math.cos(s.boltYaw) * .6 }
      }
      if (s.astray) {
        // Out there it looks back, thinks about it, and in the end it comes by itself.
        s.alone += dt
        // Home on its own legs, and at a run when the dog has turned it.
        if (s.alone > 9 && far > 8) { most = s.alone > 19 ? 5.6 : 3.4; wantX = (middle.x - s.x) / far * most; wantZ = (middle.z - s.z) / far * most; s.act = 'go' }
      }
    }
    // It is home when it is among them again, not when they happen to pass by.
    const far = Math.hypot(middle.x - s.x, middle.z - s.z), wide = Math.max(8.5, middle.r + 2)
    if (s.astray && s.bolt <= 0 && far < wide) { s.astray = false; s.alone = 0; this.tell('back', s.id) }
    // Nobody is ever lost: the farther off, the more it wants to be with the others, also when all is quiet.
    const snug = 6 + 1.25 * Math.sqrt(middle.n)
    if (!s.astray && far > snug && !this.ford && s.act !== 'charge' && s.act !== 'play') {
      const k = clamp((far - snug) / 22)
      if (run > .1) { wantX += (middle.x - s.x) / far * k * 5; wantZ += (middle.z - s.z) / far * k * 5 }
      else if (k > .12) { most = 1.3 + 2 * k; wantX += (middle.x - s.x) / far * most; wantZ += (middle.z - s.z) / far * most; if (s.act !== 'go') s.act = 'stand' }
    }

    let want = Math.hypot(wantX, wantZ)
    if (want > most) { wantX *= most / want; wantZ *= most / want; want = most }
    if (want < .16) want = 0
    // ---- walls and water ahead
    const look = Math.max(1.2, s.pace * .5)
    if (want > 0) {
      for (const w of this.walls) {
        if (w.open || w.low && s.air > 0) continue
        const ex = w.bx - w.ax, ez = w.bz - w.az, l2 = ex * ex + ez * ez, u = clamp(((s.x - w.ax) * ex + (s.z - w.az) * ez) / l2), nx = s.x - w.ax - ex * u, nz = s.z - w.az - ez * u, d = Math.hypot(nx, nz) + 1e-6
        const into = -(wantX * nx + wantZ * nz) / d
        if (into <= 0 || d > look + s.half) continue
        if (w.low) {
          // Over it goes only the way home, unless something is close behind.
          const to = errand ?? goal
          if (!to || near > .5 || s.fear > .85 || (to.x - s.x) * -nx + (to.z - s.z) * -nz > 0) {
            if (d < .75 + s.half + s.pace * .10 && s.air === 0 && u > .001 && u < .999) this.hop(s, -nx / d, -nz / d, w.low, d < s.half + .2)
            continue
          }
        }
        // Along the wall, to the side it was going anyway.
        const k = clamp(1 - (d - s.half) / look), l = Math.sqrt(l2), along = (wantX * ex + wantZ * ez) / l, way = along || (s.seed > .5 ? .5 : -.5)
        wantX += nx / d * into * k + ex / l * Math.sign(way) * into * k * .7
        wantZ += nz / d * into * k + ez / l * Math.sign(way) * into * k * .7
      }
      if (this.land.wet && s.air === 0) {
        const l = Math.hypot(wantX, wantZ) + 1e-6, ax = s.x + wantX / l * (look + .4), az = s.z + wantZ / l * (look + .4)
        if (s.over && this.ford && this.land.wet(s.x, s.z)) {
          // Out of the water first, up the bank it swam to.
          const { bx, bz, ax: fx0, az: fz0 } = this.ford, d = Math.hypot(bx - fx0, bz - fz0)
          wantX = (bx - fx0) / d * 3; wantZ = (bz - fz0) / d * 3; most = Math.max(most, 3)
        } else if (this.land.wet(ax, az)) {
          // No sheep walks into a river of its own will.
          s.act = 'balk'
          s.seenX = ax; s.seenZ = az; s.heed = Math.max(s.heed, .7)
          const side = s.seed > .5 ? 1 : -1, px = -wantZ / l * side, pz = wantX / l * side
          const free = !this.land.wet(s.x + px * 2, s.z + pz * 2)
          const k = Math.min(1.4, want) * (free ? .5 : 0)
          wantX = px * k - wantX / l * .5
          wantZ = pz * k - wantZ / l * .5
          if (this.ford && !s.over) { const dx = this.ford.ax - s.x, dz = this.ford.az - s.z, d = Math.hypot(dx, dz) + 1e-6; if (d > 2) { wantX += dx / d * 1.3; wantZ += dz / d * 1.3 } }
        }
      }
      want = Math.hypot(wantX, wantZ)
    }
    // ---- its own four legs: it goes where its nose points
    if (s.air > 0) { this.fly(s, dt); return }
    if (want > .05) {
      const off = angle(Math.atan2(wantX, wantZ) - s.yaw), rate = (2.6 + 4.6 * run + (s.act === 'play' ? 3 : 0)) * dt
      s.yaw = angle(s.yaw + clamp(off, -rate, rate))
      const go = Math.min(want, most) * Math.max(want > 1.5 ? .16 : .04, Math.cos(clamp(off, -1.5, 1.5)))
      s.pace += clamp(go - s.pace, -9 * dt, (s.act === 'charge' ? 11 : 3.2 + 7 * run) * dt)
    } else {
      s.pace = Math.max(0, s.pace - 5 * dt)
      if (s.heed > .6 && s.act !== 'graze' && s.act !== 'lie') {
        const off = angle(Math.atan2(s.seenX - s.x, s.seenZ - s.z) - s.yaw)
        if (Math.abs(off) > .9) s.yaw = angle(s.yaw + clamp(off, -1.3 * dt, 1.3 * dt))
      }
    }
    s.vx = Math.sin(s.yaw) * s.pace
    s.vz = Math.cos(s.yaw) * s.pace
    s.x += s.vx * dt
    s.z += s.vz * dt
    this.keepOff(s, dt)
  }

  /** Off the ground and over something. */
  private hop(s: Sheep, dx: number, dz: number, high: number, now = false) {
    if (this.nextJump > 0 && s.fear < .8 && !now) { s.pace *= .86; return }
    this.nextJump = .05
    s.yaw = angle(s.yaw + clamp(angle(Math.atan2(dx, dz) - s.yaw), -.7, .7))
    s.vy = Math.sqrt(2 * pull * (high + .22 + .3 * s.seed))
    s.air = 1e-3
    s.stiff = false
    s.pace = Math.max(s.pace, 3.1 + .9 * s.seed)
    // And on for a few strides: that was fun.
    if (s.bolt <= 0 && s.act !== 'charge') { s.bolt = .9 + .8 * s.seed; s.boltYaw = Math.atan2(dx, dz) + (s.seed - .5) * .6 }
    s.vx = Math.sin(s.yaw) * s.pace
    s.vz = Math.cos(s.yaw) * s.pace
    this.tell('leap', s.id)
  }
  private fly(s: Sheep, dt: number) {
    s.vy -= pull * dt
    s.air += s.vy * dt
    s.x += s.vx * dt
    s.z += s.vz * dt
    if (s.air <= 0) { this.tell('land', s.id, Math.min(1, -s.vy / 4)); s.air = s.vy = 0; s.stiff = false }
    this.keepOff(s, dt)
  }

  /** Never inside a wall, never inside each other for long, and never, ever under a wheel. */
  private keepOff(s: Sheep, dt: number) {
    for (const w of this.walls) {
      if (w.open || w.low) continue
      const ex = w.bx - w.ax, ez = w.bz - w.az, u = clamp(((s.x - w.ax) * ex + (s.z - w.az) * ez) / (ex * ex + ez * ez)), nx = s.x - w.ax - ex * u, nz = s.z - w.az - ez * u, d = Math.hypot(nx, nz) + 1e-6, gap = s.half + .12
      if (d < gap) { s.x += nx / d * (gap - d); s.z += nz / d * (gap - d) }
    }
    for (const t of this.threats) if (t.half) {
      // The place it is at and the place it will be at in a third of a second.
      const ex = t.vx * .33, ez = t.vz * .33, l2 = ex * ex + ez * ez + 1e-6, u = clamp(((s.x - t.x) * ex + (s.z - t.z) * ez) / l2)
      let nx = s.x - t.x - ex * u, nz = s.z - t.z - ez * u, d = Math.hypot(nx, nz)
      const gap = t.half + s.half + .35
      if (d >= gap) continue
      if (d < 1e-3) { nx = s.seed - .5; nz = .5; d = Math.hypot(nx, nz) }
      const out = Math.min(gap - d, 11 * dt)
      s.x += nx / d * out
      s.z += nz / d * out
      if (s.air === 0 && s.act !== 'wade') {
        // Up and aside, all four feet at once.
        s.vy = 2.6 + .8 * s.seed; s.air = 1e-3; s.stiff = false
        s.pace = Math.max(s.pace, 4)
        const side = angle(Math.atan2(nx, nz) - s.yaw)
        s.yaw = angle(s.yaw + clamp(side, -1.1, 1.1))
        s.vx = nx / d * 4.2; s.vz = nz / d * 4.2
        s.fear = 1
        this.tell('leap', s.id)
      }
    }
  }

  // ---- the river
  private cross(f: Ford, dt: number) {
    const { sheep, land } = this, ex = f.bx - f.ax, ez = f.bz - f.az, l = Math.hypot(ex, ez), dx = ex / l, dz = ez / l
    this.nextSwim -= dt
    if (f.open && this.nextSwim <= 0) {
      // The one that stands nearest to the place goes next, once the leader is in.
      let next: Sheep | undefined, best = 1e9
      for (const s of sheep) {
        if (s.kept >= 0 || s.over || s.act === 'wade' || s.air > 0) continue
        const along = (s.x - f.ax) * dx + (s.z - f.az) * dz, side = (s.x - f.ax) * -dz + (s.z - f.az) * dx
        const d = this.leader.over || this.leader.act === 'wade' ? Math.hypot(along, side) : s.kind === 'leader' ? 0 : 1e8
        if (d < best) { best = d; next = s }
      }
      if (next && best < 5.5) {
        next.act = 'wade'
        next.swim = 0
        next.laneX = clamp((next.x - f.ax) * -dz + (next.z - f.az) * dx, -f.half, f.half)
        next.homeX = next.x; next.homeZ = next.z
        next.vy = 2.6; next.air = 1e-3
        this.tell('leap', next.id)
        this.nextSwim = f.every * (.8 + .4 * this.random())
      }
    }
    for (const s of sheep) {
      if (s.act !== 'wade') continue
      const was = s.swim
      // A jump, a swim with the head up, and up the other bank.
      const speed = s.air > 0 ? 3.4 : s.swim > .86 ? 2.6 : 1.9 + .3 * s.seed
      s.swim = Math.min(1, s.swim + speed * dt / l)
      const k = s.swim, lane = s.laneX + .3 * Math.sin(k * 9 + s.seed * 6) + (f.drift ?? 0) * Math.sin(Math.PI * k) ** 1.5, into = clamp(k / .25)
      const tx = f.ax + ex * k - dz * lane, tz = f.az + ez * k + dx * lane, x = s.homeX + ex * k + (tx - s.homeX - ex * k) * into, z = s.homeZ + ez * k + (tz - s.homeZ - ez * k) * into
      s.vx = (x - s.x) / dt; s.vz = (z - s.z) / dt
      s.pace = Math.hypot(s.vx, s.vz)
      s.x = x; s.z = z
      s.yaw = angle(s.yaw + clamp(angle(Math.atan2(ex, ez) - s.yaw), -4 * dt, 4 * dt))
      if (s.air > 0) {
        s.vy -= pull * dt
        s.air += s.vy * dt
        if (s.air <= 0) { s.air = s.vy = 0; this.tell(land.wet?.(s.x, s.z) ? 'splash' : 'land', s.id) }
      } else if (land.wet?.(s.x, s.z)) s.wet = 1
      if (was < .99 && k >= .99) this.tell('shore', s.id)
      if (k >= 1) {
        s.over = true
        s.act = 'go'
        s.fear = Math.max(.32, s.fear)
        s.dry = 1.2 + 2.5 * s.seed
        // On from the bank, so that the next one has room.
        s.homeX = s.x; s.homeZ = s.z
      }
    }
  }
  private nextSwim = 0
  /** Those that are over go on with an errand too. */
  onward = false
  /** How many are over, and how many stand at the water. */
  get crossed() { let n = 0; for (const s of this.sheep) if (s.over) n++; return n }

  // ---- the pen
  /** Those on their way to their place push past each other. Nobody walks through anybody. */
  private elbows(dt: number) {
    const { sheep, going } = this
    going.length = 0
    for (const s of sheep) if (s.act !== 'perch' && (s.kept >= 0 && s.kept < 7 || s.kept === 9)) going.push(s)
    for (let i = 0; i < going.length; i++) {
      const a = going[i]
      for (let j = i + 1; j < going.length; j++) {
        const b = going[j]
        if (a.act !== 'kept' && b.act !== 'kept') continue
        const dx = b.x - a.x, dz = b.z - a.z, room = (a.half + b.half) * .98, d2 = dx * dx + dz * dz
        if (d2 >= room * room || d2 < 1e-6) continue
        const d = Math.sqrt(d2), k = Math.min(room - d, 2.6 * dt) / d, both = a.act === 'kept' && b.act === 'kept' ? .5 : 1
        if (a.act === 'kept') { a.x -= dx * k * both; a.z -= dz * k * both }
        if (b.act === 'kept') { b.x += dx * k * both; b.z += dz * k * both }
      }
    }
  }
  /** One shakes itself, and from there it goes through them all: so many metres of wool a second. */
  quake(x: number, z: number, after: number, speed = 8) {
    for (const s of this.sheep) if (s.kept < 0 && s.act !== 'wade') { s.quake = after + Math.hypot(s.x - x, s.z - z) / speed; s.shake = 0; s.wet = Math.max(s.wet, .75) }
  }
  private readonly going: Sheep[] = []
  /** Puts one of them where it belongs. It goes there by itself and stays. */
  keep(id: number, where: number, x: number, z: number, viaX = NaN, viaZ = NaN) {
    const s = this.sheep[id]
    s.kept = where; s.keptX = x; s.keptZ = z; s.viaX = viaX; s.viaZ = viaZ
    s.astray = false
    s.act = 'kept'
    s.host = -1
    s.until = this.clock + 60
    this.tell('kept', id)
  }
  private settle(s: Sheep, dt: number, clock: number) {
    if (Math.hypot(s.viaX - s.x, s.viaZ - s.z) < 1.5) s.viaX = NaN
    const via = s.viaX === s.viaX
    const dx = (via ? s.viaX : s.keptX) - s.x, dz = (via ? s.viaZ : s.keptZ) - s.z, d = Math.hypot(dx, dz) + (via ? 1 : 0)
    s.fear = Math.max(0, s.fear - dt * .3)
    s.heed = Math.max(0, s.heed - dt * .3)
    if (s.speaks(dt, 1, 14 + 26 * this.random())) this.tell('bleat', s.id, 0)
    if (s.pop > 0 && (s.pop -= dt) <= 0) { s.pop = 0; if (s.air === 0) { s.vy = 3.4 + 1.7 * s.seed; s.air = 1e-3; s.stiff = true; this.tell('leap', s.id, .5) } }
    if (s.air > 0) { s.vy -= pull * dt; s.air += s.vy * dt; if (s.air <= 0) { s.air = s.vy = 0; s.stiff = false; this.tell('land', s.id, .6) } }
    if (d > .35 && s.act === 'kept') {
      const off = angle(Math.atan2(dx, dz) - s.yaw)
      s.yaw = angle(s.yaw + clamp(off, -5 * dt, 5 * dt))
      s.pace += clamp(Math.min(3.6 * s.haste, d * 1.8 + .3) * Math.max(.1, Math.cos(clamp(off, -1.5, 1.5))) - s.pace, -8 * dt, 6 * dt)
      s.vx = Math.sin(s.yaw) * s.pace; s.vz = Math.cos(s.yaw) * s.pace
      s.x += s.vx * dt; s.z += s.vz * dt
      return
    }
    if (s.act === 'kept') { s.act = 'stand'; s.until = clock + 2 + 5 * this.random() }
    s.pace = Math.max(0, s.pace - 6 * dt)
    s.vx = Math.sin(s.yaw) * s.pace; s.vz = Math.cos(s.yaw) * s.pace
    if (clock > s.until) { const lot = this.random(); s.act = lot < .6 ? 'stand' : lot < .9 ? 'graze' : 'lie'; s.until = clock + 4 + 9 * this.random() }
  }

  /** The place from which a good shepherd presses them on towards a goal: behind whoever has fallen out, or behind them all. */
  post(goalX: number, goalZ: number, into: { x: number; z: number; id: number }) {
    const { middle: m, sheep } = this
    let out: Sheep | undefined, far = m.r * 1.35 + 7
    for (const s of sheep) {
      if (s.kept >= 0 || s.act === 'wade' || s.over !== (this.ford ? this.ford.open && this.crossed > sheep.length / 2 : s.over)) continue
      const d = Math.hypot(s.x - m.x, s.z - m.z)
      if (d > far) { far = d; out = s }
    }
    let dx: number, dz: number, x: number, z: number, room: number
    if (out && m.n > 1) { dx = out.x - m.x; dz = out.z - m.z; x = out.x; z = out.z; room = 5 }
    else { dx = m.x - goalX; dz = m.z - goalZ; x = m.x; z = m.z; room = Math.max(4.5, m.r) + 4.5 }
    const d = Math.hypot(dx, dz) + 1e-6
    into.x = x + dx / d * room
    into.z = z + dz / d * room
    into.id = out ? out.id : -1
    return into
  }
}
export const flockStep = 1 / 60
