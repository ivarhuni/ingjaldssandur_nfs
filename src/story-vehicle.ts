import type { Drive } from './types'

// One fixed step of a body, as the simulation left it: no time carried
// forward. tick counts the body's fixed steps from 1 and never goes back,
// so it can key per-tick rules (one touch, one wobble window). x, z and yaw
// are the stepped pose; vx and vz the world velocity in m/s; side the
// sideways slip in m/s, positive to the right (always 0 on RoamDrive);
// airborne is true only over an authored kicker (never on RoamDrive).
export type StoryStep = {
  tick:number
  x:number
  z:number
  yaw:number
  vx:number
  vz:number
  side:number
  airborne:boolean
}

// Called once after every fixed step a frame runs, in order, with the
// body's one StoryStep record. The record is refilled in place, so copy
// what you keep. A step that puts a blocked vehicle back on the road
// reports where it was put. A placement, or a frame that resets the
// vehicle, runs no step and calls nothing.
export type StepFeed = (step:Readonly<StoryStep>)=>void

// What a Saga chapter needs from the body it drives: RoamDrive, or the
// StoryChassis a chapter's story profile switches on. Both step on the
// shared fixed 120 Hz clock (src/fixed-clock.ts). x, z and yaw read the
// last step's pose carried forward by the time not yet simulated, not an
// interpolation between two steps, so they may lead the stepped state by up
// to speed ÷ 120 m. Write the pose only to place the vehicle: a write drops
// the carried time, and writing it every frame would stop the steps. The
// story may stop or re-place the vehicle and refill its boost.
export interface StoryVehicle {
  x:number
  z:number
  yaw:number
  speed:number
  steer:number
  nitro:number
  braking:boolean
  boosting:boolean
  readonly impact:number
  // StoryPlay.place marks a re-placed vehicle as recovered and idle.
  recovered:boolean
  // The latest step, read now: the same record the feed gets, refilled on
  // every read, so it also shows a placement or a speed the story set.
  readonly stepped:Readonly<StoryStep>
  // At most one listener; a consumer that needs several composes them.
  onStep?:StepFeed
  update(dt:number,input:Drive):void
}
