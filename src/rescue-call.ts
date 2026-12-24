// How anybody calls the coast guard. TF-LÓA comes when a machine is in
// trouble: the river, a lake, too far out at sea, upside down, stuck, over an
// edge, or simply when somebody asks. The show itself is src/rescue-show.ts.
//
// The rule that makes it fit every mode: the caller puts its vehicle where it
// should come back to AT ONCE, standing still, and says where it came from.
// The game underneath is already right; what the players see is brought there
// by the helicopter. The show moves only the model and the lens, inside
// ctx.draw, and gives both back exactly where the mode has them.

/** water becomes river, lake or sea by itself. call is the button that asks for the road. */
export type RescueWhy='water'|'river'|'lake'|'sea'|'capsized'|'stuck'|'cliff'|'edge'|'call'

/** The way she is brought up. Left out, the place and the situation choose. */
export const rescueWays=['hook','magnet','net','cup'] as const
export type RescueWay=typeof rescueWays[number]

/** Where the trouble is, in metres and radians of the valley. */
export interface RescueSpot {
  x:number, z:number, yaw:number
  /** Left out, she lies in the water or on the ground there. */
  y?:number
  /** How she was moving, m/s. A machine that ran into the river flies on into it. */
  vx?:number, vz?:number
  pitch?:number, roll?:number
}
export interface RescueCall {
  why:RescueWhy
  from:RescueSpot
  way?:RescueWay
  /** What the helicopter lifts, when ctx.draw is not told of a driver. */
  vehicle?:import('./types').VehicleModel
  /** She stands where she belongs and the players have her back. */
  then?():void
}

// A drive that knows nothing of the world it is drawn in (RoamDrive, the
// story's chassis) puts its call on the air; the show of the field that is
// open hears it with the next picture. An old call nobody heard is forgotten.
let waiting:{call:RescueCall}|undefined
// The first call between two pictures counts: a drive that has just gone into
// the river is often put on its mark by its mission in the same breath.
export function mayday(call:RescueCall) { waiting??={call} }
/** The same for something that drives, from where it is now. Call it before moving it. */
export function maydayFrom(why:RescueWhy,run:{x:number,z:number,yaw:number,speed:number}) {
  mayday({why,from:{x:run.x,z:run.z,yaw:run.yaw,vx:Math.sin(run.yaw)*run.speed,vz:-Math.cos(run.yaw)*run.speed}})
}
/** How often any race has put its player back on the road. For the excursions of the story, which run a race of their own. */
export const hops={count:0}
export function heard():RescueCall|undefined {
  const call=waiting?.call
  waiting=undefined
  return call
}
