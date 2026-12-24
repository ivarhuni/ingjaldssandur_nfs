import * as T from 'three'
import { builds, heroPose, type Curl, type HandShape, type HeroAct, type HeroId, type HeroPose, type V3 } from './story-acting'
import { makeHeroes, type Hero, type HeroPair } from './story-acting-rig'

// Aron Máni and Jói afi while they fall, hang, glide, land and laugh. They are
// the two of the films, with legs and fingers, put at any angle in the air by
// the middle of their hips. A pose is a function of the time and nothing else.

export type Mood='grin'|'oh'|'smile'
const side=(i:number)=>i?1:-1
const fist:Curl=[.72,.92,.95,.95,.95], open:Curl=[.05,.02,.02,.04,.1], loose:Curl=[.3,.22,.26,.3,.34]
const hips={aron:.51,joi:.81} as const

function blank(who:HeroId,t:number,mood:Mood):HeroPose {
  const shaking=Math.sin(t*21+(who==='aron'?0:1.7))
  return {yaw:0,pitch:0,roll:.03*Math.sin(t*2.3),eyeYaw:0,eyePitch:0,lids:[0,0],brows:mood==='oh'?[1,1]:[.5,.5],
    lean:.012*shaking,twist:0,sway:0,drop:0,fore:0,shift:0,breath:.35*shaking,air:0,seat:undefined,seatWeight:0,boots:[0,0],
    hands:[{layers:[],curl:loose},{layers:[],curl:loose}],face:mood,crest:.5*Math.sin(t*9),lock:0,pulled:0,drawn:0,travelled:0}
}
/** One arm, in arm lengths from its own shoulder: out from the body, up, forwards. */
function arm(pose:HeroPose,i:number,out:number,up:number,ahead:number,{curl=open,fingers=[.1,1,.2] as V3,palm=[0,0,1] as V3,elbow=[1,-.3,-.4] as V3,by='wrist' as HandShape['by']}={}) {
  const s=side(i), m=([x,y,z]:V3):V3=>[s*x,y,z]
  pose.hands[i]={curl,layers:[{w:1,shape:{of:'arm',at:[s*out,up,ahead],by,fingers:m(fingers),palm:m(palm),elbow:m(elbow),curl}}]}
}
/** Legs that run in the air: k is how far the thighs come up. */
function pedal(pose:HeroPose,t:number,k:number,fast=9) {
  pose.seat=1
  pose.seatWeight=k
  pose.boots=[.55*Math.sin(t*fast),-.55*Math.sin(t*fast)]
}

export const poses={
  /** In the seat with both hands in the air. */
  ride(who:HeroId,t:number,joy=1,legs=false):HeroPose {
    const p=blank(who,t,joy>.5?'grin':'oh'), k=who==='aron'?0:.9
    if(legs){p.seat=1;p.seatWeight=1;p.boots=[.35+.4*Math.sin(t*6+k),.35-.4*Math.sin(t*6+k)]}
    for(const i of [0,1])arm(p,i,.42+.10*Math.sin(t*7+k+i),.62+.26*joy+.08*Math.sin(t*9+k+2*i),.22,{fingers:[.25,1,.1]})
    p.lean-=.12
    p.yaw=.35*Math.sin(t*1.9+k)
    p.pitch=-.16
    return p
  },
  /** One of them pulls the big lever and the other one points at him. */
  lever(who:HeroId,t:number,u:number):HeroPose {
    const p=blank(who,t,'oh')
    if(who==='joi')arm(p,0,.18,.45-.75*u,.72-.2*u,{curl:fist,fingers:[-.2,.3,1],palm:[-1,0,0]})
    else arm(p,0,.3,.72+.1*Math.sin(t*12),.35)
    arm(p,1,.35,.6+.1*Math.sin(t*11),.4)
    p.yaw=who==='joi'?-.5:.5
    return p
  },
  /** Falling, with arms and legs going everywhere. */
  flail(who:HeroId,t:number,wild=1):HeroPose {
    const p=blank(who,t,'oh'), k=who==='aron'?0:2.1
    for(const i of [0,1])arm(p,i,.72+.12*Math.sin(t*11+k),.42*wild*Math.sin(t*13+k+i*Math.PI)+.2,.24+.3*wild*Math.cos(t*13+k+i*Math.PI),{fingers:[1,.3,.1],palm:[0,-1,.2]})
    pedal(p,t+k,.42,14)
    p.yaw=.3*Math.sin(t*3+k)
    p.pitch=-.2
    return p
  },
  /** Under a parachute: both fists on the lines, boots swinging. */
  hang(who:HeroId,t:number,mood:Mood='grin'):HeroPose {
    const p=blank(who,t,mood), k=who==='aron'?0:1.3
    for(const i of [0,1])arm(p,i,.26,.93,.10,{curl:fist,fingers:[-.1,1,.1],palm:[-.4,0,1]})
    pedal(p,t+k,.58,3.4)
    p.yaw=.5*Math.sin(t*1.1+k)
    p.pitch=.14+.1*Math.sin(t*1.7+k)
    return p
  },
  /** Flat in the air with the arms out as wings. */
  soar(who:HeroId,t:number):HeroPose {
    const p=blank(who,t,'grin'), k=who==='aron'?0:1.1
    for(const i of [0,1])arm(p,i,.93,.10+.05*Math.sin(t*5+k+i),-.06,{fingers:[1,.1,0],palm:[0,0,1],elbow:[.2,0,-1]})
    // The head looks where they are going.
    p.pitch=-.95
    p.yaw=.22*Math.sin(t*1.6+k)
    return p
  },
  /** One fist round a handle above the head, the other hand free to wave. */
  mast(who:HeroId,t:number,wave=1):HeroPose {
    const p=blank(who,t,'grin')
    arm(p,0,-.02,.99,.16,{curl:fist,fingers:[-1,.1,.2],palm:[0,.2,1]})
    arm(p,1,.62,.55+.22*wave*Math.sin(t*8),.2,{fingers:[.4,1,.1]})
    pedal(p,t,.34,4.2)
    p.pitch=.22
    p.yaw=.35*Math.sin(t*1.3)
    return p
  },
  /** Both fists above the head, for whoever hangs on to somebody else. */
  cling(who:HeroId,t:number):HeroPose {
    const p=blank(who,t,Math.sin(t*.9)>-.3?'grin':'oh')
    for(const i of [0,1])arm(p,i,.05,.99,.12,{curl:fist,fingers:[-1,.1,.2],palm:[0,.2,1]})
    pedal(p,t,.40,11)
    p.pitch=-.22
    return p
  },
  /** On the floor of a basket or a blanket, one arm over the edge and waving. */
  sit(who:HeroId,t:number):HeroPose {
    const p=blank(who,t,'grin'), k=who==='aron'?0:1.4
    arm(p,0,.55,.70+.20*Math.sin(t*7+k),.22,{fingers:[.3,1,.1]})
    arm(p,1,.42,-.42,.55,{curl:fist,fingers:[.1,-.2,1],palm:[0,-1,0]})
    p.seat=1
    p.seatWeight=1
    p.boots=[.55+.45*Math.sin(t*5+k),.55-.45*Math.sin(t*5+k)]
    p.yaw=.5*Math.sin(t*1.2+k)
    return p
  },
  /** Feet first into the grass: deep into the knees and up again. */
  land(who:HeroId,t:number,since:number):HeroPose {
    const p=blank(who,t,'grin'), deep=since<0?.25:Math.exp(-3.2*since)*Math.abs(Math.cos(since*7.5))
    p.drop=(who==='aron'?17:26)*deep
    p.fore=-(who==='aron'?4:6)*deep
    p.lean+=.55*deep
    for(const i of [0,1])arm(p,i,.62,-.1+.55*deep,.2+.2*deep,{fingers:[.8,.4,.2],palm:[0,-1,0]})
    return p
  },
}

/** How the two of them carry on once they stand: seconds since both feet were down. */
export function reunion(who:HeroId,t:number,apart:number,watch:(who:HeroId)=>{yaw:number,pitch:number},shock=4.2):HeroPose {
  const child=who==='aron'
  const acts:HeroAct[]=child?[
    {who,t:2.9,do:'glance',toward:'wreck',dur:1.4,face:'oh'},{who,t:4.9,do:'bounce',dur:.7,face:'grin'},
  ]:[
    {who,t:3.0,do:'glance',toward:'wreck',dur:1.3},{who,t:4.8,do:'lean',dur:.8},
  ]
  const pose=heroPose(who,acts,t,act=>act.toward==='wreck'?watch(who):undefined,Infinity,{beside:child?1:-1,apart,above:child?58:-58})
  const free=(i:number,out:number,up:number,ahead:number,w:number)=>{
    if(w<=0)return
    const s=side(i)
    pose.hands[i].layers.push({w,shape:{of:'arm',at:[s*out,up,ahead],by:'wrist',fingers:[s*.2,1,.1],palm:[0,0,1],elbow:[s,-.3,-.4],curl:open}})
    pose.hands[i].curl=open
  }
  // The great noise behind them: shoulders up, hands to the head, into the knees. Then each looks whether the other is still there.
  const fright=T.MathUtils.smoothstep(t,shock-.5,shock-.24)*(1-T.MathUtils.smoothstep(t,4.95,5.25)), look=T.MathUtils.smoothstep(t,shock+.18,shock+.42)*(1-T.MathUtils.smoothstep(t,4.95,5.25)), duck=fright*(1-.72*look)
  if(fright>0) {
    for(const i of [0,1]) {
      const s=side(i)
      pose.hands[i].layers.push({w:fright,shape:{of:'arm',at:[s*(child?.30:.20),(child?.56:.70)-.10*look,.34],by:'wrist',fingers:[-s*.55,.85,-.1],palm:[-s*.9,.1,-.4],elbow:[s*.9,-.2,.5],curl:loose}})
      pose.hands[i].curl=loose
    }
    pose.drop+=(child?7:13)*duck;pose.fore-=(child?3:6)*duck
    pose.lean+=.20*duck;pose.pitch+=.22*duck;pose.breath+=1.6*fright
    // Half turned, each his own way: nobody jumps out of his skin square to the lens.
    pose.twist+=(child?.16:-.30)*fright;pose.shift+=(child?1.5:-4)*fright
    pose.yaw+=(child?.62:-.74)*look;pose.pitch+=(child?-.20:.24)*look;pose.roll+=(child?.10:-.10)*look
  }
  // First of all: they are alive, both arms in the air.
  const alive=1-T.MathUtils.smoothstep(t,.72,.98), again=T.MathUtils.smoothstep(t,4.9,5.15)
  for(const i of [0,1])free(i,.42+.08*Math.sin(t*15+i),.86+.08*Math.sin(t*17+i),.12,Math.max(alive,again))
  pose.pitch-=.22*alive
  // Then the hay has to come out of the hair of the small one. He helps, the way a dog does.
  const brush=T.MathUtils.smoothstep(t,.95,1.15)*(1-T.MathUtils.smoothstep(t,1.85,2.05)), shake=T.MathUtils.smoothstep(t,1.42,1.5)*(1-T.MathUtils.smoothstep(t,1.9,2.02))
  if(child){pose.yaw+=.62*shake*Math.sin(t*40);pose.roll+=.22*shake*Math.sin(t*40+1);pose.twist+=.18*shake*Math.sin(t*40+.6);pose.pitch+=.12*brush}
  else if(brush>0) {
    const stroke=Math.sin(t*17)
    pose.hands[0].layers.push({w:brush,shape:{of:'floor',at:[-(apart-9)+7*stroke,123+4*Math.abs(stroke),7],by:'palm',fingers:[-1,.1,.2],palm:[0,-1,0],elbow:[-.3,-.3,-1],curl:loose}})
    pose.sway-=.20*brush;pose.yaw-=.55*brush;pose.pitch+=.38*brush;pose.drop+=6*brush
  }
  // The high five: down, up and clap, with a hop from the small one.
  const five=T.MathUtils.smoothstep(t,2.1,2.42)*(1-T.MathUtils.smoothstep(t,2.72,3.0)), hit=Math.exp(-(((t-2.5)/.07)**2))
  if(five>0) {
    const i=child?1:0, s=side(i), reach=apart/2-1
    const shape:HandShape={of:'floor',at:[s*reach,child?121+5*five:123,14],by:'palm',fingers:[0,1,.05],palm:[s,0,.1],elbow:[s*.4,-1,-.2],curl:open}
    pose.hands[i].layers.push({shape,w:five})
    pose.hands[i].curl=open
    pose.twist+=s*.22*five
    pose.sway+=(child?.05:.16)*s*five
    pose.yaw+=s*.6*five
    pose.pitch+=(child?-.3:.25)*five
    if(child){pose.air=7*five*(1-.4*hit);pose.face='grin'}
    else pose.drop+=9*five
  }
  // They laugh all the way through.
  const laugh=Math.max(0,Math.sin(t*19+(child?0:2)))*(t>.3?1:0)
  pose.breath+=.5*laugh
  pose.lean+=(child?-.02:.035)*laugh
  // Something went plonk behind them: round eyes at the lens, and then they cannot stop.
  if(t<2.9||t>4.85)pose.face='grin'
  else if(t>shock-.4){pose.face='oh';pose.brows=[1,1]}
  if(t>4.85){const w=Math.min(1,(t-4.85)*3);pose.lean+=w*(child?-.10:.10)*(1+.4*Math.sin(t*19));pose.pitch+=w*(child?-.18:.10)}
  return pose
}

/** How high they jump for joy at that moment, metres. */
export function joy(who:HeroId,t:number) {
  const k=who==='aron'?.20:.09, first=t<.84?Math.abs(Math.sin(t*Math.PI/.42)):0, last=t>4.9?Math.abs(Math.sin((t-4.9)*Math.PI/.40+(who==='aron'?0:.6))):0
  return k*Math.max(first,.7*last)
}

const v=new T.Vector3(), upright=new T.Quaternion(), own=new T.Quaternion(), upMe=new T.Vector3(0,1,0), acrossMe=new T.Vector3(1,0,0)
/** One of the two at a place in the air. */
export class Flyer {
  readonly contact?:T.Object3D
  /** How far into a turn of his own he is, 0 to 1, and whether it goes head over heels or round like a top. */
  round=0
  flips=false
  /** Mouth wide open for something that comes from above, 0 to 1. */
  gape=0
  private nod=0
  constructor(readonly hero:Hero,readonly who:HeroId){this.contact=hero.rig.getObjectByName('Contact')}
  /** The middle of his hips goes to a place, turned as asked. */
  hang(at:T.Vector3,turn:T.Quaternion,pose:HeroPose) {
    const {rig}=this.hero, s=rig.scale.y
    this.hero.bust(false)
    if(this.gape>0) {
      const k=this.gape
      pose.yaw*=1-.8*k;pose.pitch-=.30*k
      if(k>.4){pose.face='oh';pose.brows=[1,1]}
    }
    this.hero.apply(pose)
    this.nod=pose.pitch+pose.lean
    if(this.contact)this.contact.visible=false
    rig.quaternion.copy(turn)
    if(this.round>0)rig.quaternion.multiply(this.flips?own.setFromAxisAngle(acrossMe,-this.round*Math.PI*2):own.setFromAxisAngle(upMe,this.round*Math.PI*2))
    rig.position.copy(at).add(v.set(0,-(hips[this.who]-pose.drop*.01)*s,0).applyQuaternion(rig.quaternion))
    // Out of a basket he has to jump first.
    if(this.flips)rig.position.y+=3.6*this.round*(1-this.round)
    rig.visible=true
  }
  /** Only head, chest and arms, with the eyes at a place: in a cockpit. */
  peek(head:T.Vector3,turn:T.Quaternion,pose:HeroPose,scale=1) {
    const {rig}=this.hero
    this.hero.bust(true)
    this.hero.apply(pose)
    rig.scale.setScalar(scale)
    rig.quaternion.copy(turn)
    rig.position.copy(head).add(v.set(0,-builds[this.who].eyes*.01*scale,0).applyQuaternion(turn))
    rig.visible=true
  }
  /** On his feet. */
  stand(x:number,y:number,z:number,yaw:number,pose:HeroPose) {
    const {rig}=this.hero
    this.hero.bust(false)
    this.hero.apply(pose)
    if(this.contact)this.contact.visible=true
    rig.scale.setScalar(1)
    rig.quaternion.copy(upright.setFromAxisAngle(v.set(0,1,0),yaw+this.round*Math.PI*2))
    rig.position.set(x,y+1.5*this.round*(1-this.round),z)
    rig.visible=true
  }
  hide(){this.hero.rig.visible=false}
  /** Where his mouth is, however he is turned. */
  mouth(out:T.Vector3){const {rig}=this.hero, y=.035, z=.115, s=Math.sin(this.nod), c=Math.cos(this.nod);return out.set(0,builds[this.who].neck*.01+y*c-z*s,y*s+z*c).multiplyScalar(rig.scale.y).applyQuaternion(rig.quaternion).add(rig.position)}
  get rig(){return this.hero.rig}
}
export class CrashCast {
  readonly pair:HeroPair=makeHeroes('rake')
  readonly aron=new Flyer(this.pair.aron,'aron')
  readonly joi=new Flyer(this.pair.joi,'joi')
  readonly both=[this.aron,this.joi] as const
  constructor(){this.pair.root.name='Crash | the two of them';this.pair.root.visible=false}
  get root(){return this.pair.root}
  reset(){for(const f of this.both){f.rig.scale.setScalar(1);f.round=f.gape=0;f.hide()}}
}
