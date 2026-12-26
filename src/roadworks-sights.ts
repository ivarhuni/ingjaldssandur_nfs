import * as T from 'three'
import type { Sight } from './calm-lens'
import type { DigShift } from './roadworks-shift'

// The front row of the road work: where a child would stand at a real one. Each
// is a place for the lens that follows from what the step knows already: the
// bite, the heap, the tailgate, the drum, the mouth of the pipe.

type Ground = (x: number, z: number) => number
export interface Place { readonly x: number, readonly z: number }
/** Where the teeth go in, and which way the arm looks then (as a heading: 0 is along -z). */
export interface Bite extends Place { readonly look: number }
/** What an arm can sweep over: its middle, how far it reaches, and between which two ways. */
export interface Sweep extends Place { readonly far: number, readonly from: number, readonly to: number }

/** Nothing of an arm or a bucket comes nearer to the lens, metres. */
export const armGap = 2.2
/** So high it is at least over the ground it stands on. */
export const eyeHigh = .9
/** The lens at a bite: how far beyond it, how far round to the side when nothing else is said, how high over it. */
const beyond = 4.8, round = .42, above = 1.45
const turnBy = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Metres from a place to the nearest one the arm comes to. */
export function gapTo({ x, z, far, from, to }: Sweep, p: Place) {
  const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), past = Math.abs(turnBy(Math.atan2(dx, -dz) - (from + to) / 2)) - (to - from) / 2
  if (past <= 0) return d - far
  if (past >= Math.PI / 2) return d
  // Beside all of it: to the arm where it stands farthest round.
  const along = d * Math.cos(past), off = d * Math.sin(past)
  return along > far ? Math.hypot(along - far, off) : off
}

/** Before the bite, looking back over it at the digger. side: -1 left of its arm, 1 right. teeth: where they go in, when the lens keeps to a place beside it. */
export function biteSight(ground: Ground, arm: Sweep, stand: T.Vector3, bite: Bite, side: -1 | 1, off = round, teeth: Place = bite): Sight {
  const way = bite.look + side * off, s = Math.sin(way), c = Math.cos(way), eye = new T.Vector3(), low = ground(bite.x, bite.z)
  // Out, until the whole swing of the arm goes by before it.
  for (let d = beyond; ; d += .1) { eye.set(bite.x + s * d, 0, bite.z - c * d); if (d > 9 || gapTo(arm, eye) >= armGap) break }
  eye.y = Math.max(low + above, ground(eye.x, eye.z) + eyeHigh)
  // And up, until no hump lies before the teeth: a step nearer to the digger than they go in, down in what they have dug.
  const x = teeth.x + (stand.x - teeth.x) * .12, z = teeth.z + (stand.z - teeth.z) * .12, foot = ground(x, z)
  for (let u = .1; u < .95; u += .06) eye.y = Math.max(eye.y, Math.min(stand.y + 7, foot + (ground(x + (eye.x - x) * u, z + (eye.z - z) * u) + .1 - foot) / u))
  // The digger in the middle, the bite low before it, and the lorry whole on its other side.
  const over = -side * 1.4
  return { eye, aim: new T.Vector3(stand.x + (bite.x - stand.x) * .32 + Math.cos(bite.look) * over, stand.y + .4, stand.z + (bite.z - stand.z) * .32 + Math.sin(bite.look) * over), fov: 45, travel: 2.6 }
}

/**
 * The lens in the front row of a digger. It stands before the bite, and takes a step to the side while a bucket is
 * carried away when the next bite is not where the last ones were: at most once in three buckets.
 */
export class FrontRow {
  sight!: Sight
  /** The bite it stands at, and how many buckets ago it came there. */
  private bite: Bite = { x: 0, z: 0, look: 0 }; private since = 0
  private carried = false
  /** first: where it stands when there is nothing to bite yet. side: -1 left of the arm, 1 right; off: how far round. */
  constructor(private readonly shift: DigShift, private readonly ground: Ground, private readonly arm: Sweep, private readonly stand: T.Vector3, private readonly side: -1 | 1, private readonly first: Bite, private readonly off = round) { this.go() }
  begin() { this.go(); this.since = 2; this.carried = false }
  private go(next = this.shift.next() ?? this.first) {
    this.bite = next; this.since = 0
    // It goes half as far as the bites do and hardly turns: the lorry stays in the picture.
    const { x, z, look } = this.first
    this.sight = biteSight(this.ground, this.arm, this.stand, { x: (x + next.x) / 2, z: (z + next.z) / 2, look: look + .3 * turnBy(next.look - look) }, this.side, this.off, next)
  }
  /** Once a frame. last: nothing is dug any more after this bucket. stone: the boulder that is broken next. */
  update(last: boolean, stone?: () => Parameters<DigShift['next']>[0]) {
    const carries = this.shift.state === 'carries', { bite } = this
    if (carries && !this.carried && ++this.since >= 3 && !last) {
      const next = this.shift.next(stone?.())
      if (next && Math.hypot(next.x - bite.x, next.z - bite.z) > 1.6) this.go(next)
    }
    this.carried = carries
  }
}

/** Five metres from the heap, behind the lorry and to one side of it: along is the way it stands, side -1 its left and 1 its right. */
export function heapSight(ground: Ground, heap: Place, along: number, side: -1 | 1): Sight {
  const s = Math.sin(along), c = Math.cos(along), x = heap.x - s * 3.2 + c * side * 3.85, z = heap.z + c * 3.2 + s * side * 3.85, y = ground(heap.x, heap.z)
  return { eye: new T.Vector3(x, Math.max(y + 1.35, ground(x, z) + eyeHigh), z), aim: new T.Vector3(heap.x + s * 2, y + 1.35, heap.z - c * 2), fov: 53, travel: 2.6 }
}

/** Before a lorry that backs up, over its load, going along with it. */
export function loadSight(into: Sight, { x, y, z }: T.Vector3, heading: number, ground: Ground) {
  const s = Math.sin(heading), c = Math.cos(heading)
  into.eye.set(x - s * 12.5 + c * 3.4, 0, z + c * 12.5 + s * 3.4)
  into.eye.y = Math.max(y + 5.2, ground(into.eye.x, into.eye.z) + 2)
  into.aim.set(x + s * 5, y + 1, z - c * 5)
}

/** Beside a lorry at the height of its tailgate, going along with it. */
export function tailSight(into: Sight, { x, z }: Place, heading: number, road: number) {
  const s = Math.sin(heading), c = Math.cos(heading)
  into.eye.set(x - s * 7.4 - c * 3.4, road + 1.45, z + c * 7.4 - s * 3.4)
  into.aim.set(x - s * 3.1, road + .85, z + c * 3.1)
}

/** Before the drum and to one side of it, at the height of its axle: the drum, the new road under it, and whoever drives it. drum: where it touches the ground. */
export function drumSight(into: Sight, drum: T.Vector3, heading: number, road: number) {
  const s = Math.sin(heading), c = Math.cos(heading), { x, z } = drum
  into.eye.set(x + s * 6.2 - c * 3.9, road + 1.9, z - c * 6.2 - s * 3.9)
  into.aim.set(x - s * 1.2 + c * .3, road + 1.65, z + c * 1.2 + s * .3)
}

/** Down in the dry bed before the pipe. out: which way its mouth looks. */
export function mouthSight(ground: Ground, mouth: T.Vector3, out: number): Sight {
  const way = out + .36, x = mouth.x + Math.sin(way) * 2.6, z = mouth.z - Math.cos(way) * 2.6
  return { eye: new T.Vector3(x, ground(x, z) + 1.1, z), aim: new T.Vector3(mouth.x, mouth.y - .12, mouth.z), fov: 44, travel: 3 }
}
