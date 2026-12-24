import * as T from 'three'
import { bone, empty, enamel, ink, Make, rust, sun, Wobble, type Shelf, type V } from './kit'
import { slots, type Build, type PartId, type Slot } from './parts'

// The player's car: a frame of planks, and whatever was nailed on it. Nothing
// is stiff: the nose nods, the top sways, the wheels shimmy.

const v3=(a:V)=>new T.Vector3(...a)
/** Where each find sits on the frame. */
export const mounts:Record<Slot,V>={body:[0,.4,-.12],wheels:[0,0,0],nose:[0,.46,-1.02],top:[0,.42,.42]}
/** The four hubs, ahead left, ahead right, behind left, behind right. */
export const hubs:readonly V[]=[[-.56,.3,-.8],[.56,.3,-.8],[-.56,.3,.86],[.56,.3,.86]]

function tub(m:Make,paint:number) {
  // An old bath on lion's feet, a rounded end and a tap end, half full of soap.
  const rim=(a:number):[number,number]=>{const c=Math.cos(a), s=Math.sin(a), k=(Math.abs(c)**3+Math.abs(s)**3)**(-1/3);return [.4*k*s,.78*k*c*(1+.02*Math.sign(c))]}
  const shell=(inner:number,tint:number,sign:1|-1)=>m.sheet(sign>0?'coat':'paint',36,10,(u,v)=>{
    const [x,z]=rim(sign*u*Math.PI*2), t=Math.min(1,v*1.02), w=.62+.38*Math.sin(t*Math.PI/2)**.7
    return [x*(w-inner),t**1.5*.52+inner*.7,z*(w*.98-inner*.6)]
  },tint)
  shell(0,paint,1);shell(.035,enamel,-1)
  m.sheet('paint',10,8,(u,v)=>{const a=u*Math.PI*2, r=v*.6;return [Math.sin(a)*.4*r,.02,Math.cos(a)*.78*r]},enamel)
  m.pipe('paint',.034,Array.from({length:28},(_,i)=>{const [x,z]=rim(i/28*Math.PI*2);return [x*1.015,.525,z*1.01] as V}),enamel,64,true,8)
  for(const x of [-.3,.3])for(const z of [-.5,.5]) {m.ball('metal',[.07,.08,.08],[x,.0,z],0xd8b45a);m.ball('metal',[.05,.035,.08],[x*1.12,-.06,z*1.06],0xd8b45a)}
  for(const x of [-.09,.09]) {m.bar('metal',.018,[x,.52,-.74],[x,.66,-.74],0xd0d6da);m.bar('metal',.014,[x-.045,.66,-.74],[x+.045,.66,-.74],0xd0d6da);m.ball('paint',[.022,.012,.022],[x,.675,-.74],x<0?0xd51c29:0x2f86c9)}
  m.pipe('metal',.02,[[0,.52,-.74],[0,.68,-.72],[0,.69,-.6],[0,.62,-.56]],0xd0d6da)
  // Foam along the feet end, and a yellow friend.
  for(let i=0;i<16;i++)m.ball('paint',[.07+.05*Math.sin(i*3),.05+.02*Math.sin(i*7),.07],[.25*Math.sin(i*2.4),.36,-.36-.2*Math.abs(Math.sin(i*1.7))],0xffffff)
  m.ball('paint',[.075,.055,.095],[.17,.45,-.45],0xffd21c);m.ball('paint',[.045,.045,.045],[.17,.52,-.5],0xffd21c);m.ball('paint',[.022,.01,.03],[.17,.515,-.55],0xff7a1c)
}
function crate(m:Make,paint:number) {
  const w=.42, l=.8, h=.42, light=new T.Color(paint).lerp(new T.Color(0xffffff),.12).getHex()
  m.box('paint',[2*w,.05,2*l],[0,.03,0],light,[0,0,0],.02)
  for(const s of [-1,1]) {
    m.box('coat',[.05,h,2*l],[s*w,h/2,0],light,[0,0,-s*.05],.02);m.box('paint',[2*w+.04,h,.05],[0,h/2,s*l],light,[s*.05,0,0],.02)
    m.box('paint',[.09,.06,2*l+.1],[s*(w+.03),h,0],paint,[0,0,0],.025);m.box('paint',[2*w+.14,.06,.09],[0,h,s*(l+.03)],paint,[0,0,0],.025)
    for(let i=-3;i<=3;i++)m.box('coat',[.025,h-.06,.045],[s*(w+.035),h/2-.01,i*.22],paint)
    m.pipe('cloth',.018,[[s*(w+.05),h-.05,-.16],[s*(w+.14),h-.14,-.08],[s*(w+.14),h-.14,.08],[s*(w+.05),h-.05,.16]],0xf2e2b4)
  }
  // A cod and two capelin somebody forgot, and a net over the stern.
  m.ball('metal',[.08,.05,.3],[.22,.14,-.5],0x9fb0a0,[0,.35,0]);m.sheet('metal',2,2,(u,v)=>[.31+.02*v,.09+v*.13,-.25+u*.12-.04*v],0x8a9b90)
  m.ball('metal',[.035,.025,.12],[-.18,.09,-.55],0xb9c6d2,[0,-.6,0])
  for(let i=0;i<6;i++)m.pipe('cloth',.008,[[-.4+i*.16,h+.02,l+.04],[-.36+i*.16,h-.2,l+.09],[-.42+i*.16,.06,l+.05]],0x3f8f6f)
}
function barrow(m:Make,paint:number) {
  m.sheet('zinc',12,14,(u,v)=>{const x=(u-.5)*2, z=(v-.5)*2, edge=Math.max(Math.abs(x),Math.abs(z)), up=Math.max(0,edge-.45)/.55;return [x*(.36+.1*up),.03+up**1.3*.4,z*(.62+.16*up)+(z<0?-.06*up:0)]},0xf4f8fa)
  m.sheet('coat',12,14,(u,v)=>{const x=(.5-u)*2, z=(v-.5)*2, edge=Math.max(Math.abs(x),Math.abs(z)), up=Math.max(0,edge-.45)/.55;return [x*(.375+.1*up),.012+up**1.3*.4,z*(.635+.16*up)+(z<0?-.06*up:0)]},paint)
  m.pipe('metal',.022,[[-.46,.43,-.8],[.46,.43,-.8],[.47,.43,.78],[-.47,.43,.78]],0x9aa4ab,40,true)
  for(const s of [-1,1]) {m.pipe('driftwood',.032,[[s*.3,.0,-.7],[s*.34,.02,.3],[s*.42,.2,1.05],[s*.44,.3,1.42]],0xe2c79a);m.bar('paint',.042,[s*.43,.275,1.28],[s*.445,.32,1.5],paint)}
}
function bonnet(m:Make,paint:number) {
  // A tractor's long red nose, with its grille and two lamps like eyes.
  m.sheet('paint',18,12,(u,v)=>{const a=(u-.5)*Math.PI, z=.12-v*.92, w=.33-.05*v**3, h=.44-.1*v**4;return [Math.sin(a)*w*Math.min(1,1.15*Math.cos((Math.abs(u-.5)*2)**8*.6)),Math.cos(a)**.6*h-.06,z]},0xd51c29)
  m.sheet('paint',18,4,(u,v)=>{const a=(u-.5)*Math.PI, k=1-v;return [Math.sin(a)*.28*k,Math.cos(a)**.6*.34*k-.06,-.8-.07*Math.sin(v*1.5)]},0xd51c29)
  for(let i=0;i<7;i++)m.box('metal',[.4-.02*Math.abs(i-3),.018,.03],[0,.0+i*.036,-.865],0xc9d2d8)
  m.box('paint',[.035,.3,.03],[0,.1,-.875],bone)
  for(const s of [-1,1]) {m.turned('metal',[[.02,-.09],[.1,-.05],[.125,.03],[.12,.05]],{at:[s*.36,.12,-.72],turn:[-Math.PI/2,0,0],tint:0xc9d2d8},20);m.ball('paint',[.112,.112,.035],[s*.36,.12,-.775],0xfff4c4)}
  m.bar('metal',.028,[.12,.3,-.35],[.12,.74,-.35],0x3a3f45);m.ball('metal',[.045,.02,.045],[.12,.75,-.33],0x3a3f45)
  void paint
}
function door(m:Make,paint:number) {
  // The outhouse door lies like the bow of a boat, its heart still in it.
  const lay=(x:number,y:number,z:number):V=>[x,.02+(.32-y*.42),-.02-z]
  for(let i=0;i<5;i++) {
    const x=-.36+i*.18, k=[.96,1.04,.92,1.02,.98][i], tint=new T.Color(paint).lerp(new T.Color(0xffffff),.08).multiplyScalar(k).getHex()
    if(i===2) {m.box('driftwood',[.17,.05,.42],[x,.3,-.13],tint,[.62,0,0]);m.box('driftwood',[.17,.05,.46],[x,-.06,-.66],tint,[.62,0,0])}
    else m.box('driftwood',[.17,.05,1.1],[x,.12,-.4],tint,[.62,0,0])
  }
  for(const z of [.12,.86])m.box('driftwood',[.9,.045,.1],lay(0,z*.75-.06,z*.82),0xe2c79a,[.62,0,0])
  const heart=(s:number):V[]=>Array.from({length:18},(_,i)=>{const a=i/18*Math.PI*2, x=16*Math.sin(a)**3, y=13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a);const h=y*s*.0062;return [x*s*.0062,.13+h*.62+.03,-.4+.0-h*-.0-h*.8*-1*-1] as V})
  m.pipe('paint',.014,heart(1),0xd51c29,40,true)
  m.box('metal',[.05,.1,.16],[.32,.2,-.3],rust,[.62,0,0]);m.ball('metal',[.035,.035,.035],[.32,.27,-.32],0xd8b45a)
  for(const s of [-1,1])m.bar('driftwood',.03,[s*.32,-.1,-.05],[s*.34,-.18,-.75])
}
function tyre(m:Make,paint:number) {
  m.add('paint',new T.TorusGeometry(.36,.17,14,34),{at:[0,.08,-.3],turn:[Math.PI/2-.35,0,0],tint:0x23272e})
  for(let i=0;i<26;i++) {const a=i/26*Math.PI*2, p=new T.Vector3(Math.sin(a)*.5,Math.cos(a)*.5,0).applyEuler(new T.Euler(Math.PI/2-.35,0,0));m.box('paint',[.09,.045,.2],[p.x,p.y+.08,p.z-.3],0x171a20,[Math.PI/2-.35,a,0])}
  m.add('paint',new T.TorusGeometry(.36,.176,10,34).scale(1,1,.38),{at:[0,.08,-.3],turn:[Math.PI/2-.35,0,0],tint:bone})
  m.add('paint',new T.SphereGeometry(.2,16,10).scale(1,1,.5),{at:[0,.1,-.3],turn:[Math.PI/2-.35,0,0],tint:paint})
  for(const s of [-1,1])m.pipe('cloth',.02,[[s*.34,.2,-.1],[s*.36,.05,.06],[s*.3,-.06,.16]],0xf2e2b4)
}
function umbrella(m:Make,paint:number) {
  m.bar('metal',.018,[0,0,0],[0,1.72,0],0xc9d2d8)
  const n=8
  for(let k=0;k<n;k++) {
    const tint=k%2?paint:0xfff3d9
    m.sheet('cloth',4,8,(u,v)=>{const a=(k+u)/n*Math.PI*2, r=v*.98, belly=1-.055*Math.sin(u*Math.PI)*v;return [Math.sin(a)*r*belly,1.8-.42*v**2.1+(.03*Math.sin(u*Math.PI))*v,Math.cos(a)*r*belly]},tint)
    const a=k/n*Math.PI*2
    m.bar('metal',.006,[0,1.62,0],[Math.sin(a)*.6,1.63,Math.cos(a)*.6],0x9aa4ab);m.ball('metal',[.02,.02,.02],[Math.sin(a)*.98,1.375,Math.cos(a)*.98],0xd8b45a)
  }
  m.bar('metal',.012,[0,1.8,0],[0,1.94,0],0xd8b45a);m.ball('metal',[.025,.03,.025],[0,1.95,0],0xd8b45a)
}
function bells(m:Make) {
  m.pipe('driftwood',.035,[[-.52,0,0],[-.54,.9,0],[-.36,1.36,0],[0,1.5,0],[.36,1.36,0],[.54,.9,0],[.52,0,0]],0xe2c79a,40)
  for(let i=0;i<5;i++) {
    const x=-.34+i*.17, y=1.38+.09*Math.cos(x*4)-.1, r=.075+.02*((i*2)%3)
    m.bar('cloth',.01,[x,y+.08,0],[x,y-.02,0],0x7a4a2a)
    m.turned('metal',[[.02,0],[r*.6,-.02],[r*.8,-.1],[r*1.15,-.2],[r*1.02,-.2],[r*.7,-.1]],{at:[x,y,0],tint:i%2?0xd8a23a:0xc7ccd0},16)
    m.ball('metal',[.022,.03,.022],[x,y-.21,0],0x3a3f45)
  }
}
/** The chair of Adda Langamma: carved arms, a round back and a crocheted cushion. It is always there. */
export function chair(m:Make) {
  const wood=0x8a4f2c
  for(const s of [-1,1]) {
    m.bar('planks',.026,[s*.24,0,-.22],[s*.25,.42,-.22],wood);m.pipe('planks',.026,[[s*.23,0,.24],[s*.24,.42,.22],[s*.25,.86,.32]],wood)
    m.pipe('planks',.024,[[s*.26,.62,.25],[s*.3,.65,0],[s*.29,.64,-.22],[s*.26,.42,-.23]],wood);m.ball('planks',[.034,.03,.05],[s*.292,.65,-.22],wood)
  }
  m.box('planks',[.54,.05,.5],[0,.42,0],wood,[0,0,0],.02)
  m.sheet('planks',12,8,(u,v)=>{const a=(u-.5)*2;return [a*.27*(1-.1*v),.6+.44*v-.09*a*a*v,.28+.07*v-.05*(1-a*a)]},wood)
  m.sheet('planks',12,8,(u,v)=>{const a=(.5-u)*2;return [a*.27*(1-.1*v),.6+.44*v-.09*a*a*v,.31+.07*v-.05*(1-a*a)]},wood)
  m.ball('cloth',[.24,.055,.22],[0,.475,0],0xe0679a)
  for(let k=1;k<4;k++)m.ring('cloth',.06*k,.012,[0,.527-.006*k*k*.6,0],k%2?0xfff3d9:0x4aa3d8,[Math.PI/2,0,0],22)
  m.ball('cloth',[.17,.17,.03],[0,.86,.28],0xfff3d9);m.ball('cloth',[.1,.1,.035],[0,.86,.275],0xe0679a)
}
function wheel(m:Make,kind:PartId,paint:number,side:number) {
  if(kind==='pram') {
    m.ring('paint',.285,.026,[0,0,0],0x20242a,[0,Math.PI/2,0],32);m.ring('metal',.262,.013,[0,0,0],0xdfe6ea,[0,Math.PI/2,0],32)
    for(let i=0;i<12;i++) {const a=i/12*Math.PI*2;m.bar('metal',.0055,[side*.045,Math.sin(a)*.03,Math.cos(a)*.03],[0,Math.sin(a+.12)*.262,Math.cos(a+.12)*.262],0xdfe6ea,.0055,5)}
    m.bar('metal',.035,[-.05,0,0],[.05,0,0],0xdfe6ea);m.ball('paint',[.03,.05,.05],[side*.055,0,0],paint)
  } else if(kind==='churns') {
    // A whole churn lies on its side and rolls, lid and all.
    m.turned('zinc',[[0,-.24],[.27,-.24],[.29,-.2],[.29,.06],[.26,.12],[.17,.17],[.17,.24],[.21,.25],[.21,.3],[0,.31]],{turn:[0,0,-side*Math.PI/2],tint:0xf2f6f8},26)
    for(const y of [-.19,.03])m.ring('metal',.293,.014,[side*y,0,0],0xaeb9c0,[0,Math.PI/2,0],26)
    m.box('paint',[.03,.05,.36],[side*.32,0,0],paint);m.box('paint',[.03,.36,.05],[side*.321,0,0],paint)
    for(const a of [0,Math.PI/2])m.bar('metal',.012,[side*.1,Math.sin(a)*.3,Math.cos(a)*.3],[side*.1,-Math.sin(a)*.3,-Math.cos(a)*.3],0xaeb9c0)
  }
}
function runners(m:Make,paint:number) {
  for(const s of [-1,1]) {
    m.pipe('planks',.034,[[s*.5,.05,1.2],[s*.5,.03,.4],[s*.5,.03,-.7],[s*.5,.1,-1.12],[s*.5,.36,-1.36],[s*.5,.5,-1.24]],0xd2a46a,40)
    m.pipe('metal',.02,[[s*.5,.014,1.2],[s*.5,-.004,.4],[s*.5,-.004,-.7],[s*.5,.062,-1.13]],0xc9d2d8,26)
    for(const z of [-.7,0,.8])m.bar('driftwood',.032,[s*.5,.04,z],[s*.4,.34,z],paint)
  }
  for(const z of [-.7,.8])m.bar('driftwood',.034,[-.5,.3,z],[.5,.3,z])
}

export function drawPart(shelf:Shelf,id:PartId,paint:number) {
  const g=new T.Group(), m=new Make(shelf)
  g.name=id
  if(id==='tub')tub(m,paint)
  else if(id==='crate')crate(m,paint)
  else if(id==='barrow')barrow(m,paint)
  else if(id==='bonnet')bonnet(m,paint)
  else if(id==='door')door(m,paint)
  else if(id==='tyre')tyre(m,paint)
  else if(id==='umbrella')umbrella(m,paint)
  else if(id==='bells')bells(m)
  else if(id==='sail') {m.bar('driftwood',.035,[0,0,0],[0,2.15,0],0xe2c79a);m.bar('driftwood',.024,[-.85,2.02,-.02],[.85,2.02,-.02],0xe2c79a);m.bar('driftwood',.02,[-.8,.72,-.02],[.8,.72,-.02],0xe2c79a);for(const s of [-1,1])m.pipe('cloth',.006,[[s*.8,.72,0],[s*.5,.4,.3],[s*.4,.05,.5]],0xf2e2b4)}
  else if(id==='runners')runners(m,paint)
  else for(const [x,y,z] of hubs) {const w=empty('Wheel',g,x,y,z), k=new Make(shelf);wheel(k,id,paint,Math.sign(x));k.done('Wheel '+id,w)}
  m.done(id,g)
  if(id==='sail') {
    // The sheet itself is alive: Cart.pose() fills it.
    const nu=10, nv=8, s=new T.PlaneGeometry(1.56,1.28,nu,nv), n=s.getAttribute('position').count, colour=new Float32Array(n*3), a=new T.Color(0xf7f3ea), b=new T.Color(paint)
    for(let i=0;i<n;i++) {const c=i%(nu+1), k=c===1||c===nu-1?b:a;colour.set([k.r,k.g,k.b],3*i)}
    s.setAttribute('color',new T.BufferAttribute(colour,3))
    const sheet=new T.Mesh(s,shelf.get('cloth'));sheet.name='Sail';sheet.position.set(0,1.37,-.05);sheet.castShadow=true
    g.add(sheet)
  }
  return g
}

export interface Drive3 {v:number,lean:number,rattle:number,air:boolean,open:number,psi:number,brake:number,snow:boolean,hold:boolean}
/** The car as it stands and shakes: a root on the ground, a body on soft joints. */
export class CartModel {
  readonly root=new T.Group()
  readonly body:T.Group
  readonly seatAron:T.Group
  readonly seatAfi:T.Group
  readonly slot:Record<Slot,T.Group>
  readonly front:T.Group
  readonly rope:T.Group
  private readonly wheels:T.Object3D[]=[]
  private sail?:T.Mesh
  private readonly nod=new Wobble(170,5)
  private readonly side=new Wobble(150,4.6)
  private readonly nose=new Wobble(260,4)
  private readonly top=new Wobble(70,2.6)
  private readonly topSide=new Wobble(60,2.4)
  private readonly heave=new Wobble(240,8)
  private turn=0
  private roll=0
  private clock=0

  constructor(private readonly shelf:Shelf,name='Kassabíll') {
    this.root.name=name
    this.body=empty('Body',this.root)
    const m=new Make(shelf)
    // The frame: two long planks, cross boards, bent nails.
    for(const x of [-.27,.27])m.box('planks',[.17,.055,2.35],[x,.36,.02],0xf0dcb4)
    for(const z of [-.42,.12,.62,1.06])m.box('planks',[.8,.045,.2],[0,.4,z],[0xe4c892,0xf6e6c4,0xdcbc84,0xead2a0][Math.round((z+.42)*2)%4])
    for(const x of [-.27,.27])for(const z of [-.42,.12,.62,1.06])m.ball('metal',[.013,.008,.013],[x,.427,z],0x5b636a)
    m.bar('driftwood',.036,[-.52,.3,.86],[.52,.3,.86],0xd8c3a0)
    m.done('Frame',this.body)
    this.front=empty('Front axle',this.body,0,.3,-.8)
    const f=new Make(shelf)
    f.box('planks',[1.02,.075,.12],[0,0,0],0xdcbc84);f.bar('metal',.02,[0,-.05,0],[0,.13,0],0x8d979d);f.done('Front axle',this.front)
    this.seatAron=empty('Aron sits',this.body,0,.46,.0)
    this.seatAfi=empty('Afi sits',this.body,0,.42,.98)
    const c=new Make(shelf);chair(c);c.done('Langamma chair',this.seatAfi)
    // The rope of the brake with its little anchor, hung on the side.
    const a=new Make(shelf);a.pipe('metal',.018,[[0,.16,0],[0,-.1,0]],0x59626b,4);a.pipe('metal',.02,[[-.13,-.02,0],[-.09,-.1,0],[0,-.13,0],[.09,-.1,0],[.13,-.02,0]],0x59626b,14);a.ring('metal',.03,.009,[0,.18,0],0x59626b);a.bar('metal',.013,[-.07,.1,0],[.07,.1,0],0x59626b)
    this.rope=empty('Anchor',this.body,.42,.5,.72);a.done('Anchor',this.rope)
    this.slot={body:empty('body',this.body,...mounts.body),wheels:empty('wheels',this.body,...mounts.wheels),nose:empty('nose',this.body,...mounts.nose),top:empty('top',this.body,...mounts.top)}
  }
  /** Nails a find on, or takes the old one off. */
  wear(slot:Slot,id:PartId|undefined,paint:number) {
    const g=this.slot[slot]
    // The old one goes, and its shapes with it.
    const off=(from:T.Object3D,c:T.Object3D)=>{from.remove(c);c.traverse(o=>{(o as T.Mesh).geometry?.dispose()})}
    for(const c of [...g.children])off(g,c)
    if(slot==='wheels'){this.wheels.length=0;for(const c of [...this.front.children])if(c.name==='Wheel')off(this.front,c)}
    if(slot==='top')this.sail=undefined
    if(!id)return
    const part=drawPart(this.shelf,id,paint)
    g.add(part)
    if(slot==='wheels')for(const w of part.children.filter(c=>c.name==='Wheel')) {
      this.wheels.push(w)
      if(w.position.z<0) {w.position.sub(this.front.position);this.front.add(w)}
    }
    if(slot==='top')this.sail=part.getObjectByName('Sail') as T.Mesh|undefined
  }
  dress(build:Partial<Build>,paint:number) {for(const slot of slots)this.wear(slot,build[slot],paint)}
  /** Everything that shakes. up is the ground's push, metres a second squared. */
  shake(dt:number,{v,lean,rattle,air,open,brake,snow}:Drive3,push:number) {
    this.clock+=dt
    const t=this.clock, buzz=rattle*Math.min(1,v/9)*(air?.15:1), rough=buzz*(Math.sin(t*37)+Math.sin(t*53.7)*.8+Math.sin(t*23.3)*1.1)
    this.body.position.y=.035*this.heave.step(dt,-push*2.2+rough*14)
    this.body.rotation.x=this.nod.step(dt,rough*1.6-brake*5+(air?-1.5:0))
    this.body.rotation.z=this.side.step(dt,-lean*v*1.4+buzz*9*Math.sin(t*31+1))
    const nod=this.nose.step(dt,rough*5+push*.8)
    this.slot.nose.rotation.x=nod;this.slot.nose.rotation.z=.04*buzz*Math.sin(t*43)
    this.slot.top.rotation.x=this.top.step(dt,Math.min(8,v*.22)+rough*2.6+push*.5-open*9)
    this.slot.top.rotation.z=this.topSide.step(dt,-lean*v*.55+buzz*3*Math.sin(t*17))
    this.rope.rotation.x=this.top.at*1.6;this.rope.rotation.z=this.topSide.at*2
    this.turn+=(lean*.5-this.turn)*(1-Math.exp(-dt*10))
    this.front.rotation.y=-this.turn+buzz*.09*Math.sin(t*47)
    this.roll+=v*dt/.31
    this.wheels.forEach((w,i)=>{
      w.rotation.x=-this.roll*(snow?.7:1)
      w.rotation.z=.035*Math.sin(this.roll+i*1.7)+buzz*.12*Math.sin(t*61+i*2)
    })
    if(this.sail) {
      const p=this.sail.geometry.getAttribute('position') as T.BufferAttribute, full=Math.min(1,.25+v*.02+open*.8)
      for(let i=0;i<p.count;i++) {const x=p.getX(i)/.78, y=p.getY(i)/.64;p.setZ(i,-(1-x*x)*(1-y*y*.8)*full*.6+.03*Math.sin(t*9+x*3+y*4)*(1+v*.04))}
      p.needsUpdate=true
    }
  }
  jolt(hard:number) {this.heave.kick(-hard*5);this.nose.kick(hard*.35);this.top.kick(hard*.4);this.nod.kick(hard*.1)}
  still() {for(const w of [this.nod,this.side,this.nose,this.top,this.topSide,this.heave])w.still()}
}
export const hubOf=(i:number)=>v3(hubs[i])
export {ink,sun}
