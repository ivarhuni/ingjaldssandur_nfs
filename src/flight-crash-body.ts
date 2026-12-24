import * as T from 'three'

// How something heavy meets the valley: a stiff body with a handful of places
// that can touch. Every place that is under the ground is pushed out of it,
// held back by it and turned by it, so a wing that digs in swings the whole
// machine round and a nose that catches lifts the tail. Nothing here draws.

export type Height=(x:number,z:number)=>number
export interface Touch { readonly at:T.Vector3, readonly grip:number }
/** Something hit the ground: when, where and how fast it came down. */
export interface Knock { t:number, x:number, y:number, z:number, hard:number }
export interface BodyWays {
  /** How the ground pushes back, a second squared, and how much of a blow it swallows. */
  readonly stiff:number, readonly damp:number
  /** How the air holds it back and calms its turning, a second. */
  readonly air:number, readonly calm:number
  /** Metres a second squared. */
  readonly fall?:number
}
export const fixed=1/240
const arm=new T.Vector3(), n=new T.Vector3(), speed=new T.Vector3(), push=new T.Vector3(), turn=new T.Vector3(), own=new T.Vector3()
const all=new T.Vector3(), twist=new T.Vector3(), back=new T.Quaternion(), step=new T.Quaternion()

export class HeavyBody {
  readonly p=new T.Vector3()
  readonly q=new T.Quaternion()
  readonly v=new T.Vector3()
  /** Round the world's axes, radians a second. */
  readonly w=new T.Vector3()
  /** How many of its places touched in the last step, and the hardest of them. */
  touching=0
  hardest=0
  readonly where=new T.Vector3()
  private readonly ease:T.Vector3
  constructor(readonly touches:readonly Touch[],half:{x:number,y:number,z:number},readonly ways:BodyWays) {
    // One over the inertia of a box of these half sizes, for a mass of one.
    this.ease=new T.Vector3(3/(half.y**2+half.z**2),3/(half.x**2+half.z**2),3/(half.x**2+half.y**2))
  }
  /** Radians a second for a push at an arm from the middle. */
  kick(at:T.Vector3,by:T.Vector3) {
    this.v.add(by)
    this.spin(turn.crossVectors(arm.subVectors(at,this.p),by))
  }
  private spin(torque:T.Vector3) {
    back.copy(this.q).invert()
    own.copy(torque).applyQuaternion(back).multiply(this.ease).applyQuaternion(this.q)
    this.w.add(own)
  }
  /** One step of 1/240 s. more: anything else that pushes, as an acceleration and a turning force. */
  step(ground:Height,more?:(body:HeavyBody,push:T.Vector3,twist:T.Vector3)=>void) {
    const {p,q,v,w,ways}=this, h=fixed
    all.set(0,-(ways.fall??9.81),0).addScaledVector(v,-ways.air)
    twist.set(0,0,0)
    this.touching=this.hardest=0
    for(const {at,grip} of this.touches) {
      arm.copy(at).applyQuaternion(q)
      const x=p.x+arm.x, z=p.z+arm.z, floor=ground(x,z), deep=floor-(p.y+arm.y)
      if(deep<=0)continue
      this.touching++
      n.set(ground(x-.5,z)-ground(x+.5,z),1,ground(x,z-.5)-ground(x,z+.5)).normalize()
      speed.crossVectors(w,arm).add(v)
      const into=-speed.dot(n), press=Math.min(420,Math.max(0,ways.stiff*Math.min(deep,.9)+ways.damp*into))
      if(into>this.hardest){this.hardest=into;this.where.set(x,floor,z)}
      push.copy(n).multiplyScalar(press)
      speed.addScaledVector(n,into)
      push.addScaledVector(speed,-grip*press/(speed.length()+.5))
      all.add(push)
      twist.add(turn.crossVectors(arm,push))
    }
    more?.(this,all,twist)
    v.addScaledVector(all,h)
    this.spin(twist.multiplyScalar(h))
    w.multiplyScalar(Math.exp(-ways.calm*h))
    const fast=w.length()
    if(fast>14)w.multiplyScalar(14/fast)
    p.addScaledVector(v,h)
    if(fast>1e-5)q.premultiply(step.setFromAxisAngle(turn.copy(w).normalize(),w.length()*h)).normalize()
  }
}

/** The eight corners of a box, a little inside so that it lies flat and does not chatter. */
export function corners(half:{x:number,y:number,z:number},grip=.7):Touch[] {
  return [-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>({at:new T.Vector3(x*half.x*.92,y*half.y,z*half.z*.92),grip}))))
}

/** Where a body was, sixty times a second, so that a film can ask for any moment of it. */
export class Trail {
  private readonly data:number[]=[]
  readonly knocks:Knock[]=[]
  static readonly rate=60
  get seconds(){return Math.max(0,this.data.length/7-1)/Trail.rate}
  add(p:T.Vector3,q:T.Quaternion){this.data.push(p.x,p.y,p.z,q.x,q.y,q.z,q.w)}
  at(t:number,p:T.Vector3,q?:T.Quaternion) {
    const {data}=this, last=data.length/7-1, f=Math.max(0,Math.min(last,t*Trail.rate)), i=Math.min(Math.max(0,last-1),Math.floor(f)), k=f-i, a=7*i, b=Math.min(last,i+1)*7
    p.set(data[a]+(data[b]-data[a])*k,data[a+1]+(data[b+1]-data[a+1])*k,data[a+2]+(data[b+2]-data[a+2])*k)
    if(q) {
      q.set(data[a+3],data[a+4],data[a+5],data[a+6])
      q.slerp(back.set(data[b+3],data[b+4],data[b+5],data[b+6]),k)
    }
    return p
  }
  /** Metres a second at a moment. */
  speed(t:number) {
    this.at(t+.05,own)
    return own.distanceTo(this.at(t-.05,speed))/Math.min(.1,.05+Math.max(.001,t))
  }
}
