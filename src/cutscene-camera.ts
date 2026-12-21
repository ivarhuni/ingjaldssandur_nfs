import { CatmullRomCurve3, MathUtils, Vector3 } from 'three'
import { clamp, eased, type ActorId, type Cam, type MarkId, type Shot, type Vec3 } from './cutscene'

/** A mark, an actor or a vehicle: feet on the ground and a heading. Yaw is the
 *  game's own: 0 faces north (-z) and grows clockwise. */
export interface Pose { x:number, y:number, z:number, yaw:number, pitch?:number, roll?:number }
export type Ground = (x:number,z:number)=>number
export interface View { eye:Vector3, aim:Vector3, fov:number }
export const makeView=():View=>({eye:new Vector3(),aim:new Vector3(),fov:50})

/** What the camera needs to know about the set at one moment. */
export interface Stagehand {
  ground:Ground
  /** Where `on` stands at scene time t. */
  pose(id:MarkId|ActorId,t:number):Pose
  /** What an aim at that id looks at: a face, a bonnet, a mark at eye height. */
  look(id:MarkId|ActorId,t:number,out:Vector3):Vector3
  /** Fixed to the wheels, so its lens ignores the ground below it. */
  rides(id:MarkId|ActorId):boolean
}

/** x right, y up, z ahead, in the frame of a pose. */
export function place(pose:Pose,[x,y,z]:Vec3,out=new Vector3()) {
  const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw)
  return out.set(pose.x+x*c+z*s,pose.y+y,pose.z+x*s-z*c)
}

// The lens stands above the ground where it is, not where its subject is, so a
// track along a slope never dips into the snow.
const clearance=.24
function stand(hand:Stagehand,on:Cam['on'],pose:Pose,local:Vec3,out:Vector3) {
  place(pose,local,out)
  if(!hand.rides(on))out.y=hand.ground(out.x,out.z)+local[1]
  return out
}

const a=new Vector3(), b=new Vector3(), side=new Vector3(), up=new Vector3(0,1,0)
function aimAt(hand:Stagehand,cam:Cam,target:NonNullable<Cam['aimTo']>,pose:Pose,t:number,out:Vector3) {
  if(typeof target==='string')return hand.look(target,t,out)
  return stand(hand,cam.on,pose,target,out)
}

/** The camera at scene time t inside its shot. Pure: the same t, the same view. */
export function shotView(shot:Shot,t:number,hand:Stagehand,out:View) {
  const {cam}=shot
  const span=clamp((t-shot.t0)/shot.dur)
  const u=cam.move==='hold'?0:eased(span,cam.ease)
  const pose=hand.pose(cam.on,t)
  stand(hand,cam.on,pose,cam.from,out.eye)
  if(cam.to) {
    stand(hand,cam.on,pose,cam.to,b)
    if(cam.via?.length) {
      const path=new CatmullRomCurve3([out.eye.clone(),...cam.via.map(p=>stand(hand,cam.on,pose,p,new Vector3())),b.clone()],false,'centripetal')
      path.getPointAt(u,out.eye)
    } else if(cam.move==='orbit') {
      // Keep the radius: swing round the aim instead of cutting the corner.
      aimAt(hand,cam,cam.aim,pose,t,a)
      const from=Math.atan2(out.eye.x-a.x,out.eye.z-a.z),to=Math.atan2(b.x-a.x,b.z-a.z)
      const turn=from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*u
      const r=MathUtils.lerp(Math.hypot(out.eye.x-a.x,out.eye.z-a.z),Math.hypot(b.x-a.x,b.z-a.z),u)
      out.eye.set(a.x+Math.sin(turn)*r,MathUtils.lerp(out.eye.y,b.y,u),a.z+Math.cos(turn)*r)
    } else out.eye.lerp(b,u)
  }
  if(!hand.rides(cam.on))out.eye.y=Math.max(out.eye.y,hand.ground(out.eye.x,out.eye.z)+clearance)
  aimAt(hand,cam,cam.aim,pose,t,out.aim)
  if(cam.aimTo!==undefined)out.aim.lerp(aimAt(hand,cam,cam.aimTo,pose,t,b),u)
  out.fov=MathUtils.lerp(cam.fov,cam.fovTo??cam.fov,u)
  if(cam.shake) {
    const age=t-shot.t0
    if(age<.3)turnView(out,cam.shake*(1-age/.3)*Math.sin(age*92),cam.shake*.6*(1-age/.3)*Math.cos(age*71))
  }
  return out
}

/** Turn a view about its own eye, in degrees. */
export function turnView(view:View,yaw:number,pitch=0) {
  a.subVectors(view.aim,view.eye)
  a.applyAxisAngle(up,MathUtils.degToRad(-yaw))
  if(pitch) {
    side.crossVectors(a,up).normalize()
    a.applyAxisAngle(side,MathUtils.degToRad(pitch))
  }
  view.aim.addVectors(view.eye,a)
  return view
}

export function blendViews(from:View,to:View,u:number,out:View) {
  // Aims a kilometre and a metre away would swing the lens. Meet on
  // directions, at the nearer of the two distances.
  a.subVectors(from.aim,from.eye)
  b.subVectors(to.aim,to.eye)
  const length=MathUtils.lerp(a.length(),b.length(),u)
  a.normalize().lerp(b.normalize(),u).normalize()
  out.eye.lerpVectors(from.eye,to.eye,u)
  out.aim.copy(out.eye).addScaledVector(a,length)
  out.fov=MathUtils.lerp(from.fov,to.fov,u)
  return out
}

/** Degrees between the directions of two views. */
export function viewTurn(one:View,two:View) {
  a.subVectors(one.aim,one.eye).normalize()
  b.subVectors(two.aim,two.eye).normalize()
  return MathUtils.radToDeg(a.angleTo(b))
}
