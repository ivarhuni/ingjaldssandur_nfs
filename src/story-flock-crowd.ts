import * as T from 'three'
import { packOf } from './creatures/pack'
import { FlockBody } from './herd-body'
import { Flock, type Threat, type Wall } from './herd-mind'
import type { StoryDriver, StorySite } from './story-world'

// The rest of the flock on the page about the sheep. Kolla and her two friends
// know the way; behind them comes everybody else of the valley, band after band
// from each stop, along both sides of the car and up to the fold.

interface Spot { x: number; z: number }
/** Sheep besides the three that have names: eighty in all. */
const many = 77

/** Where band g grazes on the home field while the three go in: on the approach side of the fold, clear of the car. */
export function bandPlace(pen: Spot, yaw: number, g: number): Spot {
  const c = Math.cos(yaw), s = Math.sin(yaw), x = (g - 1) * 14, z = -34
  return { x: pen.x + c * x + s * z, z: pen.z - s * x + c * z }
}
/** Behind the car on the way home. Within 35 m of the fold, and once it is full, to its place on the field. */
export function bandErrand(g: number, run: Pick<StoryDriver, 'x' | 'z' | 'yaw' | 'speed'>, pen: Spot, yaw: number, home: boolean) {
  if (home || Math.hypot(run.x - pen.x, run.z - pen.z) < 35) return { ...bandPlace(pen, yaw, g), pace: 3, near: 10 }
  const fast = Math.abs(run.speed)
  return { x: run.x - Math.sin(run.yaw) * 9, z: run.z + Math.cos(run.yaw) * 9, pace: Math.min(9.5, 3.5 + fast), near: fast > 2 ? 4 : 9 }
}

export function flockCrowd(site: StorySite, stops: readonly Spot[], pen: Spot, yaw: number) {
  if (!packOf('sheep') || !stops.length) return
  const c = Math.cos(yaw), s = Math.sin(yaw), local = (x: number, z: number): Spot => ({ x: pen.x + c * x + s * z, z: pen.z - s * x + c * z })
  const share = Math.floor(many / stops.length)
  // Every band grazes a few steps beyond the ewe that is called.
  const homes = stops.map((at, g) => { const a = g * 2.4 + 1; return { x: at.x + 11 * Math.sin(a), z: at.z + 11 * Math.cos(a), count: g ? share : many - share * (stops.length - 1), spread: 7.5 } })
  const mind = new Flock({ height: site.ground }, { count: many, seed: 31, groups: homes })
  const body = new FlockBody(mind, { ground: site.ground, light: site.light, bell: false })
  site.root.add(body.root)
  const wall = (a: Spot, b: Spot): Wall => ({ ax: a.x, az: a.z, bx: b.x, bz: b.z })
  mind.walls.push(wall(local(-5.2, 5), local(-5.2, 11.2)), wall(local(5.2, 5), local(5.2, 11.2)), wall(local(-5.2, 11.2), local(5.2, 11.2)))
  const car: Threat = { x: 1e5, z: 1e5, vx: 0, vz: 0, reach: 12, force: .75, half: 1.7 }
  mind.threats.push(car)
  const eye = new T.Vector3(), eyes = [eye]
  let first = true, been = -1
  /** called: how many of the stops have been asked to come. home: the fold is full. */
  return (run: StoryDriver, dt: number, called: number, home: boolean) => {
    const fx = Math.sin(run.yaw), fz = -Math.cos(run.yaw)
    if (first || run.recovered) {
      // Whoever has already been called stands behind the car.
      mind.scatter(homes.map((h, g) => home ? { ...h, ...bandPlace(pen, yaw, g) } : g < called ? { ...h, x: run.x - fx * (16 + 9 * g), z: run.z - fz * (16 + 9 * g) } : h))
      first = false
    }
    if (called > been) { if (been >= 0) mind.hark(run.x, run.z, 70); been = called }
    Object.assign(car, { x: run.x, z: run.z, vx: fx * run.speed, vz: fz * run.speed })
    mind.bands.forEach((band, g) => {
      if (band.n && (g < called || home)) band.errand = Object.assign(band.errand ?? {}, bandErrand(g, run, pen, yaw, home))
    })
    mind.update(Math.min(dt, .1))
    eye.set(run.x - fx * 7, site.ground(run.x, run.z) + 3, run.z - fz * 7)
    body.update(dt, eyes)
  }
}
