import type { Object3D, Vector3 } from 'three'
import { flightOf } from './item-flight'
import type { ReactionMark } from './reaction-pose'

// The chase lens while its car is thrown: it falls back and to the open side,
// follows a part of the way up and keeps its eye on the car, so the flight is
// seen whole against the land. Back behind the bumper once it stands again.
// From inside the car only the height is felt.

const near=(from:number,to:number,rate:number,dt:number)=>to+(from-to)*Math.exp(-rate*dt)

/** Metres from the thrown car: at most so far behind it, and between these above it. */
export const hitLens={behind:12, above:[2,5]} as const

export class HitLens {
  private share=0
  private height=0
  private side=0
  private big=0
  reset() {this.share=this.height=this.side=this.big=0}

  place(dt:number, mark:ReactionMark|null|undefined, react:number, car:Object3D, ground:number, eye:Vector3, target:Vector3,
    forward:Vector3, right:Vector3, inside:boolean, small=1) {
    // As small as an elf: the lens goes down after its car, and everybody else is a giant.
    let wider=0
    if(small<1 && !inside){
      const near=1-(1-small)*.74
      eye.sub(car.position).multiplyScalar(near).add(car.position)
      target.sub(car.position).multiplyScalar(near).add(car.position)
      wider=13*(1-small)
    }
    const f=mark ? flightOf(mark) : undefined
    const flying=!!f && react<f.air+f.first*.5, lift=f ? Math.max(0,car.position.y-ground) : 0
    if(flying)this.big=Math.min(1.25,f!.height/4)
    this.share=near(this.share,flying ? Math.min(1,.25+f!.height/3) : 0,flying ? 8 : 3.4,dt)
    this.height=near(this.height,lift,flying ? 13 : 7,dt)
    if(flying)this.side=near(this.side,-f!.side,5,dt)
    if(this.share<.004){this.share=0;return wider}
    const a=this.share
    if(inside){
      eye.y+=this.height*.92
      target.y+=this.height*.55
      return 0
    }
    eye.addScaledVector(forward,-(1.1+2.3*this.big)*a).addScaledVector(right,this.side*2.1*this.big*a)
    eye.y+=(.35+.16*this.big+.34*this.height)*a
    const look=.62*a
    target.x+=(car.position.x-target.x)*look
    target.z+=(car.position.z-target.z)*look
    target.y+=(car.position.y+.75-target.y)*look
    this.hold(eye,car.position,Math.min(1,a*1.8),small<1 ? 1-(1-small)*.74 : 1)
    return wider+3.5*a*this.big
  }

  // Never on the ground far behind a car that is up in the air, never under it:
  // through the whole flight the lens stays close behind and a little above.
  private hold(eye:Vector3, car:Vector3, share:number, size:number) {
    const low=car.y+hitLens.above[0]*size, high=car.y+hitLens.above[1]*size
    eye.y+=(Math.min(high,Math.max(low,eye.y))-eye.y)*share
    const x=eye.x-car.x, z=eye.z-car.z, far=Math.hypot(x,z), most=hitLens.behind*size
    if(far<=most)return
    const pull=(1-most/far)*share
    eye.x-=x*pull
    eye.z-=z*pull
  }
}
