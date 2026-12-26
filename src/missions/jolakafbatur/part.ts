import type { Vector3 } from 'three'
import type { VehicleModel } from '../../types'
import type { Hands } from '../../sub-hands'
import { clamp, mix, smooth } from '../../sub-make'

/** One of the four steps. It moves its things, and says where the lens is. */
export interface Part {
  /** The place it is in now, by name. Undefined is the valley itself. */
  readonly place:string|undefined
  /** In that place's own metres. */
  readonly eye:Vector3
  readonly aim:Vector3
  readonly fov:number
  /** What drives, while something does. */
  readonly driver?:VehicleModel
  readonly speed?:number
  /** Everything here is done. */
  readonly done:boolean
  /** Begins from the beginning. */
  enter():void
  update(dt:number,hands:Hands):void
  /** What shines, every frame. */
  light():void
  /** The way out, u from 0 to 1: from the picture play had up to the sky over the ridge. */
  leave?(u:number,eye:Vector3,aim:Vector3):void
  /** The way in: from the sky over the ridge to the picture play has. */
  arrive?(u:number,eye:Vector3,aim:Vector3):void
}
/** How wide the lens is where one place melts into the next. */
export const skyFov=48
/** Turns a view towards the sky, k from 0 to 1: yaw is the way it looks there (0 north, clockwise), tilt how high, lift how far it goes up. The tilt is fifteen degrees over the ridge of the place, so that the ridge stays in the lowest fifth of the picture. */
export function toSky(k:number,yaw:number,tilt:number,lift:number,eye:Vector3,aim:Vector3) {
  const x=aim.x-eye.x, y=aim.y-eye.y, z=aim.z-eye.z, far=Math.hypot(x,y,z)||1, y0=Math.atan2(x,-z), p0=Math.asin(clamp(y/far,-1,1)), u=smooth(k)
  const a=y0+Math.atan2(Math.sin(yaw-y0),Math.cos(yaw-y0))*u, p=mix(p0,tilt,u)
  eye.y+=lift*k*k;aim.set(eye.x+Math.sin(a)*Math.cos(p)*far,eye.y+Math.sin(p)*far,eye.z-Math.cos(a)*Math.cos(p)*far)
}
