import { pieceCues } from './set-piece-cues'
import type { Studio } from './sound-studio'
import type { Track } from './types'

// The sound twin of the striped tape: one small bell for a thing the car will
// burst, once, when it is 25 m ahead.
export const tingReach = 25

export class Tings {
  private readonly at:readonly number[]
  private previous = NaN
  constructor(private readonly track:Track, cues = pieceCues(track)) {
    this.at = cues.filter(c => c.name === 'burst' || c.name === 'skittles').map(c => c.at - tingReach)
  }
  // Whether the car came within reach of one since the last frame. A seek, a
  // reset or a car going backwards rings nothing.
  update(distance:number, speed:number, dt:number) {
    const {length} = this.track, last = this.previous
    this.previous = distance
    const moved = distance - last
    if (!(moved > 0) || moved > speed * dt * 1.5 + 1) return false
    return this.at.some(at => Math.floor((distance - at) / length) > Math.floor((last - at) / length))
  }
}

// -30 LUFS for a new player: there to be noticed, never to be minded.
export function ting(s:Pick<Studio, 'note'>, out:AudioNode, t:number, pan = 0) {
  s.note(out, t, 'sine', 1760, .62, .062, pan, .002)
  s.note(out, t, 'sine', 1760 * 2.76, .2, .018, pan, .001)
}
