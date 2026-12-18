import * as T from 'three'

// Metres in the parked pair's frame. The shaft pivots around local +Z.
export type StoryGrip={x:number,y:number,z:number,lean:number,hold:number}
// Aron holds the staff this far above its foot, a little below his elbow.
export const gripHeight=.73

type Arm={
  shoulder:T.Group, elbow:T.Group, hand:T.Group,
  fingers:T.Group, finger:T.Group, thumb:T.Group
}

// The sleeves are modelled along -Y in centimetres. Solve in the pair's
// frame, before its terrain placement, so a camera cut or transformed parent
// never feeds a previous world matrix back into the pose.
export function makeFlagGrip(rig:T.Group,torso:T.Group,arm:Arm) {
  const {shoulder,elbow,hand,fingers,finger,thumb}=arm
  const upper=-elbow.position.y*.01, lower=-hand.position.y*.01
  const grasp=new T.Vector3(0,-4.5,6.8).multiplyScalar(.01*hand.scale.x)
  const pivot=new T.Vector3(),line=new T.Vector3(),bend=new T.Vector3()
  const forward=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
  const palm=new T.Quaternion(),forearm=new T.Quaternion(),sleeve=new T.Quaternion()
  const local=new T.Quaternion(),angles=new T.Euler()
  const thumbRest=thumb.position.clone(),fingersRest=fingers.position.clone(),indexRest=finger.position.clone()
  const thumbClosed=new T.Vector3(-2.92,.15,4.93)
  const fingersClosed=new T.Vector3(-.87,-8.2,2.27)
  const indexClosed=new T.Vector3(2.9,-7.85,1.82)
  return (grip?:StoryGrip)=>{
    const hold=grip?.hold??0
    // The thumb opposes the fingertips. Open the hand on approach, then
    // close it around the 52 mm staff only as the wrist reaches the mark.
    const close=T.MathUtils.smoothstep(hold,.72,1)
    thumb.position.lerpVectors(thumbRest,thumbClosed,close)
    thumb.rotation.x=1.27*close
    fingers.position.lerpVectors(fingersRest,fingersClosed,close)
    finger.position.lerpVectors(indexRest,indexClosed,close)
    if(!grip || !hold)return
    const open=T.MathUtils.smoothstep(hold,0,.6)
    fingers.rotation.x=-.91+.64*open-1.02*close
    finger.rotation.x=-.85+.58*open-.98*close

    // Keep the thumb uppermost and the knuckles towards the camera.
    // The wrist trails the shaft by the actual scaled palm offset.
    const {x,y,z,lean}=grip
    palm.setFromEuler(angles.set(.35,Math.PI,Math.PI/2+lean,'ZYX'))
    forward.set(0,-1,0).applyQuaternion(palm)
    pivot.copy(shoulder.position).applyQuaternion(torso.quaternion)
      .add(torso.position).multiplyScalar(.01).add(rig.position)
    line.set(x-gripHeight*Math.sin(lean),y+gripHeight*Math.cos(lean),z)
      .sub(a.copy(grasp).applyQuaternion(palm)).sub(pivot)
    const distance=T.MathUtils.clamp(line.length(),Math.abs(upper-lower),upper+lower)
    line.normalize()

    // Intersect the two arm-length spheres. Choose the elbow below the
    // shoulder and behind the hand so the forearm follows the palm.
    const along=(upper*upper-lower*lower+distance*distance)/(2*distance)
    bend.set(0,-1,0).addScaledVector(forward,-2)
    bend.addScaledVector(line,-bend.dot(line)).normalize()
    a.copy(line).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,upper*upper-along*along)))
    b.copy(line).multiplyScalar(distance).sub(a).normalize()
    a.normalize()
    forearm.setFromUnitVectors(forward,b).multiply(palm)
    sleeve.setFromUnitVectors(b,a).multiply(forearm)
    shoulder.quaternion.slerp(local.copy(torso.quaternion).invert().multiply(sleeve),hold)
    elbow.quaternion.slerp(local.copy(sleeve).invert().multiply(forearm),hold)
    hand.quaternion.slerp(local.copy(forearm).invert().multiply(palm),hold)
  }
}
