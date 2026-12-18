// The Saga's breakables (decision X1 and X6 to X8): one arena Breakables
// per mission, fed one touch per fixed tick from the story vehicle. The
// arena's rule is kept (any touch over 1 m/s breaks what it meets) and the
// Saga adds its floor and ceiling: a bump clears the whole depth slice it
// meets, so a three-deep site always falls in three bumps from any angle,
// and a square hit, closing at oneHitSpeed or more on the face it meets,
// bursts the site at once. Every break costs the vehicle speed, but a
// guided vehicle never drops below guidedFloor, and a guided vehicle that
// leans on a site for shoveSeconds shoves through it. A vehicle too slow
// to break is pushed out of the standing units it met, never further than
// it moved that tick. The Saga never calls step: nothing is restocked, and
// a replay builds a fresh StoryBreakables. Pure: no three.js, no DOM and no
// wall clock, so the same drive gives the same break log at any frame rate.
//
// Two entries, one clock. touch is the per-tick entry: a story body that
// steps on its own fixed clock (RoamDrive, StoryChassis) calls it once
// after every fixed step, through the per-step feed. advance is only for a
// body this adapter steps itself, inside move. A caller that touches once
// per rendered frame gets a break log that differs by frame rate, so no
// mission may ship on a per-frame touch.
import { Breakables, touchReach, type Mover } from './arena-breakables'
import type { UnitPlan } from './arena-town-plan'
import { lintStoryPlan, planStride, storySiteExtent, storyTownPlan, type StoryBreakPlan } from './story-break-plan'

/** The fixed clock every Saga breakable runs on. */
export const storyRate = 120
/** X6, the ceiling: a square hit closing at this speed or more bursts a whole site. */
export const oneHitSpeed = 9.6
/** X6: a guided vehicle never drops below this speed inside a site. */
export const guidedFloor = 2.2
/** A hit is square when its sideways share is at most tan(30°) of the closing speed. */
export const squareShare = Math.tan(Math.PI / 6)
/** Share of speed a vehicle keeps after a bump: the nose dips and it shoves on. */
export const bumpKeep = .45
/** Share of speed a vehicle keeps through a one-hit burst. */
export const burstKeep = .8
/** Seconds a guided vehicle leans on a standing site before it shoves through: a bump. */
export const shoveSeconds = .3
/** Seconds without contact that end a lean. */
const leanGap = .1
/** Seconds for the impact envelope to fall from 1 to 0. */
export const impactFade = .35
/** Longest frame the clock catches up on; a longer stall is cut, never replayed. */
export const maxCatchUp = .25

/**
 * The vehicle as the breakables see it, in world metres: a circle with a
 * velocity. The adapter may change its velocity and position. Not the
 * story body itself; the per-step feed copies the body in and back out.
 */
export type BreakMover = { x: number, z: number, vx: number, vz: number, radius: number, guided: boolean }
export type StoryHitKind = 'bump' | 'burst' | 'wobble'
/** One contact the presentation turns into juice: debris, an impact event and a pulse. */
export type StoryHit = {
  seq: number, tick: number, kind: StoryHitKind, site: number, units: readonly number[],
  /** Where the vehicle was and the way it went, in world metres. */
  x: number, z: number, dx: number, dz: number,
  /** Speed before and after the hit. */
  speed: number, kept: number,
}

const keepHits = 512
const noHits: readonly StoryHit[] = Object.freeze([])
/** A site's local frame, worked out once. */
type Frame = { x: number, z: number, cos: number, sin: number, hx: number, hz: number, offset: number }

export class StoryBreakables {
  readonly town: Breakables
  /** Ticks run since the mission started. */
  tick = 0
  /** 0..1, set by every hit and fading over impactFade: feed it to the pad's impact pulse. */
  impact = 0
  private readonly hitList: StoryHit[] = []
  private nextSeq = 1
  private carry = 0
  private readonly breaks: string[] = []
  private readonly frames: Frame[]
  /** Ticks each site has been leaned on, and the tick it was last leaned on. */
  private readonly lean: Int32Array
  private readonly leanAt: Int32Array
  private readonly mover: Mover = { slot: 0, x: 0, z: 0, vx: 0, vz: 0, radius: 0 }

  constructor(readonly plan: StoryBreakPlan) {
    const problems = lintStoryPlan(plan)
    if (problems.length) throw new Error(plan.mission + ': ' + problems.join('; '))
    this.town = new Breakables(storyTownPlan(plan), storyRate)
    this.frames = plan.sites.map((s, i) => {
      const e = storySiteExtent(s)
      return { x: s.x, z: s.z, cos: Math.cos(s.yaw), sin: Math.sin(s.yaw), hx: e.hx, hz: e.hz, offset: i * planStride }
    })
    this.lean = new Int32Array(plan.sites.length)
    this.leanAt = new Int32Array(plan.sites.length).fill(-1e9)
  }

  /** Every break so far as one line per hit, for the determinism checks. */
  get log() { return this.breaks.join(' ') }
  get standingCount() { return this.town.standingCount }
  /** Index of a site by its plan id, or -1. */
  site(id: string) { return this.plan.sites.findIndex(s => s.id === id) }
  /** True once every unit of a site is down. */
  cleared(site: number) { return this.town.siteState(site) !== 'standing' }
  /** Standing units of a site. */
  standing(site: number) { return this.town.members[site].filter(i => this.town.standing(i)).length }
  /** A unit's box in its site's local frame (the plan stride removed). */
  localUnit(unit: number): UnitPlan {
    const u = this.town.units[unit]
    return { ...u, x: u.x - u.site * planStride }
  }

  /** Hits with seq >= from, oldest first. The newest keepHits are kept. */
  hits(from = 1) { return this.hitList.filter(h => h.seq >= from) }
  get head() { return this.nextSeq }

  /**
   * For a body this adapter steps itself: runs the fixed ticks a frame of
   * dt seconds owes. Each tick first calls move(1 / storyRate), which
   * integrates the vehicle, then touches. Returns the ticks run. A body on
   * its own fixed clock calls touch after each of its steps instead.
   */
  advance(dt: number, vehicle: BreakMover, move: (h: number) => void) {
    if (!(dt > 0)) return 0
    this.carry += Math.min(dt, maxCatchUp) * storyRate
    const ticks = Math.floor(this.carry + 1e-6)
    this.carry = Math.max(0, this.carry - ticks)
    for (let k = 0; k < ticks; k++) {
      move(1 / storyRate)
      this.touch(vehicle)
    }
    return ticks
  }

  /**
   * One fixed tick of contact, called once after every fixed step of the
   * vehicle. Returns the hits it made; allocates nothing when it made none.
   */
  touch(vehicle: BreakMover): readonly StoryHit[] {
    const tick = ++this.tick
    this.impact = Math.max(0, this.impact - 1 / (impactFade * storyRate))
    let made = noHits
    const { town, frames } = this
    const r = vehicle.radius
    for (let i = 0; i < frames.length; i++) {
      if (town.siteState(i) !== 'standing') continue
      const f = frames[i], dx = vehicle.x - f.x, dz = vehicle.z - f.z
      const lx = dx * f.cos - dz * f.sin, lz = dx * f.sin + dz * f.cos
      if (Math.abs(lx) > f.hx + r || Math.abs(lz) > f.hz + r) continue
      const m = this.mover
      m.x = f.offset + lx; m.z = lz; m.radius = r
      m.vx = vehicle.vx * f.cos - vehicle.vz * f.sin; m.vz = vehicle.vx * f.sin + vehicle.vz * f.cos
      if (!this.meets(i, m)) continue
      const hit = this.contact(tick, i, vehicle, m)
      if (!hit) continue
      if (made === noHits) made = []
      ;(made as StoryHit[]).push(hit)
    }
    if (this.hitList.length > keepHits * 2) this.hitList.splice(0, this.hitList.length - keepHits)
    return made
  }

  /** Does the mover overlap a standing unit of site i within reach? */
  private meets(i: number, m: Mover) {
    const { town } = this, members = town.members[i]
    for (let k = 0; k < members.length; k++) {
      const u = members[k]
      if (town.standing(u) && town.units[u].y < touchReach && overlaps(town.units[u], m)) return true
    }
    return false
  }

  private contact(tick: number, i: number, vehicle: BreakMover, m: Mover): StoryHit | undefined {
    const { town } = this, f = this.frames[i], site = this.plan.sites[i]
    const head = town.events.head
    let kind: StoryHitKind | undefined
    if (this.square(f, m)) {
      town.blast(tick, f.offset, 0, Math.hypot(f.hx, f.hz) + 1, 0)
      kind = 'burst'
    } else if (town.touch(tick, m) > 0) {
      this.slice(tick, i, head)
      kind = 'bump'
    } else {
      if (town.events.since(head).some(ev => ev.kind === 'wobble')) kind = 'wobble'
      // Too slow to break: the units stand and the vehicle leans on them.
      const press = this.pushOut(i, m, 0)
      const pressing = press.x !== 0 || press.z !== 0
      if (vehicle.guided && pressing) {
        this.lean[i] = tick - this.leanAt[i] <= leanGap * storyRate ? this.lean[i] + 1 : 1
        this.leanAt[i] = tick
      }
      if (vehicle.guided && pressing && this.lean[i] >= shoveSeconds * storyRate) {
        // The shove: a guided vehicle that leans long enough bumps through
        // at the floor speed, the way it pressed.
        this.lean[i] = 0
        const n = Math.hypot(press.x, press.z)
        const vx = m.vx, vz = m.vz
        m.vx = press.x / n * guidedFloor; m.vz = press.z / n * guidedFloor
        if (town.touch(tick, m) > 0) {
          this.slice(tick, i, head)
          kind = 'bump'
        } else { m.vx = vx; m.vz = vz; this.pushOut(i, m, Math.hypot(vx, vz) / storyRate) }
      } else this.pushOut(i, m, Math.hypot(m.vx, m.vz) / storyRate)
      this.write(vehicle, f, m)
    }
    if (!kind) return
    const units = town.events.since(head).flatMap(ev => ev.kind === 'break' ? [ev.unit] : [])
    const worldSpeed = Math.hypot(vehicle.vx, vehicle.vz)
    let kept = worldSpeed
    if (kind !== 'wobble') {
      kept = worldSpeed * (kind === 'burst' ? burstKeep : bumpKeep)
      if (vehicle.guided) kept = Math.max(kept, guidedFloor)
      const scale = worldSpeed > 1e-9 ? kept / worldSpeed : 0
      vehicle.vx *= scale; vehicle.vz *= scale
      this.impact = kind === 'burst' ? 1 : Math.max(this.impact, Math.min(.85, .3 + Math.max(0, worldSpeed - kept) / 8))
      this.breaks.push(tick + ':' + site.id + ':' + kind + ':' + units.join('.'))
    }
    const dx = kept > 1e-9 ? vehicle.vx / kept : 0, dz = kept > 1e-9 ? vehicle.vz / kept : 0
    const hit: StoryHit = { seq: this.nextSeq++, tick, kind, site: i, units, x: vehicle.x, z: vehicle.z, dx, dz, speed: worldSpeed, kept }
    this.hitList.push(hit)
    return hit
  }

  /**
   * X6: is this a square hit at the ceiling? The face met is the one the
   * vehicle is furthest outside of or, inside a half-cleared footprint, the
   * one its velocity goes through. The closing speed along that face's
   * normal must reach oneHitSpeed with a sideways share of at most
   * squareShare.
   */
  private square(f: Frame, m: Mover) {
    const ox = Math.abs(m.x - f.offset) - f.hx, oz = Math.abs(m.z) - f.hz
    const outside = ox > 0 || oz > 0
    const acrossFace = outside ? ox > oz : Math.abs(m.vx) > Math.abs(m.vz)
    // Closing speed along the normal, and the speed along the face.
    const closing = outside
      ? -(acrossFace ? m.vx * Math.sign(m.x - f.offset) : m.vz * Math.sign(m.z))
      : acrossFace ? Math.abs(m.vx) : Math.abs(m.vz)
    const sideways = Math.abs(acrossFace ? m.vz : m.vx)
    return closing >= oneHitSpeed - 1e-9 && sideways <= closing * squareShare
  }

  /** The floor: a bump takes the whole depth slice of every unit it broke. */
  private slice(tick: number, i: number, head: number) {
    const { town } = this, deep = this.plan.sites[i].deep
    const rows = new Set(town.events.since(head).flatMap(ev =>
      ev.kind === 'break' && ev.cause === 'touch' ? [town.units[ev.unit].column % deep] : []))
    for (const u of town.members[i]) {
      const unit = town.units[u]
      if (town.standing(u) && rows.has(unit.column % deep)) town.blast(tick, unit.x, unit.z, .01, 0)
    }
  }

  /**
   * Moves the mover out of the standing units it overlaps, by at most each
   * overlap and never more than cap in all (the distance it moved this
   * tick), and drops the velocity that points into them. Returns the
   * direction it was pressing in, or zero. A cap of 0 only measures.
   */
  private pushOut(i: number, m: Mover, cap: number) {
    const dry = cap <= 0
    const { town } = this, members = town.members[i]
    const ox = m.x, oz = m.z
    let px = 0, pz = 0
    for (let pass = 0; pass < (dry ? 1 : 2); pass++) for (let k = 0; k < members.length; k++) {
      const u = town.units[members[k]]
      if (!town.standing(members[k]) || u.y >= touchReach || !overlaps(u, m)) continue
      const hw = u.w / 2, hd = u.d / 2
      const cx = Math.max(u.x - hw, Math.min(m.x, u.x + hw)), cz = Math.max(u.z - hd, Math.min(m.z, u.z + hd))
      let d = Math.hypot(m.x - cx, m.z - cz), nx: number, nz: number, depth: number
      if (d > 1e-9) { nx = (m.x - cx) / d; nz = (m.z - cz) / d; depth = m.radius - d }
      else {
        // The centre is inside the unit: leave by its nearest face.
        const fx = hw - Math.abs(m.x - u.x), fz = hd - Math.abs(m.z - u.z)
        if (fx < fz) { nx = Math.sign(m.x - u.x) || 1; nz = 0; depth = m.radius + fx }
        else { nx = 0; nz = Math.sign(m.z - u.z) || 1; depth = m.radius + fz }
      }
      const vn = m.vx * nx + m.vz * nz
      if (vn < 0) {
        px -= nx; pz -= nz
        if (!dry) { m.vx -= vn * nx; m.vz -= vn * nz }
      }
      if (dry) continue
      // Never further than the vehicle moved this tick, in all.
      const left = cap - Math.hypot(m.x - ox, m.z - oz)
      const step = Math.max(0, Math.min(depth, left))
      m.x += nx * step; m.z += nz * step
    }
    return { x: px, z: pz }
  }

  /** Writes the mover back to the vehicle in world metres. */
  private write(vehicle: BreakMover, f: Frame, m: Mover) {
    const lx = m.x - f.offset, lz = m.z
    vehicle.x = f.x + lx * f.cos + lz * f.sin; vehicle.z = f.z - lx * f.sin + lz * f.cos
    vehicle.vx = m.vx * f.cos + m.vz * f.sin; vehicle.vz = -m.vx * f.sin + m.vz * f.cos
  }
}

/** The arena's touch test: does the circle meet the unit's footprint? */
function overlaps(u: UnitPlan, m: Mover) {
  const cx = Math.max(u.x - u.w / 2, Math.min(m.x, u.x + u.w / 2))
  const cz = Math.max(u.z - u.d / 2, Math.min(m.z, u.z + u.d / 2))
  return (m.x - cx) ** 2 + (m.z - cz) ** 2 < m.radius * m.radius
}
