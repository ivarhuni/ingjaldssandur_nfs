import { MathUtils } from 'three'
import type { StoryPlay, StoryGoal } from './story-play'
import type { StoryDriver, StorySite } from './story-world'

const clamp=(f:number)=>MathUtils.clamp(f,0,1)
const bells=[392,493.88,587.33]
const leads=[14.2,10.3,8.7]

// Keep the same lanes from the brook through the flared gate. Local +Z
// runs into the fold. Local +X is the driver's left on the way home.
export function penRun(site:StorySite,story:StoryPlay,pen:StoryGoal,yaw:number) {
  const c=Math.cos(yaw),s=Math.sin(yaw)
  let first=true,turning=false,started=false,locked=false
  let calls=0,flash=0,tapped=false
  let age=0,wait=0,leader=2,ear=-1
  let across=0,along=0,distance=0,speed=0
  const target={x:0,z:0}
  return {
    update(run:StoryDriver,dt:number) {
      if(run.recovered) {
        first=true
        story.penCall=false
        age=wait=calls=flash=0
        leader=2
        started=locked=false
      }
      const dx=run.x-pen.x,dz=run.z-pen.z
      across=c*dx-s*dz
      along=s*dx+c*dz
      distance=Math.hypot(dx,dz)
      speed=Math.max(0,run.speed)
      // Only a new page cut or a checkpoint places the group. A replay
      // from the road keeps the last visible positions and current leader.
      if(first)turning=story.bearing>1 && distance>45
      if(speed>1)age+=dt
      wait=Math.max(0,wait-dt)
      if(distance<=21)locked=true
      const open=!locked && Math.abs(across)<=18 && along<=0
      // The key lights on the accepted edge, even while the previous
      // leader is still moving. A queued call counts until cancelled.
      flash=story.penCue==='call'?0:Math.max(0,flash-dt)
      if(story.penPressed && started && open) {flash=.26;tapped=true}
      let ring=false
      if(!open) {
        if(story.penCall && !wait) {
          ear=(leader+1)%3
          wait=.8
        }
        story.penCall=false
      } else if(dt>0 && speed>1 && Math.abs(story.bearing)<.14 && age>=(turning?2.1:.6)
          && !wait && (!started || story.penCall)) {
        // The first pass demonstrates the call. A quick second press
        // can wait for that ewe to get clear, once.
        if(started) {
          story.penCall=false
          calls++
        } else {flash=.4;tapped=false}
        started=true
        leader=(leader+1)%3
        ear=leader
        wait=.8
        ring=true
      }
      story.penCue=started && open && calls+Number(story.penCall)<2
        ? flash>0?(tapped?'tap':'demo'):'call'
        : undefined
      if(ring)site.chime?.(bells[leader])
    },
    perk(i:number) {
      return ear===i && site.motion!==false?clamp(wait*3):0
    },
    aim(i:number,ewe:{x:number,z:number,yaw:number}) {
      const side=1-i
      const lead=leads[(leader-i+3)%3]+4.85*clamp((35-distance)/19)
      // Compensate for the 1/3 second following lag, then let the ewes
      // run on ahead while the car slows at the entrance.
      let x=3.05*side+across*clamp((distance-22)/14)*clamp(1-lead/Math.max(1,distance))
      let z=Math.min(6.5,along+lead+speed/3)
      if(turning && age<.98) {
        const w=clamp((.98-age)/.55)
        x+=(across+10-i-x)*w
        z+=(along-2.5*side+2*age-z)*w
      }
      if(first) {
        ewe.x=pen.x+c*x+s*z
        ewe.z=pen.z-s*x+c*z
        ewe.yaw=turning?yaw+Math.PI/2:yaw
        if(i===2)first=false
      }
      // A manual detour can bring the car up beside the fence. Approach
      // through the mouth before aiming for a place inside.
      const offset=(ewe.x-pen.x)*c-(ewe.z-pen.z)*s
      if(Math.abs(offset)>4.3)z=Math.min(z,1)
      target.x=pen.x+c*x+s*z
      target.z=pen.z-s*x+c*z
      return target
    },
  }
}
