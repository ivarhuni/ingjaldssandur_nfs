import { PointLight, Vector3 } from 'three'
import type { VehicleModel } from './types'
import type { Slot } from './garage'

export type InspectionPart=Slot|'kit'|'paint'|'accent'|'bolt'|'neon'|''

interface Pose { angle:number, zoom:number, y:number, z:number }

// Reuse the vehicle's own axles, brakes, tyres and exhaust. Only the parked
// preview is advanced, so none of these inputs can reach a race or a save.
export class GarageInspection {
  readonly lamp=new PointLight(0x92cbff,31,10)
  private target=new Vector3()
  private pose?:Pose
  private part:InspectionPart=''
  private time=0
  private spin=0
  private steer=0
  private firing=0
  private active=false

  constructor() {
    this.lamp.position.set(-4,3,-3)
  }

  select(part:InspectionPart,burst=0) {
    this.part=part
    this.time=0
    this.firing=part==='nitrous' ? burst || .85 : 0
    this.pose=part ? {angle:0,zoom:1,y:0,z:0} : undefined
  }

  update(model:VehicleModel,dt:number,motion:boolean) {
    const {part,pose}=this
    const {front,rear,radius}=model.axles
    const {tractor,bike,lowDeck,tallCab=tractor}=model.root.userData
    if(motion) this.time+=dt
    const arc=Math.sin(1.06*this.time)
    const pass=Math.sin(1.83*this.time)
    const axis=tractor ? rear : front
    let rate=0, steering=0
    this.target.set(-4,3,-3)
    if(pose) {
      switch(part) {
        case 'kit':
          // Let the player read the new stance and ground clearance.
          pose.angle=-.92+.14*arc
          pose.zoom=.97
          pose.y=tractor ? -.23 : -.16
          pose.z=0
          this.target.set(-3.35,2.57,-3.22)
          break
        case 'paint':
          pose.angle=-.59+.125*arc
          pose.zoom=.876
          pose.y=.078
          pose.z=-.18
          this.target.set(-2.88,3.12,-1.15+2.81*pass)
          break
        case 'accent':
        case 'bolt':
        case 'neon':
          pose.angle=-1.46+.126*arc
          pose.zoom=part==='neon' ? .944 : 1
          pose.y=part==='neon' ? (tallCab ? -.722 : -.429) : 0
          pose.z=0
          this.target.set(-3.68,2.54,2.88*pass)
          break
        case 'rim':
        case 'finish':
        case 'tyres': {
          // A straight look at the casting, a cross-light for the metal,
          // then a three-quarter view of the tread rolling over the shoulder.
          const tread=part==='tyres', finish=part==='finish'
          const skew=tread ? .72+.103*arc : finish ? .29+.065*arc : .105
          pose.angle=-Math.PI/2+(tractor ? -skew : skew)
          pose.zoom=tractor ? .72 : bike ? .51 : tread ? .481 : .432
          pose.z=axis+(tractor ? -1 : 1)*Math.tan(skew)*(bike ? .1 : tractor ? 1.08 : .885)
          pose.y=radius-(tallCab ? 1.2 : .77)-.04
          steering=tread && !tractor ? -.53 : 0
          rate=tread ? 1.02 : finish ? .52 : 1.76
          this.target.set(bike ? -2.12 : -3.29,radius+.96,axis+(finish ? 2.25 : 1.1)*pass)
          break
        }
        case 'spoiler': {
          // The bike's winglets are beside the headlight, the Massey wing
          // rides above the cab and a road car carries its foil at the tail.
          pose.angle=(bike ? -.77 : -2.39)+.188*arc
          pose.zoom=bike ? .53 : tractor ? .62 : .525
          const wingY=tractor ? (lowDeck ? radius-.45 : .965) : (lowDeck ? .374 : .532)
          pose.y=(bike ? .018 : wingY)+.056*arc-(tallCab && !tractor ? .43 : 0)
          pose.z=bike ? -.81 : rear+.564
          this.target.set(-2.29+pass,tractor ? 4.26 : 3.31,bike ? -2.3 : 3.24)
          break
        }
        case 'cab':
          pose.angle=-1.43+.211*arc
          pose.zoom=.55
          pose.y=.766+.066*arc
          pose.z=.735
          this.target.set(-3.47,2.99,1.02+2.15*pass)
          break
        case 'nitrous':
          pose.angle=(bike ? -2.46 : -2.64)+.088*arc
          pose.zoom=bike ? .61 : .582
          pose.y=bike ? -.19 : tallCab ? -.425 : -.198
          pose.z=model.lamps.exhaust[2]-.19
          this.target.set(-2.55,1.77,3.9)
          break
      }
    }
    this.lamp.position.lerp(this.target,motion ? -Math.expm1(-6*dt) : 1)
    if(dt>0) {
      const turning=motion ? rate : 0
      const ease=-Math.expm1(-9*dt)
      this.spin+=(turning-this.spin)*ease
      this.steer+=(steering-this.steer)*ease
      if(this.spin<.005) this.spin=0
      // Hold ignition until the camera has reached the outlets. Let the
      // existing exhaust simulate the warm afterfire as the valve shuts.
      const jet=motion && part==='nitrous' && this.time>.34 && this.time<.34+this.firing
      const friend=!!model.root.userData.sandurFriend
      const running=motion && (friend || model.root.userData.sagaLamps || !!this.spin || (part==='nitrous' && this.time<.92+this.firing))
      if(running) model.update(dt,this.spin*radius,this.steer,false,jet,friend || part==='nitrous')
      else if(this.active) model.update(0,0,0,false,false,false)
      this.active=running
    }
    return pose
  }
}
