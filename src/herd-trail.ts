import { Color } from 'three'
import type { FieldContext } from './field'
import { FordSplash } from './ford-splash'
import { activeGraphics } from './graphics'
import type { Flock, Sheep } from './herd-mind'
import { ford } from './shepherd-land'
import { Wakes } from './water/wakes'

// What eighty animals leave behind them: the meadow lies down under their feet,
// the way they went, and stands up again within two minutes; and in Áin each of
// them throws up the water it falls into and then draws its V in the stream.

/** How far one goes before its feet press the meadow again, and half the breadth of what they press, metres. */
const pace = .24, foot = .25
/** What the light of the hour leaves of white water. */
const shine = { day: 1, sunset: .9, rain: .6, aurora: .22 } as const

export function herdTrail(ctx: FieldContext, flock: Flock, water: (x: number, z: number) => number | undefined) {
  const high = activeGraphics().shader === 'high', { sheep } = flock, was = new Float64Array(sheep.length * 2).fill(1e6), clock = { value: 1 }
  const wakes = high ? new Wakes(ford.ax, (ford.az + ford.bz) / 2 - 1, -.42, (x, z) => water(x, z) !== undefined) : undefined
  const splash = high ? new FordSplash(clock, new Color(.80, .87, .89), shine[ctx.light]) : undefined
  if (splash) ctx.root.add(splash.root)
  /** How often a half-metre of the meadow has been stepped on: where many go, it lies flat. */
  const trod = new Map<number, number>()
  let half = 0, warm = true
  return {
    update(dt: number) {
      clock.value += dt
      // Half of the flock in each picture.
      half = 1 - half
      for (let i = half; i < sheep.length; i += 2) {
        const s = sheep[i], dx = s.x - was[2 * i], dz = s.z - was[2 * i + 1], far = Math.hypot(dx, dz)
        if (far < pace) continue
        was[2 * i] = s.x; was[2 * i + 1] = s.z
        // Nobody presses the meadow where it was not a moment ago, in the air or in the water.
        if (far >= 1.5 || s.air > 0 || water(s.x, s.z) !== undefined) continue
        const place = Math.floor(s.x * 2) * 65536 + Math.floor(s.z * 2), often = (trod.get(place) ?? 0) + 1
        trod.set(place, often)
        ctx.press?.(s.x, s.z, dx, dz, foot * s.size, often / 10)
      }
      if (wakes) {
        for (const s of sheep) if (s.act === 'wade' && s.air <= 0 && water(s.x, s.z) !== undefined) wakes.hull(s.x, s.z, Math.sin(s.yaw), Math.cos(s.yaw), .56 * s.size, .23 * s.size, .075, dt)
        wakes.update(dt)
      }
      splash?.flush(warm)
      warm = false
    },
    /** One falls into the river. */
    entered(s: Sheep) {
      const y = water(s.x, s.z)
      if (!splash || y === undefined) return
      const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw), x = s.x + .25 * dx, z = s.z + .25 * dz
      wakes!.drop(x, z, .42 * s.size, 1.5)
      // One small crown: a ring of water that opens, and the drops out of its rim.
      for (let k = 0, n = 9; k < n; k++) {
        const a = (k + .7 * Math.random()) / n * 2 * Math.PI, out = .9 + .5 * Math.random(), c = Math.cos(a), q = Math.sin(a)
        splash.toss(x + .26 * c, y + .02, z + .26 * q, out * c + .5 * dx, 1.7 + .8 * Math.random(), out * q + .5 * dz, .5 + .16 * Math.random(), .11 + .07 * Math.random(), .85, .10)
      }
      for (let k = 0; k < 22; k++) {
        const a = 2 * Math.PI * Math.random(), out = .8 + 1.5 * Math.random()
        splash.drop(x + .3 * Math.cos(a), y + .05, z + .3 * Math.sin(a), out * Math.cos(a) + .5 * dx, 1.5 + 1.7 * Math.random(), out * Math.sin(a) + .5 * dz, .005 + .008 * Math.random())
      }
    },
    dispose() { wakes?.dispose() },
  }
}
