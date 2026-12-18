import * as T from 'three'
import type { Baler } from './story-machinery'
import type { StoryPlay } from './story-play'
import type { StoryDriver, StoryScene, StorySite } from './story-world'
import { storyImpact } from './story-impacts'

export const baleTumble=2.66

// A pickup is scored at the tractor. The marked ground can take another
// second to reach the trailing press, especially with a passenger helping.
export function pressRolls({root,ground,motion}:StorySite,story:StoryPlay,
  {frame,gate,roll}:Baler,bales:T.InstancedMesh):StoryScene {
  const goals=story.route[0]
  const spots=goals.map(({x,z})=>new T.Vector3(x,ground(x,z)+.61,z))
  const framePose=new T.Matrix4(),inverse=new T.Matrix4(),pose=new T.Matrix4(),spin=new T.Matrix4()
  const local=new T.Vector3(),position=new T.Vector3(),size=new T.Vector3()
  const rotation=new T.Quaternion()
  const rest=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2)
  const reverse=rest.clone().invert()
  const facing=goals.map(()=>rest)
  let settled=0,loaded=-1,pending=-1,distance=0,opening=0,travel=0
  let finished=false,offLine=false
  bales.count=0

  function locate() {
    root.updateWorldMatrix(true,false)
    frame.updateWorldMatrix(true,false)
    framePose.copy(root.matrixWorld).invert().multiply(frame.matrixWorld)
    inverse.copy(framePose).invert()
  }

  // A page cut, a reset at the previous marker or a parked tractor may
  // occupy the spot. Stay on the cleared strip, outside both footprints.
  function clear(run:StoryDriver,point:T.Vector3) {
    local.copy(point).applyMatrix4(inverse)
    if(Math.abs(local.x)<2.35 && local.z> -1 && local.z<3.75)return false
    const dx=point.x-run.x,dz=point.z-run.z,s=Math.sin(run.yaw),c=Math.cos(run.yaw)
    // Leave room to pull away when the last pickup stopped early for a page.
    const along=c*dz-s*dx
    return Math.abs(c*dx+s*dz)>2.4 || along>3.4 || along< -7
  }

  function park(i:number,run:StoryDriver,outro:boolean) {
    const {x,z}=goals[i],spot=spots[i]
    if(outro)spot.set(x,ground(x,z)+.61,z)
    else if(!clear(run,spot)) {
      // Leave a turning circle for the drawbar as the tractor sets off.
      const behind=Math.sin(run.yaw)>0?-1:1
      for(let j=1;j<=20;j++) {
        spot.x=x+behind*j*.5
        if(Math.hypot(spot.x-run.x,z-run.z)>6.2)break
      }
      if(!clear(run,spot))spot.x=x-behind*7
      spot.y=ground(spot.x,z)+.61
    }
    pose.compose(spot,outro?rest:facing[i],size.set(1,.86,.86))
    bales.setMatrixAt(i,pose)
    bales.instanceMatrix.needsUpdate=true
  }

  function release(i:number,t:number) {
    // The roll stays between the cheeks until clear of the lowered gate.
    // Keep the same end facing the camera as it turns onto the stubble.
    const out=T.MathUtils.smoothstep(t,0,.67),land=T.MathUtils.smoothstep(t,.5,1)
    rotation.setFromRotationMatrix(framePose)
    if(!travel)facing[i]=Math.abs(rotation.dot(rest))<Math.abs(rotation.dot(reverse))?reverse:rest
    // Aim only within the short reach of the ramp. If the tractor
    // stops under the pin, let the roll finish falling behind it.
    local.x=offLine?0:T.MathUtils.clamp(local.x,-2,2)
    local.z=offLine?4:T.MathUtils.clamp(local.z,3.9,4.6)
    local.applyMatrix4(framePose)
    local.y=ground(local.x,local.z)+.61
    if(t===1)spots[i].copy(local)
    position.copy(roll.position)
    position.z+=1.64*out
    position.y+=.07*Math.sin(t*Math.PI)
    position.applyMatrix4(framePose).lerp(local,land)
    rotation.slerp(facing[i],land)
    size.set(.89+.11*land,.83+.03*land,.83+.03*land)
    pose.compose(position,rotation,size).multiply(spin.makeRotationX(baleTumble*(1-out)))
    bales.setMatrixAt(i,pose)
    bales.instanceMatrix.needsUpdate=true
  }

  // The roll lands on the stubble: one event on the shared bus. It is the
  // driver's own baler dropping its roll, so it shakes the lens as the
  // driver's own landing; a world event this close barely moves it.
  const thunk=(dt:number)=>{
    const {x,y,z}=spots[pending]
    storyImpact(dt,{kind:'landing',intensity:.45,cause:'bale',seat:0,x,y,z})
  }

  return (run,dt)=>{
    bales.visible=Math.hypot(run.x-goals[0].x,run.z-goals[0].z)<200
    const outro=story.phase==='outro'||story.phase==='done'
    const count=story.step||outro?goals.length:story.target
    const working=story.phase==='drive' && !story.step && !story.game
    const winding=working && story.progress>0
    const interrupted=!working || run.recovered || winding || (dt>0 && run.speed<0)
    if(interrupted || count!==pending+1)pending=-1
    if(!interrupted && dt>0 && loaded>=0 && count===loaded+1 && story.spark===1) {
      pending=loaded
      distance=opening=travel=0
      offLine=false
    }
    loaded=winding?count:-1
    if(pending>=0 || count!==settled || run.recovered || outro!==finished) {
      locate()
      if(pending>=0 && dt>0) {
        distance+=run.speed*dt
        local.copy(spots[pending]).applyMatrix4(inverse)
        // A turn may never cross the marker. Allow enough travel for
        // an early passenger pickup, with no time limit on a slow driver.
        if(!travel && (distance>13 || Math.abs(local.x)>2 || local.z< -9))offLine=true
        if(!travel && !run.speed)opening=Math.max(0,opening-dt*8)
        else if(motion===false) {
          if(offLine || local.z>=3.9) {
            if(offLine && local.z<1.35) {
              const spot=spots[pending].set(0,.61,4).applyMatrix4(framePose)
              spot.y=ground(spot.x,spot.z)+.61
            }
            thunk(dt)
            pending=-1
          }
        } else {
          const open=offLine?1:T.MathUtils.smoothstep(local.z,-.45,1.35)
          opening=Math.min(opening+dt*8,Math.max(opening,open))
          if(opening===1) {
            // Once over the lip, continue even if the driver brakes.
            const rollOut=offLine?travel+dt/.4:(local.z-1.35)/2.55
            // Finish on the same frame as the eased gate, including
            // a 24-frame release that sums to just below one at 60 Hz.
            const next=T.MathUtils.clamp(rollOut,travel+dt/.6,travel+dt/.23)
            const t=next>1-1e-8?1:next
            release(pending,t)
            travel=t
            if(t===1) {
              thunk(dt)
              pending=-1
            }
          }
        }
      }
      const end=pending<0?count:pending
      const first=run.recovered || outro!==finished?0:settled
      for(let i=first;i<end;i++)park(i,run,outro)
      settled=end
      finished=outro
    }
    gate.rotation.x=pending<0?0:1.41*opening*(1-T.MathUtils.smoothstep(travel,.68,1))
    bales.count=settled+Number(pending>=0 && travel>0)
    // Cinema owns its parked demonstration. During the drive it takes
    // four times as much straw to wind a roll of twice the radius.
    if(story.phase!=='intro') {
      if(pending>=0 && !travel)roll.geometry.setDrawRange(0,Infinity)
      roll.visible=winding || pending>=0 && !travel
      const radius=winding?Math.sqrt(story.progress):1
      roll.scale.set(1,radius,radius)
    }
  }
}
