import * as T from 'three'
import { coral, gold, ink, sea, snow, type Point } from './race-festival-kit'

// Use the palette of the paper mobiles at the start of the valley.
// A flat colour on each fold keeps the thin paper readable in the rain.
export class Paper {
  private readonly vertices:number[]=[]
  private readonly paint:number[]=[]
  private readonly colour=new T.Color()
  private readonly point=new T.Vector3()
  readonly frame=new T.Matrix4()

  get count() { return this.vertices.length/3 }

  face(hex:number,a:Point,b:Point,c:Point) {
    const {r,g,b:blue}=this.colour.setHex(hex)
    for(const v of [a,b,c]){
      const p=this.point.set(...v).applyMatrix4(this.frame)
      this.vertices.push(p.x,p.y,p.z)
      this.paint.push(r,g,blue)
    }
  }

  panel(hex:number,a:Point,b:Point,c:Point,d:Point) {
    this.face(hex,a,b,c)
    this.face(hex,a,c,d)
  }

  finish() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.paint,3))
    return g
  }
}

const frost=0xc8efff, shade=0x81b2d8, white=0xffffff

// Bow the paper along a stiff keel. The black cap, hot red bill and
// deeply forked tail echo the much larger festival terns.
function body(p:Paper) {
  for(const side of [-1,1]){
    const v=(x:number,y:number,z:number):Point=>[x*side,y,z]
    const throat=v(0,-.23,-1.06),breast=v(0,-.54,-.14),rump=v(0,.04,1.42)
    const cheek=v(.43,.18,-.99),neck=v(.33,.24,-.58),hip=v(.48,.02,.26)
    const crown=v(0,.78,-1.02),back=v(0,.44,.13),brow=v(0,.46,-1.44)
    p.face(white,throat,cheek,neck)
    p.face(snow,neck,breast,throat)
    p.face(frost,breast,neck,hip)
    p.face(shade,breast,hip,rump)
    p.face(white,neck,hip,back)
    p.face(frost,hip,back,rump)
    p.face(ink,crown,brow,cheek)
    p.face(0x243654,crown,cheek,neck)
    p.face(ink,crown,neck,back)
    p.panel(snow,brow,cheek,throat,v(0,.08,-1.39))
    // A cream ring and one pin of reflected light survive a side view.
    const eye=(i:number,r:number,z:number):Point=>{
      const angle=i*Math.PI/4,dy=r*Math.cos(angle),dz=r*Math.sin(angle)
      return v(.414+z-.46*dy+.13*dz,.286+dy,-1.024+dz)
    }
    for(let i=0;i<8;i++){
      p.panel(snow,eye(i,.119,0),eye(i+1,.119,0),eye(i+1,.079,.012),eye(i,.079,.012))
      p.face(ink,eye(i,.079,.012),eye(i+1,.079,.012),eye(0,0,.025))
    }
    p.face(white,eye(0,.062,.032),eye(6,.048,.032),eye(0,.006,.032))
    const bill=v(0,.08,-2.12),hinge=v(.28,.23,-1.22)
    p.face(coral,brow,hinge,bill)
    p.face(0xc92931,hinge,v(0,.02,-1.32),bill)
    const barb=v(1.22,.74,2.61),fork=v(.18,.01,1.02),edge=v(.39,-.03,.51)
    const quill=v(.78,.15,1.78)
    p.face(snow,edge,fork,barb)
    p.face(white,edge,barb,quill)
    p.face(shade,fork,quill,barb)
    p.face(gold,v(.76,.16,1.81),v(.82,.36,2.09),barb)
  }
}

function wings(p:Paper) {
  for(const side of [-1,1]){
    const v=(x:number,y:number,z:number):Point=>[side*x,y,z]
    const shoulder=v(.27,.13,-.53),root=v(.27,.13,.62)
    const wrist=v(1.64,1.03,-1.07),fold=v(1.64,.92,-.25),elbow=v(1.64,.64,.78)
    const front=v(2.64,.52,-.65),mid=v(2.64,.41,.05),hem=v(2.64,.08,.8)
    const tip=v(3.62,-.31,.82)
    p.face(snow,shoulder,wrist,fold)
    p.face(white,shoulder,fold,root)
    p.face(frost,root,fold,elbow)
    p.panel(white,wrist,front,mid,fold)
    p.panel(frost,fold,mid,hem,elbow)
    p.face(white,front,tip,mid)
    p.face(ink,mid,tip,hem)
    // A hem of dark primaries beneath the white leading edge.
    const ribs=[root,v(.91,.33,.72),elbow,v(2.14,.36,.79),hem,v(3.1,-.11,.8),tip]
    for(let i=0;i<6;i++){
      const a=ribs[i],b=ribs[i+1]
      const end:Point=[b[0]+.08*side,b[1]-(i===5?.04:.31),b[2]+(i===5?.04:.48)]
      p.face(i===0?shade:i<3?white:ink,a,b,end)
      if(i<5)p.face(i<2?frost:i===2?sea:0x415e89,a,end,[a[0],a[1]-.12,a[2]+.23])
    }
    p.face(gold,wrist,front,v(2.65,.44,-.28))
    p.face(coral,v(2.65,.44,-.28),front,tip)
  }
}

// Two folded gold streamers are cut from the same sheet. Show only
// their last range of vertices when a recorded boost is running.
function wake(p:Paper) {
  // Spread down and out below the wing silhouette. A long straight
  // streamer is almost invisible from the chasing car.
  for(const side of [-1,1]){
    const folds=[
      [.9,.42,2.18,.12],[1.64,.15,3.34,.32],[2.18,-.82,4.55,.4],
      [2.74,-1.42,5.6,.28],[3.54,-1.74,6.91,0],
    ]
    const v=(i:number,k:number):Point=>{
      const [x,y,z,w]=folds[i]
      return [side*(x+k*w*.55),y+k*w,z+(k?0:w*.5)]
    }
    for(let i=0;i<4;i++){
      p.panel(i===2?gold:0xffe16c,v(i,0),v(i,1),v(i+1,1),v(i+1,0))
      p.panel(i===2?0xff8c12:gold,v(i,-1),v(i,0),v(i+1,0),v(i+1,-1))
    }
  }
}

export function paperTern() {
  const p=new Paper()
  body(p)
  const shoulders=p.count
  wings(p)
  const end=p.count
  wake(p)
  const geometry=p.finish()
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),8)
  const pos=geometry.getAttribute('position') as T.BufferAttribute
  pos.setUsage(T.DynamicDrawUsage)
  const rest=pos.array.slice()
  let previous=NaN
  // Rotate the upper wing at the shoulder and let the outer primaries
  // follow one short beat later. Shared folds stay joined on both arcs.
  function pose(beat:number,boost:boolean) {
    geometry.setDrawRange(0,boost?pos.count:end)
    if(beat===previous)return
    previous=beat
    const arm=.29*Math.sin(beat),hand=arm+.22*Math.sin(beat-.82)
    const ca=Math.cos(arm),sa=Math.sin(arm),ch=Math.cos(hand),sh=Math.sin(hand)
    const wristX=.27+1.37*ca-.79*sa,wristY=.13+1.37*sa+.79*ca
    for(let i=shoulders;i<end;i++){
      const x=rest[3*i],side=Math.sign(x),y=rest[3*i+1]
      const u=Math.abs(x)-1.64,v=y-.92
      const outer=u>0,cs=outer?ch:ca,sn=outer?sh:sa
      pos.setXY(i,side*(wristX+u*cs-v*sn),wristY+u*sn+v*cs)
    }
    pos.needsUpdate=true
  }
  return {geometry,pose}
}
