import { fastNormals } from './fast-normals'
import * as T from 'three'
import { cream, Figure, type Point, type Ring } from './story-figure'

const dark=0x4a3222
const chestnut=0x644533, trim=0x806148, glint=0xa8845e
export const complexion=(child:boolean)=>child?0xf7c49e:0xedab8a

// A swept lock has a wide root and tapers to a raised tip. Rotate each
// section about the tangent so the forelock follows the brow in profile.
function lock(f:Figure,color:number,w:number,d:number,...points:Point[]) {
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  const g=new T.TubeGeometry(path,12,1,10)
  const p=g.attributes.position
  for(let i=0;i<=12;i++) {
    const t=i/12, centre=path.getPointAt(t), tangent=path.getTangentAt(t)
    const up=new T.Vector3(-tangent.y,tangent.x,0).normalize()
    const out=new T.Vector3().crossVectors(tangent,up)
    const k=.015+Math.pow(Math.sin(Math.PI*(.21+.79*t)),.66)
    for(let j=0;j<=10;j++) {
      const a=j*Math.PI/5
      const v=centre.clone().addScaledVector(up,-w*k*Math.cos(a)).addScaledVector(out,d*k*Math.sin(a))
      p.setXYZ(i*11+j,v.x,v.y,v.z)
    }
  }
  fastNormals(g)
  f.add(color,g)
}

function hair(f:Figure,hat?:'hardHat') {
  const lit=0x624331,high=0x8e6646
  f.oval(dark,0,4.1,-3.4,13.9,13.9,12.1,0,28)
  f.oval(lit,0,11,-1.2,13.4,7.6,12.2,0,24)
  for(const side of [-1,1]){
    f.oval(dark,12.19*side,6.4,1.1,1.83,6.46,6.9,-side*.165)
    lock(f,trim,1.42,1.57,[12.5*side,1.5,5.47],[13*side,6,6.4],[12*side,11,4.3])
    lock(f,glint,.28,.27,[12.5*side,2,5.75],[13*side,6.14,7.9],[12.9*side,9.28,6.2])
  }
  if(hat)return
  // The quiff sweeps up in broad overlapping locks with fine ends
  // above the part. Keep the forehead clear of the short side hair.
  lock(f,dark,3.45,3.57,[-11.8,8.8,3.9],[-6.3,12.69,9.1],[4,13.26,10.5],[12.5,14.6,4])
  lock(f,chestnut,3.22,3.23,[-12,9.1,5],[-7.9,14.1,8.9],[1,16.1,8.6],[8.27,19.61,3.2])
  lock(f,lit,2.9,2.86,[-7.2,11.42,9.44],[-1.95,14.68,11.65],[5.83,16.2,9.5],[9.7,19.2,4])
  lock(f,chestnut,2.45,2.37,[1.7,11.92,11.49],[6.5,13.5,10.6],[10.5,15.2,7.6],[11.46,17.9,2.2])
  lock(f,lit,1.6,1.9,[7.2,11.4,8.6],[11.52,12.52,6.9],[13.64,15.2,3.98])
  lock(f,high,.38,.52,[-11,10.87,8.25],[-8.4,14.15,12.08],[-2.56,16.9,11.42],[3.38,18.84,7.52])
  lock(f,high,.47,.48,[-4.8,12.5,12.35],[-1.76,14.7,14.48],[4.54,16.02,12.78],[8.82,18.71,7])
  lock(f,high,.32,.45,[3.71,11.94,12.61],[7.3,13.58,12.94],[10.61,15.36,9.45],[11.27,17.4,4.54])
}

// Jói's face. Aron's head is built in story-aron-head.ts.
export function face(f:Figure,parent:T.Group,neck:number,hat?:'hardHat') {
  const skin=complexion(false)
  const profile:Ring[]=[
    [-15.25,4.68,4.4,4.4],[-14.5,7.2,6.2,3.6],[-12.9,9.59,8.1,2.24],[-11,11,9.1,1.8],[-7,12.8,11,.8],
    [-3.13,13.32,12.18,.4],[-1,13.19,12.35,.18],[4,13.2,12.4],[10,12.65,11.2],[14,9,8],[16,2,2],
  ]
  const skull=f.of('skin',()=>f.loft(skin,profile,0,44))
  const {position,color}=skull.attributes
  const tint=new T.Color(), blush=new T.Color(0xe67a56), shadow=new T.Color(0xde8c68)
  for(let i=0;i<position.count;i++) {
    const x=Math.abs(position.getX(i)),y=position.getY(i),z=position.getZ(i)
    const cheek=Math.exp(-((x-8)**2/13+(y+3.23)**2/10))*Math.max(0,z/10)
    tint.setHex(skin).lerp(blush,cheek)
    tint.lerp(shadow,T.MathUtils.smoothstep(-y+x*.4,11,16))
    color.setXYZ(i,tint.r,tint.g,tint.b)
  }
  for(const s of [-1,1]) {
    const x=12.9*s
    f.of('skin',()=>{
      f.oval(skin,x,-2.5,.2,2.99,4.37,2,-.24*s)
      f.oval(0xe98870,x+.65*s,-2.5,1.64,1.58,2.4,.49)
    })
  }
  f.of('hair',()=>hair(f,hat))
  // Place the sun lines directly against the head surface so all
  // three-quarter camera angles hold the same expression.
  function point(x:number,y:number):Point {
    const row=profile.findIndex(r=>r[0]>y)
    const [a,w,d,z=0]=profile[row-1],[b,u,e,q=0]=profile[row]
    const t=(y-a)/(b-a)
    return [x,y,z+(q-z)*t+(d+(e-d)*t)*Math.sqrt(1-(x/(w+(u-w)*t))**2)]
  }
  for(const side of [-1,1]){
    f.line(0xab6853,.138,point(7.46*side,-.36),point(8.66*side,-.81),point(9.8*side,-.98))
    f.line(0xb76955,.127,point(7.4*side,-.57),point(8.36*side,-1.32),point(9*side,-1.5))
    f.line(0xcd8464,.134,point(3.74*side,-1.45),point(5.84*side,-1.64),point(7.46*side,-1.03))
    f.line(0xb36752,.154,point(3.85*side,-4.93),point(5.75*side,-5.9),point(6.79*side,-7.38),point(6.97*side,-8.63))
  }
  for(const y of [5.75,7.12,8.32]) {
    const line:Point[]=[]
    for(let i=-7;i<=7;i+=2)line.push(point(i,y+.31*(i/7)**2+.11*Math.sin(i*.7+y)))
    f.line(0xc98067,.117,...line)
  }
  f.of('skin',()=>{
    f.loft(skin,[[-5,1.8,1.75,12.71],[-4.12,2.24,2.64,12.65],
      [-2.9,1.9,2.5,12.35],[1.7,1.34,1.54,11.62],[2.44,1,.8,11.61]],0,20)
    for(const side of [-1,1])f.oval(0xe29a7a,1.6*side,-4.56,12.41,1.07,.85,1.47)
    f.oval(0xe49c7d,0,-4.28,13.39,2.14,1.43,2.22)
  })
  // The smile is static. Eye contact and gestures carry the exchange.
  // Follow the changing radius of the cheek instead of leaving the
  // corners of the grin floating away from the face in three-quarter view.
  const width=5.88
  function smile(tint:number,span:number,upper:number,lower:number,offset:number,centre=0) {
    const strip=new T.PlaneGeometry(1,1,centre?12:32,6)
    const p=strip.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=centre+p.getX(i)*2*span
      const round=centre?.17*(p.getX(i)*2)**6:0
      const y=-6.79+.037*x-T.MathUtils.lerp(lower-round,upper,p.getY(i)+.5)*(1-(x/width)**2)
      const row=profile.findIndex(r=>r[0]>y)
      const [a,w0,d0,z0=0]=profile[row-1], [b,w1,d1,z1=0]=profile[row]
      const k=(y-a)/(b-a), r=w0+k*(w1-w0)
      const z=(d0+k*(d1-d0))*Math.sqrt(1-(x/r)**2)+z0+k*(z1-z0)
      p.setXYZ(i,x,y,z+offset)
    }
    fastNormals(strip)
    f.add(tint,strip)
  }
  smile(0x76332f,width,.65,3.61,.25)
  // A centre gap. Shape each side as one continuous arc so no extra
  // gaps appear at small sizes or in three-quarter view.
  const halfGap=.137, span=width*.82
  for(const side of [-1,1])
    smile(cream,(span-halfGap)/2,.92,2.12,.41,(span+halfGap)/2*side)
  smile(0xd8766d,3.02,3.01,3.39,.4)
  const pivot=f.joint(parent,'Head',0,neck,0)
  const head=pivot.children[0]
  head.position.y=13
  const eyes=[-1,1].map(s=>{
    const x=5*s, z=11.54
    const w=2.64,h=1.06
    // A lifted lower lid curves the eye into a crescent. Keep the
    // outline and whites on the blink joint and let the pupils track.
    for(const [tint,dy,dz,rx,ry,rz] of [
      [0x5b3c30,.11,0,w+.076,h+.12,.83],
      [0xfff9e8,0,.15,w,h,.93],
    ]) {
      const g=f.oval(tint,0,dy,dz,rx,ry,rz,0,24)
      const p=g.attributes.position
      for(let i=0;i<p.count;i++) {
        const u=p.getX(i)/w
        p.setY(i,p.getY(i)-.61*u*u-.14*u*s)
      }
      fastNormals(g)
    }
    const eye=f.joint(pivot,'Eye',x,13,z)
    eye.rotation.y=.365*s
    const r=1.13,shine=r*.226
    f.oval(0x1a354c,0,0,0,r,r*.85,.28,0,24)
    f.oval(0x7f99ab,0,-.05,.12,r*.85,r*.72,.26,0,24)
    f.oval(0x101729,0,.1,.29,r*.56,r*.58,.25,0,24)
    f.oval(0xffffff,-.29*r,.34*r,.55,shine,shine,.12)
    const iris=f.joint(eye,'Iris',0,0,.93)
    const browColor=0x704934, thickness=.36
    f.line(browColor,thickness,[-w*s,.05,.35],[0,.32,0],[w*s,-.24,-.79])
    f.oval(browColor,-w*s,.05,.35,thickness,thickness,thickness)
    f.oval(browColor,w*s,-.24,-.79,thickness,thickness,thickness)
    const brow=f.joint(pivot,'Brow',x,13+h+1.69,z+.34)
    brow.rotation.y=.32*s
    return {eye,iris,brow,s,rest:brow.position.y}
  })
  return {pivot,eyes}
}
