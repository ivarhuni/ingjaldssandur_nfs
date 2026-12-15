import * as T from 'three'
import { roadJobs } from './roadworks-play'
import type { SiteContext, SiteRig } from './roadworks-site'

const cyan=0x54eeff, white=0xfff7df, orange=0xff5826, gold=0xffc126, navy=0x092437
const reward=[cyan,white,orange,gold]

// All the lamps, woven chevrons and paper confetti share one draw. The
// stop is where the cab goes, which differs from where its load lands.
export function roadSignals(ctx:SiteContext,stations:readonly number[],lanes:readonly number[]) {
  const lights=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),128)
  lights.name='624 · work signals'
  lights.instanceMatrix.setUsage(T.DynamicDrawUsage)
  lights.frustumCulled=false
  ctx.root.add(lights)
  const origin=new T.Vector3(), pose=new T.Matrix4(), size=new T.Vector3()
  const tint=new T.Color(), spin=new T.Euler()
  const flags=stations.map((s,i)=>{
    const {position,right,forward}=ctx.track.at(s)
    const pairs=[-1,1].map(side=>{
      const {x,z}=position.clone().addScaledVector(right,side*3.27)
      return {x,z,y:ctx.ground(x,z)}
    })
    return {centre:position.addScaledVector(right,lanes[i]),right,forward,pairs}
  })
  const path=stations.map((station,i)=>roadJobs.map(job=>{
    const stop=station+job.offset-job.pass*.5
    return Array.from({length:7},(_,j)=>{
      const {position,right,forward}=ctx.track.at(stop-j*1.55)
      position.addScaledVector(right,lanes[i])
      position.y=ctx.ground(position.x,position.z)
      return {position,right,forward}
    })
  }))
  let used=0,time=0,last=-1,age=1,celebration=-1
  function block(x:number,y:number,z:number,w:number,h:number,d:number,hex:number,yaw:number,tilt=0,pitch=0) {
    pose.makeRotationFromEuler(spin.set(pitch,yaw,tilt,'YXZ'))
    pose.scale(size.set(w,h,d))
    lights.setMatrixAt(used,pose.setPosition(x,y,z))
    lights.setColorAt(used++,tint.setHex(hex))
  }
  return (dt:number,step:number,target:number,work:number,rig:SiteRig)=>{
    used=0
    if(ctx.motion!==false)time+=dt
    const settled=step*stations.length+target+Number(work>=1)
    // Follow the completed patch during the approach to the next one.
    // Jumping directly to a saved checkpoint never replays an old burst.
    if(settled!==last) {
      if(work===1&&settled===last+1) {age=0;celebration=target}
      else {age=1;celebration=-1}
      last=settled
    }
    age+=dt
    const pulse=.5+.5*Math.sin(time*5)
    for(const [i,p] of flags.entries()) {
      const {forward}=p, yaw=Math.atan2(-forward.x,-forward.z)
      const done=i<target||i===target&&work>=1
      const lit=done?gold:i===target?cyan:orange
      for(const [j,post] of p.pairs.entries()) {
        const {x,y,z}=post,side=j?1:-1
        // A pennant on a sprung orange marker. Its silhouette changes
        // into a tick alongside every finished stop on the current pass.
        block(x,y+.79,z,.047,1.36,.047,navy,yaw)
        const length=done?.59:.51
        origin.set(x,y+1.31,z).addScaledVector(p.right,side*length*.5)
        block(origin.x,origin.y,origin.z,length,.318,.045,lit,yaw,side*.07*Math.sin(time*3+i))
        block(x,y+1.5,z,.128,.13,.128,lit,yaw)
        if(!done)continue
        for(const [dx,dy,width,tilt] of [[-.082,-.01,.11,-.94],[.027,.005,.215,.84]]) {
          origin.set(x,y+1.31+dy,z).addScaledVector(p.right,side*length*.5+dx)
          block(origin.x,origin.y,origin.z,width,.052,.078,navy,yaw,tilt)
        }
      }
    }
    if(step<roadJobs.length&&target<stations.length) {
      const route=path[target][step], focus=route[0]
      const {right,position:p,forward}=focus
      const yaw=Math.atan2(-forward.x,-forward.z)
      const gap=(p.x-rig.x)*forward.x+(p.z-rig.z)*forward.z
      if(work===0) {
        for(let k=1;k<route.length;k++) {
          if(gap-k*1.55<1.8)break
          const f=route[k], wave=Math.cos(time*6+k)
          for(const side of [-1,1]) {
            origin.copy(f.position).addScaledVector(f.right,side*1.81)
            block(origin.x,origin.y+.086,origin.z,.18,.025,.7,wave>.1?white:cyan,yaw,0,forward.y)
          }
        }
        const mark=gap>.2?cyan:gold
        for(const side of [-1,1]) {
          origin.copy(p).addScaledVector(right,side*1.97)
          block(origin.x,p.y+.065,origin.z,.31,.029,2.7,navy,yaw,0,forward.y)
          block(origin.x,p.y+.086,origin.z,.19,.033,2.57,mark,yaw,0,forward.y)
          for(const end of [-1,1]) {
            origin.copy(p).addScaledVector(right,side*1.56).addScaledVector(forward,1.28*end)
            block(origin.x,origin.y+.076,origin.z,1.06,.029,.28,navy,yaw)
            block(origin.x,origin.y+.095,origin.z,.96,.032,.18,mark,yaw)
          }
        }
        // A pair of down arrows over the stopping line. Get them out of
        // the driver's way before the excavator raises its arm.
        if(gap>3) {
          const height=2.05+.22*pulse
          for(const side of [-1,1]) for(let k=0;k<2;k++) {
            origin.copy(p).addScaledVector(right,side*.321)
            const h=p.y+height+k*.49
            block(origin.x,h,origin.z,.94,.33,.13,navy,yaw,side*.6)
            block(origin.x,h,origin.z,.83,.21,.157,k?white:cyan,yaw,side*.6)
          }
        }
      }
      if(celebration>=0&&age<1&&ctx.motion!==false) {
        const {centre,right,forward}=flags[celebration]
        for(let j=0;j<36;j++) {
          const side=j%2?1:-1, angle=j*2.4
          origin.copy(centre).addScaledVector(right,side*(1.63+age*(1.51+Math.cos(angle))))
            .addScaledVector(forward,Math.sin(angle)*(1+1.7*age))
          const height=.65+age*(8+3*Math.sin(angle*2)-7.8*age)
          const scale=Math.min(1,4*(1-age))
          block(origin.x,origin.y+height,origin.z,.098*scale,.22*scale,.047*scale,reward[j%4],angle+age*4,age*9,angle)
        }
      }
    }
    lights.count=used
    lights.instanceMatrix.needsUpdate=true
    if(lights.instanceColor)lights.instanceColor.needsUpdate=true
  }
}
