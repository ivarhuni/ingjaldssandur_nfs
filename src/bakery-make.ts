import * as T from 'three'
import { Stuff, type StuffName } from './bakery-light'

// Joinery, turning and smithing for the bakehouse: every edge is rounded, since
// the lens stands an arm's length away. Everything ends in one mesh with a
// colour, what it is made of, and its own place in metres for the pattern.

export type P3=readonly [number,number,number]
export interface Look {
  tone:number, stuff?:StuffName, rough?:number, metal?:number
  /** Which way the grain runs, for wood: 0 x, 1 y, 2 z. */
  grain?:0|1|2
  turn?:P3
  /** A point of its own for the pattern, so that no two boards are the same. */
  seed?:number
}
const roughOf:Partial<Record<StuffName,number>>={paint:.55,wood:.62,iron:.55,copper:.3,enamel:.14,glow:1,rust:.5}
let boards=0
const euler=new T.Euler(),matrix=new T.Matrix4(),quat=new T.Quaternion(),one=new T.Vector3(1,1,1),spot=new T.Vector3(),nm=new T.Matrix3(),tint=new T.Color()

export class Make {
  private readonly position:number[]=[]
  private readonly normal:number[]=[]
  private readonly color:number[]=[]
  private readonly stuff:number[]=[]
  private readonly place:number[]=[]
  private readonly index:number[]=[]
  get empty() { return !this.index.length }

  /** Any geometry. tones colours a vertex by its row or place. */
  add(g:T.BufferGeometry,at:P3,look:Look,tones?:(x:number,y:number,z:number)=>number|undefined) {
    const {stuff='paint',grain=0,turn=[0,0,0]}=look,seed=look.seed??(++boards*.61803)%1
    const p=g.getAttribute('position'),n=g.getAttribute('normal'),own=g.getAttribute('place'),base=this.position.length/3
    matrix.compose(spot.set(...at),quat.setFromEuler(euler.set(...turn)),one)
    nm.getNormalMatrix(matrix)
    const kind=Stuff[stuff],rough=look.rough??roughOf[stuff]??.8,w=stuff==='wood'?grain+Math.min(.999,Math.max(.001,seed)):seed
    // Two of the axes shift with every board, so its rings are its own.
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      spot.set(x,y,z).applyMatrix4(matrix);this.position.push(spot.x,spot.y,spot.z)
      const wx=spot.x,wy=spot.y,wz=spot.z
      spot.set(n.getX(i),n.getY(i),n.getZ(i)).applyMatrix3(nm).normalize();this.normal.push(spot.x,spot.y,spot.z)
      tint.setHex(tones?.(x,y,z)??look.tone);this.color.push(tint.r,tint.g,tint.b)
      this.stuff.push(kind,rough,look.metal??0,w)
      if(own)this.place.push(own.getX(i),own.getY(i),own.getZ(i))
      else if(stuff==='wood')this.place.push(x,y,z)
      else this.place.push(wx,wy,wz)
    }
    const ix=g.index
    if(ix)for(let i=0;i<ix.count;i++)this.index.push(base+ix.getX(i))
    else for(let i=0;i<p.count;i++)this.index.push(base+i)
    return this
  }
  /** A box by its middle and full size, with rounded edges. */
  box(at:P3,size:P3,look:Look,round=.006) { return this.add(roundBox(size,Math.min(round,Math.min(...size)*.45)),at,look) }
  /** A board along x, y or z: the grain follows its longest side. */
  board(at:P3,size:P3,tone:number,look:Partial<Look>={},round=.005) {
    const grain=(size[0]>=size[1]&&size[0]>=size[2]?0:size[1]>=size[2]?1:2) as 0|1|2
    return this.box(at,size,{tone,stuff:'wood',grain,...look},round)
  }
  /** Turned about the upright: rows of [radius, height]. */
  turned(at:P3,rows:readonly (readonly [number,number])[],look:Look,sides=36,tones?:(x:number,y:number,z:number)=>number|undefined) {
    return this.add(lathe(rows,sides),at,look,tones)
  }
  /** A bar between two places. */
  bar(a:P3,b:P3,r:number,look:Look,r2=r,sides=12) {
    const A=new T.Vector3(...a),B=new T.Vector3(...b),along=B.clone().sub(A),l=along.length()
    const g=lathe([[0,0],[r*.86,0],[r,Math.min(.1*l,r*.2)],[r2,l-Math.min(.1*l,r2*.2)],[r2*.86,l],[0,l]],sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),along.normalize()))
    return this.add(g,a,look)
  }
  /** A pipe along a line. */
  pipe(points:readonly P3[],r:number,look:Look,closed=false,steps=points.length*8,sides=10) {
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed)
    return this.add(new T.TubeGeometry(curve,steps,r,sides,closed),[0,0,0],look)
  }
  geometry() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.position,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.color,3))
    g.setAttribute('stuff',new T.Float32BufferAttribute(this.stuff,4))
    g.setAttribute('place',new T.Float32BufferAttribute(this.place,3))
    g.setIndex(this.position.length/3>65535?new T.Uint32BufferAttribute(this.index,1):new T.Uint16BufferAttribute(this.index,1))
    g.computeBoundingSphere();g.computeBoundingBox()
    return g
  }
  mesh(material:T.Material,name:string) {
    const m=new T.Mesh(this.geometry(),material)
    m.name=name
    return m
  }
}

export function roundBox([w,h,d]:P3,b:number) {
  const half=[w/2,h/2,d/2],position:number[]=[],normal:number[]=[],index:number[]=[]
  for(let axis=0;axis<3;axis++)for(const s of [-1,1]) {
    const u=(axis+1)%3,v=(axis+2)%3,base=position.length/3
    const row=(q:number,i:number)=>i===0?-half[q]:i===1?-half[q]+b:i===2?half[q]-b:half[q]
    for(let j=0;j<4;j++)for(let i=0;i<4;i++) {
      const p=[0,0,0];p[axis]=s*half[axis];p[u]=row(u,i);p[v]=row(v,j)
      const inner=p.map((x,k)=>Math.max(b-half[k],Math.min(half[k]-b,x))),away=p.map((x,k)=>x-inner[k]),l=Math.hypot(...away)||1
      for(let k=0;k<3;k++){position.push(inner[k]+away[k]/l*b);normal.push(away[k]/l)}
    }
    for(let j=0;j<3;j++)for(let i=0;i<3;i++) {
      const a=base+4*j+i
      if(s>0)index.push(a,a+1,a+5,a,a+5,a+4)
      else index.push(a,a+5,a+1,a,a+4,a+5)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setIndex(index)
  return g
}
/** Smooth where the outline bends gently, sharp where it turns by more than half a right angle. */
export function lathe(rows:readonly (readonly [number,number])[],sides=36) {
  const position:number[]=[],normal:number[]=[],index:number[]=[],n=rows.length
  const slope=(i:number)=>{const [a,b]=rows[i],[c,d]=rows[i+1],l=Math.hypot(c-a,d-b)||1;return [(d-b)/l,-(c-a)/l]}
  const rings:{r:number,y:number,n:number[]}[]=[]
  const bands:[number,number][]=[]
  for(let i=0;i<n-1;i++) {
    const own=slope(i),before=i>0?slope(i-1):own,after=i<n-2?slope(i+1):own
    const soft=(a:number[],b:number[])=>{const k=a[0]*b[0]+a[1]*b[1];if(k<.7)return b;const s=[a[0]+b[0],a[1]+b[1]],l=Math.hypot(...s);return [s[0]/l,s[1]/l]}
    bands.push([rings.length,rings.length+1])
    rings.push({r:rows[i][0],y:rows[i][1],n:soft(before,own)},{r:rows[i+1][0],y:rows[i+1][1],n:soft(after,own)})
  }
  for(const {r,y,n:[a,b]} of rings)for(let s=0;s<=sides;s++) {
    const t=s/sides*Math.PI*2,c=Math.cos(t),q=Math.sin(t)
    position.push(r*c,y,r*q);normal.push(a*c,b,a*q)
  }
  const w=sides+1
  for(const [a,b] of bands)for(let s=0;s<sides;s++) {
    const i=a*w+s,j=b*w+s
    index.push(i,j,j+1,i,j+1,i+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setIndex(index)
  return g
}
