import * as T from 'three'
import type { Sight } from './calm-lens'
import type { RockPiece } from './rock-body'
import { DigControl } from './roadworks-dig'
import { bigDigger, reachLeast, reachMost } from './roadworks-digger'
import type { Haul } from './roadworks-haul'
import { bedRoom } from './roadworks-lorry'
import { DigShift, type Bed } from './roadworks-shift'
import { FrontRow } from './roadworks-sights'
import type { Step, Work, Works } from './roadworks-works'

// The first step: the big digger takes the slide off the road, four buckets on
// the lorry, and the boulders in it fall apart under the hammer.

/** Where it stands, and the boulders: metres along the site and across it. */
export const digAt = { u: 10.6, v: 11.0 } as const
const bouldersAt = [{ u: 17.6, v: 13.2, wide: .95, deep: .82, tall: .8, column: .7, seed: 7 }, { u: 16.9, v: 9.5, wide: .9, deep: .8, tall: .78, column: .7, seed: 25 }] as const
/** It is a heavy machine and takes its time, but no bucket keeps a child waiting for twenty seconds. */
const calm = .68
/** How far to both sides it digs, and how much further it reaches for a piece of rock; round to the lorry it swings over the right. */
const arc = [-.40, .52] as const, spare = .7, round = 1.95

export class DigStep implements Step {
  readonly dig: DigControl
  readonly shift: DigShift
  /** At the edge of the pit, on the side away from the lorry. */
  private readonly row: FrontRow
  get sight(): Sight { return this.row.sight }
  private boulders: RockPiece[]
  private readonly middle = new T.Vector3()
  private readonly box: Bed = { x: 0, z: 0, rim: 0, radius: .8 }
  private full = 0
  constructor(private readonly works: Works, readonly haul: Haul) {
    const { site, along } = works, f = site.field
    this.dig = new DigControl(site, f.worldX(digAt.u, digAt.v), f.worldZ(digAt.u, digAt.v), along)
    this.dig.rocks = works.rocks
    works.rocks.shy = this.dig.digger.root.position
    works.rocks.room = reachLeast * bigDigger + .5
    works.rocks.bed(this.dig.digger.root, this.dig.digger.shell)
    this.dig.most = .92
    this.dig.over = haul.over
    this.boulders = this.stones()
    const base = this.dig.digger.root.position.y
    this.shift = new DigShift(this.dig, {
      // The road itself stays.
      floor: (x, z) => Math.min(base, f.old(x, z)) + .02,
      arc,
      rest: along + 1,
      bed: () => {
        if (!haul.waits || haul.full) return undefined
        haul.bed(this.middle)
        this.box.x = this.middle.x; this.box.z = this.middle.z; this.box.rim = this.middle.y
        return this.box
      },
      // After the first bucket the one lies bare, after the third the other.
      boulder: () => this.stone(haul.buckets),
    })
    this.dig.limit = this.shift.plan.floor
    this.dig.tipped = () => { haul.buckets++ }
    this.dig.struck = () => { works.hit('thunk', 1.2); works.ctx.impact?.('landing', .5, { pan: 0, distance: 9 }) }
    works.ctx.root.add(this.dig.digger.root)
    works.above(this.dig.digger.root)
    const { x, z } = this.dig.digger.root.position
    this.row = new FrontRow(this.shift, (x, z) => site.height(x, z), { x, z, far: reachMost * bigDigger, from: along + arc[0] - spare, to: along + round }, this.dig.digger.root.position, -1, { ...works.at(17.6, 11), look: along })
  }
  private stone(buckets: number) {
    const mine = buckets < 1 ? undefined : this.boulders[buckets < 3 ? 0 : 1], { rocks } = this.works
    return mine && (rocks.pieces.includes(mine) ? mine : rocks.pieces.find(p => p.rock === mine.rock && p.tough))
  }
  get root() { return this.dig.digger.root }
  get cab() { return this.dig.digger.cab }
  get wanted() { return !this.haul.full || this.dig.mode !== 'free' }
  readonly together = true
  /** The second of two backs the lorry up to the digger. */
  get helps() { return this.haul.state === 'comes' }
  get done() { return this.full > 1.2 }
  get power() { return Math.max(this.dig.strain * .8, .25 * this.dig.whine) }
  get speed() { return 0 }
  get sound() { return { tracked: true, stone: this.dig.strain * .7, gravel: this.works.pour * .8 } }
  /** Metres it reaches at most, for whoever sets something down beside it. */
  readonly reach = 7 * bigDigger
  begin() {
    const { works, dig, haul } = this
    this.full = 0
    works.at(digAt.u, digAt.v, dig.digger.root.position)
    dig.digger.equip('bucket', true)
    dig.digger.box.empty()
    dig.digger.look = dig.digger.heading = works.along
    dig.settle()
    haul.stand('digger', 0, works.ctx.pedals?.() ? 15 : 0); haul.stay = true
    haul.listen()
    this.off = 3
    this.shift.again()
    this.row.begin()
  }
  update(dt: number, { pace, steer }: Work) {
    const over = this.haul.full && this.dig.mode === 'free'
    if (over) this.fold(dt); else this.shift.update(dt * pace * calm, steer)
    this.row.update(this.haul.lorry.load + this.dig.full > bedRoom * .95, () => this.stone(this.haul.buckets + 1))
    this.full = over ? this.full + dt : 0
  }
  private off = 3
  /** Its work is done: the arm goes up from the lorry's bed, round, and rests before it. */
  fold(dt: number) {
    const { dig, works } = this
    if (dt > 0) this.off = dig.lead(dt, works.along - .3, 4.8, this.off > .9 ? Math.max(4.3, dig.digger.y) : 2.3, -.5, 2.4)
  }
  private stones() { const { site: { field: f }, rocks } = this.works; return bouldersAt.map(b => rocks.add(b, f.worldX(b.u, b.v), f.worldZ(b.u, b.v), .3, b.seed)) }
  /** The slide has been laid out anew: the boulders lie in it again. */
  renew() { if (!this.boulders.every(b => this.works.rocks.pieces.includes(b))) this.boulders = this.stones() }
}
