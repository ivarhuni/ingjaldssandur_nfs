import type { Pack } from './pack'

// How a four-legged animal moves. Nothing here is a recorded clip: the hooves are
// put down on the ground of the world and stay there until they are lifted, and
// the legs, back and neck follow. So no foot slides, whatever the speed or slope.
//
// Metres in the animal's own frame: +Z forward, +Y up, +X its left. A turn about X
// by a positive angle puts the nose down.

export type Ground = (x: number, z: number) => number

export interface Gait {
  /** When each foot comes down, as a share of a stride: left fore, right fore, left hind, right hind. */
  beat: readonly [number, number, number, number]
  /** The share of a stride each foot is on the ground. */
  duty: number
  /** Metres a stride covers: at rest, and more for each metre a second. */
  stride: readonly [number, number]
  /** How high a hoof is lifted, and how far the knee and the hock fold for it. */
  lift: number; knee: number; hock: number
  /** The body's own swing: up and down (and how often in a stride), rocking and bending. */
  bob: number; times: 1 | 2; rock: number; bend: number; nod: number
}
export interface Frame4 {
  gaits: readonly (readonly [upTo: number, gait: Gait])[]
  /** Added to the resting neck, head and tail, radians. */
  neck: number; nape: number; head: number; tail: number
  /** The head's turn against the ground when it grazes. */
  bite: number
  /** How far the body goes down to lie, metres. */
  down: number
  ears: 'side' | 'up'
  /** How far the tail lifts at a run, radians. */
  stream: number
}

const fore = 0, hind = 2
const turnOf = (y: number, z: number) => Math.atan2(z, y)
const wrap = (a: number) => a - Math.round(a)
const angle = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))
const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t) }
/** A steady approach that does not depend on the frame rate. */
export const near = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt)

/** One animal: where it is, what it is about, and what its body remembers. */
export class Beast {
  x = 0; z = 0; y = 0; yaw = 0; size = 1
  /** Metres a second over the ground, along each axis of the world. */
  vx = 0; vz = 0
  /** What it is doing, each from 0 to 1. The body gets there in its own time. */
  graze = 0; lie = 0; sit = 0; look = 0; shake = 0; chew = 0; perk = 0; alarm = 0
  /** Where it looks, in the world. */
  lookX = 0; lookY = 0; lookZ = 0
  /** Off the ground: metres up, how far the legs are tucked in, and a roll through the air. */
  air = 0; tuck = 0; spin = 0; twist = 0
  /** A knock of the wool, in metres a second, for the locks to follow. */
  bounce = 0
  wet = 0; snow = 0; blink = 0; mud = 0
  /** How it is made, against the model: its head, how broad and how deep its body is, and its neck. A lamb is all head and legs. */
  big = 1; broad = 1; deep = 1; neck = 1
  /** Scrapes the ground with a forefoot, 0 to 1. */
  paw = 0
  seed = 0
  /** Colours and horns, one row of numbers for the shader (creatures/coats.ts). */
  coat: ArrayLike<number> = []
  /** The mouth of a dog that barks, and how glad its tail is. */
  bark = 0; wag = 0
  // What the rig keeps between frames.
  phase = 0; time = 0; fresh = true
  readonly beat = [0, 0, 0, 0]
  duty = .6; lift = 0; knee = 0; hock = 0; bob = 0; rock = 0; bend = 0; nod = 0
  readonly foot = new Float64Array(4 * 7)   // where it stands, where it left, and whether it is in the air
  neckDown = 0; headYaw = 0; headPitch = 0; lying = 0; sitting = 0; bodyYaw = 0; turning = 0; pitch = 0; roll = 0; height = 0; shaking = 0
  planeY = 0; planeX = 0; planeZ = 0; planeAtX = Infinity; planeAtZ = Infinity
  pace = 0; hind = 0; tailUp = 0; earBack = 0; lastBob = 0; pant = 0; lung = 0
  constructor(x = 0, z = 0, yaw = 0, size = 1, seed = 0) {
    this.x = x; this.z = z; this.yaw = this.bodyYaw = yaw; this.size = size; this.seed = seed
    this.phase = seed * 7.13 % 1
  }
}

interface Leg { bones: readonly [number, number, number, number]; rest: Float64Array; upper: number; upperTurn: number; cannon: number; home: readonly [number, number]; sole: readonly [number, number, number] }

/** The skeleton of one kind of animal. write() puts the pose of one of them into a table of matrices. */
export class Rig {
  readonly count: number
  private readonly parent: Int8Array
  private readonly rest: Float64Array
  private readonly R: Float64Array
  private readonly J: Float64Array
  private readonly legs: Leg[]
  private readonly b: Record<string, number>
  private readonly middle: number
  /** How much larger than a sheep it stands. What was measured on sheep goes with it. */
  private readonly big: number
  private readonly grazeNeck: number
  private readonly muzzle: readonly number[]
  /** Each bone's own size along its three axes, for the animal that is being written. */
  private readonly grow: Float64Array

  constructor(readonly pack: Pack, readonly way: Frame4) {
    const { bones } = pack, n = this.count = bones.length
    this.parent = Int8Array.from(bones.map(b => b.parent))
    this.rest = Float64Array.from(bones.flatMap(b => b.at))
    this.R = new Float64Array(n * 9)
    this.J = new Float64Array(n * 3)
    this.grow = new Float64Array(n * 3).fill(1)
    this.b = Object.fromEntries(bones.map((b, i) => [b.name, i]))
    this.middle = pack.measure.stand
    this.big = this.middle / .555
    this.muzzle = pack.measure.muzzle
    const at = (i: number) => [this.rest[3 * i], this.rest[3 * i + 1], this.rest[3 * i + 2]] as const
    const sole = pack.measure.sole
    this.legs = [['arm', 'fore', 'cannon', 'hoof', 'L'], ['arm', 'fore', 'cannon', 'hoof', 'R'], ['thigh', 'shin', 'hock', 'toe', 'L'], ['thigh', 'shin', 'hock', 'toe', 'R']].map(names => {
      const side = names[4], ids = names.slice(0, 4).map(name => this.b[name + side]) as unknown as Leg['bones']
      const [a, b, , d] = ids.map(at)
      return { bones: ids, rest: Float64Array.from(ids.flatMap(at)), upper: Math.hypot(b[1] - a[1], b[2] - a[2]), upperTurn: turnOf(b[1] - a[1], b[2] - a[2]), cannon: 0,
        home: [d[0], d[2] + sole[2]] as const, sole: [0, -d[1], sole[2]] as const }
    })
    // How far the neck has to bend for the mouth to reach the grass.
    let low = 0, high = 1.9
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2
      if (this.muzzleHeight(mid) > .015) low = mid; else high = mid
    }
    this.grazeNeck = low
  }

  /** A leg only reaches so far: at speed the feet are down for less of a longer stride. */
  private dutyOf(duty: number, stride: number) { return Math.min(duty, (this.big > 1.3 ? .50 : .80) * this.big / stride) }
  private dutyNow = .5

  private grazing(bend: number) { return [bend, bend * .42, this.way.bite - bend * 1.42] as const }
  private muzzleHeight(bend: number) {
    const chain = [this.b.neck, this.b.nape, this.b.head], turns = this.grazing(bend)
    let y = this.rest[3 * chain[0] + 1], total = 0
    for (let i = 0; i < 3; i++) {
      total += turns[i]
      const to = i < 2 ? [this.rest[3 * chain[i + 1] + 1], this.rest[3 * chain[i + 1] + 2]] : [this.muzzle[1], this.muzzle[2]]
      const dy = to[0] - this.rest[3 * chain[i] + 1], dz = to[1] - this.rest[3 * chain[i] + 2]
      y += dy * Math.cos(total) - dz * Math.sin(total)
    }
    return y
  }

  /** Which gait goes with a speed, for an animal of this size. */
  gaitAt(speed: number, size: number) {
    const v = speed / Math.sqrt(size)
    for (const [upTo, gait] of this.way.gaits) if (v < upTo) return gait
    return this.way.gaits[this.way.gaits.length - 1][1]
  }

  private plane(a: Beast, ground: Ground) {
    const gap = Math.hypot(a.x - a.planeAtX, a.z - a.planeAtZ), step = .42 * a.size * this.big
    if (gap > step * .8) {
      const y = ground(a.x, a.z)
      a.planeX = (ground(a.x + step, a.z) - ground(a.x - step, a.z)) / (2 * step)
      a.planeZ = (ground(a.x, a.z + step) - ground(a.x, a.z - step)) / (2 * step)
      a.planeAtX = a.x
      a.planeAtZ = a.z
      a.planeY = y
    }
  }

  /** Moves the body on by dt and writes its bones, three rows of a matrix each, from into[at]. */
  write(a: Beast, dt: number, ground: Ground, into: Float32Array, at: number) {
    const { way, legs, R, J, b, rest, big } = this, { size, foot } = a
    this.plane(a, ground)
    a.time += dt
    const speed = Math.hypot(a.vx, a.vz), fresh = a.fresh
    const gait = this.gaitAt(speed, size)
    const mix = fresh ? 1 : 1 - Math.exp(-7 * dt)
    a.duty += (gait.duty - a.duty) * mix
    a.lift += (gait.lift - a.lift) * mix
    a.knee += (gait.knee - a.knee) * mix
    a.hock += (gait.hock - a.hock) * mix
    a.bob += (gait.bob - a.bob) * mix
    a.rock += (gait.rock - a.rock) * mix
    a.bend += (gait.bend - a.bend) * mix
    a.nod += (gait.nod - a.nod) * mix
    a.pace += (speed - a.pace) * (fresh ? 1 : 1 - Math.exp(-9 * dt))
    const turn = dt > 0 ? angle(a.yaw - a.bodyYaw) / dt : 0
    a.bodyYaw = a.yaw
    a.turning = near(a.turning, clamp(turn, -5, 5), 8, dt)

    // ---- the feet, in the world
    const s0 = Math.sin(a.yaw), c0 = Math.cos(a.yaw)
    const g = (x: number, z: number) => a.planeY + a.planeX * (x - a.x) + a.planeZ * (z - a.z)
    const stride = Math.max(.12 * big, (gait.stride[0] + gait.stride[1] * speed / Math.sqrt(size)) * size)
    let far = 0
    for (let k = 0; k < 4; k++) {
      const [hx, hz] = legs[k].home, wx = a.x + (c0 * hx + s0 * hz) * size, wz = a.z + (-s0 * hx + c0 * hz) * size
      far = Math.max(far, Math.hypot(foot[7 * k] - wx, foot[7 * k + 2] - wz) / size)
    }
    // Standing still, it still steps round when the body has turned away from its feet.
    const busy = foot[6] || foot[13] || foot[20] || foot[27]
    const idle = speed < .05 * size
    let beats = speed / stride
    // The further behind a foot is, the quicker it catches up.
    const late = idle ? clamp((far / big - .12) / .3) : 0
    if (idle) beats = far > (busy ? .035 : .10) * big || busy ? .95 + 2.4 * late : 0
    else beats = Math.max(beats, .07 * big * Math.abs(a.turning) / stride)
    if (fresh) beats = 0
    a.phase = (a.phase + beats * dt) % 1
    const period = beats > 0 ? 1 / beats : 1, duty = idle ? .8 - .3 * late : this.dutyOf(a.duty, stride / size)
    this.dutyNow = duty
    // No leg is longer than it is. A foot that would have to be is pulled along.
    const most = (idle ? .3 * big : duty * stride / size * .5 + (big > 1.3 ? .08 : .2) * big) * size
    for (let k = 0; k < 4; k++) {
      a.beat[k] += wrap((idle ? walking[k] : gait.beat[k]) - a.beat[k]) * mix
      const o = 7 * k, [hx, hz] = legs[k].home
      const wx = a.x + (c0 * hx + s0 * hz) * size, wz = a.z + (-s0 * hx + c0 * hz) * size
      if (fresh || a.tuck > .9) { foot[o] = wx; foot[o + 2] = wz; foot[o + 1] = foot[o + 4] = g(wx, wz); foot[o + 3] = foot[o + 5] = foot[o + 6] = 0; continue }
      const p = ((a.phase - a.beat[k]) % 1 + 1) % 1
      if (p < duty || beats === 0) {
        if (foot[o + 6]) { foot[o + 6] = 0; foot[o + 1] = g(foot[o], foot[o + 2]) }
        const off = Math.hypot(foot[o] - wx, foot[o + 2] - wz)
        if (off > most) { foot[o] = wx + (foot[o] - wx) * most / off; foot[o + 2] = wz + (foot[o + 2] - wz) * most / off; foot[o + 1] = g(foot[o], foot[o + 2]) }
      } else {
        // Where it was against the body when it left the ground. In the air it travels with the body.
        if (!foot[o + 6]) { foot[o + 6] = 1; foot[o + 3] = foot[o] - wx; foot[o + 4] = foot[o + 1]; foot[o + 5] = foot[o + 2] - wz }
        const s = (p - duty) / (1 - duty), ahead = idle ? 0 : duty * period / 2, e = ease(s * 1.04)
        foot[o] = wx + foot[o + 3] + (a.vx * ahead - foot[o + 3]) * e
        foot[o + 2] = wz + foot[o + 5] + (a.vz * ahead - foot[o + 5]) * e
        foot[o + 1] = foot[o + 4] + (g(foot[o], foot[o + 2]) - foot[o + 4]) * e + (idle ? .5 : 1) * a.lift * size * Math.sin(Math.PI * Math.pow(s, .85))
      }
    }
    a.fresh = false

    // ---- the body
    const wave = 2 * Math.PI * a.phase, live = clamp(speed / (.5 * size))
    a.lying = near(a.lying, a.lie, a.lie > a.lying ? 1.9 : 3.2 + 5 * a.alarm, dt)
    a.sitting = near(a.sitting, a.sit, a.sit > a.sitting ? 4 : 7, dt)
    // A dog sits down on its hind legs alone.
    const seat = ease(a.sitting), lie = ease(a.lying), front = ease(a.lying * 1.7), back = Math.max(ease(a.lying * 1.7 - .7), seat)
    const slope = a.planeX * s0 + a.planeZ * c0, tilt = a.planeX * c0 - a.planeZ * s0
    a.pitch = near(a.pitch, -Math.atan(slope), 7, dt)
    a.roll = near(a.roll, Math.atan(tilt) * .55 - clamp(a.turning * a.pace * .035, -.22, .22), 7, dt)
    const breath = Math.sin(a.time * 2.1 + a.seed * 9), bob = a.bob * live * Math.cos((gait.times * a.phase + (gait.times === 1 ? .12 : .1)) * 2 * Math.PI)
    a.height = near(a.height, a.planeY, 14, dt)
    if (fresh || Math.abs(a.height - a.planeY) > .5) a.height = a.planeY
    const jolt = dt > 0 ? (bob - a.lastBob) / dt : 0
    a.lastBob = bob
    a.bounce = near(a.bounce, -jolt, 10, dt)
    a.shaking = near(a.shaking, a.shake, a.shake > a.shaking ? 14 : 5, dt)
    const rattle = a.shaking * Math.sin(a.time * 47), drop = way.down * (front * .5 + back * .5) - way.down * .09 * seat
    const rock = a.rock * live * Math.sin(wave + .9)
    const cx = rattle * .012, cy = this.middle - drop + bob + a.air / size, cz = 0
    turnTo(R, 9 * b.hips, 0, a.pitch + rock + (front - back) * .30 - .34 * seat, a.roll + rattle * .10)
    // The pivot is the middle of the back, not the hips.
    move(R, 9 * b.hips, rest[3 * b.hips], rest[3 * b.hips + 1] - this.middle, rest[3 * b.hips + 2])
    J[3 * b.hips] = cx + v0; J[3 * b.hips + 1] = cy + v1; J[3 * b.hips + 2] = cz + v2
    const bend = a.bend * live * Math.sin(wave + 2.2), sway = clamp(a.turning * .16, -.3, .3)
    const amble = live * (1 - clamp(a.pace / (2.2 * big * size))) * Math.sin(wave) * .045
    this.joint(b.loin, sway * .5 + amble, bend, rattle * .10)
    this.joint(b.chest, sway * .6 + amble, bend * .8 + breath * .004, rattle * -.16)

    // ---- the neck and what it carries
    a.neckDown = near(a.neckDown, a.graze * (1 - a.alarm), a.alarm > .5 ? 9 : 2.6, dt)
    const down = ease(a.neckDown)
    let yaw = 0, up = 0
    if (a.look > 0) {
      const dx = a.lookX - a.x, dz = a.lookZ - a.z, metres = Math.hypot(dx, dz)
      yaw = clamp(angle(Math.atan2(dx, dz) - a.yaw), -2, 2)
      up = clamp(Math.atan2(a.lookY - a.y - .8 * size, metres), -.5, .9)
      // What is right behind it, it does not twist its neck off for.
      if (Math.abs(yaw) > 1.95) yaw *= .4
    }
    const idleYaw = Math.sin(a.time * .43 + a.seed * 40) * Math.sin(a.time * .17 + a.seed * 11) * .5 * (1 - live)
    a.headYaw = near(a.headYaw, yaw * a.look + idleYaw * (1 - a.look), a.alarm > .3 ? 8 : 3.4, dt)
    a.headPitch = near(a.headPitch, up * a.look, 5, dt)
    const [n0, n1, n2] = this.grazing(this.grazeNeck - (slope > 0 ? slope * .5 : slope * .25))
    const nib = down * (.05 * Math.sin(a.time * 3.1 + a.seed * 5) + .035 * Math.sin(a.time * 7.7))
    const nod = a.nod * live * Math.cos((gait.times * a.phase + .32) * 2 * Math.PI)
    const high = Math.max(a.perk, a.alarm * .8), rest0 = (1 - down)
    const run = clamp(a.pace / (6 * big * size)), yawUp = a.headYaw * (1 - down * .55)
    // The head stays with the thing it watches while the body swings under it.
    this.joint(b.neck, yawUp * .36, down * n0 + rest0 * (way.neck - .16 * high + run * .30 - a.headPitch * .3 + lie * .10) + nod - rock * .5 + nib + .34 * seat - .10 * a.bark, rattle * .2)
    this.joint(b.nape, yawUp * .32, down * n1 + rest0 * (way.nape - .12 * high - a.headPitch * .3) - bend * .6, rattle * -.2)
    this.joint(b.head, yawUp * .34 + rattle * .12, down * n2 + rest0 * (way.head + .10 * high - run * .12 - a.headPitch * .4) - nod * .8 - rock * .4 - nib * .5 + .26 * seat - .26 * a.bark,
      rattle * .35 + a.headYaw * .12)
    const munch = Math.max(a.chew, down * .9)
    if (b.jaw !== undefined) this.joint(b.jaw, munch * .19 * Math.cos(a.time * 8.4 + a.seed * 9), munch * (.06 + .09 * Math.sin(a.time * 8.4 + a.seed * 9)) + a.alarm * .03 + a.bark * .5, 0)
    a.earBack = near(a.earBack, clamp(run * 1.1 + a.shaking) * (1 - a.perk), 6, dt)
    for (const side of [1, -1]) {
      const id = side > 0 ? b.earL : b.earR
      if (id === undefined) continue
      const flick = Math.pow(Math.max(0, Math.sin(a.time * (1.3 + .2 * side) + a.seed * 30 + side)), 24) * Math.sin(a.time * 38) * .5
      const flop = (bob * 9 + rattle * .9) * (way.ears === 'side' ? 1 : .3)
      if (way.ears === 'side') this.joint(id, side * (-.55 * a.earBack + .35 * a.perk + flick), 0, side * (.22 * a.perk - .45 * a.earBack - .10 + flop + flick))
      else this.joint(id, side * (-.4 * a.earBack + flick), -.9 * a.earBack + .12 * a.perk, side * -.12 + flop)
    }
    a.tailUp = near(a.tailUp, Math.max(run * .7, a.alarm * .5, a.perk * .3), 4, dt)
    const wag = Math.sin(a.time * (2.3 + 8 * a.tailUp) + a.seed * 17) * (.10 + .22 * a.tailUp) + .55 * a.wag * Math.sin(a.time * 15 + a.seed * 9)
    for (const [i, id] of [b.tail, b.tail1, b.tail2].entries()) if (id !== undefined)
      this.joint(id, wag * (1 + i * .5), (way.tail + a.tailUp * way.stream) * (i ? .35 : 1) + bob * 2, 0)

    // ---- the legs reach for their feet
    for (let k = 0; k < 4; k++) this.leg(a, k, s0, c0, lie, front, back)

    // ---- out into the world
    // Lambs, rams and leaders are the same model, grown in different places. And ribs go in and out.
    a.pant = near(a.pant, clamp(a.pace / (5 * big)), a.pace > 3 * big ? .5 : .12, dt)
    a.lung = (a.lung + dt * (2.1 + 10 * a.pant)) % 6.2831853
    const { grow } = this, heave = Math.sin(a.lung + a.seed * 9) * (.008 + .026 * a.pant)
    for (const id of [b.hips, b.loin, b.chest]) { grow[3 * id] = a.broad * (1 + (id === b.hips ? .3 : 1) * heave); grow[3 * id + 1] = a.deep }
    for (const id of [b.neck, b.nape]) if (id !== undefined) { grow[3 * id] = a.neck; grow[3 * id + 2] = 1 + (a.neck - 1) * .5 }
    for (const id of [b.head, b.jaw, b.earL, b.earR]) if (id !== undefined) {
      grow[3 * id] = grow[3 * id + 1] = grow[3 * id + 2] = a.big
      if (id !== b.head && a.big !== 1) for (let j = 0; j < 3; j++) J[3 * id + j] = J[3 * b.head + j] + (J[3 * id + j] - J[3 * b.head + j]) * a.big
    }
    const spun = a.spin !== 0 || a.twist !== 0
    if (spun) { turnTo(M, 0, 0, a.spin, a.twist) }
    for (let i = 0; i < this.count; i++) {
      const r = 9 * i, o = at + 12 * i
      let jx = J[3 * i], jy = J[3 * i + 1], jz = J[3 * i + 2]
      let from = R, f = r
      if (spun) {
        multiply(M, 0, R, r, S, 0)
        const py = cy
        const y = jy - py
        jx = M[0] * J[3 * i] + M[1] * y + M[2] * J[3 * i + 2]
        jy = M[3] * J[3 * i] + M[4] * y + M[5] * J[3 * i + 2] + py
        jz = M[6] * J[3 * i] + M[7] * y + M[8] * J[3 * i + 2]
        from = S; f = 0
      }
      const g0 = grow[3 * i], g1 = grow[3 * i + 1], g2 = grow[3 * i + 2], qx = rest[3 * i] * g0, qy = rest[3 * i + 1] * g1, qz = rest[3 * i + 2] * g2
      const tx = jx - (from[f] * qx + from[f + 1] * qy + from[f + 2] * qz), ty = jy - (from[f + 3] * qx + from[f + 4] * qy + from[f + 5] * qz)
      const tz = jz - (from[f + 6] * qx + from[f + 7] * qy + from[f + 8] * qz)
      for (let j = 0; j < 3; j++) {
        const k = (j ? j > 1 ? g2 : g1 : g0) * size
        into[o + j] = (c0 * from[f + j] + s0 * from[f + 6 + j]) * k
        into[o + 4 + j] = from[f + 3 + j] * k
        into[o + 8 + j] = (-s0 * from[f + j] + c0 * from[f + 6 + j]) * k
      }
      into[o + 3] = a.x + (c0 * tx + s0 * tz) * size
      into[o + 7] = a.height + ty * size
      into[o + 11] = a.z + (-s0 * tx + c0 * tz) * size
    }
    a.y = a.height + a.air
  }

  // Turn a joint against its parent and hang it where the parent has gone.
  private joint(i: number, yaw: number, pitch: number, roll: number) {
    const { R, J, rest } = this, p = this.parent[i]
    turnTo(S, 0, yaw, pitch, roll)
    multiply(R, 9 * p, S, 0, R, 9 * i)
    move(R, 9 * p, rest[3 * i] - rest[3 * p], rest[3 * i + 1] - rest[3 * p + 1], rest[3 * i + 2] - rest[3 * p + 2])
    J[3 * i] = J[3 * p] + v0
    J[3 * i + 1] = J[3 * p + 1] + v1
    J[3 * i + 2] = J[3 * p + 2] + v2
  }

  private leg(a: Beast, k: number, s0: number, c0: number, lie: number, front: number, back: number) {
    const leg = this.legs[k], { R, J, rest } = this, q = leg.rest, ahead = k < 2, o = 7 * k, { foot } = a
    const [A, B, C, D] = leg.bones, p = this.parent[A]
    move(R, 9 * p, rest[3 * A] - rest[3 * p], rest[3 * A + 1] - rest[3 * p + 1], rest[3 * A + 2] - rest[3 * p + 2])
    const ax = J[3 * p] + v0, ay = J[3 * p + 1] + v1, az = J[3 * p + 2] + v2
    // The sole, in the animal's frame.
    const wx = (foot[o] - a.x) / a.size, wz = (foot[o + 2] - a.z) / a.size
    let x = c0 * wx - s0 * wz, z = s0 * wx + c0 * wz, y = (foot[o + 1] - a.height) / a.size
    const phase = ((a.phase - a.beat[k]) % 1 + 1) % 1, duty = this.dutyNow, s = foot[o + 6] ? clamp((phase - duty) / (1 - duty)) : 0
    const swing = foot[o + 6] ? Math.sin(Math.PI * Math.pow(s, .8)) : 0
    let fold = swing * (ahead ? a.knee : a.hock), tip = swing * (ahead ? 1.1 : .9) * clamp(a.knee) - (foot[o + 6] && s > .7 ? (s - .7) * .9 : 0)
    // The heel comes up first at the end of a step.
    if (!foot[o + 6] && a.pace > .1) tip += ease((phase / duty - .78) / .22) * .45
    if (lie > 0 || back > 0) {
      const l = ahead ? front : back
      x += (leg.home[0] * (ahead ? 1.05 : 1.75) - x) * l
      z += ((ahead ? this.rest[3 * B + 2] - .02 : leg.home[1] + (.30 - .15 * ease(a.sitting)) * this.big) - z) * l
      y += ((ahead ? .05 : .035) * this.big - y) * l
      fold += ((ahead ? 2.45 : 1.15) - fold) * l
      tip += ((ahead ? 2.3 : .1) - tip) * l
    }
    if (a.paw > 0 && k === 1) {
      // Forward, down, and back through the turf.
      const c = a.time * 8.2, up = Math.max(0, Math.cos(c))
      z += a.paw * (.07 + .15 * Math.sin(c)) * this.big; y += a.paw * .11 * up * this.big; fold += a.paw * 1.0 * up; tip += a.paw * .7 * up
    }
    if (a.air > 0) y += a.air / a.size
    if (a.tuck > 0) {
      // In a leap the forelegs fold under the chest and the hind legs trail or gather.
      const t = a.tuck
      x += (leg.home[0] * .8 - x) * t
      z += (leg.home[1] + (ahead ? .06 : -.10) * this.big - z) * t
      y += (.20 * this.middle / .55 + a.air / a.size - y) * t
      fold += ((ahead ? 1.7 : .8) - fold) * t
      tip += ((ahead ? 1.5 : 1.0) - tip) * t
    }
    const ct = Math.cos(tip), st = Math.sin(tip), [, sy, sz] = leg.sole
    // From the sole up to the fetlock.
    const dx = x, dy = y - sy * ct + sz * st, dz = z - sy * st - sz * ct
    const ox = dx - ax - (q[9] - q[0]), oy = dy - ay, oz = dz - az
    const lean = Math.atan2(ox, Math.max(1e-3, -oy)), v = -Math.hypot(ox, oy)
    const flex = ahead ? fold : -fold, cf = Math.cos(flex), sf = Math.sin(flex)
    const by = q[7] - q[4], bz = q[8] - q[5], cy = q[10] - q[7], cz = q[11] - q[8]
    const ey = by + cy * cf - cz * sf, ez = bz + cy * sf + cz * cf
    const lower = Math.hypot(ey, ez), upper = leg.upper
    const span = clamp(Math.hypot(v, oz), Math.abs(upper - lower) + 1e-3, upper + lower - 1e-3)
    const corner = Math.acos(clamp((upper * upper + span * span - lower * lower) / (2 * upper * span), -1, 1))
    const line = turnOf(v, oz), top = line + (ahead ? corner : -corner)
    const ky = upper * Math.cos(top), kz = upper * Math.sin(top)
    const oneTurn = top - leg.upperTurn, twoTurn = turnOf(span * Math.cos(line) - ky, span * Math.sin(line) - kz) - turnOf(ey, ez)
    const cl = Math.cos(lean), sl = Math.sin(lean)
    limb(R, 9 * A, cl, sl, oneTurn)
    limb(R, 9 * B, cl, sl, twoTurn)
    limb(R, 9 * C, cl, sl, twoTurn + flex)
    turnTo(R, 9 * D, 0, tip + a.pitch * (1 - a.tuck) * (1 - swing), 0)
    J[3 * A] = ax; J[3 * A + 1] = ay; J[3 * A + 2] = az
    move(R, 9 * A, q[3] - q[0], q[4] - q[1], q[5] - q[2])
    const bx = ax + v0, b1 = ay + v1, b2 = az + v2
    move(R, 9 * B, q[6] - q[3], q[7] - q[4], q[8] - q[5])
    const c1 = bx + v0, c2 = b1 + v1, c3 = b2 + v2
    move(R, 9 * C, q[9] - q[6], q[10] - q[7], q[11] - q[8])
    // Whatever is left over is spread along the leg, so the foot is exactly where it stands.
    const e1 = dx - (c1 + v0), e2 = dy - (c2 + v1), e3 = dz - (c3 + v2)
    J[3 * B] = bx + e1 * .3; J[3 * B + 1] = b1 + e2 * .3; J[3 * B + 2] = b2 + e3 * .3
    J[3 * C] = c1 + e1 * .7; J[3 * C + 1] = c2 + e2 * .7; J[3 * C + 2] = c3 + e3 * .7
    J[3 * D] = dx; J[3 * D + 1] = dy; J[3 * D + 2] = dz
  }

  /** Where a bone stands in the last pose written, in the animal's own frame. For tests. */
  joinAt(name: string) { const i = 3 * this.b[name]; return [this.J[i], this.J[i + 1], this.J[i + 2]] as const }
}

const walking = [.25, .75, 0, .5]
const S = new Float64Array(9), M = new Float64Array(9)
let v0 = 0, v1 = 0, v2 = 0
const moved = new Float64Array(3)
/** Yaw, then pitch, then roll. */
export function turnTo(m: Float64Array, o: number, yaw: number, pitch: number, roll: number) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll)
  m[o] = cy * cz + sy * sx * sz; m[o + 1] = sy * sx * cz - cy * sz; m[o + 2] = sy * cx
  m[o + 3] = cx * sz; m[o + 4] = cx * cz; m[o + 5] = -sx
  m[o + 6] = cy * sx * sz - sy * cz; m[o + 7] = sy * sz + cy * sx * cz; m[o + 8] = cy * cx
}
// Leaning out by one angle, then swung fore and aft by another.
function limb(m: Float64Array, o: number, cl: number, sl: number, pitch: number) {
  const cx = Math.cos(pitch), sx = Math.sin(pitch)
  m[o] = cl; m[o + 1] = -sl * cx; m[o + 2] = sl * sx
  m[o + 3] = sl; m[o + 4] = cl * cx; m[o + 5] = -cl * sx
  m[o + 6] = 0; m[o + 7] = sx; m[o + 8] = cx
}
/** A vector through a turn. The answer is overwritten by the next call. */
export function move(m: Float64Array, o: number, x: number, y: number, z: number) {
  v0 = m[o] * x + m[o + 1] * y + m[o + 2] * z
  v1 = m[o + 3] * x + m[o + 4] * y + m[o + 5] * z
  v2 = m[o + 6] * x + m[o + 7] * y + m[o + 8] * z
  moved[0] = v0; moved[1] = v1; moved[2] = v2
  return moved
}
export function multiply(a: Float64Array, i: number, b: Float64Array, j: number, out: Float64Array, o: number) {
  const a0 = a[i], a1 = a[i + 1], a2 = a[i + 2], a3 = a[i + 3], a4 = a[i + 4], a5 = a[i + 5], a6 = a[i + 6], a7 = a[i + 7], a8 = a[i + 8]
  for (let c = 0; c < 3; c++) {
    const x = b[j + c], y = b[j + 3 + c], z = b[j + 6 + c]
    out[o + c] = a0 * x + a1 * y + a2 * z
    out[o + 3 + c] = a3 * x + a4 * y + a5 * z
    out[o + 6 + c] = a6 * x + a7 * y + a8 * z
  }
}

// --------------------------------------------------------------------------
// How each kind goes. The strides are those of the living animal, to about a tenth.

const walk: Gait = {beat: [.25, .75, 0, .5], duty: .64, stride: [.42, .42], lift: .055, knee: .85, hock: .45, bob: .008, times: 2, rock: .008, bend: .008, nod: .05}
const trot: Gait = {beat: [.5, 0, 0, .5], duty: .44, stride: [.62, .32], lift: .085, knee: 1.25, hock: .75, bob: .022, times: 2, rock: .012, bend: .012, nod: .012}
const bound: Gait = {beat: [.46, .56, 0, .09], duty: .30, stride: [1.05, .19], lift: .13, knee: 1.5, hock: 1.05, bob: .055, times: 1, rock: .13, bend: .13, nod: .05}
export const sheepWay: Frame4 = {gaits: [[1.25, walk], [2.9, trot], [99, bound]], neck: .10, nape: .04, head: -.06, tail: 0, bite: .62, down: .275, ears: 'side', stream: .4}
// Four beats at every speed up to a run, one foot always down: the tölt belongs to this breed. The back stays level.
const stroll: Gait = {beat: [.25, .75, 0, .5], duty: .64, stride: [.95, .45], lift: .11, knee: .75, hock: .42, bob: .012, times: 2, rock: .010, bend: .008, nod: .055}
const tolt: Gait = {beat: [.25, .75, 0, .5], duty: .42, stride: [1.05, .27], lift: .24, knee: 1.45, hock: .85, bob: .012, times: 2, rock: .006, bend: .010, nod: .016}
const gallop: Gait = {beat: [.40, .54, 0, .12], duty: .26, stride: [1.9, .26], lift: .26, knee: 1.55, hock: 1.15, bob: .085, times: 1, rock: .085, bend: .055, nod: .07}
export const horseWay: Frame4 = {gaits: [[2.1, stroll], [6.6, tolt], [999, gallop]], neck: -.02, nape: 0, head: .04, tail: 0, bite: .30, down: .5, ears: 'up', stream: 1.25}
// The small ones trot with quick short steps and run in long bounds, the back bending like a bow.
const pad: Gait = {beat: [.25, .75, 0, .5], duty: .62, stride: [.34, .40], lift: .050, knee: .9, hock: .5, bob: .006, times: 2, rock: .008, bend: .010, nod: .02}
const jog: Gait = {beat: [.5, 0, 0, .5], duty: .42, stride: [.48, .26], lift: .080, knee: 1.3, hock: .8, bob: .016, times: 2, rock: .008, bend: .012, nod: .008}
const dash: Gait = {beat: [.44, .55, 0, .10], duty: .24, stride: [1.10, .15], lift: .12, knee: 1.6, hock: 1.15, bob: .050, times: 1, rock: .15, bend: .20, nod: .05}
export const dogWay: Frame4 = {gaits: [[1.2, pad], [4.4, jog], [999, dash]], neck: .02, nape: .02, head: .04, tail: 0, bite: .55, down: .24, ears: 'up', stream: .12}
export const foxWay: Frame4 = {...dogWay, neck: .16, nape: .06, head: -.08, stream: .95}
export const foreLegs = fore, hindLegs = hind
