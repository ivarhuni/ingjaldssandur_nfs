import * as T from 'three'
import type { Catcher } from './earth-fall'
import { Flotsam } from './earth-flotsam'
import { EarthGround } from './earth-ground'
import { EarthSite, sitePlan } from './earth-site'
import { Jet } from './earth-jet'
import { Drops, EarthWater } from './earth-water'
import type { FieldContext } from './field'
import type { MissionKit } from './mission-kit'
import { Rocks } from './rock-body'
import { brookAt, layRoad, pond, trench, trenchFloor, type Stage } from './roadworks-lay'
import { pipeRound } from './roadworks-props'
import { roadAcross, slideMiddle, slideSite } from './roadworks-slide'
import { Smoke } from './roadworks-smoke'
import { roadSpot, type Spot } from './roadworks-haul'
import type { Sight } from './calm-lens'
import type { WorksHit, WorksState } from './roadworks-sound'

// The place where Road 624 is made anew, for everybody who works there: the
// earth, the rocks, the brook, the tip further down the road, and a hand for
// sound.

export interface Work {
  /** 0 to 1: how much of its own time the machine has. */ readonly pace: number
  /** Left -1, right 1. */ readonly steer: number
  /** The same for what the second seat does. Alone, the game does that part. */ readonly mate: number
  readonly pair: boolean
  /** The lens stands where the step wants it. */ readonly there: boolean
}
/** One step of the work, with one machine. */
export interface Step {
  readonly root: T.Object3D
  readonly cab: import('./roadworks-machines-parts').Cab
  /** Where one looks from. A new one is a slow move of the lens. */
  readonly sight: Sight
  readonly done: boolean
  /** There is something to do now, for the first and for the second seat. */
  readonly wanted: boolean; readonly helps: boolean
  /** Both work at once. Without it the machine is the second one's while they help. */
  readonly together?: boolean
  /** 0 to 1, for the engine. */
  readonly power: number
  readonly speed: number
  readonly sound: Partial<WorksState>
  begin(): void
  update(dt: number, work: Work): void
}

/** The tip: a flat piece of the verge on the valley side. */
export const tipAt = { station: 5038.8, lateral: -7.4, long: 15, wide: 9.5 } as const
export const turnBy = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))

export class Works {
  readonly site: EarthSite
  readonly rocks: Rocks
  readonly water: EarthWater
  readonly drops: Drops
  /** The rope of water out of the pipe, and the white mist where it comes down. */
  readonly jet = new Jet(); readonly mist = new Smoke(true, 130)
  /** What the brook brings along when it breaks through. */
  readonly peat: Flotsam
  /** How high the water has stood in the pipe, metres above its middle; its steel is wet up to there. */
  soaked = -1
  readonly mouth = new T.Vector3()
  private readonly under = (x: number, z: number) => Math.max(this.site.height(x, z), this.water.level(x, z))
  /** The way the road runs here. */
  readonly along: number
  stage: Stage = 0
  /** Where the lorry is emptied, eighty metres back along the road. */
  readonly tip: EarthSite
  private readonly spring
  private readonly inlet = new T.Vector3(); private readonly outlet = new T.Vector3()
  private readonly tmp = new T.Vector3()
  time = 0

  constructor(readonly ctx: FieldContext, readonly kit: MissionKit) {
    const site = this.site = new EarthSite(ctx, sitePlan(ctx.track, slideSite)), f = site.field, { plan } = f
    this.along = Math.atan2(plan.fx, -plan.fz)
    this.rocks = new Rocks(site, ctx.root)
    this.water = site.water = new EarthWater(f, { u: 14, v: 1.2, long: 20, wide: 29, hill: true })
    site.root.add(this.water.root)
    this.drops = new Drops((x, z) => site.height(x, z), this.water, 1500)
    this.peat = new Flotsam(this.water, (x, z) => site.height(x, z))
    // Where a drop comes down it is wet.
    this.drops.landed = (x, _y, z) => { const k = f.index(x, z); if (k >= 0 && f.state[4 * k + 1] && f.wet[k] < .9) { f.wet[k] = Math.min(.95, f.wet[k] + .22); f.touch(k % f.nx, k / f.nx | 0, false) } }
    site.root.add(this.drops.mesh, this.jet.mesh, this.mist.mesh, this.peat.mesh)
    this.spring = { x: f.worldX(slideMiddle + .3, 27.5), z: f.worldZ(slideMiddle + .3, 27.5), rate: 0 }
    this.water.springs.push(this.spring)
    const low = f.old(f.worldX(slideMiddle, roadAcross), f.worldZ(slideMiddle, roadAcross))
    this.water.pipes.push({ from: this.inlet.set(f.worldX(trench.u, 21.5), low + trenchFloor(18.6), f.worldZ(trench.u, 21.5)), to: this.outlet.set(f.worldX(trench.u, 8.6), low + trenchFloor(8.9) + .36, f.worldZ(trench.u, 8.6)), wide: .8, open: false, flow: 0 })
    this.mouth.set(f.worldX(trench.u, 8.9), low + trenchFloor(8.9) + .45, f.worldZ(trench.u, 8.9))
    this.rocks.knocked = (_x, _y, _z, volume, speed) => { if (volume * speed > .3) this.thud(clamp(volume * speed * .5, .15, .8)) }
    const heavy = (_x: number, _z: number, volume: number, speed: number, stone: number) => { this.pour = Math.min(1, this.pour + volume * speed * 1.4); if (stone > .5 && volume * speed > .05) this.thud(.25) }
    site.thud = heavy
    const at = roadSpot(ctx.track, tipAt.station, tipAt.lateral)
    this.tip = new EarthSite(ctx, sitePlan(ctx.track, tipAt), { small: true })
    this.tip.thud = heavy
    this.rocks.floor(at.x, site.height(at.x, at.z), at.z)
  }
  /** 0 to 1: how much earth comes down now, for the sound of it. */
  pour = 0
  private quiet = 0
  private thud(level: number) { if (this.quiet > 0) return; this.quiet = .22 + Math.random() * .2; this.hit('thunk', level) }
  hit(kind: WorksHit, level = 1) { this.ctx.works?.()?.hit(kind, level) }
  at(u: number, v: number, into = new T.Vector3(), up = 0) { const f = this.site.field, x = f.worldX(u, v), z = f.worldZ(u, v); return into.set(x, this.site.height(x, z) + up, z) }
  /** A place on the road for whatever drives: straight as the site is laid out, and with the bend of the road beyond both its ends. */
  on(u: number, v: number, into: Spot) {
    const { field: f } = this.site, k = clamp(u < 0 ? -u / 8 : (u - 40) / 10), x = f.worldX(u, v), z = f.worldZ(u, v)
    into.x = x; into.z = z; into.heading = this.along
    if (k > 0) {
      const p = roadSpot(this.ctx.track, slideSite.station - slideMiddle + u, v - roadAcross), t = k * k * (3 - 2 * k)
      into.x += (p.x - x) * t; into.z += (p.z - z) * t; into.heading += turnBy(p.heading - this.along) * t
    }
    return into
  }
  along_(p: { x: number, z: number }) { return this.site.field.along(p.x, p.z) }
  across_(p: { x: number, z: number }) { return this.site.field.across(p.x, p.z) }
  /** Every catcher gone but these. */
  catch(...list: Catcher[]) { this.site.fall.catchers.length = 0; this.site.fall.catchers.push(...list) }

  /** piped: the brook runs through the pipe already. all: the stones on the tip go too. */
  lay(stage: Stage, piped = stage > 2, all = true) {
    this.stage = stage
    const { water, site, rocks } = this
    if (all) { rocks.clear(); this.tip.clear() } else for (const p of [...rocks.pieces]) if (site.field.index(p.at.x, p.at.z) >= 0) rocks.away(p)
    site.fall.calm()
    site.fall.catchers.length = 0
    layRoad(site.field, stage)
    water.drain()
    water.foam(0, 0, 1, 0)
    this.peat.clear()
    this.soaked = piped ? .02 - pipeRound * .5 : -1
    water.scour = 0
    water.pipes[0].open = piped
    // While the pond is full and has no way out nothing comes to it.
    this.spring.rate = !stage ? .004 : piped ? .15 : 0
    water.murk = stage === 0 ? .7 : .22
    if (stage >= 1) {
      // The pond is there already: filled well under its bank, or to where the pipe takes it.
      const f = site.field, low = f.old(f.worldX(slideMiddle, roadAcross), f.worldZ(slideMiddle, roadAcross)), level = low + (stage < 3 ? -.34 : -.62), side = water.cell
      water.fill(level, 15, 33, 18.6, 30.2)
      // And below the road the brook has been running since the pipe was opened.
      water.pipes[0].rate = undefined; water.clear(0, 0, 0); this.clear = 1
      if (piped) for (let v = 8.8; v > 1.3; v -= side) for (let s = -.8; s <= .8; s += side) water.pour(f.worldX(brookAt(v) + s, v), f.worldZ(brookAt(v) + s, v), .075 * (1 - s * s) * side * side)
    }
  }
  /** The brook has its way through the pipe, so many seconds ago: first a wet tongue, then a trickle, then all of it, brown; and then it runs clear, from the mouth outwards. */
  open(t: number) {
    const { water, spring, outlet } = this, [pipe] = water.pipes
    pipe.open = true
    spring.rate = .15
    pipe.rate = t < 1 ? .008 : t < 2.5 ? .008 + .15 * ((t - 1) / 1.5) ** 2 : t < 5 ? Math.min(.85, .158 + (t - 2.5) * 1.1) : Math.max(.15, .85 - (t - 5) * .3)
    if (t < 5) { water.murk = .95; this.clear = 0 } else { this.clear = Math.min(1, (t - 5) / 3); water.clear(outlet.x, outlet.z, .6 + 9 * this.clear) }
    if (t > 8) { water.murk = Math.min(water.murk, .22); water.clear(0, 0, 0) }
  }
  /** 0 to 1: how far the water at the mouth of the pipe has cleared. */
  clear = 1

  update(dt: number) {
    this.time += dt
    this.quiet = Math.max(0, this.quiet - dt)
    this.pour *= Math.exp(-dt * 7)
    const { site, water, drops, outlet } = this, { flow } = water.pipes[0]
    // What was stirred up runs off, and the brook is clear again.
    if (this.stage && water.murk > .22 && !(this.clear < 1)) water.murk = Math.max(.22, water.murk - dt * .07)
    this.rocks.update(dt)
    if (dt > 0 && flow > .002) {
      // What went in comes out in one rope, and a few drops beside it.
      const f = site.field.plan, { mouth, jet, mist, tmp } = this, full = clamp(.9 * flow ** .55, .05, .80), speed = .9 + 1.9 * Math.min(1, flow * 1.4), wide = pipeRound - .04, mud = clamp(water.murk * 1.3 - .25) * (1 - this.clear)
      tmp.copy(mouth); tmp.y += wide * (full - 1)
      jet.set(mouth, f.fz * speed, 0, -f.fx * speed, wide, wide * (.75 + .35 * full), full, jet.lands(tmp, f.fz * speed, 0, -f.fx * speed, this.under), mud, 0, 4)
      this.soaked = Math.max(this.soaked, wide * (2 * full - 1) + .05)
      // Its upper side comes down a little farther out than its lower one.
      const out = .22 * full * speed
      water.foam(jet.end.x + f.fz * out, jet.end.z - f.fx * out, .36 + .50 * full, clamp(flow * 2.2), f.fz, -f.fx)
      // The first of it tears peat from the pond.
      if (this.clear < .35 && flow > .06) this.peat.bring(dt, 9 * clamp(flow * 2), mouth, mouth.y + wide * (2 * full - 1), wide * Math.sqrt(Math.max(.04, 1 - (2 * full - 1) ** 2)), f.fz * speed, -f.fx * speed)
      const { end } = jet, loud = Math.min(1, flow * 2.5), broad = .25 + .5 * full
      drops.tint.value.setRGB(.80 - .46 * mud, .86 - .62 * mud, .88 - .73 * mud)
      for (let i = 0; i < 10; i++) { const a = Math.random() * 6.283, r = broad * Math.sqrt(Math.random()); water.pour(end.x + Math.cos(a) * r, end.z + Math.sin(a) * r, flow * dt / 10) }
      for (let k = dt * 90 * loud; k > Math.random(); k--) {
        const side = (Math.random() - .5) * 1.7 * wide * Math.sqrt(full), s = speed * (.85 + .4 * Math.random())
        drops.throw(mouth.x + f.fx * side, tmp.y + (Math.random() - .3) * wide * full, mouth.z + f.fz * side, f.fz * s + (Math.random() - .5) * .4, .5 * Math.random(), -f.fx * s + (Math.random() - .5) * .4, .0025 + .0055 * Math.random() ** 3)
      }
      // Where it comes down it boils a little.
      for (let k = dt * 110 * loud; k > Math.random(); k--) { const a = Math.random() * 6.283, r = Math.random(); drops.throw(end.x + Math.cos(a) * r * broad, end.y + .05, end.z + Math.sin(a) * r * broad, Math.cos(a) * (.3 + .9 * r) + f.fz * speed * .25, .6 + 1.1 * Math.random(), Math.sin(a) * (.3 + .9 * r) - f.fx * speed * .25, .0025 + .0055 * Math.random() ** 3) }
      for (let k = dt * 5; k > Math.random(); k--) mist.add(end.x + (Math.random() - .5) * .9, end.y + .1, end.z + (Math.random() - .5) * .9, f.fz * speed * .2 + (Math.random() - .5) * .7, .5 + .9 * Math.random(), -f.fx * speed * .2 + (Math.random() - .5) * .7, .16 + .16 * Math.random(), .10 - .07 * mud)
    }
    else this.jet.off()
    this.jet.update(dt); this.mist.update(dt); this.peat.update(dt)
    drops.update(dt)
    site.update(dt)
    this.tip.update(dt)
  }
  above(root: T.Object3D) { EarthGround.above(root) }
  /** How much runs through the pipe now, for the sound of it. */
  get flow() { return this.water.pipes[0].flow }
  readonly bank = { u: pond.u, v: pond.bank }
}
