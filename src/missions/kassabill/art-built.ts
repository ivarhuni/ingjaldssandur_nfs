import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import type { Course } from './course'
import type { Carve } from './carve'
import { bone, dice, empty, ink, leaf, Make, redPaint, sky, sun, timber, type Shelf, type V } from './kit'

// Everything the children and their grandparents have nailed up along the run:
// the start tower with the workshop on it, the hay barn with its loft, the old
// turf house, Una's washing, the leaps over the road and the stack at the end.

/** Puts a group on the run so that its -z looks down the way and its +x lies to the right. */
export function stand(g:T.Object3D,course:Course,s:number,d=0,lift=0) {
  const p=course.spot(s,d), w=course.way(s)
  g.position.set(p.x,p.y+lift,p.z)
  g.rotation.y=-Math.atan2(w.x,-w.z)
  return g
}
/** Straws that stick out all over a lump of hay. */
function bristle(m:Make,roll:()=>number,at:V,size:V,n:number,tint=0xfff0c4) {
  const p:number[]=[], index:number[]=[], a=new T.Vector3(), way=new T.Vector3(), side=new T.Vector3()
  for(let i=0;i<n;i++) {
    const u=roll()*2-1, b=roll()*Math.PI*2, r=Math.sqrt(1-u*u), long=.16+roll()*.34, w=.007+roll()*.007, k=p.length/3
    a.set(at[0]+size[0]*r*Math.cos(b)*.95,at[1]+size[1]*u*.95,at[2]+size[2]*r*Math.sin(b)*.95)
    way.set(r*Math.cos(b)+(roll()-.5)*1.5,u+(roll()-.5)*1.2,r*Math.sin(b)+(roll()-.5)*1.5).normalize().multiplyScalar(long)
    side.set(-way.z,roll()*.1,way.x).normalize().multiplyScalar(w)
    p.push(a.x-side.x,a.y-side.y,a.z-side.z,a.x+side.x,a.y+side.y,a.z+side.z,a.x+way.x,a.y+way.y-long*.2,a.z+way.z);index.push(k,k+1,k+2,k+1,k,k+2)
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(index);fastNormals(g)
  // They catch the light of the lump they stand on.
  const N=g.getAttribute('normal');for(let i=0;i<N.count;i++)N.setXYZ(i,.2,.9,.2)
  m.add('hay',g,{tint})
}
/** Hay as a fork leaves it: no two sides alike, ridges that hang, and a ragged edge. */
function wisp(roll:()=>number,[a,b,c]:V,rough=1,wide=34,high=22) {
  const g=new T.SphereGeometry(1,wide,high), p=g.getAttribute('position'), k0=roll()*9, k1=roll()*9
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i), turn=Math.atan2(z,x)
    const lie=Math.sin(y*7+1.5*Math.sin(turn*2+k0)+k1), ridge=Math.abs(Math.sin(turn*3.5+k1+y*2.2)), fine=Math.sin(x*17+k0)*Math.sin(z*15+k1)*Math.sin(y*19)
    const k=1+rough*(.075*lie-.10*ridge+.06*fine+.05*Math.sin(x*4+k0)*Math.sin(z*5))
    p.setXYZ(i,x*k,y*(1+rough*.06*Math.sin(turn*4+k0)),z*k)
  }
  g.scale(a,b,c)
  return fastNormals(g)
}
const flags=[redPaint,sun,sky,leaf,bone,0xe0679a]

export interface Cloth {mesh:T.Mesh,s:number,d:number,rest:Float32Array,sway:number,speed:number,hit:number,wide:number,tall:number}
export interface Built {
  root:T.Group
  shed:T.Group
  doors:[T.Group,T.Group]
  /** The gates of the hay barn: shut until somebody butts them open. */
  gates:[T.Group,T.Group]
  washing:Cloth[]
  /** The whole stack, and what is left of it. */
  stack:T.Group
  heap:T.Group
  chunks:T.Object3D[]
  /** The stack as it stands, until somebody goes through it. */
  dome:T.Object3D
  barnHay:T.Object3D[]
  flags:T.InstancedMesh[]
}

export function build(course:Course,carve:Carve,shelf:Shelf,time:{value:number}):Built {
  const root=new T.Group(), roll=dice(1234), hill=carve.base
  root.name='Kassabill built'
  const local=(o:{x:number,y:number,z:number})=>(s:number,d:number,y?:number):V=>{const p=course.spot(s,d);return [p.x-o.x,(y??p.y)-o.y,p.z-o.z]}
  const yawAt=(s:number)=>{const w=course.way(s);return -Math.atan2(w.x,-w.z)}
  const anchor=(name:string,s:number)=>{const p=course.spot(s,0), g=empty(name,root,p.x,p.y,p.z);return {g,at:local(p),y0:p.y}}

  // ---------- bunting ----------
  const strings:{a:T.Vector3,b:T.Vector3}[]=[]
  const string=(a:V,b:V)=>strings.push({a:new T.Vector3(...a),b:new T.Vector3(...b)})
  const world=(s:number,d:number,over:number):V=>{const p=course.spot(s,d);return [p.x,p.y+over,p.z]}

  // ---------- the tower ----------
  {
    const {g,at,y0}=anchor('Start tower',20), make=new Make(shelf), end=course.towerFoot-2
    for(let s=0;s<end;) {
      const wide=.24+roll()*.08, mid=s+wide/2, half=course.width(mid)+(s<course.deckEnd?.35:.1)+roll()*.16, slope=Math.atan2(course.middle(mid+.3)-course.middle(mid-.3),.6)
      const p=at(mid,(roll()-.5)*.1,course.middle(mid)-.035), k=.82+roll()*.3
      make.box('planks',[half*2,.06,wide-.025],p,new T.Color(k*1.04,k*.98,k*.9).getHex(),[slope,yawAt(mid),(roll()-.5)*.006])
      s+=wide
    }
    // Trestles: driftwood logs, crossed and roped.
    for(let s=1;s<end-3;s+=4.6) {
      const half=course.width(s)-.2, top=course.middle(s)-.12
      const feet=[-1,-.34,.34,1].map(k=>k*half)
      for(const d of feet) {
        const p=course.spot(s,d), low=hill(p.x,p.z)-.6
        if(top-low<.5)continue
        make.bar('driftwood',.15+roll()*.05,at(s,d*1.05,low),at(s,d,top),0xffffff,.12)
      }
      make.bar('driftwood',.12,at(s,-half-.3,top-.1),at(s,half+.3,top-.1))
      const pl=course.spot(s,-half), pr=course.spot(s,half), ll=hill(pl.x,pl.z), lr=hill(pr.x,pr.z)
      if(top-Math.max(ll,lr)>2.4) {
        make.bar('driftwood',.075,at(s+.15,-half,ll+.4),at(s+.15,half,top-.5));make.bar('driftwood',.075,at(s-.15,half,lr+.4),at(s-.15,-half,top-.5))
        if(s+4.6<end-3)for(const d of [-half,half]) {const q=course.spot(s+4.6,d);make.bar('driftwood',.07,at(s,d,hill(course.spot(s,d).x,course.spot(s,d).z)+.5),at(s+4.6,d,Math.max(hill(q.x,q.z),course.middle(s+4.6)-.5)))}
      }
    }
    // Rails of old fence posts and rope round the deck.
    for(const side of [-1,1])for(let s=course.shedEnd+.6;s<course.deckEnd+26;s+=2.6) {
      const d=side*(course.width(s)+.12), y=course.middle(s)
      make.bar('driftwood',.055,at(s,d,y-.2),at(s,d,y+(s<course.deckEnd?1.02:.62)))
      const n=Math.min(s+2.6,course.deckEnd+26), e=side*(course.width(n)+.12)
      for(const h of s<course.deckEnd?[.52,.96]:[.56])make.pipe('driftwood',.018,[at(s,d,y+h),at((s+n)/2,(d+e)/2,(y+course.middle(n))/2+h-.09),at(n,e,course.middle(n)+h)],0xd8c9a4,6,false,5)
    }
    // The arch over the ramp: two masts and a painted door across.
    for(const side of [-1,1]) {
      const d=side*(course.width(course.deckEnd)+.7)
      make.bar('driftwood',.13,at(course.deckEnd,d,y0-1),at(course.deckEnd,d*.97,y0+6.4),0xffffff,.09)
      string(world(course.deckEnd,d*.97,6.2),world(course.shedEnd,side*4.7,3.1))
      string(world(course.deckEnd,d*.97,6.2),world(course.towerFoot-6,side*8.5,1.2))
    }
    string(world(course.deckEnd,-5.8,6.2),world(course.deckEnd,5.8,6.2))
    make.done('Tower',g)
  }
  // ---------- the workshop on the tower ----------
  const shed=new T.Group()
  shed.name='Workshop'
  stand(shed,course,0,0)
  shed.position.y=course.middle(6)
  root.add(shed)
  const doors:[T.Group,T.Group]=[new T.Group(),new T.Group()]
  {
    const make=new Make(shelf), half=4.7, long=course.shedEnd-.4, eave=3.05, ridge=4.7
    const board=(w:number,h:number,at:V,turn:V)=>{const k=.72+roll()*.36;make.box('driftwood',[w,h,.035],at,new T.Color(k,k*.97,k*.92).getHex(),[turn[0]+(roll()-.5)*.01,turn[1],turn[2]+(roll()-.5)*.012])}
    // Standing boards with daylight between them. A window on the sunny side.
    for(const side of [-1,1])for(let z=.1;z<long;z+=.27) {
      const window=side===1&&z>4.2&&z<7
      if(window) {board(.25,1.05,[side*half,.52,-z],[0,Math.PI/2,0]);board(.25,.75,[side*half,eave-.37,-z],[0,Math.PI/2,0])}
      else board(.25,eave,[side*half,eave/2,-z],[0,Math.PI/2,0])
    }
    for(let x=-half+.13;x<half;x+=.27) {const h=eave+(ridge-eave)*(1-Math.abs(x)/half);board(.25,h,[x,h/2,0],[0,0,0])}
    // Over the doors only the gable.
    for(let x=-half+.13;x<half;x+=.27) {const h=(ridge-eave)*(1-Math.abs(x)/half)+.12;board(.25,h,[x,eave-.12+h/2,-long],[0,0,0])}
    for(const x of [-half,-half/2,0,half/2,half])for(const z of [0,-long])if(!(z&&Math.abs(x)<half))make.bar('driftwood',.09,[x,0,z],[x,eave,z])
    for(let z=0;z<=long+.1;z+=long/4) {
      make.bar('driftwood',.08,[-half,eave,-z],[half,eave,-z])
      for(const s of [-1,1])make.bar('driftwood',.07,[s*half,eave,-z],[0,ridge,-z])
    }
    make.bar('driftwood',.09,[0,ridge,.2],[0,ridge,-long-.3])
    // The roof is rusty iron in two paints, one sheet a skylight's width short.
    const slope=Math.atan2(ridge-eave,half), wide=Math.hypot(ridge-eave,half)+.35
    for(const s of [-1,1])for(let i=0;i<6;i++) {
      if(i===2||i===4&&s===1)continue
      make.box('iron',[wide,.03,long/6+.12],[s*(half/2+.1),(eave+ridge)/2+.09-.05,-(i+.5)*long/6],i%3===1?0x9db7a5:i%2?0xb5553f:0xa84a38,[0,0,-s*slope])
    }
    // A bench along the left wall, with a vice, tools on nails, paint pots and a lamp.
    make.box('planks',[1.05,.09,6.4],[-half+.62,.86,-4.2],0xe8d4b0)
    for(const z of [-1.4,-4.2,-7])for(const x of [-half+.22,-half+1])make.bar('driftwood',.055,[x,0,z],[x,.84,z])
    make.box('driftwood',[.9,.05,6],[-half+.6,.28,-4.2],0xc9b79a)
    for(let i=0;i<9;i++) {
      const z=-1.7-i*.62, x=-half+.09
      if(i%3===0) {make.bar('planks',.018,[x,1.5,z],[x,1.82,z]);make.box('metal',[.05,.06,.17],[x,1.84,z],0x9aa4ab)}
      else if(i%3===1) {make.box('metal',[.015,.13,.42],[x,1.7,z],0xb9c2c7,[.1,0,0]);make.box('planks',[.03,.12,.12],[x,1.72,z+.24],0xc58a4c)}
      else make.ring('metal',.1,.016,[x,1.7,z],0x8d979d,[0,Math.PI/2,0],16)
    }
    ;[redPaint,sun,sky,leaf,bone].forEach((tint,i)=>{
      const z=-1.75-i*.36
      make.turned('metal',[[0,0],[.1,0],[.1,.19],[.085,.2]],{at:[-half+.45,.905,z],tint:0xaab4b9},14)
      make.turned('paint',[[.098,.165],[.088,.19],[0,.19]],{at:[-half+.45,.905,z],tint},14)
    })
    make.box('paint',[.18,.2,.26],[-half+.55,1.0,-6.8],0x2f6b8a,[0,.3,0],.03)
    // Hay in the corner, a rug, and buckets under the hole in the roof.
    make.ball('hay',[1.1,.5,1],[half-.9,.18,-1.2]);make.ball('hay',[.7,.36,.6],[half-1.8,.1,-.8])
    make.turned('zinc',[[0,0],[.16,0],[.21,.34],[.2,.34],[.15,.03]],{at:[half-.7,0,-9.6]},18)
    make.box('cloth',[3.6,.015,2.6],[.4,.012,-7.2],0xa33a35);for(const k of [-1.05,-.55,.55,1.05])make.box('cloth',[3.6,.017,.12],[.4,.014,-7.2+k],0xf0dcae)
    make.done('Workshop walls',shed)
    // The doors open outwards.
    doors.forEach((door,i)=>{
      const s=i?1:-1, m=new Make(shelf)
      door.name='Workshop door'
      door.position.set(s*half*.985,0,-long)
      for(let x=.13;x<half-.05;x+=.27) {const k=.75+roll()*.3;m.box('driftwood',[.25,2.88,.04],[-s*x,1.47,0],new T.Color(k,k*.95,k*.88).getHex())}
      for(const y of [.5,2.4])m.box('driftwood',[half-.15,.16,.05],[-s*half/2,y,.045],0x9d8a70)
      m.bar('driftwood',.04,[-s*.2,.5,.06],[-s*(half-.3),2.4,.06],0x9d8a70)
      m.done('Door',door);shed.add(door)
    })
    string(world(1,-4.2,2.95),world(7.4,4.2,2.95));string(world(1,4.2,2.95),world(7.4,-4.2,2.95))
  }

  // ---------- the hay barn ----------
  const barnHay:T.Object3D[]=[], gates:[T.Group,T.Group]=[new T.Group(),new T.Group()]
  {
    const {barn}=course, long=barn.to-barn.from, mid=(barn.from+barn.to)/2, {g,at,y0}=anchor('Hay barn',mid), make=new Make(shelf)
    const loft=course.middle(barn.from+2), gate=course.middle(barn.to), half=5.5, eave=loft+3.3, ridge=loft+6.2, yaw=yawAt(mid)
    const wall=(s:number,d:number,low:number,high:number,turn:number)=>{const k=.8+roll()*.28;make.box('driftwood',[.29,high-low,.04],at(s,d,(low+high)/2),new T.Color(k*1.02,k*.94,k*.84).getHex(),[0,yaw+turn,(roll()-.5)*.008])}
    for(const side of [-1,1])for(let s=barn.from;s<barn.to;s+=.33) {
      const p=course.spot(s,side*half), low=Math.min(hill(p.x,p.z)-.8,course.middle(s)-.4)
      wall(s,side*half,low,eave,Math.PI/2)
    }
    const gable=(s:number,floor:number,open:number)=>{
      for(let d=-half+.15;d<half;d+=.33) {
        const top=eave+(ridge-eave)*(1-Math.abs(d)/half)-.05
        if(Math.abs(d)<4.55)wall(s,d,floor+open,top,0)
        else {const p=course.spot(s,d);wall(s,d,Math.min(hill(p.x,p.z)-.6,floor-.4),top,0)}
      }
      for(const d of [-4.6,4.6])make.bar('driftwood',.14,at(s,d,floor-.4),at(s,d,floor+open+.1))
      make.bar('driftwood',.13,at(s,-4.7,floor+open),at(s,4.7,floor+open))
    }
    gable(barn.from,loft,2.95);gable(barn.to,gate,3.3)
    for(let s=barn.from;s<=barn.to+.1;s+=long/6) {
      for(const side of [-1,1]) {
        make.bar('driftwood',.1,at(s,side*(half-.15),course.middle(s)-.3),at(s,side*(half-.15),eave))
        make.bar('driftwood',.08,at(s,side*half,eave),at(s,0,ridge))
      }
      if(s<barn.from+barn.slide||s>barn.to-1)make.bar('driftwood',.09,at(s,-half,eave+.35),at(s,half,eave+.35))
    }
    const slope=Math.atan2(ridge-eave,half), wide=Math.hypot(ridge-eave,half)+.5, n=12
    for(const side of [-1,1])for(let i=0;i<n;i++) {
      const s=barn.from+(i+.5)*long/n
      // A few sheets went in a storm: the sun falls through.
      if((i*7+(side>0?3:0))%11===4)continue
      make.box('iron',[wide,.035,long/n+.12],at(s,side*(half/2+.1),(eave+ridge)/2+.08),i%4===1?0x8e3d30:0xb34b39,[0,yaw,-side*slope])
    }
    for(let s=barn.from-6.5;s<barn.from+barn.slide;s+=.3) {const k=.8+roll()*.3;make.box('planks',[9.5,.07,.275],at(s,0,course.middle(s)-.045),new T.Color(k,k*.95,k*.85).getHex(),[Math.atan2(course.middle(s+.3)-course.middle(s-.3),.6),yawAt(s),0])}
    make.done('Barn',g)
    // Loose hay along both sides, and the slide.
    const hay=new Make(shelf), s0=barn.from+barn.slide-1
    hay.sheet('hay',16,26,(u,v)=>{const s=s0+v*(barn.to+5-s0), d=(u-.5)*10.4, w=Math.abs(u-.5)*2;return at(s,d,course.middle(s)+.02+Math.max(0,w-.8)*3.2*(1-Math.max(0,v-.85)*6)+(w<.8?.04:.16)*Math.sin(s*2.1+d*1.3)-(v<.02?.12:0)-(v>.97?.4:0))})
    for(let k=0;k<26;k++) {const s=barn.from+1.5+roll()*(barn.slide-3), side=roll()<.5?-1:1;const p=at(s,side*(4.75+roll()*.4),loft+.15);hay.ball('hay',[.5+roll()*.8,.35+roll()*.7,.6+roll()],p,new T.Color(.9+roll()*.2,.9+roll()*.15,.8).getHex(),[0,roll()*3,0]);bristle(hay,roll,p,[.8,.7,.9],70)}
    barnHay.push(hay.done('Hay slide',g))
    void y0
    string(world(barn.from-.3,-5.4,3.3),world(barn.from-.3,5.4,3.3))
    // Two gates of red boards with a white cross, and a wooden latch.
    gates.forEach((gate,i)=>{
      const s=i?1:-1, p=course.spot(barn.from-.22,s*4.5), m=new Make(shelf)
      gate.name='Barn gate';gate.position.set(p.x,loft,p.z);gate.rotation.y=yawAt(barn.from)
      for(let x=.15;x<4.45;x+=.3) {const k=.8+roll()*.3;m.box('driftwood',[.28,2.72,.05],[-s*x,1.46,0],new T.Color(.78*k,.2*k,.14*k).getHex())}
      for(const y of [.35,2.5])m.box('driftwood',[4.4,.17,.05],[-s*2.2,y,.05],0xf6f1e4)
      m.box('driftwood',[4.75,.15,.045],[-s*2.2,1.43,.052],0xf6f1e4,[0,0,s*.455]);m.box('driftwood',[4.75,.15,.045],[-s*2.2,1.43,.054],0xf6f1e4,[0,0,-s*.455])
      for(const y of [.35,2.5])m.box('iron',[.7,.09,.03],[-s*.35,y,.085],0x5a4a44)
      if(s<0)m.box('planks',[1.1,.13,.06],[4.4,1.5,.1],0xe2c79a)
      m.done('Gate',gate);root.add(gate)
    })
  }

  // ---------- the turf house ----------
  {
    const {turf}=course, s=turf.to-.1, {g,at}=anchor('Turf house',turf.ridge), make=new Make(shelf), top=course.middle(turf.ridge), low=course.middle(Math.ceil(turf.to+1)), yaw=yawAt(s), h=top-low
    // Its face: three white gables in walls of turf and stone.
    for(let row=0;row<8;row++)for(let k=0;k<24;k++) {
      const d=-8.6+k*.75+(row%2)*.36+roll()*.05, tall=h/8
      if(Math.abs(d)<1&&row<6||Math.abs(Math.abs(d)-4)<.62&&row>2&&row<6)continue
      const over=Math.abs(d)>course.edge(s)?(Math.abs(d)-course.edge(s))*.45:0
      if((row+1)*tall>h-over+.1)continue
      make.ball('paint',[.41,tall*.6,.3],at(s-.1,d,low+(row+.5)*tall),row%3===2?0x5d7a38:new T.Color().setHSL(.08,.1,.3+roll()*.16).getHex(),[0,yaw,0])
    }
    for(const [d,w,tall] of [[0,2.2,2.5],[-4,1.7,2.2],[4,1.7,2.2]] as const) {
      make.box('driftwood',[w,tall,.1],at(s+.06,d,low+tall/2),0xf6f1e4,[0,yaw,0])
      if(!d) {make.box('planks',[.95,1.9,.08],at(s+.13,d,low+.95),0x2f6a52,[0,yaw,0]);make.ball('metal',[.04,.04,.04],at(s+.2,d+.34,low+.95),0xd8b45a)}
      else {make.box('paint',[.8,.7,.06],at(s+.13,d,low+1.25),0x26343c,[0,yaw,0]);for(const k of [-.42,0,.42])make.box('paint',[.05,.78,.05],at(s+.17,d+k,low+1.25),bone,[0,yaw,0]);make.box('paint',[.9,.05,.05],at(s+.17,d,low+1.25),bone,[0,yaw,0])}
    }
    // The stove is lit: a pipe stands through the grass on either side of the way.
    for(const d of [-6.4,6.8]) {const p=course.height(turf.ridge-5,d);make.bar('iron',.17,at(turf.ridge-5,d,p-.4),at(turf.ridge-5,d,p+1),0x7d4030);make.turned('iron',[[.26,0],[.05,.2]],{at:at(turf.ridge-5,d,p+1.08),tint:0x7d4030},14)}
    make.done('Turf house',g)
  }

  // ---------- Una's washing ----------
  const washing:Cloth[]=[]
  {
    const from=course.mark('wash',-6), make=new Make(shelf), {g,at}=anchor('Washing',from+9)
    const cloths:readonly (readonly [w:number,h:number,tint:number,stripe?:number])[]=[[2.3,1.9,0xf7f4ec],[1.5,1.5,0xe86a62,1],[2.2,1.8,0x86b9dd],[1,1.3,0xffcf5a,1],[2.4,2,0xf3efe6,1],[1.6,1.5,0x9ac77c],[2.2,1.9,0xf7f4ec],[1.2,1.5,0xd987b6,1]]
    for(let row=0;row<4;row++) {
      const s=from+row*6.2, high=2.55
      for(const d of [-6.4,6.4]) {const y=course.height(s,d);make.bar('driftwood',.08,at(s,d,y-.4),at(s,d,course.middle(s)+high+.25));make.bar('driftwood',.05,at(s,d,course.middle(s)+high+.1),at(s+1,d*1.06,y-.1))}
      make.pipe('driftwood',.014,[at(s,-6.4,course.middle(s)+high+.12),at(s,-3,course.middle(s)+high-.02),at(s,3,course.middle(s)+high-.02),at(s,6.4,course.middle(s)+high+.12)],0xded6bd,16,false,5)
      let d=-5.1+row%2*.5
      for(let k=0;k<4;k++) {
        const [w,h,tint,stripe]=cloths[(row*3+k)%cloths.length], c=cloth(shelf,w,h,tint,stripe?bone:undefined)
        stand(c.mesh,course,s,d+w/2);c.mesh.position.y=course.middle(s)+high-.02
        root.add(c.mesh)
        washing.push({...c,s,d:d+w/2,sway:0,speed:0,hit:0,wide:w,tall:h})
        d+=w+.35
        if(d>4.6)break
      }
    }
    // A basket and a tub with a washboard, where Una stands.
    make.turned('zinc',[[0,0],[.42,0],[.52,.42],[.5,.42],[.4,.04]],{at:at(from+2,8,course.height(from+2,8))},22)
    make.turned('planks',[[0,0],[.3,0],[.4,.3],[.37,.3],[.28,.03]],{at:at(from+4,7.8,course.height(from+4,7.8)),tint:0xd8b57c},16)
    make.ball('cloth',[.32,.16,.32],at(from+4,7.8,course.height(from+4,7.8)+.3),0xf3efe6)
    make.done('Washing posts',g)
  }

  // ---------- the lips ----------
  for(const gap of course.gaps) {
    const {g,at}=anchor('Lip of '+gap.name,gap.from-2), make=new Make(shelf), long=gap.name==='river'?16:7
    for(let s=gap.from-long;s<gap.from+.1;s+=.3) {
      const slope=Math.atan2(course.middle(Math.min(gap.from,s+.3))-course.middle(s-.3),.6), k=.8+roll()*.3, half=course.width(s)-.25+roll()*.15
      make.box('planks',[half*2,.07,.275],at(s,0,course.middle(Math.min(s,gap.from))+.05),new T.Color(k,k*.95,k*.86).getHex(),[slope,yawAt(s),0])
    }
    for(let k=0;k<7;k++) {const y=course.middle(gap.from)-.15-k*.27, half=course.edge(gap.from)+1;make.bar('driftwood',.14,at(gap.from+.08,-half,y),at(gap.from+.08,half,y))}
    for(const side of [-1,1]) {
      const d=side*(course.width(gap.from)+.4)
      make.bar('driftwood',.08,at(gap.from-.3,d,course.middle(gap.from)-1.6),at(gap.from-.3,d,course.middle(gap.from)+3.4))
      string(world(gap.from-.3,d,3.3),world(Math.max(0,gap.from-13),d*1.5,1.1))
      // Red and white arrows of old paint on the last boards.
      for(let i=0;i<3;i++)make.box('paint',[.7,.012,.16],at(gap.from-1.2-i*.9,side*1.6,course.middle(gap.from-1.2-i*.9)+.094),redPaint,[Math.atan2(course.middle(gap.from-.6-i*.9)-course.middle(gap.from-1.8-i*.9),1.2),yawAt(gap.from)+side*.6,0])
    }
    make.done('Lip',g)
    if(gap.name!=='river') {
      // Something soft on both sides of every landing.
      const soft=new Make(shelf), b=anchor('Bales',gap.to+5)
      for(const side of [-1,1])for(let k=0;k<5;k++) {const s=gap.to+1.5+k*2, d=side*(course.edge(s)+.2);soft.add('hay',new T.CylinderGeometry(.62,.62,1.25,18),{at:b.at(s,d,course.height(s,d)+.35),turn:[0,yawAt(s),Math.PI/2],tint:0xf4e6bd})}
      soft.done('Bales',b.g)
    }
  }

  // ---------- the stack ----------
  const stack=new T.Group(), heap=new T.Group(), dome=empty('The stack',stack), chunks:T.Object3D[]=[]
  {
    const s=course.mark('finish')
    stand(stack,course,s);stand(heap,course,s)
    stack.name='Haystack';heap.name='What is left of the haystack'
    const lump=(x:number,y:number,z:number,r:number)=>{
      const g=empty('Hay',stack,x,y,z), m=new Make(shelf), size:V=[r*1.12,r*.86,r*1.12]
      m.add('hay',wisp(roll,size,.9,44,28),{tint:new T.Color(1.02+roll()*.12,.98+roll()*.08,.82).getHex(),turn:[roll()*.3,roll()*6,0]})
      bristle(m,roll,[0,0,0],size,620)
      m.done('Hay lump',g);g.visible=false;chunks.push(g)
    }
    // Raked together like grandfather's own: broad below, a round head, and combed so that the rain runs off.
    {
      const m=new Make(shelf), profile=[[0,4.15],[.5,4.35],[1.4,4.2],[2.6,3.55],[3.8,2.6],[4.9,1.6],[5.7,.8],[6.15,.02]] as const, k0=roll()*9
      const wide=(y:number)=>{for(let i=1;i<profile.length;i++)if(y<=profile[i][0]) {const [a,r]=profile[i-1], [b,q]=profile[i];return r+(q-r)*(y-a)/(b-a)}return 0}
      m.sheet('hay',84,46,(u,v)=>{
        const a=u*Math.PI*2, y=6.15*(1-(1-v)**1.25), r=wide(y), comb=Math.sin(a*23+3*Math.sin(y*1.3)), layer=Math.sin(y*5.2+1.7*Math.sin(a*3+k0)), lumpy=Math.sin(a*5+k0+y*.7)*Math.sin(y*1.9+k0)
        const k=r+Math.min(1,r)*(.08*comb+.06*layer+.17*lumpy+.06*Math.sin(a*41+y*9))
        return [Math.sin(a)*k,y-.2+.05*Math.sin(a*7),Math.cos(a)*k]
      },0xfff6d2)
      for(let i=0;i<64;i++) {const a=roll()*6.283, y=.1+roll()*5.4, r=wide(y)-.2;bristle(m,roll,[Math.sin(a)*r,y,Math.cos(a)*r],[.8,.6,.8],120)}
      for(let i=0;i<34;i++) {const a=i/34*6.283, r=4.2+roll()*.5;bristle(m,roll,[Math.sin(a)*r,.05,Math.cos(a)*r],[.7,.16,.7],40)}
      // Two ropes with stones, as they are tied against the wind.
      for(const t of [.4,1.97])m.pipe('cloth',.05,Array.from({length:23},(_,i)=>{const q=(i/22-.5)*2, y=6.1*(1-Math.abs(q)**1.7)+.1, r=(wide(Math.min(6.1,y))+.2)*Math.sign(q);return [Math.sin(t)*r,y,Math.cos(t)*r] as V}),0xd9c08a,80)
      m.done('Haystack',dome)
    }
    for(const [y,r,n] of [[.7,2.6,7],[2.6,1.7,6],[4.2,.7,4]] as const)for(let i=0;i<n;i++) {const a=(i+.5*(y>2?1:0))/n*Math.PI*2;lump(Math.sin(a)*r*1.25,y,Math.cos(a)*r,1.75-.1*y)}
    lump(0,5.5,0,1.05);lump(0,1.6,0,2)
    const m=new Make(shelf)
    m.bar('driftwood',.07,[0,4,0],[0,8.1,0]);m.sheet('cloth',6,4,(u,v)=>[.05+u*1.7,7.95-v*1.05+.08*Math.sin(u*6),.12*Math.sin(u*7)],redPaint)
    m.box('cloth',[1.5,.12,.02],[.86,7.42,.13],bone)
    chunks.push(m.done('Finish flag',stack))
    const h=new Make(shelf)
    for(let i=0;i<30;i++) {const a=roll()*6.3, r=2+roll()*4.6, size:V=[.7+roll()*1.2,.18+roll()*.4,.7+roll()], at:V=[Math.sin(a)*r,.02,Math.cos(a)*r-1];h.add('hay',wisp(roll,size,1.05,30,16),{at,turn:[0,roll()*3,0],tint:new T.Color(1.02+roll()*.1,.98,.82).getHex()});bristle(h,roll,at,[size[0]*.95,size[1],size[2]*.95],170)}
    for(let i=0;i<70;i++)bristle(h,roll,[(roll()-.5)*11,.3,(roll()-.5)*11-1],[.9,.2,.9],40)
    h.sheet('hay',18,18,(u,v)=>{const x=(u-.5)*13, z=(v-.5)*13-1, r=Math.hypot(x,z)/6.5;return [x,Math.max(-.3,.62*(1-r*r)+.09*Math.sin(x*3)*Math.sin(z*2.7))-(r>1?.3:0),z]},0xfff2cf)
    h.done('Heap',heap)
    heap.visible=false
    root.add(stack,heap)
    for(const k of [0,1,2,3])for(const side of [-1,1]) {
      const a=course.mark('finish',-70+k*22), d=side*(course.width(a)+2.2), p=course.spot(a,d), pole=new Make(shelf)
      pole.bar('driftwood',.07,[0,-.3,0],[0,4.2,0]);pole.done('Pole',empty('Pole',root,p.x,p.y,p.z))
      if(k<3)string(world(a,d,4.1),world(a+22,side*(course.width(a+22)+2.2),4.1))
      if(side>0)string(world(a,-d,4.1),world(a,d,4.1))
    }
  }

  // ---------- flags on every string ----------
  const flagMeshes:T.InstancedMesh[]=[]
  {
    const g=new T.BufferGeometry(), p:number[]=[], index:number[]=[]
    for(let j=0;j<=3;j++)for(let i=0;i<=2;i++)p.push((i/2-.5)*.34*(1-j/3*.96),-j/3*.42,0)
    for(let j=0;j<3;j++)for(let i=0;i<2;i++) {const a=j*3+i;index.push(a,a+3,a+1,a+1,a+3,a+4)}
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(index);fastNormals(g)
    const material=shelf.flags(time)
    const list:T.Matrix4[]=[], tints:T.Color[]=[], a=new T.Vector3(), way=new T.Vector3(), q=new T.Quaternion(), cords:T.BufferGeometry[]=[]
    for(const {a:from,b:to} of strings) {
      const long=from.distanceTo(to), sag=long*.055, n=Math.max(3,Math.round(long/.62)), pts:T.Vector3[]=[]
      way.copy(to).sub(from).setY(0).normalize()
      q.setFromAxisAngle(new T.Vector3(0,1,0),Math.atan2(-way.z,way.x))
      for(let i=0;i<=n;i++) {
        const u=i/n;a.copy(from).lerp(to,u);a.y-=sag*4*u*(1-u);pts.push(a.clone())
        if(i&&i<n) {list.push(new T.Matrix4().compose(a,q,new T.Vector3(1,1,1)));tints.push(new T.Color(flags[(i+list.length)%flags.length]))}
      }
      cords.push(new T.TubeGeometry(new T.CatmullRomCurve3(pts),n,.012,4))
    }
    // In groups by place, so a lens draws only the near ones.
    const groups=new Map<number,number[]>()
    list.forEach((m,i)=>{const s=course.near(m.elements[12],m.elements[14],60)?.s??0, k=Math.floor(s/120);groups.set(k,[...groups.get(k)??[],i])})
    for(const [k,ids] of groups) {
      const mesh=new T.InstancedMesh(g,material,ids.length)
      ids.forEach((id,i)=>{mesh.setMatrixAt(i,list[id]);mesh.setColorAt(i,tints[id])})
      mesh.name='Kassabill bunting '+k;mesh.castShadow=false;mesh.computeBoundingSphere()
      flagMeshes.push(mesh);root.add(mesh)
    }
    const cord=new Make(shelf)
    const o=strings[0].a
    for(const c of cords)cord.add('paint',c.translate(-o.x,-o.y,-o.z),{tint:0xe9dcc0})
    cord.done('Strings',empty('Strings',root,o.x,o.y,o.z),false)
  }
  void ink;void timber
  return {root,shed,doors,gates,washing,stack,heap,chunks,dome,barnHay,flags:flagMeshes}
}

/** Washing on a line: a sheet with its own grid, moved by swing(). */
export function cloth(shelf:Shelf,w:number,h:number,tint:number,stripe?:number) {
  const nu=8, nv=8, g=new T.PlaneGeometry(w,h,nu,nv).translate(0,-h/2,0), n=g.getAttribute('position').count, colour=new Float32Array(n*3), a=new T.Color(tint), b=new T.Color(stripe??tint)
  for(let i=0;i<n;i++) {const row=Math.floor(i/(nu+1)), c=stripe!==undefined&&(row===1||row===2||row===6)?b:a;colour.set([c.r,c.g,c.b],3*i)}
  g.setAttribute('color',new T.BufferAttribute(colour,3))
  const mesh=new T.Mesh(g,shelf.get('cloth'))
  mesh.name='Washing';mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=true
  return {mesh,rest:(g.getAttribute('position').array as Float32Array).slice()}
}
/** The sheet hangs, waves in the wind and swings when somebody drives through it. */
export function swing(c:Cloth,t:number,dt:number) {
  c.speed+=(-c.sway*14-c.speed*1.5)*dt
  c.sway+=c.speed*dt
  const p=c.mesh.geometry.getAttribute('position') as T.BufferAttribute, a=p.array as Float32Array, r=c.rest
  for(let i=0;i<a.length;i+=3) {
    const x=r[i], down=-r[i+1]/c.tall, wave=.09*Math.sin(t*2.6+x*2.2+c.s)*down+.05*Math.sin(t*5.1+x*4+down*5)*down, angle=(c.sway+.12*Math.sin(t*1.3+c.d))*Math.min(1,.35+down)
    a[i+1]=-Math.cos(angle)*down*c.tall
    a[i+2]=-Math.sin(angle)*down*c.tall+wave
  }
  p.needsUpdate=true
}
