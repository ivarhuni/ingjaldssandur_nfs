import type { Parts } from './parts'
import type { TrickMark } from './race-tricks'
import type { Color, Group, Object3D, Vector3, Vector4 } from 'three'
import type { ReactionMark } from './reaction-pose'
import type { BodyLoad } from './sprung-body'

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
 // The engine of a borrowed ride that sits in this car's place.
 voice?: 'quad'|'six'|'sled'
}
export interface Tune extends Parts {
 paint:string
 accent:string
 wing:boolean
 neon:boolean
 kit:'street'|'rally'|'turbo'
 /** The lightning of the painted Mazda, for the CX-30 alone (src/bolt-livery.ts). */
 bolt?:boolean
}
type LensPair = [halfSpan:number, height:number, z:number]
export interface Vehicle {
 root:Group // y up, local -Z points forward, +X right, contact patch y=0, meters
 // Positive-X lens positions in the local sprung frame.
 lamps:{
  frame:Group
  front:LensPair
  rear:LensPair
  // What it tows has tail lamps of its own, on a frame of its own.
  tow?:{frame:Object3D,rear:LensPair}
  exhaust:LensPair
  paint:Color
  halfWidth:number
  brake:boolean
  boosting:boolean
  // Radiance for rendering only. x = brake charge, y = warm headlights,
  // z = blue combustion, w = amber afterfire.
  emission:Vector4
  // The pattern and colour of the headlamps (vehicle-light.ts).
  kind?:'led'|'halogen'|'work'|'bike'
  // What is left of the white lamps when somebody else's is the one to follow (ridge-fog.ts). 1 where nothing is said.
  white?:number
  // The strips below the sills, when the owner has fitted some.
  sill?:number
 }
 resetMotion?:()=>void
 // Every moving part back as it was built, not just at rest as on Retry.
 renew?:()=>void
 update:(dt:number,speed:number,steer:number,brake:boolean,boost:boolean,motion?:boolean,twist?:number,gridRpm?:number,load?:BodyLoad)=>void
}
export interface VehicleModel extends Vehicle {
 /** Nothing of the field stays on it: no grass on its bonnet, no flowers. */
 clean?:boolean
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
 openSides?:true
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
 // Left out unless true, like itemBack.
 itemNext?:boolean // edge: the next pocket comes to the front
 itemHold?:boolean // fire button still down, timed by the host
 itemAuto?:boolean // this seat's device has no switch button, so the game switches
 shiftUp:boolean // edge (single simulation step)
 shiftDown:boolean
 reset:boolean // edge
}
// What a button or a key can be bound to: not the two states read from them.
export type DriveControl = Exclude<keyof Drive,'itemHold'|'itemAuto'>
// on: sideways with the tyres loaded, so a tap of the handbrake on a straight
// is none. tier is the spark earned so far; released counts the seconds since
// a slide with a spark ended, and releasedTier names that spark.
export interface SlideState {
 on:boolean
 tier:0|1|2|3
 released:number
 releasedTier:0|1|2|3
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
 // The loaded slide this car is in, when its own Race drives it. A rival
 // that follows a plain line has none.
 slide?:SlideState
 // A hit reaction and seconds since it began, mirrored from the items.
 reaction?:ReactionMark|null
 react?:number
 // A boosted seat's factor (src/handicap.ts), 1 for everyone else.
 readonly wind?:number
 // Engine speed, 900 to 7200, for a car that someone else drives on the network.
 rpm?:number
 // Yaw the picture adds to its own, so that dust and tracks leave where the tyres are drawn.
 attitude?:number
 // Beside the road (src/rough-body.ts): metres the wheels hang over the ground, what the
 // ground does to the springs in m/s², m/s upwards in flight, and 0 to 1 how far off the road.
 stand?:number // world height of the car's feet, only while it is off the road
 air?:number
 // What it does in the air over one of the great places (src/race-tricks.ts).
 trick?:TrickMark|null
 heave?:number
 climb?:number
 heath?:number
}
