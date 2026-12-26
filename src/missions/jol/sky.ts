import type { Object3D } from 'three'
import { aurora } from '../../aurora'
import type { Cloudscape } from '../../cloudscape'
import { smooth } from './route'

// A clear night. The northern lights sleep all the way home, and open once.

export const asleep = 0, dancing = .86, opens = 6

export class Sky {
  private t = -1
  /** 1 where the sky shows its clouds. Tonight there are none. */
  private clouded?: { value: number }
  constructor(scene: Object3D | null) {
    aurora.hold(asleep)
    scene?.traverse(o => { const scape = (o.userData.sky as { scape?: Cloudscape } | undefined)?.scape; if (scape) this.clouded = scape.seen.clouded })
    this.clear()
  }
  private clear() { if (this.clouded) this.clouded.value = 0 }
  /** From now on they open. Asked again, nothing changes. */
  open() { if (this.t < 0) this.t = 0 }
  /** As they stand when it is over, for a start further on. */
  wide() { this.t = opens; aurora.hold(dancing) }
  sleep() { this.t = -1; aurora.hold(asleep) }
  get much() { return smooth(this.t, 0, opens) }
  update(dt: number) {
    this.clear()
    if (this.t < 0 || this.t >= opens) return
    this.t = Math.min(opens, this.t + dt)
    aurora.hold(asleep + (dancing - asleep) * this.much)
  }
  dispose() {
    aurora.hold()
    if (this.clouded) this.clouded.value = 1
  }
}
