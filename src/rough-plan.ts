import { placesOn } from './course-acts'
import { courseCard } from './course-cards'
import { stuntDivide } from './open-track'
import { extraRoom, vergeEdge } from './open-verges'
import { roughPosts } from './rough-posts'
import { isRacingTrack } from './tracks'
import type { Track } from './types'

// What stands beside the road, and where. One pure function of course and
// season: solo, split, LAN, ghosts, bots, the drawing and the ground itself all
// read this list, so everything a driver feels out there is a thing he can see.
//
// Conventions, for every kind:
// s, x    the middle of the thing: lap station and metres right of the centreline.
// yaw     radians from the course's forward direction, positive to the right.
// length  metres along that yawed direction (the way a car goes through it).
// width   metres across it.
// size    see below, metres unless it says otherwise.
// trail   index into trails, -1 for a thing that stands on its own.
export type ToyKind =
  | 'gate'        // plank gate across the way in. size: height of its top bar
  | 'shoe'        // golden horseshoe. size: height of its middle above the ground
  | 'bale'        // round bale. size: diameter
  | 'pyramid'     // stacked bales. size: how many (6 or 10)
  | 'haystack'    // loose hay that bursts. size: height
  | 'trampoline'  // size: height of the cloth; length = width = diameter
  | 'ball'        // the giant ball at rest. size: diameter
  | 'goal'        // yaw: the way a ball goes in. width: between the posts. size: height
  | 'mud'         // a sheet of mud. size: depth
  | 'ditch'       // skurður across the way. length: lip to lip, width: how far it runs, size: depth
  | 'puddle'      // size: depth
  | 'washing'     // a line of washing. width: between its two poles. size: height of the line
  | 'churn' | 'drum' | 'tub' // stand in a group. size: how many
  | 'fence'       // net fence across the way. width: its run. size: height
  | 'hummocks'    // a field of frost mounds. size: height of the biggest
  | 'whoop'       // ONE low bank across the way, they come in rows. size: height
  | 'ramp'        // turf ramp, its lip at the far end. size: height of the lip
  | 'hollow'      // size: depth
  | 'elfstone'    // never touched. size: height
  | 'plane'       // a small parked aeroplane, nose along yaw. width: its wings, length: nose to tail. Never touched: one drives round it
  | 'post'        // a mast of the festival, drawn by whoever put it there. width: twice the ring no car enters
  | 'cone'        // a row of traffic cones across the way. size: how many
  | 'drift'       // winter: a snowdrift that explodes. size: height
  | 'snowball'    // winter: size: diameter
  | 'pond'        // winter: ice to spin on. size: 0
  | 'flowers'     // lupins, buttercups, cotton grass or windrows. size: which (0 to 3); 4 is deep powder snow

export interface Toy {
  readonly id: number
  readonly kind: ToyKind
  readonly s: number
  readonly x: number
  readonly length: number
  readonly width: number
  readonly yaw: number
  readonly size: number
  readonly trail: number
}

export type TrailKind = 'match' | 'garden' | 'bales' | 'bog' | 'heath' | 'shore' | 'apron'
export interface Trail {
  readonly start: number
  readonly end: number
  readonly side: -1 | 1
  readonly kind: TrailKind
  // The way through, one point every few metres in lap order. It begins and ends on the edge of the road.
  readonly line: readonly (readonly [s: number, x: number])[]
}
export interface RoughPlan {
  readonly toys: readonly Toy[]
  readonly trails: readonly Trail[]
}

/** What a touch is worth in the leap (0 to 1), and what a finished string, strike or goal adds. */
export const toyWorth: Readonly<Record<ToyKind, number>> = {
  gate: .06, shoe: .03, bale: .06, pyramid: .3, haystack: .1, trampoline: .25, ball: .1, goal: .4, mud: .12, ditch: .1,
  puddle: .05, washing: .1, churn: .05, drum: .05, tub: .05, fence: .05, hummocks: .1, whoop: .05, ramp: .12, hollow: .08,
  elfstone: 0, plane: 0, post: 0, cone: .06, drift: .1, snowball: .1, pond: .08, flowers: .04,
}

/** Kinds that no car ever touches: something leads it softly round them. */
export const roundKinds: ReadonlySet<ToyKind> = new Set(['elfstone', 'plane', 'post'])

/** Kinds that are ground, not things: they are part of roughGround() and stay when a car goes over them. */
export const groundKinds: ReadonlySet<ToyKind> = new Set(['ditch', 'hummocks', 'whoop', 'ramp', 'hollow'])

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const ease = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u) }

function dice(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Opening { side: -1 | 1, start: number, end: number }

const step = 3
// Runs where a car has at least `need` metres beside the road.
function openings(track: Track, need: number, shortest: number): Opening[] {
  const out: Opening[] = [], n = Math.floor(track.length / step)
  for (const side of [-1, 1] as const) {
    let first = -1
    for (let i = 0; i <= n; i++) {
      const open = i < n && extraRoom(track, i * step, side) >= need
      if (open && first < 0) first = i
      if (!open && first >= 0) {
        if ((i - 1 - first) * step >= shortest) out.push({ side, start: first * step, end: (i - 1) * step })
        first = -1
      }
    }
  }
  return out.sort((a, b) => a.start - b.start || a.side - b.side)
}

// Which trail stands where: farms have gardens and bale yards, the shore has
// drift, the pass has frost mounds. No two alike within the same quarter lap.
const order: Record<string, readonly TrailKind[]> = {
  brekka: ['bales', 'heath', 'garden', 'match', 'bog', 'heath'],
  saebol: ['shore', 'match', 'bales', 'heath', 'garden', 'shore', 'bog'],
  airport: ['apron', 'match', 'bales', 'heath', 'apron', 'garden', 'bog', 'shore', 'heath', 'match', 'bales', 'garden'],
}
// Something else happens on the road there (design-racing.md, section 6.1: the
// wall of bales, the flock, the giant bale). No way into the heath begins in
// the 150 m before it.
const onTheRoad = (track: Track) => { const p = placesOn(track); return p ? [p.wall, p.flock, p.giant] : [] }
const usual: readonly TrailKind[] = ['bales', 'heath', 'bog', 'garden', 'match', 'shore']

type Beat = (at: Spot, b: Builder) => number
interface Spot { s: number, x: number, yaw: number, side: -1 | 1, trail: number, room: number }

class Builder {
  readonly toys: Toy[] = []
  constructor(readonly track: Track, readonly random: () => number) {}
  add(kind: ToyKind, trail: number, s: number, x: number, length: number, width: number, yaw: number, size: number) {
    const lap = this.track.length
    // Things lie in the heath, also where it narrows. The ground and the way through may touch its edge.
    if (kind !== 'post' && kind !== 'shoe' && kind !== 'gate' && !groundKinds.has(kind)) {
      const side = x < 0 ? -1 : 1
      x = side * Math.min(side * x, vergeEdge(this.track, s, side) - Math.min(1, width / 2))
    }
    this.toys.push({ id: this.toys.length, kind, s: ((s % lap) + lap) % lap, x, length, width, yaw, size, trail })
  }
  // Is there ground for something of this radius?
  free(s: number, x: number, radius: number) {
    const side = x < 0 ? -1 : 1, off = Math.abs(x)
    for (const d of [-radius, 0, radius]) {
      const out = vergeEdge(this.track, s + d, side)
      if (off + radius > out || off - radius < out - extraRoom(this.track, s + d, side) + .4) return false
    }
    return true
  }
}

// A beat places one toy (or a little group) on the line and says how many
// metres it takes. Things that are jumped need their landing kept clear.
const beats = {
  ramp: (at, b) => { const h = 1.25 + .75 * b.random(); b.add('ramp', at.trail, at.s + 8, at.x, 15, 8.5, at.yaw, h); return 78 },
  whoops: (at, b) => {
    const n = 4 + Math.floor(3 * b.random()), pitch = 10 + 3 * b.random()
    for (let i = 0; i < n; i++) b.add('whoop', at.trail, at.s + 3 + i * pitch, at.x + Math.sin(at.yaw) * i * pitch, 5.5, 13, at.yaw, .55 + .06 * i)
    return n * pitch + 8
  },
  hummocks: (at, b) => { b.add('hummocks', at.trail, at.s + 22, at.x, 44, Math.min(18, at.room * .8), at.yaw, .32 + .16 * b.random()); return 52 },
  ditch: (at, b) => { b.add('ditch', at.trail, at.s + 4, at.x, 2.6, Math.min(26, at.room), at.yaw + .16 * (b.random() - .5), 1.2); return 40 },
  hollow: (at, b) => { b.add('hollow', at.trail, at.s + 14, at.x, 27, 22, at.yaw, 1 + .7 * b.random()); return 36 },
  mud: (at, b) => {
    b.add('mud', at.trail, at.s + 10, at.x, 18, 8, at.yaw, .22)
    return 32
  },
  puddles: (at, b) => {
    for (let i = 0; i < 4; i++) b.add('puddle', at.trail, at.s + 3 + i * 9, at.x + (i % 2 ? 1.6 : -1.6), 5, 3.4, at.yaw, .12)
    return 40
  },
  bale: (at, b) => { b.add('bale', at.trail, at.s, at.x, 1.35, 1.35, at.yaw + 1.2 * (b.random() - .5), 1.35); return 16 },
  bales: (at, b) => {
    for (let i = -2; i <= 2; i++) if (b.free(at.s, at.x + i * 2.1, .8)) b.add('bale', at.trail, at.s + Math.abs(i) * 1.4, at.x + i * 2.1, 1.35, 1.35, at.yaw + .5 * i, 1.35)
    return 34
  },
  pyramid: (at, b) => { const n = b.random() < .5 ? 6 : 10; b.add('pyramid', at.trail, at.s + 2, at.x, 1.4, n === 6 ? 4.2 : 5.6, at.yaw, n); return 42 },
  haystack: (at, b) => { b.add('haystack', at.trail, at.s + 1, at.x, 3.6, 3.6, at.yaw, 2); return 30 },
  trampoline: (at, b) => { b.add('trampoline', at.trail, at.s + 3, at.x, 5, 5, at.yaw, .8); return 90 },
  match: (at, b) => {
    b.add('ball', at.trail, at.s + 4, at.x, 2.1, 2.1, at.yaw, 2.1)
    // The goal stands where the meadow still is, not where the ball points.
    const s = at.s + 64, out = vergeEdge(b.track, s, at.side), room = extraRoom(b.track, s, at.side)
    b.add('goal', at.trail, s, at.side * clamp(at.side * (at.x + Math.sin(at.yaw) * 60), out - room + 5.5, Math.max(out - room + 5.5, out - 7)), 2.4, 9, at.yaw, 3)
    return 84
  },
  washing: (at, b) => { b.add('washing', at.trail, at.s + 1, at.x, .4, 10, at.yaw, 2.5); return 30 },
  churns: (at, b) => { b.add('churn', at.trail, at.s, at.x, 2.4, 3, at.yaw, 5); return 24 },
  drums: (at, b) => { b.add('drum', at.trail, at.s, at.x, 2.6, 3.4, at.yaw, 6); return 26 },
  tubs: (at, b) => { b.add('tub', at.trail, at.s, at.x, 3, 4, at.yaw, 4); return 26 },
  fence: (at, b) => { b.add('fence', at.trail, at.s, at.x, .3, 14, at.yaw, 1.15); return 26 },
  cones: (at, b) => {
    for (let i = 0; i < 3; i++) b.add('cone', at.trail, at.s + i * 15, at.x + Math.sin(at.yaw) * i * 15 + (i - 1) * 1.1, .5, 5.2, at.yaw, 5)
    return 50
  },
  plane: (at, b) => {
    const s = at.s + 10, x = at.x + Math.sin(at.yaw) * 10
    // It stands beside the way, on whichever side has room, and shows its nose.
    const to = [at.side, -at.side].find(k => b.free(s, x + k * 9.2, 5.4))
    if (to) b.add('plane', at.trail, s, x + to * 9.2, 7.4, 9.6, at.yaw - to * 2.5, 2.7)
    else b.add('cone', at.trail, s, x, .5, 5.2, at.yaw, 5)
    return 34
  },
  flowers: (at, b) => { b.add('flowers', at.trail, at.s + 10, at.x, 22, 9, at.yaw, bedOf(b.random())); return 26 },
} satisfies Record<string, Beat>
/** What a flower bed holds. Lupins are one bed in twenty: a surprise, never a carpet. */
function bedOf(r: number) { return r < .05 ? 0 : r < .42 ? 1 : r < .72 ? 2 : 3 }

const tunes: Record<TrailKind, readonly (keyof typeof beats)[]> = {
  bales: ['bales', 'pyramid', 'ramp', 'haystack', 'bale', 'pyramid', 'flowers', 'whoops'],
  heath: ['hummocks', 'ramp', 'bale', 'whoops', 'hollow', 'ramp', 'hummocks'],
  garden: ['washing', 'trampoline', 'bales', 'churns', 'flowers', 'ramp', 'washing'],
  match: ['flowers', 'match', 'bales', 'ramp', 'drums', 'match'],
  bog: ['puddles', 'ditch', 'mud', 'flowers', 'ditch', 'hummocks', 'mud'],
  shore: ['fence', 'tubs', 'hollow', 'drums', 'ramp', 'fence', 'tubs'],
  apron: ['cones', 'plane', 'ramp', 'drums', 'trampoline', 'cones', 'plane'],
}

const stuntBetween = (track: Track, from: number, to: number) => {
  for (let s = from; s <= to; s += 8) if (stuntDivide(track, s)) return true
  return false
}

// The way through an opening: out from the edge, along the middle of the room
// in slow swings, and home. Never steeper than a car at full speed can follow.
function wayThrough(track: Track, side: -1 | 1, start: number, end: number, phase: number, posts: readonly Toy[]) {
  const line: [number, number][] = [], span = end - start
  const home = vergeEdge(track, end, side) - extraRoom(track, end, side)
  let last = NaN
  for (let i = 0, n = Math.max(2, Math.round(span / 6)); i <= n; i++) {
    const d = i / n * span, s = start + d
    const room = extraRoom(track, s, side), road = vergeEdge(track, s, side) - room
    const out = ease(d / 62) * ease((span - d) / 62)
    const depth = clamp(room * .52, 0, 17) + Math.min(4, room * .16) * Math.sin(phase + d / 31)
    // Beside a ramp or a loop the way runs clear of what holds it up.
    const wide = stuntDivide(track, s)
    let x = road + Math.max(out * Math.max(0, depth), wide ? wide + 2.6 : 0)
    // Round a mast in one long swing, on the side that is nearer.
    for (const p of posts) if (side * p.x > 0 && Math.abs(p.s - s) < 66) {
      const mast = side * p.x, clear = p.width / 2 + 3.4, off = x - mast, away = off > 0 && mast + clear < Math.min(road + room - 2, home + .25 * (end - p.s)) ? 1 : -1
      const need = clear - away * off
      if (need > 0) x = Math.max(road, x + away * need * (.5 + .5 * Math.cos(Math.PI * (p.s - s) / 66)))
    }
    if (Number.isFinite(last)) x = clamp(x, last - .27 * span / n, last + .27 * span / n)
    last = x
    line.push([s, side * x])
  }
  // And home in time: seen from the last shoe backwards it is no steeper either.
  for (let i = line.length - 1, x = 0; i >= 0; i--) {
    const s = line[i][0], road = vergeEdge(track, s, side) - extraRoom(track, s, side)
    x = i === line.length - 1 ? road : Math.min(side * line[i][1], x + .27 * span / (line.length - 1))
    line[i][1] = side * x
  }
  return line
}

/** Where a line of points runs at a station. */
export function trailAt(line: Trail['line'], s: number) {
  let i = 1
  while (i < line.length - 1 && line[i][0] < s) i++
  const a = line[i - 1], b = line[i], t = clamp((s - a[0]) / (b[0] - a[0] || 1), 0, 1)
  return { x: a[1] + (b[1] - a[1]) * t, yaw: Math.atan2(b[1] - a[1], b[0] - a[0]) }
}

function lay(track: Track): RoughPlan {
  if (!isRacingTrack(track) || !courseCard(track)) return { toys: [], trails: [] }
  const b = new Builder(track, dice(Math.imul(track.seed + 7, 0x9e3779b1)))
  const kinds = order[track.id] ?? usual, busy = onTheRoad(track)
  const trails: Trail[] = []
  // What stands there already.
  for (const p of roughPosts(courseCard(track)!)) b.add('post', -1, p.s, p.x, 2 * p.r, 2 * p.r, 0, 9)
  const posts = b.toys.slice()
  const blocked = (from: number) => b.toys.slice(from).some(t => t.kind !== 'post' && posts.some(p =>
    Math.abs(p.s - t.s) < t.length / 2 + p.length / 2 + (t.kind === 'ramp' || t.kind === 'trampoline' ? 34 : 2) && Math.abs(p.x - t.x) < t.width / 2 + p.width / 2 + 1.6))
  for (const o of openings(track, 7, 84)) {
    // Long meadows hold several trails, with a leap home between them.
    const whole = o.end - o.start, count = Math.max(1, Math.round(whole / 270)), cuts = [o.start]
    for (let i = 1; i < count; i++) {
      // A string never ends beside a ramp or a loop: rather it begins before it and goes all the way round.
      const cut = o.start + i * whole / count
      const to = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].flatMap(k => [cut - 12 * k, cut + 12 * k]).find(d =>
        d - cuts[i - 1] > 120 && o.end - d > 120 && !stuntBetween(track, d - 78, d + 78))
      cuts.push(to ?? cut)
    }
    cuts.push(o.end)
    for (let i = 0; i < count; i++) {
      let start = cuts[i] + (i ? 14 : 0), end = cuts[i + 1] - (i < count - 1 ? 14 : 0)
      // Nobody crosses the edge of the road where a ramp or a loop stands on it.
      while (start < end && stuntBetween(track, start - 4, start + 60)) start += 6
      while (start < end && stuntBetween(track, end - 60, end + 4)) end -= 6
      while (start < end && (busy.some(p => p > start && p - start < 150) || stuntBetween(track, start - 4, start + 60))) start += 6
      if (end - start < 84) continue
      const id = trails.length, kind = kinds[id % kinds.length]
      const line = wayThrough(track, o.side, start, end, b.random() * 6.28, posts)
      trails.push({ start, end, side: o.side, kind, line })
      const gate = trailAt(line, start + 26)
      b.add('gate', id, start + 26, gate.x + o.side * .4, .3, 5.4, gate.yaw, 1.5)
      const tune = tunes[kind], first = Math.floor(b.random() * 2)
      for (let s = start + 52, k = first; s < end - 44; k++) {
        const at = trailAt(line, s), room = extraRoom(track, s, o.side), name = tune[k % tune.length]
        const before = b.toys.length
        const used = beats[name]({ s, x: at.x, yaw: at.yaw, side: o.side, trail: id, room }, b)
        // No room for it here: take it away again and go on a little.
        if (s + used > end - 24 && used > 45 || blocked(before)) { b.toys.length = before; s += 14; if (k > first + 2 * tune.length) break; continue }
        s += used
      }
      shoes(b, trails[id], id)
    }
  }
  lone(track, b, trails)
  return { toys: b.toys, trails }
}

// The golden string: from the gate to the edge of the road again, every six
// metres, over a ramp as high as a car flies there.
function shoes(b: Builder, trail: Trail, id: number) {
  const mine = b.toys.filter(t => t.trail === id && t.kind !== 'gate')
  const from = trail.start + 38, to = trail.end - 2, n = clamp(Math.round((to - from) / 8.5), 8, 30)
  for (let i = 0; i <= n; i++) {
    const s = from + (to - from) * i / n, { x, yaw } = trailAt(trail.line, s)
    let high = .95, skip = false
    for (const t of mine) {
      const d = s - t.s
      if (t.kind === 'ramp') {
        const lip = d - t.length / 2, reach = 34 * Math.sqrt(t.size)
        if (d > -t.length / 2 && lip <= 0) high = Math.max(high, .95 + 0)
        else if (lip > 0 && lip < reach) high = Math.max(high, .95 + (t.size + 1.5) * 4 * (lip / reach) * (1 - lip / reach) + t.size * (1 - lip / reach))
      } else if (t.kind === 'trampoline' && d > 1 && d < 56) high = Math.max(high, .95 + 5.4 * 4 * (d / 56) * (1 - d / 56))
      else if (t.kind === 'ditch' && d > -2 && d < 16) high = Math.max(high, 1.7)
      if (!groundKinds.has(t.kind) && t.kind !== 'mud' && t.kind !== 'puddle' && t.kind !== 'pond' && t.kind !== 'flowers' && t.kind !== 'plane' && Math.abs(d) < 2.6 + t.length / 2) skip = true
    }
    if (!skip) b.add('shoe', id, s, x, .3, 1.1, yaw, high)
  }
}

// Beside the trails: something alone every now and then, thinner the further
// out. Where no string runs, most of it stands on the way a helped car takes.
function lone(track: Track, b: Builder, trails: readonly Trail[]) {
  const near = (s: number, x: number, along: number, across: number) => b.toys.some(t => {
    const d = Math.abs(t.s - s)
    return Math.min(d, track.length - d) < along + t.length / 2 && Math.abs(t.x - x) < across + t.width / 2
  })
  const strung = (s: number, side: number) => trails.some(t => t.side === side && s > t.start + 14 && s < t.end - 22)
  const field = track.id === 'airport'
  const put = (s: number, x: number, r: number) => {
    if (field && r < .3) b.add('cone', -1, s, x, .5, 5.2, 0, 5)
    else if (r < .42) b.add('bale', -1, s, x, 1.35, 1.35, 3 * b.random(), 1.35)
    else if (r < .56) b.add('haystack', -1, s, x, 3, 3, 0, 1.6)
    else if (r < .68) b.add('drum', -1, s, x, 1.8, 2.2, 0, 3)
    else if (r < .8) b.add('churn', -1, s, x, 1.6, 2, 0, 3)
    else if (r < .9) b.add('puddle', -1, s, x, 5, 3.4, 0, .12)
    else b.add('flowers', -1, s, x, 16, 7, 0, bedOf(b.random()))
  }
  // The elves live at the back of the widest meadow in the middle of the lap.
  let home: [s: number, x: number] | undefined, widest = 9
  for (let s = track.length * .3; s < track.length * .8; s += 10) for (const side of [-1, 1] as const) {
    const room = Math.min(20, extraRoom(track, s, side)), x = side * (vergeEdge(track, s, side) - 4)
    if (room > widest && b.free(s, x, 3.4) && b.free(s - 40, x, 2) && !near(s, x, 10, 3)) { widest = room; home = [s, x] }
  }
  if (home) b.add('elfstone', -1, home[0], home[1], 5, 5, 0, 3.2)
  // Who drives beside a string and not along it finds something too, now on this side of it, now on that.
  trails.forEach((t, i) => {
    for (let s = t.start + 48 + 20 * b.random(), way = i % 2 ? 1 : -1; s < t.end - 40; s += 30 + 14 * b.random()) {
      const x = trailAt(t.line, s).x + way * (4.6 + 1.8 * b.random()), wide = stuntDivide(track, s)
      if (!b.free(s, x, 1.6) || near(s, x, 7, 1.6) || wide && Math.abs(x) < wide + 2) continue
      put(s, x, b.random())
      way = -way
    }
  })
  for (const side of [-1, 1] as const) {
    for (let s = 60 + 40 * b.random(); s < track.length - 60; s += 34 + 40 * b.random()) {
      const room = extraRoom(track, s, side)
      if (room < 5) continue
      const road = vergeEdge(track, s, side) - room, x = side * (road + 2.6 + (room - 5) * b.random() ** 1.6)
      const wide = stuntDivide(track, s)
      if (near(s, x, 10, 3) || !b.free(s, x, 1.6) || wide && Math.abs(x) < wide + 2) continue
      put(s, x, b.random())
    }
    // Between the strings: a row of five bales, a pair of banks, or one thing, every second or so.
    for (let s = 70, k = Math.floor(6 * b.random()); s < track.length - 70; s += 6) {
      const room = extraRoom(track, s, side), road = vergeEdge(track, s, side) - room, wide = stuntDivide(track, s)
      if (room < 5 || strung(s, side)) continue
      const x = side * Math.max(road + clamp(room * .45, 2.6, 11) + 2.4 * (b.random() - .5), wide ? wide + 2.8 : 0)
      if (!b.free(s, x, 1.4) || near(s, x, 9, 3)) continue
      const kind = k++ % 5
      if (kind === 1 && room > 9 && b.free(s, x, 4.2)) for (let i = -1; i <= 1; i++) b.add('bale', -1, s + Math.abs(i), x + i * 2.3, 1.35, 1.35, .4 * i, 1.35)
      else if (kind === 3 && room > 8 && !wide && b.free(s, x, 3) && b.free(s + 22, x, 3)) for (let i = 0; i < 2; i++) b.add('whoop', -1, s + 11 * i, x, 5.5, Math.min(11, room - 2), 0, .5)
      else put(s, x, b.random())
      s += 30 + 22 * b.random()
    }
  }
}

// The same places in the snow: ids, stations and ground are equal in both
// seasons, so a race goes the same way whatever lies on the grass.
function snowed(plan: RoughPlan): RoughPlan {
  const toys = plan.toys.map((t): Toy => {
    switch (t.kind) {
      case 'mud': return { ...t, kind: 'pond', length: t.length + 5, width: t.width + 4, size: 0 }
      case 'puddle': return { ...t, kind: 'drift', length: 2.4, width: 4, size: 1 }
      case 'haystack': return { ...t, kind: 'drift', size: t.size * .75 }
      case 'flowers': return { ...t, size: 4 }
      case 'bale': return t.id % 5 < 2 ? { ...t, kind: 'snowball' } : t
    }
    return t
  })
  return { toys, trails: plan.trails }
}

const plans = new WeakMap<Track['at'], [RoughPlan?, RoughPlan?]>()
/** Pure: the same list on every computer, kept for each course and season. */
export function roughPlan(track: Track, winter: boolean): RoughPlan {
  let known = plans.get(track.at)
  if (!known) plans.set(track.at, known = [])
  const plan = known[0] ??= lay(track)
  return winter ? known[1] ??= snowed(plan) : plan
}
