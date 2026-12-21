import type { Group, Vector3 } from 'three'
import type { ActorId, Cutscene, MarkId, Shot } from './cutscene'
import type { Pose, Stagehand } from './cutscene-camera'
import type { FieldContext } from './field'
import type { VehicleModel } from './types'

// What stands in front of the lens. A set owns its props, places its actors on
// the scene's marks and redraws itself for any scene time.
export interface SceneSet extends Stagehand {
  readonly root:Group
  /** The vehicle the player gets. Its pose at total is the hand-off mark. */
  readonly driver:VehicleModel
  /** Pose everything for scene time t. `dt` only turns wheels. */
  frame(t:number,dt:number,shot:Shot,taps:SceneTaps,eye:Vector3):void
  /** Speed of the hand-off vehicle, for the chase lens and the engine. */
  speed(t:number):number
  dispose?():void
}
/** Seconds since each seat last pressed. */
export type SceneTaps = Readonly<Record<'aron'|'joi',number>> & {
  /** Scene seconds of every accepted press, for tappedActs and authored windows. */
  readonly history?:Readonly<Record<'aron'|'joi',readonly number[]>>
}
export const noTaps:SceneTaps={aron:Infinity,joi:Infinity}
/** `own` is the vehicle a chapter has already built: an opening in the
 *  chapter's world must move that one, so nothing changes at the hand-off. */
export type SetBuilder = (ctx:FieldContext,scene:Cutscene,own?:VehicleModel)=>SceneSet

export interface MarkPoint { x:number, z:number, yaw:number }
export type Marks = Partial<Record<MarkId,MarkPoint>>

/** Where a vehicle on rails is: from rest at `launch` to `speed` at `at`,
 *  leaving the line hard and then settling, and level from there on. */
export interface Rail { launch:number, at:number, speed:number, jump:number }
const jumpSeconds=1.3
export function railSpeed({launch,at,speed,jump}:Rail,t:number) {
  const age=t-launch
  if(age<=0)return 0
  if(age<jumpSeconds)return jump*age/jumpSeconds
  const rest=Math.max(.01,at-launch-jumpSeconds)
  return jump+(speed-jump)*Math.min(1,(age-jumpSeconds)/rest)
}
export function railDistance(rail:Rail,t:number) {
  const {launch,at,speed,jump}=rail
  const age=t-launch
  if(age<=0)return 0
  const first=Math.min(age,jumpSeconds)
  let s=jump*first*first/(2*jumpSeconds)
  if(age<=jumpSeconds)return s
  const rest=Math.max(.01,at-launch-jumpSeconds), mid=Math.min(age-jumpSeconds,rest)
  s+=jump*mid+(speed-jump)*mid*mid/(2*rest)
  return s+Math.max(0,age-jumpSeconds-rest)*speed
}

/** Rest a vehicle on the ground the way the drive does (src/story.ts). */
export function settle(model:VehicleModel,ground:(x:number,z:number)=>number,x:number,z:number,yaw:number):Pose {
  const dx=Math.sin(yaw),dz=-Math.cos(yaw)
  const front=-model.axles.front,rear=model.axles.rear
  const f=ground(x+front*dx,z+front*dz),b=ground(x-rear*dx,z-rear*dz)
  const slope=ground(x-dz,z+dx)-ground(x+dz,z-dx)
  const y=(b*front+f*rear)/(front+rear)+.023
  model.root.position.set(x,y,z)
  model.root.rotation.set(Math.atan2(f-b,front+rear),-yaw,Math.atan2(slope,2),'YXZ')
  return {x,y,z,yaw}
}

export const isVehicle=(id:MarkId|ActorId)=>id==='car'||id==='rival'
