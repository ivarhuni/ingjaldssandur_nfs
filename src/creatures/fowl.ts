import { birdRow } from './coats'
import { lots } from './flock'
import { Bird } from './wing'

// The few birds of a course: a pair of ravens that rides the wind high over a
// cliff, a pair of gulls far out over the shore. They glide, they are silent, and
// they take no notice of anybody. They belong to the clock of the race and rewind
// with it.

export interface Party {
  readonly kind: 'raven' | 'gull'
  readonly birds: Bird[]
  /** Its middle, and how far from there a lens may be to see any of it. */
  readonly x: number
  readonly z: number
  readonly reach: number
  step(dt: number): void
  reset(): void
}

/** Larger than life: they have to be seen from the seat of a car. */
const larger = { gull: 1.3, raven: 1.25 }
const way = [0, 0, 0, 0]

/** A pair that rides one thermal. */
export class Thermal implements Party {
  readonly birds: Bird[]
  readonly reach = 520
  private clock = 0
  private readonly floor: number
  constructor(height: (x: number, z: number) => number, readonly kind: Party['kind'], readonly x: number, readonly z: number, private readonly high: number, private readonly wide: number, count: number, private readonly seed: number) {
    this.floor = height(x, z)
    this.birds = Array.from({ length: count }, (_, i) => new Bird((i * .618 + .31) % 1, birdRow(kind), larger[kind]))
    this.reset()
  }
  reset() {
    this.clock = 60 * lots(this.seed)()
    this.birds.forEach((b, i) => { b.fresh = true; b.wing = 1; this.at(b, i); b.x = way[0]; b.y = way[1]; b.z = way[2]; b.yaw = way[3] })
  }
  private at(b: Bird, i: number) {
    const { clock: t, wide, high } = this, round = this.seed % 2 ? 1 : -1
    const r = wide * (.75 + .5 * b.seed) * (1 + .15 * Math.sin(t * .11 + i)), a = round * t * 8.2 / r + i * 2.4 + b.seed * 2
    way[0] = this.x + Math.sin(a) * r + 9 * Math.sin(t * .05 + i)
    way[2] = this.z + Math.cos(a) * r + 9 * Math.cos(t * .043)
    way[1] = this.floor + high * (1 + .25 * b.seed) + 3.5 * Math.sin(t * .17 + i * 2)
    way[3] = a + round * Math.PI / 2
  }
  step(dt: number) {
    if (!(dt > 0)) return
    dt = Math.min(dt, .1)
    this.clock += dt
    this.birds.forEach((b, i) => {
      this.at(b, i)
      b.sweep = .05
      b.fly(way[0], way[1], way[2], dt, 6)
      b.flap = Math.sin(this.clock * .55 + i * 2.1) > .72 ? .9 : .04
      b.haste = 1
      b.look = .5
    })
  }
}
