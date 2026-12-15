import { bridge } from './descent'
import { performance } from './performance'
import { road624 } from './road-624'
import type { Car, Drive, Tune } from './types'

// The open yard at Brekka, facing out towards the lane.
export const roamStart = { x:8, z:2 }
const deck = road624.at(bridge)
const approach = (a:number,b:number,step:number)=>a+Math.max(-step,Math.min(step,b-a))

type Ground = {
  wet(x:number,z:number):boolean
  inYard(x:number,z:number):boolean
}

// Drive in world space. The open stage supplies a safe road to return to,
// but puts no constraints on steering or how far off the road you go.
export class RoamDrive {
  x = roamStart.x
  z = roamStart.z
  yaw = Math.PI/2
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

  constructor(private land:Ground, private car:Car, tune:Tune) {
    this.spec = performance(tune)
  }

  private blocked(x:number,z:number) {
    if(Math.abs(x)>3260 || z>6130 || z< -3260 || this.land.inYard(x,z)) return true
    if(!this.land.wet(x,z)) return false
    const dx=x-deck.position.x, dz=z-deck.position.z
    return Math.abs(dx*deck.right.x+dz*deck.right.z)>2.25 ||
      Math.abs(dx*deck.forward.x+dz*deck.forward.z)>12
  }

  private recover() {
    // Only search on reset. Reuse one frame and stay clear of the bridge.
    const frame=road624.at(0)
    let best=Infinity, at=0
    for(let d=0;d<=road624.length;d+=10) {
      if(Math.abs(d-bridge)<20) continue
      const {x,z}=road624.at(d,frame).position
      const error=(x-this.x)**2+(z-this.z)**2
      if(error<best && !this.blocked(x,z)) {best=error;at=d}
    }
    const {position,forward}=road624.at(at,frame)
    this.x=position.x
    this.z=position.z
    this.yaw=Math.atan2(forward.x,-forward.z)
    this.speed=this.steer=this.stopTime=this.blockage=0
    this.boosting=this.braking=false
    this.recovered=true
  }

  update(dt:number,input:Drive) {
    this.impact=0
    this.recovered=false
    if(input.reset) {this.recover();return}
    const steps=Math.ceil(dt*120)
    for(let i=0;i<steps && !this.recovered;i++) this.tick(dt/steps,input)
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
    this.yaw+=Math.sign(this.speed)*this.steer*turn*dt*grip*this.car.grip
    const x=this.x+Math.sin(this.yaw)*this.speed*dt
    const z=this.z-Math.cos(this.yaw)*this.speed*dt
    if(this.blocked(x,z)) {
      this.impact=Math.max(this.impact,Math.min(1,speed/23))
      this.speed=0
      this.blockage+=dt
      if(this.blockage>.45)this.recover()
    } else {
      this.x=x
      this.z=z
      this.blockage=Math.max(0,this.blockage-dt)
    }
  }
}
