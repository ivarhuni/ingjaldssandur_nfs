import * as T from 'three'
import { makeHeroes, type Hero, type HeroPair } from '../../story-acting-rig'
import { heroPose, type HandShape } from '../../story-acting'
import { clamp, ease, mix, smooth, type Stuff } from '../../sub-make'
import { soakAll } from '../../sub-light'
import type { Hands } from '../../sub-hands'
import type { SubSound } from '../../sub-sound'
import type { Gift } from './gifts'
import { Room, pane } from './room'
import type { Part } from './part'

// The first step. Held W wraps the parcel in front: paper comes out from under
// the box and folds round it, ribbon winds on, a bow. Then the parcel slides to
// the others and the next box comes. Nothing to choose, nothing to drop.

/** Seconds of held work in one parcel, and how long it takes to the pile. */
const work={open:1.5,fold:4.7,ribbon:6.9,bow:7.9,rest:8.3} as const, slide=1.75, middle=-.12
const top=Room.top
/** How high the lens looks once it is through the window: the hills across the valley stay in the lowest fifth. */
const over=.28
/** Where each box waits, and where it ends: red and green side by side, gold beside them. Nothing is lifted. */
const waits=[[0,0,middle],[1.18,.40,middle],[1.18,0,middle]] as const, piles=[[-1.27,0,.09],[-1.27,0,-.35],[-.61,0,-.11]] as const

interface Grip {readonly at:T.Vector3,/** 0 the palm on a side, 1 flat on top, -1 up behind a sheet. */ flat:number,/** How that sheet leans: a quarter turn is upright. */ lean:number}
const v0=new T.Vector3()
/** A hand laid on a place in the space his rig stands in. flat: 0 the palm on a side, 1 on top, -1 up behind a sheet that it holds, along the sheet. */
export function laid(hero:Hero,i:0|1,at:{x:number,y:number,z:number},flat:number,lean=Math.PI/2):HandShape {
  const {position:o,rotation}=hero.rig, m=i?1:-1, c=Math.cos(rotation.y), s=Math.sin(rotation.y), x=at.x-o.x, z=at.z-o.z, up=clamp(-flat), f=clamp(flat), side=1-up, sy=Math.sin(lean), sz=Math.cos(lean)
  return {of:'floor',at:[(x*c-z*s)*100,(at.y-o.y)*100,(x*s+z*c)*100],by:'palm',fingers:[-m*.25,.1*(1-f)*side+up*1.6*sy,side-up*1.6*sz],palm:[-m*(1-f)*side,(-.05-f)*side+up*sz,.1*side+up*sy],elbow:[m*.8,-.7,-.3],curl:[.15,.15,.15,.18,.2]}
}

export class Pack implements Part {
  readonly place='room'
  readonly eye=new T.Vector3()
  readonly aim=new T.Vector3()
  fov=42
  done=false
  /** Which parcel is in front, and how far it is, in seconds. */
  now=0
  at=0
  private sliding=0
  private rest=0
  private t=0
  private rate=0
  private glad=9
  private rustled=0
  private readonly room:Room
  readonly pair:HeroPair
  private readonly grips:Record<'aron'|'joi',[Grip,Grip]>
  constructor(readonly root:T.Group,of:Stuff,private readonly gifts:readonly Gift[],private readonly sound:SubSound) {
    this.room=new Room(root,of)
    this.pair=makeHeroes('snowmobile');root.add(this.pair.root)
    this.pair.root.position.set(0,0,0);this.pair.root.rotation.set(0,0,0)
    this.pair.aron.rig.position.set(-.50,.36,-.76);this.pair.joi.rig.position.set(.50,0,-.84)
    this.pair.aron.rig.rotation.set(0,.36,0);this.pair.joi.rig.rotation.set(0,-.34,0)
    soakAll(this.pair.root)
    const grip=(x:number):Grip=>({at:new T.Vector3(x,top+.03,-.50),flat:1,lean:Math.PI/2})
    this.grips={aron:[grip(-.72),grip(-.34)],joi:[grip(.30),grip(.74)]}
  }
  enter() {
    this.now=this.at=this.sliding=this.rest=this.t=this.rate=0;this.glad=9;this.done=false;this.out=undefined
    this.gifts.forEach((g,i)=>{
      this.root.add(g.root);g.root.rotation.set(0,0,0);g.root.scale.setScalar(1);g.root.visible=true;g.whole(false)
      g.root.position.set(waits[i][0],top+waits[i][1],waits[i][2])
      // The far flap is held up between the box and the two behind the table, and leaves room for their hands behind it.
      const {steep,edge}=g.paper;steep.far=Math.acos(clamp((.47+middle-g.size.d/2+.02)/(g.size.h+g.size.d/2+.02)));steep.near=0;edge.far=9;edge.near=.60-middle-g.size.d/2
    })
    this.look(1)
  }
  update(dt:number,hands:Hands) {
    const {gifts,sound}=this, gift=gifts[this.now], before=this.at
    this.t+=dt;this.glad+=dt
    if(this.sliding>0) {
      // By itself: to the pile, and the next box to the middle.
      const u0=this.sliding/slide;this.sliding+=dt
      const u=clamp(this.sliding/slide), a=smooth(u,.04,.62), b=smooth(u,.34,.96), [x,y,z]=piles[this.now]
      gift.root.position.set(mix(0,x,a),top+y,mix(middle,z,a))
      if(u>=.62&&u0<.62) {sound.cue('thump',.32+.06*this.now,{pitch:.92-.08*this.now,pan:-.3});this.glad=0}
      if(this.now<2) {
        const next=gifts[this.now+1], from=waits[this.now+1];next.root.position.set(mix(from[0],0,b),top+from[1]*(1-smooth(b,.45,1)),mix(from[2],middle,b))
      }
      if(u>=1) {this.sliding=0;if(this.now<2) {this.now++;this.at=0} else this.rest=.001}
    } else if(this.rest>0) {this.rest+=dt;if(this.rest>1.1)this.done=true}
    else {
      this.rate=ease(this.rate,hands.pace,hands.pace?6:9,dt);this.at+=this.rate*dt
      const p=this.at
      gift.dress(smooth(p,.1,work.open),smooth(p,work.open-.15,work.fold)*.35+.65*clamp((p-work.open+.15)/(work.fold-work.open+.15)),clamp((p-work.fold)/(work.ribbon-work.fold)),smooth(p,work.ribbon,work.bow))
      // Paper is heard where it moves: as it comes, as it goes up, as it is pressed flat. Never in a beat.
      for(const [when,gain,pitch] of [[.35,.40,1.02],[2.3+.25*this.now,.30,.92],[3.7-.2*this.now,.36,1.10]] as const)if(before<when&&p>=when&&this.t-this.rustled>.8) {this.rustled=this.t;sound.cue('paper',gain,{pitch})}
      if(p>=work.rest) {gift.whole();this.sliding=dt;this.rate=0}
    }
    this.room.update(dt)
    this.reach(dt,hands);this.people()
    this.look(1-Math.exp(-dt*1.6))
  }
  /** Where every hand wants to be. They go there softly. */
  private reach(dt:number,hands:Hands) {
    const {gifts,grips,at:p}=this, gift=gifts[this.now], {w,h}=gift.size, {tips,far}=gift.paper, going=this.sliding/slide, busy=!this.rest&&(hands.pace>0||p>.1&&p<work.rest)
    const put=(who:'aron'|'joi',i:0|1,x:number,y:number,z:number,flat:number,rate=7)=>{
      const g=grips[who][i], k=1-Math.exp(-dt*rate);g.at.x+=(x-g.at.x)*k;g.at.y+=(y-g.at.y)*k;g.at.z+=(Math.min(z,.04)-g.at.z)*k;g.flat+=(flat-g.flat)*k
    }
    const home=(who:'aron'|'joi')=>{const s=who==='aron'?-1:1;put(who,0,s*.52-.20,top+.03,-.50,1);put(who,1,s*.52+.20,top+.03,-.50,1)}
    // With two at the table each pair of hands does what its own player does.
    const {lead}=this, one=!hands.pair||hands.first||!hands.second, two=!hands.pair||hands.second||!hands.first
    for(const who of ['aron','joi'] as const) {
      const s=who==='aron'?-1:1, inner=(s<0?1:0) as 0|1, outer=(1-inner) as 0|1, active=who===lead?one:two
      if(going>0) {
        if(who==='aron') {
          // He pushes it along to the pile.
          const {x,y,z}=gift.root.position, k=smooth(going,.55,.8)
          if(k<1) {put(who,1,x+w/2+.02,y+h*.55,z-.10,0,11);put(who,0,x+w*.1,y+h+.03,z-.12,1,11)} else home(who)
        } else if(this.now<2&&going>.22) {
          const n=gifts[this.now+1], {x,y,z}=n.root.position;put(who,1,x+n.size.w/2+.02,y+n.size.h*.55,z-.10,0,11);put(who,0,x+.02,y+n.size.h+.03,z-.12,1,11)
        } else home(who)
        continue
      }
      if(!busy||!active) {home(who);continue}
      const side=tips[s<0?0:1], up=smooth(p,2.6,3.4)
      if(p<work.fold) {
        put(who,outer,mix(clamp(side.x,-.62,.62),s*(w/2+.02),up),top+mix(side.y,h*.7,up)+.01,middle-.06,0)
        // Behind the sheet and under its edge, so that it goes up before them; over the lid they lie on it.
        const turn=far.turn, off=.06, over=smooth(turn,Math.PI*.5,Math.PI*.96), y=far.y-Math.cos(turn)*off, z=far.z-Math.sin(turn)*off;put(who,inner,s*.12,top+Math.max(.03,mix(y,h+.05,over)),middle+mix(z,-.04+.06*s*smooth(p,3.9,4.5),over),mix(-1,1,over),12);grips[who][inner].lean=turn
      } else if(p<work.ribbon) {put(who,outer,s*(w/2+.03),top+h*.62,middle-.05,0);put(who,inner,s*.10,top+h+.035,middle-.10,1)}
      else if(p<work.bow) {const k=Math.sin(Math.PI*clamp((p-work.ribbon)/(work.bow-work.ribbon)));put(who,outer,s*(w*.30+.05*k),top+h+.05,middle-.04,.7);put(who,inner,s*(.09+.05*k),top+h+.055,middle-.03,.7)}
      else home(who)
    }
  }
  /** Whose hands the first seat has. */
  lead:'aron'|'joi'='aron'
  private people() {
    const {t,pair}=this, gift=this.gifts[this.now], p=gift.root.position, joy=smooth(this.glad,.1,.5)*(1-smooth(this.glad,1.6,2.4))
    for(const hero of [pair.aron,pair.joi]) {
      const kid=hero.who==='aron', pose=heroPose(hero.who,[{who:hero.who,t:-3,do:'glance'}],t,undefined,Infinity)
      const face=Math.atan2(p.x*.7-hero.rig.position.x,p.z+.2-hero.rig.position.z)-hero.rig.rotation.y
      pose.yaw+=clamp(face,-.9,.9)*.7;pose.eyeYaw+=clamp(face,-.9,.9)*.3;pose.pitch+=kid?.16:.30;pose.eyePitch+=.10
      pose.face=joy>.3?'smile':'closed';pose.lean+=kid?.17:.15
      for(const i of [0,1] as const) {const g=this.grips[hero.who][i];pose.hands[i].layers.push({shape:laid(hero,i,g.at,g.flat,g.lean),w:.97});pose.hands[i].curl=[.15,.15,.15,.18,.2]}
      hero.apply(pose)
    }
  }
  /** The lens: one quiet place, a little towards what moves. */
  private look(k:number) {
    const x=this.gifts[this.now].root.position.x, a=this.sliding>0?x*.10:0
    v0.set(a,1.80,2.62).sub(this.eye).multiplyScalar(k);this.eye.add(v0);v0.set(a*1.4,1.09,-.15).sub(this.aim).multiplyScalar(k);this.aim.add(v0)
  }
  light() {this.room.light()}
  /** The first six seconds: from the candles in the window to the table. */
  readonly opening={eye:()=>this.root.localToWorld(new T.Vector3(-1.42,1.55,-.78)),aim:()=>this.root.localToWorld(new T.Vector3(-1.45,1.52,-2.35)),
    via:()=>this.root.localToWorld(new T.Vector3(-1.05,1.62,1.0)),last:()=>this.root.localToWorld(new T.Vector3(-.2,1.88,2.3)),table:()=>this.root.localToWorld(new T.Vector3(-.1,1.1,-.3))}
  /** Over the parcels, out through one pane, and up. */
  leave(u:number,eye:T.Vector3,aim:T.Vector3) {
    const path=this.out??=new T.CatmullRomCurve3([this.eye.clone(),new T.Vector3(-.62,2.0,.7),new T.Vector3(-1.0,1.95,-1.0),new T.Vector3(pane.x,pane.y+.06,pane.z),new T.Vector3(pane.x-.02,pane.y+.35,pane.z-1.5)],false,'centripetal')
    const way=u*u*(1.55-.55*u), up=smooth(u,.74,1)*over, side=smooth(u,0,.55)
    path.getPoint(way,eye)
    // It looks at the window first, and once it is through it, at the sky.
    v0.subVectors(this.aim,this.eye).normalize();aim.set(pane.x-eye.x,mix(pane.y-eye.y,.05,smooth(u,.5,.8)),Math.min(-.8,pane.z-1-eye.z)).normalize()
    v0.lerp(aim,side).normalize();const flat=Math.hypot(v0.x,v0.z)||1, x=mix(v0.x/flat,0,smooth(u,.5,.85)), z=-Math.sqrt(Math.max(0,1-x*x)), pitch=mix(Math.asin(clamp(v0.y,-1,1)),over,up/over)
    aim.set(eye.x+x*Math.cos(pitch)*4,eye.y+Math.sin(pitch)*4,eye.z+z*Math.cos(pitch)*4)
  }
  private out?:T.CatmullRomCurve3
}
