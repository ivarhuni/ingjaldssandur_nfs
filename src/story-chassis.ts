import { makeTune } from './cars'
import { crash, crashStep } from './crash-guard'
import { FixedClock, fixedStep } from './fixed-clock'
import { performance } from './performance'
import { mayday, type RescueWhy } from './rescue-call'
import { offLimits, openYards, roadRecovery, roamStart } from './roam-drive'
import type { Handling, Kicker } from './story-profiles'
import { surfaceAt, type Surface, type SurfaceLand } from './story-surface'
import type { StepFeed, StoryStep, StoryVehicle } from './story-vehicle'
import type { Car, Drive } from './types'

export type ChassisLand = SurfaceLand & {
  inYard(x:number,z:number):boolean
  height(x:number,z:number):number
}

const g=9.81
const approach=(a:number,b:number,step:number)=>a+Math.max(-step,Math.min(step,b-a))
type Pose={x:number,z:number,yaw:number}
// How long, and how fast in rad/s, the nose swings along a wall.
const wallTurn=.2,wallSwing=10

// The Saga's ground body. It reads the same controls as RoamDrive, with the
// same throttle, brake and boost servo, but keeps a world-space velocity:
// a turn leaves sideways slip that the surface's friction removes, slopes
// pull along and across the heading, and a wall turns the vehicle along it
// instead of stopping it dead. A governor holds every turn, guided or by
// hand, inside 85 % of the grip there is. Over a crest it hugs the ground
// and eases off; it leaves the ground only over an authored kicker. It
// cannot roll over.
// It steps on the shared fixed clock and shows its pose carried forward,
// like RoamDrive, and it ignores the garage tune: the car's stock spec
// drives every chapter alike.
export class StoryChassis implements StoryVehicle {
  private readonly now:Pose={x:roamStart.x,z:roamStart.z,yaw:Math.PI/2}
  private readonly clock=new FixedClock()
  private spin=0
  // World-space velocity, m/s.
  private vx=0
  private vz=0
  private y=0
  private vy=0
  airborne=false
  surface:Surface='grass'
  steer=0
  braking=false
  boosting=false
  nitro=1
  impact=0
  recovered=false
  private stopTime=0
  private blockage=0
  private touching=false
  // After a glancing touch the nose swings along the wall, and the slide
  // along it is not scrubbed as sideways slip meanwhile.
  private wall=0
  private wallYaw=0
  private empty=false
  // Seconds left easing off after the ground fell away under a crest.
  private bleed=0
  // A placement settles on the ground before the next step.
  private grounded=false
  // Where the surface was last read; it is read again every half metre.
  private readonly probe={x:NaN,z:NaN}
  private readonly spec
  private ticks=0
  private readonly wish=crashStep()
  private readonly record:StoryStep={tick:0,x:0,z:0,yaw:0,vx:0,vz:0,side:0,airborne:false}
  // Called after every fixed step (src/story-vehicle.ts StepFeed).
  onStep?:StepFeed

  constructor(private readonly land:ChassisLand,private readonly car:Car,private readonly handling:Handling,
    private readonly winter:boolean,private readonly kickers:readonly Kicker[]=[]) {
    this.spec=performance(makeTune(car))
  }

  get x() {const {carry}=this.clock;return carry?this.now.x+this.vx*carry:this.now.x}
  set x(value:number) {this.now.x=value;this.place()}
  get z() {const {carry}=this.clock;return carry?this.now.z+this.vz*carry:this.now.z}
  set z(value:number) {this.now.z=value;this.place()}
  get yaw() {return this.now.yaw+this.spin*this.clock.carry}
  set yaw(value:number) {this.now.yaw=value;this.place()}
  // Forward speed along the heading. Setting it drops any slip.
  get speed() {
    if(!this.vx && !this.vz)return 0
    return this.vx*Math.sin(this.now.yaw)-this.vz*Math.cos(this.now.yaw)
  }
  set speed(value:number) {
    this.vx=value?Math.sin(this.now.yaw)*value:0
    this.vz=value?-Math.cos(this.now.yaw)*value:0
  }
  // Sideways slip, positive to the right.
  get side() {
    if(!this.vx && !this.vz)return 0
    return this.vx*Math.cos(this.now.yaw)+this.vz*Math.sin(this.now.yaw)
  }
  // The latest simulated pose, without the time carried forward.
  get state():Readonly<Pose> {return this.now}
  // The latest step as a StoryStep record, refilled in place on every read.
  get stepped():Readonly<StoryStep> {
    const step=this.record,now=this.now
    step.tick=this.ticks
    step.x=now.x
    step.z=now.z
    step.yaw=now.yaw
    step.vx=this.vx
    step.vz=this.vz
    step.side=this.side
    step.airborne=this.airborne
    return step
  }

  private overKicker(x:number,z:number) {
    for(const k of this.kickers)if((x-k.x)**2+(z-k.z)**2<k.r*k.r)return true
    return false
  }

  private place() {
    this.clock.drop()
    this.spin=0
    this.grounded=false
  }

  // On the road at once; TF-LÓA shows how (src/rescue-call.ts).
  private recover(why?:RescueWhy) {
    const {now}=this
    if(why)mayday({why,from:{x:now.x,z:now.z,yaw:now.yaw,vx:this.vx,vz:this.vz}})
    crash.guard?.moved?.(this)
    const {x,z,yaw}=roadRecovery(this.land,this.now)
    this.x=x
    this.z=z
    this.yaw=yaw
    this.vx=this.vz=this.steer=this.stopTime=this.blockage=this.bleed=0
    this.touching=false
    this.wall=0
    this.boosting=this.braking=false
    this.recovered=true
  }

  update(dt:number,input:Drive) {
    if(!this.grounded) {
      this.y=this.land.height(this.now.x,this.now.z)
      this.vy=0
      this.airborne=false
      this.probe.x=NaN
      this.grounded=true
    }
    this.impact=0
    this.recovered=false
    if(input.reset) {this.recover(dt?'call':undefined);return}
    this.clock.add(dt)
    while(!this.recovered && this.clock.step()) {
      const yaw=this.now.yaw
      this.tick(fixedStep,input)
      this.spin=(this.now.yaw-yaw)/fixedStep
      this.ticks++
      this.onStep?.(this.stepped)
    }
    this.clock.settle()
    if(this.recovered) {this.clock.drop();this.spin=0}
  }

  private tick(h:number,input:Drive) {
    const {boost,power,top,grip}=this.spec
    const {land,now}=this
    const handling=this.handling
    if(this.wall>0) {
      this.wall-=h
      const turn=Math.atan2(Math.sin(this.wallYaw-now.yaw),Math.cos(this.wallYaw-now.yaw))
      now.yaw+=Math.max(-wallSwing*h,Math.min(wallSwing*h,turn))
    }
    const fx=Math.sin(now.yaw),fz=-Math.cos(now.yaw)
    let vf=this.vx*fx+this.vz*fz, vs=this.vx*-fz+this.vz*fx
    if(!(Math.abs(now.x-this.probe.x)+Math.abs(now.z-this.probe.z)<=.5)) {
      this.surface=surfaceAt(land,now.x,now.z,this.winter)
      this.probe.x=now.x
      this.probe.z=now.z
    }
    const traction=handling.mu[this.surface]*g
    // The servo reads its input exactly as RoamDrive.tick does.
    const reverse=input.brake>.05 && input.throttle<.05 && !input.handbrake
    if(!reverse || vf>.2) this.stopTime=0
    else if(Math.abs(vf)<.2) this.stopTime+=h
    this.braking=input.brake>.05 || input.handbrake
    this.steer=approach(this.steer,input.steer,5*h)
    const speed=Math.abs(vf)
    const turn=Math.min(speed*.24,1.85)/(1+speed*.029)
    const omega=Math.sign(vf)*this.steer*turn*grip*this.car.grip
    // Never ask the tyres for more than 85 % of the grip in a turn, guided
    // or by hand.
    const governor=Math.abs(omega)>1e-3?Math.max(4,.85*traction/Math.abs(omega)):Infinity
    // Nitro waits while the governor holds the vehicle back, so it fires on
    // the way out of a turn, not into one.
    if(!input.boost || this.nitro>=.18) this.empty=false
    this.boosting=input.boost && !this.empty && this.nitro>0 && vf>4 &&
      input.throttle>.05 && !this.braking && !this.airborne && governor>=vf
    if(this.boosting) {
      this.nitro=Math.max(0,this.nitro-h*boost.drain)
      if(!this.nitro)this.empty=true
    } else this.nitro=Math.min(1,this.nitro+h*boost.refill)
    const limit=this.car.topSpeed/3.6*top*(this.boosting?boost.top:1)
    let target=this.braking ? (reverse && this.stopTime>.28 ? -7*input.brake : 0) : limit*input.throttle
    if(!this.braking)target=Math.min(target,governor)
    // After the ground fell away under a crest, ease off for a moment.
    if(this.bleed>0) {
      this.bleed-=h
      target=Math.min(target,Math.max(4,speed-1.5))
    }
    const acceleration=this.car.acceleration*power+(this.boosting?boost.thrust:0)
    // Off the pedal the vehicle coasts gently, so a child's taps add up; the
    // governor still sheds speed into a turn at RoamDrive's 4.8.
    const coast=input.throttle<.05 && vf<=governor ? 1.2 : 4.8
    const rate=input.handbrake ? 21 : this.braking ? 15 : target>vf ? acceleration : coast
    // Driving force spins the wheels beyond the grip, but nitro pushes past
    // it; brakes keep their rate.
    let along=Math.max(-rate,Math.min(rate,(target-vf)/h))
    if(along*vf>0 || (!vf && along>0))
      along=Math.sign(along)*Math.min(Math.abs(along),traction+(this.boosting?boost.thrust:0))
    if(this.airborne)along=0
    // Slope pull along and across the heading, from 1 m central differences.
    let gf=0,gs=0
    if(!this.airborne) {
      const gradeF=(land.height(now.x+fx,now.z+fz)-land.height(now.x-fx,now.z-fz))/2
      const gradeS=(land.height(now.x-fz,now.z+fx)-land.height(now.x+fz,now.z-fx))/2
      gf=-g*handling.slope*gradeF/Math.hypot(1,gradeF)
      gs=-g*handling.slope*gradeS/Math.hypot(1,gradeS)
    }
    // Braked to a stop, static friction holds the vehicle on any slope it
    // can grip, exactly where it is.
    const hold=this.braking && !target && !this.airborne && Math.abs(vf)<=rate*h &&
      Math.abs(gf)<traction && Math.abs(gs)<traction
    if(hold)vf=0
    else {
      const roll=this.airborne||speed<.05?0:-Math.sign(vf)*Math.min(speed/h,handling.roll[this.surface])
      vf+=(along+gf+roll)*h
      vs+=gs*h
    }
    // Turn the body. The velocity stays in the world, so a turn becomes
    // sideways slip that friction must remove.
    const slip=Math.min(1,Math.abs(vs)/Math.max(2,speed))
    const dyaw=(this.airborne?omega*.25:omega*(1-.5*slip))*h
    if(dyaw) {
      const c=Math.cos(dyaw),s=Math.sin(dyaw)
      const f=vf*c+vs*s
      vs=-vf*s+vs*c
      vf=f
      now.yaw+=dyaw
    }
    if(!this.airborne && this.wall<=0) {
      // The handbrake lets the rear step out, until the vehicle stops.
      const lateral=(input.handbrake && !hold?.45:1)*traction*h
      vs=Math.abs(vs)<=lateral?0:vs-Math.sign(vs)*lateral
      const cap=handling.slideCap*Math.max(2,Math.abs(vf))
      if(Math.abs(vs)>cap)vs=Math.sign(vs)*cap
    }
    const nx=Math.sin(now.yaw),nz=-Math.cos(now.yaw)
    this.vx=vf||vs?nx*vf-nz*vs:0
    this.vz=vf||vs?nz*vf+nx*vs:0
    let x=now.x+this.vx*h, z=now.z+this.vz*h
    // The world answers (crash-world.ts): what stands there gives way or throws the car, and the yards are open.
    const {guard}=crash,{wish}=this,edge=guard?openYards(land):land
    if(guard) {
      wish.x=x;wish.z=z;wish.yaw=now.yaw;wish.vx=this.vx;wish.vz=this.vz
      const thrown=guard.step(this,wish,h), out=thrown && !wish.air && offLimits(edge,wish.x,wish.z), swims=out && land.wet(wish.x,wish.z)
      if(thrown && !out || swims) {
        now.x=wish.x;now.z=wish.z;now.yaw=wish.yaw
        this.vx=wish.vx;this.vz=wish.vz
        this.impact=Math.max(this.impact,wish.hit)
        this.y=land.height(now.x,now.z);this.vy=0;this.airborne=false
        this.blockage=this.wall=0;this.touching=false
        // A flight may cross the river. Whoever comes down in it is fetched from there.
        if(swims)this.recover('water')
        return
      }
    }
    if(offLimits(edge,x,z)) {
      // Find the open side from four probes. A glancing touch turns the nose
      // along the wall and slides on; a square hit stops against it. Only
      // the first touch scrubs speed.
      let ox=0,oz=0
      for(let i=0;i<4;i++) {
        const ax=i<2?1-2*i:0,az=i<2?0:5-2*i
        if(!offLimits(edge,now.x+ax*1.5,now.z+az*1.5)) {ox+=ax;oz+=az}
      }
      let n=Math.hypot(ox,oz)
      if(!n) {ox=-this.vx;oz=-this.vz;n=Math.hypot(ox,oz)||1}
      ox/=n
      oz/=n
      const into=this.vx*ox+this.vz*oz
      // Along the bank she slides, but whoever drives at the river goes in.
      if(into<-3.5&&land.wet(x,z)) {this.recover('water');return}
      const scrub=this.touching?1:.8
      // The way along the wall that the nose points.
      const way=nx*-oz+nz*ox>=0?1:-1
      const tx=-oz*way,tz=ox*way
      if(nx*tx+nz*tz>=.5) {
        const glide=Math.max(0,this.vx*tx+this.vz*tz)*scrub
        this.vx=tx*glide
        this.vz=tz*glide
        this.wall=wallTurn
        this.wallYaw=Math.atan2(tx,-tz)
      } else {
        if(into<0) {
          this.vx-=into*ox
          this.vz-=into*oz
        }
        this.vx*=scrub
        this.vz*=scrub
      }
      this.touching=true
      this.impact=Math.max(this.impact,Math.min(1,Math.abs(into)/23))
      x=now.x+this.vx*h
      z=now.z+this.vz*h
      if(offLimits(edge,x,z)) {x=now.x;z=now.z}
      // Pinned against it, crawling slower than half a metre a second, the
      // vehicle is put back on the road after 0.45 s, as RoamDrive is.
      if(Math.hypot(x-now.x,z-now.z)<.5*h) {
        this.blockage+=h
        if(this.blockage>.45) {this.recover(land.wet(x,z)?'water':land.inYard(x,z)?'stuck':'edge');return}
      } else this.blockage=Math.max(0,this.blockage-h)
    } else {
      this.touching=false
      this.blockage=Math.max(0,this.blockage-h)
    }
    // Follow the ground. Where it falls away faster than a ballistic arc,
    // fly only over a kicker; anywhere else hug the crest.
    const floor=land.height(x,z)
    if(!this.airborne) {
      const follow=(floor-this.y)/h
      const arc=this.y+this.vy*h-.5*g*handling.air*h*h
      const launch=arc>floor+.03 && this.vy>follow+.4 && speed>6
      if(launch && this.overKicker(x,z)) {
        this.airborne=true
        this.vy-=g*handling.air*h
        this.y=arc
      } else {
        if(launch)this.bleed=.25
        this.vy=follow
        this.y=floor
      }
    } else {
      this.vy-=g*handling.air*h
      this.y+=this.vy*h
      if(this.y<=floor) {
        const landing=Math.min(1,Math.max(0,((floor-this.y)/h-this.vy)/9))
        this.impact=Math.max(this.impact,landing*.5)
        this.airborne=false
        this.y=floor
        this.vy=0
      }
    }
    now.x=x
    now.z=z
  }
}
