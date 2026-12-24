import { performance } from '../../performance'
import { RoamDrive } from '../../roam-drive'
import type { Car, Drive, Tune } from '../../types'

// Their own car on the meadow: it drives as everywhere in the valley, stands on
// the slope of the ground and gives a little on its springs.

type Land=ConstructorParameters<typeof RoamDrive>[0]
type Floor=(x:number,z:number)=>number
const clamp=(v:number,a:number,b:number)=>v<a?a:v>b?b:v

export class Ride {
  readonly run:RoamDrive
  y=0
  pitch=0;roll=0;sag=0
  private sagging=0
  private readonly top:number
  constructor(land:Land,car:Car,tune:Tune,private readonly floor:Floor) {this.run=new RoamDrive(land,car,tune);this.top=car.topSpeed/3.6*performance(tune).top}
  get x() {return this.run.x} get z() {return this.run.z} get yaw() {return this.run.yaw}
  get speed() {return this.run.speed}
  put(x:number,z:number,yaw:number,speed=0) {
    const {run}=this
    run.x=x;run.z=z;run.yaw=yaw;run.speed=speed;run.steer=0
    this.sag=this.sagging=0;this.settle(9)
  }
  /** most: metres a second it does not exceed. */
  update(dt:number,input:Drive,most:number) {
    if(dt<=0)return
    const {run}=this,was=run.speed
    run.update(dt,{...input,throttle:Math.min(input.throttle,most/this.top)})
    this.sagging+=(was-run.speed)*.012
    this.settle(dt)
  }
  private settle(dt:number) {
    const {run,floor}=this,s=Math.sin(run.yaw),c=Math.cos(run.yaw),front=floor(run.x+s*1.3,run.z-c*1.3),rear=floor(run.x-s*1.3,run.z+c*1.3),right=floor(run.x+c*.8,run.z+s*.8),left=floor(run.x-c*.8,run.z-s*.8)
    const k=Math.min(1,dt*13)
    this.y+=((front+rear)/2-this.y)*Math.min(1,dt*24)
    this.pitch+=(Math.atan2(front-rear,2.6)-this.pitch)*k;this.roll+=(Math.atan2(right-left,1.6)-this.roll)*k
    this.sagging+=(-this.sag*170-this.sagging*13)*Math.min(dt,.05);this.sag=clamp(this.sag+this.sagging*Math.min(dt,.05),-.1,.08)
  }
}
