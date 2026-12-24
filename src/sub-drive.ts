import * as T from 'three'
import type { SubBoat } from './sub-boat'
import { clamp, ease, mix, smooth } from './sub-make'

// How she goes. She weighs eleven tons and stands in water: she sets off
// slowly, leans into a bend and slides on when you let go. She follows a line
// by herself. Whoever steers drifts a little to the side of it, and two seconds
// after the last touch she is on her way back to it. She cannot leave the line
// by more than its room, so there is nothing she could touch.

export interface SubWay {
  /** The line over the ground: x for every z. She goes towards +z. */
  middle(z:number):number
  /** How deep she goes there. */
  level(z:number):number
  floor(x:number,z:number):number
  /** The underside of the ice. */
  roof(x:number,z:number):number
}
/** Metres to each side of the line. */
export const drift=6

export class SubDrive {
  x=0;y=0;z=0;yaw=Math.PI
  /** Metres a second. */
  speed=0
  /** Metres to the left of the line (towards +x). */
  side=0
  turn=0
  climb=0
  private roll=0
  private pitch=0
  private slide=0
  private alone=9
  private t=0
  constructor(readonly boat:SubBoat,readonly way:SubWay) {}
  put(x:number,y:number,z:number,yaw=Math.PI) {
    Object.assign(this,{x,y,z,yaw,speed:0,side:0,turn:0,climb:0,roll:0,pitch:0,slide:0,alone:9});this.show(0)
  }
  /** Along the line. want: metres a second; steer: -1 left to 1 right. */
  glide(dt:number,want:number,steer:number) {
    const {way}=this
    this.speed+=(want-this.speed)*(1-Math.exp(-dt*(want>this.speed?1.15:.75)))
    this.alone=Math.abs(steer)>.12?0:this.alone+dt
    const go=smooth(this.speed,.5,4), home=smooth(this.alone,.8,2), room=1-smooth(this.side*-Math.sign(steer||1),drift*.45,drift)
    // Right is -x on the way over.
    this.slide=ease(this.slide,mix(-steer*2.7*room,clamp(-this.side*.55,-1.7,1.7),home)*go,1.9,dt)
    this.side=clamp(this.side+this.slide*dt,-drift,drift)
    const bend=(way.middle(this.z+1)-way.middle(this.z-1))/2, vx=bend*this.speed+this.slide, vz=this.speed
    this.z+=vz*dt;this.x=way.middle(this.z)+this.side
    const face=this.speed>.3?Math.atan2(vx,-vz):Math.PI, by=Math.atan2(Math.sin(face-this.yaw),Math.cos(face-this.yaw)), step=by*(1-Math.exp(-dt*2.2))
    this.yaw+=step;this.turn=ease(this.turn,dt?clamp(step/dt*2.4,-1,1):0,4,dt)
    const y=way.level(this.z), rise=clamp((y-this.y)*.85,-2.6,2.6)*clamp(.25+this.speed/5)
    this.y+=rise*dt;this.climb=ease(this.climb,clamp(rise/3.4,-1,1),2.4,dt)
    this.lean(dt)
  }
  /** Up or down on the spot: she holds her place and sinks or rises. */
  sink(dt:number,rate:number,x=this.x,z=this.z) {
    const k=1-Math.exp(-dt*1.5);this.speed=ease(this.speed,0,1.2,dt)
    this.x+=(x-this.x)*k;this.z+=(z-this.z)*k;this.y+=rate*dt;this.yaw+=Math.atan2(Math.sin(Math.PI-this.yaw),Math.cos(Math.PI-this.yaw))*k
    this.turn=ease(this.turn,0,3,dt);this.climb=ease(this.climb,clamp(rate/6,-1,1),2,dt);this.lean(dt)
  }
  private lean(dt:number) {this.pitch=ease(this.pitch,this.climb*.34,3,dt);this.roll=ease(this.roll,this.turn*(.12+.02*this.speed),3,dt)}
  /** Puts the model where she is. */
  show(dt:number,bob=1) {
    this.t+=dt
    const {boat:{root},t}=this, still=(1-smooth(this.speed,0,5))*bob
    root.position.set(this.x,this.y+.07*Math.sin(t*1.25)*(.3+still*.7)*bob,this.z)
    root.rotation.set(this.pitch+.025*Math.sin(t*.9+1)*bob,-this.yaw+.02*Math.sin(t*.7)*still,-this.roll+.03*Math.sin(t*1.05)*bob,'YXZ')
    root.updateMatrixWorld()
    this.boat.update(dt,{speed:this.speed+Math.abs(this.turn)*1.5,turn:this.turn,climb:this.climb})
  }
}

const want=new T.Vector3()
/** The lens under water: heavy, a little late, never in the sand and never in the ice. */
export class SubLens {
  readonly eye=new T.Vector3()
  readonly aim=new T.Vector3()
  fov=56
  /** The next picture is taken at once, not reached. */
  fresh=true
  constructor(private readonly way:SubWay) {}
  to(eye:T.Vector3,aim:T.Vector3,fov:number,dt:number,rate=3) {
    const {way}=this, k=this.fresh?1:1-Math.exp(-dt*rate)
    want.copy(eye);want.y=Math.max(way.floor(want.x,want.z)+.8,Math.min(want.y,way.roof(want.x,want.z)-.45))
    this.eye.lerp(want,k);this.aim.lerp(aim,k);this.fov=mix(this.fov,fov,k);this.fresh=false
  }
}
