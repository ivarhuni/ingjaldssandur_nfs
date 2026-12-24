import * as T from 'three'
import { dice, empty, Make, mix, paints, type Stuff, type V } from '../../sub-make'

// What lies in the three presents. Real toys of wood, tin and wool, about
// thirty centimetres long. They do nothing by themselves: a wheel turns when
// somebody pushes the tractor, the sheep rocks when somebody touches it.
// They look along +z.

export type ToyId='tractor'|'sheep'|'boat'
export interface Toy {
  readonly root:T.Group
  /** What a hand did to it: metres it was pushed, or how far it leans. */
  move(k:number):void
}
const red={tint:paints.red,finish:'enamel'} as const, steel={tint:paints.steel,finish:'steel'} as const, wood={tint:0xd8a565,finish:'wood'} as const, brass={tint:paints.brass,finish:'brass'} as const

function tractor(of:Stuff):Toy {
  const root=empty('Toy tractor'), body=empty('Body',root), wheels:T.Group[]=[]
  const m=new Make(of)
  m.box([.105,.075,.15],[0,.125,.075],red,.02).box([.095,.05,.02],[0,.12,.155],{tint:0xd8dde0,finish:'steel'},.006).box([.13,.05,.13],[0,.105,-.065],red,.018)
  for(let i=0;i<4;i++)m.box([.078,.005,.006],[0,.102+i*.012,.166],{tint:paints.ink,finish:'rubber'},.001)
  for(const s of [-1,1]) {
    m.ball(.013,[s*.036,.150,.156],{tint:0xfff0b8,finish:'glow'},10)
    // Guards over the wheels, and the steel frame that holds the roof.
    m.sheet(12,3,(u,v)=>{const a=mix(-.35,2.3,u);return [s*(.066+.058*v),.082+Math.sin(a)*.094,-.075+Math.cos(a)*.094]},red,s<0);m.sheet(12,3,(u,v)=>{const a=mix(-.35,2.3,u);return [s*(.066+.058*v),.080+Math.sin(a)*.092,-.075+Math.cos(a)*.092]},red,s>0)
    for(const z of [-.125,.012])m.bar(.0055,[s*.058,.13,z],[s*.055,.290,z*.9],steel)
  }
  m.box([.155,.016,.18],[0,.298,-.052],red,.008).bar(.0075,[.030,.16,.10],[.030,.235,.10],{tint:0x33383d,finish:'iron'}).box([.06,.014,.05],[0,.142,-.085],{tint:paints.ink,finish:'rubber'},.005).box([.06,.05,.012],[0,.170,-.112],{tint:paints.ink,finish:'rubber'},.005)
  m.bar(.004,[0,.15,-.01],[0,.182,-.03],steel).ring(.024,.0045,[0,.184,-.031],{tint:paints.ink,finish:'rubber',turn:[-.95,0,0]},20)
  m.done('Toy tractor body',body)
  for(const [x,y,z,r,w] of [[-.092,.072,-.075,.072,.042],[.092,.072,-.075,.072,.042],[-.070,.042,.112,.042,.028],[.070,.042,.112,.042,.028]] as const) {
    const g=empty('Wheel',root,x,y,z), k=new Make(of), s=Math.sign(x);k.add(new T.CylinderGeometry(r,r,w,26).rotateZ(Math.PI/2),{tint:0x22272c,finish:'rubber'})
    for(let i=0;i<14;i++) {const a=i/14*Math.PI*2;k.box([w*.96,.008,.010],[0,Math.sin(a)*r,Math.cos(a)*r],{tint:0x22272c,finish:'rubber',turn:[-a,0,0]},.002)}
    k.add(new T.CylinderGeometry(r*.58,r*.58,w*1.06,20).rotateZ(Math.PI/2),{tint:0xe8edf0,finish:'enamel'}).ball(r*.2,[s*w*.5,0,0],red,10)
    k.done('Toy wheel',g);wheels.push(g)
  }
  return {root,move(k) {wheels.forEach((w,i)=>{w.rotation.x=k/(i<2?.072:.042)})}}
}
function sheep(of:Stuff):Toy {
  const root=empty('Rocking sheep'), body=empty('Body',root), m=new Make(of), roll=dice(4)
  const wool={tint:0xfaf3e4,finish:'cloth'} as const, dark={tint:0x2a2420,finish:{rough:.6,metal:0}} as const
  for(const s of [-1,1]) {
    m.pipe(.0085,Array.from({length:11},(_,i)=>{const u=i/10*2-1;return [s*.062,.012+.050*u*u,u*.165] as V}),red,false,8)
    for(const z of [-.062,.062])m.bar(.0085,[s*.058,.030,z*1.15],[s*.040,.125,z],dark,.011)
  }
  for(const z of [-.09,0,.09])m.bar(.007,[-.066,.016+.4*z*z*3,z],[.066,.016+.4*z*z*3,z],wood)
  m.ball([.066,.062,.105],[0,.165,0],wool)
  for(let i=0;i<120;i++) {const y=1-2*(i+.5)/120, a=i*2.39996, r=Math.sqrt(1-y*y);m.ball(.018+.008*roll(),[Math.cos(a)*r*.068,.165+y*.064,Math.sin(a)*r*.108],wool,8)}
  m.ball([.028,.034,.040],[0,.215,.128],dark,16).ball([.022,.020,.024],[0,.203,.158],{tint:0x3a322c,finish:{rough:.55,metal:0}},12)
  for(let i=0;i<9;i++)m.ball(.014,[(roll()-.5)*.04,.246+roll()*.010,.110+roll()*.028],wool,8)
  for(const s of [-1,1]) {m.ball([.022,.008,.011],[s*.040,.226,.116],{...dark,turn:[0,0,-s*.5]},10).ball(.0085,[s*.0165,.222,.158],{tint:0xffffff,finish:'enamel'},10).ball(.0045,[s*.0175,.222,.1655],{tint:0x080808,finish:'enamel'},8);m.pipe(.005,[[s*.018,.240,.118],[s*.044,.262,.104],[s*.058,.244,.118],[s*.050,.226,.134]],{tint:0xd8b070,finish:'wood'},false,8)}
  // A red saddle to sit on, with brass nails, and a bell.
  m.sheet(12,5,(u,v)=>{const a=mix(-1.25,1.25,u);return [Math.sin(a)*.088,.166+Math.cos(a)*.086,mix(-.045,.045,v)]},red);m.ball(.012,[0,.180,.150],brass,12)
  m.done('Rocking sheep body',body)
  return {root,move(a) {body.rotation.x=a;body.position.y=.12*(1-Math.cos(a));body.position.z=a*.055}}
}
function boat(of:Stuff):Toy {
  const root=empty('Bath submarine'), body=empty('Body',root,0,.10,0), m=new Make(of), yellow={tint:paints.yellow,finish:'enamel'} as const
  m.ball([.078,.072,.125],[0,0,0],yellow,30).add(new T.SphereGeometry(1,30,12,0,Math.PI*2,Math.PI*.60,Math.PI*.4).scale(.0800,.0740,.1268),{...red}).ring(.0785,.0045,[0,-.024,0],{...brass,turn:[Math.PI/2,0,0],size:[1,1.58,1]},40)
  m.ball([.044,.046,.044],[0,.062,.034],{tint:0xbfeef6,finish:{rough:.05,metal:.1,glow:.12}},24).ring(.045,.006,[0,.056,.034],{...brass,turn:[Math.PI/2,0,0]},30)
  for(const s of [-1,1]) {m.ball([.004,.017,.017],[s*.0755,.012,-.012],{tint:0xffd98a,finish:'glow'},12).ring(.0175,.004,[s*.0755,.012,-.012],{...brass,turn:[0,Math.PI/2,0]},20).ball(.017,[s*.040,.004,.108],{tint:0xfff0c0,finish:'glow'},14).ring(.0185,.004,[s*.040,.004,.112],brass,20);m.plate([[0,0],[s*.05,-.012],[s*.046,-.034],[0,-.034]],.008,{...red,at:[s*.070,-.012,-.018],turn:[Math.PI/2,0,0]},.003)}
  m.plate([[0,.012],[-.052,.052],[-.046,0],[-.052,-.052],[0,-.012]],.008,{...red,at:[0,0,-.118],turn:[0,-Math.PI/2,0]},.003).bar(.006,[.020,.062,-.03],[.020,.115,-.03],brass).bar(.006,[.020,.115,-.032],[.020,.115,-.006],brass)
  m.pipe(.0055,Array.from({length:9},(_,i)=>{const u=i/4-1;return [u*.034,-.022-.012*(1-u*u),.1185-.012*u*u] as V}),{tint:0x3a0a0e,finish:'rubber'},false,7)
  m.done('Bath submarine body',body)
  const prop=empty('Propeller',body,0,0,-.128), k=new Make(of);for(let i=0;i<3;i++) {const a=i*Math.PI*2/3;k.ball([.030,.009,.004],[Math.cos(a)*.022,Math.sin(a)*.022,0],{...brass,turn:[0,.5,a]},10)}k.done('Toy propeller',prop)
  return {root,move(a) {body.rotation.x=a}}
}
export function makeToy(id:ToyId,of:Stuff):Toy {return {tractor,sheep,boat}[id](of)}
