import type * as T from 'three'
import { aloft } from './aloft'
import { Grain } from './grains'
import { rowNear } from './hay-rows'
import type { MeadowFluff } from './meadow-fluff'
import type { MeadowWigs } from './meadow-wig'
import { behindFront } from './meadow-gusts'
import { fromPlots, herbsAt, mown, species, type Species } from './meadow-herbs'
import type { terrainFor } from './terrain-height'

// What a car shakes loose where it leaves the road: seeds and petals of
// whatever grows there, hay where the hay lies in rows, and long leaves from
// under the wheels. Light things go to the wind (meadow-fluff.ts), the rest are
// grains of the air like everybody else's (grains.ts). Stones and earth are
// the spray's own affair.

export type Thrower = {
  /** The middle of the car on the ground. */ x: number, y: number, z: number
  /** Which way it points, level. */ nx: number, nz: number
  /** Metres from the middle back to the rear axle, and out to a rear wheel. */ rear: number, track: number
  /** Half its breadth and half its length. */ right: number, ahead: number
  /** Metres a second. */ speed: number
}

/** How many a kind gives for each metre through the thick of it, and how much lighter they are than petals. */
const gives: Partial<Record<Species, number>> = { buttercup: 11, dandelion: 8, cranesbill: 9, bedstraw: 13, cotton: 15, meadowsweet: 14, clover: 8, lupine: 20, angelica: 9, mayweed: 10, thyme: 9, clock: 40, campion: 8 }
const amounts = species.map(kind => gives[kind] ?? 0)
const light = (kind: Species) => kind === 'clock' || kind === 'cotton'
const blades = [0x7d9440, 0x93a24c, 0x6a8436, 0xa9a65e, 0x86893f], straws = [0xc9ad66, 0xb79a55, 0xd8c386, 0xa9a058]
const plotX = -fromPlots.x, plotZ = -fromPlots.z

type Way = { x: number, z: number, owed: Float32Array, blades: number, hay: number }

export class MeadowWake {
  private ways = new WeakMap<object, Way>()
  private calm = 0
  constructor(private readonly land: ReturnType<typeof terrainFor>, private readonly origin: T.Vector2, private readonly fluff: MeadowFluff, private readonly wigs?: MeadowWigs) {}

  /** What grows at a place. The array is used again by the next call. */
  private at(x: number, z: number) {
    const { land, origin } = this, edge = land.roadEdge(x, z), bank = land.nearbyRiver(x, z) - (land.streams[0]?.width ?? 5)
    if (edge < .5 || bank < 1.2) return
    return herbsAt(x + origin.x, z + origin.y, { road: Math.min(14, edge), river: Math.min(7, bank), height: land.height(x, z), crop: mown(x + origin.x, z + origin.y) ? 1 : 0 })
  }

  /** A car on open ground has come this far. share is how much of its wake is worth drawing. */
  drive(car: object, { x, y, z, nx, nz, rear, track, right, ahead, speed }: Thrower, now: number, dt: number, share = 1) {
    const { fluff } = this, from = this.ways.get(car), way = from ? Math.hypot(x - from.x, z - from.z) : 0
    if (!from || way > 12 || speed < 2.5) {
      if (from) { from.x = x; from.z = z }
      else this.ways.set(car, { x, z, owed: new Float32Array(species.length), blades: 0, hay: 0 })
      return
    }
    const fast = Math.min(1, speed / 45), rx = -nz, rz = nx, dx = from.x - x, dz = from.z - z
    const random = () => fluff.random(), grains = aloft.air?.grains, start = aloft.air?.seconds ?? 0
    const herbs = this.at(x, z), edge = this.land.roadEdge(x, z)
    // What it catches on the way: a fringe of grass, and the flower there is most of.
    let most = 0
    if (herbs) for (let k = 1; k < species.length; k++) if (amounts[k] && herbs[k] > Math.max(.16, most && herbs[most])) most = k
    if (edge > .4) this.wigs?.gather(car as T.Object3D, way * .0075 * Math.min(1, edge / 3), 0, most ? species[most] : undefined, most ? way * .016 : 0)
    if (herbs) for (let k = 1; k < species.length; k++) if (amounts[k] && herbs[k] > .04) {
      const kind = species[k], up = light(kind)
      for (from.owed[k] += way * amounts[k] * herbs[k] * share; from.owed[k] >= 1; from.owed[k]--) {
        // Before the bumper, over the bonnet and past both sides.
        const t = random(), side = random() * 2 - 1, power = random(), along = ahead * (1 - 1.7 * random())
        const carry = speed * (up ? .30 + .55 * power : .25 + .5 * power), out = side * (1 + (up ? 3.4 : 5) * fast * random()) + Math.sign(side) * .7
        fluff.toss(kind, x + dx * t + nx * along + rx * side * right, y + .2 + .5 * random(), z + dz * t + nz * along + rz * side * right,
          nx * carry + rx * out, up ? 2.4 + (2.6 + 5.5 * fast) * power : 1.4 + (2.4 + 5.4 * fast) * power, nz * carry + rz * out, now - dt * t)
      }
    }
    if (grains) {
      // Long leaves whip up behind each rear wheel.
      for (from.blades += way * (4 + 9 * fast) * share * Math.min(1, this.land.roadEdge(x, z) / 2); from.blades >= 1; from.blades--) {
        const t = random(), side = random() < .5 ? -1 : 1, power = random(), carry = speed * (.10 + .42 * power * random()), out = side * (.4 + (1 + 4 * fast) * random() * power)
        grains.add(Grain.Blade, x + dx * t - nx * (rear + .2) + rx * side * track, y + .06, z + dz * t - nz * (rear + .2) + rz * side * track, start - dt * t,
          nx * carry + rx * out, 2 + (3 + 7 * fast) * power, nz * carry + rz * out, .045 + .085 * random(), 4 + 4 * random(), blades[Math.floor(random() * blades.length)], random(), y)
      }
      const row = rowNear(x + this.origin.x + plotX, z + this.origin.y + plotZ)
      const off = row ? Math.hypot(row.x - plotX - this.origin.x - x, row.z - plotZ - this.origin.y - z) : 9
      if (off < right + .8) for (from.hay += way * (16 + 16 * fast) * share; from.hay >= 1; from.hay--) {
        const t = random(), side = random() * 2 - 1, power = random(), carry = speed * (.35 + .5 * power), out = side * (1.4 + 6.5 * fast * random()) + Math.sign(side) * .8
        this.wigs?.gather(car as T.Object3D, 0, .0032)
        grains.add(Grain.Straw, x + dx * t + nx * ahead + rx * side * right, y + .15 + .4 * random(), z + dz * t + nz * ahead + rz * side * right, start - dt * t,
          nx * carry + rx * out, 1.8 + (2.6 + 5.8 * fast) * power, nz * carry + rz * out, .07 + .10 * random(), 7 + 7 * random(), straws[Math.floor(random() * straws.length)], random(), y)
      }
    }
    from.x = x
    from.z = z
  }

  /** A blast, or a rotor that hangs over it: whatever grows inside a circle, torn off and thrown outward. much is 1 for a blast. */
  burst(x: number, z: number, reach: number, much: number, now: number) {
    const { fluff, land } = this, random = () => fluff.random(), grains = aloft.air?.grains, start = aloft.air?.seconds ?? 0, blast = much >= 1
    const n = blast ? 90 : Math.floor(much * 42 + random())
    for (let i = 0; i < n; i++) {
      const a = 6.2832 * random(), q = Math.sqrt(random()), px = x + Math.cos(a) * q * reach, pz = z + Math.sin(a) * q * reach, herbs = this.at(px, pz)
      if (!herbs) continue
      const go = (blast ? 5 + 9 * random() : 2 + 4 * random()) * (1.15 - q), up = blast ? 2 + 6 * random() * (1.1 - q) : .6 + 1.6 * random(), y = land.height(px, pz) + .25
      let best = 0
      for (let k = 1; k < species.length; k++) if (amounts[k] && herbs[k] > Math.max(.10, herbs[best] * +(best > 0))) best = k
      if (best) for (let k = light(species[best]) ? 5 : 2; k > 0; k--) fluff.toss(species[best], px + random() - .5, y, pz + random() - .5, Math.cos(a) * go * (.6 + random()), up * (.6 + .8 * random()), Math.sin(a) * go * (.6 + random()), now)
      if (grains && random() < (blast ? 1 : .5)) grains.add(Grain.Blade, px, y - .1, pz, start, Math.cos(a) * go * 1.4, up * 1.3, Math.sin(a) * go * 1.4, .04 + .08 * random(), 3 + 4 * random(), blades[Math.floor(random() * blades.length)], random(), y - .2)
    }
  }

  /** Now and then a gust takes a few seeds off a drift of clocks not far from here. */
  breathe(x: number, z: number, now: number, dt: number, time = 0) {
    // The great gust takes ten times as many.
    const late = behindFront(x + this.origin.x, z + this.origin.y, time), wall = late < 60
    this.calm -= dt * (wall ? 10 : 1)
    if (this.calm > 0) return
    const { fluff } = this
    this.calm = .10 + .12 * fluff.random()
    const a = 6.2832 * fluff.random(), r = 6 + 24 * fluff.random(), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, herbs = this.at(px, pz)
    if (!herbs) return
    const kind = herbs[13] > .25 ? 'clock' : herbs[5] > .3 ? 'cotton' : undefined
    if (kind) for (let k = 0; k < 5; k++) fluff.toss(kind, px + fluff.random(), this.land.height(px, pz) + .3, pz + fluff.random(), -.9, 1.2 + 2 * fluff.random(), -.4, now)
  }

  /** Leaves out of a bush that somebody drove through. */
  shake(x: number, y: number, z: number, vx: number, vz: number, colours: readonly number[], many: number) {
    const grains = aloft.air?.grains, start = aloft.air?.seconds ?? 0, random = () => this.fluff.random()
    if (grains) for (let i = 0; i < many; i++) {
      const a = 6.2832 * random(), out = 1 + 3.4 * random(), go = .2 + .6 * random()
      grains.add(Grain.Blade, x + Math.cos(a) * .5 * random(), y + .15 + .7 * random(), z + Math.sin(a) * .5 * random(), start, vx * go + Math.cos(a) * out, 1.6 + 5 * random(), vz * go + Math.sin(a) * out,
        .035 + .035 * random(), 5 + 5 * random(), colours[Math.floor(random() * colours.length)], random(), y)
    }
  }

  reset() { this.ways = new WeakMap(); this.calm = 0 }
}
