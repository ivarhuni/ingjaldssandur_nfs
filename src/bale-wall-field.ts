import { edgeReach, noseAhead, PopField, type PopRacer, type PopSite } from './piece-pop'

// The wall of bales, as a thing one knows about: where its bales stand, which
// have gone, and what a rival may do to it. Pure presentation, like every pop
// (piece-pop.ts): no car is slowed, no simulation reads it.

/** One stack of bales on their flat ends, and how it is wrapped: tape bursts, plain film bounces. */
export interface Stack { readonly lateral: number, readonly high: number, readonly taped: boolean }

/** Metres from the middle of one stack to the next: a bale and a hand's breadth. */
const pitch = 1.38
export const baleHalf = .675, baleHigh = 1.2

/**
 * The stacks of a wall across a road this wide, from left to right. The taped
 * ones close the road from edge to edge, three high with a gap in the row here
 * and there like the top of a castle. Two more in plain film stand on the grass
 * at either end where there is level ground for them.
 */
export function wallStacks(width: number, level: (lateral: number) => boolean): Stack[] {
  const half = width / 2 + edgeReach - baleHalf, n = Math.floor(2 * half / pitch) + 1, out: Stack[] = []
  const at = (i: number) => (i - (n - 1) / 2) * (2 * half / (n - 1))
  for (let i = 0; i < n; i++) out.push({ lateral: at(i), high: i % 5 === 1 || i % 5 === 3 ? 2 : 3, taped: true })
  for (const side of [-1, 1]) for (let k = 1; k <= 2; k++) {
    const lateral = side * (half + k * pitch + .12)
    if (!level(lateral + side * baleHalf)) break
    out.push({ lateral, high: k === 1 ? 4 : 2, taped: false })
  }
  return out
}

/** How many stacks must be left standing for the people who still come. */
const kept = 6
/** Half the width a person coming up keeps for himself: his own bales. */
const own = 3.4

/**
 * Rivals who come first burst their own holes too, but never the last of the
 * wall and never the piece straight before a person: there the bales hop over
 * them instead.
 */
export class WallField extends PopField {
  constructor(private readonly round: number, readonly station: number, readonly stacks: readonly Stack[]) {
    const site: PopSite = { start: station - baleHalf - noseAhead, end: station + baleHalf, across: true,
      units: stacks.map(({ lateral }, index) => ({ station, lateral, reach: baleHalf, index })) }
    super(round, [site])
  }

  /** Taped stacks that stand. */
  get left() {
    let n = 0
    for (let i = 0; i < this.stacks.length; i++) if (this.standing[i] && this.stacks[i].taped) n++
    return n
  }

  override yields(s: number, bursting: number, racers: readonly PopRacer[], humans?: ArrayLike<number>) {
    // Nobody comes who would find it gone before it stands again.
    if (!super.yields(s, bursting, racers, humans)) return false
    if (this.left < kept + 3) return true
    const L = this.round, me = racers[bursting]
    for (let h = 0; h < racers.length; h++) {
      if (h === bursting || !(humans ? humans[h] : h === 0)) continue
      const ahead = ((this.station - racers[h].distance) % L + L) % L
      if (ahead < 420 && Math.abs(racers[h].lateral - me.lateral) < own) return true
    }
    return false
  }
}
