// The one word between the wheels and the world that answers. Whatever drives in
// the valley (RoamDrive, StoryChassis) asks here before it takes a step; when
// there is no world that answers, as in the tests and in a race, nothing changes.
// Pure: no three.js and no DOM.

/** Where a machine would be after this step, and how fast. The world may write another answer into it. */
export interface CrashStep { x: number, z: number, yaw: number, vx: number, vz: number, /** 0 to 1: how hard it was hit in this step. */ hit: number, /** It flies: the river underneath does not wet it. */ air?: boolean }
export interface CrashGuard {
  /** True when the step was changed and must be taken as it is written now. */
  step(body: object, step: CrashStep, dt: number): boolean
  /** The machine is put somewhere else (src/rescue-call.ts): no flight of its own drags it back. */
  moved?(body: object): void
  /** Nobody drives it any more: it stands in nothing's way. */
  retired?(body: object): void
}
export const crash: { guard?: CrashGuard } = {}
export const crashStep = (): CrashStep => ({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0, hit: 0 })
