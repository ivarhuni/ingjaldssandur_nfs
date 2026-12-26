import * as T from 'three'
import type { Hero } from './story-acting-rig'
import { builds, type HandShape, type HeroPose, type V3 } from './story-acting'
import type { Tool } from './hands-tools'

// Aron Máni or Jói afi at work: he stands where he is put, turns to what he aims at, holds
// the tool in both hands and feels it: a heavy one swings after, a jet pushes him back.
// He goes in little hops, as the figures of this game do. Nothing here is a recorded clip.

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))
/** A spring that catches up and swings a little past. */
export class Spring {
  v = 0
  constructor(public x = 0, private readonly stiff = 120, private readonly damp = 16) {}
  to(goal: number, dt: number, stiff = this.stiff, damp = this.damp) {
    for (let left = Math.min(dt, .1); left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v += ((goal - this.x) * stiff - this.v * damp) * h; this.x += this.v * h }
    return this.x
  }
}
export type Mood = 'work' | 'cheer' | 'laugh' | 'look' | 'wet'

export class Worker {
  readonly root = new T.Group()
  /** The working end of the tool in the world, and the way it points. */
  readonly tip = new T.Vector3()
  readonly way = new T.Vector3(0, 0, 1)
  readonly tail = new T.Vector3()
  tool?: Tool
  /** The tool he is changing to comes in with a flourish. */
  private flourish = 0
  private next?: Tool
  private swaps = false
  private readonly yaw = new Spring(0, 90, 15)
  private readonly pitch = new Spring(0, 150, 15)
  private readonly turn = new Spring(0, 60, 14)
  private readonly back = new Spring(0, 160, 13)
  private hop = 0
  private stood = 0
  private time: number
  private readonly was = new T.Vector3()
  private readonly holder = new T.Group()
  /** What he has laid down. It stays with him, unseen, so that the stage frees it with everything else. */
  private readonly laid = new T.Group()
  private readonly q = new T.Quaternion()
  private readonly v = new T.Vector3()
  private readonly up = new T.Vector3(0, 1, 0)
  private fresh = true
  mood: Mood = 'work'
  /** Turned round this much further, in radians: for somebody a machine whirls about. */
  spin = 0
  /** 0 on his feet to 1 on his back, feet forward, and how far he has rolled over on that back, in radians. */
  lie = 0
  roll = 0
  /** 0 standing to 1 at a full run. */
  private run = 0
  /** How wet he is, 0 to 1: his hair hangs and he blinks. */
  wet = 0
  /** A place in the world that he leans his right hand on, for a button, and whether he does so now. */
  readonly button = new T.Vector3()
  leans = false
  private leant = 0
  /** Against grandfather. */
  readonly size: number
  constructor(readonly hero: Hero) {
    this.time = hero.who === 'aron' ? 0 : 3.7
    this.size = hero.who === 'aron' ? .66 : 1
    this.root.name = hero.who === 'aron' ? 'Aron Máni at work' : 'Jói afi at work'
    this.root.rotation.order = 'YXZ'
    this.laid.visible = false
    this.root.add(hero.rig, this.holder, this.laid)
    hero.rig.position.set(0, 0, 0)
    hero.rig.rotation.set(0, 0, 0)
    this.holder.scale.setScalar(this.size)
  }
  hold(tool: Tool | undefined) {
    if (tool === (this.swaps ? this.next : this.tool)) return
    this.next = tool
    this.swaps = true
    this.flourish = 1
    if (!this.tool) this.take()
  }
  private take() {
    if (this.tool) this.laid.add(this.tool.root)
    this.tool = this.next
    this.next = undefined
    this.swaps = false
    if (this.tool) this.holder.add(this.tool.root)
  }
  /** Puts it into his hands, or takes it out of them, at once and without a flourish. */
  give(tool: Tool | undefined) { this.next = tool; this.take(); this.flourish = 0 }
  /** He is changing tools: nothing comes out of either. */
  get swapping() { return this.flourish > .04 }
  /** Push from what he holds: a burst of water, a blow of the hammer. */
  kick(strength: number) { this.back.v -= strength * 6 }
  /** Puts him somewhere without a hop. */
  place(x: number, y: number, z: number, yaw: number) { this.root.position.set(x, y, z); this.was.copy(this.root.position); this.turn.x = yaw; this.turn.v = 0; this.root.rotation.y = yaw; this.fresh = true }

  /** One frame. at is where he should stand, target what he aims at (the world), press how hard the tool works. */
  step(dt: number, at: T.Vector3, target: T.Vector3, press: number, facing?: number) {
    const { root, hero, size, v } = this, child = hero.who === 'aron', build = builds[hero.who]
    this.time += dt
    root.position.copy(at)
    const went = this.was.distanceTo(at)
    this.was.copy(at)
    this.stood = went > .15 * dt ? 0 : this.stood + dt
    const run = this.run += (clamp((went / Math.max(dt, 1e-3) - 3) / 3, 0, 1) * +(went < 1) - this.run) * (1 - Math.exp(-dt * 6))
    // Two hops a second and a half, one for each leg's worth of way.
    if (this.stood < .12 || this.hop % 1 > .02) this.hop += dt * (3.1 + .7 * run)
    const air = Math.abs(Math.sin(Math.PI * this.hop)) * (this.stood < .12 || this.hop % 1 > .02 ? 1 : 0)
    // ---- the body turns to the work, the tool goes ahead of it
    const lean = this.leant += (+this.leans - this.leant) * (1 - Math.exp(-dt * (this.leans ? 14 : 9)))
    // With a hand on a button he stands a little sideways to it, so his right arm is long enough.
    const want = this.leans ? Math.atan2(this.button.x - at.x, this.button.z - at.z) + .30 : facing ?? Math.atan2(target.x - at.x, target.z - at.z)
    if (this.fresh) { this.turn.x = want; this.yaw.x = 0; this.pitch.x = 0; this.fresh = false }
    const goal = this.turn.x + wrap(want - this.turn.x), off = wrap(want - this.turn.x)
    root.rotation.y = this.turn.to(Math.abs(off) > .30 || this.stood < .1 ? goal : this.turn.x + off * .35, dt) + this.spin
    root.rotation.x = -Math.PI / 2 * this.lie
    root.position.y += this.lie * (.17 + .10 * Math.abs(Math.sin(this.roll)))
    hero.rig.rotation.y = this.roll
    const heavy = this.tool?.weight ?? 1, chest = (build.hip + build.shoulder[1]) * .01
    v.copy(target).sub(at)
    const flat = Math.hypot(v.x, v.z), aimYaw = clamp(wrap(Math.atan2(v.x, v.z) - root.rotation.y), -1.1, 1.1), aimPitch = clamp(Math.atan2(v.y - chest * .82, flat), -1.0, 1.25)
    const stiff = 260 / (.6 + heavy * .45), damp = 2 * Math.sqrt(stiff) * .62
    const yaw = this.yaw.to(aimYaw, dt, stiff, damp), pitch = this.pitch.to(aimPitch, dt, stiff, damp)
    const push = this.back.to(-press * .55 * (heavy > 1.5 ? 1 : .3), dt), shake = press * (heavy > 1.5 ? 1 : .15)
    if (this.flourish > 0) { this.flourish = Math.max(0, this.flourish - dt * 2.1); if (this.swaps && this.flourish < .5) this.take() }
    const swap = this.flourish > 0 ? Math.sin(Math.PI * this.flourish) : 0

    // ---- the tool, in centimetres of the floor he stands on
    const jx = shake * .5 * Math.sin(this.time * 61), jy = shake * .5 * Math.sin(this.time * 53 + 1)
    const s = build.shoulder[0], high = build.hip + build.shoulder[1]
    const gun = this.tool?.hold === 'gun', hand = this.tool?.hold === 'hand'
    const twist = Math.min(.6, (gun ? -.42 : -.22) + yaw * .45 + .35 * lean)
    // The right hand by his ribs. A stick is held further out, a small tool right in front.
    const px = (gun ? -s * .42 : hand ? -s * .7 : -s * .30) + jx, py = high - (gun ? s * 1.05 : hand ? s * .9 : s * 1.25) + 6 * Math.max(0, pitch) + jy - swap * 6, pz = (gun ? s * .62 : hand ? s * 1.55 : s * .95) + push * 5
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
    const d: V3 = [sy * cp, sp, cy * cp]
    this.holder.position.set((px * cy + pz * sy) * .01, py * .01, (-px * sy + pz * cy) * .01)
    this.holder.quaternion.setFromAxisAngle(this.up, yaw).multiply(this.q.setFromAxisAngle(v.set(1, 0, 0), -pitch - swap * 1.1)).multiply(this.q.setFromAxisAngle(v.set(0, 0, 1), swap * 6.2831853 * (this.flourish > .5 ? 1 : -1) * .5))
    root.updateMatrixWorld(true)
    const { tool } = this
    if (tool) {
      tool.root.updateWorldMatrix(true, false)
      this.tip.copy(tool.tip).applyMatrix4(tool.root.matrixWorld)
      this.way.set(0, 0, 1).transformDirection(tool.root.matrixWorld)
      if (tool.tail) this.tail.copy(tool.tail).applyMatrix4(tool.root.matrixWorld)
    }
    // ---- both hands go to where it is
    const right = this.holder.position, rx = right.x * 100, ry = right.y * 100, rz = right.z * 100
    const grip = (at: V3, palm: V3, fingers: V3, elbow: V3): HandShape => ({ of: 'floor', at, by: 'fist', fingers, palm, elbow, curl: [.75, .9, .95, .95, .95] })
    const hands: HandShape[] = []
    // Fingers = side x (way x palm): his thumb lies along the tool.
    const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const inward: V3 = [cy, 0, -sy], over: V3 = gun ? [0, 1, 0] : [-cy * .4, .9, sy * .4]
    const f1 = cross(d, inward).map(c => -c) as unknown as V3
    if (tool) hands.push(grip([rx, ry - (gun ? 3 * size : 0), rz], inward, gun ? [d[0] * .45, d[1] * .45 - .9, d[2] * .45] : f1, [-1, -.55, -.35]))
    if (tool && !hand) {
      v.copy(tool.left).multiplyScalar(size).applyQuaternion(this.holder.quaternion).multiplyScalar(100)
      hands.push(grip([rx + v.x, ry + v.y - 1, rz + v.z], over, cross(d, over), [.8, -.8, .1]))
    }
    const cheer = this.mood === 'cheer', beat = this.time * 9
    const bounce = cheer ? Math.abs(Math.sin(beat * .5)) : 0, laugh = this.mood === 'laugh' ? Math.sin(this.time * 17) : 0
    const free = (side: 1 | -1): HandShape => cheer
      ? { of: 'arm', at: [side * .55, .78 + .1 * Math.sin(beat), .25], fingers: [side * .3, 1, 0], palm: [0, 0, 1], elbow: [side, -.3, -.2], curl: [0, 0, 0, 0, 0] }
      : run > .3 ? { of: 'arm', at: [side * (.34 + .10 * Math.sin(this.time * 7)), .16 + .24 * Math.sin(this.time * 11 + side), .86], fingers: [side * .15, .45, 1], palm: [-side * .5, -.8, .2], elbow: [side * .9, -.5, -.2], curl: [.05, .1, .1, .1, .15] }
      : { of: 'arm', at: [side * .32, -.9, .16 + .04 * Math.sin(this.time * 1.7)], fingers: [side * .1, -1, .15], palm: [-side, 0, .2], elbow: [side * .6, -.2, -1], curl: [.3, .35, .4, .45, .5] }
    const pose: HeroPose = {
      yaw: clamp(yaw * .5 - twist, -.95, .95), pitch: clamp(-pitch * .62, -.7, .5) + .1 * laugh * .5, roll: .09 * run * Math.sin(Math.PI * this.hop) + .03 * Math.sin(this.time * .9) + (press ? .05 : 0),
      eyeYaw: 0, eyePitch: 0,
      lids: [0, 0], brows: [cheer ? .8 : press * .3, cheer ? .8 : press * .3],
      lean: .20 * run + .22 * lean + (press ? .10 * press : -.02) + push * .10 - .10 * Math.max(0, pitch) + .05 * laugh, twist, sway: .02 * Math.sin(this.time * .7) + shake * .008 * Math.sin(this.time * 47),
      drop: (press * (child ? 3 : 5) + (1 - air) * 1.2 * (this.stood < .12 ? 1 : 0)), fore: push * 3, shift: 1.2 * Math.sin(this.time * .7), breath: .3 * Math.sin(this.time * 1.8), air: air * (child ? 6 : 4) * (1 + 1.5 * run) + bounce * (child ? 14 : 6),
      seat: undefined, seatWeight: 0, boots: [0, 0],
      hands: [{ layers: [], curl: [.3, .3, .3, .3, .3] }, { layers: [], curl: [.3, .3, .3, .3, .3] }],
      face: cheer || laugh ? 'grin' : press > .5 ? 'smile' : 'closed', crest: -this.wet * .8 + .15 * Math.sin(this.time * 2) + air * .4, lock: 0,
      pulled: 0, drawn: 0, travelled: 0,
    }
    const blink = this.time % 3.3
    if (blink < .16 || this.wet > .5 && this.time % .7 < .12) pose.lids = [1, 1]
    for (const i of [0, 1] as const) {
      const shape = hands[i] && !(cheer && i) ? hands[i] : free(i ? 1 : -1)
      pose.hands[i] = { layers: [{ shape, w: 1 }], curl: shape.curl }
    }
    if (lean > .01) {
      const p = root.worldToLocal(v.copy(this.button)).multiplyScalar(100), away = Math.atan2(p.x, p.z)
      const shape: HandShape = { of: 'floor', at: [p.x, p.y, p.z], by: 'palm', fingers: [Math.sin(away), .45, Math.cos(away)], palm: [.45 * Math.sin(away), -.9, .45 * Math.cos(away)], elbow: [-.9, -.7, -.3], curl: [.10, .16, .16, .18, .22] }
      pose.hands[0] = { layers: [...pose.hands[0].layers, { shape, w: lean, arc: [-2, 9, 2] }], curl: lean > .5 ? shape.curl : pose.hands[0].curl }
    }
    hero.apply(pose)
    this.wet = Math.max(0, this.wet - dt * .06)
  }
}
