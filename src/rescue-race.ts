import * as T from 'three'
import type { FieldContext } from './field'
import { heard, hops } from './rescue-call'

// The quick way back, for where nobody can wait for TF-LÓA: races, the drift
// course, the story's own races. The game has already put the car on the road
// again; the picture takes it there in one low, even arc instead of a jump cut.
// Looks only: the race runs on underneath and the wheels answer all the while.

const {smootherstep,clamp}=T.MathUtils
/** Seconds from the call to the road. */
export const quickReturn=1.1

interface Slot {
  /** Seconds since it left, or undefined while it stands on its own wheels. */
  t?:number
  high:number
  ready:boolean
  readonly last:T.Vector3
  readonly lastQ:T.Quaternion
  readonly from:T.Vector3
  readonly fromQ:T.Quaternion
  readonly astray:T.Vector3
}
const goal=new T.Vector3(),turned=new T.Quaternion()

export class QuickReturn {
  private readonly slots:Slot[]
  /** How many cars it looks after. */
  constructor(cars=1) {
    this.slots=Array.from({length:cars},()=>({high:0,ready:false,last:new T.Vector3(),lastQ:new T.Quaternion(),from:new T.Vector3(),fromQ:new T.Quaternion(),astray:new T.Vector3()}))
  }
  /** The game has just put this car somewhere else: from where it was seen last, over there. */
  start(slot:number) {
    const s=this.slots[slot]
    if(!s.ready||s.t!==undefined)return
    s.t=0
    s.from.copy(s.last)
    s.fromQ.copy(s.lastQ)
    s.high=0
  }
  /** Once a picture for every car, when the game has posed its model. Metres above the straight line come back. */
  carry(slot:number,{position,quaternion}:T.Object3D,dt:number) {
    const s=this.slots[slot]
    let high=0
    s.astray.set(0,0,0)
    if(s.t!==undefined) {
      s.t+=dt
      const u=clamp(s.t/quickReturn,0,1),k=smootherstep(u,0,1)
      goal.copy(position)
      s.high||=clamp(goal.distanceTo(s.from)*.09,.35,1.6)
      high=4*s.high*k*(1-k)
      position.lerpVectors(s.from,goal,k)
      s.astray.copy(position).sub(goal)
      position.y+=high
      quaternion.slerpQuaternions(s.fromQ,turned.copy(quaternion),k)
      if(u===1)s.t=undefined
    }
    s.last.copy(position)
    s.lastQ.copy(quaternion)
    s.ready=true
    return high
  }
  /** How far it is still from its own place: the lens goes part of the way. */
  astray(slot:number,out:T.Vector3) {return out.copy(this.slots[slot].astray)}
  reset() {
    for(const s of this.slots) {s.t=undefined;s.ready=false;s.astray.set(0,0,0)}
  }
}

type Draw=FieldContext['draw']
/**
 * The way back in an excursion of the story: a race that draws itself, a chase.
 * Goes in front of the stage's own draw and needs nothing from the mode, neither
 * for a race's reset nor for a drive that has called for help.
 */
export function returnLens(ctx:FieldContext,show:Draw):Draw {
  const help=new QuickReturn()
  const at=new T.Vector3(),turn=new T.Quaternion(),off=new T.Vector3(),from=new T.Vector3(),to=new T.Vector3(),next=ctx.nextCircuit
  let seen=hops.count
  if(next)ctx.nextCircuit=(...args)=>{help.reset();next(...args)}
  return (eye,target,fov,dt,driver,speed)=>{
    const called=!!heard()||hops.count>seen
    seen=hops.count
    if(!driver||ctx.motion===false) {show(eye,target,fov,dt,driver,speed);return}
    const {root}=driver
    at.copy(root.position);turn.copy(root.quaternion)
    if(called)help.start(0)
    help.carry(0,root,dt)
    // The lens leans over to where the car is, but never leaves the road for it.
    help.astray(0,off).multiplyScalar(.55).clampLength(0,14)
    show(from.copy(eye).add(off),to.copy(target).add(off),fov,dt,driver,speed)
    root.position.copy(at);root.quaternion.copy(turn)
  }
}
