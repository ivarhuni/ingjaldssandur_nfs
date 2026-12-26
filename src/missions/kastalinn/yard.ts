import * as T from 'three'
import type { FieldContext } from '../../field'
import type { Drive } from '../../types'
import { missionKit } from '../../mission-kit'
import { clearGround } from '../../meadow-clear'
import { makeHeroes } from '../../story-acting-rig'
import { Spring } from '../../hands-worker'
import { JoinerSound } from '../../joiner-sound'
import { Mate } from '../../joiner-men'
import { Fx } from '../kassabill/fx'
import { Shelf } from '../kassabill/kit'
import { Hut, site } from './hut'

// What every step of the mission shares: the place, the hut, the two of them,
// the lens, the sounds, the pedals, and the one sign that says which key.

export interface Hand {/** 0 to 1. */ hold:number,/** -1 to 1. */ steer:number}
export const smooth=(x:number,a:number,b:number)=>{const u=T.MathUtils.clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)}
export const mix=T.MathUtils.lerp, clamp=T.MathUtils.clamp
export const ease=(rate:number,dt:number)=>1-Math.exp(-dt*rate)

/** Seconds without a hand on anything: the sign nods, the line comes once more, and then the game does the work itself, slowly. */
export const waits={nod:6,line:12,self:20} as const
/** How hard the game pulls by itself. */
const byItself=.55

export class Yard {
  readonly kit
  readonly shelf=new Shelf()
  readonly hut:Hut
  readonly aron:Mate
  readonly joi:Mate
  readonly fx:Fx
  /** The ground at the silo. */
  readonly floor:number
  /** Seconds of play. */
  t=0
  readonly eye=new T.Vector3()
  readonly gaze=new T.Vector3()
  fov=50
  private fresh=true
  me:Hand={hold:0,steer:0}
  /** The second seat, when two play. */
  you?:Hand
  /** Seconds since the second seat did anything. */
  away=0
  private readonly mow:()=>void
  constructor(readonly ctx:FieldContext) {
    this.kit=missionKit(ctx)
    this.hut=new Hut(ctx.ground,this.shelf)
    this.floor=this.hut.y
    // The yard is mown, so that the sawdust and the pieces are seen.
    // So is the strip where the two of them stand in the last picture.
    this.mow=clearGround({x:site.x+13,z:site.z+4.6,long:42,wide:23,left:.45,edge:2.6},{x:site.x+7.4,z:site.z+10.6,long:5.6,wide:3.6,left:.36,edge:1.3},
      {x:87.1,z:28.8,long:21,wide:17,yaw:-1.079,left:.24,edge:3})
    const pair=makeHeroes('rake')
    this.aron=new Mate(pair.aron);this.joi=new Mate(pair.joi)
    this.fx=new Fx(ctx)
    ctx.root.add(this.hut.root,this.aron.root,this.joi.root,this.fx.root)
    this.hut.landed=(b,at)=>this.noise?.board(b.size.x,.4,this.pan(at))
  }
  get noise() {return this.ctx.soundKit?.('joiner',(audio,out)=>new JoinerSound(audio,out))}
  ground(x:number,z:number) {return this.ctx.ground(x,z)}
  /** Left or right of the lens, -1 to 1. */
  pan(at:T.Vector3) {const dx=at.x-this.eye.x, dz=at.z-this.eye.z, gx=this.gaze.x-this.eye.x, gz=this.gaze.z-this.eye.z, l=Math.hypot(dx,dz)*Math.hypot(gx,gz)||1;return clamp((gx*dz-gz*dx)/l,-1,1)*.8}

  // ---------- the pedals
  /** Seconds since anybody touched anything while there was something to do. */
  private still=0
  /** Nobody comes: the game goes on by itself until somebody touches a key. */
  self=false
  private wish?:{id:string,key:'throttle'|'steer',t:number,did:number,told:boolean}
  read(input:Drive,dt:number) {
    const pair=this.ctx.seats?.(), hand=(d:Drive):Hand=>({hold:clamp(d.throttle,0,1)<.2?0:clamp(d.throttle,0,1),steer:Math.abs(d.steer)<.2?0:d.steer})
    this.me=hand(pair?pair.driver:input);this.you=pair?hand(pair.helper):undefined
    const busy=(h?:Hand)=>!!h&&(h.hold>0||h.steer!==0), any=busy(this.me)||busy(this.you)
    this.away=busy(this.you)?0:this.away+dt
    if(any)this.self=false
    const {wish,kit}=this
    if(any||!wish||!kit.playing){this.still=0} else this.still+=dt
    if(!wish)return
    if(kit.playing){wish.t+=dt;if(any)wish.did+=dt}
    // The key stands there until it has been held for a moment, three seconds at least, and comes back when nobody does anything.
    const on=wish.did<.5||wish.t<3||this.still>waits.nod
    if(on)kit.guide.step(wish.id,{key:wish.key,press:'hold',waited:this.still>waits.nod,after:[1e6,1e6]});else kit.guide.clear()
    if(this.still>waits.line&&!wish.told){wish.told=true;kit.say('kofi-2')}
    if(this.still>waits.self)this.self=true
  }
  /** What is to be done now. The same again changes nothing. */
  ask(id:string,key:'throttle'|'steer'='throttle') {if(this.wish?.id!==id)this.wish={id,key,t:0,did:0,told:false}}
  /** Nothing is to be done: the thing goes its own way for a moment. */
  rest() {if(this.wish){this.wish=undefined;this.kit.guide.clear()}}
  /** How hard the work is done now, 0 to 1: by whoever holds on, or by the game when nobody comes. */
  get hold() {return Math.max(this.me.hold,this.you?.hold??0,this.self?byItself:0)}
  /** What the first one does, and the second: when only one of them holds on, the other one's half goes on with him. */
  half(i:0|1) {
    if(this.self)return byItself
    if(!this.you)return this.me.hold
    return i?this.you.hold||(this.away>2?this.me.hold:0):this.me.hold||(this.me.steer===0?this.you.hold*.8:0)
  }

  // ---------- on the floor up there
  /** On foot to a place in the world, round the hut and never through it. True when he is there. */
  walk(m:Mate,x:number,z:number,yaw:number,dt:number,feet:(x:number,z:number)=>number=()=>this.hut.floor,speed=2.1,far=m===this.joi?3.7:3.1) {
    const p=m.root.position, a=Math.atan2(p.x-site.x,-(p.z-site.z)), b=Math.atan2(x-site.x,-(z-site.z)), turn=((b-a)%6.28318+9.42478)%6.28318-Math.PI
    if(Math.abs(turn)<.42)return m.walk(dt,x,z,yaw,speed,feet)
    // far: how wide he goes round it. Grandfather goes outside, so nobody walks through anybody.
    const next=a+Math.sign(turn)*.34
    m.walk(dt,site.x+Math.sin(next)*far,site.z-Math.cos(next)*far,yaw,speed,feet)
    return false
  }

  // ---------- the lens
  /** It glides to a view: sets off softly and comes to rest softly. rate 2 takes about a second and a half. */
  view(ex:number,ey:number,ez:number,gx:number,gy:number,gz:number,fov:number,dt:number,rate=2.6) {
    if(this.fresh||!this.line)this.line=(this.fresh?[ex,ey,ez,gx,gy,gz,fov]:[...this.eye.toArray(),...this.gaze.toArray(),this.fov]).map(v=>new Spring(v))
    const s=this.line, w=rate*1.9, goal=[ex,ey,ez,gx,gy,gz,fov]
    s.forEach((spring,i)=>spring.to(goal[i],dt,w*w,2*w))
    this.eye.set(s[0].x,s[1].x,s[2].x);this.gaze.set(s[3].x,s[4].x,s[5].x);this.fov=s[6].x
    this.fresh=false;this.round=undefined
  }
  cut() {this.fresh=true;this.round=this.line=undefined}
  private line?:Spring[]
  private round?:Spring[]
  /** Round the hut: seen from so far to the side (degrees, 0 north, 90 east), so far off and so high, looking at a place in the hut's frame. slow: 1 takes about three seconds for a quarter of the way round. */
  orbit(bearing:number,far:number,up:number,x:number,y:number,z:number,fov:number,dt:number,slow=1) {
    const goal=[bearing*Math.PI/180,far,up,x,y,z,fov]
    if(!this.round) {
      const {hut}=this, ex=this.eye.x-site.x, ez=this.eye.z-site.z
      this.round=(this.fresh?goal:[Math.atan2(ex,-ez),Math.hypot(ex,ez),this.eye.y-hut.floor,this.gaze.x-site.x,this.gaze.y-hut.floor,this.gaze.z-site.z,this.fov]).map(v=>new Spring(v))
      this.fresh=false
    }
    this.line=undefined
    const s=this.round, w=2.1/slow
    goal[0]=s[0].x+((goal[0]-s[0].x)%6.283185+9.424778)%6.283185-Math.PI
    s.forEach((spring,i)=>spring.to(goal[i],dt,w*w,2*w))
    this.hut.at(Math.sin(s[0].x)*s[1].x,s[2].x,-Math.cos(s[0].x)*s[1].x,this.eye);this.hut.at(s[3].x,s[4].x,s[5].x,this.gaze);this.fov=s[6].x
  }
  /** Everything named stays in the picture: the lens looks along a bearing, a little down, and goes back as far as it must. right0: how much of the right half may be used, where the dial hangs. */
  frame(points:readonly T.Vector3[],bearing:number,down:number,fov:number,dt:number,rate=2.4,right0=1) {
    const b=bearing*Math.PI/180, d=down*Math.PI/180, tall=Math.tan(fov*Math.PI/360), across=tall*(typeof innerWidth==='number'&&innerHeight?innerWidth/innerHeight:16/9)*.86, high=tall*.80
    f.set(Math.sin(b)*Math.cos(d),-Math.sin(d),-Math.cos(b)*Math.cos(d));r.set(Math.cos(b),0,Math.sin(b));u.crossVectors(r,f)
    let deep=Infinity
    for(const p of points)for(const o of points) {
      const z=(p.dot(f)+o.dot(f))/2
      deep=Math.min(deep,(p.dot(f)*right0+o.dot(f)-(p.dot(r)-o.dot(r))/across)/(1+right0),z-(p.dot(u)-o.dot(u))/2/high)
    }
    let left=-Infinity, right=Infinity, low=-Infinity, up=Infinity
    for(const p of points) {
      const z=p.dot(f)-deep
      left=Math.max(left,p.dot(r)-z*across*right0);right=Math.min(right,p.dot(r)+z*across);low=Math.max(low,p.dot(u)-z*high);up=Math.min(up,p.dot(u)+z*high)
    }
    a.set(0,0,0).addScaledVector(f,deep).addScaledVector(r,(left+right)/2).addScaledVector(u,(low+up)/2);b2.copy(a).addScaledVector(f,18)
    this.view(a.x,a.y,a.z,b2.x,b2.y,b2.z,fov,dt,rate)
  }
  draw(dt:number,speed=0) {
    this.t+=dt
    const low=this.ground(this.eye.x,this.eye.z)+.35
    a.copy(this.eye);if(a.y<low)a.y=low
    this.ctx.draw(a,this.gaze,this.fov,dt,undefined,speed)
  }
  dispose() {this.mow();this.fx.dispose();this.hut.dispose();this.shelf.dispose()}
}
const a=new T.Vector3(), b2=new T.Vector3(), f=new T.Vector3(), r=new T.Vector3(), u=new T.Vector3()

/** One step of the work. */
export interface Step {
  /** jumped: nobody walked here, so everybody and everything is simply there. */
  enter(jumped:boolean):void
  /** True when it is whole. */
  update(dt:number):boolean
  /** As it is when it has been done in another visit. */
  whole():void
  dispose?():void
}
export {site}
