import * as T from 'three'
import type { Hero } from './story-acting-rig'
import { builds, type HandShape, type HeroPose, type V3 } from './story-acting'
import { Spring } from './hands-worker'

// Aron Máni and Jói afi with their hands on real things: give each hand a place
// in the world and they reach for it, bend their knees and backs and look at the
// work. hands-worker.ts does the same for a tool that is aimed; this one is for
// whatever moves by itself.
//
//   const {aron,joi}=makeHeroes('rake'), man=new Mate(aron); root.add(man.root)
//   man.place(x,y,z,yaw)                                    // simply there; yaw 0 looks along +z
//   man.walk(dt,x,z,yaw,2.2,(x,z)=>floor)                   // or on his own feet; true when he is there
//   man.step(dt,{hands:[{at:right},{at:left}],look:thing})  // once a frame, in the world's metres

const clamp=T.MathUtils.clamp
export type Mind='work'|'cheer'
export interface Grip {readonly at:T.Vector3, /** Which way the knuckles run, in the world. */ readonly along?:T.Vector3, /** 1 fist, 0 open hand. */ readonly shut?:number}
export interface Doing {
  hands:readonly [Grip|undefined,Grip|undefined]
  look?:T.Vector3
  /** Forward from the hips, sideways, round the spine: radians. */
  lean?:number
  roll?:number
  twist?:number
  /** Bent knees, 0 to 1. */
  crouch?:number
  /** The hips this many metres before the soles, for a body that swings with its work. */
  fore?:number
  mind?:Mind
  effort?:number
  /** He sits, this many centimetres over his soles, and how far he has sat down, 0 to 1. */
  seat?:number
  sat?:number
}
export class Mate {
  readonly root=new T.Group()
  private time:number
  private readonly lean=new Spring(0,90,13)
  private readonly roll=new Spring(0,90,12)
  private readonly twist=new Spring(0,90,13)
  private readonly down=new Spring(0,120,16)
  private readonly headYaw=new Spring(0,70,13)
  private readonly headPitch=new Spring(0,70,13)
  private gait=0
  private walking=0
  private readonly was=new T.Vector3()
  private readonly inv=new T.Matrix4()
  private readonly v=new T.Vector3()
  private readonly d=new T.Vector3()
  constructor(readonly hero:Hero) {
    this.time=hero.who==='aron'?0:3.7
    this.root.name=(hero.who==='aron'?'Aron Máni':'Jói afi')+' builds'
    this.root.add(hero.rig);hero.rig.position.set(0,0,0);hero.rig.rotation.set(0,0,0)
  }
  place(x:number,y:number,z:number,yaw:number) {this.root.position.set(x,y,z);this.root.rotation.set(0,yaw,0);this.was.copy(this.root.position);return this}
  /** A step on the way to a place in the world. True when he stands there and looks along yaw. */
  walk(dt:number,x:number,z:number,yaw:number,speed:number,floor:(x:number,z:number)=>number) {
    const p=this.root.position, dx=x-p.x, dz=z-p.z, far=Math.hypot(dx,dz), go=Math.min(far,speed*dt), to=far>.22?Math.atan2(dx,dz):yaw, r=this.root.rotation
    if(far>1e-5){p.x+=dx/far*go;p.z+=dz/far*go}
    p.y+=(floor(p.x,p.z)-p.y)*(1-Math.exp(-dt*14))
    const turn=((to-r.y)%6.28318+9.42478)%6.28318-Math.PI
    r.set(0,r.y+turn*(1-Math.exp(-dt*9)),0)
    return far<.05&&Math.abs(turn)<.2
  }
  /** One frame at the place the root has now. */
  step(dt:number,{hands,look,lean=0,roll=0,twist=0,crouch=0,fore=0,mind='work',effort=0,seat,sat=1}:Doing) {
    const {root,hero,v,d}=this, child=hero.who==='aron', build=builds[hero.who]
    this.time+=dt
    const t=this.time, went=Math.min(1,this.was.distanceTo(root.position));this.was.copy(root.position)
    this.walking+=((dt>0&&went/dt>.25?1:0)-this.walking)*(1-Math.exp(-dt*9));this.gait+=went*(child?4.4:3)+dt*this.walking*2
    const air=Math.abs(Math.sin(this.gait))*this.walking
    root.updateMatrixWorld(true);this.inv.copy(root.matrixWorld).invert()
    const L=this.lean.to(lean+.12*this.walking,dt), R=this.roll.to(roll+.09*Math.sin(this.gait)*this.walking,dt), W=this.twist.to(twist,dt), D=this.down.to(crouch,dt)
    let hy=0, hp=0
    if(look){v.copy(look).applyMatrix4(this.inv);hy=clamp(Math.atan2(v.x,Math.max(.05,v.z)),-1.1,1.1);hp=clamp(Math.atan2(v.y-(child?1:1.55),Math.hypot(v.x,v.z)),-.9,.9)}
    const yaw=this.headYaw.to(hy-W*.8,dt), pitch=this.headPitch.to(hp,dt)
    const cheer=mind==='cheer', beat=t*4
    const rest=(side:1|-1):HandShape=>cheer?{of:'arm',at:[side*.55,.80+.10*Math.sin(beat+side),.22],fingers:[side*.3,1,0],palm:[0,0,1],elbow:[side,-.3,-.2],curl:[0,0,0,0,0]}
      :{of:'arm',at:[side*.32,-.9,.14+.05*Math.sin(t*1.7+side)+.2*this.walking*Math.sin(this.gait+side)],fingers:[side*.1,-1,.15],palm:[-side,0,.2],elbow:[side*.6,-.2,-1],curl:[.3,.35,.4,.45,.5]}
    const shape=(i:0|1):HandShape=>{
      const g=hands[i], side=i?1:-1
      if(!g)return rest(side)
      v.copy(g.at).applyMatrix4(this.inv).multiplyScalar(100)
      const shut=g.shut??1
      if(g.along)d.copy(g.along).transformDirection(this.inv)
      else d.set(-side*.2,.4,1).normalize()
      const fingers:V3=shut>.5?[d.x*.2-side*.5,-.45,.9]:[d.x,d.y,d.z]
      return {of:'floor',at:[v.x,v.y,v.z],by:shut>.5?'fist':'palm',fingers,palm:shut>.5?[-side*.55,-.75,.1]:[0,-.8,.5],elbow:[side*.8,-.65,-.45],curl:shut>.5?[.75,.95,.95,.95,.95]:[.1,.1,.1,.1,.1]}
    }
    const pose:HeroPose={
      yaw:clamp(yaw,-.95,.95),pitch:clamp(-pitch-L*.55,-.8,.6),roll:R*.6+.03*Math.sin(t*.9),eyeYaw:0,eyePitch:0,lids:[0,0],
      brows:[cheer?.8:effort*.5,cheer?.8:effort*.5],
      lean:L,twist:W,sway:R+.02*Math.sin(t*.7),drop:D*(child?13:20)+(1-air)*1.2*this.walking,fore:L*6+fore*100,shift:1.2*Math.sin(t*.7),breath:(.3+.5*effort)*Math.sin(t*(1.8+2.4*effort)),
      air:air*(child?6:4),seat,seatWeight:seat===undefined?0:sat,boots:seat===undefined?[0,0]:[.35*sat,.35*sat],
      hands:[{layers:[],curl:[.3,.3,.3,.3,.3]},{layers:[],curl:[.3,.3,.3,.3,.3]}],
      face:cheer||effort>.4?'grin':'smile',crest:.15*Math.sin(t*2)+air*.4,lock:0,pulled:0,drawn:0,travelled:0}
    if(t%3.4<.15)pose.lids=[1,1]
    for(const i of [0,1] as const){const s=shape(i);pose.hands[i]={layers:[{shape:s,w:1}],curl:s.curl}}
    hero.apply(pose)
  }
}
