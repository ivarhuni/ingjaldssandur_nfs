import * as T from 'three'
import type { Look, Make, P3 } from './bakery-make'
import type { RoomLight } from './bakery-light'
import { activeGraphics } from './graphics'
import { metreUV, hasMaterial, libraryMaterial } from './material-library'
import { barn, door, pane } from './bakery-plan'

// Gummi's barn at Ástún, true to size, with an inside and an outside. It stands
// where the barn of the farm stands on the map, and that one is left out of the
// valley meanwhile (scenery.ts). The little kitchen is in its north-east
// corner: the hatch is on the lens's left, and the big door on its right.

const {west,east,north,south,eaves,ridge,mid,wall}=barn
const wood=[0xab8c66,0x9f815c,0xb69872,0x957856,0xa88b69],timber=0x6a4c30,red=[0x8e3527,0x86301f,0x96392b],iron:Look={tone:0x2b2a29,stuff:'iron'}
const lot=(n:number)=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)}
/** Where the trusses stand, along the barn. One of them carries the lamp. */
const trusses=[1.9,0,-1.9,-3.8,-5.7,-7.6,-9.5] as const
/** The windows of the long walls. The hatch is the third of the north wall. */
const lights=[-9.67,-5.90,-2.12,1.65] as const
type Hole=readonly [u0:number,u1:number,y0:number,y1:number]
const rise=(z:number)=>eaves+(ridge-eaves)*(1-Math.abs(z-mid)/(south-mid))

/** Upright boards along a wall, with holes in it. */
function boards(from:number,to:number,wide:(u:number)=>number,holes:readonly Hole[],put:(u:number,y:number,w:number,h:number,k:number)=>void) {
  const cuts=[from,to,...holes.flatMap(h=>[h[0],h[1]])].filter(u=>u>=from&&u<=to).sort((a,b)=>a-b)
  let k=0
  for(let c=0;c+1<cuts.length;c++)for(let u=cuts[c];u<cuts[c+1]-.01;k++) {
    const left=cuts[c+1]-u,w=left<wide(u)*1.6?left:wide(u),at=u+w/2,hole=holes.find(h=>at>h[0]&&at<h[1])
    for(const [a,b] of hole?[[0,hole[2]],[hole[3],eaves+.02]]:[[0,eaves+.02]])if(b-a>.03)put(at,(a+b)/2,w-.004,b-a,k)
    u+=w
  }
}
/** Iron in waves, from a line below to a line above. out: the side it is seen from. */
function waves(m:Make,from:number,to:number,low:(u:number)=>P3,top:(u:number)=>P3,along:P3,out:P3,look:Look) {
  const n=Math.round((to-from)/.019),position:number[]=[],normal:number[]=[],index:number[]=[]
  const a=low(from),b=top((from+to)/2),up=[b[0]-a[0],b[1]-a[1],b[2]-a[2]]
  const turn=(along[1]*up[2]-along[2]*up[1])*out[0]+(along[2]*up[0]-along[0]*up[2])*out[1]+(along[0]*up[1]-along[1]*up[0])*out[2]
  for(let i=0;i<=n;i++) {
    const u=from+(to-from)*i/n,q=u/.076*2*Math.PI,h=.010*Math.sin(q),s=.83*Math.cos(q),l=Math.hypot(1,s)
    for(const p of [low(u),top(u)])for(let k=0;k<3;k++){position.push(p[k]+out[k]*h);normal.push((out[k]-along[k]*s)/l)}
    if(i)index.push(...(turn>0?[2*i-2,2*i,2*i+1,2*i-2,2*i+1,2*i-1]:[2*i-2,2*i+1,2*i,2*i-2,2*i-1,2*i+1]))
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setIndex(index)
  m.add(g,[0,0,0],look)
}

/** Everything one sees from within: boards on studs, a floor of concrete, trusses and iron above. */
export function barnInside(m:Make) {
  const plank=(k:number):Look=>({tone:wood[Math.floor(lot(k)*wood.length)],stuff:'wood',grain:1,rough:.78,seed:lot(k*3.7)})
  const near=(u:number)=>u>-4.4?.15+.05*lot(u*7):.34
  boards(west,east,near,[[pane.x0,pane.x1,pane.y0-.03,pane.y1+.03]],(u,y,w,h,k)=>m.box([u,y,north-.016],[w,h,.032],plank(k),.005))
  boards(north,south,()=>.19,[[door.z0,door.z1,0,door.high+.03]],(u,y,w,h,k)=>m.box([east+.016,y,u],[.032,h,w],plank(k+200),.005))
  boards(west,east,()=>.34,[],(u,y,w,h,k)=>m.box([u,y,south+.016],[w,h,.032],plank(k+300),.005))
  boards(north,south,()=>.42,[],(u,y,w,h,k)=>m.box([west-.016,y,u],[.032,h,w],plank(k+400),.005))
  // The floor is poured in fields.
  for(let i=0;i<5;i++)for(let j=0;j<3;j++) {
    const w=(east-west)/5,d=(south-north)/3
    m.box([west+(i+.5)*w,-.04,north+(j+.5)*d],[w-.014,.08,d-.014],{tone:[0x8d877b,0x857f74,0x948e82][(i+2*j)%3],stuff:'stone',seed:lot(i+7*j)},.008)
  }
  m.box([(west+east)/2,-.10,mid],[east-west+.4,.08,south-north+.4],{tone:0x2b2723,stuff:'stone'})
  // Studs, the rail over the hatch, and the plate the rafters lie on.
  const beam=(at:P3,size:P3,seed:number,tone=timber)=>m.board(at,size,tone,{rough:.8,seed:lot(seed)},.012)
  for(const x of [2.76,1.235,-3.42,-4.6,-5.0,-6.8,-8.0,-10.4])beam([x,eaves/2,north+.045],[.09,eaves,.09],x)
  for(const x of [pane.x0-.06,pane.x1+.06])beam([x,eaves/2,north+.05],[.12,eaves,.11],x)
  beam([(west+east)/2,pane.y1+.07,north+.04],[east-west,.13,.085],.31);beam([(pane.x0+pane.x1)/2,pane.y0-.085,north+.04],[pane.x1-pane.x0,.12,.09],.47)
  for(const z of [north+.06,south-.06])beam([(west+east)/2,eaves-.06,z],[east-west,.13,.13],z)
  for(const z of [-1.4,4.6])beam([east-.045,eaves/2,z],[.09,eaves,.09],z)
  for(const z of [door.z0-.07,door.z1+.07])beam([east-.05,eaves/2,z],[.12,eaves,.14],z)
  beam([east-.05,door.high+.08,(door.z0+door.z1)/2],[.13,.17,door.z1-door.z0+.28],.83)
  for(const x of [...trusses])beam([x,eaves/2,south-.045],[.09,eaves,.09],x+20)
  // The depth of the wall in the hatch and in the door.
  const cx=(pane.x0+pane.x1)/2,cy=(pane.y0+pane.y1)/2,w=pane.x1-pane.x0
  m.board([cx,pane.y0-.018,north-.09],[w+.10,.036,.44],0xa98a60,{rough:.7,seed:.4},.010)
  m.board([cx,pane.y1+.015,north-.13],[w,.03,wall+.02],timber,{seed:.2});for(const x of [pane.x0-.015,pane.x1+.015])m.board([x,cy,north-.13],[.03,pane.y1-pane.y0,wall+.02],timber,{seed:lot(x)})
  for(const z of [door.z0-.015,door.z1+.015])m.board([east+.13,door.high/2,z],[wall+.02,door.high,.03],timber,{seed:lot(z)});m.board([east+.13,door.high+.015,(door.z0+door.z1)/2],[wall+.02,.03,door.z1-door.z0],timber,{seed:.6})
  // Iron on the roof and in the gables.
  const zinc:Look={tone:0x9ba1a3,stuff:'zinc',rough:.5,metal:.55}
  for(const s of [-1,1]) {
    const foot=s<0?north:south,l=Math.hypot(ridge-eaves,south-mid),out:P3=[0,-(south-mid)/l,-s*(ridge-eaves)/l]
    waves(m,west,east,u=>[u,eaves,foot],u=>[u,ridge,mid],[1,0,0],out,zinc)
    for(const k of [.24,.50,.76])m.board([(west+east)/2,eaves+(ridge-eaves)*k-.05,foot+(mid-foot)*k],[east-west,.055,.10],0x7a5c3c,{seed:lot(k+s),turn:[s*Math.atan2(ridge-eaves,south-mid),0,0]},.008)
    for(const x of trusses)m.board([x,(eaves+ridge)/2-.17,(foot+mid)/2],[.075,.15,l-.1],timber,{rough:.8,seed:lot(x+s*3),turn:[s*Math.atan2(ridge-eaves,south-mid),0,0]},.012)
  }
  for(const [x,o] of [[east,-1],[west,1]] as const)waves(m,north,south,u=>[x,eaves,u],u=>[x,rise(u),u],[0,0,1],[o,0,0],zinc)
  for(const x of trusses){beam([x,2.66,mid],[.12,.20,south-north],x+40);beam([x,3.95,mid],[.09,2.4,.09],x+60)}
  m.board([(west+east)/2,ridge-.13,mid],[east-west,.19,.05],timber,{seed:.77})
  // Panes that nobody opens, in the walls the lens passes by.
  const window=(x:number,z:number,s:number,tone:number,rough:number)=>{
    for(let i=0;i<3;i++)m.box([x+(i-1)*.50,2.02,z],[.44,.52,.012],{tone,stuff:'glow',rough},.002)
    for(const y of [1.72,2.32])m.board([x,y,z+s*.02],[1.62,.07,.05],0xc9c2b2,{stuff:'paint'});for(let i=0;i<4;i++)m.board([x+(i-1.5)*.50,2.02,z+s*.02],[.06,.60,.05],0xc9c2b2,{stuff:'paint'})
  }
  for(const x of lights){window(x,south-.004,-1,0xaab0cc,.62);if(x<-4)window(x,north+.004,1,0xffc489,1.5)}
  workshop(m)
}
/** What is Gummi's: his spanners by the door, the bench behind, a tyre, a drum of oil. */
function workshop(m:Make) {
  m.board([east-.03,1.62,-.86],[.03,.74,1.02],0x5f7a74,{stuff:'paint',seed:.4},.010)
  for(let i=0;i<6;i++) {
    const z=-1.26+i*.16,l=.24+.055*i,y=1.92,r=.018+.003*i,look:Look={tone:0xa9aeb1,stuff:'iron',rough:.32,metal:.9}
    m.bar([east-.06,y,z],[east-.06,y-l,z],.008+.001*i,look)
    m.add(new T.TorusGeometry(r+.006,.008,8,18).rotateY(Math.PI/2),[east-.06,y+r,z],look)
    m.add(new T.TorusGeometry(r+.006,.009,8,16,4.6).rotateZ(-.8).rotateY(Math.PI/2),[east-.06,y-l-r,z],look)
  }
  // The bench by the far wall.
  m.board([-.2,.90,south-.36],[3.0,.07,.62],0x7d6040,{seed:.3},.012);for(const x of [-1.55,1.15])for(const z of [-.60,-.12])m.board([x,.43,south+z],[.09,.87,.09],timber,{seed:lot(x+z)})
  m.board([-.2,.28,south-.36],[2.7,.04,.52],0x6f5439,{seed:.6})
  m.box([.75,1.02,south-.58],[.16,.16,.24],{tone:0x2f5a72,stuff:'rust',rough:.5},.02);m.bar([.62,1.02,south-.76],[.88,1.02,south-.76],.010,iron);m.box([-.7,1.03,south-.34],[.46,.19,.24],{tone:0xa33a28,stuff:'rust',rough:.45},.015);m.bar([-.86,1.15,south-.34],[-.54,1.15,south-.34],.010,iron)
  const tyre=(at:P3,r:number,turn:P3)=>{
    const g=new T.TorusGeometry(r,r*.30,14,40);m.add(g,at,{tone:0x232223,stuff:'plain',rough:.9,turn})
    for(let i=0;i<30;i++){const a=i/30*2*Math.PI,k=new T.BoxGeometry(.05,r*.34,r*.5);k.rotateX(i%2?.45:-.45);k.translate(r*1.27,0,0);k.rotateZ(a);m.add(k,at,{tone:0x1f1e1f,stuff:'plain',rough:.92,turn})}
  }
  tyre([2.55,.66,south-.32],.50,[-.22,0,0]);tyre([-2.7,.17,4.6],.42,[Math.PI/2,0,0])
  m.turned([-2.25,0,south-.50],[[0,0],[.285,0],[.292,.012],[.285,.03],[.285,.28],[.294,.29],[.285,.30],[.285,.58],[.294,.59],[.285,.60],[.285,.86],[.292,.875],[.28,.885],[.27,.872],[0,.870]],{tone:0x2d5f86,stuff:'rust',rough:.5},36)
}

/** A bale: its middle and which way it lies. */
const bale:readonly [number,number,number]=[.92,.36,.46]
type Bale=readonly [x:number,y:number,z:number,across?:boolean]
const layer=(n:number)=>.18+.362*n
/** Steps of hay beside the table, and behind them the winter's, up to the beams. */
const near:readonly Bale[]=[
  ...[0,1,2,3].map(n=>[-2.92+.03*lot(n),layer(n),-2.44] as const),...[0,1,2].map(n=>[-2.90+.04*lot(n+9),layer(n),-1.96] as const),...[0,1].map(n=>[-2.95+.04*lot(n+19),layer(n),-1.48] as const),[-2.88,layer(0),-.98],
  ...[0,1,2,3,4].map(n=>[-3.95+.05*lot(n+29),layer(n),-2.44] as const),...[0,1,2,3].map(n=>[-3.98+.05*lot(n+39),layer(n),-1.96] as const),...[0,1,2].map(n=>[-3.95,layer(n),-1.48] as const),...[0,1].map(n=>[-3.97,layer(n),-.98] as const),
]
export function hay(m:Make) {
  const put=([x,y,z,across]:Bale,k:number,strings:boolean)=>{
    const [l,h,d]=bale,size:P3=across?[d-.012,h,l-.012]:[l-.012,h,d-.012],turn:P3=[0,(lot(k*5.1)-.5)*.05,0]
    m.box([x,y,z],size,{tone:[0xe0b25a,0xd6a64e,0xe8be6b,0xcfa052][k%4],stuff:'hay',seed:lot(k),turn},.045)
    if(strings)for(const s of [-.23,.23])m.box(across?[x,y,z+s]:[x+s,y,z],across?[d+.004,h+.006,.012]:[.012,h+.006,d+.004],{tone:0x3c6f97,stuff:'cloth',turn},.004)
  }
  near.forEach((b,k)=>put(b,k,true))
  let k=60
  for(let n=0;n<8;n++)for(let i=0;i<9;i++){const step=n<3?0:n<6?1:2;put([-7.0-.95*step-.08*lot(k),layer(n),north+.52+i*.935,true],k++,n>1&&i>0)}
}
/** Loose straws: on the near bales, along the walls, a few where people walk. One blade, many times. */
export function straws(light:RoomLight,paint:Make) {
  const blade=new T.PlaneGeometry(.0055,1,1,3),p=blade.getAttribute('position') as T.BufferAttribute
  for(let i=0;i<p.count;i++)p.setZ(i,.16*p.getY(i)**2)
  paint.add(blade,[0,0,0],{tone:0xffffff,stuff:'plain',rough:.95})
  const n={high:3400,medium:2200,low:900}[activeGraphics().model],mesh=new T.InstancedMesh(paint.geometry(),light.paint({side:T.DoubleSide,key:'-straw'}),n),o=new T.Object3D(),tone=new T.Color(),top=near.slice(0,20)
  for(let i=0;i<n;i++) {
    const a=lot(i),b=lot(i+.37),c=lot(i*1.7+9)
    o.rotation.set(0,0,0,'XYZ')
    if(i%5<3) {
      // Straws that stand out of a bale, most of them along it.
      const [x,y,z]=top[i%top.length],side=Math.floor(3*c),u=(a-.5)*.90,v=b-.5
      if(side===0){o.position.set(x+u,y+.183,z+v*.44);o.rotation.set(Math.PI/2-.25*lot(i+4),0,Math.PI/2+(lot(i+2)-.5)*2)}
      else if(side===1){o.position.set(x+u,y+v*.34,z+.232);o.rotation.set(.35*(lot(i+4)-.2),0,Math.PI/2+(lot(i+2)-.5)*1.5)}
      else {o.position.set(x+.462,y+v*.34,z+(a-.5)*.44);o.rotation.set(0,Math.PI/2,Math.PI/2+(lot(i+2)-.5)*1.5,'YXZ')}
      o.scale.set(1,.05+.13*lot(i+8),.5)
    } else {
      // On the floor it is deepest by the hay and by the walls.
      const by=i%3
      o.position.set(by===0?-2.4+1.5*a*a:by===1?west+(east-west)*a:-5+8.2*a,.006+.012*lot(i+3),by===0?-2.6+3.4*b:by===1?(c<.5?north+.06+.6*b*b:south-.1-.9*b*b):-.6+5.4*b)
      o.rotation.set(Math.PI/2,0,6.3*lot(i+6));o.scale.set(1,.06+.15*lot(i+8),1)
    }
    o.updateMatrix();mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,tone.setHex([0xe6bd68,0xd6ab54,0xf0cd86,0xc79c4c][Math.floor(lot(i*2.3)*4)]))
  }
  mesh.name='Barn · straws';mesh.frustumCulled=false
  return mesh
}

/** Lamps on a flex along the wall over the kitchen: they stay up from one dance to the next. */
export function festoon(m:Make) {
  const y=2.115,z=north+.20,hooks=[-3.42,-1.35,1.235,2.76] as const
  for(let i=0;i+1<hooks.length;i++) {
    const a=hooks[i],b=hooks[i+1],at=(u:number):P3=>[a+(b-a)*u,y-.05*(b-a)*u*(1-u)*1.6,z],n=Math.round((b-a)/.34)
    m.pipe(Array.from({length:9},(_,k)=>at(k/8)),.0045,{tone:0x1f1c1a,stuff:'plain',rough:.6},false,18,6)
    for(let k=0;k<n;k++){const [x,q]=at((k+.5)/n);m.turned([x,q-.028,z],[[0,0],[.0105,0],[.0105,.026],[0,.030]],{tone:0x23201e,rough:.5},10);m.turned([x,q-.078,z],[[0,0],[.012,.003],[.020,.018],[.020,.028],[.011,.046],[.009,.052],[0,.053]],{tone:[0xffce83,0xffb95f,0xffd99c][(k+i)%3],stuff:'glow',rough:3.2},14)}
  }
  for(const x of hooks)m.pipe([[x,y,north+.07],[x,y+.012,north+.15],[x,y,z]],.004,iron,false,8,6)
}

/** White courses, a red roof with two hoods, red leaves on the hatch and the door. */
export function barnOutside(g:T.Group,out:Make) {
  const W=west-wall,E=east+wall,N=north-wall,S=south+wall,white:Look={tone:0xe7e5de,stuff:'plaster'},trim:Look={tone:0xf1efe8,stuff:'paint'}
  const ys=[-.12,.42,1.02,1.62,2.22,2.82,eaves+.14]
  const courses=(from:number,to:number,holes:readonly Hole[],put:(u:number,y:number,w:number,h:number)=>void)=>{
    const us=[...new Set([from,to,...holes.flatMap(h=>[h[0],h[1]])])].sort((a,b)=>a-b)
    for(let i=0;i+1<us.length;i++) {
      const u=(us[i]+us[i+1])/2,hole=holes.find(h=>u>h[0]&&u<h[1]),vs=[...new Set([...ys,...(hole?[hole[2],hole[3]]:[])])].sort((a,b)=>a-b)
      for(let j=0;j+1<vs.length;j++){const y=(vs[j]+vs[j+1])/2;if(vs[j+1]-vs[j]>.01&&!(hole&&y>hole[2]&&y<hole[3]))put(u,y,us[i+1]-us[i],vs[j+1]-vs[j]-.012)}
    }
  }
  // Plaster and red frame keep out of the plane of the openings: what one sees in there is the timber of the wall's depth.
  courses(W,E,[[pane.x0-.03,pane.x1+.03,pane.y0,pane.y1+.03]],(u,y,w,h)=>out.box([u,y,N+.02],[w,h,.04],white,.005));courses(W,E,[],(u,y,w,h)=>out.box([u,y,S-.02],[w,h,.04],white,.005))
  courses(N,S,[[door.z0-.03,door.z1+.03,-.2,door.high+.03]],(u,y,w,h)=>out.box([E-.02,y,u],[.04,h,w],white,.005));courses(N,S,[],(u,y,w,h)=>out.box([W+.02,y,u],[.04,h,w],white,.005))
  for(const x of [W,E]) {
    const s=new T.Shape();s.moveTo(-S,eaves+.10);s.lineTo(-N,eaves+.10);s.lineTo(-mid,ridge+.10);s.lineTo(-S,eaves+.10)
    const e=new T.ExtrudeGeometry(s,{depth:.04,bevelEnabled:false});e.rotateY(Math.PI/2);e.translate(x===W?x:x-.04,0,0);out.add(e,[0,0,0],white)
  }
  // Behind the boards it is dark, and below them there is concrete.
  const inner:Look={tone:0x1d1916,stuff:'plain',rough:1}
  courses(W+.05,E-.05,[[pane.x0-.03,pane.x1+.03,pane.y0-.03,pane.y1+.03]],(u,y,w,h)=>out.box([u,y,N+.055],[w,h+.014,.02],inner,.001));courses(N+.05,S-.05,[[door.z0-.03,door.z1+.03,-.2,door.high+.03]],(u,y,w,h)=>out.box([E-.055,y,u],[.02,h+.014,w],inner,.001))
  const grey:Look={tone:0x8b8983,stuff:'stone'}
  out.box([(W+E)/2,-.42,N-.01],[E-W+.10,.98,.10],grey,.02);out.box([(W+E)/2,-.42,S+.01],[E-W+.10,.98,.10],grey,.02);out.box([W-.01,-.42,mid],[.10,.98,S-N+.10],grey,.02)
  for(const [a,b] of [[N-.05,door.z0],[door.z1,S+.05]] as const)out.box([E+.01,-.42,(a+b)/2],[.10,.98,b-a],grey,.02)
  // The ramp goes on where the floor ends, no higher.
  out.box([E+.47,-.405,(door.z0+door.z1)/2],[1.5,.70,door.z1-door.z0+.5],{...grey,tone:0x9c8e74,turn:[0,0,-.07]},.03)
  for(const x of [W,E])for(const z of [N,S])out.box([x,eaves/2,z],[.13,eaves+.24,.13],trim,.01)
  // The roof.
  const over=.32,run=S-mid+over,fall=(ridge-eaves)/(south-mid),crown=ridge+.20,l=run*Math.hypot(1,fall),tilt=Math.atan(fall)
  const sheet=hasMaterial('corrugated')?libraryMaterial('corrugated',{paint:'#8f2a24'}):new T.MeshStandardMaterial({color:0x8f2a24,roughness:.6})
  for(const s of [-1,1]) {
    const b=metreUV(new T.BoxGeometry(E-W+.56,.05,l)),r=new T.Mesh(b,sheet)
    r.name='Barn · roof';r.position.set((W+E)/2,crown-fall*run/2,mid+s*run/2);r.rotation.x=s*tilt;g.add(r)
    for(const x of [W-.29,E+.29])out.board([x,crown-fall*run/2-.03,mid+s*run/2],[.035,.19,l+.04],0xefece3,{stuff:'paint',turn:[s*tilt,0,0]})
    out.box([(W+E)/2,crown-fall*run-.05,mid+s*(run-.01)],[E-W+.56,.13,.03],trim,.006)
  }
  out.box([(W+E)/2,crown+.03,mid],[E-W+.58,.05,.30],{tone:0x7f241e,stuff:'paint'},.02)
  for(const x of [-6.6,-1.4]){out.box([x,crown+.20,mid],[.86,.72,.80],{tone:0x9b9890,stuff:'stone'},.02);out.box([x,crown+.60,mid],[1.16,.09,1.10],{tone:0xa5a29a,stuff:'stone'},.02)}
  // Panes in both long walls.
  const window=(x:number,z:number,s:number)=>{
    for(let i=0;i<3;i++)out.box([x+(i-1)*.50,2.02,z],[.44,.52,.03],{tone:0x4d3519,stuff:'plain',rough:.12},.002)
    for(const y of [1.72,2.32])out.box([x,y,z+s*.015],[1.62,.07,.06],trim,.008);for(let i=0;i<4;i++)out.box([x+(i-1.5)*.50,2.02,z+s*.015],[.06,.60,.06],trim,.008)
    out.box([x,1.67,z+s*.05],[1.74,.04,.14],trim,.008)
  }
  for(const x of lights){window(x,S,1);if(x<-4)window(x,N,-1)}
  // The hatch: a frame, and two leaves thrown back on the wall.
  const cx=(pane.x0+pane.x1)/2,cy=(pane.y0+pane.y1)/2,w=pane.x1-pane.x0,h=pane.y1-pane.y0,rust:Look={tone:0x8a3022,stuff:'paint'}
  for(const x of [pane.x0-.056,pane.x1+.056])out.box([x,cy,N-.02],[.10,h+.2,.05],rust,.01);out.box([cx,pane.y1+.056,N-.02],[w+.2,.10,.06],rust,.01);out.box([cx,pane.y0-.05,N-.05],[w+.24,.06,.14],rust,.01)
  for(const s of [-1,1]) {
    const x=s<0?pane.x0-.12-w/4:pane.x1+.12+w/4
    for(let i=0;i<5;i++)out.box([x+(i-2)*w/10,cy,N-.055],[w/10-.004,h,.03],{tone:red[i%3],stuff:'paint',seed:i*.31},.005)
    for(const y of [cy-.36,cy+.36])out.box([x,y,N-.082],[w/2-.05,.10,.025],{tone:0x7b2a1d,stuff:'paint'},.006)
  }
  for(const z of [door.z0-.066,door.z1+.066])out.box([E+.02,door.high/2,z],[.05,door.high+.1,.12],trim,.01);out.box([E+.02,door.high+.066,(door.z0+door.z1)/2],[.06,.12,door.z1-door.z0+.24],trim,.01)
}
/** One leaf of the big door: from its hinge towards +z, or towards -z. */
export function leaf(m:Make,s:1|-1) {
  const w=(door.z1-door.z0)/2-.01,h=door.high-.06
  for(let i=0;i<9;i++)m.box([0,h/2+.03,s*(i+.5)*w/9],[.040,h,w/9-.004],{tone:red[i%3],stuff:'paint',seed:lot(i+3*s)},.006)
  for(const x of [-.034,.034]) {
    for(const y of [.32,h/2+.03,h-.26])m.box([x,y,s*w/2],[.028,.14,w-.05],{tone:0x7b2a1d,stuff:'paint'},.008)
    for(const [a,b] of [[.32,h/2],[h/2,h-.26]])m.box([x,(a+b)/2+.02,s*w/2],[.024,.12,Math.hypot(w-.2,b-a)],{tone:0x7b2a1d,stuff:'paint',turn:[-s*Math.atan2(b-a,w-.2),0,0]},.008)
  }
  for(const y of [.32,h-.26])m.box([-.052,y,s*.30],[.010,.05,.56],iron,.004)
  m.bar([-.075,1.0,s*(w-.12)],[-.075,1.24,s*(w-.12)],.011,iron)
}
