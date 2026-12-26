import * as T from 'three'
import { fastNormals } from '../fast-normals'
import { sheepCoats, coatRow } from '../creatures/coats'
import { Herd } from '../creatures/herd'
import { packOf } from '../creatures/pack'
import { Beast, Rig, sheepWay } from '../creatures/rig'
import { Make, Shelf, dice } from '../missions/kassabill/kit'
import { parkedMassey } from '../parked-massey'

// Somebody who has no business in the blanket and gets into it all the same,
// with a perfectly calm face. The neighbours never miss that one.

export const guestIds=['ewe','bale','massey','catfish','barrow','snowman','tyres','lummur','windman'] as const
export type GuestId=typeof guestIds[number]
/** Where it is now, in the frame of the party: at is the middle of what it lies on. */
export interface GuestAt {
  readonly at:T.Vector3
  yaw:number
  pitch:number
  roll:number
  /** 0 it lies on something, 1 it flies. */
  loose:number
  /** Seconds. */
  t:number
}
export interface Guest {
  readonly id:GuestId
  readonly root:T.Object3D
  /** Half as wide as it is, and metres from where it lies to its middle. */
  readonly r:number
  readonly mid:number
  frame(dt:number,where:GuestAt):void
  dispose?():void
}
const {smoothstep}=T.MathUtils
const tau=Math.PI*2

/** What most of them are: a group that goes where it is told, and pieces that go a little higher than the rest. */
class Thing implements Guest {
  readonly root=new T.Group()
  readonly pieces:{node:T.Object3D,y:number,more:number}[]=[]
  /** Runs once a picture. */
  live?:(where:GuestAt,dt:number)=>void
  private gap=0
  private speed=0
  constructor(readonly id:GuestId,readonly r:number,readonly mid:number) {this.root.name='Guest, '+id;this.root.rotation.order='YXZ'}
  /** A piece that leaves the others for a while as it flies: more times half a metre. */
  piece(node:T.Object3D,y:number,more:number) {node.position.y=y;this.root.add(node);this.pieces.push({node,y,more});return node}
  frame(dt:number,where:GuestAt) {
    const {root}=this, step=Math.min(dt,.04)
    this.speed+=((where.loose-this.gap)*46-7*this.speed)*step
    this.gap=Math.max(0,this.gap+this.speed*step)
    turn.setFromEuler(euler.set(where.pitch,where.yaw,where.roll,'YXZ'))
    // It turns round its middle, not round its foot.
    root.quaternion.copy(turn)
    root.position.set(0,-this.mid,0).applyQuaternion(turn).add(where.at)
    root.position.y+=this.mid
    for(const {node,y,more} of this.pieces)node.position.y=y+this.gap*more*.5
    this.live?.(where,dt)
  }
}
const turn=new T.Quaternion(), euler=new T.Euler()

function bale(shelf:Shelf) {
  const g=new Thing('bale',.62,.58), m=new Make(shelf), n=30
  m.turned('hay',[[0,-.56],[.40,-.555],[.55,-.53],[.60,-.47],[.605,0],[.60,.47],[.55,.53],[.40,.555],[0,.56]],{turn:[0,0,Math.PI/2],at:[0,.58,0],tint:0xffffff,shade:.02},n)
  // Net round it, and the straw at both ends lies in a spiral.
  for(let i=-4;i<=4;i++)m.ring('cloth',.609,.0045,[i*.105,.58,0],0xeef2e4,[0,Math.PI/2,0],36)
  for(const s of [-1,1])for(let i=1;i<6;i++)m.ring('hay',.095*i,.018,[s*(.555-.004*i),.58,0],i%2?0xe6cf92:0xc9a65a,[0,Math.PI/2,0],26)
  m.done('Round bale',g.root)
  return g
}
function tyres(shelf:Shelf) {
  const g=new Thing('tyres',.46,.42), tints=[0xf3efe6,0xd2342a,0xf3efe6]
  for(let i=0;i<3;i++) {
    const m=new Make(shelf), n=new T.Group()
    m.add('cloth',new T.TorusGeometry(.33,.135,14,40),{turn:[Math.PI/2,0,0],tint:0x23262b,shade:.25})
    m.ring('cloth',.33,.137,[0,.0,0],0x1b1e22,[Math.PI/2,0,0],40)
    for(let k=0;k<30;k++) {const a=k/30*tau;m.box('cloth',[.045,.20,.07],[Math.sin(a)*.452,0,Math.cos(a)*.452],0x17191d,[0,a,0])}
    m.turned('paint',[[.40,.112],[.33,.139],[.27,.118]],{tint:tints[i]},40)
    m.done('Tyre '+i,n)
    n.rotation.y=i*.7
    g.piece(n,.14+i*.265,i*1.15)
  }
  return g
}
function snowman(shelf:Shelf) {
  const g=new Thing('snowman',.40,.62), white=0xf7faff, m=new Make(shelf), low=new T.Group(), body=new T.Group(), head=new T.Group()
  m.ball('cloth',[.42,.36,.42],[0,0,0],white);m.done('Snow, low',low)
  m.ball('cloth',[.31,.28,.31],[0,0,0],white)
  for(let i=0;i<3;i++)m.ball('coat',[.030,.030,.022],[0,.13-.12*i,-.298+.03*Math.abs(i-1)],0x20242b)
  for(const s of [-1,1]) {
    m.pipe('driftwood',.016,[[s*.27,.08,0],[s*.45,.20,-.05],[s*.62,.26,-.04]],0x6d4d30,12)
    m.bar('driftwood',.011,[s*.54,.235,-.05],[s*.62,.36,-.10],0x6d4d30);m.bar('driftwood',.010,[s*.57,.25,-.04],[s*.68,.20,-.02],0x6d4d30)
  }
  m.done('Snow, middle',body)
  m.ball('cloth',[.225,.215,.225],[0,0,0],white)
  // Coal, a carrot, and not a thing in the world that worries him.
  for(const s of [-1,1])m.ball('coat',[.026,.030,.018],[s*.075,.055,-.205],0x15181d)
  m.bar('cloth',.036,[0,.0,-.205],[.015,-.02,-.44],0xf07a1e,.006,12)
  for(let i=-2;i<=2;i++)m.ball('coat',[.013,.013,.011],[i*.036,-.085+.006*i*i*.8,-.200+.004*i*i],0x15181d)
  m.turned('cloth',[[.30,.115],[.30,.135],[.17,.145],[.158,.34],[0,.35]],{tint:0x23262e,at:[0,.02,.02],turn:[-.10,0,.09]},26)
  m.turned('cloth',[[.172,.150],[.166,.195]],{tint:0xc0342c,at:[0,.02,.02],turn:[-.10,0,.09]},26)
  m.done('Snow, head',head)
  const scarf=new T.Group()
  m.ring('cloth',.205,.052,[0,0,0],0xc0342c,[Math.PI/2,0,0],26);m.box('cloth',[.10,.30,.045],[.10,-.17,-.20],0xc0342c,[.15,0,.12],.02);m.box('cloth',[.104,.045,.05],[.095,-.24,-.212],0xf3efe6,[.15,0,.12],.01)
  m.done('Scarf',scarf)
  g.piece(low,.34,0);g.piece(body,.83,.35);g.piece(scarf,1.075,.55);g.piece(head,1.25,1.25)
  g.live=({t,loose})=>{head.rotation.y=.12*Math.sin(t*.9)+loose*t*.25}
  return g
}
function barrow(shelf:Shelf) {
  const g=new Thing('barrow',.52,.42), m=new Make(shelf), red=0xc8362c, steel=0x9aa4ab
  const pan=(inner:number)=>(u:number,v:number)=>{const x=(u-.5)*2, z=(v-.5)*2, edge=Math.max(Math.abs(x),Math.abs(z)), up=Math.max(0,edge-.5)/.5;return [x*(.27+.12*up-inner),.36+inner+up**1.25*.27,z*(.40+.16*up-inner)-.05] as const}
  m.sheet('coat',14,14,(u,v)=>pan(0)(1-u,v),red);m.sheet('zinc',14,14,pan(.012),0xe6ecef)
  m.pipe('metal',.018,[[-.39,.63,-.61],[.39,.63,-.61],[.39,.63,.51],[-.39,.63,.51]],steel,40,true)
  for(const s of [-1,1]) {
    m.pipe('driftwood',.024,[[s*.07,.22,-.74],[s*.22,.33,-.30],[s*.27,.38,.35],[s*.30,.50,.98]],0xd9b47c,20);m.bar('paint',.032,[s*.292,.47,.86],[s*.302,.515,1.03],0x23262b)
    m.pipe('metal',.016,[[s*.22,.36,.18],[s*.25,.02,.30],[s*.25,.02,.42],[s*.25,.37,.46]],steel,18)
  }
  m.done('Wheelbarrow',g.root)
  const wheel=new T.Group(), w=new Make(shelf)
  w.ring('cloth',.155,.052,[0,0,0],0x24272c,[0,Math.PI/2,0],30);w.turned('paint',[[.02,-.03],[.12,-.02],[.12,.02],[.02,.03]],{turn:[0,0,Math.PI/2],tint:0xf2c230},22)
  w.done('Its wheel',wheel)
  wheel.position.set(0,.21,-.74)
  g.root.add(wheel)
  g.live=({loose},dt)=>{wheel.rotation.x-=dt*loose*7}
  // Its load: sand that stays, and a shovel, a bucket and a hammer that do not.
  const sand=new Make(shelf), lot=dice(4), heap=new T.Group()
  sand.add('cloth',new T.SphereGeometry(1,22,12,0,tau,0,Math.PI/2).scale(.31,.17,.43),{at:[0,.565,-.05],tint:0xc9a874});sand.done('Sand',heap);g.piece(heap,0,.12)
  const shovel=new T.Group();sand.bar('driftwood',.017,[0,0,.1],[0,.05,.82],0xd9b47c);sand.box('metal',[.20,.02,.26],[0,-.01,-.02],0xb9c3c9,[.10,0,0],.008);sand.done('Shovel',shovel);shovel.position.x=-.10;shovel.rotation.y=.35;g.piece(shovel,.77,1.0)
  const pail=new T.Group();sand.turned('paint',[[0,0],[.085,0],[.115,.20],[.120,.20],[.10,.02]],{tint:0x2f86c9},22);sand.pipe('metal',.006,[[-.115,.20,0],[-.09,.29,0],[0,.33,0],[.09,.29,0],[.115,.20,0]],steel,18);sand.done('Pail',pail);pail.position.set(.13,0,-.18);pail.rotation.z=-.16;g.piece(pail,.68,1.7)
  for(let i=0;i<4;i++) {const stone=new T.Group();sand.ball('cloth',[.07+.02*lot(),.05,.06],[0,0,0],0x8d8f92);sand.done('Stone '+i,stone);stone.position.set(-.18+.12*i,0,.12+.07*(i%2));g.piece(stone,.70,.5+.45*i)}
  return g
}
function catfish(shelf:Shelf) {
  // Steinbítur, longer than the boy is tall: all jaw in front, a ribbon behind, and nothing in between to be excited about.
  const g=new Thing('catfish',.44,.20), n=46, round=26, long=1.55
  const half=(v:number)=>.020+.175*Math.sin(Math.PI*Math.min(1,v*1.02)**.52)**.9*(1-.55*v)
  const at=(u:number,v:number,wag:number)=>{const a=u*tau, w=half(v), h=w*(1.18-.25*v), z=-.62+v*long;return [Math.sin(a)*w+wag*Math.sin(v*4.4)*v,.20+Math.cos(a)*h*(Math.cos(a)<0?.85:1.05),z] as const}
  const skin=new T.BufferGeometry(), p=new Float32Array((n+1)*(round+1)*3), dye=new Float32Array(p.length), index:number[]=[], grey=new T.Color(0x6f7f88), dark=new T.Color(0x2c363d), belly=new T.Color(0xd4d6cf), c=new T.Color()
  for(let j=0;j<=n;j++)for(let i=0;i<=round;i++) {
    const v=j/n, u=i/round, k=3*(j*(round+1)+i), up=Math.cos(u*tau), bars=smoothstep(Math.sin(v*34+.6*Math.sin(u*9)),.35,.75)*smoothstep(up,-.45,.2)*smoothstep(v,.20,.30)
    p.set(at(u,v,0),k)
    c.copy(belly).lerp(grey,smoothstep(up,-.7,-.1)).lerp(dark,bars*.85)
    dye.set([c.r,c.g,c.b],k)
    if(j<n&&i<round) {const a=j*(round+1)+i;index.push(a,a+round+1,a+1,a+1,a+round+1,a+round+2)}
  }
  skin.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));skin.setAttribute('color',new T.BufferAttribute(dye,3));skin.setIndex(index);fastNormals(skin)
  const wet=shelf.get('paint'), body=new T.Mesh(skin,wet)
  body.name='Catfish';body.castShadow=body.receiveShadow=true
  g.root.add(body)
  const m=new Make(shelf), face=new T.Group()
  // The jaw, the pegs of teeth, two small eyes that have seen everything.
  m.ball('paint',[.155,.085,.13],[0,.135,-.60],0x8b979c);m.ball('paint',[.150,.055,.105],[0,.150,-.635],0x5a2f35)
  for(let i=0;i<9;i++) {const a=(i-4)*.27;m.bar('coat',.013,[Math.sin(a)*.128,.165,-.60-Math.cos(a)*.115],[Math.sin(a)*.132,.215+.012*Math.cos(a*3),-.612-Math.cos(a)*.115],0xfff6dc,.006,7)}
  for(let i=0;i<7;i++) {const a=(i-3)*.30;m.bar('coat',.011,[Math.sin(a)*.118,.262,-.585-Math.cos(a)*.098],[Math.sin(a)*.122,.218,-.592-Math.cos(a)*.105],0xfff6dc,.005,7)}
  m.ball('paint',[.150,.085,.14],[0,.300,-.575],0x72828a)
  for(const s of [-1,1]) {
    m.ball('coat',[.040,.040,.036],[s*.112,.345,-.565],0xf2ecd8);m.ball('coat',[.022,.022,.014],[s*.126,.343,-.596],0x14181c);m.ball('paint',[.048,.022,.042],[s*.114,.372,-.562],0x5e6d75,[0,0,s*.20])
    m.sheet('cloth',8,5,(u,v)=>{const a=(u-.5)*2.1;return [s*(.155+.21*v*Math.cos(a)),.185-.03*v+.012*Math.sin(u*28)*v,-.32+.21*v*Math.sin(a)]},0x55646c)
  }
  m.done('Its face',face);g.root.add(face)
  const fin=(top:boolean)=>{const f=new T.PlaneGeometry(1,1,44,2);const q=f.attributes.position;return {f,q,top}}
  const fins=[fin(true),fin(false)]
  for(const {f} of fins) {const colour=new Float32Array(f.attributes.position.count*3), tone=new T.Color(0x4d5b63);for(let i=0;i<colour.length;i+=3)colour.set([tone.r,tone.g,tone.b],i);f.setAttribute('color',new T.BufferAttribute(colour,3));const mesh=new T.Mesh(f,shelf.get('cloth'));mesh.name='Fin';mesh.castShadow=true;g.root.add(mesh)}
  const wave=(t:number,much:number)=>{
    for(let j=0;j<=n;j++) {const v=j/n, wag=much*.16*Math.sin(t*3.1-v*3.4);for(let i=0;i<=round;i++)p.set(at(i/round,v,wag),3*(j*(round+1)+i))}
    skin.attributes.position.needsUpdate=true
    for(const {q,top} of fins) {
      for(let i=0;i<=44;i++)for(let r=0;r<3;r++) {
        const v=(top?.24:.46)+(top?.75:.53)*i/44, e=r/2, a=at(top?0:.5,v,much*.16*Math.sin(t*3.1-v*3.4)), high=.095*Math.sin(Math.PI*Math.min(1,.12+i/44*.9))**.5
        q.setXYZ(r*45+i,a[0]+.018*Math.sin(i*1.1+t*5)*e,a[1]+(top?1:-1)*e*high,a[2]+.02*e)
      }
      q.needsUpdate=true
    }
  }
  wave(0,.4)
  for(const {f} of fins)fastNormals(f)
  g.live=({t,loose})=>wave(t,.35+.65*loose)
  return g
}
function tray(shelf:Shelf) {
  const g=new Thing('lummur',.46,.12), m=new Make(shelf)
  m.sheet('coat',18,14,(u,v)=>{const x=(u-.5)*2, z=(v-.5)*2, edge=Math.max(Math.abs(x),Math.abs(z)), up=Math.max(0,edge-.86)/.14;return [x*.44,.02+up*.045,z*.32]},0x8f979b);m.sheet('coat',18,14,(u,v)=>{const x=(.5-u)*2, z=(v-.5)*2, edge=Math.max(Math.abs(x),Math.abs(z)), up=Math.max(0,edge-.86)/.14;return [x*.445,.010+up*.045,z*.325]},0xaab3b9)
  for(const s of [-1,1])m.pipe('metal',.012,[[s*.44,.055,-.09],[s*.51,.065,-.07],[s*.51,.065,.07],[s*.44,.055,.09]],0xaab3b9,16)
  m.done('Tray',g.root)
  for(let i=0;i<6;i++) {const l=lumma(shelf,i);l.position.set((i%3-1)*.27,0,(i<3?-1:1)*.145);g.piece(l,.045,1.0+.55*((i*.618)%1)*2)}
  return g
}
/** One lumma, a hand wide and a half: warm, brown on both faces. */
export function lumma(shelf:Shelf,i=0) {
  const m=new Make(shelf), n=new T.Group(), e=.021, r=.125
  const g=new T.LatheGeometry([[0,-e],[r*.8,-e],[r*.97,-e*.5],[r,.0],[r*.97,e*.5],[r*.8,e],[0,e*1.1]].map(([x,y])=>new T.Vector2(x,y)),26), p=g.attributes.position
  for(let k=0;k<p.count;k++) {const a=Math.atan2(p.getZ(k),p.getX(k)), b=1+.035*Math.sin(2*a+i*2)+.02*Math.sin(3*a+i);p.setX(k,p.getX(k)*b);p.setZ(k,p.getZ(k)*b)}
  m.add('cloth',g,{tint:0xe9c37e,shade:.05})
  for(const s of [-1,1])m.turned('cloth',[[0,s*e*1.13],[r*.62,s*e*1.10],[r*.80,s*e*1.02]],{tint:0xc67a2c,turn:s<0?[0,0,0]:[0,0,0]},24)
  for(let k=0;k<6;k++) {const a=k*2.4+i, d=.02+.07*((k*.618)%1);m.ball('cloth',[.018,.004,.015],[Math.cos(a)*d,e*1.12,Math.sin(a)*d],0x93501a)}
  m.done('Lumma',n)
  return n
}
function massey(shelf:Shelf) {
  const g=new Thing('massey',.58,.36), car=parkedMassey(true)
  if(!car)return bale(shelf)
  car.scale.setScalar(.40)
  car.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=true})
  g.root.add(car)
  const wheels=car.children.filter(o=>!(o instanceof T.Mesh))
  g.live=({loose},dt)=>{for(const w of wheels)w.rotation.x-=dt*(1.2+5.5*loose)}
  return g
}
/** The ewe of the valley. She chews, whatever happens. */
class Ewe implements Guest {
  readonly id='ewe'
  readonly root=new T.Group()
  readonly r=.40
  readonly mid=.34
  private readonly herd:Herd<Beast>
  private readonly one:Beast
  private readonly eye=[new T.Vector3()]
  constructor(private readonly stage:T.Object3D,private readonly lens:()=>T.Vector3) {
    const pack=packOf('sheep')!
    const herd=this.herd=new Herd<Beast>(pack,new Rig(pack,sheepWay),1,'guest ewe',pack.measure.tall)
    herd.blow(0,0,.2)
    const one=this.one=new Beast(0,0,0,.92,.37)
    one.coat=[...coatRow(sheepCoats.white),0]
    herd.beasts.push(one)
    this.root.name='Guest, ewe'
    this.root.add(herd.root)
  }
  frame(dt:number,{at,yaw,pitch,loose}:GuestAt) {
    const {one,stage,herd,eye}=this, y=this.stage.localToWorld(p.copy(at)).y
    one.vx=one.vz=0
    // She stands on nothing: her feet and what is under her are asked for anew, however fast she goes up and down.
    one.fresh=true
    one.planeAtX=Infinity
    one.x=p.x;one.z=p.z
    one.yaw=yaw+stage.rotation.y
    // The rig counts from the ground: what she lies on is her ground.
    one.air=.5
    one.lie=1-.75*loose
    one.tuck=1-.35*loose
    one.spin=pitch
    one.chew=1
    eye[0].copy(this.lens())
    one.look=1;one.lookX=eye[0].x;one.lookY=eye[0].y;one.lookZ=eye[0].z
    herd.update(dt,eye,()=>y-.5,true)
  }
  dispose() {this.herd.dispose()}
}
const p=new T.Vector3()

export function makeGuest(id:GuestId,shelf:Shelf,stage:T.Object3D,lens:()=>T.Vector3):Guest {
  switch(id) {
    case 'ewe':return packOf('sheep')?new Ewe(stage,lens):bale(shelf)
    case 'bale':return bale(shelf)
    case 'massey':return massey(shelf)
    case 'catfish':return catfish(shelf)
    case 'barrow':return barrow(shelf)
    case 'snowman':return snowman(shelf)
    case 'tyres':return tyres(shelf)
    case 'lummur':return tray(shelf)
    // He is made with the large one, where there is one: src/party/wind-men.ts.
    case 'windman':return barrow(shelf)
  }
}
