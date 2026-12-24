import * as T from 'three'
import { Spring, type BodyLoad } from '../sprung-body'
import type { Reading } from './signals'

// What the driver and the loose things around him feel. The springs of the car
// already move the whole cabin. This is what moves inside it: a head on its
// neck, a trinket on its cord, a lever that is pulled.

/** What pushes at everything inside the car in one frame. */
export interface Feel {
  /** m/s²: forwards, to the right, and upwards on top of standing still. */
  along:number, across:number, up:number
  /** The ground under the driver's own wheel, metres, and how hard the car came down in this frame, m/s. */
  ground:number, slam:number
  air:boolean
  speed:number
  /** -1..1 as the driver turns, 0..1 how far the car slides. */
  steer:number, slide:number
  brake:boolean, boost:boolean
  /** Radians: how far the road turns within the next second, and how far the nose points away from the way the car goes. Right is positive. */
  bend:number, slip:number
  /** No motion wanted. */
  still:boolean
}
export const atRest=():Feel=>({along:0,across:0,up:0,ground:0,slam:0,air:false,speed:0,steer:0,slide:0,brake:false,boost:false,bend:0,slip:0,still:false})

/** Something in the cabin that moves by itself. */
export interface Alive { update(dt:number, f:Feel, r:Reading):void, reset():void }

/** Fills f from the forces on the body. */
export function feel(f:Feel, load:Readonly<BodyLoad>|undefined, side:0|1) {
  f.along=load?.along ?? 0; f.across=load?.across ?? 0; f.up=load?.lift ?? 0
  f.ground=load ? load.wheels[side] : 0; f.slam=load?.slam ?? 0; f.air=!!load?.air
  // In the air everything floats.
  if (f.air) f.up=-7
}

const press=(a:number, soft:number)=>Math.tanh(a/soft)

export class Head {
  /** Where the eyes are, metres from their place: right, up, back. */
  readonly at=new T.Vector3()
  /** Radians: down, to the right, and tilted into the bend (right side down). */
  nod=0
  turn=0
  tilt=0
  private readonly x=new Spring(1.5,.72)
  private readonly y=new Spring(2.5,.42)
  private readonly z=new Spring(1.9,.62)
  private readonly dip=new Spring(1.8,.60)
  private readonly gaze=new Spring(.95,.92)
  private readonly lean=new Spring(1.2,.8)
  private ground=0

  reset() { for (const s of [this.x,this.y,this.z,this.dip,this.gaze,this.lean]) s.still(); this.ground=0; this.at.set(0,0,0); this.nod=this.turn=this.tilt=0 }
  /** A shove from below, 0..1. */
  jolt(strength:number) { this.y.rate-=.30*strength }

  update(dt:number, f:Feel) {
    if (f.still) return this.reset()
    if (!(dt>0)) return
    const step=Math.min(dt,.1), braking=f.along<0
    this.z.to(braking ? .055*press(f.along,15) : .046*press(f.along,13),step)
    this.x.to(-.045*press(f.across,17),step)
    // Coming down, the body sinks into the seat and the head after it.
    if (f.slam>0) { this.y.rate-=Math.min(.85,.105*f.slam); this.dip.rate+=Math.min(.55,.06*f.slam) }
    this.y.to(f.air ? .022 : -.004*press(f.up,6),step)
    // Gravel: the neck takes the long waves, what is left is a tremble of a centimetre.
    this.ground+=(f.ground-this.ground)*-Math.expm1(-step*5)
    const buzz=Math.max(-.016,Math.min(.016,(f.ground-this.ground)*.40))
    this.dip.to((braking ? -.026*press(f.along,14) : -.010*press(f.along,14)),step)
    // Ten degrees into the bend, and back towards the way the car really goes while it slides.
    const look=.205*press(f.bend,.36)-Math.max(-.07,Math.min(.07,f.slip*.18))
    this.gaze.to(look,step)
    this.lean.to(.030*press(f.across,20),step)
    this.at.set(this.x.at+buzz*.25,Math.max(-.060,Math.min(.030,this.y.at))+buzz,this.z.at)
    this.nod=this.dip.at+buzz*.35
    this.turn=this.gaze.at
    this.tilt=this.lean.at
  }
}

/** Something on a cord. The group turns about its hook. long sets the beat of its swing, in metres. */
export class Pendulum implements Alive {
  private x=0
  private vx=0
  private z=0
  private vz=0
  private y=0
  private vy=0
  constructor(private readonly group:T.Object3D, private readonly long=.15, private readonly most=.95, private readonly drag=1.7) {}
  reset() { this.x=this.vx=this.z=this.vz=this.y=this.vy=0; this.group.rotation.set(0,0,0) }
  update(dt:number, f:Feel) {
    if (f.still) return this.reset()
    const time=Math.min(dt,.1), n=Math.max(1,Math.ceil(time*150)), h=time/n, g=(9.81+Math.max(-7,Math.min(9,f.up)))/this.long, ax=7*press(f.along,15)/this.long, az=6*press(f.across,20)/this.long
    if (f.slam>0) { const k=Math.min(3.4,.5*f.slam); this.vx+=k*(this.x<0 ? -1 : 1); this.vz+=k*.6*(this.z<0 ? -1 : 1) }
    const beat=Math.min(1,f.speed/30)
    for (let i=0;i<n;i++) {
      this.vx+=(-g*Math.sin(this.x)-ax*Math.cos(this.x)-this.drag*this.vx+(f.ground-.0)*beat*60)*h; this.x+=this.vx*h
      this.vz+=(-g*Math.sin(this.z)-az*Math.cos(this.z)-this.drag*this.vz)*h; this.z+=this.vz*h
      // It twists on its cord, and the cord turns it back.
      this.vy+=(-7*this.y-.55*this.vy+(this.vx*1.1-this.vz*.8)*2.4)*h; this.y+=this.vy*h
    }
    const m=this.most
    if (Math.abs(this.x)>m) { this.x=Math.sign(this.x)*m; this.vx*=-.25 }
    if (Math.abs(this.z)>m) { this.z=Math.sign(this.z)*m; this.vz*=-.25 }
    this.y=Math.max(-1.6,Math.min(1.6,this.y))
    this.group.rotation.set(this.x,this.y,this.z,'XZY')
  }
}

/** A head on a spring: it nods at every push. */
export class Nodder implements Alive {
  private readonly x=new Spring(1.5,.16)
  private readonly z=new Spring(1.42,.16)
  constructor(private readonly head:T.Object3D, private readonly turned=Math.PI) {}
  reset() { this.x.still(); this.z.still(); this.head.rotation.set(0,this.turned,0) }
  update(dt:number, f:Feel) {
    if (f.still) return this.reset()
    if (f.slam>0) this.x.rate-=Math.min(3,.4*f.slam)
    this.x.rate+=f.ground*Math.min(1,f.speed/25)*14
    this.x.to(.34*press(f.along,13),Math.min(dt,.1))
    this.z.to(-.36*press(f.across,17),Math.min(dt,.1))
    this.head.rotation.set(Math.max(-.5,Math.min(.5,this.x.at)),this.turned,Math.max(-.5,Math.min(.5,this.z.at)))
  }
}

/** A lever that goes where it is wanted, with the weight of a hand behind it. */
export class Lever implements Alive {
  private readonly at:Spring
  constructor(private readonly group:T.Object3D, private readonly want:(f:Feel, r:Reading)=>number, private readonly set:(group:T.Object3D, at:number)=>void, hz=4, damping=.7) { this.at=new Spring(hz,damping) }
  reset() { this.at.still(); this.set(this.group,0) }
  update(dt:number, f:Feel, r:Reading) { this.at.to(this.want(f,r),Math.min(dt,.1)); this.set(this.group,this.at.at) }
}
