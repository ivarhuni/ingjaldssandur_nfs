import type { FieldContext } from './field'
import type { Drive } from './types'

// What the players do with their hands, told the same way for one and for two.
// Held W does all the work; A and D steer a little. The second seat's W does
// the other half of the same work, and nobody waits for it.

/** Two at once: how much faster the work goes than with one. */
export const briskest=1.35
export class Hands {
  steer=0
  /** Who holds W: the first seat, the second one. */
  first=false;second=false
  /** Two sit here. */
  pair=false
  /** They have the pedals: no film and no travel. */
  playing=false
  /** Seconds since anybody held W. Films and travels do not count. */
  still=0
  /** How fast the work goes: 0, 1 for one, more for two, .5 when nobody has touched it for twenty seconds. */
  pace=0
  constructor(private readonly ctx:FieldContext) {}
  read(input:Drive,dt:number,playing=true) {
    const seats=this.ctx.seats?.(), d=seats?.driver??input, h=seats?.helper
    this.pair=!!h;this.playing=playing
    this.first=playing&&d.throttle>.3;this.second=playing&&!!h&&h.throttle>.3
    this.steer=playing?Math.abs(d.steer)>.1||!h?d.steer:h.steer:0
    if(this.first||this.second)this.still=0
    else if(playing)this.still+=dt
    this.pace=!playing?0:this.first&&this.second?briskest:this.first||this.second?1:this.still>20?.5:0
    return this
  }
}
