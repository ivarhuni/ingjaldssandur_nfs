import { makeTouch, massOf, touch, type Shell, type Touch } from './contact'
import type { ReactionMark } from './reaction-pose'

// Bumping is a small sport. Two cars that touch go by the rules of contact.ts;
// what a person at the wheel gets out of it is here: a good shove fills the
// bottle a little, one at the right moment a lot, and a hard hit spins the
// lighter car once round without taking the wheel from anybody. A race on one
// machine and the host of a network game both go through this one door.

/** A person's seat, as far as a bump is concerned. */
export interface BumpSeat {
  readonly player:Shell
  readonly assisted:boolean
  /** The bottle has just opened, a slide has just let go or the car has just landed: a shove now is a perfect one. */
  readonly charged:boolean
  nitro:number
  /** The last good shove of this driver, for whoever draws and sounds it. */
  shove:{count:number, age:number, perfect:boolean}
  /** How hard it was hit, 0 to 1, and from which side. */
  knocked(hit:number, side:number):void
}
/** Share of a whole bottle for a good shove and for a perfect one. */
export const shovePays = {good:.08, perfect:.28} as const
/** Once round over the road, and the driver keeps the wheel. */
export const whirlMark = ():ReactionMark => ({kind:'wobble', pose:'spin', soft:true})
const memory = makeTouch()

/**
 * One tick of two cars that overlap. seat tells whose car it is, if a person drives it.
 * whirl is called for the car that is spun round. Returns what happened, valid until the next call.
 */
export function bump<S extends Shell>(a:S, b:S, gap:number, sideways:number, overlap:number, dt:number, seat:(car:S) => BumpSeat | undefined, whirl:(car:S) => void):Touch {
  const one = seat(a), two = seat(b), offset = a.lateral - b.lateral
  const t = touch(a, b, gap, sideways, overlap, dt, car => !!(car === a ? one : two)?.assisted, memory)
  // Into the back of somebody it is the speed that counts, from beside every metre a second is a knock.
  const hit = t.hit * (t.kind === 'tail' ? .6 : 1) / 8, heavier = massOf(a.car) / massOf(b.car)
  one?.knocked(Math.min(1, hit / Math.sqrt(heavier)), -Math.sign(offset))
  two?.knocked(Math.min(1, hit * Math.sqrt(heavier)), Math.sign(offset))
  const by = t.shove === 1 ? one : t.shove === 2 ? two : undefined
  if (by) {
    const perfect = by.charged
    by.nitro = Math.min(1, by.nitro + (perfect ? shovePays.perfect : shovePays.good))
    by.shove.count++
    by.shove.age = 0
    by.shove.perfect = perfect
  }
  if (t.whirl) whirl(t.whirl === 1 ? a : b)
  return t
}
