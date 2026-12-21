import * as T from 'three'
import { crewHead } from './story-crew'
import { earAt, FEATURES, headBand } from './story-aron-head'
import {Parts,pivot,dark,ivory,rubber,steel,yellow,tau,type Point} from './story-machinery-parts'
import {complexion} from './story-faces'
import {gold,sky} from './story-figure'
import {paintPlateFace,validPlate} from './plates'

export type Pilot='aron'|'joi'
export const sides=[-1,1], blue=0x064b92,scarlet=0xe91d2f,cyan=0x13d5ee,orange=0xff6019
type Spin={axis:'x'|'y'|'z',group:T.Group,rate:number}

// The two familiar story faces make eye contact through the windshield.
// Each head, including headset and mic, is one mesh on a separate neck pivot.
export function aviator(root:T.Group,child:boolean,material:T.Material) {
  const seat=pivot(root,child?'Aron Máni':'Jói')
  const coat=child?blue:scarlet
  const lift=child?.187:0,scale=child?.82:1
  const body=pivot(seat,'Harness',0,lift)
  body.scale.setScalar(scale)
  const p=new Parts()
  p.box(dark,[.51,.645,.172],[0,.279,.154],.072,-.087)
  p.box(rubber,[.51,.098,.49],[0,-.043,-.036],.037)
  // Aron wears his jacket with the knitted yoke: lower, square shoulders under
  // an open neck, a dark collar and slimmer arms than afi's.
  const chest:[Point,Point]=child?[[.224,.272,.165],[0,.25,-.032]]:[[.234,.319,.171],[0,.299,-.032]]
  p.oval(coat,...chest)
  p.bar(complexion(child),child?.066:.087,[0,child?.44:.471,-.028],[0,.695,-.028])
  if(child){
    p.yoke(sky,gold,ink,...chest,.76,1.15)
    p.bar(ink,.096,[0,.462,-.034],[0,.518,-.03],14,.083)
  }
  const drop=child?-.034:0, slim=child?.88:1
  for(const s of sides){
    const shoulder:Point=[s*.183,.473+drop,-.04], elbow:Point=[s*.235,.266,-.177]
    p.bar(coat,.088*slim,shoulder,elbow,11,.072*slim)
    p.bar(coat,.074*slim,elbow,[s*.144,.323,-.407],11,.065*slim)
    if(child){
      // Round shoulder caps, and the yoke running on over the sleeve.
      p.add(coat,new T.SphereGeometry(.079,12,8).translate(...shoulder))
      const along=(t:number):Point=>[0,1,2].map(i=>shoulder[i]+(elbow[i]-shoulder[i])*t) as Point
      p.bar(ink,.0795,along(.08),along(.46),12,.0745)
      p.bar(sky,.0815,along(.11),along(.43),12,.0765)
    }
    p.oval(complexion(child),[.062,.069,.069],[s*.14,.32,-.411])
    p.pipe(dark,.028*slim,[[s*.127,.529+drop,.053],[s*.14,.489+drop,-.137],[s*.044,.164,-.198]])
    p.pipe(child?yellow:ivory,.013,[[s*.167,.513+drop,-.025],[s*.169,.491+drop,-.129],[s*.071,.164,-.182]])
  }
  p.bar(ink,.031,[-.178,.304,-.419],[.178,.304,-.419])
  p.bar(steel,.026,[0,.312,-.419],[0,.089,-.35])
  p.finish(body,'Seat and twin harness',material)
  const neck=pivot(seat,'Pilot head',0,lift+.556*scale,-.028)
  const head=crewHead(material,child,f=>{
    // Aron's cups sit on his own ear line, and his band arches clear of
    // the wave.
    const ear=child?FEATURES.ear.y:11.6, out=child?(earAt(1).x+1.8)/15.7:1, squash=child?.92:1
    for(const sign of sides) {
      f.oval(ink,sign*15.7*out,ear,0,4.3,6.9*squash,6)
      f.oval(child?yellow:ivory,sign*18.05*out,ear,0,3.1,5.2*squash,4.35)
      if(child)f.line(ink,.95,...headBand(sign,4.2))
      else f.line(ink,.95,[sign*16.4,12,0],[sign*15.9,23,-1],[sign*11,30,-1],[0,32,-2])
    }
    // Close the joint where the two halves of his band meet.
    if(child)f.oval(ink,...headBand(1,4.2).at(-1)!,.95,.95,.95)
    // Keep the boom beside the cheek to leave both smiles unobstructed.
    // Aron's narrower face brings the microphone in to his cheek.
    const boom:Point[]=child?[[13.4,8.8,.5],[11.4,5.2,7.2],[8.6,4.3,9.4],[7.6,4.3,9.4]]:[[16,10,1],[13,6,12],[9.5,5,14],[8.5,5,14]]
    f.line(ink,.67,boom[0],boom[1],boom[2])
    f.oval(ink,...boom[3],2.26,1.58,1.37)
  })
  neck.add(new T.Mesh(head,material))
  // Aron's head keeps about the same share of Jói's as in the story.
  neck.scale.setScalar(child?.0088:.0118)
  return {seat,neck}
}

export const ink=0x0c1928
export class Airframe {
  readonly shell=new Parts()
  readonly lights=new Parts()
  readonly glass=new Parts()
  private readonly spin:Spin[]=[]
  private readonly wink:T.Group
  private readonly crew
  private previous=0
  constructor(readonly root:T.Group,y:number,z:number,spacing:number) {
    this.wink=pivot(root,'Navigation beacon')
    const materials=new T.MeshStandardMaterial({vertexColors:true,roughness:.62})
    const bench=pivot(root,'Flight deck',0,y,z)
    this.crew=[aviator(bench,false,materials),aviator(bench,true,materials)]
    this.crew[0].seat.position.x=-spacing
    this.crew[1].seat.position.x=spacing
  }
  beacon(location:Point) {
    const p=new Parts()
    p.oval(0xff4c2c,[.066,.073,.066],location)
    p.finish(this.wink,'Red locator light',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  }
  wheel(x:number,z:number,r:number,width:number,rim:number,spokes=false) {
    const group=pivot(this.root,'Wheel',x,r,z)
    const p=new Parts()
    p.bar(rubber,r-width*.26,[-width*.5,0,0],[width*.5,0,0],25)
    p.add(rubber,new T.TorusGeometry(r-width*.49,width*.49,10,28).rotateY(Math.PI/2))
    for(const s of sides){
      p.bar(rim,r*.49,[s*width*.468,0,0],[s*width*.524,0,0],19)
      p.bar(steel,r*.184,[s*width*.52,0,0],[s*width*.59,0,0],12)
      if(spokes)for(let i=0;i<10;i++)p.add(ivory,new T.BoxGeometry(.019,.54*r,.032)
        .translate(s*width*.538,.29*r,0).rotateX(i*tau/10))
    }
    p.finish(group,'Balloon tyre')
    this.spin.push({group,axis:'x',rate:-1/r})
  }

  rotor(name:string,origin:Point,axis:Spin['axis'],r:number,count:number,tip:number,rate:number) {
    const group=pivot(this.root,name,...origin)
    const g=new Parts()
    // Rotate the blade plane into position before translating the hub.
    const basis=axis==='z'?new T.Matrix4().makeRotationX(Math.PI/2):
      axis==='x'?new T.Matrix4().makeRotationZ(-Math.PI/2):new T.Matrix4()
    const width=r*(r>3?.055:.126)
    for(let i=0;i<count;i++){
      const angle=i*tau/count
      const blade=(start:number,end:number,color:number,w:number)=>{
        const shape=new T.BoxGeometry((end-start)*r,width*.19,width*w)
        shape.rotateX(.126).translate((end+start)*r*.5,0,0).rotateY(angle)
        g.add(color,shape.applyMatrix4(basis))
      }
      blade(0,.19,steel,.62)
      blade(.15,.872,ink,1)
      blade(.872,.903,ivory,1)
      blade(.903,1,tip,1)
    }
    g.oval(steel,[width*.9,width*.9,width*.9],[0,0,0])
    g.finish(group,'Balanced blades')
    this.spin.push({group,axis,rate})
  }

  plate(label:string,[x,y,z]:Point,width:number) {
    this.shell.box(ink,[width+.045,width*.25+.049,.05],[x,y,z-.028],.018)
    if(typeof HTMLCanvasElement==='undefined'||!validPlate(label))return
    const canvas=document.createElement('canvas')
    paintPlateFace(canvas,label,'classic')
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    const sign=new T.Mesh(new T.PlaneGeometry(width,width*.25),new T.MeshBasicMaterial({map,toneMapped:false}))
    sign.name='Flight plate'
    sign.position.set(x,y,z)
    this.root.add(sign)
  }

  flag(x:number,y:number,z:number) {
    for(const s of sides) {
      const p=this.shell
      p.box(blue,[.009,.253,.366],[s*x,y,z])
      for(const [offset,w,c] of [[.008,.059,ivory],[.016,.029,scarlet]]){
        p.box(c,[.009,w,.367],[s*(x+offset),y,z])
        p.box(c,[.009,.253,w],[s*(x+offset),y,z-.061])
      }
    }
  }
  finish(){
    this.shell.finish(this.root,'Enamel airframe',new T.MeshStandardMaterial({vertexColors:true,roughness:.341,metalness:.23}))
    this.lights.finish(this.root,'Position lamps',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
    const glass=new T.MeshStandardMaterial({vertexColors:true,roughness:.23,metalness:.46,
      transparent:true,opacity:.205,depthWrite:false,side:T.FrontSide})
    this.glass.finish(this.root,'Cabin glazing',glass)
  }
  pose(time:number,speed:number,airborne:number,pilot:Pilot){
    const dt=Math.min(.12,Math.max(0,time-this.previous))
    const reset=time<this.previous
    this.previous=time
    for(const {group,axis,rate} of this.spin){
      const drive=group.name==='Wheel'?speed*(1-airborne):
        .39+.49*airborne+.12*Math.min(1,Math.abs(speed)/28)
      group.rotation[axis]=reset?0:(group.rotation[axis]+rate*dt*drive)%tau
    }
    const [adult,junior]=this.crew
    const x=Math.abs(adult.seat.position.x)
    adult.seat.position.x=pilot==='aron'?x:-x
    junior.seat.position.x=-adult.seat.position.x
    for(const who of this.crew) {
      const inCharge=who.seat.position.x<0
      const t=time+(who===junior?1.44:0)
      who.neck.rotation.set(.058*Math.cos(t*1.73),Math.PI+Math.sin(t*1.44)*(inCharge?.093:.29),
        .037*Math.sin(t*1.84),'YXZ')
    }
    this.wink.visible=time%1.62<.14||Math.abs(time%1.62-.297)<.06
  }
}
