import * as T from 'three'
import { chaff, rags, type Mess as BaleMess } from './toy-bale'
import { ToyClouds } from './toy-clouds'
import { Fleck, roll, spread, ToyFlecks, type FleckKind } from './toy-flecks'
import type { Stuff } from './crash-sound'

// What is in the air after a crash: splinters, chips of paint, straw, feathers,
// letters, plaster and dust that hangs. Two draws for all of it.

type Colour = readonly [number, number, number]
export const colours = { earth: [.30, .25, .18], gravel: [.42, .40, .36], plaster: [.80, .79, .75], wood: [.42, .29, .16], iron: [.36, .10, .07], green: [.13, .27, .16], tin: [.55, .57, .58],
  stone: [.34, .34, .33], straw: [.66, .50, .24], feather: [.92, .92, .90], letter: [.95, .94, .88], milk: [.93, .93, .90], gold: [1, .66, .12], sky: [.35, .78, 1], pink: [1, .30, .55], ember: [1, .42, .08], white: [1, 1, 1] } as const satisfies Record<string, Colour>

export class Mess implements BaleMess {
  readonly clock = { value: 0 }
  readonly flecks: ToyFlecks
  readonly clouds: ToyClouds
  constructor(readonly root: T.Group, readonly ground: (x: number, z: number) => number, readonly low: boolean) {
    this.flecks = new ToyFlecks(low ? 900 : 5200, this.clock)
    this.clouds = new ToyClouds(low ? 60 : 420, this.clock)
    this.flecks.mesh.name = 'Crash · flecks'
    this.clouds.mesh.name = 'Crash · clouds'
    root.add(this.flecks.mesh, this.clouds.mesh)
  }
  private many(n: number) { return Math.max(1, Math.round(this.low ? n * .3 : n)) }

  /** Bits of something, thrown the way (vx, vz) and out to all sides. */
  bits(kind: FleckKind, n: number, x: number, y: number, z: number, vx: number, vz: number, size: number, colour: Colour, { out = 4, up = 4, stay = 2.6, wide = .5, heat = 0, late = 0 } = {}) {
    const floor = this.ground(x, z) + .03
    for (let i = this.many(n); i--;) {
      const a = 6.283 * roll(), go = .15 + .8 * roll(), far = out * (.25 + .9 * roll())
      this.flecks.add(kind, x + Math.cos(a) * wide * roll(), y + spread() * wide * .6, z + Math.sin(a) * wide * roll(), vx * go + Math.cos(a) * far, up * (.25 + roll()), vz * go + Math.sin(a) * far,
        size * (.55 + .9 * roll()), stay * (.6 + .7 * roll()), floor, colour[0], colour[1], colour[2], heat, late * roll())
    }
  }
  dust(n: number, x: number, y: number, z: number, vx: number, vz: number, size: number, colour: Colour, { out = 3, up = 1.6, stay = 1.7, thick = .5, wide = .4 } = {}) {
    for (let i = this.many(n); i--;) {
      const a = 6.283 * roll(), go = .1 + .6 * roll(), far = out * (.4 + .8 * roll())
      this.clouds.add(x + Math.cos(a) * wide * roll(), y + .3 * roll(), z + Math.sin(a) * wide * roll(), vx * go + Math.cos(a) * far, up * (.3 + roll()), vz * go + Math.sin(a) * far, size * (.7 + .6 * roll()), thick, stay * (.7 + .6 * roll()), colour[0], colour[1], colour[2])
    }
  }
  /** Dust that runs out over the ground in a ring, as when something heavy comes down. */
  ring(x: number, z: number, size: number, colour: Colour = colours.earth, thick = .55) {
    const n = this.many(22), y = this.ground(x, z)
    for (let i = 0; i < n; i++) {
      const a = 6.283 * (i + .5 * roll()) / n, far = size * (3.2 + .8 * roll())
      this.clouds.add(x + Math.cos(a) * size * .3, y + .25, z + Math.sin(a) * size * .3, Math.cos(a) * far, .4 + .5 * roll(), Math.sin(a) * far, .34 * size, thick, 1.2 + .5 * roll(), colour[0], colour[1], colour[2])
    }
  }
  /** What flies when this material is hit, hard from 0 to 1. */
  hit(stuff: Stuff, hard: number, x: number, y: number, z: number, vx: number, vz: number, tone: Colour = colours.wood) {
    const k = .4 + .8 * hard
    if (stuff === 'hay') chaff(this, x, y, z, vx, vz, this.ground(x, z), k * .28), this.bits(Fleck.Straw, 90 * k, x, y, z, vx, vz, .15, colours.straw, { up: 6, out: 5, stay: 3 })
    else if (stuff === 'cloth') this.bits(Fleck.Petal, 26 * k, x, y, z, vx, vz, .11, colours.feather, { up: 5, stay: 3 })
    else if (stuff === 'paper') this.bits(Fleck.Flake, 34 * k, x, y, z, vx, vz, .13, colours.letter, { up: 7, out: 5, stay: 4 })
    else if (stuff === 'stone') {
      this.bits(Fleck.Clod, 40 * k, x, y, z, vx, vz, .08, colours.stone, { up: 6, out: 5, stay: 3 })
      this.dust(9 * k, x, y, z, vx, vz, .8, colours.gravel)
    } else if (stuff === 'steel' || stuff === 'tin') {
      this.bits(Fleck.Flake, 14 * k, x, y, z, vx, vz, .05, tone, { up: 5, stay: 2.4 })
    } else if (stuff === 'rubber') this.dust(6 * k, x, y, z, vx, vz, .6, colours.gravel)
    else if (stuff === 'glass') this.bits(Fleck.Flake, 40 * k, x, y, z, vx, vz, .06, colours.sky, { up: 6, out: 6, stay: 2 })
    else this.bits(Fleck.Splinter, 52 * k, x, y, z, vx, vz, .16, tone, { up: 6, out: 4.5, stay: 3 })
    const floor = this.ground(x, z)
    this.bits(Fleck.Clod, 16 * k, x, floor + .1, z, vx * .5, vz * .5, .05, colours.earth, { up: 4.5, out: 3, stay: 2.4 })
    this.dust(5 * k, x, floor + .2, z, vx * .5, vz * .5, .6, colours.earth, { thick: .4 })
  }
  rags(x: number, y: number, z: number, vx: number, vz: number, colour: Colour, size = 1) { rags(this, x, y, z, vx, vz, this.ground(x, z), colour, size) }
  update(dt: number) { this.clock.value += dt }
  flush() { this.flecks.flush(); this.clouds.flush() }
}
