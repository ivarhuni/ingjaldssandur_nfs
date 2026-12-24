import type { FieldContext } from '../../field'
import { tidy } from '../../meadow-tidy'
import { lapLength, spotAt, type Pit } from './course'
import { Crowd } from './crowd'
import { Dress } from './dress'
import { EveningLight } from './evening-light'
import { Pack } from './pack'
import { PitGround } from './pit-ground'
import { Roost } from './roost'
import { Flock } from './flock'

/** Everything that stands and moves in the pit. */
export class World {
  readonly ground: PitGround
  readonly pack: Pack
  readonly dress: Dress
  readonly crowd: Crowd
  readonly roost: Roost
  readonly flock: Flock
  readonly evening: EveningLight
  private readonly lawns: readonly (() => void)[]
  constructor(ctx: FieldContext, readonly pit: Pit) {
    this.ground = new PitGround(pit)
    this.pack = new Pack(pit)
    this.dress = new Dress(pit, this.pack.bikes.texture)
    this.crowd = new Crowd(pit, this.dress.keep)
    this.roost = new Roost(ctx.track, pit)
    this.flock = new Flock(pit)
    ctx.root.add(this.ground.root, this.pack.root, this.dress.root, this.crowd.root, this.roost.root, this.flock.root)
    ctx.prepareCraft?.(this.pack.root)
    this.evening = new EveningLight(ctx.root)
    this.lawns = cleared(pit)
  }
  release() { this.evening.release(); this.roost.release(); for (const lawn of this.lawns) lawn() }
}
/** No bush of the meadow stands where the diggers have been. The lanes in the middle of the pit come last. */
function cleared(pit: Pit) {
  return Array.from({ length: Math.floor(lapLength / 10) }, (_, i) => { spotAt(i * 10, 0, spot); return { x: spot.x, z: spot.z, hem: pit.hem(spot.x, spot.z) } })
    .sort((a, b) => a.hem - b.hem).map(({ x, z }) => tidy.keep(x, z, 9))
}
const spot = { x: 0, z: 0, fx: 0, fz: 0 }
