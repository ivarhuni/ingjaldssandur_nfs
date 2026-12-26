import * as T from 'three'
import { V, view, type Work } from './work'
import { clamp, floor, mix, settle, soft } from './layout'
import type { Bearing, Grip } from './man'
import { both, type Who } from './stage'

// One of the two on his little loader, as beats 2 and 3 draw him: where it stands, how it leans on its springs,
// what he looks at. Who drives it, and when, stands in loaders.ts and lump.ts.

/** Metres from the middle of a loader to the edge of its bucket, and how wide that is. */
export const edge = 1.02, bucket = 1.15
/** Where the two stand when the floor is clean: beat 2 ends there and beat 3 begins. Aron Máni comes from the door, Jói Afi from the room. */
export const atLump = [{ x: -2.14, z: 11.05, yaw: -Math.PI / 2 }, { x: -3.92, z: 9.40, yaw: 0 }] as const

/** Where beat 2 leaves the lens and beat 3 takes it up: low, so that the last lump is a mountain between the two of them. */
export const corner = view(-1.60, 1.40, 6.20, -3.0, 1.0, 10.2, 40)

export class Rider {
  x = 0
  z = 0
  yaw = 0
  /** Metres a second it goes, forwards. */
  pace = 0
  /** Up on its rear wheels like a pony, 0 to 1, or nose down (radians, below 0); off the floor, metres; the bucket over the floor and tipped out. */
  rear = 0
  air = 0
  lift = 0
  tip = 0
  /** How hard it pulls, for what is heard. */
  pull = 0
  /** He is thrown forwards (1) or back (-1), and it dies away. */
  jolt = 0
  /** It pushes against something that does not move; its lamps stretch up; its two arms are thrown up. 0 to 1. */
  strain = 0
  peek = 0
  arms = 0
  swivels = true
  /** So far its lamps are turned on their stalks: out of a heap they look at whoever plays, wherever it drives. */
  private swivel = 0
  /** Seconds since its lamps blinked. */
  blinks = 9
  /** He stands up on his seat by so much, metres: out of what lies round him. */
  rise = 0
  /** Seconds he still laughs. */
  cheer = 0
  /** He is not on it: beat 3 has thrown him off. */
  off = false
  look?: T.Vector3
  bearing: Bearing = {}
  private y = floor
  private went = 0
  private wasYaw = 0
  private hopped = 9
  private high = 0
  private readonly hands: [Grip, Grip] = [{ at: V(), palm: [0, -1, .2], fingers: [.1, -.2, 1] }, { at: V(), palm: [0, -1, .2], fingers: [-.1, -.2, 1] }]
  private readonly v = V()
  constructor(readonly who: Who, readonly work: Work) {}
  get man() { return this.work.men[this.who] }
  get loader() { return this.work.loaders[this.who] }
  /** Stands there at once. */
  put(x: number, z: number, yaw: number) {
    this.x = x; this.z = z; this.yaw = this.wasYaw = yaw; this.went = this.pace = this.rear = this.air = this.lift = this.tip = this.jolt = this.cheer = this.pull = this.strain = this.peek = this.arms = this.up_ = this.rise = 0; this.off = false; this.hopped = 9
    this.y = this.ground(); this.man.place(x, this.y, z, yaw)
    this.show(true)
  }
  show(yes: boolean) { this.loader.root.visible = this.man.root.visible = yes }
  /** So far this way since the last picture: the wheels turn by it. */
  roll(metres: number) { this.went += metres }
  /** A little hop, all of it. */
  hop(high = .09) { if (this.hopped < .3) return false; this.hopped = 0; this.high = high; this.loader.hiccup(); return true }
  private ground() { const { house } = this.work; return Math.max(house.foot(this.x, this.z), floor - .1) + house.layer.top(this.x, this.z) * .45 }
  /** A place before or beside it: metres to its left, over the boards and ahead. */
  at(side: number, y: number, ahead: number, out: T.Vector3) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return out.set(this.x + c * side + s * ahead, this.y + y, this.z - s * side + c * ahead) }
  private up_ = 0
  private readonly sat = V()
  private get lifted() { return this.air + (this.hopped < .3 ? this.high * Math.sin(Math.PI * this.hopped / .3) : 0) }
  /** spin: a turn on the spot on top of the way it looks. */
  draw(dt: number, spin = 0) {
    const { loader, man, hands, v } = this, { root } = loader
    this.hopped += dt; this.cheer = Math.max(0, this.cheer - dt); this.jolt *= Math.exp(-dt * 4.5)
    this.y += (this.ground() - this.y) * (1 - Math.exp(-dt * 14))
    const yaw = this.yaw + spin, round = yaw - this.wasYaw, turning = clamp(Math.atan2(Math.sin(round), Math.cos(round)) / Math.max(dt, 1e-3) * .25, -1, 1)
    this.wasYaw = yaw
    root.position.set(this.x, this.y + this.lifted, this.z)
    root.rotation.set(Math.min(0, this.rear), yaw + Math.PI, 0, 'YXZ')
    loader.rear(Math.max(0, this.rear)); loader.strain(this.strain); loader.peek(this.peek)
    loader.bucket(clamp(this.lift), clamp(this.tip)); loader.update(dt, this.went, turning)
    // Out of a heap the two lamps look far apart, like the eyes of a crab: lit, large, half a metre over it.
    const up = clamp(this.peek), wide = .125 + .20 * up, high = (this.who ? .52 : .44) * up * up; this.blinks += dt
    const to = this.work.eye, behind = Math.atan2(to.x - this.x, to.z - this.z) - yaw, turn = this.swivels && up > .3 ? Math.atan2(Math.sin(behind), Math.cos(behind)) : 0
    this.swivel += (turn - this.swivel) * (1 - Math.exp(-dt * 7))
    this.work.lamps(this.who, up > .12)
    loader.eyes.forEach((e, i) => { e.position.x = (i ? wide : -wide) * (loader.eyes[0].position.x > loader.eyes[1].position.x ? -1 : 1); e.position.y += high; e.rotation.y = this.swivel; const s = 1 + .62 * up; e.scale.set(s, s * (1 - .86 * up * Math.max(0, 1 - Math.abs(this.blinks - .10) / .10)), s) })
    this.went = 0
    if (this.off) return
    // He sits on it wherever it goes, and has a lever in each fist.
    const s = Math.sin(yaw), c = Math.cos(yaw), child = !this.who, pitch = loader.body.rotation.x + root.rotation.x
    root.updateMatrixWorld(true); this.work.house.home(loader.seat.getWorldPosition(this.sat), this.sat)
    man.yaw = yaw; man.at.set(this.sat.x, this.y, this.sat.z)
    man.root.position.copy(man.at)
    const glad = this.cheer > 0, look = this.look, k = 1 - Math.exp(-dt * 14)
    this.up_ += (this.arms - this.up_) * k
    for (const i of both) {
      const side = i ? .165 : -.165, ahead = (child ? .30 : .36) + .03 * Math.sin(this.pull * 3 + i * 3)
      v.set(this.sat.x + c * side + s * ahead, this.sat.y + (child ? .10 : .13) + pitch * .3, this.sat.z - s * side + c * ahead)
      if (this.up_ > .01) { const y = this.sat.y + (child ? .86 : 1.22) + .07 * Math.sin(this.hopped * 21 + i * 2), out = child ? .25 : .36, n = i ? 1 : -1; v.lerp(this.w.set(this.sat.x + c * n * out, y, this.sat.z - s * n * out), this.up_) }
      const g = hands[i]
      this.work.house.root.localToWorld(g.at.copy(v))
      if (this.up_ > .5) { g.palm = [i ? -.4 : .4, 0, 1]; g.fingers = [i ? .3 : -.3, 1, .1] } else { g.palm = [0, -1, .2]; g.fingers = [i ? -.1 : .1, -.2, 1] }
    }
    man.pose(dt, {
      lean: .08 + .10 * this.pull + .34 * this.jolt - pitch * .75, look, seat: (this.sat.y + this.rise - this.y) * 100, legs: child ? { swing: 1.25, knee: 1.15, out: .20 } : { swing: 1.40, knee: 1.35, out: .24 },
      hands, face: glad ? 'grin' : 'smile', brows: glad ? .8 : .25, quick: glad, roll: -.10 * turning, ...this.bearing,
    })
  }
  private readonly w = V()
}
/** Where a hand is when his arm goes up beside his head (1), out (.5) or hangs (0): in the world, for a man who stands or sits. */
export function reach(work: Work, who: Who, side: 0 | 1, high: number, ahead: number, out: Grip) {
  const { man } = { man: work.men[who] }, k = who ? 1.42 : 1, s = side ? 1 : -1, wide = (.24 + .13 * Math.sin(Math.PI * clamp(high))) * k, y = mix(.42, 1.32, high) * k, c = Math.cos(man.yaw), n = Math.sin(man.yaw)
  out.at.set(man.at.x + c * s * wide + n * ahead * k, man.at.y + y, man.at.z - n * s * wide + c * ahead * k)
  work.house.root.localToWorld(out.at)
  return out
}
