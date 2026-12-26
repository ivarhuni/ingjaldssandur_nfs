import * as T from 'three'
import type { Hero } from '../../story-acting-rig'
import { builds, type HandShape, type HeroPose, type LegBend, type V3 } from '../../story-acting'
import { Worker } from '../../hands-worker'
import { beside, clamp } from './layout'

// One of the two in the sheep house. With a shovel his hands are told where to hold and his back how to
// bend, on a loader where he sits, and the rest of him follows. He goes in the small hops of all the
// figures here, only calmer.

export interface Grip { at: T.Vector3, palm: V3, fingers: V3, elbow?: V3 }
export interface Bearing {
  /** Forwards from the hips, down into the knees (centimetres), round to his left. */
  lean?: number, drop?: number, twist?: number
  /** What he looks at. */
  look?: T.Vector3
  /** His right hand, his left hand. Directions are his own: x to his left, z ahead. */
  hands?: readonly [Grip | undefined, Grip | undefined]
  face?: HeroPose['face']
  /** Both forearms on what stands before him. */
  rest?: number
  /** He sits, so many centimetres over the ground he is put on. His legs: thigh forwards, knee folded, out to the side. */
  seat?: number
  legs?: LegBend
  /** Off the ground, centimetres; thrown to one side, radians; his arms shake, 0 to 1. */
  air?: number, roll?: number, shake?: number
  /** Eyes wide open: he does not blink. */
  stare?: boolean
  blink?: number
  brows?: number
  /** He turns his head at once. */
  quick?: boolean
}
export class Man {
  readonly worker: Worker
  readonly root: T.Group
  readonly child: boolean
  /** Height of his hands when his arms hang. */
  readonly hang: number
  readonly at = new T.Vector3()
  yaw = 0
  private readonly was = new T.Vector3()
  private turned = 0
  private lean = 0
  private drop = 0
  private twist = 0
  private hop = 0
  private stood = 1
  private time: number
  private headYaw = 0
  private headPitch = 0
  private readonly inverse = new T.Matrix4()
  private readonly v = new T.Vector3()
  private fresh = true
    constructor(readonly hero: Hero) {
    this.worker = new Worker(hero)
    this.root = this.worker.root
    this.child = hero.who === 'aron'
    this.time = this.child ? 0 : 2.9
    const b = builds[hero.who]
    this.hang = (b.hip + b.shoulder[1] - b.upper - b.lower - 3) * .01
  }
  /** Stands there at once. */
  place(x: number, y: number, z: number, yaw: number) {
    this.at.set(x, y, z); this.yaw = this.turned = yaw; this.was.copy(this.at); this.fresh = true; this.stood = 1
    this.worker.place(x, y, z, yaw)
  }
  /** One step towards a place at so many metres a second. True when he is there. round: how much of the way he turns to where he goes; the rest is a step sideways. */
  walk(dt: number, x: number, z: number, speed: number, foot: (x: number, z: number) => number, yaw?: number, round = 1) {
    const dx = x - this.at.x, dz = z - this.at.z, far = Math.hypot(dx, dz), go = Math.min(far, speed * dt * Math.min(1, .35 + far * 2.2))
    if (far > 1e-4) { this.at.x += dx / far * go; this.at.z += dz / far * go }
    this.at.y = foot(this.at.x, this.at.z)
    const way = Math.atan2(dx, dz), want = far > .25 ? round < 1 ? clamp(way, -1.7, 1.7) * round : way : yaw
    if (want !== undefined) this.turn(dt, want, far > .25 ? 6.5 : 5)
    return far < .03 && (yaw === undefined || Math.abs(beside(yaw, this.yaw) - this.yaw) < .06)
  }
  turn(dt: number, yaw: number, rate = 6) { this.yaw += (beside(yaw, this.yaw) - this.yaw) * (1 - Math.exp(-dt * rate)) }
  pose(dt: number, { lean = 0, drop = 0, twist = 0, look, hands, face = 'closed', rest = 0, seat, legs, air: up = 0, roll = 0, shake = 0, stare = false, blink = 0, brows = 0, quick = false }: Bearing) {
    const { root, at, v, inverse, hero, child } = this, b = builds[hero.who]
    this.time += dt
    const went = this.fresh ? 0 : Math.hypot(at.x - this.was.x, at.z - this.was.z), k = this.fresh ? 1 : 1 - Math.exp(-dt * 11)
    this.was.copy(at)
    this.stood = went > .12 * dt && seat === undefined && !up ? 0 : this.stood + dt
    const pace = clamp(went / Math.max(dt, 1e-3) / 2.4), hops = this.stood < .10 || this.hop % 1 > .03
    if (hops) this.hop += dt * (2.5 + 1.0 * pace); else this.hop = 0
    const air = hops ? Math.abs(Math.sin(Math.PI * this.hop)) : 0
    root.position.copy(at)
    this.turned = this.yaw
    root.rotation.set(0, this.yaw, 0)
    root.updateMatrixWorld(true)
    inverse.copy(root.matrixWorld).invert()
    this.lean += (lean - this.lean) * k; this.drop += (drop - this.drop) * k; this.twist += (twist - this.twist) * k
    // ---- his eyes go to the work
    let yaw = 0, pitch = .10
    if (look) {
      root.updateMatrixWorld(true); inverse.copy(root.matrixWorld).invert()
      v.copy(look).applyMatrix4(inverse)
      const far = 1.15 + .9 * Math.abs(this.twist); yaw = clamp(Math.atan2(v.x, v.z), -far, far); pitch = clamp(Math.atan2(b.eyes * .01 - v.y, Math.hypot(v.x, v.z)), -.5, .85)
    }
    this.headYaw += (yaw - this.headYaw) * (this.fresh ? 1 : 1 - Math.exp(-dt * (quick ? 16 : 7))); this.headPitch += (pitch - this.headPitch) * (this.fresh ? 1 : 1 - Math.exp(-dt * 7))
    this.fresh = false
    const breath = Math.sin(this.time * 1.6), shape = (i: 0 | 1): HandShape => {
      const g = hands?.[i], s = i ? 1 : -1
      if (!g) return { of: 'arm', at: [s * .20, -.93, .12 + .03 * Math.sin(this.time * 1.3 + i) + .16 * pace * Math.sin(Math.PI * this.hop + i * Math.PI)], fingers: [-s * .06, -1, .16], palm: [-s, 0, .3], elbow: [s * .5, -.2, -1], curl: [.2, .25, .32, .38, .44] }
      v.copy(g.at).applyMatrix4(inverse).multiplyScalar(100)
      if (shake) { v.y += shake * 1.5 * Math.sin(this.time * 41 + i); v.x += shake * .9 * Math.sin(this.time * 37 + i * 2) }
      return { of: 'floor', at: [v.x, v.y, v.z], by: 'fist', fingers: g.fingers, palm: g.palm, elbow: g.elbow ?? [s, -.7, -.5], curl: [.75, .9, .95, .95, .95] }
    }
    const pose: HeroPose = {
      yaw: clamp(this.headYaw - this.twist, -1.0, 1.0), pitch: clamp(this.headPitch - this.lean * .8, -.65, .6), roll: .025 * Math.sin(this.time * .8) + .05 * rest + roll,
      eyeYaw: 0, eyePitch: 0, lids: [blink, blink], brows: [brows, brows],
      lean: this.lean + .008 * breath, twist: this.twist, sway: .012 * Math.sin(this.time * .7),
      drop: seat === undefined ? this.drop + (1 - air) * 1.0 * +hops : b.hip - seat - (child ? 9.6 : 17.6), fore: 0, shift: .5 * Math.sin(this.time * .6) + 2.2 * rest * (child ? 1 : 1.6), breath: .3 * breath, air: air * (child ? 3.2 : 2.6) + up,
      seat, seatWeight: seat === undefined ? 0 : 1, legs: legs ? [legs, legs] : undefined, legsWeight: legs ? 1 : 0, boots: [0, 0],
      hands: [{ layers: [], curl: [.3, .3, .3, .3, .3] }, { layers: [], curl: [.3, .3, .3, .3, .3] }],
      face, crest: .10 * Math.sin(this.time * 1.9) + air * .25, lock: 0, pulled: 0, drawn: 0, travelled: 0,
    }
    if (!stare && this.time % 3.7 < .15) pose.lids = [1, 1]
    for (const i of [0, 1] as const) { const s = shape(i); pose.hands[i] = { layers: [{ shape: s, w: 1 }], curl: s.curl } }
    hero.apply(pose)
  }
}
