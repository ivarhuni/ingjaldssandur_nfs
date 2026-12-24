import { Body, easePose, pose, type Pose } from './body'
import { face, type Face } from './face'

// How he behaves: he lies as a heap, breathes himself full, waves, dances
// slowly, and folds over whoever drives into him. A mood says where every part
// of him wants to be; the body decides what comes of it.

export type Mood='heap'|'breathe'|'wave'|'dance'|'flop'
export type Floor=(x:number,z:number)=>number

const clamp=(v:number,a=0,b=1)=>v<a?a:v>b?b:v
const smooth=(v:number,a:number,b:number)=>{const u=clamp((v-a)/(b-a));return u*u*(3-2*u)}
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
/** Half the way between his feet, in body lengths. */
const apart=.075

export class Actor {
  readonly body:Body
  readonly face:Face=face()
  /** What blows round his hair. */
  readonly drag={x:0,y:0,z:0}
  readonly home={x:0,z:0}
  /** What he looks at. */
  readonly eyeing={x:0,y:0,z:0}
  mood:Mood='heap'
  /** Seconds of his own in this mood. */
  t=0
  /** 0 to 1: somebody holds the fan's pedal down, and he gets more air than he needs. */
  extra=0
  /** Seconds it takes the fan to stand him up, and how far it has come. */
  private filling=5
  private blown=0
  private readonly from={ahead:1,right:0}
  private down=1
  private readonly want:Pose=pose()
  private readonly look:Face=face()
  private last={x:0,y:0,z:0}
  private wink=2
  constructor(readonly size:number,seed=0) {this.body=new Body(size);this.body.time=seed*3.7}

  /** As a heap of cloth on his fan. */
  lay(x:number,z:number,yaw:number,ground:Floor) {
    const {body,home,eyeing}=this
    home.x=x;home.z=z
    eyeing.x=x+Math.sin(yaw)*30;eyeing.y=ground(x,z)+1;eyeing.z=z-Math.cos(yaw)*30
    body.rise=0;body.air=1
    body.place(x,ground(x,z),z,yaw)
    body.press.fill(.03)
    this.go('heap')
    // He sinks down before anybody sees him.
    for(let i=0;i<75;i++)this.update(1/15/body.pace,ground)
  }
  /** Upright at once, as if he had stood there for a while. */
  stand(ground:Floor) {
    const {body,home}=this
    body.rise=1;body.air=1
    body.place(home.x,ground(home.x,home.z),home.z)
    this.go('wave')
    for(let i=0;i<45;i++)this.update(1/15/body.pace,ground)
  }
  /** The fan starts. */
  blow(secs:number) {this.filling=secs;this.blown=0;this.go('breathe')}
  /** Nobody looks on any more: he is up in a moment. */
  hurry() {this.filling=Math.min(this.filling,1.6)}
  /** Driven over by something that came along (vx, vz). down: seconds he stays there. */
  flop(vx:number,vz:number,down:number) {
    const {body}=this,v=Math.hypot(vx,vz)||1,s=Math.sin(body.yaw),c=Math.cos(body.yaw)
    this.from.ahead=-(vx*s-vz*c)/v;this.from.right=-(vx*c+vz*s)/v
    this.go('flop');this.down=down*body.pace
    body.air=.2;body.fill=4
  }
  go(mood:Mood) {this.mood=mood;this.t=0;if(mood!=='flop'){this.body.air=1;this.body.fill=mood==='heap'?1:2.6}}
  /** On his feet and full of air. */
  get up() {return this.mood==='wave'||this.mood==='dance'}

  /** under: something still stands under the cloth. */
  update(dt:number,ground:Floor,under=false) {
    const {body,want:w,look}=this,{size}=body,own=dt*body.pace,T=body.time,[l,r]=w.arm
    if(this.mood==='breathe') {
      // Feet, legs, belly and chest take their time; head and arms fill at last, all at once.
      const u=this.blown+=dt*(1+.35*this.extra)/this.filling
      body.rise=Math.max(body.rise,Math.min(1,u<.92?.75*u:.69+3.1*(u-.92)))
      if(body.rise>=1)this.go('wave')
    }
    const t=this.t+=own
    w.lean=w.side=w.curl=w.bend=w.twist=w.wave=w.sway=0;w.stand=1+.05*this.extra;w.belly=1+.16*this.extra;w.proud=.8;w.neck=.75
    for(const x of w.arm){x.out=.8;x.up=-.5;x.on=.15;x.curl=.5;x.lift=0;x.will=.6}
    look.open=.25;look.smile=.9;look.brow=.4;look.tongue=0;look.cheek=.35;look.wide=0
    let rate=5,shut=0
    switch(this.mood) {
      case 'heap':w.neck=0;w.stand=.3+.3*this.extra;shut=1;look.open=0;body.rise=.34*this.extra;break // the second seat's fan lifts his legs and the cloth over them
      case 'breathe':
        w.belly=1+.4*Math.sin(Math.PI*body.rise);w.curl=-.5*body.rise;w.lean=-.08*body.rise;l.up=r.up=-.2;l.out=r.out=1
        look.open=.42;look.smile=-.2+1.1*smooth(body.rise,.7,1);look.brow=.9;look.wide=.7;look.cheek=.9;shut=1-smooth(body.rise,.62,.8);break
      case 'wave': // one arm high, from side to side, no hurry
        w.wave=.10;w.sway=.22;w.stand+=.02*Math.sin(T*2.4);r.up=1.05;r.out=.55+.5*Math.sin(T*2.4);r.on=.1;r.will=1;l.up=-.6
        look.open=.6;look.smile=1;look.brow=.9;if(t>9)this.go('dance');break
      case 'dance':
        w.wave=.24;w.sway=.34;w.stand+=.03*Math.sin(T*2.2);w.bend=.3*Math.sin(T*.9);w.twist=.35*Math.sin(T*.7)
        l.up=.2+.7*Math.sin(T*1.5);r.up=.2+.7*Math.sin(T*1.5+2.4);l.on=r.on=.2*Math.sin(T*1.2);l.lift=r.lift=.6*Math.sin(T*1.5-1)
        look.open=.5+.2*Math.sin(T*1.1);look.tongue=.4;look.brow=.7;if(t>7)this.go('wave');break
      case 'flop': {
        const {ahead,right}=this.from,up=smooth(t,this.down,this.down+.55)
        rate=12;w.neck=0;w.proud=.9*up;w.lean=.35*ahead*(1-up);w.curl=2.5*ahead*(1-up)-.35*ahead*up*(1-smooth(t,this.down+.5,this.down+1.1));w.side=.35*right*(1-up);w.bend=2.2*right*(1-up);w.stand=.4+.6*up
        l.will=r.will=.12+.8*up;l.up=r.up=up?1.1:-.2;l.out=r.out=.5
        look.open=.8;look.smile=.4+.6*up;look.wide=.8;look.brow=1
        if(t>this.down) {
          if(under)this.t=this.down
          else if(body.air<1){body.air=1;body.fill=4.5+2*this.extra}
        }
        if(t>this.down+1.3)this.go('wave')
        break
      }
    }
    // He turns after whatever he watches, head first, feet and all.
    const to=Math.atan2(this.eyeing.x-this.home.x,-(this.eyeing.z-this.home.z)),turned=wrap(to-body.yaw)
    if(this.up)body.yaw+=clamp(turned,-1,1)*Math.min(1,own*.8)
    w.neck=clamp(turned,-1.1,1.1)*w.neck
    easePose(body.pose,w,1-Math.exp(-own*rate))
    const s=Math.sin(body.yaw),c=Math.cos(body.yaw)
    for(const i of [0,1]) {const f=body.foot[i],d=(i?1:-1)*apart*size;f.x=this.home.x+c*d;f.z=this.home.z+s*d;f.y=ground(f.x,f.z)}
    this.watch(own,look,shut)
    // A heap that has settled lies still until something touches it.
    if(this.mood==='heap'&&t>4.9&&this.extra<.01&&!body.lumps.some(l=>l.r>0))return
    body.step(dt,ground)
    this.air(dt)
  }
  /** Eyes follow, lids blink, everything a little late. */
  private watch(own:number,look:Face,shut:number) {
    const {body,eyeing}=this,{size,at}=body,yaw=body.yaw+body.pose.neck+body.pose.twist*.8,s=Math.sin(yaw),c=Math.cos(yaw)
    const dx=eyeing.x-at[36]*size,dy=eyeing.y-at[37]*size,dz=eyeing.z-at[38]*size,flat=Math.hypot(dx,dz)||1
    look.x=clamp((dx*c+dz*s)/flat*1.4,-1,1);look.y=clamp(dy/(Math.hypot(flat,dy)||1)*1.3,-1,1)
    if((this.wink-=own)<0)this.wink=2+3*Math.abs(Math.sin(body.time*9.1))
    look.blink=Math.max(shut,this.wink<.13?1:0)
    const f=this.face,k=1-Math.exp(-own*12)
    for(const n of ['x','y','brow','open','smile','tongue','cheek','wide'] as const)f[n]+=(look[n]-f[n])*k
    f.blink+=(look.blink-f.blink)*Math.min(1,k*2.4)
  }
  private air(dt:number) {
    const {body,last,drag}=this,{size}=body,x=body.at[39]*size,y=body.at[40]*size,z=body.at[41]*size
    if(dt>0) {
      const k=1/size/body.pace*.42/dt,e=Math.min(1,dt*9)
      drag.x+=(clamp((last.x-x)*k,-1,1)-drag.x)*e;drag.y+=(clamp((last.y-y)*k,-1,1)-drag.y)*e;drag.z+=(clamp((last.z-z)*k,-1,1)-drag.z)*e
    }
    last.x=x;last.y=y;last.z=z
  }
}
