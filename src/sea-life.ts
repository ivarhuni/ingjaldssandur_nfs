import * as T from 'three'
import type { Car } from './creatures/flock'
import { Seals } from './creatures/seals'
import { Whale } from './creatures/whale'
import { Dolphins } from './sea-dolphins'
import type { SeaDrive } from './sea-drive'
import type { SeaSpray } from './sea-spray'
import type { Sea } from './sea-water'
import type { SkyLight } from './sky'

// Whoever lives out there: seals on their skerry, dolphins and a humpback
// far off, each in its own corner of the bay. Nobody comes along with a boat, and
// nobody ever gets near enough to touch one.

export interface LifeSpots { skerry: { x: number, z: number }, whale: { x: number, z: number }, dolphins: { x: number, z: number } }

export class SeaLife {
  readonly root = new T.Group()
  readonly dolphins: Dolphins
  private readonly seals: Seals
  private readonly rocks: { x: number; y: number; z: number; ax: number; az: number; nx: number; nz: number }
  private readonly whale: Whale
  private readonly car: Car = { x: 0, z: 0, vx: 0, vz: 0, speed: 0, half: 3, wide: 1.4, tall: 2, noseX: 0, noseZ: -1, led: true, loose: true }
  private readonly cars: Car[] = [this.car]
  private readonly eye = new T.Vector3()

  constructor(private readonly sea: Sea, light: SkyLight, spots: LifeSpots, private readonly spray: SeaSpray | undefined, sound?: (what: 'plip', gain: number, away: number) => void) {
    this.root.name = 'Sea | life'
    const { skerry, whale, dolphins } = spots
    this.rocks = { x: skerry.x, y: .55, z: skerry.z, ax: .92, az: .39, nx: -.39, nz: .92 }
    this.seals = new Seals(this.rocks, light, 4711)
    this.whale = new Whale({ x: whale.x, z: whale.z, ax: -1, viewX: whale.x, viewZ: whale.z + 380 }, light, 97)
    this.dolphins = new Dolphins(sea, dolphins.x, dolphins.z, (x, z, force, near) => { if (near < 60) spray?.crown(x, z, .55, force); else sea.splash(x, z, .8, -2); if (near < 45) sound?.('plip', .8, near) })
    this.root.add(this.seals.root, this.whale.root, this.dolphins.mesh)
  }

  update(dt: number, boat: SeaDrive | undefined, at: { x: number, z: number, vx: number, vz: number }, t: number) {
    const { car, sea, rocks } = this
    car.x = at.x; car.z = at.z; car.vx = at.vx; car.vz = at.vz; car.speed = Math.hypot(at.vx, at.vz)
    if (car.speed > .5) { car.noseX = at.vx / car.speed; car.noseZ = at.vz / car.speed }
    // The seals swim in the sea as it stands around their rock.
    rocks.y += (sea.height(rocks.x + rocks.nx * 7, rocks.z + rocks.nz * 7, t) - rocks.y) * Math.min(1, dt * 5)
    const near = (x: number, z: number, r: number) => (x - at.x) ** 2 + (z - at.z) ** 2 < r * r
    this.seals.root.visible = near(rocks.x, rocks.z, 420)
    if (this.seals.root.visible) this.seals.step(dt, this.cars)
    this.whale.step(dt, this.cars)
    this.dolphins.update(dt, boat, t, this.eye.set(at.x, 2, at.z))
  }
}
