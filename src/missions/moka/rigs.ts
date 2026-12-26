import type * as T from 'three'

// The machines of the mission: only how they look and move. Who drives them stands in loaders.ts, drive.ts, tip.ts and spread.ts.
// The nose is at -z, y 0 is the ground, metres. metres is how far it rolled in this step; call update once a frame.
// Whatever somebody hangs on a machine is his own: dispose() gives back only what the machine itself made.

export interface Rig {
  readonly root: T.Group
  /** Where a hero sits, looking along -z: the top of the cushion. */
  readonly seat: T.Object3D
  /** Wheels turn by the way they went; springs and habits run. */
  update(dt: number, metres: number, steer: number): void
  dispose(): void
}
/** 1.1 m long, .9 wide, 1.2 high, the bucket 1.15 wide in front. */
export { LittleLoader } from './rigs-loader'
/** 9 m long, 3.1 wide, 4 to the roof of the cab, wheels 1.6. The bed's hinge is at the tail (+z). */
export { BigLorry } from './rigs-lorry'
/** Light in the cab for whoever sits in it, so that his face reads with the sun behind him: once, while loading. */
export { cabLight } from './rigs-kit'
/** The wagon behind the Massey: a tub as long as the tractor, two beaters at the tail (+z). The drawbar's eye is at z -3.1, y .55. */
export { Spreader } from './rigs-spreader'
