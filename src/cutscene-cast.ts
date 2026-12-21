import * as T from 'three'
import { castMaterial, Contacts, type P } from './cast-kit'
import { blocking, castGestures, perform, type Act, type Blocking, type Gesture, type Mark, type Move } from './cast-acts'
import { CastFigure, type Pose, type Seat } from './cast-figure'
import { looks, type CastId, type Dress } from './cast-people'
import type { Side } from './cast-body'
import { cabinFor } from './vehicle-finish'

// Everybody who can stand, walk and act beside the two heroes. A scene asks
// for the people it needs, says where they are and what they do, and poses
// them all for one second at a time.
//
//   const cast=new Company(['arelia','logi'],ctx.ground)
//   ctx.root.add(cast.root)              // before prepareField, so it is warm
//   cast.play('logi',t,[{do:'wave',t:1.2,dur:1.4}],{blocking:path})
//
// One draw a person, one draw for everybody's contact shadow.
export { blocking, castGestures, perform, type Act, type Blocking, type Gesture, type Mark, type Move } from './cast-acts'
export { CastFigure, type Pose, type Seat } from './cast-figure'
export type { CastId, Dress } from './cast-people'

type Ground=(x:number,z:number)=>number
export interface Hire {id:CastId, dress?:Dress, hat?:number, legs?:boolean}
export interface Direction {
  blocking?:Blocking
  seat?:Seat
  /** The voice that is playing for this person now, 0 to 1. */
  voice?:number
  /** A last word on the pose before it is taken, such as a tap's nod. */
  tweak?:(pose:Pose)=>void
}

export class Company {
  readonly root=new T.Group()
  readonly material=castMaterial()
  private readonly people=new Map<CastId,{figure:CastFigure,slot:number,home:Blocking}>()
  private readonly contacts:Contacts
  constructor(ids:readonly (CastId|Hire)[],private readonly ground:Ground) {
    this.root.name='Cast'
    this.contacts=new Contacts(ids.length)
    this.root.add(this.contacts.mesh)
    ids.forEach((one,slot)=>{
      const hire=typeof one==='string'?{id:one}:one, figure=new CastFigure(hire.id,this.material,hire)
      this.people.set(hire.id,{figure,slot,home:blocking({x:0,z:0,yaw:0},[],figure)})
      this.root.add(figure.root)
      this.exit(hire.id)
    })
  }
  get ids() { return [...this.people.keys()] }
  figure(id:CastId) {
    const one=this.people.get(id)
    if(!one)throw new Error(id+' is not in this company')
    return one.figure
  }
  /** A person's path through the scene: where they start, then every walk and turn. */
  path(id:CastId,start:Mark,moves:readonly Move[]=[]) { return blocking(start,moves,this.figure(id)) }
  /** Puts somebody in the picture for second t. */
  play(id:CastId,t:number,acts:readonly Act[]=[],{blocking:path,seat,voice,tweak}:Direction={}) {
    const one=this.people.get(id)
    if(!one)throw new Error(id+' is not in this company')
    const {figure,slot,home}=one, pose=perform(figure,acts,t,{blocking:path??home,seat,voice})
    tweak?.(pose)
    figure.root.visible=true
    figure.pose(pose,this.ground)
    const wide=figure.look.build.girth??1
    if(seat)this.contacts.hide(slot)
    else this.contacts.place(slot,pose.x,pose.z,pose.yaw,.52*wide*(1-pose.rise),.42*(1-pose.rise),this.ground)
    return pose
  }
  exit(id:CastId) {
    const one=this.people.get(id)
    if(!one)return
    one.figure.root.visible=false
    this.contacts.hide(one.slot)
  }
  /** Everybody leaves who is not named. */
  only(ids:readonly CastId[]) { for(const id of this.people.keys())if(!ids.includes(id))this.exit(id) }
}

// ---------- on and in things ----------
/** Where people sit when they are not standing. Heights are above the ground they sit over. */
export const seats={
  bale:{height:.58,reach:.4,drop:.57},
  chair:{height:.46,reach:.36,drop:.46},
  /** Astride a quad or a snowmobile, hands on the bars. */
  quad:{height:.8,reach:.16,drop:.46,wide:.33},
  /** At a wheel, the cushion at the figure's own zero. */
  wheel:{height:0,reach:.46,drop:.36},
  /** In the hot pot on the bottom. Take height down by a quarter of a metre and only the eyes are left above the water. */
  pot:{height:.16,reach:.62,drop:.16},
  /** Flat on the snow with both legs out in front. */
  snow:{height:.03,reach:.86,drop:.03,wide:.2},
} as const satisfies Record<string,Seat>

/** Both hands on a wheel or a handlebar: half its width, its height and its distance ahead, in metres from the cushion's ground. */
export const steering=({x,z,yaw}:Mark,half:number,height:number,ahead:number,level=0):Act=>{
  const c=Math.cos(yaw), s=Math.sin(yaw), hand=(k:number):P=>[x+k*c+ahead*s,level+height,z-k*s+ahead*c]
  return {do:'hold',t:-10,at:{L:hand(half),R:hand(-half)}}
}

const bounds=new T.Box3(), middle=new T.Vector3()
/** Takes the helmeted driver out of a tractor and puts one of the cast on the seat, with a wheel to hold. */
export function seatInCab(model:T.Object3D,id:CastId,material:T.Material) {
  const stock=model.getObjectByName('Driver and steering wheel')
  if(!stock?.parent)throw new Error('this machine has no driver to relieve')
  const mesh=stock as T.Mesh, root=new T.Group(), figure=new CastFigure(id,material,{legs:false})
  mesh.geometry.computeBoundingBox()
  bounds.copy(mesh.geometry.boundingBox!)
  bounds.getCenter(middle)
  // Eyes where the old driver's were; machines look toward -z.
  const eyes=bounds.max.y-.2, seat=eyes-figure.height*.87+figure.hip-.07
  root.name=figure.name+' · at the wheel'
  root.position.copy(stock.position).add(new T.Vector3(middle.x,seat,bounds.max.z-.3))
  const wheel=new T.Mesh(new T.TorusGeometry(.19,.018,6,20),new T.MeshLambertMaterial({color:0x161922}))
  wheel.name='Steering wheel'
  const ahead=root.position.z-stock.position.z-bounds.min.z-.2, high=.34
  wheel.position.set(0,high,-ahead)
  wheel.rotation.x=-.5
  root.add(figure.root,wheel)
  stock.parent.add(root)
  stock.visible=false
  const mark={x:0,z:0,yaw:Math.PI}, home=blocking(mark,[],figure), hold=steering(mark,.17,high,ahead)
  return {figure,root,play(t:number,acts:readonly Act[]=[],steer=0) {
    wheel.rotation.z=steer
    figure.pose(perform(figure,[hold,...acts],t,{blocking:home,seat:seats.wheel}))
  }}
}

/**
 * A car's helmeted driver is painted in its glass and a tractor's is a mesh.
 * Whenever one of the cast leans out of a machine or stands beside it, take
 * that driver away, or there are two of them. away: 0 puts the driver back.
 */
export function emptySeat(model:T.Object3D,away=1) {
  model.traverse(part=>{
    const cabin=cabinFor.get(part as T.Group)
    if(cabin)(cabin.away??={value:0}).value=away
    if(part.name==='Driver and steering wheel')part.visible=away<.5
  })
}

export interface Window {/** The driver's side door: metres to the left of the middle, the sill above the road, ahead of the middle. */ side:number, sill:number, ahead:number}
/** Car glass is painted, so a driver who is to be seen leans out of the window, one hand on the door. */
export function leanOut(model:T.Object3D,id:CastId,material:T.Material,{side,sill,ahead}:Window) {
  const figure=new CastFigure(id,material,{legs:false}), root=new T.Group()
  root.name=figure.name+' · at the window'
  // The hips stay on the seat side of the door. Only what bends over the sill is outside.
  const inset=.25*(figure.look.build.girth??1), seat=sill-.17
  root.position.set(-side+inset,0,-ahead)
  root.add(figure.root)
  model.add(root)
  const mark={x:0,z:0,yaw:Math.PI}, home=blocking(mark,[],figure)
  let gone=-1
  return {figure,root,play(t:number,acts:readonly Act[]=[],out=1) {
    root.visible=out>.01
    const away=Math.min(1,out*2)
    if(away!==gone)emptySeat(model,gone=away)
    // The left arm is the one outside the car: on the sill, or waving.
    const pose=perform(figure,[{do:'hold',t:-10,amount:.95*out,at:{L:[-inset-.05,sill+.03,-.16]}},...acts],t,{blocking:home,seat:{height:seat,reach:.3,drop:.3}})
    pose.tilt+=1.05*out
    pose.shift-=.12*(1-out)
    pose.look.roll-=.95*out
    figure.pose(pose)
  }}
}

// ---------- scenes as data ----------
/** Which of the cast a scene's actor is: nobody for the heroes, Kolla and the machines. The first plan called Eyrún mamma. */
export const castOf=(actor:string):CastId|undefined=>actor==='mamma'?'eyrun':actor in looks?actor as CastId:undefined
/** The shape of an act in a cutscene's data, whatever else that data holds. */
export interface SceneAct {who:string, at:string, t:number, dur?:number, do:string, toward?:string}
const gestures:Partial<Record<string,readonly Gesture[]>>={
  glance:['look'],lookUp:['look'],turnTo:['look'],reach:['raise'],arm:['raise'],bounce:['cheer'],crouchBehind:['crouchBehind','hold'],
}
const known=(name:string):readonly Gesture[]=>gestures[name]??((castGestures as readonly string[]).includes(name)?[name as Gesture]:[])
const brief:Partial<Record<string,number>>={glance:.9,nod:.8,wave:1.4,point:1.4,lookUp:1.4,laugh:1.4,gasp:.9,shrug:1.1,thumb:1.2,beckon:1.4,shake:1,me:1.3,watch:1.2,slap:.9,tip:1.1,shades:1,visor:1.6,wipe:1.1,toast:1.4,palm:1,slide:2.2}
/**
 * One person's part in a scene, read from its acts. Standing at a new mark is a
 * walk there; turnTo turns on the spot; arm holds until drop. place finds a
 * mark, aim finds the point somebody looks at.
 */
export function partOf(who:string,acts:readonly SceneAct[],figure:CastFigure,place:(mark:string)=>Mark,aim:(target:string,t:number)=>P) {
  const own=acts.filter(a=>a.who===who).sort((a,b)=>a.t-b.t)
  if(!own.length)return undefined
  const start=place(own[0].at), moves:Move[]=[], out:Act[]=[]
  let at=own[0].at, here=start
  own.forEach((a,i)=>{
    if(a.at!==at) {
      at=a.at
      const next=place(at)
      moves.push({t:a.t,to:[next.x,next.z],face:next.yaw})
      here=next
    }
    const toward=a.toward===undefined?undefined:aim(a.toward,a.t)
    if(a.do==='turnTo'&&toward) {
      const yaw=Math.atan2(toward[0]-here.x,toward[2]-here.z)
      moves.push({t:a.t,face:yaw})
      here={...here,yaw}
    }
    const until=a.do==='arm'?own.slice(i+1).find(b=>b.do==='drop')?.t:undefined
    const dur=until!==undefined?until-a.t:a.dur??brief[a.do]
    for(const gesture of known(a.do))out.push({do:gesture,t:a.t,dur,toward:a.do==='lookUp'?[here.x+Math.sin(here.yaw)*3,9,here.z+Math.cos(here.yaw)*3]:toward,
      ...(gesture==='hold'&&toward?{at:shoulders(toward,here.yaw)}:{})})
  })
  return {acts:out,blocking:blocking(start,moves,figure)}
}

/** Hands laid on a smaller person's shoulders, for somebody hiding behind him. at is between the shoulders. */
export function shoulders([x,y,z]:P,yaw:number,half=.13):Record<Side,P> {
  const c=Math.cos(yaw)*half, s=Math.sin(yaw)*half
  return {L:[x+c,y,z-s],R:[x-c,y,z+s]}
}
/** Where to stand to hide behind somebody, and the hands that go with it. */
export function behind({x,z,yaw}:Mark,height=.86,gap=.4) {
  return {mark:{x:x-gap*Math.sin(yaw),z:z-gap*Math.cos(yaw),yaw},hands:shoulders([x,height,z],yaw)}
}
