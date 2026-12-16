import * as T from 'three'
import { cream, Figure, type Point, type Ring } from './story-figure'

const dark=0x4a3222, flax=0xead7a5
const chestnut=0x644533, trim=0x806148, glint=0xa8845e
export const complexion=(child:boolean)=>child?0xffd4b6:0xedab8a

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
  g.computeVertexNormals()
  f.add(color,g)
}

function hair(f:Figure,child:boolean) {
  if(child) {
    f.oval(0xc9ad74,0,4.1,-3,14.6,14,12.3,0,28)
    f.oval(flax,0,10.4,-.5,14.6,8.7,13.1,0,28)
    // The ends drift a little to screen right. Feather only the last
    // centimetre so the crown still reads as soft, fine blond hair.
    const fringe=new T.PlaneGeometry(1,1,104,17)
    const p=fringe.attributes.position
    const tones:T.Color[]=[], base=new T.Color(flax), highlight=new T.Color(0xffefc8)
    for(let i=0;i<p.count;i++) {
      const a=p.getX(i)*3.43,t=p.getY(i)+.5
      const temple=T.MathUtils.smoothstep(Math.abs(a),.96,1.44)
      const tuft=Math.sin(17*a+.84*Math.sin(6*a))+.41*Math.sin(35*a)
      const edge=7.91+.37*Math.cos(6*a+.3)+.26*tuft-7.75*temple
      const y=edge+(19.27-edge)*t
      const drift=(1-temple)*(.173*(1-t)**1.7-.046+.016*Math.sin(8*a)*(1-t))
      const u=a+drift
      const flute=Math.sin(49*a+.68*Math.cos(8*a))+.46*Math.cos(26*a+Math.sin(6*a))
      const crown=Math.sqrt(Math.max(0,1-(Math.max(0,y-8.6)/10.67)**2))
      const r=crown*(1+(.0028-.0018*t)*flute-.06*Math.exp(-t*26))
      p.setXYZ(i,15.24*Math.sin(u)*r,y,14.52*Math.cos(u)*r-.7*t)
      tones.push(base.clone().lerp(highlight,.23+.17*flute+.18*t).multiplyScalar(1-.35*temple))
    }
    // A few soft wisps interrupt the fringe without changing the part.
    lock(f,0xefdbab, .46,.32,[-7.63,14,10.3],[-6.84,10.56,12.6],[-5.57,7.02,12.54])
    lock(f,0xf4e1b0,.38,.24,[-3.21,13.8,12.03],[-2.84,10.34,14.01],[-1.53,7.39,13.83])
    lock(f,0xf1dbab,.52,.24,[2.51,13.78,11.91],[3.18,10.23,13.91],[4.7,6.9,13.4])
    lock(f,0xf6e1b0,.33,.19,[6.16,13.42,11.1],[6.99,10.23,12.43],[8.19,7.56,11.83])
    // Stagger the very tips so the hairline breaks up in close-ups.
    lock(f,0xf9e8bb,.2,.23,[-5.23,12.65,12.26],[-4.46,10.1,13.74],[-3.15,7.72,13.84])
    lock(f,0xf5dfab,.25,.22,[.21,13.45,12.57],[1.11,10.6,14.25],[2.81,7.09,13.85])
    lock(f,0xefda9f,.21,.22,[4.31,12.57,12.74],[5.12,10.7,13.24],[6.58,7.24,12.78])
    fringe.computeVertexNormals()
    const colours=f.add(flax,fringe).attributes.color
    tones.forEach((tone,i)=>colours.setXYZ(i,tone.r,tone.g,tone.b))
  } else {
    const lit=0x624331,high=0x8e6646
    f.oval(dark,0,4.1,-3.4,13.9,13.9,12.1,0,28)
    f.oval(lit,0,11,-1.2,13.4,7.6,12.2,0,24)
    for(const side of [-1,1]){
      f.oval(dark,12.19*side,6.4,1.1,1.83,6.46,6.9,-side*.165)
      lock(f,trim,1.42,1.57,[12.5*side,1.5,5.47],[13*side,6,6.4],[12*side,11,4.3])
      lock(f,glint,.28,.27,[12.5*side,2,5.75],[13*side,6.14,7.9],[12.9*side,9.28,6.2])
    }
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
}

export function face(f:Figure,parent:T.Group,child:boolean,neck:number) {
  const skin=complexion(child)
  const profile:Ring[]=child?[
    [-14.9,1.8,2,3],[-14.2,5.4,6.6,2.1],[-11.8,9.16,9.3,1.2],[-8,12.33,11.9,.7],
    [-3.5,14.03,13.12,.3],[0,14.5,13.5],[5.2,14.6,13.4],[10,13.2,12.4],[15,8,8],[17,1,1],
  ]:[
    [-15.25,4.68,4.4,4.4],[-14.5,7.2,6.2,3.6],[-12.9,9.59,8.1,2.24],[-11,11,9.1,1.8],[-7,12.8,11,.8],
    [-3.13,13.32,12.18,.4],[-1,13.19,12.35,.18],[4,13.2,12.4],[10,12.65,11.2],[14,9,8],[16,2,2],
  ]
  const skull=f.loft(skin,profile,0,44)
  const {position,color}=skull.attributes
  const tint=new T.Color(), blush=new T.Color(child?0xff8f7b:0xe67a56), shadow=new T.Color(0xde8c68)
  for(let i=0;i<position.count;i++) {
    const x=Math.abs(position.getX(i)),y=position.getY(i),z=position.getZ(i)
    const cheek=Math.exp(-((x-8)**2/13+(y+3.23)**2/10))*Math.max(0,z/10)
    tint.setHex(skin).lerp(blush,child?.54*cheek:cheek)
    if(!child) tint.lerp(shadow,T.MathUtils.smoothstep(-y+x*.4,11,16))
    color.setXYZ(i,tint.r,tint.g,tint.b)
  }
  for(const s of [-1,1]) {
    const x=(child?14.29:12.9)*s
    f.oval(skin,x,-2.5,.2,2.99,4.37,2,-.24*s)
    f.oval(0xe98870,x+.65*s,-2.5,1.64,1.58,2.4,.49)
  }
  hair(f,child)
  if(!child) {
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
    f.loft(skin,[[-5,1.8,1.75,12.71],[-4.12,2.24,2.64,12.65],
      [-2.9,1.9,2.5,12.35],[1.7,1.34,1.54,11.62],[2.44,1,.8,11.61]],0,20)
    for(const side of [-1,1])f.oval(0xe29a7a,1.6*side,-4.56,12.41,1.07,.85,1.47)
  }
  f.oval(child?0xfac29f:0xe49c7d,0,-4.28,child?13:13.39,child?1.63:2.14,child?1.17:1.43,child?1.48:2.22)
  // The smile is static. Eye contact and gestures carry the exchange.
  // Follow the changing radius of the cheek instead of leaving the
  // corners of the grin floating away from the face in three-quarter view.
  const width=child?4.93:5.88
  function smile(tint:number,span:number,upper:number,lower:number,offset:number,centre=0) {
    const strip=new T.PlaneGeometry(1,1,centre?12:32,6)
    const p=strip.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=centre+p.getX(i)*2*span
      const round=centre?.17*(p.getX(i)*2)**6:0
      const y=(child?-6.75:-6.79)+.037*x-T.MathUtils.lerp(lower-round,upper,p.getY(i)+.5)*(1-(x/width)**2)
      const row=profile.findIndex(r=>r[0]>y)
      const [a,w0,d0,z0=0]=profile[row-1], [b,w1,d1,z1=0]=profile[row]
      const k=(y-a)/(b-a), r=w0+k*(w1-w0)
      const z=(d0+k*(d1-d0))*Math.sqrt(1-(x/r)**2)+z0+k*(z1-z0)
      p.setXYZ(i,x,y,z+offset)
    }
    strip.computeVertexNormals()
    f.add(tint,strip)
  }
  smile(0x76332f,width,child?.5:.65,child?2.64:3.61,.25)
  // Both have a centre gap. Shape each side as one continuous arc
  // so no extra gaps appear at small sizes or in three-quarter view.
  const halfGap=child?.162:.137, span=width*.82
  for(const side of [-1,1])
    smile(cream,(span-halfGap)/2,child?.77:.92,child?1.61:2.12,.41,(span+halfGap)/2*side)
  smile(child?0xed7e7b:0xd8766d,child?2.18:3.02,child?2.14:3.01,child?2.38:3.39,.4)
  const pivot=f.joint(parent,'Head',0,neck,0)
  if(child)pivot.scale.x=.928
  const head=pivot.children[0]
  head.position.y=13
  const eyes=[-1,1].map(s=>{
    const x=(child?5.61:5)*s, z=child?12.38:11.54
    const w=child?2.42:2.64,h=1.06,depth=child?.45:1
    // A lifted lower lid curves the eye into a crescent. Keep the
    // outline and whites on the blink joint and let the pupils track.
    for(const [tint,dy,dz,rx,ry,rz] of [
      [child?0x535360:0x5b3c30,.11,0,w+.076,h+.12,.83],
      [0xfff9e8,0,.15,w,h,.93],
    ]) {
      const g=f.oval(tint,0,dy,dz*depth,rx,ry,rz*depth,0,24)
      const p=g.attributes.position
      for(let i=0;i<p.count;i++) {
        const u=p.getX(i)/w
        p.setY(i,p.getY(i)-(child?.34:.61)*u*u-.14*u*s)
      }
      g.computeVertexNormals()
    }
    const eye=f.joint(pivot,'Eye',x,13,z)
    eye.rotation.y=.365*s
    const r=child?1.18:1.13,shine=r*(child?.19:.226)
    const layers=[
      f.oval(0x1a354c,0,0,0,r,r*.85,.28,0,24),
      f.oval(child?0x62abd9:0x7f99ab,0,-.05,.12,r*.85,r*.72,.26,0,24),
      f.oval(0x101729,0,.1,.29,r*.56,r*.58,.25,0,24),
      f.oval(0xffffff,-.29*r,.34*r,.55,shine,shine,.12),
    ]
    // The eyes turn out with the cheeks. Bring the gaze slightly inward
    // and flatten the iris layers with the whites, leaving the tracking pivot intact.
    const irisZ=.93
    if(child) for(const layer of layers)
      layer.scale(1,1,depth).translate(-.22*s,-.10,(depth-1)*irisZ)
    const iris=f.joint(eye,'Iris',0,0,irisZ)
    const browColor=child?0xdab682:0x704934
    const thickness=child?.27:.36
    f.line(browColor,thickness,[-w*s,.05,.35],[0,.32,0],[w*s,-.24,-.79])
    f.oval(browColor,-w*s,.05,.35,thickness,thickness,thickness)
    f.oval(browColor,w*s,-.24,-.79,thickness,thickness,thickness)
    const brow=f.joint(pivot,'Brow',x,13+h+(child?.94:1.69),z+.34)
    brow.rotation.y=.32*s
    return {eye,iris,brow,s,rest:brow.position.y}
  })
  return {pivot,eyes}
}
