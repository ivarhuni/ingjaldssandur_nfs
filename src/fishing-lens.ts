import * as T from 'three'
import type { LensTheatre } from './mission-lens'

// Where one looks from. Every view is asked for, and the lens travels there: it
// is never cut. When it goes through the surface, the line of the water runs
// over the glass, and behind the line the other world is standing.
export interface View { eye:T.Vector3, look:T.Vector3, fov:number }
/** Somebody the lens goes round. side is where the way goes by, ahead at a right angle to it. */
export interface About { readonly mid:T.Vector3, readonly side:{x:number,z:number}, readonly ahead:{x:number,z:number} }
const ease=(u:number)=>u*u*u*(u*(6*u-15)+10)
export class Lens {
  readonly eye=new T.Vector3()
  readonly look=new T.Vector3()
  fov=46
  private readonly from:View={eye:new T.Vector3(),look:new T.Vector3(),fov:46}
  private t=1
  private seconds=1
  private lift=0
  private about?:About
  private under=false
  /** keep: the picture on the canvas is held as a still. False when there is none. */
  constructor(private readonly theatre?:LensTheatre,private readonly keep:()=>boolean=()=>false) {}
  get wet() { return this.under }
  /** On its way to another view. */
  get moving() { return this.t<1 }
  /** Be there at once: for the first picture, and for a view that moves by itself. */
  set(v:View) {
    this.t=1
    this.eye.copy(v.eye)
    this.look.copy(v.look)
    this.fov=v.fov
  }
  /** Leave for another view, which may itself move. lift bends the way upwards, in metres; about bends it round somebody. */
  go(seconds:number,lift=0,about?:About) {
    this.about=about
    this.from.eye.copy(this.eye)
    this.from.look.copy(this.look)
    this.from.fov=this.fov
    this.t=0
    this.seconds=seconds
    this.lift=lift
  }
  /** Go along with something that moves, metre for metre. On the way to another view only the place it comes from goes along. */
  ride(by:T.Vector3) {
    this.from.eye.add(by)
    this.from.look.add(by)
    if(this.t<1)return
    this.eye.add(by)
    this.look.add(by)
  }
  /** Follow the wanted view. follow is how fast a moving view is caught up with, per second. */
  update(dt:number,want:View,follow=6) {
    if(this.t<1) {
      this.t=Math.min(1,this.t+dt/this.seconds)
      const k=ease(this.t)
      if(this.about)round(this.eye,this.from.eye,want.eye,this.about,k)
      else this.eye.lerpVectors(this.from.eye,want.eye,k)
      this.eye.y+=this.lift*4*k*(1-k)
      this.look.lerpVectors(this.from.look,want.look,ease(Math.min(1,this.t*1.15)))
      this.fov=T.MathUtils.lerp(this.from.fov,want.fov,k)
    } else {
      const k=1-Math.exp(-dt*follow)
      this.eye.lerp(want.eye,k)
      this.look.lerp(want.look,Math.min(1,k*1.4))
      this.fov+=(want.fov-this.fov)*k
    }
  }
  /** Before the first picture of another world: the old one goes over into it. */
  over(kind:'surface'|'fade',seconds:number,way:1|-1=1) {
    if(this.theatre&&this.keep())this.theatre.begin(kind,{still:true,seconds,way})
  }
  /** In another place, over the surface or under it: the old picture goes over into the new one. */
  place(v:View,below:boolean,seconds:number) {
    this.set(v)
    this.under=below
    this.over('fade',seconds)
  }
  /** Which world to draw: the one the lens is in. */
  world(below:boolean) {
    if(below!==this.under) {
      this.under=below
      this.over('surface',.75,below?1:-1)
    }
    return below
  }
}
/** From one place to another round a third, never straight through it. k 0 to 1. */
export function round(out:T.Vector3,from:T.Vector3,to:T.Vector3,{mid,side,ahead}:About,k:number) {
  const turn=(p:T.Vector3)=>{
    const x=p.x-mid.x, z=p.z-mid.z, a=Math.atan2(x*side.x+z*side.z,x*ahead.x+z*ahead.z)
    return a<-Math.PI/2?a+Math.PI*2:a
  }
  const a=T.MathUtils.lerp(turn(from),turn(to),k), r=T.MathUtils.lerp(Math.hypot(from.x-mid.x,from.z-mid.z),Math.hypot(to.x-mid.x,to.z-mid.z),k), s=r*Math.sin(a), c=r*Math.cos(a)
  return out.set(mid.x+side.x*s+ahead.x*c,T.MathUtils.lerp(from.y,to.y,k),mid.z+side.z*s+ahead.z*c)
}
