import * as T from 'three'
import { fastNormals } from './fast-normals'
import { Make, lathe, roundBox, type Look, type P3 } from './bakery-make'
import { RoomLight } from './bakery-light'
import { carve, ball, egg, melt } from './bakery-skin'
import { hasMaterial, libraryMaterial, metreUV } from './material-library'

// The bakehouse at Ástún: a small house of its own in the meadow, true to size,
// with an inside and an outside, so that the lens can fly in through the window
// without a cut. It is an invention of the game's. In here x goes to the right, z
// towards whoever is baking, and the window looks along -z, over the farm to the
// sea and the evening sun.

export const table:Readonly<Record<'x'|'z'|'half'|'deep'|'top',number>>={x:0,z:-.28,half:1.28,deep:.52,top:.84}
export const room={x:3.3,z:2.7,high:2.56} as const
/** The window's opening, and its panes. */
export const pane={x0:-2.2,x1:-.5,y0:.98,y1:2.12} as const
export const door={z0:.25,z1:1.35,high:2.06} as const
/** The oven's mouth in the left wall: its middle, half its width, its sill and the top of its arch. */
export const mouth={x:-2.36,z:-1.05,half:.36,sill:.80,top:1.36} as const
export const lampPlace=[0,1.92,-.28] as const

const cream=0xe9dcc0,sage=0x5c7f7b,trim=0xefe6d2,dark=0x5a3a22,iron=0x25262a,brick=0x9b4a30
const wood=(tone:number,grain:0|1|2=0):Look=>({tone,stuff:'wood',grain})

/** Something loose that jumps when the table or the floor is struck. */
export interface Loose {mesh:T.Object3D,x:number,y:number,z:number,turn:number,lift:number,speed:number,rock:number,rockSpeed:number,light:number,on:'table'|'shelf'|'floor'|'hook'}

function walls(m:Make) {
  const {x,z,high}=room,t=.24
  // Back wall round the window, in plaster above and boards below.
  const piece=(a:number,b:number,c:number,d:number)=>m.box([(a+b)/2,(c+d)/2,-z-t/2],[b-a,d-c,t],{tone:cream,stuff:'plaster'},.004)
  piece(-x-t,pane.x0,0,high);piece(pane.x1,x+t,0,high);piece(pane.x0,pane.x1,0,pane.y0);piece(pane.x0,pane.x1,pane.y1,high)
  const right=(a:number,b:number,c:number,d:number)=>m.box([x+t/2,(c+d)/2,(a+b)/2],[t,d-c,b-a],{tone:cream,stuff:'plaster'},.004)
  right(-z,door.z0,0,high);right(door.z1,z,0,high);right(door.z0,door.z1,door.high,high)
  m.box([-x-t/2,high/2,0],[t,high,2*z],{tone:cream,stuff:'plaster'},.004)
  m.box([0,high/2,z+t/2],[2*x+2*t,high,t],{tone:cream,stuff:'plaster'},.004)
  // Painted boards up to the rail.
  let k=0
  const panel=(at:P3,size:P3)=>m.box(at,size,{tone:[sage,0x587a77,0x618580][k++%3],stuff:'paint',seed:k*.37},.008)
  const run=(from:number,to:number,make:(at:number,w:number)=>void)=>{const n=Math.max(1,Math.round((to-from)/.115)),w=(to-from)/n;for(let i=0;i<n;i++)make(from+(i+.5)*w,w-.003)}
  run(-x,pane.x0,(at,w)=>panel([at,.49,-z+.011],[w,.98,.022]))
  run(pane.x0,pane.x1,(at,w)=>panel([at,.46,-z+.011],[w,.92,.022]))
  run(pane.x1,x,(at,w)=>panel([at,.49,-z+.011],[w,.98,.022]))
  run(-z,door.z0-.09,(at,w)=>panel([x-.011,.49,at],[.022,.98,w]))
  run(door.z1+.09,z,(at,w)=>panel([x-.011,.49,at],[.022,.98,w]))
  run(-.2,z,(at,w)=>panel([-x+.011,.49,at],[.022,.98,w]))
  run(-x,x,(at,w)=>panel([at,.49,z-.011],[w,.98,.022]))
  const rail=(at:P3,size:P3)=>m.box(at,size,{tone:trim,stuff:'paint'},.012)
  rail([(-x+pane.x0)/2,1,-z+.02],[pane.x0+x,.05,.045]);rail([(x+pane.x1)/2,1,-z+.02],[x-pane.x1,.05,.045])
  rail([x-.02,1,(-z+door.z0)/2-.04],[.045,.05,door.z0+z-.08]);rail([x-.02,1,(z+door.z1)/2+.04],[.045,.05,z-door.z1-.08])
  rail([-x+.02,1,1.25],[.045,.05,2.9])
  // Skirting.
  m.box([0,.05,-z+.028],[2*x,.10,.03],{tone:0x4b6765,stuff:'paint'},.008)
  m.box([x-.028,.05,-1.2],[.03,.10,2.8],{tone:0x4b6765,stuff:'paint'},.008)
}
function floor(m:Make) {
  const {x,z}=room,w=.168
  let seed=.13
  for(let i=0,at=-z+w/2;at<z;at+=w,i++) {
    let from=-x
    while(from<x-.01) {
      seed=(seed*7.93+.31)%1
      const long=Math.min(x-from,1.5+seed*2.2)
      m.board([from+long/2,-.02,at],[long-.003,.04,w-.004],[0x977250,0x8a6746,0xa07c58,0x7f5d3e][(i*3+Math.floor(seed*9))%4],{rough:.5,seed},.004)
      from+=long
    }
  }
  m.box([0,-.10,0],[2*x+.4,.10,2*z+.4],{tone:0x2a1c12,stuff:'wood',grain:0})
}
function ceiling(m:Make) {
  const {x,z,high}=room,w=.19
  for(let i=0,at=-z+w/2;at<z+.05;at+=w,i++)m.board([0,high+.02,at],[2*x+.3,.035,w-.004],[0xc39a66,0xb98e5a,0xcaa270][i%3],{seed:(i*.379)%1},.006)
  for(const at of [-1.75,.55,2.2])m.board([0,high-.11,at],[2*x+.2,.20,.17],0x6b4629,{seed:(at+3)*.17},.018)
  for(const at of [-2.5,2.5])m.board([at,high-.13,0],[.15,.17,2*z],0x634026,{seed:(at+3)*.13},.016)
}
function windowFrame(m:Make) {
  const {x0,x1,y0,y1}=pane,z=-room.z,cx=(x0+x1)/2,cy=(y0+y1)/2,w=x1-x0,h=y1-y0
  const bar=(at:P3,size:P3,round=.007)=>m.box(at,size,{tone:trim,stuff:'paint',seed:at[0]+at[1]},round)
  // Casing on the wall, then the sash deep in it.
  bar([x0-.05,cy,z+.025],[.10,h+.2,.05],.012);bar([x1+.05,cy,z+.025],[.10,h+.2,.05],.012);bar([cx,y1+.06,z+.03],[w+.26,.12,.06],.014)
  bar([cx,y0-.02,z+.07],[w+.30,.045,.26],.014) // the sill
  for(const s of [-1,1])bar([cx+s*(w/2-.02),cy,z-.12],[.04,h,.07])
  bar([cx,y0+.02,z-.12],[w,.04,.07]);bar([cx,y1-.02,z-.12],[w,.04,.07]);bar([cx,cy,z-.12],[.055,h,.07])
  for(const s of [-1,1]){bar([cx+s*w/4,cy,z-.12],[.022,h,.04]);bar([cx,y0+h*.36,z-.12],[w,.022,.04]);bar([cx,y0+h*.68,z-.12],[w,.022,.04])}
  // A brass rod for the curtains.
  m.bar([x0-.18,y1+.02,z+.10],[x1+.18,y1+.02,z+.10],.009,{tone:0xc79a4a,stuff:'copper'})
}
/** Cloth that hangs in folds: gathered at the side of the window. */
function curtain(m:Make,from:number,to:number,top:number,bottom:number,z:number,lean:number) {
  const g=new T.PlaneGeometry(1,1,46,20),p=g.getAttribute('position'),place=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++) {
    const u=p.getX(i)+.5,v=.5-p.getY(i),tie=Math.exp(-(((v-.62)/.16)**2)),x=T.MathUtils.lerp(from,to,u*(1-tie*.52)+(lean<0?0:tie*.52))
    const fold=Math.sin(u*39+Math.sin(v*4)*.6)*(.014+.018*v)*(1-tie*.5)
    p.setXYZ(i,x,T.MathUtils.lerp(top,bottom,v),z+fold)
    place.set([u*.62,v*(top-bottom),0],3*i)
  }
  g.setAttribute('place',new T.BufferAttribute(place,3))
  fastNormals(g)
  m.add(g,[0,0,0],{tone:0xb43a2c,stuff:'check'})
}
function tableTop(m:Make) {
  const {x,z,half,deep,top}=table,n=6,w=2*deep/n
  for(let i=0;i<n;i++)m.board([x,top-.024,z-deep+(i+.5)*w],[2*half,.048,w-.0025],[0xb9a68a,0xab977b,0xc2b094,0xa38f73][(i*5)%4],{rough:.5,seed:(i*.271+.09)%1},.006)
  for(const s of [-1,1]) {
    m.board([x+s*(half-.13),top-.10,z],[.05,.10,2*deep-.14],0x9a6a3c)
    for(const q of [-1,1])m.turned([x+s*(half-.13),0,z+q*(deep-.11)],[[0,0],[.030,0],[.036,.03],[.034,.10],[.046,.13],[.046,.16],[.032,.19],[.040,.40],[.046,.56],[.034,.59],[.050,.62],[.050,.77]],{tone:0x9a6a3c,stuff:'wood',grain:1},20)
  }
  for(const q of [-1,1])m.board([x,top-.10,z+q*(deep-.07)],[2*half-.26,.10,.032],0xa2713f)
  // The drawer and its knob.
  m.board([x+.42,top-.10,z+deep-.048],[.56,.078,.016],0xb37f4c);m.turned([x+.42,top-.10,z+deep-.03],[[0,-.014],[.014,-.014],[.018,0],[.012,.014],[0,.016]],{tone:0xc79a4a,stuff:'copper'},16)
}
function oven(m:Make) {
  const {x,z,half,sill,top}=mouth,back=-room.x,far=-1.92,near=-.18,tall=1.62,B:Look={tone:brick,stuff:'brick'}
  // Brickwork round the mouth.
  const b=(x0:number,x1:number,y0:number,y1:number,z0:number,z1:number,look=B,r=.006)=>m.box([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],[x1-x0,y1-y0,z1-z0],look,r)
  b(back,x,0,sill-.05,far,near);b(back,x,sill-.05,tall,far,z-half);b(back,x,sill-.05,tall,z+half,near)
  const spring=top-half*.72
  b(back,x-.01,top+.02,tall,z-half,z+half)
  // The spandrels under the arch, in slices, and the ring of the arch.
  const n=11
  for(let i=0;i<n;i++) {
    const a=Math.PI*(i+.5)/n,cy=spring+Math.sin(a)*half*.86,cz=z-Math.cos(a)*(half+.045)
    m.box([x+.008,cy+.03*Math.sin(a),cz],[.11,.125,.102],{tone:[0xa9573a,0x94452c,0xb0603f][i%3],stuff:'plaster',turn:[-(a-Math.PI/2),0,0]},.010)
  }
  for(let i=0;i<8;i++) {
    const u=(i+.5)/8,q=-half+u*2*half,h=spring+Math.sqrt(Math.max(0,1-(q/half)**2))*half*.78
    b(back,x-.02,h,top+.03,z+q-half/8,z+q+half/8,{tone:0x7a3823,stuff:'stone'},.002)
  }
  // The hearthstone, the vault behind it and the shelf in front.
  b(back+.02,x+.13,sill-.05,sill,z-half-.12,z+half+.12,{tone:0x6d6a68,stuff:'stone'},.014)
  b(back,back+.03,sill,top+.1,z-half-.02,z+half+.02,{tone:0x140c08,stuff:'stone'})
  // Cap, hood and flue.
  b(back,x+.05,tall,tall+.06,far-.04,near+.04,{tone:0x7c7570,stuff:'stone'},.012)
  m.box([-2.98,2.10,z],[.56,1.0,.62],{tone:cream,stuff:'plaster'},.03)
  // Tiles behind and beside.
  m.box([back+.008,1.96,(far+near)/2+.0],[.016,.62,near-far+.5],{tone:0xf0ead9,stuff:'tile'},.002)
  // The wood store underneath, and split birch in it and beside it.
  b(x-.02,x+.006,.10,.60,z-.40,z+.40,{tone:0x0d0806,stuff:'stone'},.002)
  let k=0
  const log=(lx:number,ly:number,lz:number,long:number,r:number,along:'x'|'z',yaw=0)=>{
    const g=lathe([[0,-long/2],[r*.93,-long/2],[r,-long/2+.006],[r*(.95+.04*(k%3)),0],[r,long/2-.006],[r*.93,long/2],[0,long/2]],9)
    if(along==='x')g.rotateZ(Math.PI/2);else g.rotateX(Math.PI/2)
    g.rotateY(yaw)
    k++
    m.add(g,[lx,ly,lz],{tone:0xd8bd8b,stuff:'wood',grain:along==='x'?0:2,rough:.85},(px,py,pz)=>Math.abs(along==='x'?px:pz)>long/2-.004?0xd9b98a:[0xcfc6b6,0xb9ab96,0x8a7560][k%3])
  }
  for(let i=0;i<13;i++)log(x-.16,.15+.105*Math.floor(i/4)+(i%2)*.004,z-.30+.20*(i%4)+(Math.floor(i/4)%2)*.05,.34,.050,'x',.05*Math.sin(i*3))
  for(let i=0;i<16;i++){const row=i<6?0:i<11?1:i<14?2:3,c=[0,6,11,14][row];log(-3.05,.056+.098*row,.06+.105*(i-c)+.052*row,.40,.054,'x',.04*Math.sin(i*2.3))}
  // Poker, shovel and the rack they hang on.
  m.board([back+.03,1.36,.28],[.03,.05,.5],dark)
  for(const [q,l] of [[.12,.62],[.28,.70],[.44,.58]] as const){m.bar([back+.06,1.34,q],[back+.07,1.34-l,q],.007,{tone:iron,stuff:'iron'});m.turned([back+.06,1.34,q],[[0,0],[.013,.004],[.016,.02],[.008,.04],[0,.042]],{tone:0xc79a4a,stuff:'copper'},12)}
  m.box([back+.08,.66,.28],[.012,.13,.11],{tone:iron,stuff:'iron'},.005)
}
/** Shelves, hooks and the clock on the back wall. */
function shelves(m:Make) {
  const z=-room.z
  for(const [y,x0,x1] of [[1.40,-.24,1.16],[1.82,-.24,1.16]] as const) {
    m.board([(x0+x1)/2,y,z+.12],[x1-x0,.03,.23],0xa5723f,{seed:y*.3},.008)
    for(const s of [x0+.14,x1-.14]){m.pipe([[s,y-.02,z+.21],[s,y-.07,z+.16],[s,y-.15,z+.05],[s,y-.20,z+.025]],.008,{tone:iron,stuff:'iron'});m.box([s,y-.10,z+.012],[.03,.22,.012],{tone:iron,stuff:'iron'},.004)}
  }
  // A rail of hooks under the lower shelf.
  m.bar([-.18,1.30,z+.09],[1.10,1.30,z+.09],.007,{tone:0xc79a4a,stuff:'copper'})
  // Over the oven side: a plate rack.
  m.board([-2.75,1.30,z+.09],[.86,.028,.17],0xa5723f);m.board([-2.75,1.62,z+.09],[.86,.028,.17],0xa5723f)
  for(const s of [-3.16,-2.34])m.board([s,1.50,z+.09],[.026,.52,.18],0x946335)
}
function sacks(m:Make) {
  const sack=(x:number,z:number,yaw:number,tone:number,k:number)=>{
    const g=carve((a,b,c)=>{
      const l=.012*Math.sin(b*38+a*9)+.010*Math.sin(a*30+c*21)
      return melt(egg(a,b,c,0,.25,0,.215,.29,.165)+l,melt(ball(a,b,c,.03,.55,.0,.075),egg(a,b,c,.05,.64,0,.12,.045,.085),.07),.10)
    },[-.30,-.04,-.26],[.30,.72,.26],.018)
    g.rotateY(yaw);g.translate(0,.02,0)
    m.add(g,[x,0,z],{tone,stuff:'sack',seed:k})
  }
  // Under the window: nobody works there, and nothing of the oven is hidden.
  sack(-1.62,-2.36,.3,0xcdb58c,.2);sack(-1.20,-2.42,1.2,0xd6c29b,.6);sack(-1.40,-2.02,2.2,0xc2a87c,.9)
}
/** A pot with a plant in it. */
function geranium(m:Make,x:number,k:number) {
  const y=pane.y0+.005,z=-room.z+.10
  m.turned([x,y,z],[[0,0],[.050,0],[.054,.008],[.066,.095],[.074,.097],[.075,.118],[.068,.120],[.062,.10],[0,.098]],{tone:0xb5613a,stuff:'plaster'},24)
  let s=k*.77+.2
  const lot=()=>(s=(s*9301+.49297)%1)
  for(let i=0;i<20;i++) {
    const a=lot()*6.28,r=.03+lot()*.09,h=.13+lot()*.15,q:P3=[x+Math.cos(a)*r,y+h,z+Math.sin(a)*r*.8]
    if(i%2)m.bar([x,y+.09,z],q,.003,{tone:0x5f7f3a},.002,5)
    const leaf=lathe([[0,.004],[.020,.002],[.034,-.006]],9)
    m.add(leaf,q,{tone:[0x4f7a35,0x5f8c3e,0x3f6a2d][i%3],rough:.7,turn:[lot()*.8-.4,a,lot()*.8-.4]})
  }
  for(let i=0;i<5;i++) {
    const a=lot()*6.28,r=.02+lot()*.07,h=.26+lot()*.08
    for(let j=0;j<7;j++){const g=new T.IcosahedronGeometry(.011,1);m.add(g,[x+Math.cos(a)*r+(lot()-.5)*.034,y+h+(lot()-.5)*.024,z+Math.sin(a)*r+(lot()-.5)*.034],{tone:k%2?0xd8304a:0xe9553c,rough:.6})}
    m.bar([x,y+.10,z],[x+Math.cos(a)*r,y+h,z+Math.sin(a)*r],.0025,{tone:0x5f7f3a},.002,5)
  }
}
/** Onions in a plait, a ham, dried fish: whatever hangs from the beam. */
function larder(m:Make) {
  const y=room.high-.22
  for(const [x,z] of [[2.05,.62],[-2.2,.62]] as const) {
    m.bar([x,y+.03,z],[x,y-.62,z],.006,{tone:0xc9a66a,stuff:'sack'})
    for(let i=0;i<11;i++){const a=i*2.4;m.add(carve((p,q,r)=>melt(egg(p,q,r,0,0,0,.036,.032,.036),egg(p,q,r,0,.034,0,.008,.022,.008),.02),[-.05,-.05,-.05],[.05,.07,.05],.0085),[x+Math.cos(a)*.034,y-.08-i*.048,z+Math.sin(a)*.034],{tone:[0xc98a3c,0xb8742c,0xd49a52][i%3],rough:.35,turn:[.4*Math.cos(a),0,-.9*Math.cos(a)*.6]})}
  }
}

export const cup=(m:Make,tone:number,at:P3=[0,0,0])=>{
  m.turned(at,[[0,.004],[.022,.004],[.026,0],[.030,.004],[.037,.03],[.040,.062],[.0425,.066],[.041,.069],[.038,.066],[.035,.032],[.026,.012],[0,.010]],{tone,stuff:'enamel'},28,(_x,y)=>y>.060?0x1c3a63:undefined)
  m.pipe([[at[0]+.036,at[1]+.052,at[2]],[at[0]+.062,at[1]+.050,at[2]],[at[0]+.060,at[1]+.022,at[2]],[at[0]+.034,at[1]+.018,at[2]]],.0045,{tone,stuff:'enamel'},false,14,8)
}
const pan=(m:Make,r:number,deep:number,copper:boolean)=>{
  const look:Look=copper?{tone:0xc6703c,stuff:'copper'}:{tone:0xe8e6df,stuff:'enamel'}
  m.turned([0,0,0],[[0,.003],[r*.92,.003],[r*.98,.012],[r,deep],[r*1.045,deep+.003],[r*1.03,deep+.008],[r*.965,deep],[r*.94,.018],[0,.012]],look,40,copper?undefined:(_x,y)=>y>deep-.002?0x23467c:undefined)
  m.pipe([[r*.98,deep-.012,0],[r*1.25,deep+.01,0],[r*2.2,deep+.028,0],[r*2.45,deep+.022,0]],.0085,copper?{tone:iron,stuff:'iron'}:{tone:0x23467c,stuff:'enamel'})
}
export const jar=(m:Make,tone:number,h=.15)=>m.turned([0,0,0],[[0,0],[.042,0],[.050,.008],[.052,h*.7],[.040,h*.86],[.040,h*.92],[.047,h*.93],[.047,h*1.04],[0,h*1.06]],{tone,stuff:'enamel'},28,(_x,y)=>y>h*.92?0xb98a55:y>h*.30&&y<h*.56?0xf3ead4:undefined)

export class BakeryRoom {
  readonly root=new T.Group()
  readonly light=new RoomLight(new T.Vector4(table.x,table.z,table.half,table.deep),table.top)
  readonly paint:T.MeshStandardMaterial
  readonly loose:Loose[]=[]
  readonly lamp=new T.Group()
  readonly gate=new T.Group()
  readonly upper=new T.Group()
  readonly ovenDoor=new T.Group()
  readonly shell=new T.Group()
  private swing=0
  private swingSpeed=0
  private sway=0
  constructor() {
    this.root.name='Bakehouse'
    const paint=this.paint=this.light.paint({side:T.FrontSide}),cloth=this.light.paint({side:T.DoubleSide,key:'-both'})
    const still=new Make()
    walls(still);floor(still);ceiling(still);windowFrame(still);tableTop(still);oven(still);shelves(still);sacks(still);larder(still)
    geranium(still,-1.98,1);geranium(still,-.78,2)
    this.furnish(still)
    this.root.add(still.mesh(paint,'Bakehouse · room'))
    const hangs=new Make()
    curtain(hangs,pane.x0-.16,pane.x0+.34,pane.y1+.015,pane.y0+.10,-room.z+.10,-1)
    curtain(hangs,pane.x1-.34,pane.x1+.16,pane.y1+.015,pane.y0+.10,-room.z+.10,1)
    this.root.add(hangs.mesh(cloth,'Bakehouse · curtains'))
    const glass=new T.Mesh(new T.PlaneGeometry(pane.x1-pane.x0,pane.y1-pane.y0),new T.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.07,roughness:.05,depthWrite:false}))
    glass.name='Bakehouse · glass'
    glass.position.set((pane.x0+pane.x1)/2,(pane.y0+pane.y1)/2,-room.z-.12)
    this.root.add(glass)
    this.things();this.hang();this.doors();this.outside()
    this.root.add(this.lamp,this.gate,this.upper,this.ovenDoor,this.shell)
  }
  private furnish(m:Make) {
    // A rag rug in front of the table, a stool, the milk churn, the flour barrel.
    const rug=new T.CylinderGeometry(.92,.92,.016,56,1)
    rug.scale(1,1,.52)
    m.add(rug,[.15,.009,1.0],{tone:0x9c4438,stuff:'sack',rough:1},(x,_y,z)=>[0x9c4438,0xd9c7a0,0x3f6a78,0xc98a3c,0x6c8a5a][Math.floor(Math.hypot(x,z/.52)*13)%5])
    m.turned([2.72,0,2.1],[[0,0],[.155,0],[.165,.02],[.168,.30],[.150,.40],[.095,.47],[.090,.53],[.112,.545],[.115,.565],[.075,.57],[.070,.60],[0,.605]],{tone:0x9aa3a8,stuff:'rust',metal:.8,rough:.42},36)
    // Baskets of eggs and grain live with the machines that use them.
    m.turned([-2.62,0,2.05],[[0,0],[.24,0],[.29,.18],[.30,.34],[.285,.62],[.255,.72],[.245,.70],[.26,.40],[0,.40]],{tone:0x9d6c3c,stuff:'wood',grain:1},26,(_x,y)=>y>.09&&y<.125||y>.55&&y<.585?0x4a4c50:undefined)
  }
  private put(m:Make,name:string,x:number,y:number,z:number,on:Loose['on'],light=1,turn=0) {
    const mesh=m.mesh(this.paint,'Bakehouse · '+name)
    mesh.position.set(x,y,z);mesh.rotation.y=turn
    this.root.add(mesh)
    const item:Loose={mesh,x,y,z,turn,lift:0,speed:0,rock:0,rockSpeed:0,light,on}
    this.loose.push(item)
    return item
  }
  private things() {
    const z=-room.z,shelfCup=[0xf2efe6,0xd9e6ea,0xf2efe6,0xe9c9b8]
    shelfCup.forEach((tone,i)=>{const m=new Make();cup(m,tone);this.put(m,'cup '+i,-.12+i*.135,1.415,z+.13,'shelf',1.2,.6+i*.9)})
    const tones=[0x3f6a78,0xb5493c,0x7d8f52,0xd9a63c]
    tones.forEach((tone,i)=>{const m=new Make();jar(m,tone,.15-.012*(i%2));this.put(m,'jar '+i,.48+i*.17,1.415,z+.12,'shelf',.7)})
    for(let i=0;i<3;i++){const m=new Make();pan(m,.10-.013*i,.07-.006*i,true);const p=this.put(m,'copper pan '+i,.05+i*.33,1.27-.02*i,z+.10,'hook',.8);p.mesh.rotation.set(0,0,-Math.PI/2);p.mesh.position.y=1.29}
    {const m=new Make();pan(m,.13,.11,false);this.put(m,'enamel pan',-.02,1.835,z+.13,'shelf',.6,.4)}
    {const m=new Make();m.turned([0,0,0],[[0,0],[.066,0],[.085,.02],[.090,.10],[.068,.15],[.048,.165],[.050,.18],[.02,.20],[.012,.215],[0,.22]],{tone:0x2f6f7a,stuff:'enamel'},36)
      m.pipe([[.08,.05,0],[.13,.07,0],[.145,.12,0],[.17,.15,0]],.011,{tone:0x2f6f7a,stuff:'enamel'});m.pipe([[-.05,.15,0],[-.08,.25,0],[.02,.29,0],[.07,.24,0],[.05,.15,0]],.005,{tone:iron,stuff:'iron'})
      this.put(m,'coffee pot',.34,1.835,z+.12,'shelf',.6,-.5)}
    {const m=new Make();m.box([0,.075,0],[.26,.15,.12],{tone:0x7a3f26,stuff:'wood',grain:0},.018);m.box([-.055,.08,.061],[.11,.10,.004],{tone:0xcdb58c,stuff:'sack'},.002);m.box([.075,.10,.061],[.085,.045,.004],{tone:0xf0e2b4,stuff:'glow',rough:.75},.002);for(const s of [.055,.095])m.turned([s,.045,.062],[[0,0],[.012,0],[.012,.012],[0,.014]],{tone:0xe9dcc0,turn:[Math.PI/2,0,0]},14)
      this.put(m,'radio',.76,1.835,z+.12,'shelf',.5)}
    // Plates in the rack.
    for(let i=0;i<4;i++){const m=new Make();m.turned([0,0,0],[[0,.002],[.052,.002],[.062,.007],[.094,.018],[.097,.021],[.092,.022],[.060,.012],[0,.008]],{tone:0xf0ede4,stuff:'enamel'},36,(x,y)=>y>.0185?0x23467c:undefined)
      const p=this.put(m,'plate '+i,-3.05+i*.20,1.415,z+.075,'hook',.6);p.mesh.rotation.x=Math.PI/2-.16}
    {const m=new Make();cup(m,0xf2efe6);this.put(m,'cup rack',-2.95,1.635,z+.09,'shelf',1.1,1);const q=new Make();cup(q,0xe9c9b8);this.put(q,'cup rack 2',-2.72,1.635,z+.09,'shelf',1.1,2.4)}
    // What lies on the table: a rolling pin, a crock of spoons, a cup of coffee, a candle.
    {const m=new Make();const g=lathe([[0,-.23],[.011,-.23],[.015,-.215],[.012,-.17],[.011,-.155],[.030,-.150],[.033,-.14],[.033,.14],[.030,.150],[.011,.155],[.012,.17],[.015,.215],[.011,.23],[0,.23]],24);g.rotateZ(Math.PI/2);m.add(g,[0,.033,0],wood(0xd3a56a));this.put(m,'rolling pin',-1.16,table.top,-.14,'table',.7,Math.PI/2)}
    {const m=new Make();jar(m,0xb9b2a2,.15);for(let i=0;i<5;i++){const a=i*1.3;m.bar([.012*Math.cos(a),.05,.012*Math.sin(a)],[.050*Math.cos(a),.27+.015*(i%3),.050*Math.sin(a)],.0055,wood([0xc79560,0xa8713d,0xd3a56a][i%3],1));m.add(carve((x,y,z)=>egg(x,y,z,0,0,0,.022,.032,.007),[-.03,-.04,-.015],[.03,.04,.015],.006),[.054*Math.cos(a),.295+.015*(i%3),.054*Math.sin(a)],{...wood([0xc79560,0xa8713d,0xd3a56a][i%3],1),turn:[0,a,0]})}
      this.put(m,'spoons',-1.13,table.top,.19,'table',.5)}
    {const m=new Make();cup(m,0xf2efe6);m.turned([0,.050,0],[[0,.0002],[.035,0]],{tone:0x2a1509,rough:.05},20);this.put(m,'coffee',-1.10,table.top,-.62,'table',1.3,-.8)}
  }
  private hang() {
    const m=new Make(),shade=0x2f5f63
    m.bar([0,.0,0],[0,.60,0],.0045,{tone:0x2a2624})
    m.turned([0,-.16,0],[[.030,.175],[.034,.15],[.052,.135],[.120,.085],[.182,.018],[.190,.004],[.186,0],[.178,.012],[.115,.074],[.048,.122],[.028,.135]],{tone:shade,stuff:'enamel'},44,(_x,y)=>y<.006?0xc79a4a:undefined)
    m.turned([0,-.075,0],[[0,.052],[.020,.052],[.021,.02],[0,.02]],{tone:0xc79a4a,stuff:'copper'},18)
    m.turned([0,-.125,0],[[0,.0],[.018,.006],[.030,.024],[.032,.040],[.024,.062],[.014,.078],[0,.080]],{tone:0xffd9a0,stuff:'glow',rough:7},22)
    // Under the shade it is white, and it glows.
    m.turned([0,-.162,0],[[.176,.014],[.113,.075],[.046,.122]].reverse() as [number,number][],{tone:0xffe3b8,stuff:'glow',rough:1.15},44)
    this.lamp.add(m.mesh(this.paint,'Bakehouse · lamp'))
    this.lamp.position.set(lampPlace[0],room.high-.02,lampPlace[2])
    this.lamp.children[0].position.y=-.60
  }
  private doors() {
    // A stable door: the lower half shut, the upper half open to the evening.
    const leaf=(group:T.Group,y0:number,y1:number)=>{
      const m=new Make(),w=door.z1-door.z0
      for(let i=0;i<7;i++)m.box([0,(y0+y1)/2,(i+.5)*w/7],[.042,y1-y0-.012,w/7-.003],{tone:[0x9c3a2a,0x943627,0xa33f2e][i%3],stuff:'paint',seed:i*.31},.007)
      for(const y of [y0+.13,y1-.13])m.box([-.032,y,w/2],[.026,.10,w-.06],{tone:0x8a3325,stuff:'paint'},.008)
      for(const y of [y0+.13,y1-.13])m.box([-.05,y,.16],[.010,.036,.34],{tone:iron,stuff:'iron'},.004)
      m.bar([-.055,(y0+y1)/2-.05,w-.09],[-.055,(y0+y1)/2+.08,w-.09],.010,{tone:iron,stuff:'iron'})
      group.add(m.mesh(this.paint,'Bakehouse · door'))
      group.position.set(room.x+.10,0,door.z0)
    }
    leaf(this.gate,.02,1.08);leaf(this.upper,1.09,door.high-.02)
    this.upper.rotation.y=1.9
    const m=new Make()
    // Hinged on its left side as one looks into the oven: a cast door with an arch of its own.
    const g=new T.Shape(),w=mouth.half*2-.02,h=mouth.top-mouth.sill-.03
    g.moveTo(0,0);g.lineTo(w,0);g.lineTo(w,h*.55);g.absellipse(w/2,h*.55,w/2,h*.45,0,Math.PI,false);g.lineTo(0,0)
    const plate=new T.ExtrudeGeometry(g,{depth:.022,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:2,curveSegments:18})
    m.add(plate,[0,0,0],{tone:0x2b2c30,stuff:'iron'})
    for(const y of [.10,.32])m.box([.14,y,.034],[.30,.034,.012],{tone:0x1d1e21,stuff:'iron'},.004)
    m.turned([w-.09,.21,.05],[[0,0],[.010,0],[.010,.05],[.020,.06],[.024,.085],[0,.10]],{tone:0xc79a4a,stuff:'copper',turn:[Math.PI/2,0,0]},16)
    for(let i=0;i<4;i++)m.box([w*(.30+.13*i),h*.72,.033],[.022,.09,.006],{tone:0xff8a30,stuff:'glow',rough:2.4},.003)
    this.ovenDoor.add(m.mesh(this.paint,'Bakehouse · oven door'))
    this.ovenDoor.position.set(mouth.x+.05,mouth.sill+.005,mouth.z+mouth.half-.01)
    this.ovenDoor.rotation.y=Math.PI/2
  }
  private outside() {
    // Lapped iron over the plaster, a red roof, a plinth of stone, steps down to the meadow.
    const {x,z,high}=room,t=.26,hx=x+t,hz=z+t,g=this.shell
    const wall=hasMaterial('corrugated')?libraryMaterial('corrugated',{paint:'#efe8d6'}):new T.MeshStandardMaterial({color:0xefe8d6,roughness:.7})
    const roof=hasMaterial('corrugated')?libraryMaterial('corrugated',{paint:'#9c3a2a'}):new T.MeshStandardMaterial({color:0x9c3a2a,roughness:.6})
    const list:[P3,P3][]=[]
    const north=(a:number,b:number,c:number,d:number)=>list.push([[(a+b)/2,(c+d)/2,-hz],[b-a,d-c,.03]])
    north(-hx,pane.x0-.06,0,high+.1);north(pane.x1+.06,hx,0,high+.1);north(pane.x0-.06,pane.x1+.06,0,pane.y0-.06);north(pane.x0-.06,pane.x1+.06,pane.y1+.06,high+.1)
    const east=(a:number,b:number,c:number,d:number)=>list.push([[hx,(c+d)/2,(a+b)/2],[.03,d-c,b-a]])
    east(-hz,door.z0-.02,0,high+.1);east(door.z1+.02,hz,0,high+.1);east(door.z0-.02,door.z1+.02,door.high,high+.1)
    list.push([[-hx,(high+.1)/2,0],[.03,high+.1,2*hz]],[[0,(high+.1)/2,hz],[2*hx,high+.1,.03]])
    for(const [at,size] of list){const b=new T.BoxGeometry(...size);b.translate(...at);const m=new T.Mesh(metreUV(b),wall);m.name='Bakehouse · cladding';g.add(m)}
    const ridge=high+1.75,over=.34
    for(const s of [-1,1]) {
      const long=Math.hypot(hz+over,ridge-high),b=new T.BoxGeometry(2*hx+.7,.05,long)
      metreUV(b)
      const m=new T.Mesh(b,roof);m.name='Bakehouse · roof'
      m.position.set(0,(ridge+high)/2+.10,s*(hz+over)/2);m.rotation.x=s*Math.atan2(ridge-high,hz+over)
      g.add(m)
    }
    for(const s of [-1,1]) {
      const shape=new T.Shape();shape.moveTo(-hz,high+.08);shape.lineTo(hz,high+.08);shape.lineTo(0,ridge+.02);shape.lineTo(-hz,high+.08)
      const b=new T.ExtrudeGeometry(shape,{depth:.04,bevelEnabled:false});b.rotateY(Math.PI/2);b.translate(s*hx-.02,0,0);metreUV(b)
      const m=new T.Mesh(b,wall);m.name='Bakehouse · gable';g.add(m)
    }
    const out=new Make()
    const T_=0xf2ecdc,frame=(at:P3,size:P3)=>out.box(at,size,{tone:T_,stuff:'paint'},.010)
    const cx=(pane.x0+pane.x1)/2,cy=(pane.y0+pane.y1)/2
    frame([pane.x0-.04,cy,-hz-.02],[.10,1.34,.05]);frame([pane.x1+.04,cy,-hz-.02],[.10,1.34,.05]);frame([cx,pane.y1+.06,-hz-.02],[1.90,.11,.06]);frame([cx,pane.y0-.05,-hz-.05],[1.96,.06,.14])
    frame([hx+.02,door.high/2,door.z0-.05],[.05,door.high+.06,.10]);frame([hx+.02,door.high/2,door.z1+.05],[.05,door.high+.06,.10]);frame([hx+.02,door.high+.05,(door.z0+door.z1)/2],[.06,.11,1.36])
    for(const [a,b] of [[-hx,-hz],[hx,-hz],[-hx,hz],[hx,hz]] as const)frame([a,high/2+.05,b],[.12,high+.1,.12])
    for(const s of [-1,1])for(const q of [-1,1])out.board([s*(hx+.36),(ridge+high)/2+.10,q*(hz+over)/2],[.035,.17,Math.hypot(hz+over,ridge-high)+.06],0xf2ecdc,{stuff:'paint',turn:[q*Math.atan2(ridge-high,hz+over),0,0]})
    // Chimney over the oven.
    out.box([-2.85,ridge+.02,mouth.z],[.62,2.3,.62],{tone:0xefe8d6,stuff:'plaster'},.02);out.box([-2.85,ridge+1.20,mouth.z],[.74,.10,.74],{tone:0x8a857c,stuff:'stone'},.02);out.turned([-2.85,ridge+1.24,mouth.z],[[.14,0],[.13,.26],[.15,.28],[.11,.28],[.10,0]],{tone:0xa9573a,stuff:'plaster'},20)
    // Field stones under the house, by the hundred, and three broad steps.
    let seed=.37
    const lot=()=>(seed=(seed*9301+.49297)%1)
    // Every course lies on the joints of the one below, as such walls do.
    for(const side of [0,1,2,3])for(let row=0;row<5;row++) {
      const half=side%2?hz:hx
      for(let u=-half-.04-.2*(row%2);u<half;) {
        const w=Math.min(.24+.30*lot(),half+.05-u),h=.215
        if(w<.07)break
        const m=u+w/2,o=(side%2?hx:hz)-.06+.035*lot(),s=side<2?1:-1
        out.add(roundBox([w-.014,h-.012,.24],.045+.02*lot()),side%2?[s*o,-.11-row*h,m]:[m,-.11-row*h,s*o],{tone:[0x77736d,0x8b867e,0x66625e,0x857e74][Math.floor(lot()*4)],stuff:'stone',turn:[.05*(lot()-.5),(side%2?Math.PI/2:0)+.05*(lot()-.5),.07*(lot()-.5)]})
        u+=w
      }
    }
    out.box([0,-.55,0],[2*hx-.1,1.0,2*hz-.1],{tone:0x4c4844,stuff:'stone'},.02)
    const mid=(door.z0+door.z1)/2
    for(let i=0;i<4;i++)out.box([hx+.22+i*.30,-.10-i*.21,mid],[.42+i*.02,.20,1.5+i*.14],{tone:0x8b867e,stuff:'stone'},.03)
    const paint=this.light.paint({inside:0,key:'-out'}) // only the light differs, and that is a number
    g.add(out.mesh(paint,'Bakehouse · outside'))
  }

  /** The table, or the floor, is struck: 0 to 1. Everything loose jumps, the nearest first. */
  whump(power:number,x=table.x,z=table.z) {
    for(const l of this.loose) {
      const far=Math.hypot(l.x-x,l.z-z),k=power*l.light*(l.on==='table'?1.35:l.on==='shelf'?.85:.45)/(1+far*.18)
      if(l.lift<.02)l.speed=Math.max(l.speed,k*1.7)
      ;l.rockSpeed+=k*(((l.x*37.7)%1+1)%1>.5?1:-1)*(5+4*k)
    }
    this.swingSpeed+=power*(x>=0?.9:-.9)
    this.sway=Math.max(this.sway,power)
  }
  update(dt:number,time:number) {
    this.light.uniforms.roomTime.value=time
    for(const l of this.loose) {
      if(l.lift<=0&&l.speed<=0&&Math.abs(l.rock)<.002&&Math.abs(l.rockSpeed)<.02) {if(l.rock){l.rock=0;l.mesh.rotation.z=l.on==='hook'?l.mesh.rotation.z:0}continue}
      l.speed-=9.8*dt;l.lift+=l.speed*dt
      if(l.lift<0) {
        l.lift=0;l.rockSpeed*=.55;l.speed=l.speed<-.35?-l.speed*.36:0
      }
      l.rockSpeed+=(-l.rock*190-l.rockSpeed*(l.lift>0?.6:7))*dt;l.rock+=l.rockSpeed*dt
      l.rock=Math.max(-.6,Math.min(.6,l.rock))
      if(l.on==='hook')l.mesh.rotation.y=l.rock*.6
      else {l.mesh.position.y=l.y+l.lift;l.mesh.rotation.z=l.rock*.5;l.mesh.rotation.y=l.turn+l.rock*.3}
    }
    this.swingSpeed+=(-this.swing*14-this.swingSpeed*.5)*dt;this.swing+=this.swingSpeed*dt
    this.lamp.rotation.set(this.swing*.55,0,this.swing)
  }
  /** Where the lamp's bulb is now, in the room. */
  bulb(out:T.Vector4) {
    const y=-.70
    return out.set(lampPlace[0]-Math.sin(this.swing)*y,room.high-.02+Math.cos(this.swing)*y,lampPlace[2]+Math.sin(this.swing*.55)*y,.10)
  }
}