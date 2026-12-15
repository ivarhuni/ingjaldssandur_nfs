import { MathUtils as M, Vector3 } from 'three'
import type { FlightPlay } from './flight-play'

// The chase arm turns with the pilot. The horizon never rolls with the
// wings, even during a hard bank. Ease wide and low for the sling work.
export class FlightCamera {
  readonly eye=new Vector3()
  readonly aim=new Vector3()
  fov=53
  private yaw=0
  private side=0
  private back=0
  private rise=0
  private drop=0
  private forward=0
  private time=0
  private mailYaw=0
  private mailing=false
  private previous=new Vector3(Infinity,Infinity,Infinity)
  update(p:FlightPlay,ground:(x:number,z:number)=>number,dt:number,motion=true) {
    const {x,y,z,speed,phase,goal,progress}=p
    const {action}=goal
    const jump=Math.hypot(x-this.previous.x,y-this.previous.y,z-this.previous.z)>90
    this.previous.set(x,y,z)
    if(motion)this.time+=dt
    const parked=phase!=='drive'
    const transfer=action==='lift'||action==='deliver'
    const distance=Math.hypot(goal.x-x,goal.z-z)
    const slinging=transfer?1-M.smoothstep(distance,10,64):0
    const searching=action==='search'?1-M.smoothstep(distance,20,88):0
    const show=action==='streamer'?Math.sin(progress*Math.PI):0
    const air=M.smoothstep(p.height,0,12)
    const cruise=M.smoothstep(speed,4,44)
    const body=p.id==='heli'?1:p.id==='plane'?1.14:.96
    const side=parked?1.86+.54*Math.cos(this.time*.32):
      .09*(1-cruise)+.78*slinging+.41*searching+show*1.76
    const loaded=p.cargo?1-slinging:0
    const boom=body*(parked?11.3:12.3+cruise*2.5+4.25*slinging+7*searching+show*6+loaded)
    const aim=parked?.06:7.4+cruise*4-7.1*slinging+7*searching-13*show
    const height=parked?3.24+.57*Math.sin(this.time*.48):3.3+air*2.22+3.4*searching
    const level=parked?1.15:1.73+air*(.23+M.clamp(p.pitch*7,-2,2))-6.65*slinging-4*searching-1.4*loaded
    const ease=jump||!motion?1:-Math.expm1(-dt*3.3)
    const gap=p.yaw-this.yaw
    this.yaw+=Math.atan2(Math.sin(gap),Math.cos(gap))*(jump||!motion?1:-Math.expm1(-dt*6.55))
    this.back+=ease*(boom-this.back)
    this.rise+=ease*(height-this.rise)
    this.forward+=ease*(aim-this.forward)
    this.drop+=ease*(level-this.drop)
    this.side+=ease*(side-this.side)
    const angle=this.yaw+this.side
    const ex=x-this.back*Math.sin(angle),ez=z+this.back*Math.cos(angle)
    this.eye.set(ex,Math.max(ground(ex,ez)+2,y+this.rise),ez)
    this.aim.set(x+this.forward*Math.sin(this.yaw),y+this.drop,z-this.forward*Math.cos(this.yaw))
    this.fov+=ease*((parked?47:53+6*cruise+4*slinging)-this.fov)
    // The lost crate can be behind the helicopter as it comes to a
    // hover. Frame both ends of the cast beam before the search begins.
    if(searching && p.goals[p.target+1]){
      const point=p.goals[p.target+1]
      const dx=point.x-x,dz=point.z-z
      const a=Math.atan2(dx,-dz)+.39
      const blend=1-M.smoothstep(distance,2,38)
      const bx=x-20*Math.sin(a),bz=z+20*Math.cos(a)
      this.eye.set(M.lerp(this.eye.x,bx,blend),M.lerp(this.eye.y,Math.max(y+9,ground(bx,bz)+3),blend),
        M.lerp(this.eye.z,bz,blend))
      this.aim.set(M.lerp(this.aim.x,x+dx*.18,blend),M.lerp(this.aim.y,y-4,blend),M.lerp(this.aim.z,z+dz*.18,blend))
    }
    // A side cut only during automated mail drops. Looking straight ahead
    // would put the parachute behind the pilot for the entire descent.
    if(motion && action==='mail' && progress>0) {
      if(!this.mailing)this.mailYaw=p.yaw
      this.mailing=true
      const bearing=this.mailYaw+.25*(progress-.5)
      const ox=M.lerp(goal.x,x,.39),oz=M.lerp(goal.z,z,.39)
      const base=ground(goal.x,goal.z)
      const distance=Math.max(44,(y-base)*1.22)
      const mx=ox+distance*Math.cos(bearing),mz=oz+distance*Math.sin(bearing)
      this.eye.set(mx,Math.max(ground(mx,mz)+4,base+29+10*progress),mz)
      this.aim.set(ox,M.lerp(y,base,.49*progress+.08),oz)
      this.fov=63
    } else this.mailing=false
  }
}
