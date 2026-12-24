import * as T from 'three'
import { pluck } from './ear'
import { extraRoom, vergeEdge } from './open-verges'
import type { RoughPlan } from './rough-plan'
import type { HeathToys } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'
import type { Track } from './types'

// The golden turnip: one on every course, up to its shoulders in the ground some
// way out in the heath, away from every string of horseshoes. Whoever
// drives over it pulls it up. It rides over his roof, turning, and is his.
// It changes nothing in the race; who has found which is the menus' to keep.

/** Where it grows: the same place for everybody, or none where the valley has no room. */
export function turnipSpot(track: Track, plan: RoughPlan): { s: number, x: number } | undefined {
  const lap = track.length, gap = (a: number, b: number) => { const d = Math.abs(a - b) % lap; return Math.min(d, lap - d) }
  let best: { s: number, x: number } | undefined, worth = 5
  // Not where the race begins, for nobody looks for it there, and it is his who has gone a little way.
  for (let s = 180; s < lap - 60; s += 7) for (const side of [-1, 1] as const) {
    const room = Math.min(extraRoom(track, s - 14, side), extraRoom(track, s, side), extraRoom(track, s + 14, side))
    if (room < 7) continue
    const edge = Math.min(vergeEdge(track, s - 8, side), vergeEdge(track, s, side), vergeEdge(track, s + 8, side)) - 1.9, road = vergeEdge(track, s, side) - extraRoom(track, s, side)
    // Far enough out that nobody finds it by chance, near enough that its glint is seen from the road.
    for (const off of [6, 11, 16, 21]) {
      if (road + off > edge) break
      const x = side * (road + off)
      let lonely = 24
      for (const t of plan.toys) {
        const along = gap(t.s, s)
        if (along < 60) lonely = Math.min(lonely, Math.hypot(Math.max(0, along - t.length / 2), Math.max(0, Math.abs(t.x - x) - t.width / 2)))
        if (lonely < 3) break
      }
      if (lonely < 3) continue
      const value = lonely + off * .5
      if (value > worth) { worth = value; best = { s, x } }
    }
  }
  return best
}

const m = new T.Matrix4(), n = new T.Matrix4(), straight = new T.Vector3(1, 1, 1)
/** Seconds it rides along, and how deep it sits in the ground. */
const rides = 3.4, deep = .10

export class GoldenTurnip {
  /** Who found it, by his place among the players, and when by the clock of the picture. -1: nobody yet. */
  seat = -1
  at = -1
  /** Told once a race, when somebody has pulled it up. */
  found?: (seat: number) => void
  private readonly slot: number
  readonly x: number
  readonly y: number
  readonly z: number
  private readonly turn: number

  constructor(h: HeathToys, spot: { s: number, x: number }) {
    const { position: p, right: r, forward: f } = h.track.at(spot.s)
    this.x = p.x + r.x * spot.x; this.z = p.z + r.z * spot.x
    this.y = h.ground(this.x, this.z)
    this.turn = Math.atan2(-f.x, -f.z) + .5
    this.slot = h.hard.take('turnip')
    this.reset(h)
  }

  reset(h: HeathToys) {
    this.seat = this.at = -1
    h.hard.own(this.slot, 1, 1, 1, 1)
    this.stand(h, 0)
    h.hard.show(this.slot, false)
  }
  private stand(h: HeathToys, stir: number) {
    h.hard.set(this.slot, m.makeRotationY(this.turn).multiply(n.makeRotationZ(.10 + stir * Math.sin(h.now * 23) * .10)).multiply(n.makeScale(1 + stir * .05, 1 - stir * .04, 1 + stir * .05)).setPosition(this.x, this.y - deep, this.z))
  }

  update(h: HeathToys, dt: number, seats: number) {
    const { hard, flecks } = h
    if (this.seat < 0) {
      const [a, b] = h.eyes, near = Math.min(Math.hypot(this.x - a.x, this.z - a.z), Math.hypot(this.x - b.x, this.z - b.z)), on = near < 260
      hard.show(this.slot, on)
      if (!on) return
      hard.model(this.slot, 'turnip', near < 24 && !h.low ? 0 : near < 70 ? 1 : 2)
      // It feels him coming.
      const stir = near < 30 ? 1 - near / 30 : 0
      this.stand(h, stir * (.5 + .5 * Math.sin(h.now * 3.1)))
      if (dt <= 0) return
      if (near < 150 && roll() < dt * (3 + 9 * stir)) flecks.add(Fleck.Spark, this.x + spread() * .6, this.y + .2 + .7 * roll(), this.z + spread() * .6, spread() * .3, 1.3 + 1.6 * roll(), spread() * .3, .05 + .07 * roll(), 1.1 + .9 * roll(), this.y, 1, .70, .20, 1)
      // A glint that is seen from the road.
      if (near < 230 && Math.floor(h.now * .9) !== Math.floor((h.now - dt) * .9)) flecks.add(Fleck.Spark, this.x, this.y + 1.15, this.z, 0, 1.7, 0, .16 + Math.min(.34, near * .0026), .75, this.y, 1, .74, .26, 1)
      for (let k = 0; k < seats; k++) {
        const c = h.cars[k]
        if (!c) continue
        const dx = this.x - c.x, dz = this.z - c.z, u = dx * c.fx + dz * c.fz, v = -dx * c.fz + dz * c.fx
        if (Math.abs(u) > c.long + 1 || Math.abs(v) > c.wide + 1.3 || Math.abs(c.y - this.y) > 2.4) continue
        this.pulled(h, k)
        break
      }
      return
    }
    const age = h.now - this.at, root = h.vehicles[this.seat]?.root, c = h.cars[this.seat]
    if (!root || this.at < 0) return
    if (age >= rides) {
      // Gone, in a shower of gold, and kept.
      for (let i = 0; i < (h.low ? 26 : 90); i++) {
        const a = 6.283 * roll(), out = 5 * Math.sqrt(roll())
        flecks.add(Fleck.Spark, c.x, c.y + c.high + 1.3, c.z, c.vx * (.8 + .25 * roll()) + Math.cos(a) * out, 1 + 6 * roll(), c.vz * (.8 + .25 * roll()) + Math.sin(a) * out, .06 + .12 * roll(), .7 + .9 * roll(), h.ground(c.x, c.z), 1, .70, .16, 1)
      }
      hard.show(this.slot, false)
      this.at = -1
      return
    }
    // Out of the ground with a jerk, long and thin, then round again; over the roof it goes, turning.
    const t = Math.min(1, age / .55), late = (1 - t) ** 2, pull = Math.exp(-age * 7) * Math.cos(age * 24) * .34, going = Math.max(0, age - rides + .35) / .35, size = (1 - going) * (1 + going * 1.4)
    const high = c.high + 1.12 + .12 * Math.sin(age * 5) + .9 * Math.sin(Math.min(1, age / .9) * Math.PI)
    m.compose(root.position, root.quaternion, straight).multiply(n.makeTranslation(0, high, .1))
    const e = m.elements, x = e[12] + (this.x + c.vx * age - e[12]) * late, y = e[13] + (this.y + .3 - e[13]) * late, z = e[14] + (this.z + c.vz * age - e[14]) * late
    m.makeRotationY(this.turn + age * 5.2).multiply(n.makeRotationZ(.22)).multiply(n.makeScale(size * (1 - pull * .5), size * (1 + pull), size * (1 - pull * .5))).setPosition(x, y, z)
    hard.set(this.slot, m)
    if (dt > 0 && roll() < dt * 40) flecks.add(Fleck.Spark, x + spread() * .5, y + spread() * .6, z + spread() * .5, c.vx * .8, .5 + roll(), c.vz * .8, .04 + .07 * roll(), .5 + .5 * roll(), this.y, 1, .70, .18, 1)
  }

  private pulled(h: HeathToys, seat: number) {
    const c = h.cars[seat]
    this.seat = seat; this.at = h.now
    h.hard.model(this.slot, 'turnip', h.low ? 1 : 0)
    // The earth comes along, and a ring of gold.
    for (let i = 0; i < (h.low ? 20 : 80); i++) {
      const a = 6.283 * roll(), out = 1 + 4 * roll(), go = .2 + .5 * roll()
      h.flecks.add(Fleck.Clod, this.x + spread() * .4, this.y + .1, this.z + spread() * .4, c.vx * go + Math.cos(a) * out, 3 + 6 * roll(), c.vz * go + Math.sin(a) * out, .03 + .07 * roll() * roll(), 1.6 + roll(), this.y, .085, .050, .026)
    }
    for (let i = 0; i < (h.low ? 20 : 64); i++) {
      const a = 6.283 * i / (h.low ? 20 : 64)
      h.flecks.add(Fleck.Spark, this.x, this.y + .8, this.z, c.vx * .75 + Math.cos(a) * 7, 2.6 + .8 * roll(), c.vz * .75 + Math.sin(a) * 7, .10 + .08 * roll(), .7 + .6 * roll(), this.y, 1, .68, .16, 1)
    }
    pluck()
    this.found?.(seat)
  }
}
