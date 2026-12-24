import * as T from 'three'
import { FordSplash } from './ford-splash'
import { activeGraphics } from './graphics'
import { PlainWater } from './sea-spray-plain'
import type { SkyLight } from './sky'
import type { Sea } from './sea-water'

// White water in the air over the sea: the crown of a boat that comes down, the
// sheets a hull throws to either side, the wall of a hard turn, the tail of a
// jet and the drops that run off when it flies. High draws it as torn heaps of
// lit water (src/ford-splash.ts), the rest as soft puffs (src/sea-spray-plain.ts).

const between = (a: number, b: number) => a + (b - a) * Math.random()

export class SeaSpray {
  readonly root = new T.Group()
  private readonly water: FordSplash | PlainWater
  private owed = 0
  private tail = 0
  private drips = 0
  private readonly at = new T.Vector3()
  private readonly ahead = new T.Vector3()
  private readonly right = new T.Vector3()

  constructor(private readonly sea: Sea, light: SkyLight) {
    this.root.name = 'Sea | spray'
    const shine = light === 'day' ? 1 : light === 'sunset' ? .92 : light === 'rain' ? .62 : .26
    const clear = new T.Color(light === 'day' ? 0xe6f5f6 : light === 'sunset' ? 0xffe5ce : light === 'rain' ? 0xc3dfe8 : 0x93c9ed)
    const seconds = { get value() { return sea.now } }
    this.water = activeGraphics().shader === 'high' ? new FordSplash(seconds, clear, shine, 'Wave') : new PlainWater(seconds, clear, shine)
    this.root.add(this.water.root)
  }

  /** Something heavy falls into the sea: a crown, a column that shoots up in its middle, and mist. force 0 to 1. */
  crown(x: number, z: number, radius: number, force: number, vx = 0, vz = 0, t = this.sea.now) {
    this.sea.splash(x, z, radius, -9 * force)
    const { water } = this
    // The great one goes up like a bomb. Those of every other landing stay below the roof, so that one sees where one goes.
    const y = this.sea.height(x, z, t), n = Math.round((26 + 54 * force) * (radius > 2 ? 1 : .7)), go = Math.hypot(vx, vz) || 1, tall = radius > 2 ? 1 : .62, thick = radius > 2 ? .95 : .72
    for (let i = 0; i < n; i++) {
      const a = Math.PI * 2 * (i + Math.random()) / n, c = Math.cos(a), s = Math.sin(a), behind = Math.max(0, -(c * vx + s * vz) / go)
      // What goes back towards the lens stays low, so that one sees the boat come out of its own crown.
      const out = between(3.2, 7.4) * (.45 + .75 * force), up = between(4.4, 10.5) * tall * (.35 + .75 * force) * (1 - .72 * behind)
      water.heap(x + c * radius * .8, y + .05, z + s * radius * .8, t + between(0, .05), c * out * (1 - .5 * behind) + vx * .8, up, s * out * (1 - .5 * behind) + vz * .8, between(.9, 1.5) * (.7 + .4 * force), between(.55, 1.05) * (.6 + .6 * force), thick, between(.04, .22))
    }
    for (let i = 0; i < n * .5; i++) water.heap(x + between(-.5, .5) * radius, y, z + between(-.5, .5) * radius, t + between(.05, .25), between(-1.6, 1.6) + vx * 1.12, between(6, 12.5) * tall * tall * (.3 + .75 * force), between(-1.6, 1.6) + vz * 1.12, between(1.1, 1.9), between(.5, 1.) * (.6 + .6 * force), thick, between(.08, .35))
    for (let i = 0; i < n * .35; i++) { const a = Math.random() * 6.28; water.heap(x, y + .3, z, t + between(0, .2), Math.cos(a) * between(1, 5) + vx * .9, between(1, 4) * force, Math.sin(a) * between(1, 5) + vz * .9, between(1.2, 2.0), between(1.0, 1.9), .22 * force, .95) }
    for (let i = 0; i < 380 * force; i++) { const a = Math.random() * 6.28, out = between(1, 11) * (.4 + .7 * force); water.bead(x + Math.cos(a) * radius, y + .1, z + Math.sin(a) * radius, t + between(0, .08), Math.cos(a) * out + vx * .5, between(3, 13) * (.4 + .7 * force), Math.sin(a) * out + vz * .5, between(.006, .020)) }
  }

  /**
   * One frame of a hull at speed. slip is how fast it slides to its right, wide half its width, fly
   * how high it is off the water: no water leaves a hull that flies.
   */
  hull(x: number, z: number, yaw: number, speed: number, slip: number, spin: number, half: number, wide: number, much: number, boost: boolean, dt: number, t: number) {
    const { water, sea } = this
    if (speed < 3 || dt <= 0) return
    const fx = Math.sin(yaw), fz = -Math.cos(yaw), power = T.MathUtils.smoothstep(speed, 3, 30) * much
    this.owed += dt * (24 + 78 * power)
    while (this.owed > 1) {
      this.owed--
      const back = Math.random() * dt
      for (const s of [-1, 1]) {
        // The outside of a turn throws the wall.
        const lean = Math.max(0, slip * s) * .10 + Math.max(0, -spin * s) * .55, force = power * (.55 + lean), along = between(-.1, .42) * half
        if (force < .12) continue
        const px = x - fx * speed * back + fx * along - fz * s * wide, pz = z - fz * speed * back + fz * along + fx * s * wide, y = sea.height(px, pz, t - back)
        const out = between(2.4, 6.4) * force, up = (between(1.4, 3.6) * force + lean * between(1.4, 5.2) * power) * (1 - .225 * Math.min(1, lean)), keep = speed * between(.18, .46)
        water.heap(px, y, pz, t - back, fx * keep - fz * s * out, up, fz * keep + fx * s * out, between(.55, 1.0) + lean * .25, between(.30, .62) * (.8 + .5 * lean), .60 + .22 * Math.min(1, lean), between(.06, .3))
        if (Math.random() < .35) water.heap(px, y, pz, t - back, fx * keep * .8 - fz * s * out * .7, up * 1.25, fz * keep * .8 + fx * s * out * .7, between(.8, 1.4), between(.6, 1.2), .22 + .2 * lean, between(.7, 1))
        for (let k = 0; k < 4; k++) water.bead(px, y + .05, pz, t - back, fx * keep - fz * s * out * between(.6, 1.9), up * between(.8, 1.9), fz * keep + fx * s * out * between(.6, 1.9), between(.004, .012))
      }
    }
    void boost
  }

  /** The tail of a water jet, from where it leaves the boat. */
  jet(from: T.Vector3, yaw: number, speed: number, throttle: number, boost: boolean, dt: number, t: number) {
    const { water } = this
    if (throttle < .05 || dt <= 0) return
    this.tail += dt * (boost ? 88 : 26 + 20 * throttle)
    const fx = Math.sin(yaw), fz = -Math.cos(yaw)
    while (this.tail > 1) {
      this.tail--
      const back = Math.random() * dt, push = speed - between(9, 15) * (boost ? 1.5 : 1), up = between(2.2, 4.4) * (boost ? 1.35 : .42 + speed * .012)
      const px = from.x - fx * speed * back, pz = from.z - fz * speed * back
      water.heap(px, from.y, pz, t - back, fx * push + between(-.8, .8), up, fz * push + between(-.8, .8), between(.6, 1.1) * (boost ? 1.25 : 1), between(.20, .38) * (boost ? 1.4 : 1), boost ? .74 : .56, between(.05, .35))
      for (let k = 0; k < 3; k++) water.bead(px, from.y, pz, t - back, fx * push + between(-2, 2), up * between(.7, 1.6), fz * push + between(-2, 2), between(.004, .012))
    }
  }

  /** Water that runs off a wet body in the air, or is shaken off on the sand. */
  drip(x: number, y: number, z: number, vx: number, vy: number, vz: number, wide: number, long: number, yaw: number, much: number, dt: number, t: number) {
    const { water } = this
    this.drips += dt * 260 * much
    const fx = Math.sin(yaw), fz = -Math.cos(yaw)
    while (this.drips > 1) {
      this.drips--
      const f = between(-.5, .5) * long, s = between(-1, 1) * wide
      water.bead(x + fx * f - fz * s, y + between(0, .7), z + fz * f + fx * s, t, vx * .9 - fz * s * between(.5, 3) * much, vy * .6 + between(0, 2.4) * much, vz * .9 + fx * s * between(.5, 3) * much, between(.004, .013))
      if (Math.random() < .06) water.heap(x + fx * f - fz * s, y, z + fz * f + fx * s, t, vx * .85, vy * .4 + 1, vz * .85, between(.4, .7), between(.2, .4), .5, between(.2, .6))
    }
  }

  /** One wheel through the shallows. */
  wheel(id: number, x: number, z: number, yaw: number, side: number, speed: number, deep: number, front: boolean, dt: number) {
    const { water, at, ahead, right } = this
    ahead.set(Math.sin(yaw), 0, -Math.cos(yaw)); right.set(Math.cos(yaw), 0, Math.sin(yaw))
    at.set(x, this.sea.height(x, z), z)
    water.wheel(id, at, ahead, right, side, Math.abs(speed), 0, dt, Math.min(1, deep * 3), front, .8)
  }

  flush() { this.water.flush() }
}
