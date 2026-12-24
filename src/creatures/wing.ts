import type { Body, Skeleton } from './herd'
import type { Pack } from './pack'
import { move, multiply, near, turnTo, type Ground } from './rig'

// How a bird flies, stands, walks and swims. The wings beat from the shoulder and
// the wrist and the tip follow a little later, half closed on the way up. Metres,
// in the bird's own frame: +Z forward, +Y up, +X its left. A turn about X by a
// positive angle puts the bill down.

export interface Wing {
  /** Beats a second in level flight, and how far the wings swing to each side, radians. */
  beat: number; deep: number
  /** How the wings are held in a glide: up from the shoulder, and down again from the wrist. */
  lift: number; droop: number
  /** How far the neck stretches forward in the air, and how upright the bird stands on land. */
  reach: number; upright: number
  /** Metres to a step, and how far under the water line a swimming body lies. */
  step: number; draught: number
}
export type Fowl = 'gull' | 'raven'
export const wings: Readonly<Record<Fowl, Wing>> = {
  gull: {beat: 2.6, deep: .58, lift: .16, droop: .26, reach: 0, upright: .05, step: .16, draught: .05},
  raven: {beat: 3.2, deep: .62, lift: .10, droop: -.05, reach: 0, upright: .30, step: .20, draught: 0},
}

/** One bird: where it is and what its body is about. */
export class Bird implements Body {
  x = 0; y = 0; z = 0; yaw = 0; size = 1
  vx = 0; vy = 0; vz = 0
  /** Bill down, and the left wing up, radians. */
  pitch = 0; roll = 0
  /** 1 with its wings spread, 0 with them folded away. */
  wing = 0
  /** How hard it beats them, 0 for a glide; how fast against its usual; drawn back for a dive; braking; the legs let down. */
  flap = 1; haste = 1; sweep = 0; flare = 0; legs = 0
  /** Pecking, looking about and swimming. */
  peck = 0; look = 0; turnHead = 0; swim = 0
  /** A roll for fun, on top of the one the turn asks for. */
  tumble = 0
  phase = 0; steps = 0; time = 0; fresh = true
  // What the table of the herd wants of every body.
  air = 0; planeX = 0; planeZ = 0; height = 0; bounce = 0; wet = 0; snow = 0
  /** -1: mottled, as the hen of an eider and the back of a plover. */
  blink = 0
  coat: ArrayLike<number> = []
  headYaw = 0; headDown = 0; swept = 0; beating = 1
  constructor(readonly seed = 0, coat: ArrayLike<number> = [], size = 1) {
    this.coat = coat
    this.size = size
    this.phase = seed * 5.7 % 1
  }

  /** Goes to a place in dt, and lies in the air the way that takes it there. */
  fly(x: number, y: number, z: number, dt: number, agile = 5) {
    if (!(dt > 0)) return
    this.vx = (x - this.x) / dt
    this.vy = (y - this.y) / dt
    this.vz = (z - this.z) / dt
    this.x = x
    this.y = y
    this.z = z
    const flat = Math.hypot(this.vx, this.vz)
    if (flat > .6) {
      const off = angle(Math.atan2(this.vx, this.vz) - this.yaw), turn = off * (1 - Math.exp(-agile * dt))
      this.yaw += turn
      this.roll = near(this.roll, -clamp(turn / dt * Math.min(flat, 22) / 11, -1.15, 1.15), 6, dt)
    } else this.roll = near(this.roll, 0, 5, dt)
    this.pitch = near(this.pitch, clamp(-Math.atan2(this.vy, Math.max(4, flat)) * .8, -.7, 1.2), 7, dt)
  }
  /** On the ground or on the water. */
  sit(x: number, y: number, z: number, yaw: number, dt: number) {
    if (dt > 0) { this.vx = (x - this.x) / dt; this.vz = (z - this.z) / dt; this.vy = 0 }
    this.x = x; this.y = y; this.z = z; this.yaw = yaw
    this.roll = this.pitch = this.sweep = this.flare = 0
    this.wing = 0
  }
}

const angle = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))
const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x

export class BirdRig implements Skeleton<Bird> {
  readonly count: number
  private readonly parent: Int8Array
  private readonly rest: Float64Array
  private readonly R: Float64Array
  private readonly J: Float64Array
  private readonly b: Record<string, number>
  private readonly stand: number
  private readonly span: number
  private readonly legLong: number
  private readonly legTurn: number

  constructor(readonly pack: Pack, readonly way: Wing) {
    const { bones, measure } = pack, n = this.count = bones.length
    this.parent = Int8Array.from(bones.map(b => b.parent))
    this.rest = Float64Array.from(bones.flatMap(b => b.at))
    this.R = new Float64Array(9 * n)
    this.J = new Float64Array(3 * n)
    this.b = Object.fromEntries(bones.map((b, i) => [b.name, i]))
    this.stand = measure.stand
    this.span = Number(measure.span ?? .5)
    const l = 3 * this.b.legL, f = 3 * this.b.footL, dy = this.rest[l + 1] - this.rest[f + 1], dz = this.rest[l + 2] - this.rest[f + 2]
    this.legLong = Math.hypot(dy, dz)
    this.legTurn = Math.atan2(dz, dy)
  }

  write(a: Bird, dt: number, _ground: Ground, into: Float32Array, at: number) {
    const { way, R, J, b, rest, stand, span, count } = this, { size } = a
    a.time += dt
    const flying = a.wing > .5, speed = Math.hypot(a.vx, a.vz)
    a.swept = near(a.swept, a.sweep, 9, dt)
    a.beating = near(a.beating, a.flap, 6, dt)
    a.phase = (a.phase + way.beat * a.haste * dt * (.35 + .65 * a.beating)) % 1
    // A bird that sits throws its shadow under it; far up there is none to draw.
    a.height = flying ? -1e3 : a.y
    const p = 2 * Math.PI * a.phase, open = 1 - a.swept, deep = way.deep * a.beating * open
    const air = flying ? 1 : 0, fast = way.beat > 4.5 ? .35 : 1
    const upright = air ? 0 : a.swim ? 0 : way.upright
    const heave = air ? -.17 * span * deep * Math.sin(p) * fast : a.swim ? -way.draught + .012 * Math.sin(a.time * 1.7 + a.seed * 20) : 0
    const bob = !air && !a.swim && speed > .05 ? .010 * Math.sin(a.steps * 4 * Math.PI) : 0
    a.headYaw = near(a.headYaw, a.turnHead + (air ? 0 : .7 * Math.sign(Math.sin(a.time * .9 + a.seed * 40)) * (1 - a.peck)), air ? 6 : 11, dt)
    a.headDown = near(a.headDown, a.peck, 10, dt)

    turnTo(R, 9 * b.body, 0, a.pitch - upright * (1 - .75 * a.headDown) - .45 * a.flare, a.roll + a.tumble + (a.swim ? .03 * Math.sin(a.time * 1.3 + a.seed * 9) : 0))
    J[3 * b.body] = 0
    J[3 * b.body + 1] = stand + heave + bob + (upright > .5 ? .02 : 0)
    J[3 * b.body + 2] = 0
    // The head keeps level and looks where it wants while the body tips.
    const level = -(a.pitch - upright * (1 - .75 * a.headDown) - .45 * a.flare), down = a.headDown, reach = way.reach * air
    this.joint(b.neck, a.headYaw * .3, level * .35 + down * .85 + reach * .95, -a.roll * .3)
    this.joint(b.nape, a.headYaw * .3, level * .3 + down * .55 + reach * .15, -a.roll * .3)
    this.joint(b.head, a.headYaw * .4, level * .3 + down * .25 - reach * 1.04 + (a.look ? .35 * a.look : 0), -a.roll * .25)
    this.joint(b.tail, 0, .55 * a.flare + (air ? 0 : upright * .3) + .06 * deep * Math.cos(p), -a.roll * .25)
    // The feathers of the tail spread to brake and to turn.
    const fan = 1 + air * (1.1 * a.flare + .5 * Math.min(1, Math.abs(a.roll))), t = 9 * b.tail
    R[t] *= fan; R[t + 3] *= fan; R[t + 6] *= fan

    // ---- wings
    const up = Math.max(0, Math.cos(p)) * a.beating * open, w = a.swept
    const stroke = deep * Math.sin(p) + way.lift * (1 - .5 * a.beating) - .10 * w, wrist = -way.droop * (1 - .7 * a.beating) + deep * .55 * Math.sin(p - .95) - .30 * up
    const tip = deep * .42 * Math.sin(p - 1.7) + .10 * (1 - a.beating), twist = -.34 * deep * Math.cos(p) - .40 * a.flare
    for (const s of [1, -1]) {
      const [arm, hand, end] = s > 0 ? [b.armL, b.handL, b.tipL] : [b.armR, b.handR, b.tipR]
      this.joint(arm, s * (.50 * w - .22 * up - .10 * a.flare), twist, s * stroke)
      this.joint(hand, s * (.62 * w + .62 * up + .10), twist * .4, s * wrist)
      this.joint(end, s * (.40 * w + .38 * up), 0, s * tip)
    }

    // ---- legs: tucked under the tail in the air, reaching for the ground to land, stepping on it
    const goes = !air && !a.swim ? speed / size : 0, stride = way.step * 2
    a.steps = (a.steps + goes * dt / stride) % 1
    for (const s of [1, -1]) {
      const [leg, foot] = s > 0 ? [b.legL, b.footL] : [b.legR, b.footR], l = 3 * leg, f = 3 * foot
      const v = move(R, 9 * b.body, rest[l] - rest[3 * b.body], rest[l + 1] - rest[3 * b.body + 1], rest[l + 2] - rest[3 * b.body + 2])
      const x = J[3 * b.body] + v[0], y = J[3 * b.body + 1] + v[1], z = J[3 * b.body + 2] + v[2]
      J[l] = x; J[l + 1] = y; J[l + 2] = z
      if (air || a.swim) {
        const back = air ? a.pitch * .8 + 1.42 * (1 - a.legs) - .55 * a.legs : .3 + .5 * Math.sin(a.time * 5 + s * 1.57) * Math.min(1, speed * 3)
        turnTo(R, 9 * leg, 0, back, 0)
        turnTo(R, 9 * foot, 0, back + .9 * (1 - a.legs), 0)
        const u = move(R, 9 * leg, rest[f] - rest[l], rest[f + 1] - rest[l + 1], rest[f + 2] - rest[l + 2])
        J[f] = x + u[0]; J[f + 1] = y + u[1]; J[f + 2] = z + u[2]
      } else {
        const q = (a.steps + (s > 0 ? 0 : .5)) % 1, on = q < .6, walk = goes > .02 ? 1 : 0
        const home = rest[f + 2] + (upright > .5 ? .01 : 0)
        const fz = home + walk * stride * (on ? .3 - q : -.3 + .6 * smooth((q - .6) / .4)), fy = rest[f + 1] + walk * (on ? 0 : stride * .28 * Math.sin(Math.PI * (q - .6) / .4))
        const dy = y - fy, dz = z - fz, long = Math.hypot(dy, dz) / this.legLong
        turnTo(R, 9 * leg, 0, Math.atan2(dz, dy) - this.legTurn, 0)
        for (const k of [1, 4, 7]) R[9 * leg + k] *= long
        turnTo(R, 9 * foot, 0, on ? 0 : .5 * walk, 0)
        J[f] = x; J[f + 1] = fy; J[f + 2] = fz
      }
    }

    // ---- out into the world
    const s0 = Math.sin(a.yaw), c0 = Math.cos(a.yaw)
    for (let i = 0; i < count; i++) {
      const r = 9 * i, o = at + 12 * i, qx = rest[3 * i], qy = rest[3 * i + 1], qz = rest[3 * i + 2]
      const tx = J[3 * i] - (R[r] * qx + R[r + 1] * qy + R[r + 2] * qz), ty = J[3 * i + 1] - (R[r + 3] * qx + R[r + 4] * qy + R[r + 5] * qz), tz = J[3 * i + 2] - (R[r + 6] * qx + R[r + 7] * qy + R[r + 8] * qz)
      for (let j = 0; j < 3; j++) {
        into[o + j] = (c0 * R[r + j] + s0 * R[r + 6 + j]) * size
        into[o + 4 + j] = R[r + 3 + j] * size
        into[o + 8 + j] = (-s0 * R[r + j] + c0 * R[r + 6 + j]) * size
      }
      into[o + 3] = a.x + (c0 * tx + s0 * tz) * size
      into[o + 7] = a.y + ty * size
      into[o + 11] = a.z + (-s0 * tx + c0 * tz) * size
    }
    a.fresh = false
  }

  private joint(i: number, yaw: number, pitch: number, roll: number) {
    const { R, J, rest } = this, p = this.parent[i]
    turnTo(S, 0, yaw, pitch, roll)
    multiply(R, 9 * p, S, 0, R, 9 * i)
    const v = move(R, 9 * p, rest[3 * i] - rest[3 * p], rest[3 * i + 1] - rest[3 * p + 1], rest[3 * i + 2] - rest[3 * p + 2])
    J[3 * i] = J[3 * p] + v[0]
    J[3 * i + 1] = J[3 * p + 1] + v[1]
    J[3 * i + 2] = J[3 * p + 2] + v[2]
  }

  /** Where a bone stands in the last pose written, in the bird's own frame. For tests. */
  joinAt(name: string) { const i = 3 * this.b[name]; return [this.J[i], this.J[i + 1], this.J[i + 2]] as const }
}
const S = new Float64Array(9)
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t) }
