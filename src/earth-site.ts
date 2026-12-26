import * as T from 'three'
import { AirField } from './air-field'
import { EarthFall } from './earth-fall'
import { EarthField, tileCells, type EarthPlan, type Layers } from './earth-field'
import { EarthGround } from './earth-ground'
import type { EarthWater } from './earth-water'
import { earthColour } from './earth-look'
import type { FieldContext } from './field'
import { activeGraphics } from './graphics'
import { Grain } from './grains'
import { groundUnder } from './ground-map'
import type { Track } from './types'

// A place where earth is worked, all of it in one hand: the field, its picture,
// what falls, the dust it raises, and the grass that has to go. Make one, dig in
// `field`, let clods fall through `fall`, and call update() once a frame after the
// machines have moved.

export interface SitePlan { /** Metres along the road and to its right: the middle of the site. */ station: number, lateral?: number, long: number, wide: number, cell?: number, deep?: number, /** Where soil, clay and rock begin below the turf. */ layers?: Layers, /** So much steeper its cut stands. */ stands?: number }
/** A small place beside a large one: no air of its own, and fewer clods. */
export interface SiteWish { small?: boolean }
export type SiteContext = Pick<FieldContext, 'root' | 'track'> & Pick<Partial<FieldContext>, 'dugUp'>

/** The plan of a site laid along the road. */
export function sitePlan(track: Track, { station, lateral = 0, long, wide, cell = .1, deep, layers, stands }: SitePlan): EarthPlan {
  const { position, forward, right } = track.at(station), under = groundUnder(track), n = Math.hypot(forward.x, forward.z), fx = forward.x / n, fz = forward.z / n
  const mx = position.x + right.x * lateral, mz = position.z + right.z * lateral
  // Which gravel lies on top: the road's own width, asked of a few places along it.
  const spine = Array.from({ length: 24 }, (_, i) => track.at(station - long / 2 + long * i / 23).position)
  return { long, wide, cell, deep, layers, stands, fx, fz, x: mx - fx * long / 2 + fz * wide / 2, z: mz - fz * long / 2 - fx * wide / 2, ground: under,
    road: (x, z) => {
      let best = 1e9
      for (let i = 1; i < spine.length; i++) {
        const a = spine[i - 1], b = spine[i], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
        best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t))
      }
      return T.MathUtils.clamp((track.width / 2 + .5 - best) / .8, 0, 1)
    } }
}

export class EarthSite {
  readonly root = new T.Group()
  readonly field: EarthField
  readonly ground: EarthGround
  readonly fall: EarthFall
  readonly air?: AirField
  /** Water on it, once somebody has put it there. */
  water?: EarthWater
  private readonly bald: T.InstancedMesh
  private baldFor = -1
  private wait = 0
  private seconds = 0
  /** What was raised since the last frame. The air takes it all at once, at the start of its own. */
  private readonly raised = new Float32Array(96 * 8)
  private clouds = 0
  private readonly tint = new T.Color()
  /** Heavy earth came down: litres and metres a second, for sound. */
  thud?: (x: number, z: number, volume: number, speed: number, stone: number) => void

  constructor(private readonly ctx: SiteContext, plan: EarthPlan, { small = false }: SiteWish = {}) {
    this.root.name = 'Earth site'
    const field = this.field = new EarthField(plan)
    this.ground = new EarthGround(field)
    this.fall = new EarthFall(field, activeGraphics().particles === 'low' ? 700 : small ? 1200 : 2400)
    this.root.add(this.ground.root, this.fall.mesh, this.fall.lying)
    const { shader, particles } = activeGraphics()
    if (!small && shader === 'high' && particles === 'high') {
      this.air = new AirField(ctx.track, 'dust', 0xb09c80)
      this.root.add(this.air.root)
      EarthGround.above(this.air.root)
    }
    this.fall.landed = (x, y, z, volume, speed, stone) => {
      const push = volume * speed
      if (push > .004) this.dust(x, z, .30 + volume * 9, Math.min(.12, push * 1.5), .5 + speed * .12)
      void y
      this.thud?.(x, z, volume, speed, stone)
    }
    // A square of nothing over every eighty centimetres of dug ground, for the grass to see.
    const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    flat.boundingBox = null
    this.bald = new T.InstancedMesh(flat, new T.MeshBasicMaterial(), field.seen.length * 4)
    this.bald.name = 'Earth | where nothing grows'
    this.bald.count = 0
    ctx.root.add(this.root)
    ctx.dugUp?.(this.bald)
    // It never hangs in the scene, so its shape goes with the ground. The meadow draws copies of it and gives those back.
    ;(this.ground.mesh.material as T.Material).addEventListener('dispose', () => flat.dispose())
    EarthGround.above(this.fall.mesh); EarthGround.above(this.fall.lying)
  }
  height(x: number, z: number) { return this.field.height(x, z) }

  /** Dust over a place. amount .02 is a breath, .3 a wall. */
  dust(x: number, z: number, radius: number, amount: number, height: number, vx = 0, vz = 0, rise = .8) {
    if (!this.air || !(amount > .004) || this.clouds === 96) return
    const { raised } = this, o = this.clouds++ * 8
    raised[o] = x; raised[o + 1] = z; raised[o + 2] = radius; raised[o + 3] = vx; raised[o + 4] = vz; raised[o + 5] = rise; raised[o + 6] = amount; raised[o + 7] = height
  }
  /** Little stones and crumbs that fly from a hit; the graphics card moves them. */
  grit(x: number, y: number, z: number, count: number, speed: number, up: number, mix: ArrayLike<number>, wet = .3, size = .018) {
    const { air, tint } = this
    if (!air) { this.fall.burst(x, y, z, Math.min(8, count >> 2), speed, up, mix, wet, size * 2); return }
    earthColour(mix, wet, tint)
    const hex = tint.getHex()
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.28, s = speed * Math.sqrt(Math.random())
      air.grains.add(Math.random() < mix[3] + mix[0] ? Grain.Pebble : Grain.Clod, x, y, z, air.seconds, Math.cos(a) * s, up * (.3 + .7 * Math.random()), Math.sin(a) * s, size * (.4 + .9 * Math.random() ** 2), 5 + 6 * Math.random(), hex, Math.random(), this.field.height(x, z))
    }
  }

  /** Once a frame, after everything that digs, pours, pushes and presses. */
  update(dt: number) {
    const { field, fall, air } = this
    if (dt > 0) {
      fall.update(dt)
      field.settle(field.hurry > 0 ? (field.hurry--, 5) : 2)
      field.weather(dt)
    }
    this.water?.step(dt)
    this.ground.sync()
    if (air) {
      air.grains.flush(); air.begin(this.seconds += dt)
      const { raised: r } = this
      for (let o = 0; o < this.clouds * 8; o += 8) air.puff(r[o], r[o + 1], r[o + 2], r[o + 3], r[o + 4], r[o + 5], .35, r[o + 6], r[o + 7], 0)
      this.clouds = 0
    }
    // The grass is asked again now and then, not for every bucket.
    this.wait -= dt
    if (this.baldFor !== field.seenCount && this.wait <= 0) { this.wait = .8; this.clearGrass() }
  }
  /** As it was before anybody worked here. */
  clear() { this.fall.calm(); this.field.reset(); this.clearGrass() }
  /** The grass is asked again: everything was laid out anew at once. */
  mow() { this.clearGrass() }
  private clearGrass() {
    const { field, bald } = this, { nx, nz, cell, state } = field, step = tileCells / 2, m = new T.Matrix4(), q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.atan2(field.plan.fz, field.plan.fx)), s = new T.Vector3(step * cell * 1.04, 1, step * cell * 1.04), p = new T.Vector3()
    this.baldFor = field.seenCount
    let n = 0
    for (let j = 0; j + step < nz; j += step) for (let i = 0; i + step < nx; i += step) {
      let any = 0
      for (let b = 1; b < step; b += 3) for (let a = 1; a < step; a += 3) if (state[4 * ((j + b) * nx + i + a) + 1] === 255) any++
      if (any < 3 || n >= bald.instanceMatrix.count) continue
      const u = (i + step / 2) * cell, v = (j + step / 2) * cell, k = (j + step / 2) * nx + i + step / 2
      bald.setMatrixAt(n++, m.compose(p.set(field.worldX(u, v), field.natural[k], field.worldZ(u, v)), q, s))
    }
    bald.count = n
    bald.instanceMatrix.needsUpdate = true
    if (n) this.ctx.dugUp?.(bald)
  }
}
