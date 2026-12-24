import type { Kitchen } from './bakery-kitchen'

/** The parts of the bread, in order. */
export const parts=['mix','knead','rise','shape','oven','feast'] as const
export type Part=typeof parts[number]
/** The key that does it now: held down, or left and right. Undefined while nothing waits for a hand. */
export type Ask='hold'|'sides'|undefined

/** One job in the bread. It borrows everything from the kitchen. */
export interface Station {
  readonly id:Part
  readonly done:boolean
  readonly ask:Ask
  /** Left and right go from one thing to another now. Everywhere else they are no work, and the hands go on helping. */
  readonly sides?:boolean
  /** Seconds without a key before the hands do it by themselves. Twenty unless said. */
  readonly patience?:number
  /** How far it has come, in its own measure: kept, so that whoever goes away and comes back finds his work as he left it. */
  readonly far?:number
  /** Its line has nothing to say any more: what it asks for is done. */
  readonly mute?:boolean
  /** Start of this part, with the things of the part before already on their way out; or, with far, where it was left. */
  begin(k:Kitchen,far?:number):void
  update(dt:number,k:Kitchen):void
  /** Its own things leave the table. */
  end?(k:Kitchen):void
}
export const ease=(t:number)=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const near=(from:number,to:number,rate:number,dt:number)=>to+(from-to)*Math.exp(-rate*dt)
