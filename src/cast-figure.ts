import * as T from 'three'
import { limb, type P, type SkinRig } from './cast-kit'
import { Body, mixed, sides, signOf, type CastJoint, type Side } from './cast-body'
import { bathing, looks, workWear, type CastId, type Dress, type Look } from './cast-people'

// The poser. A pose is a plain description of one instant, so a cutscene can
// seek, pause and skip. Hands and feet are placed and the limbs follow.

/** Where a foot stands: in the same space as the figure, lift in metres, pitch in radians with the toe down. */
export interface Foot {x:number, z:number, yaw:number, lift:number, pitch:number}
export interface Arm {
  /** The wrist from the shoulder, in arm lengths: out from the body, up, forward. */
  hand:T.Vector3
  /** Which way the elbow points, in the same frame. */
  elbow:T.Vector3
  /** Fingers 0 open to 1 shut. index is the pointing finger's own. */
  curl:number
  index:number
  /** The thumb, 0 along the hand to 1 stuck straight out. */
  thumb?:number
  /** Wrist, in radians: toward the palm, about the forearm, toward the thumb. */
  wrist:readonly [number,number,number]
  /** A point in the parent's space the hand is laid on, and how firmly. */
  hold?:{at:P, weight:number}
}
/** Metres: the cushion above the figure's own ground, the feet ahead of the hips and below the cushion, and half the width between them. */
export interface Seat {height:number, reach:number, drop:number, wide?:number}
export interface Pose {
  x:number, z:number, yaw:number
  /** Metres above the ground, for a hop. */
  rise:number
  /** Pelvis: metres down, metres to the figure's left. */
  drop:number, shift:number
  /** Radians: forward, to the left, round to the left. */
  lean:number, tilt:number, twist:number
  shrug:number
  look:{yaw:number,pitch:number,roll:number}
  gaze:{x:number,y:number}
  blink:number
  brow:{rise:number,tilt:number}
  mouth:'rest'|'smile'|'open'
  /** How far a talking mouth is open, 0 to 1. */
  voice:number
  sway:number
  /** A motorcyclist's visor, 0 shut to 1 up. */
  visor:number
  /** Glasses that slide: 0 on the bridge of the nose to 1 at its tip. */
  slide:number
  feet:readonly [Foot,Foot]
  arms:Record<Side,Arm>
  /** Sitting: the height of the seat in metres, and the feet stay where the machine has room for them. */
  seat?:Seat
}

const arm=():Arm=>({hand:new T.Vector3(.17,-.96,.07),elbow:new T.Vector3(.25,-.1,-1),curl:.35,index:.3,wrist:[0,0,0]})
const foot=():Foot=>({x:0,z:0,yaw:0,lift:0,pitch:0})
export const neutral=():Pose=>({x:0,z:0,yaw:0,rise:0,drop:0,shift:0,lean:0,tilt:0,twist:0,shrug:0,look:{yaw:0,pitch:0,roll:0},
  gaze:{x:0,y:0},blink:0,brow:{rise:0,tilt:0},mouth:'rest',voice:0,sway:0,visor:0,slide:0,feet:[foot(),foot()],arms:{L:arm(),R:arm()}})

const {clamp}=T.MathUtils
const euler=new T.Euler(), hidden=new T.Vector3(1e-4,1e-4,1e-4), shown=new T.Vector3(1,1,1), size=new T.Vector3()
const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), pole=new T.Vector3(), knee=new T.Vector3()
const q=new T.Quaternion(), q2=new T.Quaternion(), upperTurn=new T.Quaternion(), lowerTurn=new T.Quaternion()
const turned=(out:T.Quaternion,x:number,y:number,z:number)=>out.setFromEuler(euler.set(x,y,z,'YXZ'))
const flat=(_x:number,_z:number)=>0

export class CastFigure {
  readonly root:T.Group
  readonly mesh:T.SkinnedMesh
  readonly name:string
  readonly look:Look
  /** Metres. */
  readonly height:number
  readonly hip:number
  readonly stance:number
  readonly reach:number
  readonly shoulder:number
  readonly triangles:number
  private readonly rig:SkinRig<CastJoint>
  private readonly thigh:number
  private readonly shin:number
  private readonly upper:number
  private readonly fore:number
  private readonly hasLegs:boolean
  private readonly turns={pelvis:new T.Quaternion(),waist:new T.Quaternion(),chest:new T.Quaternion(),neck:new T.Quaternion(),head:new T.Quaternion()}
  private readonly spots={pelvis:new T.Vector3(),waist:new T.Vector3(),chest:new T.Vector3(),neck:new T.Vector3(),head:new T.Vector3()}

  /** Somebody of the valley by name, or somebody new with a look of their own (src/rescue-crew.ts). */
  constructor(readonly id:CastId|Look,material:T.Material,private readonly options:{legs?:boolean,dress?:Dress,hat?:number}={}) {
    const look=this.look=typeof id==='string'?looks[id]:id, work=options.dress==='work', body=this.body()
    body.neck(look.skin,(look.build.limb??1)>1.15?1.4:1)
    if(options.dress==='bath')bathing(body,look)
    else look.clothes(body)
    body.hands(look.skin.base,mixed(look.skin.base,look.skin.mid,.3))
    body.inHead(()=>{
      look.head(body)
      if(!work)look.hat?.(body)
    })
    if(work)workWear(body,options.hat??0xffc21a)
    this.triangles=body.triangles
    this.hasLegs=body.spec.legs!==false
    const rig=this.rig=body.build(look.name,material,body.joints3())
    this.root=rig.root
    this.mesh=rig.mesh
    this.name=look.name
    this.height=look.build.height/100
    const r=rig.rest
    this.hip=r.thighL.y
    this.stance=body.hipX/100
    this.thigh=r.thighL.y-r.shinL.y
    this.shin=r.shinL.y-r.footL.y
    this.upper=r.upperL.y-r.foreL.y
    this.fore=r.foreL.y-r.handL.y
    this.reach=this.upper+this.fore
    this.shoulder=r.upperL.y
    // Stand still and planted until somebody directs the figure.
    const still=neutral()
    this.plant(still)
    this.pose(still)
  }
  /** A body of this build with nothing on it yet. */
  private body() {
    const body=new Body({...this.look.build,legs:this.options.legs??this.look.build.legs},this.look.jaw)
    body.socks=this.options.dress==='socks'
    return body
  }
  /** Something more on the same joints, drawn like the rest of the body and shown by itself: one more draw. */
  layer(name:string,material:T.Material,draw:(body:Body)=>void) {
    const body=this.body()
    draw(body)
    return this.rig.layer(name,body.geometry(),material)
  }
  /** Both feet under the hips, where the pose stands. */
  plant(pose:Pose) {
    const cos=Math.cos(pose.yaw), sin=Math.sin(pose.yaw)
    sides.forEach((side,i)=>{
      const s=signOf(side), out=s*this.stance*1.02
      Object.assign(pose.feet[i],{x:pose.x+out*cos,z:pose.z-out*sin,yaw:pose.yaw+s*.14,lift:0,pitch:0})
    })
  }
  /** A joint to hang a prop on: handL and handR carry things, chest carries a guitar. */
  joint(name:CastJoint) { return this.rig.bones[name] }

  pose(p:Pose,ground:(x:number,z:number)=>number=flat) {
    const {rig,turns,spots}=this, rest=rig.rest
    const level=ground(p.x,p.z)
    this.root.position.set(p.x,level+p.rise,p.z)
    this.root.rotation.set(0,p.yaw,0)
    const cos=Math.cos(p.yaw), sin=Math.sin(p.yaw)
    // Feet first. The hips sit as low as the farther foot needs them to.
    const ankles=sides.map((side,i)=>{
      const f=p.feet[i], dx=f.x-p.x, dz=f.z-p.z, s=signOf(side)
      if(p.seat)return new T.Vector3(s*(p.seat.wide??this.stance*1.25),p.seat.height-p.seat.drop+rest.footL.y,p.seat.reach)
      const heel=Math.max(0,f.pitch)*.13
      return new T.Vector3(dx*cos-dz*sin,ground(f.x,f.z)-level+rest.footL.y+f.lift+heel,dx*sin+dz*cos)
    })
    let hips=p.seat?p.seat.height+.07:this.hip-p.drop
    const long=(this.thigh+this.shin)*.997
    if(!p.seat)sides.forEach((side,i)=>{
      const s=signOf(side), gap=Math.hypot(ankles[i].x-s*this.stance-p.shift,ankles[i].z)
      hips=Math.min(hips,ankles[i].y+Math.sqrt(Math.max(.01,long*long-gap*gap)))
    })
    spots.pelvis.set(p.shift,hips+rest.pelvis.y-rest.thighL.y,p.seat?.02:0)
    turned(turns.pelvis,p.lean*.3,p.twist*.2,-p.tilt*.3)
    const chain=(joint:'waist'|'chest'|'neck'|'head',from:keyof typeof spots,x:number,y:number,z:number)=>{
      spots[joint].copy(rest[joint]).sub(rest[from]).applyQuaternion(turns[from]).add(spots[from])
      turned(turns[joint],x,y,z).premultiply(turns[from])
    }
    chain('waist','pelvis',p.lean*.35,p.twist*.35,-p.tilt*.35)
    chain('chest','waist',p.lean*.35,p.twist*.45,-p.tilt*.35)
    chain('neck','chest',-p.lean*.3+p.look.pitch*.35,p.look.yaw*.4,-p.look.roll*.4)
    chain('head','neck',-p.lean*.35+p.look.pitch*.65,p.look.yaw*.6,-p.look.roll*.6)
    spots.neck.y+=p.shrug*.012
    for(const joint of ['pelvis','waist','chest','neck','head'] as const)rig.set(joint,spots[joint],turns[joint])
    this.face(p)
    for(const side of sides)this.arm(side,p,level)
    if(this.hasLegs)sides.forEach((side,i)=>this.leg(side,ankles[i],p.seat?p.feet[i].yaw:p.feet[i].yaw-p.yaw,p.feet[i].pitch,!!p.seat))
  }

  private face(p:Pose) {
    const {rig,turns,spots}=this, rest=rig.rest, head=turns.head
    const on=(joint:CastJoint,dx=0,dy=0,dz=0)=>a.copy(rest[joint]).sub(rest.head).add(b.set(dx,dy,dz)).applyQuaternion(head).add(spots.head)
    rig.set('eyes',on('eyes',.011*clamp(p.gaze.x,-1,1),.006*clamp(p.gaze.y,-1,1)),head)
    const lid=clamp((this.look.lid??0)+p.blink*(1-(this.look.lid??0)),0,1)
    rig.set('lids',on('lids'),head,lid<.02?hidden:size.set(1,lid,1))
    for(const side of sides) {
      const s=signOf(side)
      turned(q,0,0,-s*p.brow.tilt).premultiply(head)
      rig.set(('brow'+side) as CastJoint,on(('brow'+side) as CastJoint,0,.011*p.brow.rise),q)
    }
    const open=p.mouth==='open'&&p.voice>.12
    rig.set('rest',on('rest'),head,p.mouth==='rest'||p.mouth==='open'&&!open?shown:hidden)
    rig.set('smile',on('smile'),head,p.mouth==='smile'?shown:hidden)
    rig.set('open',on('open'),head,open?size.set(1-.12*p.voice,.45+.75*p.voice,1):hidden)
    const drop=p.mouth==='open'?p.voice:p.mouth==='smile'?.25:0
    rig.set('jaw',on('jaw',0,-.007*drop,0),head)
    // The ponytail hangs: it follows the head late and swings against it.
    if(this.look.slips) {
      rig.set('sway',on('sway',.002*p.slide,-.019*p.slide,.007*p.slide),turned(q,.1*p.slide,0,.05*p.slide).premultiply(head))
      return
    }
    if(this.look.visor)turned(q,-1.12*p.visor,0,0).premultiply(head)
    else turned(q,-p.look.pitch*.5-p.lean*.4,-p.look.yaw*.35,p.sway).premultiply(head)
    rig.set('sway',on('sway'),q)
  }

  private arm(side:Side,p:Pose,level:number) {
    const {rig,turns,spots}=this, rest=rig.rest, s=signOf(side), pose=p.arms[side]
    const name=<N extends string>(n:N)=>(n+side) as CastJoint
    const from=c.copy(rest[name('upper')]).sub(rest.chest).applyQuaternion(turns.chest).add(spots.chest)
    from.y+=.034*p.shrug
    const to=a.set(s*pose.hand.x,pose.hand.y,pose.hand.z).multiplyScalar(this.reach).applyQuaternion(turns.chest).add(from)
    if(pose.hold&&pose.hold.weight>0) {
      const {at:[x,y,z],weight}=pose.hold, dx=x-p.x, dz=z-p.z, cos=Math.cos(p.yaw), sin=Math.sin(p.yaw)
      to.lerp(b.set(dx*cos-dz*sin,y-level-p.rise,dx*sin+dz*cos),weight)
    }
    pole.set(s*pose.elbow.x,pose.elbow.y,pose.elbow.z).applyQuaternion(turns.chest).normalize()
    limb(from,to,this.upper,this.fore,pole,-1,upperTurn,lowerTurn,knee)
    rig.set(name('upper'),from,upperTurn)
    rig.set(name('fore'),knee,lowerTurn)
    // The hand sits at the end of the forearm, wherever the reach gave out.
    const wrist=b.set(0,-this.fore,0).applyQuaternion(lowerTurn).add(knee)
    const [flex,roll,tilt]=pose.wrist
    const hand=turned(q,tilt,s*roll,-s*flex).premultiply(lowerTurn)
    rig.set(name('hand'),wrist,hand)
    for(const [joint,curl] of [['fingers',pose.curl],['index',pose.index]] as const) {
      const at=a.copy(rest[name(joint)]).sub(rest[name('hand')]).applyQuaternion(hand).add(wrist)
      turned(q2,0,0,-s*1.75*curl).premultiply(hand)
      // One joint stands for two: a shut finger is folded, so it is shorter.
      rig.set(name(joint),at,q2,size.set(1,1-.42*curl*curl,1))
    }
    // The thumb lies over a fist, or stands up from it.
    const out=pose.thumb??0, at=a.copy(rest[name('thumb')]).sub(rest[name('hand')]).applyQuaternion(hand).add(wrist)
    rig.set(name('thumb'),at,turned(q2,-1.03*out+.3*pose.curl*(1-out),0,-s*.7*pose.curl*(1-out)).premultiply(hand),size.set(1+.45*out,1-.06*out,1+.45*out))
  }

  private leg(side:Side,ankle:T.Vector3,yaw:number,pitch:number,seated:boolean) {
    const {rig,turns,spots}=this, rest=rig.rest, s=signOf(side)
    const name=<N extends string>(n:N)=>(n+side) as CastJoint
    const from=c.copy(rest[name('thigh')]).sub(rest.pelvis).applyQuaternion(turns.pelvis).add(spots.pelvis)
    pole.set(Math.sin(yaw)*.6+s*(seated?.28:.1),seated?.8:0,1).normalize()
    limb(from,ankle,this.thigh,this.shin,pole,1,upperTurn,lowerTurn,knee)
    rig.set(name('thigh'),from,upperTurn)
    rig.set(name('shin'),knee,lowerTurn)
    const end=b.set(0,-this.shin,0).applyQuaternion(lowerTurn).add(knee)
    rig.set(name('foot'),end,turned(q,pitch,yaw,0))
  }
}
