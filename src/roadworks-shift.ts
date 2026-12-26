import * as T from 'three'
import type { RockPiece } from './rock-body'
import type { DigControl, Hands } from './roadworks-dig'
import { reachLeast, reachMost } from './roadworks-digger'

// What a digger does while one key is held: it looks for the next bite, digs,
// swings over the lorry, tips and comes back. Whoever steers chooses where the
// next bite is, or the nearest place to it where there is something to take; two
// seconds without steering and it chooses again by itself, always where most is
// left. A boulder in its way it breaks first, and
// the pieces go into the bucket like everything else.

export interface Bed { x: number, z: number, rim: number, radius: number }
export interface ShiftPlan {
  /** What shall be left of the ground at a place. */
  floor(x: number, z: number): number
  /** How far to the left and right of the way its tracks point it digs, in radians. */
  arc: readonly [number, number]
  /** Where the bucket goes that is full. Nothing: it holds it up and waits. */
  bed(): Bed | undefined
  /** Which way it looks while it waits. */
  rest: number
  /** The boulder that is to be broken now, if any. */
  boulder?(): RockPiece | undefined
  /** So much further round it reaches for a piece of rock. Given, it takes all of them one after another, before any earth. */
  around?: number
  /** It rests with an empty bucket. */
  rests?(): boolean
}
export type ShiftState = 'looks' | 'digs' | 'carries' | 'tips' | 'breaks' | 'waits' | 'idle'
/** What the bucket missed it takes from a little further out, and then from a little nearer. */
const again = [0, .35, -.35, .6]
const clamp = T.MathUtils.clamp, turnBy = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class DigShift {
  state: ShiftState = 'looks'
  /** Bites taken. */
  bites = 0
  /** Nothing is left to take. */
  bare = false
  private readonly hands: Hands = { reach: 0, swing: 0, press: false, held: false }
  /** Where the next bite is: which way from its tracks, and how far out. */
  private look = 0; private r = 6
  /** Which way somebody steers it. */
  private aim = 0
  /** Seconds since somebody steered. */
  private free = 9
  private chosen = false
  private readonly tried = new Map<RockPiece, number>()
  private piece?: RockPiece
  /** The last bucket held a piece of rock: the next one is for earth. */
  private rocky = false

  constructor(readonly dig: DigControl, readonly plan: ShiftPlan) {
    dig.auto = false
    dig.stand = true
    this.look = dig.digger.look
  }
  /** It chooses anew. */
  again() { this.chosen = this.bare = this.rocky = false; this.piece = undefined; this.tried.clear() }

  /** The lorry is empty again: what it could not take before it tries once more. */
  fresh() { this.tried.clear() }

  /** Where the next bite will be, or the boulder that is broken before it: for a lens that wants to stand there first. */
  next(stone = this.plan.boulder?.()) {
    const { root, heading } = this.dig.digger, { chosen, bare, piece, look, r } = this
    if (stone?.tough) return { x: stone.at.x, z: stone.at.z, look: Math.atan2(stone.at.x - root.position.x, root.position.z - stone.at.z) }
    this.choose()
    const way = heading + this.look, at = this.bare ? undefined : { x: root.position.x + Math.sin(way) * this.r, z: root.position.z - Math.cos(way) * this.r, look: way }
    this.chosen = chosen; this.bare = bare; this.piece = piece; this.look = look; this.r = r
    return at
  }

  /** dt: the machine's own time, which stands still when the key is let go. */
  update(dt: number, steer = 0) {
    if (!(dt > 0)) return
    const { dig, hands, plan } = this, { digger } = dig, { root } = digger
    hands.reach = hands.swing = 0; hands.press = hands.held = false
    if (Math.abs(steer) > .2) {
      if (this.free > 2) this.aim = clamp(turnBy(digger.look - digger.heading), plan.arc[0], plan.arc[1])
      else this.aim = clamp(this.aim + steer * dt * .8, plan.arc[0], plan.arc[1])
      this.free = 0
      if (!this.piece) this.chosen = false
    } else this.free += dt
    dig.bed = plan.bed()
    if (dig.mode === 'strike') { hands.held = true; this.state = 'breaks' }
    else if (dig.mode === 'dig') this.state = 'digs'
    else if (dig.mode === 'tip') this.state = 'tips'
    else if (dig.loaded) {
      const { bed } = dig
      this.chosen = false
      if (digger.equip('bucket')) dig.swapped?.()
      if (bed) {
        const look = Math.atan2(bed.x - root.position.x, root.position.z - bed.z), off = turnBy(look - digger.look), far = Math.hypot(bed.x - root.position.x, bed.z - root.position.z)
        this.state = 'carries'
        // The last bit of the way the arm finds by itself.
        this.turn(look, .3)
        hands.press = Math.abs(off) < .07 && Math.abs(digger.r - far) < .35 && this.calm
      } else {
        this.state = 'waits'
        this.turn(plan.rest)
        hands.reach = clamp((5.6 * digger.size - digger.r) * 1.6, -1, 1)
      }
    } else this.seek()
    this.was = digger.look
    dig.update(dt, hands)
    this.swing = Math.abs(turnBy(digger.look - this.was)) / dt
    if (hands.press && dig.mode === 'dig') { this.bites++; this.chosen = false }
  }
  private was = 0; private swing = 0
  private get calm() { return this.swing < .16 }
  /** Never round by the back: the way it came is the way it goes. */
  private turn(look: number, near = 0) { const { look: now, heading } = this.dig.digger, off = turnBy(look - heading) - turnBy(now - heading); this.hands.swing = Math.abs(off) < near ? 0 : clamp(off * 2.6, -1, 1); return Math.abs(off) }

  private seek() {
    const { dig, hands, plan } = this, { digger } = dig, { root } = digger, stone = plan.boulder?.()
    if (stone?.tough) {
      // The hammer, over its middle.
      if (digger.equip('hammer')) dig.swapped?.()
      this.state = 'breaks'
      dig.stone = stone
      const far = clamp(Math.hypot(stone.at.x - root.position.x, stone.at.z - root.position.z), reachLeast * digger.size, reachMost * digger.size), off = this.turn(Math.atan2(stone.at.x - root.position.x, root.position.z - stone.at.z))
      hands.reach = clamp((far - digger.r) * 2, -1, 1)
      hands.press = hands.held = off < .08 && Math.abs(far - digger.r) < .3 && this.calm
      this.chosen = false
      return
    }
    dig.stone = undefined
    if (digger.equip('bucket')) dig.swapped?.()
    if (plan.rests?.()) { this.state = 'idle'; this.turn(plan.rest); this.chosen = false; return }
    if (!this.chosen) this.choose()
    if (this.piece && (this.piece.state !== 'loose' || !dig.rocks?.pieces.includes(this.piece))) { this.piece = undefined; this.chosen = false; return }
    if (this.bare) { this.state = 'idle'; this.turn(plan.rest); this.chosen = this.free % 1 < .9; return }
    this.state = 'looks'
    const off = this.turn(digger.heading + this.look)
    hands.reach = clamp((this.r - digger.r) * 2.2, -1, 1)
    hands.press = off < .07 && Math.abs(this.r - digger.r) < .35 && this.calm
    dig.goal = this.piece
    if (hands.press) this.rocky = !!this.piece
    if (hands.press && this.piece) { this.tried.set(this.piece, (this.tried.get(this.piece) ?? 0) + 1); this.piece = undefined }
  }
  /** Where a bite takes most: how much lies above the floor on the way the teeth go. */
  private worth(look: number, r: number) {
    const { dig, plan } = this, { digger, site, rocks } = dig, { root, size } = digger, a = digger.heading + look, s = Math.sin(a), c = Math.cos(a)
    let sum = 0
    for (let i = 0; i < 6; i++) {
      const q = r - 2.35 * size * i / 6, x = root.position.x + s * q, z = root.position.z - c * q, h = site.height(x, z)
      sum += clamp(h - plan.floor(x, z), 0, 1.1)
      // Not through a boulder that stands.
      if (rocks && rocks.top(x, z) > h + .12) { const p = rocks.near(this.v.set(x, h + .3, z), .5); if (p?.tough) return -1 }
    }
    return sum / 6
  }
  private readonly v = new T.Vector3()
  /** A piece of rock still lies there that it can take. */
  get stony() { return !!this.nearest(0) }
  /** The loose piece of rock it takes next, seen from where the arm points. */
  private nearest(now: number) {
    const { dig, plan: { arc, around = .7 } } = this, { digger, rocks } = dig, { root, size } = digger
    let near = 1e9, best: RockPiece | undefined
    if (rocks) for (const p of rocks.pieces) {
      const tries = this.tried.get(p) ?? 0
      if (p.state !== 'loose' || p.tough || p.v.length() > .5 || tries > 3) continue
      const dx = p.at.x - root.position.x, dz = p.at.z - root.position.z, far = Math.hypot(dx, dz), a = turnBy(Math.atan2(dx, -dz) - digger.heading)
      // One that lies close to the tracks it tries twice, when there is no other.
      const close = far < reachLeast * size - .1, way = Math.abs(a - now) + far * .05 + (close ? 9 : 0)
      if (far < reachLeast * size - .8 || close && tries > 1 || far > reachMost * size - .4 || a < arc[0] - around || a > arc[1] + around) continue
      if (way < near) { near = way; best = p }
    }
    return best
  }
  private choose() {
    const { dig, plan } = this, { digger } = dig, { root, size } = digger, least = reachLeast * size + 2.35 * size - .5, most = reachMost * size - .1
    this.chosen = true
    this.bare = false
    this.piece = undefined
    const now = turnBy(digger.look - digger.heading), steered = this.free < 2
    // Pieces of rock that lie loose go in between the bites.
    if (!steered && !(this.rocky && plan.around === undefined)) {
      const p = this.piece = this.nearest(now)
      if (p) { this.look = turnBy(Math.atan2(p.at.x - root.position.x, root.position.z - p.at.z) - digger.heading); this.r = clamp(Math.hypot(p.at.x - root.position.x, p.at.z - root.position.z) + 1.1 + again[this.tried.get(p) ?? 0], least, most); return }
    }
    let best = -1
    this.bare = true
    const [from, to] = plan.arc
    for (let i = steered ? -1 : 0; i <= 8; i++) {
      const a = i < 0 ? this.aim : from + (to - from) * i / 8, off = steered ? .9 * Math.abs(a - this.aim) : .05 * Math.abs(a - now)
      for (let k = 0; k < 4; k++) {
        const r = least + (most - least) * k / 3, w = this.worth(a, r)
        if (w - off > best) { best = w - off; this.r = r; this.look = a; this.bare = w < .06 }
      }
    }
  }
}
