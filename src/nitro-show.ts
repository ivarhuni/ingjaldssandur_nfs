import * as T from 'three'
import { aloft } from './aloft'
import { pipesOf, type Pipes } from './exhaust'
import { FireLines, lineEnd, type LineEnd } from './fire-line'
import type { FlameLook, Flames } from './flames'
import type { GlowLights } from './glow-lights'
import { heatOn, warmed } from './hot-paint'
import { NitroBurn, type NitroNews } from './nitro-burn'
import { beatOf, nitroStyles, type NitroStyle } from './nitro-styles'
import { rearFootprints } from './rear-footprints'
import type { SkyLight } from './sky'
import { threadEnd, type SmokeThreads, type ThreadEnd } from './smoke-thread'
import type { Sparks } from './sparks'
import { stacksOf, type Stacks } from './stack-breath'
import type { Car } from './types'

// Everything a nitro bottle does to the world round a car: jets with shock
// diamonds out of every pipe, two burning lines on the road, sparks from the
// sills, dust sucked up behind, and a fireball as it goes out. One of these serves a whole
// grid. Time passes in step(), once a frame; draw() writes what one lens sees.
// High only: everybody else has the little cones of exhaust.ts.

export interface NitroCar {
  root: T.Object3D, id: Car['id'], style: NitroStyle, burn: NitroBurn
  pipes: readonly Pipes[], stacks: readonly Stacks[]
  lines: readonly LineEnd[], rings: ThreadEnd, lot: number
  /** Whole beats of the engine since it lit, for what is thrown at each. */
  beats: number, owed: number, sills: number, speed: number
  halfWidth: number, halfLength: number, height: number, lifted: boolean
  at: T.Vector3, moves: T.Vector3
}
/** What the car is doing in this frame. */
export interface NitroState { boosting: boolean, speed: number, perfect?: boolean, lifted?: boolean, /** Standing in water, where nothing burns on the road. */ wet?: boolean, /** Nobody plays this car: it keeps its jets and draws no fire on the road. */ alone?: boolean, /** Colour the driver has earned, over the machine's own. */ color?: number }

const up = new T.Vector3(0, 1, 0), at = new T.Vector3(), way = new T.Vector3(), back = new T.Vector3(), right = new T.Vector3(), from = new T.Vector3(), tint = new T.Color(), other = new T.Color()
const { smoothstep, clamp, lerp } = T.MathUtils
const look: Required<FlameLook> = { lot: 0, diamonds: 0, ragged: 1, white: .85 }
/** One look for every flame of the frame: nothing is made anew. */
const like = (lot: number, diamonds: number, ragged: number, white: number) => { look.lot = lot; look.diamonds = diamonds; look.ragged = ragged; look.white = white; return look }
const soot = 0x171412, warm = 0xffa648, gold = 0xffc44a
export const heightOf = (id: Car['id']) => id.startsWith('massey') ? 2.35 : id === 'rover' || id === 'toggi' ? 1.95 : id === 'motorbike' ? 1.25 : 1.42

export class NitroShow {
  readonly root = new T.Group()
  readonly lines: FireLines
  cars: NitroCar[] = []
  /** Told on the frame a bottle lights, climbs or goes out. */
  heard?: (car: number, news: NonNullable<NitroNews>, burn: NitroBurn) => void
  private seed = 1

  constructor(private readonly flames: Flames, private readonly sparks: Sparks, private readonly glow: GlowLights, private readonly threads: SmokeThreads | undefined, cars = 12, private readonly density = 1) {
    this.lines = new FireLines(1536, sparks.seconds)
    this.root.name = 'Nitro'
    this.root.add(this.lines.scorch, this.lines.mesh)
  }

  /** Fire over snow or in full daylight: it has to hide some of that to be seen. Asked for once, while the valley is built. */
  against(light: SkyLight, winter: boolean) {
    const cover = { day: .44, rain: .30, sunset: .22, aurora: 0 }[light] + (winter && light !== 'aurora' ? .22 : 0)
    if (winter) this.lines.onSnow()
    if (cover) this.root.add(this.lines.hides(cover), this.flames.hides(cover))
  }

  bind(cars: readonly { root: T.Object3D, id: Car['id'], halfWidth?: number, halfLength?: number }[]) {
    this.cars = cars.map(({ root, id, halfWidth = .95, halfLength = 2.2 }, i): NitroCar => ({ root, id, style: nitroStyles[id], burn: new NitroBurn(), pipes: pipesOf(root), stacks: stacksOf(root),
      lines: [lineEnd(), lineEnd()], rings: threadEnd(), lot: i * 7 + 3, beats: 0, owed: 0, sills: 0, speed: 0, halfWidth, halfLength, height: heightOf(id), lifted: false, at: new T.Vector3(), moves: new T.Vector3() }))
  }
  private lot() { return (this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0) / 4294967296 }

  reset() {
    this.seed = 1
    for (const c of this.cars) {
      c.burn.reset()
      const paint = heatOn(c.root)
      if (paint) paint.value = 0
      c.beats = c.owed = c.sills = c.speed = 0
      for (const l of c.lines) { l.at = -1e9; l.owed = 0 }
      c.rings.at = -1e9
      c.moves.set(0, 0, 0)
    }
    this.balls.length = 0
    this.lines.reset()
  }

  /** Time passes for one car. near is 1 beside a lens and 0 where nobody looks. */
  step(i: number, dt: number, now: number, s: NitroState, near: number) {
    const c = this.cars[i]
    if (!c || !(dt > 0)) return
    const { burn, style, root } = c, news = burn.update(dt, s.boosting, s.perfect)
    if (c.speed) c.moves.copy(root.position).sub(c.at).divideScalar(dt)
    if (c.moves.lengthSq() > 160 ** 2) c.moves.set(0, 0, 0)
    c.at.copy(root.position)
    c.speed = Math.max(.01, s.speed)
    c.lifted = !!s.lifted
    if (news) this.heard?.(i, news, burn)
    const paint = heatOn(root)
    if (paint) paint.value = warmed(paint.value, burn.on ? .45 + .55 * burn.heat : 0, dt)
    if (!root.visible || near <= 0) return
    const { matrixWorld: m } = root
    back.set(0, 0, 1).transformDirection(m)
    right.set(1, 0, 0).transformDirection(m)
    const v = s.speed, hot = burn.heat, air = aloft.air, grounded = !s.lifted
    // The bang: what lay on the road behind it is blown to both sides.
    if (news === 'lit' || news === 'step') this.bang(c, news === 'lit' ? 1 : .55, near, grounded)
    if (news === 'out' && burn.out > .4) this.last(c, near, now)
    if (!burn.on) return

    const print = rearFootprints[c.id], [rear, half] = print
    if (grounded && !s.wet && !s.alone && burn.flowing) {
      // Two burning lines. They stand up as the second step comes.
      const tall = style.line * (.42 + .30 * smoothstep(burn.age, .45, .95) + .28 * smoothstep(burn.age, 1.45, 2) + .30 * burn.rise + .35 * burn.strike)
      const spacing = lerp(1.05, .46, near) * clamp(v / 42, .55, 1.15)
      for (let k = half ? 0 : 1; k < 2; k++) {
        at.set((k ? 1 : -1) * half, .03, rear + .12).applyMatrix4(m)
        this.lines.to(c.lines[k], at.x, at.y, at.z, now, half ? .26 + .05 * burn.step : .34, tall * 1.25, .62 + .30 * burn.step + .5 * burn.perfect, burn.perfect > .3 ? gold : style.fire, .62, .55 + .45 * smoothstep(burn.age, .5, 1.8), spacing)
      }
    }
    // Sparks off the sills once the whole car trembles.
    if (burn.step >= 2 && grounded) {
      c.sills += dt * near * this.density * (burn.step === 3 ? 340 : 120)
      for (; c.sills >= 1; c.sills--) {
        const side = this.lot() < .5 ? -1 : 1, a = this.lot(), b = this.lot()
        at.set(side * c.halfWidth * .97, .14, lerp(-c.halfLength * .45, c.halfLength * .5, this.lot())).applyMatrix4(m)
        const wide = 1.2 + 5.5 * a * a, keep = v * (.45 + .4 * b)
        tint.setHex(0xffa03c)
        this.sparks.add(at.x, at.y, at.z, now - dt * this.lot(), right.x * side * wide - back.x * keep, 0, right.z * side * wide - back.z * keep,
          .16 + .34 * this.lot(), .0034 + .004 * this.lot() ** 3, .5 + 2.6 * this.lot(), .12, 6.28 * this.lot(), tint.r, tint.g, tint.b, .85)
      }
    }
    // Dust is drawn in behind it and thrown up on both sides, never between the lens and the car.
    if (air && grounded && near > .05) for (const side of [-1, 1]) {
      at.set(side * (c.halfWidth + .55), 0, c.halfLength + 1.1).applyMatrix4(m)
      air.puff(at.x, at.z, .75 + .15 * burn.step, c.moves.x * .34 + right.x * side * 3.4, c.moves.z * .34 + right.z * side * 3.4, 2.1 + 1.5 * hot, .75, dt * 60 * (.010 + .011 * burn.step) * near, .55 + .35 * burn.step)
    }
    this.cough(c, dt, now, near)
  }

  /** What an old engine throws with every stroke. */
  private cough(c: NitroCar, dt: number, now: number, near: number) {
    const { style, burn, root } = c, air = aloft.air
    if (!style.soot && !style.rings) return
    // It coughs while it is cold and clears its throat by the third step.
    const rate = (style.soot ?? style.beat) * (burn.step === 3 ? .35 : 1)
    c.owed += dt * rate
    if (c.owed < 1) return
    c.owed %= 1
    const outlet = c.stacks[0]?.outlets[0], pipe = c.pipes[0]
    if (outlet && style.stack) at.set(...outlet.at).applyMatrix4(c.stacks[0].mesh.matrixWorld)
    else if (pipe) at.set(pipe.outlets[c.beats++ % pipe.outlets.length], pipe.y, pipe.z + .2).applyMatrix4(pipe.mesh.matrixWorld)
    else at.copy(root.position)
    if (style.soot && air && at.y - root.position.y < 1.2) air.puff(at.x + back.x * .8, at.z + back.z * .8, .62, c.moves.x * .30 + back.x * 5, c.moves.z * .30 + back.z * 5, 3.4, .9, .24 * near, .9, 1)
    // A ball of soot is a short length of thick thread that burns as it leaves.
    if (this.threads && near > .1) {
      const { rings } = c, up_ = style.stack ? 5.5 : 1.2, kick = style.stack ? .10 : .32
      rings.at = -1e9
      const look = { width: style.stack ? .16 : .22, grow: .62, life: 1.15, color: style.soot ? soot : 0x8b8782, heat: .95, thick: 1.5, lot: this.lot() * 9 }
      this.threads.to(rings, at.x, at.y, at.z, look, .01, now - .05)
      this.threads.to(rings, at.x + back.x * kick * 2 + c.moves.x * .012, at.y + up_ * .08, at.z + back.z * kick * 2 + c.moves.z * .012, look, .01, now)
    }
  }

  private bang(c: NitroCar, size: number, near: number, grounded: boolean) {
    const { root: { matrixWorld: m }, burn } = c, now = this.sparks.seconds.value, air = aloft.air, v = c.speed
    at.set(0, .3, c.halfLength + .3).applyMatrix4(m)
    if (air && grounded) for (let k = 0; k < 12; k++) {
      const a = 2 * Math.PI * (k + .5) / 12, x = Math.cos(a), z = Math.sin(a), out = 9 * size
      air.puff(at.x + right.x * x * 1.2 + back.x * z * 1.2, at.z + right.z * x * 1.2 + back.z * z * 1.2, .8, c.moves.x * .15 + (right.x * x + back.x * z) * out, c.moves.z * .15 + (right.z * x + back.z * z) * out, 2.4 * size, 1, .07 * size * near, .6 + .4 * size)
    }
    const perfect = burn.perfect > .5
    for (let k = Math.round((perfect ? 190 : 90) * size * near * this.density); k > 0; k--) {
      const a = 2 * Math.PI * this.lot(), wide = (2 + 7 * this.lot()) * size, keep = v * (.35 + .4 * this.lot())
      tint.setHex(perfect ? gold : 0xffb45a)
      this.sparks.add(at.x, at.y, at.z, now, right.x * Math.cos(a) * wide - back.x * keep, 0, right.z * Math.cos(a) * wide - back.z * keep, .3 + .55 * this.lot(),
        .004 + .006 * this.lot() ** 2, Math.abs(Math.sin(a)) * wide * .8 + .6, .3, 6.28 * this.lot(), tint.r, tint.g, tint.b, .9)
    }
  }

  /** The bottle is empty: what is left in the pipes goes off behind the car. */
  private last(c: NitroCar, near: number, now: number) {
    const { root: { matrixWorld: m }, burn } = c, air = aloft.air
    at.set(0, .35, c.halfLength + 1.2).applyMatrix4(m)
    if (air) {
      air.puff(at.x, at.z, 1.1, c.moves.x * .30, c.moves.z * .30, 4.4 * burn.out, .9, .22 * near * burn.out, 1.2, .7)
      if (air.fires && burn.out > .7 && near > .35) this.balls.push({ x: at.x, y: Math.max(at.y - .3, c.at.y), z: at.z, radius: c.id === 'motorbike' ? .8 : 1.05, seed: this.lot() * 9, start: now, vx: c.moves.x * .42, vz: c.moves.z * .42 })
      if (this.balls.length > 6) this.balls.shift()
    }
    for (let k = Math.round(120 * near * burn.out * this.density); k > 0; k--) {
      const a = 2 * Math.PI * this.lot(), wide = 1 + 6 * this.lot(), keep = c.speed * (.30 + .45 * this.lot())
      tint.setHex(0xff8a30)
      this.sparks.add(at.x, at.y, at.z, now, right.x * Math.cos(a) * wide - back.x * keep, 0, right.z * Math.cos(a) * wide - back.z * keep, .4 + .8 * this.lot(),
        .004 + .007 * this.lot() ** 2, Math.abs(Math.sin(a)) * wide + 1, .3, 6.28 * this.lot(), tint.r, tint.g, tint.b, .7)
    }
  }
  private balls: { x: number, y: number, z: number, radius: number, seed: number, start: number, vx: number, vz: number }[] = []

  /** What one lens sees of all cars. The lists of flames and lights are open. taken pipes stay without their own little cones. */
  draw(time: number, eye: T.Vector3, own: (car: number) => boolean, colorOf?: (car: number) => number | undefined) {
    const { flames, glow } = this
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i], { burn, style, root } = c
      for (const p of c.pipes) p.taken = 3
      for (const s of c.stacks) s.taken = 3
      if (!root.visible || !burn.on && burn.out <= 0 && burn.heat < .01) continue
      const far = root.position.distanceTo(eye)
      if (far > 170) continue
      root.updateWorldMatrix(true, false)
      const { matrixWorld: m } = root, mine = own(i), color = colorOf?.(i) ?? style.jet
      const bang = burn.strike ** 2, rise = burn.rise ** 2, flow = burn.flowing ? 1 : burn.on ? .25 : 0
      back.set(0, 0, 1).transformDirection(m)
      right.set(1, 0, 0).transformDirection(m)

      // The jets. They grow by a third with every step and leap at each of them.
      const steps = .34 + .30 * smoothstep(burn.age, .55, .9) + .36 * smoothstep(burn.age, 1.45, 1.95)
      const long = style.long * (c.lifted ? 1.3 : 1) * (burn.on ? steps + .30 * bang + .26 * rise : 0), power = burn.on ? .95 + .75 * bang + .5 * rise + .30 * burn.perfect : 0
      const jet = burn.perfect > .25 && burn.on ? tint.setHex(color).lerp(other.setHex(0xfff0c0), .75 * burn.perfect).getHex() : color
      for (const p of c.pipes) {
        p.mesh.updateWorldMatrix(true, false)
        const n = p.outlets.length
        for (let k = 0; k < n; k++) {
          const x = p.outlets[k], beat = beatOf(style, time, k, c.lot)
          at.set(x, p.y, p.z).applyMatrix4(p.mesh.matrixWorld)
          // Level with the road, however far the nose stands up: it must not burn into the ground.
          way.set(style.wings ? Math.sign(x || 1) * Math.sin(style.wings * (.35 + .65 * Math.abs(Math.sin(time * style.beat * Math.PI)))) : (Math.sign(x) || 0) * .035, .04 + clamp((.42 - (at.y - root.position.y)) * .16, 0, .06), 1).transformDirection(m)
          // Behind his own car the flame ends a step before the lens.
          const dx = eye.x - at.x, dy = eye.y - at.y, dz = eye.z - at.z, ahead = dx * way.x + dy * way.y + dz * way.z
          const l = ahead > 0 && dx * dx + dy * dy + dz * dz - ahead * ahead < 9 ? Math.min(long * beat, Math.max(1.6, ahead - .8)) : long * beat
          if (burn.on) flames.burn(at, way, Math.max(.2, l * flow), p.radius * style.fat * (.80 + .20 * burn.step * .5 + .5 * bang + .22 * rise) * (.55 + .45 * beat), jet, power * (.6 + .4 * beat) * (.35 + .65 * flow),
            like(c.lot + k * 3, style.diamonds, style.ragged, .88))
          // A breath of the tail colour round it, so the flame is never one clean blue.
          if (burn.on && far < 60) flames.burn(at, way, Math.max(.2, Math.min(l, long * .62 * beat) * flow), p.radius * style.fat * (1.25 + .6 * bang), style.tail, power * .34 * beat * flow, like(c.lot + k * 3 + 1, 0, 1.25, .25))
          // Out: two pops, and then it only smokes.
          if (!burn.on && burn.out > 0) {
            const pops = Math.max(0, Math.sin(burn.out * 15 + k * 1.6)) * burn.out
            flames.burn(at, way, .35 + 2.3 * pops, p.radius * style.fat * (1.1 + .9 * pops), warm, 1.5 * pops, like(c.lot + k * 3 + 2, 0, 1.4, .6))
          }
        }
      }
      // An upright stack burns like a torch in the wind.
      if (style.stack) for (const s of c.stacks) {
        s.mesh.updateWorldMatrix(true, false)
        for (let k = 0; k < s.outlets.length; k++) {
          const o = s.outlets[k], beat = beatOf(style, time, k, c.lot + 1), l = burn.on ? style.stack * (steps + .4 * bang + .3 * rise) * beat * flow : style.stack * .5 * Math.max(0, Math.sin(burn.out * 13)) * burn.out
          at.set(...o.at).applyMatrix4(s.mesh.matrixWorld)
          way.set(...o.way).transformDirection(s.mesh.matrixWorld).addScaledVector(back, .30 + .012 * Math.min(60, c.speed)).normalize()
          flames.burn(at, way, l, o.radius * 2.9 * (.85 + .3 * bang), burn.step === 3 && style.diamonds > .5 ? color : warm, burn.on ? 1.05 * power * beat : 1.2 * burn.out, like(c.lot + 40 + k, 0, 1.35, .72))
          if (k === 0) glow.add(at.x, at.y + .4, at.z, 4.5, warm, 1.1 * flow * beat)
        }
      }

      if (burn.on) {
        const [rear, half] = rearFootprints[c.id]
        // Fire in the wheel arches from the second step on.
        if (burn.step >= 2 && far < 70) for (let side = half ? -1 : 0; side <= 1; side += 2) {
          for (let k = 0; k < (mine ? 4 : 2); k++) {
            const w = Math.sin(time * (31 + 7 * k) + side * 2 + k * 2.4) * .5 + .5
            // Short, fat and torn: it is dragged off the tyre, it does not stand on it.
            at.set(side * half + (side || .4) * (.09 * (k % 3) - .05), .08 + .11 * k, rear + .14 + .10 * k).applyMatrix4(m)
            way.copy(back).addScaledVector(up, .16 + .16 * k + .3 * w).addScaledVector(right, (side || (k % 2 ? 1 : -1) * .5) * .16).normalize()
            flames.burn(at, way, (.38 + .34 * w) * (burn.step === 3 ? 1.2 : .8) * (style.line + .3), .088 + .035 * w - .012 * k, style.fire, .72, like(c.lot + 11 + k * 5 + side, 0, 2.2, .5))
          }
        }
        // Hot rod: flames that lick back along the bonnet.
        if (style.licks && far < 60) for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
          const w = Math.sin(time * (23 + 5 * k) + side + k * 1.7) * .5 + .5
          at.set(side * .42, 1.12 + .10 * k, -1.35 + .35 * k).applyMatrix4(m)
          way.copy(back).addScaledVector(up, .20 * w).addScaledVector(right, side * .16).normalize()
          flames.burn(at, way, (.7 + .8 * w) * style.licks * (.5 + .25 * burn.step), .10, style.tail, .8, like(c.lot + 23 + k, 0, 1.5, .45))
        }
      }

      // Light: behind it, under it, and out in front.
      const beat = beatOf(style, time, 0, c.lot), lamp = (burn.on ? .9 + .35 * burn.step + 2.2 * bang + 1.2 * rise : 0) * (.7 + .3 * beat) * (.3 + .7 * flow) + 1.6 * burn.out
      at.set(0, .55, c.halfLength + .9).applyMatrix4(m)
      glow.add(at.x, at.y, at.z, 4.4 + .8 * burn.step + 3 * bang, burn.on ? other.setHex(color).lerp(tint.setHex(0xffc48a), .78) : warm, lamp * .8, mine)
      if (burn.on && burn.step >= 2 && far < 70) {
        at.set(0, .30, .55).applyMatrix4(m)
        glow.add(at.x, at.y, at.z, 3.6 + burn.step * .5, style.fire, .55 * burn.step * (.8 + .2 * beat) + rise)
      }
      if (burn.on && mine) {
        // The lamps flare: the road ahead is lit as by a flash that stays.
        at.set(0, 1.4, -c.halfLength - 7.5).applyMatrix4(m)
        glow.add(at.x, at.y, at.z, 13, 0xdcecff, .32 + .22 * burn.step + 1.1 * bang + .6 * rise)
      }
    }
  }

  /** The fireballs of bottles that went out, once the blasts of this lens have opened their list. */
  burnOut(time: number) {
    const { fires } = aloft.air ?? {}
    if (fires) for (const b of this.balls) {
      const age = time - b.start
      if (age >= 0 && age < 1.5) fires.add({ x: b.x + b.vx * (1 - Math.exp(-2.4 * age)) / 2.4, y: b.y, z: b.z + b.vz * (1 - Math.exp(-2.4 * age)) / 2.4, radius: b.radius, age, life: 1.5, seed: b.seed, fuel: 1, soil: 0x5b4a3a })
    }
  }

  end(warm = false) {
    this.lines.flush(warm)
  }
}
