import * as T from 'three'
import { heroPose, type Curl, type HandShape, type HeroId, type HeroPose } from '../story-acting'
import type { MouthKind } from '../story-aron-head'
import { great, throws, times, type Flyer, type Trick, type Who } from './play'

// How the two of them lie in the wool and what they do in the air. A stance is
// a list of numbers, and springs carry the body from one to the next, so an arm
// comes late, goes too far and settles. The big turns are added on top.
// Nobody's face or body is changed: only where the limbs are.

type V=readonly [number,number,number]
/** Arms: the wrist from the shoulder in arm lengths, out, up and forwards. Legs: thigh forwards, knee folded, leg out. Right first, then left. */
export interface Stance {
  arms:readonly [V,V]
  elbows?:readonly [V,V]
  legs:readonly [V,V]
  /** The chest: forwards, round to his left, over to his left. */
  chest?:V
  /** The head: round to his left, down, over to his right. */
  head?:V
  /** The whole body, on top of the turns: forwards, round, over. */
  body?:V
  curl?:number
}
const both=(v:V):readonly [V,V]=>[v,v]
const down:V=[.25,-.3,-1]
export const stances={
  /** Deep in the blanket, on his back side, boots up. */
  lie:{arms:both([.84,.02,.20]),legs:[[1.62,.62,.20],[1.50,.80,.20]],chest:[.30,0,0],head:[0,.10,0],body:[-.86,0,0],curl:.15},
  /** The wool throws him: everything is long. */
  shoot:{arms:both([.16,.985,.05]),elbows:both([1,0,-.2]),legs:[[-.10,.05,.05],[-.10,.16,.05]],chest:[-.08,0,0],head:[0,-.35,0],body:[0,0,0],curl:.05},
  /** Between two ideas: he treads the air. */
  tread:{arms:both([.86,.34,.18]),elbows:both([.2,-1,-.3]),legs:[[.55,.75,.16],[.10,.55,.16]],chest:[.04,0,0],head:[0,.05,0],body:[.06,0,0],curl:.05},
  tuck:{arms:both([.02,-.52,.62]),elbows:both([1,-.4,-.2]),legs:both([2.05,2.15,.10]),chest:[.62,0,0],head:[0,.45,0],curl:.8},
  flat:{arms:both([.42,.70,.52]),elbows:both([1,-.3,0]),legs:both([.02,.25,.16]),chest:[-.18,0,0],head:[0,-.95,0],body:[1.36,0,0],curl:.02},
  run:{arms:both([.12,-.45,.5]),elbows:both([.4,-.3,-1]),legs:both([.4,.8,.04]),chest:[.22,0,0],head:[0,-.05,0],body:[.20,0,0],curl:1},
  star:{arms:both([.80,.58,.02]),elbows:both([.2,-1,-.2]),legs:both([.02,.03,.62]),chest:[-.10,0,0],head:[0,-.10,0],curl:.02},
  super:{arms:[[.10,.985,.10],[.10,-.90,.10]],elbows:both([1,-.2,-.3]),legs:[[-.06,.04,.04],[.10,.42,.04]],chest:[-.16,.25,0],head:[.1,-1.0,0],body:[1.30,0,0],curl:1},
  chair:{arms:[[.34,-.46,.60],[.30,-.52,.52]],elbows:both([.5,-.7,-.7]),legs:[[1.52,1.42,.10],[1.86,1.10,-.26]],chest:[-.10,0,0],head:[0,.02,0],body:[-.24,0,0],curl:.5},
  spin:{arms:both([-.12,.97,.16]),elbows:both([1,.2,0]),legs:[[.02,.04,.02],[1.0,1.7,.24]],chest:[-.04,0,0],head:[0,-.25,0],curl:.05},
  /** One flat hand up and over to the other one. */
  five:{arms:[[.80,.58,.24],[.50,-.55,.10]],elbows:both([.3,-1,-.3]),legs:[[.35,.9,.12],[-.10,.5,.14]],chest:[0,0,0],head:[0,-.10,0],curl:.02},
  ring:{arms:both([.30,.28,.88]),elbows:both([.6,-.8,0]),legs:both([-.12,.55,.22]),chest:[-.22,0,0],head:[0,-.55,0],body:[1.02,0,0],curl:.75},
  /** Down through the air: he hangs by what carries him. */
  hang:{arms:both([.16,.95,.22]),elbows:both([1,-.2,0]),legs:[[.42,.55,.14],[.12,.35,.14]],chest:[0,0,0],head:[0,.22,0],curl:1},
  /** Down with nothing at all. */
  drop:{arms:both([.70,.70,.05]),elbows:both([.4,-1,0]),legs:[[.95,1.0,.24],[.55,1.2,.24]],chest:[.10,0,0],head:[0,.32,0],body:[.10,0,0],curl:.05},
  /** Afi holds on to his cap with both hands and pedals. */
  cap:{arms:both([-.30,.80,.10]),elbows:both([1,.15,.1]),legs:both([.7,.9,.10]),chest:[.10,0,0],head:[0,.05,0],body:[-.10,0,0],curl:.35},
  /** Or he makes himself small and has his arms round his knees. */
  knees:{arms:both([-.20,-.50,.66]),elbows:both([1,-.3,-.1]),legs:both([1.95,2.0,.08]),chest:[.50,0,0],head:[0,-.35,0],body:[-.28,0,0],curl:.9},
  /** One hand on the cap, the other one looks for something to hold. */
  afraid:{arms:[[-.30,.80,.10],[.86,.10,.42]],elbows:[[1,.15,.1],[.2,-1,-.3]],legs:[[.95,1.35,.06],[.75,1.45,.06]],chest:[.16,0,0],head:[0,.12,0],body:[-.06,0,0],curl:.35},
  /** The boy has never been so long. */
  rocket:{arms:both([.12,.995,.02]),elbows:both([1,0,-.2]),legs:[[-.16,.02,.02],[-.16,.02,.02]],chest:[-.16,0,0],head:[0,-.5,0],curl:.02},
  /** What carries him has caught him: his boots go on by themselves. */
  yank:{arms:[[.05,.985,.10],[.30,.86,.30]],elbows:both([1,-.1,.1]),legs:[[1.35,.30,.22],[1.10,.55,.26]],chest:[.12,0,0],head:[0,.30,0],body:[-.34,0,0],curl:1},
  /** Everything everywhere. */
  wild:{arms:both([.90,.42,.05]),elbows:both([.2,-1,-.2]),legs:both([.45,.7,.34]),chest:[0,0,0],head:[0,0,0],body:[.04,0,0],curl:.02},
  /** Small before the wool comes. */
  curl:{arms:both([.55,.28,.52]),elbows:both([.6,-.8,-.2]),legs:[[1.75,1.75,.16],[1.6,1.9,.16]],chest:[.34,0,0],head:[0,.25,0],body:[-.42,0,0],curl:.2},
  /** Head first in something soft. Only his boots know where he is. */
  dive:{arms:both([.55,.80,.1]),legs:[[.10,.30,.20],[.34,.75,.24]],chest:[.05,0,0],body:[Math.PI-.12,0,.10],curl:.2},
  /** On his face, arms and legs out, in a hole of his own shape. */
  flop:{arms:both([.82,.52,.10]),elbows:both([.2,-1,-.2]),legs:both([.02,.04,.34]),chest:[0,0,0],head:[0,-.10,0],body:[1.52,0,0],curl:.05},
  crouch:{arms:both([.10,.55,.55]),elbows:both([1,-.3,0]),legs:both([1.5,2.1,.10]),chest:[.40,0,0],head:[0,.5,0],curl:.5},
  /** There they are again. */
  tada:{arms:both([.55,.86,.10]),elbows:both([.4,-1,0]),legs:both([.05,.08,.10]),chest:[-.10,0,0],head:[0,-.14,0],curl:.02},
  stand:{arms:[[.20,-.94,.08],[.20,-.94,.08]],elbows:both([.3,-.1,-1]),legs:both([.02,.05,.06]),chest:[.02,0,0],head:[0,0,0],curl:.35},
  /** Something itches on the head, and something has to come off the sleeve. */
  brush:{arms:[[-.22,.76,.24],[.30,-.70,.25]],elbows:[[1,.1,.2],[.5,-.3,-.8]],legs:both([.03,.06,.06]),chest:[.04,.10,0],head:[.12,.10,.10],curl:.25},
  /** One arm round the shoulders of the other one. */
  beside:{arms:[[.52,-.10,.12],[.52,-.10,.12]],elbows:both([.3,-1,-.2]),legs:both([.02,.05,.06]),chest:[0,0,0],head:[0,0,0],curl:.3},
  /** Fists on what carries him. */
  carried:{arms:[[.05,.985,.18],[.30,.80,.42]],elbows:both([1,-.1,.1]),legs:[[.45,.65,.14],[.15,.45,.14]],chest:[-.02,0,0],head:[0,.28,0],curl:1},
  leap:{arms:both([.62,.74,.10]),elbows:both([.4,-1,0]),legs:[[1.10,1.25,.10],[-.40,.75,.10]],chest:[.12,0,0],head:[0,.1,0],body:[.18,0,0],curl:.1},
  ready:{arms:both([.40,-.72,-.52]),elbows:both([.4,0,-1]),legs:both([.85,1.45,.06]),chest:[.55,0,0],head:[0,-.25,0],curl:.7},
} satisfies Record<string,Stance>

const size=28
/** The stance as numbers: arms 6, elbows 6, legs 6, chest 3, head 3, body 3, curl 1. */
function pack({arms,elbows=[down,down],legs,chest=[0,0,0],head=[0,0,0],body=[0,0,0],curl=.2}:Stance,out:Float64Array) {
  let n=0
  for(const list of [arms,elbows,legs,[chest,head,body]])for(const v of list)for(const c of v)out[n++]=c
  out[n]=curl
  return out
}
const {smoothstep}=T.MathUtils
const tau=Math.PI*2
/** 0 to 1 to 0: comes quickly, stays, goes. */
const held=(u:number,a=.18,b=.80)=>smoothstep(u,0,a)*(1-smoothstep(u,b,1))
/** A turn that winds up a little, whirls and runs out. */
const whirl=(u:number)=>{const v=Math.max(0,Math.min(1,u));return v*v*(3-2*v)*.72+v*.28}

/** What a trick asks of the body at u, and how far the big turns have come. */
export function trickAt(kind:Trick,u:number,t:number,way:1|-1,who:Who):{stance:Stance,turn:V,shift:V,power:number,face:MouthKind,cup?:boolean} {
  const power=held(u), s=stances[kind==='sault'?'tuck':kind==='swim'?'flat':kind], none:V=[0,0,0]
  switch(kind) {
    case 'sault':return {stance:s,turn:[way*tau*whirl(u),0,0],shift:none,power:held(u,.16,.72),face:'oh'}
    case 'swim': {
      // Breast stroke: together ahead, out and back, and the legs like a frog.
      const c=t*tau/.72, k=.5-.5*Math.cos(c), pull=Math.sin(c)
      const arm:V=[.14+.72*k,.86-.62*k,.44+.18*pull], leg:V=[.05+.75*k,.12+1.25*k,.10+.42*k*(1+pull)*.7]
      return {stance:{...s,arms:both(arm),legs:both(leg)},turn:none,shift:[0,0,-.34*Math.sin(u*Math.PI)],power,face:'grin'}
    }
    case 'run': {
      const c=t*tau/.36+who*1.3, leg=(a:number):V=>[.55+1.05*Math.sin(a),1.05-.75*Math.cos(a+.5),.04], arm=(a:number):V=>[.14,-.52+.28*Math.abs(Math.sin(a)),.10+.72*Math.sin(a)]
      return {stance:{...s,legs:[leg(c),leg(c+Math.PI)],arms:[arm(c+Math.PI),arm(c)],chest:[.22,.16*Math.sin(c),0]},turn:none,shift:none,power,face:who?'set':'grin'}
    }
    case 'star':return {stance:s,turn:[0,0,way*.55*Math.sin(u*tau)],shift:none,power,face:'grin'}
    case 'super':return {stance:{...s,body:[1.30,way*.12,way*.22*Math.sin(t*5)]},turn:none,shift:[0,.10,-.28*Math.sin(u*Math.PI)],power,face:'set'}
    case 'chair': {
      // One boot over the other knee, and a sip.
      const rock=.05*Math.sin(t*3.2)
      return {stance:{...s,body:[-.24+rock,0,0]},turn:none,shift:none,power,face:'smile',cup:true}
    }
    case 'cap': {
      const c=t*tau/.42, leg=(a:number):V=>[.75+.75*Math.sin(a),1.15-.6*Math.cos(a+.5),.12]
      return {stance:{...s,legs:[leg(c),leg(c+Math.PI)]},turn:[0,0,way*.22*Math.sin(u*tau)],shift:none,power:held(u,.14,.84),face:'oh'}
    }
    case 'knees':return {stance:s,turn:[-way*tau*.5*Math.sin(u*Math.PI)*.5,0,way*.35*Math.sin(u*tau)],shift:none,power:held(u,.16,.80),face:'set'}
    case 'spin':return {stance:s,turn:[0,way*tau*3*whirl(u),0],shift:none,power:held(u,.14,.82),face:'oh'}
    case 'five': {
      // The boy has the other one on his right, afi on his left.
      const {arms:[up,low],legs:[a,b]}=s, lean=who?-1:1, reach:V=who?[.93,.30,.22]:up
      return {stance:{...s,arms:who?[low,reach]:[reach,low],legs:who?[b,a]:[a,b],chest:[0,0,-.16*lean],head:[-.45*lean,-.10,0]},turn:none,shift:[(who?-1:1)*.13*Math.sin(u*Math.PI),0,0],power:held(u,.30,.72),face:'grin'}
    }
    case 'ring':return {stance:s,turn:none,shift:none,power:held(u,.20,.84),face:'grin'}
  }
}

/** Where the middle of each of them hangs, before any trick: to the right of the middle of the blanket. */
export const apart:readonly [number,number]=[-.50,.52]
/** Metres from his soles to the middle his turns go round. */
export const middle:Readonly<Record<HeroId,number>>={aron:.60,joi:.92}

export interface Placed {
  /** The middle of the body in the party's frame, from the hem of the blanket. */
  readonly at:T.Vector3
  readonly turn:T.Quaternion
  pose:HeroPose
}

/** One of the two, sprung from stance to stance on the fixed clock. */
export class Tumbler {
  private readonly x=new Float64Array(size)
  private readonly v=new Float64Array(size)
  private readonly want=new Float64Array(size)
  private readonly other=new Float64Array(size)
  private readonly turn:[number,number,number]=[0,0,0]
  private readonly shift=new T.Vector3()
  private readonly glide=new T.Vector3()
  private face:MouthKind='grin'
  private cup=false
  private first=true
  private crest=0
  private crestV=0
  private time=0
  /** Whom he looks at: angles to his left and down, over what the stance says. */
  look:[number,number]=[0,0]
  /** Forwards with the whole of him, on top of everything else, so that whoever looks from below or from above sees his face. */
  tip=0
  private tipped=0
  readonly at=new T.Vector3()
  readonly quaternion=new T.Quaternion()
  constructor(readonly who:Who) {}
  private get id():HeroId {return this.who?'joi':'aron'}

  /** busy: both hands hold what carries him. base: the stance when no trick has him. stiff: how quickly the body follows. */
  step(dt:number,man:Flyer,base:Stance,stiff=17,face?:MouthKind,busy=false) {
    this.time+=dt
    const {want,other,x,v,turn}=this, trick=man.trick, state=man.state
    pack(base,want)
    // The boy cannot keep his arms and legs still up there; afi's follow him slowly.
    if((state==='air'||state==='hang'||state==='down')&&!trick) {
      const wild=(this.who?.10:.30)*Math.min(1,man.t*2.2), c=this.time*(this.who?4.1:9.7)
      for(let i=0;i<18;i++)if(i<6||i>=12)want[i]+=wild*(i>=12?1.5:1)*Math.sin(c*(1+.13*(i%5))+i*2.1)
    }
    this.turn.fill(0)
    this.face=face??(this.who&&man.thrown<3&&state==='air'?man.thrown<2||man.t<1.1?'oh':'grin':state==='air'&&man.t<.42||state==='leap'&&!this.who?'oh':'grin')
    this.cup=false
    let sx=0, sy=0, sz=0
    if(trick) {
      const u=trick.t/trick.secs, asked=trickAt(trick.kind,u,this.time,trick.way,this.who), {power}=asked
      pack(asked.stance,other)
      for(let i=0;i<size;i++)want[i]+=(other[i]-want[i])*power
      turn[0]=asked.turn[0];turn[1]=asked.turn[1];turn[2]=asked.turn[2]
      sx=asked.shift[0];sy=asked.shift[1];sz=asked.shift[2]
      if(power>.25)this.face=asked.face
      this.cup=!!asked.cup&&power>.55
      if(trick.kind==='ring') {
        // Belly down, hand in hand, round their common middle.
        const a=trick.way*tau*whirl(u)+(this.who?Math.PI/2:-Math.PI/2), r=.62, k=power
        sx=k*(r*Math.sin(a)-apart[this.who]);sz=k*r*Math.cos(a)
        turn[1]=k*Math.atan2(Math.sin(a),Math.cos(a))
      }
    }
    // Whoever hangs on something does not let go of it for a joke.
    if(busy) {pack(base,other);for(let i=0;i<12;i++)want[i]=other[i];want[27]=other[27];this.cup=false}
    // Arms and legs swing after the body; the body itself is firmer.
    for(let i=0;i<size;i++) {
      if(this.first) {x[i]=want[i];v[i]=0;continue}
      const w=stiff*(i>=24&&i<27?.8:i<6?1.05:1.15), z=i<12?.58:.68
      v[i]+=((want[i]-x[i])*w*w-2*z*w*v[i])*dt
      x[i]+=v[i]*dt
    }
    this.tipped+=(this.tip-this.tipped)*(this.first?1:1-Math.exp(-dt*7))
    this.shift.lerp(this.glide.set(sx,sy,sz),this.first?1:Math.min(1,dt*26))
    // His hair flies up as he falls and lies flat as he is thrown.
    const blown=T.MathUtils.clamp(-man.vy*.42,-2.4,4.2)
    this.crestV+=((blown-this.crest)*260-14*this.crestV)*dt
    this.crest+=this.crestV*dt
    this.first=false
  }

  private jolts=0
  /** A press where there is no room for a trick: his boots kick, one and then the other, or he shakes his head. The springs bring him back. */
  jolt(how:'yank'|'kick'|'shake') {
    const {v}=this, s=this.jolts++%2?-1:1
    if(how==='shake') {v[21]+=s*17;v[23]-=s*13;v[18]+=3;return}
    const one=s>0?12:15, other=27-one
    v[one]+=30;v[one+1]-=36;v[other]-=16;v[other+1]+=22
  }
  /** Another stance at once: for a moment in which nobody sees him. */
  become(stance:Stance) {pack(stance,this.x);this.v.fill(0)}
  /** Which way up he is at this step of the throw. facing: as in place. */
  head(facing:number) {
    const {x,turn}=this
    return this.quaternion.setFromEuler(euler.set(x[24]+turn[0]+this.tipped,facing+x[25]+turn[1],x[26]+turn[2],'YXZ'))
  }
  /** The pose and the place of this picture. facing: his heading (0 looks along +z). */
  place(centre:T.Vector3,facing:number,t:number):Placed {
    const {x,who,id,at,quaternion}=this, pose=heroPose(id,[],t), v=(i:number):V=>[x[i],x[i+1],x[i+2]]
    for(const i of [0,1]) {
      const s=i?1:-1, [ox,oy,oz]=v(3*i), [ex,ey,ez]=v(6+3*i), long=Math.hypot(ox,oy,oz)||1, c=T.MathUtils.clamp(x[27],0,1)
      const curl:Curl=[.15+.6*c,.04+.9*c,.03+.92*c,.05+.92*c,.08+.9*c]
      const shape:HandShape={of:'arm',at:[s*ox,oy,oz],by:'wrist',fingers:[s*ox/long,oy/long,oz/long],palm:[-s*.35,-.45,.85],elbow:[s*ex,ey,ez],curl}
      pose.hands[i]={layers:[{shape,w:1}],curl}
    }
    pose.legs=[0,1].map(i=>{const [swing,knee,out]=v(12+3*i);return {swing,knee:Math.max(.02,knee),out,toe:.12}}) as unknown as HeroPose['legs']
    pose.legsWeight=1
    ;[pose.lean,pose.twist,pose.sway]=v(18)
    const [hy,hp,hr]=v(21)
    pose.yaw=T.MathUtils.clamp(hy+this.look[0],-1.1,1.1)
    pose.pitch=T.MathUtils.clamp(hp+this.look[1],-1.05,.8)
    pose.roll=hr
    pose.eyeYaw=T.MathUtils.clamp(this.look[0]*.6,-.6,.6)
    pose.face=this.face
    pose.crest=this.crest
    if(this.face==='oh')pose.brows=[.9,.9]
    else if(this.face==='grin')pose.brows=[.4,.4]
    if(this.cup)pose.cup={hand:who?1:0}
    this.head(facing)
    at.copy(centre).add(this.shift)
    return {at,turn:quaternion,pose}
  }
  /** Puts the soles where the middle of the body wants them. */
  seat(rig:T.Object3D,{at,turn}:Pick<Placed,'at'|'turn'>) {
    rig.quaternion.copy(turn)
    rig.position.copy(at).sub(sole.set(0,middle[this.id],0).applyQuaternion(turn))
  }
}
const euler=new T.Euler(), sole=new T.Vector3()

/** What a man does when nothing else is asked of him. */
export function resting(man:Flyer,who:Who):Stance {
  switch(man.state) {
    case 'away':return stances.ready
    case 'leap':return man.t<.5*(times.land-times.leap)?stances.leap:stances.drop
    case 'in':return stances.lie
    case 'heave':return man.t<times.heave*.6?stances.lie:who?stances.shoot:stances.rocket
    case 'air': {
      const third=man.thrown===3, u=third?man.t/great.up:man.t/man.secs
      if(man.t<(third?1.15:.52))return who?man.thrown<2?stances.afraid:stances.shoot:stances.rocket
      if(!third&&u>.86)return stances.lie
      if(!third&&u>.60)return stances.curl
      return who&&man.thrown<3?stances.afraid:who?stances.tread:stances.wild
    }
    case 'hang':return who?stances.tread:stances.wild
    case 'down':return man.t>great.down-.62?stances.dive:man.t<.55?who?stances.afraid:stances.wild:man.t<.95?stances.yank:stances.carried
    case 'heap':return stances.dive
    default:return stances.stand
  }
}
export { throws }
