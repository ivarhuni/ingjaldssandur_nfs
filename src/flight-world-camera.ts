import { MathUtils as M, Vector3 } from 'three'
import type { FlightPlay } from './flight-play'
import { homeOf } from './flight-routes'
import { hangBeside } from './flight-winch-eye'

// The chase arm turns with the pilot. The horizon never rolls with the
// wings, even during a hard bank. Ease wide and low for the sling work.
export class FlightCamera {
  readonly eye=new Vector3()
  readonly aim=new Vector3()
  fov=53
  /** The field of view that is drawn: the chase lens, or on its way to the winch eye. */
  lens=53
  private yaw=0
  private side=0
  private back=0
  private rise=0
  private drop=0
  private forward=0
  private time=0
  private mailYaw=0
  private mailing=false
  /** Which side of the plane the lens stands on, and how far it leans round, in radians from straight ahead. */
  private beside=0
  private pull=0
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
    // Level with the ribbons before the first of them flies: from higher up they would run down under the dial.
    const beside=action!=='streamer'?0:progress>0?1:1-M.smoothstep(distance,20,90)
    const air=M.smoothstep(p.height,0,12)
    const cruise=M.smoothstep(speed,4,44)
    const body=p.id==='heli'?1:p.id==='plane'?1.21:.96
    const side=parked?1.86+.54*Math.cos(this.time*.32):
      // Behind the left shoulder, but for a lift behind the right one: that is the side of the winch eye.
      .09*(1-cruise)+(action==='lift'?-.78:.78)*slinging+.41*searching*(1-M.smoothstep(progress,.35,.8))+show*1.76+(p.id==='heli'?.3*(1-slinging):0)
    const loaded=p.cargo?1-slinging:0
    // Whoever hangs low sees the ground under him, and what the wind of the rotor does to it.
    const low=p.id==='heli'&&!parked&&action!=='takeoff'&&action!=='touchdown'&&action!=='search'?(1-M.smoothstep(p.height,9,20))*(1-cruise)*(1-slinging):0
    // Boost eases the plane's boom back 6 percent; the horizon stays level.
    if(p.id==='plane')this.pull+=(M.smoothstep(p.boost,.15,.8)-this.pull)*(jump||!motion?1:-Math.expm1(-dt/.4))
    const boom=body*(1+.06*this.pull)*(parked?11.3:12.3+cruise*2.5+4.25*slinging+3*low+7*searching+show*6+loaded)
    const aim=parked?.06:7.4+cruise*4-7.1*slinging+7*searching-13*show
    const height=parked?3.24+.57*Math.sin(this.time*.48):3.3+air*2.22+3.4*searching-3.2*beside
    const level=parked?1.15:1.73+air*(.23+M.clamp(p.pitch*7,-2,2))-6.65*slinging-6*low-4*searching-1.4*loaded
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
    this.fov+=ease*((parked?47:53+6*cruise+4*slinging+(p.id==='heli'?5*M.smoothstep(p.boost,0,.6):0))-this.fov)
    // The lost crate can be behind the helicopter as it comes to a
    // hover. Frame both ends of the cast beam before the search begins.
    if(searching && p.goals[p.target+1]){
      const point=p.goals[p.target+1]
      const dx=point.x-x,dz=point.z-z
      const a=Math.atan2(dx,-dz)+.39
      // It drifts on while the lamp searches, and the lens is back behind it when the hook's turn comes.
      const blend=(1-M.smoothstep(distance,2,38))*(1-M.smoothstep(progress,.35,.85))
      const bx=x-20*Math.sin(a),bz=z+20*Math.cos(a)
      this.eye.set(M.lerp(this.eye.x,bx,blend),M.lerp(this.eye.y,Math.max(y+9,ground(bx,bz)+3),blend),
        M.lerp(this.eye.z,bz,blend))
      this.aim.set(M.lerp(this.aim.x,x+dx*.18,blend),M.lerp(this.aim.y,y-4,blend),M.lerp(this.aim.z,z+dz*.18,blend))
    }
    // An aeroplane's landing: the lens waits where it is going to stand, and it comes
    // out of the sky toward it. Its angle opens as it comes, so it is never a dot,
    // and the slow way round it after that begins from here.
    if(action==='land' && phase==='drive') {
      this.yaw=p.yaw;this.side=2.2;this.back=body*11.3;this.rise=2.4;this.forward=0;this.drop=1.15
      const a=this.yaw+this.side,lx=goal.x-this.back*Math.sin(a),lz=goal.z+this.back*Math.cos(a),near=Math.hypot(this.back,this.rise-this.drop)
      this.eye.set(lx,Math.max(ground(lx,lz)+2,goal.y+this.rise),lz)
      this.aim.set(x,y+this.drop,z)
      this.fov=2*M.radToDeg(Math.atan(Math.tan(M.degToRad(23.5))*(near/this.eye.distanceTo(this.aim))**.48))
    }
    // The rescue lands on the H seen from a low front three-quarter, then the
    // finisher orbits slowly, 16 m out and 4 m up (spec heli 8 and 10). The eye
    // swings round the helicopter rather than through it, comes down with it,
    // and the skids' thump bounces the lens once.
    if(p.id==='heli' && (action==='touchdown' && progress>0 || phase==='outro')) {
      const t=phase==='outro'?p.outroTime:0
      const blend=phase==='outro'?1:M.smoothstep(progress,0,.35)
      const ox=this.eye.x-x,oz=this.eye.z-z
      const from=Math.atan2(ox,-oz),turn=p.yaw+.8+M.smoothstep(t,.6,12)*2.2-from
      const a=from+Math.atan2(Math.sin(turn),Math.cos(turn))*blend
      const reach=M.lerp(Math.hypot(ox,oz),phase==='outro'?M.lerp(14,16,M.smoothstep(t,.6,2)):14,blend)
      const lift=M.lerp(this.eye.y-y,2.6+(phase==='outro'?1.6*M.smoothstep(t,.6,2):0),blend)
      const cx=x+reach*Math.sin(a),cz=z-reach*Math.cos(a)
      const thump=phase==='outro'?-.35*Math.exp(-t*7)*Math.sin(t*34):0
      this.eye.set(cx,Math.max(ground(cx,cz)+2,y+lift+thump),cz)
      this.aim.lerp(new Vector3(x,y+1.2,z),blend)
      this.fov=M.lerp(this.fov,50,blend)
    }
    // A side cut only during automated mail drops. Looking straight ahead
    // would put the parachute behind the pilot for the entire descent. The
    // lens stands across the yard from the house, so the bag, its circle and
    // the house it is for are in one picture.
    if(motion && action==='mail' && progress>0) {
      if(!this.mailing) {
        this.mailYaw=p.yaw
        const home=homeOf(goal),there=Math.atan2(home.x-goal.x,goal.z-home.z)-p.yaw
        const side=Math.sin(there)>0?-Math.PI/2:Math.PI/2,lean=there+Math.PI-side
        this.beside=side+M.clamp(Math.atan2(Math.sin(lean),Math.cos(lean)),-.4,.4)
      }
      this.mailing=true
      const bearing=this.mailYaw+this.beside-Math.PI/2+.25*(progress-.5)
      const ox=M.lerp(goal.x,x,.39),oz=M.lerp(goal.z,z,.39)
      const base=ground(goal.x,goal.z)
      const distance=Math.max(44,(y-base)*1.22)
      const mx=ox+distance*Math.cos(bearing),mz=oz+distance*Math.sin(bearing)
      this.eye.set(mx,Math.max(ground(mx,mz)+4,base+29+10*progress),mz)
      this.fov=63
      // The circle stays a hand above the lower edge, clear of the action bar.
      const low=Math.atan2(this.eye.y-base,Math.hypot(goal.x-mx,goal.z-mz))
      const down=low-Math.atan(.58*Math.tan(M.degToRad(this.fov/2)))
      this.aim.set(ox,this.eye.y-distance*Math.tan(down),oz)
    } else this.mailing=false
    this.lens=motion?hangBeside(p,this.eye,this.aim,this.fov):this.fov
  }
}
