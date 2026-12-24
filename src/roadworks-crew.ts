import * as T from 'three'
import { crewHead } from './story-crew'
import { Parts, pivot } from './story-machinery-parts'
import { complexion } from './story-faces'
import type { Figure } from './story-figure'
import type { Cab } from './roadworks-machines-parts'
import { castMaterial } from './cast-kit'
import { blocking, CastFigure, perform } from './cutscene-cast'

// Aron Máni and Jói afi ride in the cab of whichever machine is working:
// one rig, moved from cab to cab. Hard hats and hi-vis vests. The driver
// chosen on the map sits at the controls. Gummi and Mummi stand on the
// left verge beside the park, facing the work. Nobody stands in the road.
export type Hero='aron'|'joi'
export const crewHeights={aron:1.18,joi:1.75,gummi:1.8,mummi:1.78} as const
const vest=0xd4f02a, stripe=0xe6ecef, trousers=0x2c3b57, boots=0x2a2521, hat=0xffc21a
const sides=[-1,1]
const material=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.62})

function hardHat(colour:number,beard?:number) {
  return (f:Figure)=>{
    f.oval(colour,0,26.5,-.5,16,9.5,15.6)
    f.oval(colour,0,23.4,1.6,18.2,1.4,17.8)
    f.oval(colour,0,32.6,-.5,3.2,2.6,11)
    if(beard!==undefined) {
      f.oval(beard,0,1.8,8.6,9.5,6.4,5.6)
      f.oval(beard,0,5.3,11.9,5.4,1.6,2)
    }
  }
}

// A body in metres for a 1.75 m adult, facing -z, the seat surface at y 0.
function seatedBody(p:Parts,child:boolean,skin:number) {
  for(const s of sides) {
    p.bar(trousers,.07,[s*.1,.07,.02],[s*.11,.09,-.36],10,.06)
    p.bar(trousers,.058,[s*.11,.09,-.36],[s*.11,-.33,-.42],10,.05)
    p.box(boots,[.11,.08,.22],[s*.11,-.37,-.48],.03)
  }
  p.oval(trousers,[.2,.11,.17],[0,.08,.02])
  p.oval(vest,[.2,.27,.14],[0,.35,.05])
  for(const y of [.26,.4])p.box(stripe,[.405,.032,.29],[0,y,.05])
  p.bar(vest,.065,[-.2,.55,.06],[.2,.55,.06],10)
  for(const s of sides) {
    p.bar(vest,.055,[s*.2,.54,.06],[s*.25,.36,-.06],10,.05)
    p.bar(child?vest:0x3b4f6b,.045,[s*.25,.36,-.06],[s*.17,.36,-.3],10,.04)
    p.oval(skin,[.045,.05,.055],[s*.16,.36,-.33])
  }
  p.bar(skin,.07,[0,.58,.05],[0,.7,.05])
}
export type Seated={root:T.Group,neck:T.Group,hero:Hero}
function seated(hero:Hero):Seated {
  const child=hero==='aron'
  const root=new T.Group()
  root.name=child?'Aron Máni':'Jói afi'
  const m=material()
  const p=new Parts()
  seatedBody(p,child,complexion(child))
  const body=pivot(root,'Body')
  p.finish(body,'Hi-vis and hard hat',m)
  // Body in metres for 1.75 m; Aron is scaled to his own height.
  const k=crewHeights[hero]/crewHeights.joi
  body.scale.setScalar(k)
  const neck=pivot(root,'Head',0,.64*k,.05*k)
  // Story faces look along +Z. The wheel, the seated hands and the windscreen
  // are at -Z, and the neck turns relative to that forward direction.
  const head=new T.Mesh(crewHead(m,child,hardHat(hat),'hardHat'),m)
  head.rotation.y=Math.PI
  neck.add(head)
  neck.scale.setScalar(child?.0088:.0118)
  return {root,neck,hero}
}

// Both heroes on one rig, re-parented to the current machine's cab.
export class CabCrew {
  readonly root=new T.Group()
  readonly aron=seated('aron')
  readonly joi=seated('joi')
  private cab?:Cab
  private look=0
  constructor(private readonly driver:()=>Hero) {
    this.root.name='Road crew · Aron Máni and Jói afi'
    this.root.add(this.aron.root,this.joi.root)
  }
  // The seat sits a little behind the cab centre; the driver on the left.
  board(cab:Cab) {
    if(this.cab===cab)return
    this.cab=cab
    cab.parent.add(this.root)
    this.root.position.set(cab.x,cab.base+.42,cab.z+cab.length*.12)
    const room=Math.min(.24,cab.width*.27)
    const driver=this.driver()
    const left=driver==='aron'?this.aron:this.joi, right=driver==='aron'?this.joi:this.aron
    left.root.position.set(-room,0,0)
    right.root.position.set(room,right.hero==='aron'?.05:0,.04)
    // Aron sits on a booster so his eyes clear the dash.
    this.aron.root.position.y=.12
  }
  get seat(){return this.cab}
  // yaw: where the tool is, from the cab's forward, in radians.
  update(dt:number,yaw:number) {
    const want=T.MathUtils.clamp(yaw,-1.1,1.1)
    this.look+=(want-this.look)*Math.min(1,dt*3)
    this.aron.neck.rotation.y=this.look
    this.joi.neck.rotation.y=this.look*.85
    // Aron bounces a little on his booster.
  }
}

// One of them alone, for whoever drives the dumper.
export class SoloCrew {
  private readonly who:Seated
  private look=0
  constructor(readonly hero:Hero) {this.who=seated(hero)}
  board(cab:Cab) {
    cab.parent.add(this.who.root)
    this.who.root.position.set(cab.x-Math.min(.24,cab.width*.27),cab.base+.42+(this.hero==='aron'?.12:0),cab.z+cab.length*.12)
  }
  show(on:boolean) {this.who.root.visible=on}
  update(dt:number,yaw:number,nod=0) {
    this.look+=(T.MathUtils.clamp(yaw,-1.6,1.6)-this.look)*Math.min(1,dt*3)
    this.who.neck.rotation.y=this.look
    this.who.neck.rotation.x=nod
  }
}

// Gummi and Mummi from the story's cast, in the site's vests and hard hats.
// The one on the radio talks with his hands and points at the machine; the
// other watches the work. When the road is open Gummi lifts a hand.
export type Foreman={root:T.Group,update:(dt:number,speaking:number,wave?:number)=>void}
export function foreman(who:'gummi'|'mummi'):Foreman {
  const root=new T.Group()
  const figure=new CastFigure(who==='gummi'?'gummi':'brodir',castMaterial(),{dress:'work',hat:who==='gummi'?0xffffff:0xff7a1a})
  root.name=figure.name
  root.add(figure.root)
  // The machines and their crews look toward -z.
  const stand=blocking({x:0,z:0,yaw:Math.PI},[],figure)
  let time=who==='gummi'?0:2.6, said=0, lifts=0
  const draw=()=>{
    const beat=Math.floor(time/5.2)*5.2
    figure.pose(perform(figure,[{do:'talk',t:-1,amount:said},{do:'look',t:-1,toward:[-.6,1.5,-6]},
      {do:'point',t:beat+.6,dur:1.7,toward:[-1.6,.9,-6],amount:said},{do:'wave',t:-1,amount:lifts},{do:'nod',t:beat+2.2,dur:.9,amount:1-said}],time,{blocking:stand}))
  }
  draw()
  return {root,update(dt:number,speaking:number,wave=0){
    time+=dt
    said+=(speaking-said)*Math.min(1,dt*6)
    lifts+=(wave-lifts)*Math.min(1,dt*3)
    draw()
  }}
}
