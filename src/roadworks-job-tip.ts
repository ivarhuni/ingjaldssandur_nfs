import * as T from 'three'
import type { Sight } from './calm-lens'
import type { Haul } from './roadworks-haul'
import type { Step, Work, Works } from './roadworks-works'
import { tipAt } from './roadworks-works'
import { roadSpot } from './roadworks-haul'

// The second step: the full lorry goes eighty metres back along the road, over
// on to the verge, and the earth slides out of its bed into a heap.

export class TipStep implements Step {
  private readonly behind: Sight = { eye: new T.Vector3(), aim: new T.Vector3(), fov: 48 }
  private readonly beside: Sight
  /** The middle of the heap, for the line on the ground. */
  readonly goal: { x: number, z: number }
  private after = 0
  constructor(private readonly works: Works, readonly haul: Haul) {
    const { ctx: { track }, site } = works, stop = roadSpot(track, haul.way.to, tipAt.lateral), eye = roadSpot(track, tipAt.station + 3.5, 4.2), aim = roadSpot(track, tipAt.station - 1, tipAt.lateral + .4), y = site.height(aim.x, aim.z)
    this.goal = { x: stop.x, z: stop.z }
    this.beside = { eye: new T.Vector3(eye.x, Math.max(y + 3.6, site.height(eye.x, eye.z) + 1.8), eye.z), aim: new T.Vector3(aim.x, y + 1.1, aim.z), fov: 46 }
    this.follow()
  }
  get root() { return this.haul.lorry.root }
  get cab() { return this.haul.lorry.cab }
  get sight() { return this.haul.state === 'goes' && this.haul.s < this.haul.far - 17 ? this.behind : this.beside }
  get wanted() { return this.haul.state !== 'rests' }
  get helps() { return this.wanted }
  get done() { return this.after > 1.4 }
  get power() { return Math.max(Math.abs(this.speed) / 4, this.haul.state === 'tips' ? .5 : 0) }
  get speed() { return this.haul.lorry.speed }
  get sound() { return { tracked: false, stone: this.haul.pours * .5, gravel: Math.max(this.haul.pours * .8, this.works.pour * .8) } }
  begin() { this.after = 0; if (this.haul.waits) this.haul.send(); this.follow() }
  private follow() {
    const { root, heading } = this.haul.lorry, s = Math.sin(heading), c = Math.cos(heading), { eye, aim } = this.behind, { x, y, z } = root.position
    // Behind it and a little to the side, high enough to see the line before it.
    eye.set(x - s * 12.5 - c * 3.4, y + 5.6, z + c * 12.5 - s * 3.4)
    eye.y = Math.max(eye.y, this.works.site.height(eye.x, eye.z) + 2)
    aim.set(x + s * 6, y + .8, z - c * 6)
  }
  /** The lorry goes by its own update; here is only who drives it. */
  update(dt: number, _work: Work) {
    this.follow()
    if (this.haul.state === 'rests') this.after += dt
  }
}
