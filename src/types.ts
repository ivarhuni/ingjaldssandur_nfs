import type { Parts } from './parts'
import type { Color, Group, Vector3, Vector4 } from 'three'
import type { ReactionMark } from './reaction-pose'

export interface Car {
 id: 'cx30'|'volvo'|'massey'|'massey-rally'|'massey-rod'|'massey-super'|'massey-max'|'lancer'|'legacy01'|'legacy03'|'corolla'|'cx3'|'rover'|'motorbike'|'lundi'|'toggi'
 make: string
 model: string
 year: number
 paint: string // css hex
 accent: string
 topSpeed: number // km/h
 acceleration: number // base m/s²
 grip: number // ~1
}
export interface Tune extends Parts {
 paint:string
 accent:string
 wing:boolean
 neon:boolean
 kit:'street'|'rally'|'turbo'
}
type LensPair = [halfSpan:number, height:number, z:number]
export interface Vehicle {
 root:Group // y up, local -Z points forward, +X right, contact patch y=0, meters
 // Positive-X lens positions in the local sprung frame.
 lamps:{
  frame:Group
  front:LensPair
  rear:LensPair
  exhaust:LensPair
  paint:Color
  halfWidth:number
  brake:boolean
  boosting:boolean
  // Radiance for rendering only. x = brake charge, y = warm headlights,
  // z = blue combustion, w = amber afterfire.
  emission:Vector4
 }
 resetMotion?:()=>void
 update:(dt:number,speed:number,steer:number,brake:boolean,boost:boolean,motion?:boolean,twist?:number,gridRpm?:number)=>void
}
export interface VehicleModel extends Vehicle {
 // Metres at rest. Positive Z points towards the rear bumper.
 axles: {front:number, rear:number, radius:number, rearTyre?:{x:number, width:number}}
 makeGhost?:()=>Pick<Vehicle,'root'|'update'>
}
export interface TrackFrame {
 position:Vector3
 forward:Vector3
 right:Vector3
 curvature:number // signed 1/radius, positive for right turns
}
export interface Track {
 lat:number
 lon:number
 id:string
 name:string // farm
 title:string // unique race nickname
 description:string
 difficulty:1|2|3
 laps:number
 length:number // metres per lap or projected distance on the open stage
 width:number // full road width in m
 seed:number
 theme:'coast'|'falls'|'valley'|'pass'|'river'|'ruins'|'meadow'
 // Circuits wrap. The open stage has a graded approach and exit. Right = ( -forward.z,0,forward.x )
 // Without out the result owns fresh vectors. With out all four fields are overwritten.
 at:(distance:number,out?:TrackFrame)=>TrackFrame
}
export interface Drive {
 steer:number // [-1,1] right positive
 throttle:number // all pedals 0..1 pressed
 brake:number
 clutch:number
 boost:boolean
 handbrake:boolean
 item?:boolean // consume held power on press, never on repeated ticks
 itemBack?:boolean // rear aim sampled with the item press
 shiftUp:boolean // edge (single simulation step)
 shiftDown:boolean
 reset:boolean // edge
}
export interface Racer {
 car:Car
 distance:number // total along track, 0 at start line
 lateral:number // m, positive right
 speed:number // m/s
 yaw:number // relative to road radians, positive nose to right
 steer:number // -1..1
 brake:boolean
 boost:boolean
 finished:number|null // seconds
 // A hit reaction and seconds since it began, mirrored from the items.
 reaction?:ReactionMark|null
 react?:number
}
