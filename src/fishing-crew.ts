import * as T from 'three'
import { heroPose, type HandShape, type HeroId, type HeroPose, type V3 } from './story-acting'
import { makeHeroes, type Hero } from './story-acting-rig'
import { landingNet, Rod } from './fishing-line'
import { wear, type Wear } from './fishing-wear'

// The two on the stone. Aron Máni has the rod in both hands, whatever it does.
// Jói afi stands beside him with the landing net, and kneels at the edge of the
// stone when there is something to lift. In the end both sit by the fire.
// Everything is in the metres of the place.

/** A fist closed round a bar that runs along way. Everything in the hero's own frame, metres. */
function gripped(side:0|1,at:T.Vector3,way:T.Vector3,elbow:V3):HandShape {
  const s=side?-1:1
  palm.set(s,0,0).addScaledVector(way,-way.x*s)
  if(palm.lengthSq()<.02)palm.set(0,0,-1)
  palm.normalize()
  if(side)fingers.crossVectors(way,palm)
  else fingers.crossVectors(palm,way)
  return {of:'floor',at:[at.x*100,at.y*100,at.z*100],by:'fist',fingers:[fingers.x,fingers.y,fingers.z],palm:[palm.x,palm.y,palm.z],elbow,curl:[.75,.7,.72,.74,.78]}
}
const palm=new T.Vector3(), fingers=new T.Vector3()
const hold=(pose:HeroPose,side:0|1,shape:HandShape)=>{pose.hands[side]={layers:[{shape,w:1}],curl:shape.curl}}

export interface RodHand {
  /** Up from level, and to his left, in radians. Over 1.57 it lies back over his shoulder. */
  up:number, side:number
  /** 0 held in, 1 both arms out. */
  out:number
  /** Cranking the reel. */
  reel:boolean
}
export type JoiJob='stand'|'walk'|'net'|'sit'
const ease=(u:number)=>{const k=Math.max(0,Math.min(1,u));return k*k*(3-2*k)}

export class Crew {
  readonly root=new T.Group()
  readonly rod=new Rod(.92)
  readonly net=landingNet(1.05)
  readonly aron:Hero
  readonly joi:Hero
  /** Where they stand, and where to. */
  readonly at={aron:new T.Vector3(),joi:new T.Vector3()}
  readonly turn={aron:0,joi:0}
  readonly hand:RodHand={up:.6,side:0,out:0,reel:false}
  /** Leaning back against the pull. */
  strain=0
  job:JoiJob='stand'
  private time=0
  /** What Jói looks at, and Aron. */
  readonly sight=new T.Vector3(0,0,10)
  private readonly rodWay=new T.Vector3()
  private readonly rodGrip=new T.Vector3()
  /** The middle of the net's bow, and what lies in its bag. */
  readonly bow=new T.Vector3()
  readonly bag=new T.Vector3()
  /** Where the bow of the net is to be while he works with it, and how far he has it there: 0 to 1. */
  readonly netAt=new T.Vector3()
  /** The bag hangs under its bow. Turned over, it lies on top and lets go of what was in it: 0 to 1. */
  tip=0
  private netUp=0
  private across=0
  /** He is to be on his knees, and how far he is: 0 to 1. */
  low=false
  private down=0
  visibleRod=true
  /** What each of them sits on, in centimetres above his boots. */
  seat=30
  /** How hard the wind of the valley blows on them. */
  private readonly wind=.5
  private readonly worn:{aron:Wear,joi:Wear}
  constructor() {
    const heroes=makeHeroes('bale')
    this.aron=heroes.aron
    this.joi=heroes.joi
    this.worn={aron:wear(this.aron,51),joi:wear(this.joi,81)}
    this.root.name='Aron Máni and Jói afi, fishing'
    this.root.add(heroes.root,this.rod.root,this.net)
  }
  set(job:JoiJob) { this.job=job }
  reset() {
    this.rod.reset()
    this.strain=this.netUp=this.across=this.down=this.tip=0
    this.low=false
    this.set('stand')
  }
  get kneeling() { return this.down }
  /** pull: from the tip to what hangs on the line. */
  update(dt:number,pull:T.Vector3|undefined,strain:number) {
    this.time+=dt
    this.strain+=(strain-this.strain)*(1-Math.exp(-dt*9))
    this.poseAron(dt,pull,strain)
    this.poseJoi(dt)
    const {aron,joi}=this.worn, held=this.visibleRod?1:0, settle=1-Math.exp(-dt*7)
    aron.time.value=joi.time.value=this.time
    aron.wind.value=joi.wind.value=this.wind
    aron.taut.value=Math.min(1,this.strain)*held
    aron.brace.value+=((.25+.75*Math.min(1,this.strain*1.25))*held-aron.brace.value)*settle
    joi.brace.value+=((this.job==='net'?.7:.2)-joi.brace.value)*settle
    joi.taut.value=this.netUp*.5
  }
  private gaze(who:HeroId) {
    const from=this.at[who], yaw=this.turn[who], h=this[who].eyeHeight-(who==='joi'?.36*ease(this.down):0)
    const dx=this.sight.x-from.x, dy=this.sight.y-from.y-h, dz=this.sight.z-from.z, a=Math.atan2(dx,dz)-yaw
    return {yaw:Math.max(-1.1,Math.min(1.1,Math.atan2(Math.sin(a),Math.cos(a)))),pitch:Math.max(-.5,Math.min(.75,-Math.atan2(dy,Math.hypot(dx,dz))))}
  }
  private base(who:HeroId) {
    const {t,look}={t:this.time,look:this.gaze(who)}
    const sits=this.job==='sit'
    const pose=heroPose(who,sits?[{who,t:0,do:'sit'}]:[],t,()=>look,undefined,{seat:sits?this.seat:0,beside:who==='aron'?1:-1})
    if(!sits) {
      pose.seat=undefined
      pose.seatWeight=0
    }
    pose.yaw+=look.yaw*.62
    pose.twist+=look.yaw*.22
    pose.pitch+=look.pitch*.7
    pose.eyeYaw+=look.yaw*.16
    pose.eyePitch+=look.pitch*.2
    return pose
  }
  private poseAron(dt:number,pull:T.Vector3|undefined,strain:number) {
    const {hand,rod,aron,at,turn,time}=this, pose=this.base('aron'), s=this.strain, yaw=turn.aron
    const c=Math.cos(yaw), n=Math.sin(yaw), over=ease((hand.up-1.1)/1.1)
    // The way of the rod in his own frame.
    way.set(Math.sin(hand.side)*Math.cos(hand.up),Math.sin(hand.up),Math.cos(hand.side)*Math.cos(hand.up)).normalize()
    if(this.job==='sit') {
      aron.rig.position.copy(at.aron)
      aron.rig.rotation.set(0,yaw,0)
      aron.apply(pose)
      rod.root.visible=false
      return
    }
    // Arms: in front of the belt, up beside the ear when he loads.
    // The heavier it is, the further he hangs back from it: fists at his belt, elbows in, knees bent.
    const w=this.visibleRod?s:0, shiver=w*w
    grip.set(-.02-.10*over+.05*hand.side,.70+.17*over+.05*hand.out-.07*w,.205-.17*over+.09*hand.out-.115*w)
    pose.lean+=-.36*w+.16*hand.out-.14*over+.014*Math.sin(time*37)*shiver
    pose.twist+=.16*hand.side-.28*over-.10*w
    pose.sway+=-.24*hand.side*w+.012*Math.sin(time*29)*shiver
    pose.drop+=7.6*w+1.5*over+.35*Math.sin(time*33)*shiver
    pose.fore+=-6.8*w-2*over+2.5*hand.out
    pose.pitch+=.20*w
    pose.crest+=this.wind*(.55*Math.sin(time*5.3)+.4*Math.sin(time*8.9+1))
    pose.lock+=this.wind*(.10+.12*Math.sin(time*7.7))
    const toPlace=(v:T.Vector3,out:T.Vector3)=>out.set(at.aron.x+v.x*c+v.z*n,at.aron.y+v.y,at.aron.z-v.x*n+v.z*c)
    if(this.visibleRod) {
      if(hand.reel)rod.turn+=dt*(1.9-.8*s)
      hold(pose,0,gripped(0,elbowed.copy(grip).addScaledVector(way,-.01),way,[-1+.72*w,-.55-.45*w,-.5]))
      // The left hand goes round with the crank, or steadies the cork above the reel.
      if(hand.reel) {
        const a=rod.turn*Math.PI*2
        left.set(.055,0,0)
        side.set(way.z,0,-way.x).normalize()
        below.crossVectors(side,way)
        knob.copy(grip).addScaledVector(way,-.035*.92+.036*Math.cos(a)).addScaledVector(below,.057+.036*Math.sin(a)).addScaledVector(side,.05)
        hold(pose,1,{...gripped(1,knob,side,[1-.6*w,-.5-.45*w,-.4]),fingers:[-.35,-.4,.85],palm:[-.9,-.2,-.35]})
      } else hold(pose,1,gripped(1,knob.copy(grip).addScaledVector(way,.095+.03*s),way,[1-.68*w,-.5-.45*w,-.4]))
    }
    aron.rig.position.copy(at.aron)
    aron.rig.rotation.set(0,yaw,0)
    aron.apply(pose)
    // The rod in the metres of the place.
    toPlace(grip,this.rodGrip)
    this.rodWay.set(way.x*c+way.z*n,way.y,-way.x*n+way.z*c)
    rod.left.set(c,0,-n)
    rod.root.visible=this.visibleRod
    if(rod.root.visible)rod.update(dt,this.rodGrip,this.rodWay,pull,strain)
  }
  private poseJoi(dt:number) {
    const {joi,at,turn,job,net,netAt,time}=this, pose=this.base('joi'), yaw=turn.joi, c=Math.cos(yaw), n=Math.sin(yaw)
    let up=0
    net.visible=job!=='sit'
    joi.rig.rotation.set(0,yaw,0)
    if(job==='sit') {
      joi.rig.position.copy(at.joi)
      joi.apply(pose)
      return
    }
    // Down on his knees: his boots stay where they are, on the stone.
    this.down=Math.max(0,Math.min(1,this.down+(this.low?dt:-dt)/.7))
    const knees=ease(this.down)
    pose.drop+=36*knees
    pose.fore+=29*knees
    // At rest he has it low at his side, the bow just over the stone; on the way he lifts it a little.
    way.set(-.12,-.46,.88).normalize()
    grip.set(-.30,.84,.14)
    this.across+=((job==='walk'||job==='net'?1:0)-this.across)*(1-Math.exp(-dt*7))
    way.lerp(elbowed.set(-.10,-.12,.98).normalize(),this.across).normalize()
    grip.lerp(elbowed.set(-.24,.94,.24),this.across)
    grip.y-=.36*knees
    grip.z+=.29*knees
    if(job==='walk') {
      pose.sway+=.09*Math.sin(time*4.2)
      pose.roll-=.05*Math.sin(time*4.2)
      up=.018*Math.abs(Math.sin(time*4.2))
    }
    this.netUp+=((job==='net'?1:0)-this.netUp)*(1-Math.exp(-dt*5))
    const k=this.netUp
    if(k>.01) {
      // From his fist straight to where the bag has to be; what is too near he draws back.
      const dx=netAt.x-at.joi.x, dz=netAt.z-at.joi.z, down=Math.max(0,Math.min(1,.55-(netAt.y-at.joi.y)))
      knob.set(-.14,1.0-.16*down-(.46-.02*down)*knees,.28+.06*down+.29*knees)
      elbowed.set(dx*c-dz*n,netAt.y-at.joi.y,dx*n+dz*c).sub(knob)
      const far=elbowed.length()||1
      elbowed.divideScalar(far)
      knob.addScaledVector(elbowed,Math.max(-.34,Math.min(.22,far-1.03)))
      way.lerp(elbowed,k).normalize()
      grip.lerp(knob,k)
      pose.lean+=(.10+.42*down)*k
      // Standing he gives a little in the knees for it.
      pose.drop+=8*down*k*(1-knees)
      pose.fore-=5*down*k*(1-knees)
    }
    hold(pose,0,gripped(0,grip,way,[-1,-.5,-.5]))
    if(k>.5)hold(pose,1,gripped(1,elbowed.copy(grip).addScaledVector(way,-.24),way,[1,-.4,-.4]))
    joi.rig.position.copy(at.joi)
    joi.rig.position.y+=up
    joi.apply(pose)
    // The net goes where his fist is. The bow opens upwards and the bag hangs from it, until he turns the handle over.
    net.position.set(at.joi.x+grip.x*c+grip.z*n,at.joi.y+up+grip.y,at.joi.z-grip.x*n+grip.z*c)
    left.set(way.x*c+way.z*n,way.y,-way.x*n+way.z*c)
    side.set(-c,0,n).addScaledVector(left,left.x*c-left.z*n).normalize()
    net.matrix.makeBasis(side,left,below.crossVectors(side,left))
    net.quaternion.setFromRotationMatrix(net.matrix).multiply(over.setFromAxisAngle(along,Math.PI*ease(this.tip)))
    this.bow.set(0,.98*1.05,0).applyQuaternion(net.quaternion).add(net.position)
    this.bag.set(0,.98*1.05,-.19).applyQuaternion(net.quaternion).add(net.position)
  }
}
const way=new T.Vector3(), grip=new T.Vector3(), left=new T.Vector3(), side=new T.Vector3(), below=new T.Vector3(), knob=new T.Vector3(), elbowed=new T.Vector3()
const along=new T.Vector3(0,1,0), over=new T.Quaternion()
