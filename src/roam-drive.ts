import { bridge } from './descent'
import { FixedClock, fixedStep } from './fixed-clock'
import { performance } from './performance'
import { road624 } from './road-624'
import type { StepFeed, StoryStep } from './story-vehicle'
import type { Car, Drive, Tune } from './types'

// The open yard at Brekka, facing out towards the lane.
export const roamStart = { x:8, z:2 }
const deck = road624.at(bridge)
const approach = (a:number,b:number,step:number)=>a+Math.max(-step,Math.min(step,b-a))

export type Ground = {
  wet(x:number,z:number):boolean
  inYard(x:number,z:number):boolean
}

// The simulation steps on the shared fixed 120 Hz clock (src/fixed-clock.ts).
export const roamStep = fixedStep

type Pose = {x:number,z:number,yaw:number}

// Outside the valley, in a farm yard, or in water away from the bridge deck.
export function offLimits(land:Ground,x:number,z:number) {
  if(Math.abs(x)>3260 || z>6130 || z< -3260 || land.inYard(x,z)) return true
  if(!land.wet(x,z)) return false
  const dx=x-deck.position.x, dz=z-deck.position.z
  return Math.abs(dx*deck.right.x+dz*deck.right.z)>2.25 ||
    Math.abs(dx*deck.forward.x+dz*deck.forward.z)>12
}

// The nearest dry point on 624, facing along the road. Only search on
// reset. Reuse one frame and stay clear of the bridge.
export function roadRecovery(land:Ground,from:{x:number,z:number}) {
  const frame=road624.at(0)
  let best=Infinity, at=0
  for(let d=0;d<=road624.length;d+=10) {
    if(Math.abs(d-bridge)<20) continue
    const {x,z}=road624.at(d,frame).position
    const error=(x-from.x)**2+(z-from.z)**2
    if(error<best && !offLimits(land,x,z)) {best=error;at=d}
  }
  const {position,forward}=road624.at(at,frame)
  return {x:position.x,z:position.z,yaw:Math.atan2(forward.x,-forward.z)}
}

// Drive in world space. The open stage supplies a safe road to return to,
// but puts no constraints on steering or how far off the road you go.
// x, z and yaw read the pose carried forward from the last step by the time
// not yet simulated, so a display rate that is not a multiple of 120 Hz
// still moves smoothly. At 30, 60 and 120 Hz nothing is left over and the
// pose is the step's own. Setting one places the vehicle exactly there and
// drops the sliver of time not yet simulated.
export class RoamDrive {
  private readonly now:Pose = {x:roamStart.x, z:roamStart.z, yaw:Math.PI/2}
  private readonly clock = new FixedClock()
  private spin = 0
  speed = 0
  steer = 0
  braking = false
  boosting = false
  nitro = 1
  impact = 0
  recovered = false
  private stopTime = 0
  private blockage = 0
  private empty = false
  private readonly spec
  private ticks = 0
  private readonly record:StoryStep = {tick:0,x:0,z:0,yaw:0,vx:0,vz:0,side:0,airborne:false}
  // Called after every fixed step (src/story-vehicle.ts StepFeed).
  onStep?:StepFeed

  constructor(private land:Ground, private car:Car, tune:Tune) {
    this.spec = performance(tune)
  }

  get x() { const {carry}=this.clock; return carry ? this.now.x+Math.sin(this.now.yaw)*this.speed*carry : this.now.x }
  set x(value:number) { this.now.x=value;this.clock.drop() }
  get z() { const {carry}=this.clock; return carry ? this.now.z-Math.cos(this.now.yaw)*this.speed*carry : this.now.z }
  set z(value:number) { this.now.z=value;this.clock.drop() }
  get yaw() { return this.now.yaw+this.spin*this.clock.carry }
  set yaw(value:number) { this.now.yaw=value;this.clock.drop();this.spin=0 }
  // The latest simulated pose, without the time carried forward.
  get state():Readonly<Pose> { return this.now }
  // The latest step as a StoryStep record, refilled in place on every read.
  get stepped():Readonly<StoryStep> {
    const step=this.record, now=this.now
    step.tick=this.ticks
    step.x=now.x
    step.z=now.z
    step.yaw=now.yaw
    step.vx=this.speed?Math.sin(now.yaw)*this.speed:0
    step.vz=this.speed?-Math.cos(now.yaw)*this.speed:0
    return step
  }

  private recover() {
    const {x,z,yaw}=roadRecovery(this.land,this.now)
    this.x=x
    this.z=z
    this.yaw=yaw
    this.speed=this.steer=this.stopTime=this.blockage=0
    this.boosting=this.braking=false
    this.recovered=true
  }

  update(dt:number,input:Drive) {
    this.impact=0
    this.recovered=false
    if(input.reset) {this.recover();return}
    this.clock.add(dt)
    while(!this.recovered && this.clock.step()) {
      const yaw=this.now.yaw
      this.tick(roamStep,input)
      this.spin=(this.now.yaw-yaw)/roamStep
      this.ticks++
      this.onStep?.(this.stepped)
    }
    this.clock.settle()
    if(this.recovered) {this.clock.drop();this.spin=0}
  }

  private tick(dt:number,input:Drive) {
    const {boost,power,top,grip}=this.spec
    const reverse=input.brake>.05 && input.throttle<.05 && !input.handbrake
    if(!reverse || this.speed>.2) this.stopTime=0
    else if(Math.abs(this.speed)<.2) this.stopTime+=dt
    this.braking=input.brake>.05 || input.handbrake
    if(!input.boost || this.nitro>=.18) this.empty=false
    this.boosting=input.boost && !this.empty && this.nitro>0 && this.speed>4 &&
      input.throttle>.05 && !this.braking
    if(this.boosting) {
      this.nitro=Math.max(0,this.nitro-dt*boost.drain)
      if(!this.nitro)this.empty=true
    } else this.nitro=Math.min(1,this.nitro+dt*boost.refill)

    const limit=this.car.topSpeed/3.6*top*(this.boosting?boost.top:1)
    const target=this.braking ? (reverse && this.stopTime>.28 ? -7*input.brake : 0) : limit*input.throttle
    const acceleration=this.car.acceleration*power+(this.boosting?boost.thrust:0)
    const rate=input.handbrake ? 21 : this.braking ? 15 : target>this.speed ? acceleration : 4.8
    this.speed=approach(this.speed,target,rate*dt)
    this.steer=approach(this.steer,input.steer,5*dt)
    const speed=Math.abs(this.speed)
    const turn=Math.min(speed*.24,1.85)/(1+speed*.029)
    const now=this.now
    now.yaw+=Math.sign(this.speed)*this.steer*turn*dt*grip*this.car.grip
    const x=now.x+Math.sin(now.yaw)*this.speed*dt
    const z=now.z-Math.cos(now.yaw)*this.speed*dt
    if(offLimits(this.land,x,z)) {
      this.impact=Math.max(this.impact,Math.min(1,speed/23))
      this.speed=0
      this.blockage+=dt
      if(this.blockage>.45)this.recover()
    } else {
      now.x=x
      now.z=z
      this.blockage=Math.max(0,this.blockage-dt)
    }
  }
}
