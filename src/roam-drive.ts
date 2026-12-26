import { bridge, deckHalfLength, descentWidth } from './descent'
import { crash, crashStep } from './crash-guard'
import { FixedClock, fixedStep } from './fixed-clock'
import { performance } from './performance'
import { mayday, maydayFrom, type RescueWhy } from './rescue-call'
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
  /** A drawn river, water or gravel, stands more than 35 cm over the ground here (terrain-height.ts). */
  deep?(x:number,z:number):boolean
  /** Free Roam: metres to the middle of the nearest road, and the lie of the land. */
  pace?:{road(x:number,z:number):number,height(x:number,z:number):number}
}

/** The top of Free Roam on a road and beside it, m/s: 120 and 70 km/h. */
export const roadPace=33, fieldPace=19.5
/** What is left of the pace on a slope that rises by so much a metre: 15 km/h at 45 %, and beyond that nothing climbs. */
export const climb=(grade:number)=>Math.min(1,Math.max(.2,1-(grade-.15)/.3))*Math.min(1,Math.max(0,(.85-grade)/.3))

// The simulation steps on the shared fixed 120 Hz clock (src/fixed-clock.ts).
export const roamStep = fixedStep

type Pose = {x:number,z:number,yaw:number}

// The deck over Áin carries a car as far out as it is built: the lane and the lip of 20 cm under the parapets (road-surface.ts),
// and the road at both its ends. Beside it is the river.
const lip=.2, ends=12

function onDeck(x:number,z:number) {
  const dx=x-deck.position.x, dz=z-deck.position.z
  const along=dx*deck.forward.x+dz*deck.forward.z
  return Math.abs(along)<=ends && Math.abs(dx*deck.right.x+dz*deck.right.z)<=descentWidth(bridge+along)/2+lip
}

// Outside the valley, in a farm yard, or in water that no deck lies over.
export function offLimits(land:Ground,x:number,z:number) {
  if(Math.abs(x)>3260 || z>6130 || z< -3260 || land.inYard(x,z)) return true
  return land.wet(x,z) && !onDeck(x,z)
}

/** The cut that Áin runs through beside the bridge: four metres straight down, and no place for a wheel. */
function inCut(x:number,z:number) {
  const dx=x-deck.position.x, dz=z-deck.position.z
  return Math.abs(dx*deck.forward.x+dz*deck.forward.z)<deckHalfLength && Math.abs(dx*deck.right.x+dz*deck.right.z)<8
}

// The corners of a car: half its breadth and half its length.
const beam=.9, nose=2.1
/** The middle of the car is dry, but the river stands in its doors or over its bonnet, or it hangs over the edge beside the bridge. */
export function aground(land:Ground,x:number,z:number,yaw:number) {
  if(!land.deep || onDeck(x,z)) return false
  const fx=Math.sin(yaw),fz=-Math.cos(yaw)
  for(let i=0;i<4;i++) {
    const a=i<2?nose:-nose,b=i%2?beam:-beam,cx=x+a*fx-b*fz,cz=z+a*fz+b*fx
    if(land.deep(cx,cz) || inCut(cx,cz)) return true
  }
  return false
}

// Where the houses answer for themselves, only the valley's edge and the water are left.
const opened=new WeakMap<Ground,Ground>()
export function openYards(land:Ground) {
  let open=opened.get(land)
  if(!open)opened.set(land,open={wet:(x,z)=>land.wet(x,z),inYard:()=>false,deep:(x,z)=>!!land.deep?.(x,z)})
  return open
}

// The nearest dry point on 624, facing along the road. Only search on
// reset. Reuse one frame and stay clear of the bridge.
export function roadRecovery(land:Ground,from:{x:number,z:number}) {
  const frame=road624.at(0), way=()=>Math.atan2(frame.forward.x,-frame.forward.z)
  let best=Infinity, at=0
  for(let d=0;d<=road624.length;d+=10) {
    if(Math.abs(d-bridge)<20) continue
    const {x,z}=road624.at(d,frame).position
    const error=(x-from.x)**2+(z-from.z)**2
    if(error<best && !offLimits(land,x,z) && !aground(land,x,z,way())) {best=error;at=d}
  }
  const {position}=road624.at(at,frame)
  return {x:position.x,z:position.z,yaw:way()}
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
  private steep = 0
  private soaked = 0
  private empty = false
  private readonly spec
  private ticks = 0
  private readonly wish = crashStep()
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

  // Back on the road at once. What the players see is TF-LÓA bringing the
  // vehicle there from where it was (src/rescue-call.ts).
  private recover(why?:RescueWhy) {
    if(why)maydayFrom(why,{...this.now,speed:this.speed})
    crash.guard?.moved?.(this)
    const {x,z,yaw}=roadRecovery(this.land,this.now)
    this.x=x
    this.z=z
    this.yaw=yaw
    this.speed=this.steer=this.stopTime=this.blockage=this.steep=this.soaked=0
    this.boosting=this.braking=false
    this.recovered=true
  }

  update(dt:number,input:Drive) {
    this.impact=0
    this.recovered=false
    // No time at all is a mission that places its vehicle, not somebody who asks.
    if(input.reset) {this.recover(dt?'call':undefined);return}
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

    const best=this.car.topSpeed/3.6*top*(this.boosting?boost.top:1)
    let limit=best, hill=0
    const {pace}=this.land
    if(pace) {
      const {x,z,yaw}=this.now, way=Math.sign(this.speed)||1
      hill=(pace.height(x+4*way*Math.sin(yaw),z-4*way*Math.cos(yaw))-pace.height(x,z))/4
      limit=Math.min(limit,(pace.road(x,z)<4?roadPace:fieldPace)*(this.boosting?1.25:1))*climb(hill)
    }
    const target=this.braking ? (reverse && this.stopTime>.28 ? -7*input.brake : 0) : Math.min(limit,best*input.throttle)
    const acceleration=this.car.acceleration*power+(this.boosting?boost.thrust:0)
    const rate=input.handbrake ? 21 : this.braking ? 15 : target>this.speed ? acceleration : this.speed>limit ? 9 : 4.8
    this.speed=approach(this.speed,target,rate*dt)
    this.steer=approach(this.steer,input.steer,5*dt)
    const speed=Math.abs(this.speed)
    const turn=Math.min(speed*.24,1.85)/(1+speed*.029)
    const now=this.now
    now.yaw+=Math.sign(this.speed)*this.steer*turn*dt*grip*this.car.grip
    // Too steep for wheels, or standing in the water: TF-LÓA comes.
    this.steep=hill>.4 && speed<3 && input.throttle>.05?this.steep+dt:0
    this.soaked=speed<1 && (this.land.wet(now.x,now.z) && offLimits(openYards(this.land),now.x,now.z) || aground(this.land,now.x,now.z,now.yaw))?this.soaked+dt:0
    if(this.steep>5 || this.soaked>1) {this.recover(this.soaked>1?'water':'stuck');return}
    const x=now.x+Math.sin(now.yaw)*this.speed*dt
    const z=now.z-Math.cos(now.yaw)*this.speed*dt
    // The world answers (crash-world.ts): what stands there gives way or throws the car, and the yards are open.
    const {guard}=crash,{wish}=this
    if(guard) {
      wish.x=x;wish.z=z;wish.yaw=now.yaw
      wish.vx=Math.sin(now.yaw)*this.speed;wish.vz=-Math.cos(now.yaw)*this.speed
      const thrown=guard.step(this,wish,dt), sunk=thrown && !wish.air && aground(this.land,wish.x,wish.z,wish.yaw), out=thrown && !wish.air && (sunk || offLimits(openYards(this.land),wish.x,wish.z)), swims=out && (sunk || this.land.wet(wish.x,wish.z))
      if(thrown && !out || swims) {
        now.x=wish.x;now.z=wish.z;now.yaw=wish.yaw
        this.speed=wish.vx*Math.sin(now.yaw)-wish.vz*Math.cos(now.yaw)
        this.impact=Math.max(this.impact,wish.hit)
        this.blockage=0
        // A flight may cross the river. Whoever comes down in it is fetched from there.
        if(swims) {mayday({why:'water',from:{x:wish.x,z:wish.z,yaw:wish.yaw,vx:wish.vx,vz:wish.vz}});this.recover()}
        return
      }
    }
    const deep=aground(this.land,x,z,now.yaw)
    if(deep || offLimits(guard?openYards(this.land):this.land,x,z)) {
      const wet=deep || this.land.wet(x,z)
      // A vehicle that runs into the river goes in.
      if(wet&&speed>3) {this.recover('water');return}
      this.impact=Math.max(this.impact,Math.min(1,speed/23))
      this.speed=0
      this.blockage+=dt
      if(this.blockage>.45)this.recover(wet?'water':this.land.inYard(x,z)?'stuck':'edge')
    } else {
      now.x=x
      now.z=z
      this.blockage=Math.max(0,this.blockage-dt)
    }
  }
}
