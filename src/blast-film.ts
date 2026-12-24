import * as T from 'three'
import type { AirField } from './air-field'
import { aloft } from './aloft'
import { Grain } from './grains'
import { gusts } from './meadow-gusts'
import { unit } from './item-atlas'
import { heatColors } from './item-core'
import { SmokeBalls } from './smoke-balls'
import { threadEnd, type ThreadEnd } from './smoke-thread'
import { Sparks } from './sparks'

// What a blast looks like on High. Fuel bursts in several rolling balls that
// burn out into smoke, a skirt of the road's own dust runs out along the
// ground, and hot splinters fly, bounce and cool. item-blasts.ts keeps the
// time, the words, the debris and the scorch, and draws all of it itself on
// the other tiers. Everything follows from the blast's seed and age.

export interface FilmedBlast {
  size: 'S' | 'M' | 'L' | 'smash', /** What threw it: 'straw' for a bale. */ kind?: string, x: number, y: number, z: number, radius: number, quiet: boolean, surface: number, color: number
  nx: number, ny: number, nz: number, seed: number, heat: number, start: number, thrown: boolean, /** On a person's own car. */ mine?: boolean
}

const flame = 0xff8226, soot = new T.Color(0x211d1b), ash = new T.Color(0x9b9087)
const ground = [0xb39a78, 0xdbeeff, 0xf6f8ff] as const
/** What each ground gives a cloud: gravel, a ford, snow. */
const soils = [0xa8977c, 0xdbe6ee, 0xeef2f8] as const, straws = [0xe0c06a, 0xc9a64f, 0xb08f45, 0xead08a] as const, rubble = [0x6c645a, 0x8b8071, 0x5a4a36, 0x4a3b2c, 0x9a8c78] as const
/** As the grains have it (grains.ts, waysOf). */
const clodDrag = .35
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

export class BlastFilm {
  readonly root = new T.Group()
  readonly balls = new SmokeBalls(520, 'Blast fire and smoke', 'blast smoke')
  readonly sparks = new Sparks(4096, 'Blast sparks', 'blast sparks')
  private readonly tint = new T.Color()
  private readonly way = new T.Vector3()
  /** How old a blast was when its front last moved, and where its burning pieces were. */
  private readonly rung = new Map<number, number>()
  private readonly ends = new Map<number, ThreadEnd[]>()

  constructor() {
    this.root.name = 'Filmed blasts'
    this.root.add(this.balls.mesh, this.sparks.mesh)
  }

  begin(clock: number, seat: 0 | 1 = 0) {
    if (clock < this.sparks.seconds.value) this.sparks.reset()
    this.sparks.seconds.value = clock
    this.balls.begin(seat)
    aloft.air?.fires.begin(seat)
  }

  /**
   * One blast on a road with real air over it: a flash that lights everything
   * near, a ball of fire that rolls up into a leaning column, a ring that
   * runs out through the dust, stones and clods, some of them on fire and with
   * a thread of smoke behind them.
   */
  private event(b: FilmedBlast, age: number, air: AirField) {
    const lot = (layer: number, i: number, k: number) => unit(b.seed, layer * 97 + i, k)
    const R = b.radius, small = b.size === 'S', large = b.size === 'L', straw = b.kind === 'straw'
    const soil = straw ? 0xc9a64f : soils[b.surface] ?? soils[0], flame3 = b.heat ? heatColors[b.heat] : undefined
    if (!b.thrown) this.fling(b, age, air)
    if (b.size === 'smash') return
    // The grass lies down as the front runs over it.
    if (b.surface !== 2) gusts.blast(b.x, b.z, R * (small ? 1.5 : 2.6), age)
    if (!b.quiet || large) air.fires.add({ x: b.x, y: b.y - .2, z: b.z, radius: R * (small ? .62 : .80) * (b.mine ? .7 : 1), age, life: small ? 1 : b.mine ? 1.8 : large ? 4.6 : 3.8, seed: lot(20, 0, 0), fuel: b.quiet || straw ? 0 : 1, soil, flame: flame3, mine: b.mine })
    // The flash, and then the fire itself.
    const flicker = 1 + .22 * Math.sin(age * 47 + b.seed) * Math.sin(age * 31), glow = aloft.glow
    if (glow && !b.quiet) {
      this.tint.setHex(flame3 ?? 0xff9a48)
      const own = b.mine ? .35 : 1, flash = own * (small ? 5 : 15) * Math.exp(-17 * age), fire = own * (small ? 2 : 6) * Math.exp(-(small ? 7 : 3.1) * age) * flicker
      glow.add(b.x, b.y + R * (.35 + .5 * Math.min(1, age)), b.z, Math.min(26, R * (small ? 3.4 : 4.4)), 0xfff0cc, flash)
      glow.add(b.x, b.y + R * (.35 + .5 * Math.min(1, age)), b.z, Math.min(22, R * (small ? 2.6 : 3.4)), this.tint, fire)
    }
    // The front runs out over the ground once for each step of the clock.
    const key = b.seed + b.start, last = this.rung.get(key) ?? 0, runs = .55
    if (age > last && last < runs) {
      this.rung.set(key, age)
      if (this.rung.size > 48) this.rung.delete(this.rung.keys().next().value!)
      const dt = Math.min(.05, age - last), out = (t: number) => R * (.30 + (small ? .6 : 1.35) * -Math.expm1(-6.5 * t)), speed = (out(age) - out(age - dt)) / Math.max(dt, 1e-4), k = 1 - age / runs
      air.ring(b.x, b.z, out(age), .55 + .10 * R + 1.1 * age, speed * .55, (small ? 1.2 : 3.4) * k, .85 * k, .55, (small ? 2 : 5.2) * dt * k * (b.mine ? .3 : 1), .5 + .16 * R * Math.min(1, age * 5), .12)
    }
    // Pieces that burn draw threads of smoke behind them.
    const { threads } = aloft
    if (!threads || b.quiet || small || straw || age > 3) return
    let ends = this.ends.get(key)
    if (!ends) {
      this.ends.set(key, ends = Array.from({ length: large ? 7 : 4 }, threadEnd))
      if (this.ends.size > 24) this.ends.delete(this.ends.keys().next().value!)
    }
    for (let i = 0; i < ends.length; i++) {
      const { x: vx, y: vy, z: vz } = this.arc(b, i)
      // It smokes once it is out of the fire.
      if (age < .10 + .10 * lot(21, i, 4) || age > 2 * vy / 9.81) continue
      const s = -Math.expm1(-clodDrag * age) / clodDrag, y = (vy + 9.81 / clodDrag) * s - 9.81 / clodDrag * age
      threads.to(ends[i], b.x + vx * s, b.y + .35 + y, b.z + vz * s, { width: .03 + .02 * lot(21, i, 0), grow: .20 + .20 * lot(21, i, 1), life: .6 + .7 * lot(21, i, 2), color: 0x7d746b, heat: .8 * Math.exp(-2.6 * age), thick: .55, lot: lot(21, i, 3) }, .3)
    }
  }

  /** How one of the burning pieces flies. */
  private arc(b: FilmedBlast, i: number) {
    const lot = (k: number) => unit(b.seed, 22 * 97 + i, k), theta = 6.283 * (i * .618 + .25 * lot(0)), lift = .62 + .62 * lot(1), speed = (8.5 + 7.5 * lot(2)) * Math.sqrt(Math.max(.6, b.radius / 5))
    return this.way.set(Math.cos(theta) * Math.cos(lift) * speed, Math.sin(lift) * speed, Math.sin(theta) * Math.cos(lift) * speed)
  }

  private fling(b: FilmedBlast, age: number, air: AirField) {
    this.throw(b)
    const { grains } = air, start = air.seconds - age, { size } = b, lot = (i: number, k: number) => unit(b.seed, 23 * 97 + i, k)
    if (size === 'smash') {
      for (let i = 0; i < 34; i++) {
        const a = 6.283 * lot(i, 0), v = 2 + 7 * lot(i, 1)
        grains.add(Grain.Shard, b.x, b.y, b.z, start, Math.cos(a) * v, 1 + 5 * lot(i, 2), Math.sin(a) * v, .02 + .05 * lot(i, 3) ** 2, 2.5 + 3 * lot(i, 4), i % 3 ? b.color : 0xd9a441, lot(i, 5), b.y - 1.3)
      }
      return
    }
    const reach = Math.sqrt(Math.max(.5, b.radius) / 4), straw = b.kind === 'straw'
    if (!b.quiet && size !== 'S' && !straw) for (let i = 0; i < (size === 'L' ? 11 : 8); i++) {
      const { x, y, z } = this.arc(b, i)
      grains.add(Grain.Clod, b.x, b.y + .35, b.z, start, x, y, z, .09 + .10 * lot(i, 90), 16 + 8 * lot(i, 91), 0x2c2622, lot(i, 92), b.y, 1.25)
    }
    const n = straw ? 420 : (size === 'L' ? 150 : size === 'M' ? 100 : 14) * (b.quiet ? .3 : 1), snow = b.surface === 2
    for (let i = 0; i < n; i++) {
      const a = 6.283 * lot(i, 0), lift = .25 + 1.15 * lot(i, 1) ** .8, v = (size === 'S' ? 3 + 5 * lot(i, 2) : 4 + 15 * lot(i, 2) ** 1.3) * reach, out = .5 * b.radius * lot(i, 6) * .5
      const kind = straw ? Grain.Straw : snow ? Grain.Snow : lot(i, 3) < .52 ? Grain.Pebble : Grain.Clod, large = lot(i, 4) ** 3
      grains.add(kind, b.x + Math.cos(a) * out, b.y + .15, b.z + Math.sin(a) * out, start, Math.cos(a) * Math.cos(lift) * v, Math.sin(lift) * v, Math.sin(a) * Math.cos(lift) * v,
        straw ? .07 + .10 * large : .016 + .075 * large, 9 + 11 * lot(i, 5), straw ? straws[i % 4] : snow ? 0xe9eff8 : rubble[i % rubble.length], lot(i, 7), b.y)
    }
  }

  /** One blast at its age in seconds. */
  draw(b: FilmedBlast, age: number) {
    if (aloft.air) return this.event(b, age, aloft.air)
    if (!b.thrown) this.throw(b)
    if (b.size === 'smash') return
    const lot = (layer: number, i: number, k: number) => unit(b.seed, layer * 97 + i, k)
    const R = b.radius, small = b.size === 'S', n = b.quiet ? 0 : small ? 1 : b.size === 'L' ? 6 : 4
    const life = small ? .62 : b.size === 'L' ? 2.7 : 2.2
    for (let i = 0; i < n; i++) {
      const a = age - (i ? .012 + .10 * lot(11, i, 0) : 0), u = a / (life * (i ? .66 + .34 * lot(11, i, 1) : 1))
      if (a < 0 || u >= 1 || b.mine && age > .3) continue
      const theta = 6.283 * (i / Math.max(1, n - 1) + .3 * lot(11, i, 2)), out = i ? R * (.42 + .42 * lot(11, i, 3)) * -Math.expm1(-7 * a) : 0
      const x = Math.cos(theta) * out, z = Math.sin(theta) * out
      const size = R * (small ? .95 : i ? .72 + .42 * lot(11, i, 4) : 1.38)
      const up = this.lie(b, x, z) + R * (small ? .30 : i ? .30 + .48 * lot(11, i, 5) : .56) + (small ? .8 : 1.1 + .7 * lot(11, i, 6)) * a
      this.balls.fire(b.x + x, b.y + up, b.z + z, size, u, (lot(11, i, 7) - .5) * 1.5,
        this.tint.lerpColors(soot, ash, smooth(.18, .72, u)).getHex(), .92, b.heat ? heatColors[b.heat] : flame)
    }
    // The skirt: the road itself, thrown outwards.
    const m = small ? 3 : b.size === 'L' ? 18 : 13
    for (let i = 0; i < m; i++) {
      const last = small ? .55 + .35 * lot(12, i, 0) : 1.3 + 1.1 * lot(12, i, 0), u = age / last
      if (u >= 1) continue
      const theta = 6.283 * (i + .7 * lot(12, i, 1)) / m
      const out = R * (.22 + (small ? .7 : 1.05 + .75 * lot(12, i, 2)) * -Math.expm1(-4.4 * age))
      const x = Math.cos(theta) * out, z = Math.sin(theta) * out, size = R * (small ? .42 : .30 + .22 * lot(12, i, 3)) * (.55 + 1.45 * Math.sqrt(u))
      this.balls.puff(b.x + x, b.y + this.lie(b, x, z) + size * .36 + .5 * u, b.z + z, size, 16 * lot(12, i, 4), 6.283 * lot(12, i, 5) + (lot(12, i, 6) - .5) * u,
        (b.mine ? .16 : .94) * smooth(0, .05, age) * (1 - u) ** 1.35, ground[b.surface] ?? ground[0])
    }
  }

  /** How high the road lies beside the blast. */
  private lie(b: FilmedBlast, x: number, z: number) { return b.ny > .3 ? -(b.nx * x + b.nz * z) / b.ny : 0 }

  // Sparks fly by themselves once they are thrown.
  private throw(b: FilmedBlast) {
    b.thrown = true
    const { size } = b, lot = (i: number, k: number) => unit(b.seed, 13 * 97 + i, k)
    const n = size === 'L' ? 230 : size === 'M' ? 150 : size === 'smash' ? 34 : 16
    const reach = size === 'smash' ? 1 : Math.sqrt(Math.max(.5, b.radius) / 4)
    this.tint.setHex(size === 'smash' ? b.color : flame)
    if (size !== 'smash') this.tint.setRGB(1, .36, .06)
    const own = b.heat ? new T.Color(heatColors[b.heat]) : undefined
    for (let i = 0; i < n; i++) {
      const theta = 6.283 * lot(i, 0), lift = .10 + 1.25 * lot(i, 1), late = size === 'L' || size === 'M' ? .05 * lot(i, 2) : 0
      const speed = (size === 'S' ? 4 + 8 * lot(i, 3) : size === 'smash' ? 2.5 + 5 * lot(i, 3) : 6 + 21 * lot(i, 3) ** 1.4) * reach
      const c = own && i % 2 ? own : this.tint, away = Math.cos(lift) * speed, high = .35 + .5 * lot(i, 6)
      this.sparks.add(b.x, b.y + high, b.z, b.start + late, Math.cos(theta) * away, 0, Math.sin(theta) * away, (size === 'S' ? .35 : .55) + (size === 'S' ? .4 : 1.1) * lot(i, 4),
        (size === 'S' ? .005 : .007) + .010 * lot(i, 5) ** 2, Math.sin(lift) * speed, high, 6.283 * lot(i, 7), c.r, c.g, c.b, .55 + .45 * lot(i, 8))
    }
  }

  end(eye: T.Vector3 | undefined, warm = false) {
    this.balls.end(eye, warm)
    this.sparks.flush(warm)
  }
  get live() { return this.balls.shown || this.sparks.mesh.visible }
  reset() {
    this.rung.clear()
    this.ends.clear()
    this.balls.clear()
    this.sparks.reset()
  }
}
