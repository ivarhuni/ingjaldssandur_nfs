// Breakable units of the crate town: the "Gult brotnar" rule as numbers.
// A unit breaks on any touch faster than walking pace, on any blast or
// shot, and a broken base topples its tower. Broken sites refill from the
// conveyor or the plane, behind a flat outline, never under a car or in
// its stopping lane (guard G1). Every break event carries its tick, unit,
// generation, cause and credited driver (guard G2). Pure: no three.js, no
// graphics preset and no wall clock, so presentation can never move a score.
import { townPlan, townUnits, type RestockSource, type SitePlan, type TownPlan, type UnitPlan } from './arena-town-plan'

export type BreakCause = 'touch' | 'topple' | 'blast' | 'shot'
type EventBody =
  | { kind: 'break', tick: number, unit: number, site: number, generation: number, cause: BreakCause,
      driver: number, dx: number, dz: number }
  | { kind: 'wobble', tick: number, unit: number, site: number, generation: number, driver: number }
  | { kind: 'tower', tick: number, site: number, generation: number, driver: number }
  | { kind: 'outline', tick: number, site: number, generation: number, source: RestockSource }
  | { kind: 'restock', tick: number, site: number, generation: number, source: RestockSource }
export type TownEvent = EventBody & { seq: number }
export type BreakEvent = Extract<TownEvent, { kind: 'break' }>

/** A car as the town sees it: slot, centre, velocity, collision radius and height above the deck. */
export type Mover = { slot: number, x: number, z: number, vx: number, vz: number, radius: number, y?: number }

/** Any touch faster than this breaks a unit; a slower one only wobbles it. */
export const breakSpeed = 1
/** Units whose base is less than this above a car's own height are within its reach. */
export const touchReach = 1.2
/** A restock shows its flat outline this long before the units appear (G1). */
export const outlineSeconds = 1.5
/** A slow touch wobbles a unit at most once per this many seconds. */
export const wobbleSeconds = .45
/** Margin around a site footprint that a car must clear before a restock. */
export const restockClearance = .6
/** One conveyor parcel stack at a time, this far apart. */
export const conveyorGap = 0.8
/** The plane passes this often and drops at most planeLoad sites per pass. */
export const planeEvery = 2
export const planeLoad = 24

/** Reaction plus braking distance at a given speed, in metres (G1 stopping lane). */
export function stoppingDistance(speed: number) {
  return .3 * speed + speed * speed / (2 * 24)
}

/**
 * Seconds a fully broken site rests before it may be restocked. The town
 * refills faster the emptier it gets, so standing units never run out (A6).
 */
export function restockDelay(standing: number) {
  return standing > 200 ? 6 : standing > 150 ? 3 : standing > 110 ? 1.5 : .5
}

/** Fixed-size event ring with monotonic sequence numbers. */
export class EventRing {
  private readonly slots: (TownEvent | undefined)[]
  private next = 1
  constructor(readonly capacity = 1024) { this.slots = Array(capacity) }
  /** Sequence number the next event will receive. */
  get head() { return this.next }
  push(event: EventBody): TownEvent {
    const e = { ...event, seq: this.next++ } as TownEvent
    this.slots[e.seq % this.capacity] = e
    return e
  }
  /** Events with seq >= from, oldest first; overwritten ones are skipped. */
  since(from: number): TownEvent[] {
    const out: TownEvent[] = []
    for (let seq = Math.max(from, this.next - this.capacity, 1); seq < this.next; seq++) {
      const e = this.slots[seq % this.capacity]
      if (e && e.seq === seq) out.push(e)
    }
    return out
  }
}

/** Scores each (unit, generation) at most once, whoever reports it. */
export class BreakLedger {
  private readonly scored: Int32Array
  constructor(units: number) { this.scored = new Int32Array(units).fill(-1) }
  claim(event: { unit: number, generation: number }) {
    if (event.unit < 0 || event.unit >= this.scored.length) return false
    if (this.scored[event.unit] >= event.generation) return false
    this.scored[event.unit] = event.generation
    return true
  }
}

type SiteState = 'standing' | 'down' | 'outline'

export class Breakables {
  readonly units: readonly UnitPlan[]
  readonly sites: readonly SitePlan[]
  readonly events: EventRing
  /** Units of each site in plan order (bottom level first). */
  readonly members: readonly (readonly number[])[]
  private readonly extents: readonly { readonly hx: number, readonly hz: number }[]
  private readonly alive: Uint8Array
  private readonly generations: Uint16Array
  private readonly wobbleAt: Int32Array
  /** Index of the unit directly underneath, or -1 on the deck. */
  private readonly below: Int32Array
  private readonly state: SiteState[]
  private readonly since: Int32Array
  private standingUnits: number
  private conveyorFree = 0
  private nextFlight: number
  private readonly rate: number
  constructor(plan: TownPlan = townPlan, rate = 120, capacity = 1024) {
    this.rate = rate
    this.units = townUnits(plan)
    this.sites = plan.sites
    this.events = new EventRing(capacity)
    const n = this.units.length
    this.alive = new Uint8Array(n).fill(1)
    this.generations = new Uint16Array(n)
    this.wobbleAt = new Int32Array(n).fill(-1e9)
    this.below = new Int32Array(n).fill(-1)
    const members: number[][] = plan.sites.map(() => [])
    this.units.forEach((u, i) => {
      const own = members[u.site]
      if (u.level > 0) this.below[i] = own.find(j => this.units[j].level === u.level - 1 && this.units[j].column === u.column) ?? -1
      own.push(i)
    })
    this.members = members
    this.extents = plan.sites.map((s, site) => {
      let hx = 0, hz = 0
      for (const i of members[site]) {
        const u = this.units[i]
        hx = Math.max(hx, Math.abs(u.x - s.x) + u.w / 2)
        hz = Math.max(hz, Math.abs(u.z - s.z) + u.d / 2)
      }
      return { hx, hz }
    })
    this.state = plan.sites.map(() => 'standing' as SiteState)
    this.since = new Int32Array(plan.sites.length)
    this.standingUnits = n
    this.nextFlight = Math.round(planeEvery * rate)
  }

  get standingCount() { return this.standingUnits }
  standing(unit: number) { return this.alive[unit] === 1 }
  generation(unit: number) { return this.generations[unit] }
  siteState(site: number) { return this.state[site] }

  /**
   * A car overlapping a unit within reach. Faster than breakSpeed breaks
   * it, credited to the car; slower wobbles it. Reach is measured from the
   * car's height, so a car on the castle mound or in the air meets what is
   * level with it and passes over what is below. Returns units broken.
   */
  touch(tick: number, car: Mover) {
    const speed = Math.hypot(car.vx, car.vz), floor = car.y ?? 0
    let broken = 0
    for (let s = 0; s < this.sites.length; s++) {
      if (this.state[s] !== 'standing' || !this.near(s, car.x, car.z, car.radius)) continue
      for (const i of this.members[s]) {
        const u = this.units[i]
        if (!this.alive[i] || u.y - floor >= touchReach || u.y + u.h <= floor || !overlaps(u, car.x, car.z, car.radius)) continue
        if (speed > breakSpeed) {
          broken += this.break(tick, i, 'touch', car.slot, car.vx / speed, car.vz / speed)
        } else if (tick - this.wobbleAt[i] >= wobbleSeconds * this.rate) {
          this.wobbleAt[i] = tick
          this.events.push({ kind: 'wobble', tick, unit: i, site: s, generation: this.generations[i], driver: car.slot })
        }
      }
    }
    return broken
  }

  /** Breaks every standing unit whose footprint meets the circle. */
  blast(tick: number, x: number, z: number, radius: number, driver: number) {
    let broken = 0
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i]
      if (!this.alive[i] || !overlaps(u, x, z, radius)) continue
      const dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz) || 1
      broken += this.break(tick, i, 'blast', driver, dx / d, dz / d)
    }
    return broken
  }

  /**
   * Breaks the first standing unit within range along a ray in unit
   * direction dx/dz. Pass the distance to the first solid as range, so a
   * shot never passes through a wall. It meets units whose span holds
   * its height above the deck. Returns the unit, or -1.
   */
  shot(tick: number, x: number, z: number, dx: number, dz: number, range: number, driver: number,
    radius = .25, height = .8) {
    let best = -1, nearest = range
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i]
      if (!this.alive[i] || height < u.y || height >= u.y + u.h) continue
      const d = rayUnit(this.units[i], x, z, dx, dz, radius)
      if (d !== null && d <= nearest) { nearest = d; best = i }
    }
    if (best >= 0) this.break(tick, best, 'shot', driver, dx, dz)
    return best
  }

  /** Restock scheduling for one tick. Movers are every car on the deck. */
  step(tick: number, movers: readonly Mover[]) {
    const outline = Math.round(outlineSeconds * this.rate)
    for (let s = 0; s < this.sites.length; s++) {
      if (this.state[s] === 'outline' && tick - this.since[s] >= outline && this.clear(s, movers)) this.restock(tick, s)
    }
    const delay = Math.round(restockDelay(this.standingUnits) * this.rate)
    const waiting = (source: RestockSource) => {
      const ready: number[] = []
      for (let s = 0; s < this.sites.length; s++) {
        if (this.state[s] === 'down' && this.sites[s].source === source && tick - this.since[s] >= delay) ready.push(s)
      }
      // Longest-waiting first; ties keep plan order.
      return ready.sort((a, b) => this.since[a] - this.since[b] || a - b)
    }
    if (tick >= this.conveyorFree) {
      const s = waiting('conveyor').find(s => this.clear(s, movers))
      if (s !== undefined) {
        this.beginOutline(tick, s)
        this.conveyorFree = tick + Math.round(conveyorGap * this.rate)
      }
    }
    if (tick >= this.nextFlight) {
      this.nextFlight = tick + Math.round(planeEvery * this.rate)
      let load = 0
      for (const s of waiting('plane')) {
        if (load >= planeLoad) break
        if (!this.clear(s, movers)) continue
        this.beginOutline(tick, s)
        load++
      }
    }
  }

  /** True when no car stands on the site or would stop inside it (G1). */
  clear(site: number, movers: readonly Mover[]) {
    const s = this.sites[site], e = this.extent(site)
    for (const m of movers) {
      const grow = m.radius + restockClearance
      const hx = e.hx + grow, hz = e.hz + grow
      const speed = Math.hypot(m.vx, m.vz)
      const reach = speed > .05 ? stoppingDistance(speed) : 0
      const ex = speed > .05 ? m.vx / speed * reach : 0, ez = speed > .05 ? m.vz / speed * reach : 0
      if (segmentMeetsBox(m.x - s.x, m.z - s.z, ex, ez, hx, hz)) return false
    }
    return true
  }

  /** Footprint half extents of a site, measured once from its units. */
  extent(site: number) { return this.extents[site] }

  private near(site: number, x: number, z: number, radius: number) {
    const s = this.sites[site], e = this.extent(site)
    return Math.abs(x - s.x) <= e.hx + radius && Math.abs(z - s.z) <= e.hz + radius
  }

  private break(tick: number, unit: number, cause: BreakCause, driver: number, dx: number, dz: number): number {
    if (!this.alive[unit]) return 0
    const site = this.units[unit].site
    this.alive[unit] = 0
    this.standingUnits--
    this.events.push({ kind: 'break', tick, unit, site, generation: this.generations[unit], cause, driver, dx, dz })
    let broken = 1
    const own = this.members[site]
    const tower = this.units[unit].level === 0 && this.sites[site].levels > 1
    // A broken base topples the whole tower; anything stacked on a broken
    // unit falls with it. Both are credited to the same driver.
    const falling = new Set<number>()
    for (const j of own) {
      if (!this.alive[j]) continue
      if (tower) falling.add(j)
      else for (let k = this.below[j]; k >= 0; k = this.below[k]) if (k === unit) { falling.add(j); break }
    }
    if (tower && falling.size) this.events.push({ kind: 'tower', tick, site, generation: this.generations[unit], driver })
    for (const j of own) {
      if (!falling.has(j)) continue
      this.alive[j] = 0
      this.standingUnits--
      this.events.push({ kind: 'break', tick, unit: j, site, generation: this.generations[j], cause: 'topple', driver, dx, dz })
      broken++
    }
    if (this.state[site] === 'standing' && own.every(j => !this.alive[j])) {
      this.state[site] = 'down'
      this.since[site] = tick
    }
    return broken
  }

  private beginOutline(tick: number, site: number) {
    this.state[site] = 'outline'
    this.since[site] = tick
    const generation = this.generations[this.members[site][0]] + 1
    this.events.push({ kind: 'outline', tick, site, generation, source: this.sites[site].source })
  }

  private restock(tick: number, site: number) {
    let generation = 0
    for (const i of this.members[site]) {
      this.alive[i] = 1
      generation = ++this.generations[i]
      this.wobbleAt[i] = -1e9
    }
    this.standingUnits += this.members[site].length
    this.state[site] = 'standing'
    this.since[site] = tick
    this.events.push({ kind: 'restock', tick, site, generation, source: this.sites[site].source })
  }
}

function overlaps(u: UnitPlan, x: number, z: number, radius: number) {
  const cx = Math.max(u.x - u.w / 2, Math.min(x, u.x + u.w / 2))
  const cz = Math.max(u.z - u.d / 2, Math.min(z, u.z + u.d / 2))
  const dx = x - cx, dz = z - cz
  return dx * dx + dz * dz < radius * radius
}

function rayUnit(u: UnitPlan, x: number, z: number, dx: number, dz: number, radius: number) {
  const hx = u.w / 2 + radius, hz = u.d / 2 + radius
  let near = -Infinity, far = Infinity
  for (const [p, v, h] of [[x - u.x, dx, hx], [z - u.z, dz, hz]]) {
    if (Math.abs(v) < 1e-12) { if (Math.abs(p) > h) return null; continue }
    const a = (-h - p) / v, b = (h - p) / v
    near = Math.max(near, Math.min(a, b))
    far = Math.min(far, Math.max(a, b))
  }
  if (near > far || far < 0) return null
  return Math.max(0, near)
}

/** Does the segment from (px,pz) along (ex,ez) touch the centred box? */
function segmentMeetsBox(px: number, pz: number, ex: number, ez: number, hx: number, hz: number) {
  let t0 = 0, t1 = 1
  for (const [p, v, h] of [[px, ex, hx], [pz, ez, hz]]) {
    if (Math.abs(v) < 1e-12) { if (Math.abs(p) > h) return false; continue }
    const a = (-h - p) / v, b = (h - p) / v
    t0 = Math.max(t0, Math.min(a, b))
    t1 = Math.min(t1, Math.max(a, b))
    if (t0 > t1) return false
  }
  return true
}
