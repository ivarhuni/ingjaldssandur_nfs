import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BreakLedger, Breakables, EventRing, breakSpeed, outlineSeconds, restockDelay, stoppingDistance,
  type BreakEvent, type Mover, type TownEvent } from '../src/arena-breakables'
import { townPlan } from '../src/arena-town-plan'
import { ArenaWorld } from '../src/arena-world'

const rate = 120
const site = (id: string) => townPlan.sites.findIndex(s => s.id === id)
const car = (slot: number, x: number, z: number, vx = 0, vz = 0): Mover => ({ slot, x, z, vx, vz, radius: 1.03 })
const breaks = (town: Breakables, from = 1) => town.events.since(from).filter((e): e is BreakEvent => e.kind === 'break')

test('a touch over 1 m/s breaks a unit and a slower one only wobbles it', () => {
  const town = new Breakables()
  const s = site('north-4'), [unit] = town.members[s], u = town.units[unit]
  const edge = u.x - u.w / 2 - 1
  assert.equal(town.touch(rate, car(0, edge, u.z, breakSpeed * .9, 0)), 0)
  assert.equal(town.touch(rate + 1, car(0, edge, u.z, breakSpeed * .9, 0)), 0, 'wobbles are rate limited')
  assert.ok(town.standing(unit))
  const wobbles = town.events.since(1).filter(e => e.kind === 'wobble')
  assert.equal(wobbles.length, 1)
  assert.equal(town.touch(rate + 2, car(3, edge, u.z, breakSpeed, 0)), 0, 'exactly walking pace does not break')
  assert.equal(town.touch(rate + 2, car(3, edge, u.z, breakSpeed * 1.1, 0)), 1)
  assert.ok(!town.standing(unit))
  const [hit] = breaks(town)
  assert.deepEqual({ ...hit, dx: Math.round(hit.dx), seq: 0 }, {
    kind: 'break', seq: 0, tick: rate + 2, unit, site: s, generation: 0, cause: 'touch', driver: 3, dx: 1, dz: 0,
  })
  assert.equal(town.siteState(s), 'down')
  // A car out of reach of the unit does nothing at any speed.
  const other = new Breakables()
  assert.equal(other.touch(1, car(0, edge - .2, u.z, 30, 0)), 0)
})

test('reach is measured from the car: a car in the air meets what is level with it and passes over what is below', () => {
  const town = new Breakables()
  const tower = town.members[site('castle-0')], [base] = tower, u = town.units[base]
  const top = tower.find(i => town.units[i].level === 2)!
  const flying = { ...car(1, u.x - u.w / 2 - .9, u.z, 20, 0), y: town.units[top].y - .3 }
  // Level with the top crate: it breaks and the two below stand.
  assert.ok(town.touch(1, flying) >= 1)
  assert.ok(!town.standing(top) && town.standing(base))
  // High above the stack it touches nothing.
  assert.equal(town.touch(2, { ...flying, y: 3.5 }), 0)
  // A hoop hangs at car height over the jump: a car flying through bursts it.
  const hoop = town.members[site('castle-hoop-north')][0], h = town.units[hoop]
  assert.equal(townPlan.sites[site('castle-hoop-north')].kind, 'hoop')
  assert.equal(town.touch(3, { ...car(1, h.x, h.z + 1, 0, -21), y: 2.3 }), 1)
  assert.ok(!town.standing(hoop))
})

test('a broken base topples its tower for the same driver; an upper hit drops only what is above', () => {
  const town = new Breakables()
  const keep = site('castle-keep'), units = town.members[keep]
  assert.equal(units.length, 12)
  const base = units[0], u = town.units[base]
  assert.equal(u.level, 0)
  const before = town.standingCount
  // The keep stands on the castle mound: only a car up there reaches it.
  assert.equal(town.touch(9, car(2, u.x - u.w / 2 - .9, u.z, 8, 0)), 0, 'out of reach from the deck')
  assert.equal(town.touch(10, { ...car(2, u.x - u.w / 2 - .9, u.z, 8, 0), y: u.y }), 12, 'the whole keep falls')
  assert.equal(town.standingCount, before - 12)
  const fell = breaks(town)
  assert.equal(fell.length, 12)
  assert.ok(fell.every(e => e.driver === 2 && e.site === keep))
  assert.equal(fell.filter(e => e.cause === 'touch').length, 1)
  assert.equal(fell.filter(e => e.cause === 'topple').length, 11)
  assert.equal(town.events.since(1).filter(e => e.kind === 'tower').length, 1)

  // A shot at the middle crate of a harbour stack drops the crate above.
  const other = new Breakables(), stack = site('harbour-0')
  const middle = other.members[stack].find(i => other.units[i].level === 1 && other.units[i].column === 0)!
  const m = other.units[middle]
  const top = other.members[stack].find(i => other.units[i].level === 2 && other.units[i].column === 0)!
  assert.equal(other.shot(5, m.x, m.z - 10, 0, 1, 20, 4), middle, 'a flat shot meets the first unit on its line')
  assert.ok(!other.standing(top))
  assert.ok(other.members[stack].filter(i => other.standing(i)).length === 4, 'the neighbouring column stands')
  assert.equal(other.siteState(stack), 'standing')
})

test('a blast breaks every unit it reaches, and a solid in the way stops a shot', () => {
  const town = new Breakables(), world = new ArenaWorld()
  const ring = townPlan.sites.filter(s => s.district === 'castle')
  const n = town.blast(1, 0, 0, 6, 1)
  const hit = new Set(breaks(town).map(e => e.site))
  assert.ok(n >= 12 && hit.has(site('castle-keep')))
  for (const s of ring) {
    const reach = Math.hypot(s.x, s.z) - 1.02 * Math.SQRT2
    if (reach > 6.01) assert.ok(!hit.has(townPlan.sites.indexOf(s)), s.id)
  }
  assert.ok(breaks(town).every(e => e.cause === 'blast' || e.cause === 'topple'))
  // A painted wall shields the crate behind it: the shot reaches the crate
  // with an open range and stops at the wall with the ray's range.
  const north = town.members[site('north-4')][0], target = town.units[north]
  const from = { x: target.x, z: -10 }
  const stop = world.ray(from.x, from.z, 0, -1, 60)!
  assert.equal(stop.solid, 'harbour-wall')
  assert.equal(town.shot(2, from.x, from.z, 0, -1, stop.distance, 1), -1)
  assert.ok(town.standing(north))
  assert.equal(town.shot(3, from.x, from.z, 0, -1, 60, 1), north)
})

test('restock waits for a clear site, shows the outline first and never lands under a car (G1)', () => {
  const town = new Breakables(), s = site('north-5'), [unit] = town.members[s], u = town.units[unit]
  const t0 = 100
  town.touch(t0, car(0, u.x, u.z - 1.4, 0, 5))
  assert.equal(town.siteState(s), 'down')
  const parked = car(0, u.x, u.z, 0, 0)
  let tick = t0
  // The plane passes every few seconds but a parked car keeps the site empty.
  for (; tick < t0 + 40 * rate; tick++) town.step(tick, [parked])
  assert.equal(town.siteState(s), 'down')
  assert.ok(!town.events.since(1).some(e => e.kind === 'outline' && e.site === s))
  // A car speeding towards the site holds it too: it would stop inside.
  const lane = stoppingDistance(20)
  const speeding = car(0, u.x - lane + 2, u.z, 20, 0)
  assert.equal(town.clear(s, [speeding]), false)
  assert.equal(town.clear(s, [car(0, u.x - lane - 3, u.z, 20, 0)]), true)
  assert.equal(town.clear(s, [car(0, u.x - 4, u.z, -20, 0)]), true, 'driving away leaves it clear')
  // Leave: the next pass outlines it, and the units appear 1.5 s later.
  const away = car(0, u.x + 25, u.z, 0, 0)
  let outlined = -1, restocked = -1
  for (; tick < t0 + 60 * rate && restocked < 0; tick++) {
    town.step(tick, [away])
    for (const e of town.events.since(1)) {
      if (e.site !== s) continue
      if (e.kind === 'outline' && outlined < 0) outlined = e.tick
      if (e.kind === 'restock') restocked = e.tick
    }
  }
  assert.ok(outlined > 0 && restocked - outlined === 180, 'the outline shows for exactly 1.5 s')
  assert.equal(outlineSeconds * rate, 180)
  assert.ok(town.standing(unit))
  assert.equal(town.generation(unit), 1)

  // A car arriving during the outline makes the restock wait until it leaves.
  const late = new Breakables()
  late.touch(t0, car(0, u.x, u.z - 1.4, 0, 5))
  let t = t0, outline = -1
  for (; outline < 0; t++) {
    late.step(t, [away])
    outline = late.events.since(1).find(e => e.kind === 'outline' && e.site === s)?.tick ?? -1
  }
  for (; t < outline + 5 * rate; t++) late.step(t, [parked])
  assert.equal(late.siteState(s), 'outline')
  assert.ok(!late.standing(unit))
  late.step(t, [away])
  assert.ok(late.standing(unit))
})

test('a parked car holds a conveyor site as well as a plane site (G1)', () => {
  const town = new Breakables(), s = townPlan.sites.findIndex(p => p.source === 'conveyor')
  town.blast(1, townPlan.sites[s].x, townPlan.sites[s].z, 1.5, 0)
  assert.equal(town.siteState(s), 'down')
  const parked = car(0, townPlan.sites[s].x, townPlan.sites[s].z)
  for (let t = 2; t < 30 * rate; t++) town.step(t, [parked])
  assert.equal(town.siteState(s), 'down')
  for (let t = 30 * rate; t < 40 * rate; t++) town.step(t, [car(0, 0, 0)])
  assert.equal(town.siteState(s), 'standing')
})

test('every break carries tick, unit, generation, cause and driver, and scores once per generation (G2)', () => {
  const town = new Breakables(), ledger = new BreakLedger(town.units.length)
  const s = site('north-4'), [unit] = town.members[s], u = town.units[unit]
  town.touch(10, car(5, u.x, u.z - 1.4, 0, 6))
  const [first] = breaks(town)
  for (const key of ['tick', 'unit', 'generation', 'cause', 'driver'] as const) assert.ok(key in first)
  assert.equal(ledger.claim(first), true)
  assert.equal(ledger.claim(first), false, 'a repeated report never scores twice')
  town.touch(11, car(1, u.x, u.z - 1.4, 0, 6))
  assert.equal(breaks(town).length, 1, 'a broken unit cannot break again')
  for (let t = 12; town.siteState(s) !== 'standing'; t++) town.step(t, [])
  town.touch(9000, car(1, u.x, u.z - 1.4, 0, 6))
  const second = breaks(town)[1]
  assert.equal(second.generation, 1)
  assert.equal(second.driver, 1)
  assert.equal(ledger.claim(second), true)
  assert.equal(ledger.claim({ unit, generation: 0 }), false, 'an old generation stays spent')
  // Nothing outside the plan and the world feeds the rules.
  const source = readFileSync(new URL('../src/arena-breakables.ts', import.meta.url), 'utf8')
  assert.deepEqual([...source.matchAll(/from '([^']+)'/g)].map(m => m[1]), ['./arena-town-plan'])
  assert.doesNotMatch(source, /Math\.random|Date\.now|performance\./)
})

test('the event ring keeps order and drops only the oldest events', () => {
  const ring = new EventRing(4)
  for (let i = 0; i < 6; i++) ring.push({ kind: 'restock', tick: i, site: i, generation: 1, source: 'plane' })
  assert.deepEqual(ring.since(1).map(e => e.seq), [3, 4, 5, 6])
  assert.deepEqual(ring.since(5).map(e => e.tick), [4, 5])
  assert.equal(ring.head, 7)
  assert.deepEqual(ring.since(7), [])
})

// The simulation's unboosted ceiling (src/arena-sim.ts, ArenaDriver.move).
const topSpeed = 26
// Six greedy smashers drive flat out at 26 m/s towards the nearest standing
// unit, turning at the simulation's full-lock rate and never braking, and
// somebody's blast lands on the fullest cluster every two or three seconds. Real
// cars brake, miss and fight each other, so this breaks more than a round can.
function worstCase(seed: number, blastEvery: number) {
  const town = new Breakables(), world = new ArenaWorld()
  const cars = townPlan.starts.slice(0, 6).map(s => car(s.slot, s.x, s.z))
  const yaw = townPlan.starts.slice(0, 6).map(s => s.yaw)
  const target = cars.map(() => -1)
  let low = Infinity, broken = 0, restocks = 0, wait = 0
  const ticks = 90 * rate
  for (let tick = 1; tick <= ticks; tick++) {
    for (const [i, c] of cars.entries()) {
      if (target[i] < 0 || !town.standing(target[i]) || (tick + i * 37 + seed) % (4 * rate) === 0) {
        let best = Infinity
        for (let u = 0; u < town.units.length; u++) {
          if (!town.standing(u) || town.units[u].y > 0) continue
          const d = Math.hypot(town.units[u].x - c.x, town.units[u].z - c.z) + ((u * 7 + i * 13 + seed) % 5)
          if (d < best) { best = d; target[i] = u }
        }
      }
      const goal = target[i] >= 0 ? town.units[target[i]] : { x: 0, z: 0 }
      const want = Math.atan2(goal.x - c.x, -(goal.z - c.z))
      const turn = Math.atan2(Math.sin(want - yaw[i]), Math.cos(want - yaw[i]))
      yaw[i] += Math.max(-2.42 / rate, Math.min(2.42 / rate, turn))
      c.vx = Math.sin(yaw[i]) * topSpeed; c.vz = -Math.cos(yaw[i]) * topSpeed
      c.x += c.vx / rate; c.z += c.vz / rate
      world.collide(c, c.radius)
      broken += town.touch(tick, c)
    }
    if (tick % (blastEvery * rate) === 0) {
      let best = -1, most = 0
      for (let s = 0; s < town.sites.length; s++) {
        const st = town.sites[s]
        let n = 0
        for (let u = 0; u < town.units.length; u++) {
          if (town.standing(u) && Math.hypot(town.units[u].x - st.x, town.units[u].z - st.z) < 6) n++
        }
        if (n > most) { most = n; best = s }
      }
      if (best >= 0) broken += town.blast(tick, town.sites[best].x, town.sites[best].z, 6, (tick / rate) % 6)
    }
    const before = town.events.head
    town.step(tick, cars)
    for (const e of town.events.since(before)) {
      if (e.kind !== 'restock') continue
      restocks++
      // Independent of the scheduler's own check: nothing lands on a car.
      for (const u of town.members[e.site]) for (const c of cars) {
        const b = town.units[u]
        const x = Math.max(b.x - b.w / 2, Math.min(c.x, b.x + b.w / 2)), z = Math.max(b.z - b.d / 2, Math.min(c.z, b.z + b.d / 2))
        assert.ok(Math.hypot(c.x - x, c.z - z) > c.radius, 'restock under car ' + c.slot)
      }
    }
    if (tick >= 10 * rate && tick <= 85 * rate) low = Math.min(low, town.standingCount)
    wait += +(town.standingCount < 60)
  }
  return { low, broken, restocks, wait }
}

test('restock keeps at least 60 units standing from 10 s to 85 s of a worst-case round (A6)', () => {
  for (const seed of [0, 1, 2, 3, 4]) for (const blastEvery of [2, 3]) {
    const run = worstCase(seed, blastEvery)
    assert.ok(run.broken > 400, 'the script really smashes: ' + JSON.stringify(run))
    assert.ok(run.low >= 60, 'standing never drops below 60: ' + JSON.stringify(run))
  }
  assert.ok(restockDelay(300) > restockDelay(60), 'an emptier town refills sooner')
})
