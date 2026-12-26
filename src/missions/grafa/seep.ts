import * as T from 'three'
import type { EarthSite } from '../../earth-site'
import { Drops, EarthWater } from '../../earth-water'
import type { DigControl } from '../../roadworks-dig'

// The pit has come down to the blue clay. There the ground water stands: a hand
// deep on the lowest of its floor, brown, and the bucket comes up dripping.

/** So deep it stands, metres, and so much runs in, cubic metres a second. */
const stands = .05, runs = .02

export class Seep {
  readonly water: EarthWater
  readonly drops: Drops
  private readonly spring = { x: 0, z: 0, rate: 0 }
  private wait = 0
  /** Seconds the bucket still drips. */
  private drips = 0
  private readonly v = new T.Vector3()
  /** at: where the digger stands, metres along the site and across it. */
  constructor(private readonly site: EarthSite, private readonly at: { u: number, v: number }) {
    const { field } = site, cell = field.cell * 2, whole = (x: number) => Math.round(x / cell) * cell
    this.water = site.water = new EarthWater(field, { u: whole(at.u - 3.6), v: whole(at.v + 2.4), long: 8.8, wide: 7.6 })
    this.water.scour = 0
    this.water.murk = .8
    this.water.springs.push(this.spring)
    this.drops = new Drops((x, z) => site.height(x, z), this.water, 160)
    site.root.add(this.water.root, this.drops.mesh)
  }
  /** Dry again. */
  clear() { this.water.drain(); this.spring.rate = this.drips = 0 }
  update(dt: number, dig: DigControl) {
    const { site: { field }, at, spring, water, drops, v } = this, { scoop } = dig.digger
    if ((this.wait -= dt) <= 0) {
      this.wait = .4
      let low = 1e9, clay = false
      for (let b = 3.6; b < 8.8; b += .3) for (let a = -2.6; a < 3.8; a += .3) {
        const x = field.worldX(at.u + a, at.v + b), z = field.worldZ(at.u + a, at.v + b), k = field.index(x, z), h = field.h[k]
        if (field.laid[k] - h > field.layers.clay) clay = true
        if (h < low) { low = h; spring.x = x; spring.z = z }
      }
      spring.rate = clay && water.deep(spring.x, spring.z) < stands ? runs : 0
    }
    if (!(dt > 0)) return
    if (dig.mode === 'dig') { scoop.getWorldPosition(v); if (water.deep(v.x, v.z) > .015) this.drips = 4 } else if (this.drips > 0) {
      this.drips -= dt
      for (let k = dt * 9 * this.drips; k > Math.random(); k--) { scoop.localToWorld(v.set((Math.random() - .5) * 1.1, 0, .1 + .8 * Math.random())); drops.throw(v.x, v.y, v.z, 0, 0, 0, .005 + .006 * Math.random()) }
    }
    drops.update(dt)
  }
}
