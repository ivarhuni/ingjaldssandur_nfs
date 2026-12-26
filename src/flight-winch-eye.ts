import { MathUtils as M, type Vector3 } from 'three'
import type { FlightPlay } from './flight-play'
import { liftAt, liftSeconds } from './flight-routes'

// The winch eye (order 11): while the hook is out the lens hangs beside the
// helicopter, a man's reach from the two in the cabin, and looks down along the
// cable. It is mixed over the chase lens (src/flight-world-camera.ts) and goes
// round and under the rotor both ways, never through the blades or the tail.

/** Metres to the right of the middle and above the skids, and how far down it looks. */
const right=2.9,up=1.2
const wheel={fov:46,down:.84},lamb={fov:34,down:1.2}

/** 0: the chase lens. 1: the winch eye. */
export function winchEye(p:Pick<FlightPlay,'phase'|'goal'|'progress'>) {
  if(p.phase!=='drive' || p.goal.action!=='lift' || !p.progress)return 0
  const t=p.progress*liftSeconds
  return M.smoothstep(t,0,liftAt.eye)*(1-M.smoothstep(t,liftAt.clear,liftAt.home))
}

/** Moves the chase lens to the winch eye and back. Gives the field of view. */
export function hangBeside(p:FlightPlay,eye:Vector3,aim:Vector3,fov:number) {
  const s=winchEye(p)
  if(!s)return fov
  const {x,y,z,yaw}=p,look=p.goals.findIndex(g=>g.action==='lift')===p.target?wheel:lamb
  const ox=eye.x-x,oz=eye.z-z,from=Math.atan2(ox,-oz),turn=yaw+Math.PI/2-from
  // Down under the disc while it is still well outside of it.
  const a=from+Math.atan2(Math.sin(turn),Math.cos(turn))*s
  const reach=M.lerp(Math.hypot(ox,oz),right,s),high=M.lerp(eye.y-y,up,M.smoothstep(s,0,.8))
  eye.set(x+reach*Math.sin(a),y+high,z-reach*Math.cos(a))
  const side=right-5*Math.cos(look.down)
  aim.x=M.lerp(aim.x,x+side*Math.cos(yaw),s)
  aim.y=M.lerp(aim.y,y+up-5*Math.sin(look.down),s)
  aim.z=M.lerp(aim.z,z+side*Math.sin(yaw),s)
  return M.lerp(fov,look.fov,s)
}
