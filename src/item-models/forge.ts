import * as T from 'three'
import type { Paint } from './paints'

// The workshop the items come out of: a lathe, a press, a pipe bender and a
// box of bolts. Every shape is drawn into one indexed surface with smooth
// normals and rolled edges, and each corner knows its paint, its grain and
// how far an edge has been handled (coat.ts). A forge draws a thing twice:
// near, with everything on it, and light, for the distance and Low.

export type Point = readonly [number,number,number]
/** [distance along the axis, radius, paint of the strip before it, roll of the edge here]. */
export type Cut = readonly [z:number, r:number, paint?:Paint|0, roll?:number]
export type Spot = readonly [number,number]
const tau = Math.PI*2
const clamp = (v:number, a:number, b:number) => v<a ? a : v>b ? b : v

export interface Shape {
  position:number[]
  normal:number[]
  /** Colour, then roughness, metalness, own light, and room for the baked shade. */
  color:number[]
  coat:number[]
  /** Kind of grain, two lengths along the surface in metres, wear of an edge. */
  grain:number[]
  index:number[]
}

/** Points on part of a circle: arc(z, r, radius, from, to) turns a corner of a profile. */
export function arc(z:number, r:number, radius:number, from:number, to:number, steps=5, paint?:Paint):Cut[] {
  return Array.from({length:steps+1},(_,i)=>{
    const a=from+(to-from)*i/steps
    return [z+radius*Math.cos(a),Math.max(0,r+radius*Math.sin(a)),paint] as const
  })
}

export class Forge {
  readonly shape:Shape = {position:[],normal:[],color:[],coat:[],grain:[],index:[]}
  private frame = new T.Matrix4()
  private flip = false
  private count = 0
  private readonly tints = new Map<Paint,T.Color>()

  constructor(
    /** Everything on it, or only what shows from afar. */
    readonly near:boolean, private readonly swap:(paint:Paint)=>Paint = p=>p) {}

  // ---- Where the next piece goes ------------------------------------------

  within(place:T.Matrix4, draw:()=>void) {
    const before=this.frame, flipped=this.flip
    this.frame=before.clone().multiply(place)
    this.flip=this.frame.determinant()<0
    draw()
    this.frame=before
    this.flip=flipped
  }
  /** Moved, and turned about X, Y and Z in radians. */
  at([x,y,z]:Point, draw:()=>void, [a,b,c]:Point=[0,0,0]) {
    this.within(new T.Matrix4().makeRotationFromEuler(new T.Euler(a,b,c,'YXZ')).setPosition(x,y,z),draw)
  }
  /** Its own Z along a direction. */
  facing(at:Point, along:Point, draw:()=>void, roll=0) {
    const turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...along).normalize())
    if(roll)turn.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),roll))
    this.within(new T.Matrix4().makeRotationFromQuaternion(turn).setPosition(...at),draw)
  }
  /** Once as it is and once as in a mirror, left for right. */
  both(draw:(side:1|-1)=>void) {
    draw(1)
    this.within(new T.Matrix4().makeScale(-1,1,1),()=>draw(-1))
  }
  around(n:number, draw:(i:number)=>void, phase=0) {
    for(let i=0;i<n;i++)this.within(new T.Matrix4().makeRotationZ(phase+i*tau/n),()=>draw(i))
  }

  // ---- Corners ------------------------------------------------------------

  private vertex(paint:Paint, x:number, y:number, z:number, nx:number, ny:number, nz:number, u=0, v=0, wear=0) {
    const e=this.frame.elements, s=this.shape
    s.position.push(e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14])
    const a=e[0]*nx+e[4]*ny+e[8]*nz, b=e[1]*nx+e[5]*ny+e[9]*nz, c=e[2]*nx+e[6]*ny+e[10]*nz, l=Math.hypot(a,b,c) || 1
    s.normal.push(a/l,b/l,c/l)
    const real=this.swap(paint)
    let tint=this.tints.get(real)
    if(!tint)this.tints.set(real,tint=new T.Color(real.hex))
    s.color.push(tint.r,tint.g,tint.b)
    s.coat.push(real.rough,real.metal,real.glow ?? 0,1)
    s.grain.push(real.grain ?? 0,u,v,wear)
    return this.count++
  }
  private triangle(a:number, b:number, c:number) {
    if(this.flip)this.shape.index.push(a,c,b)
    else this.shape.index.push(a,b,c)
  }
  /** A skin between two rows of corners that start at a and b, n steps long; tips are closed ends. */
  private skin(a:number, b:number, n:number, tipA=false, tipB=false) {
    for(let i=0;i<n;i++){
      if(!tipA)this.triangle(a+i,a+i+1,b+i+1)
      if(!tipB)this.triangle(a+i,b+i+1,b+i)
    }
  }

  // ---- The lathe ----------------------------------------------------------

  /** How finely a round thing of this radius is cut. */
  sides(r:number) {
    return this.near ? Math.round(clamp(tau*r/.0205,r<.0065 ? 5 : 8,36)) : Math.round(clamp(tau*r/.07,4,12))
  }

  /** Turned about Z from a profile. Going back towards the start with a smaller radius bores it out. */
  turn(cuts:readonly Cut[], {sides,from=0,to=tau,wear=1}:{sides?:number, from?:number, to?:number, wear?:number}={}) {
    let reach=0
    for(const c of cuts)reach=Math.max(reach,c[1])
    const n=Math.max(3,Math.round((sides ?? this.sides(reach))*(to-from)/tau))
    interface Strip {z0:number; r0:number; z1:number; r1:number; nr:number; nz:number; paint:Paint; roll:number; a:Spot; b:Spot; s:number; long:number}
    const strips:Strip[]=[]
    let paint:Paint|undefined, s=0
    for(let j=1;j<cuts.length;j++){
      const [z0,r0]=cuts[j-1], [z1,r1,own,roll]=cuts[j], long=Math.hypot(z1-z0,r1-r0)
      if(own)paint=own
      if(long<1e-6 || !paint)continue
      const nr=(z1-z0)/long, nz=(r0-r1)/long
      strips.push({z0,r0,z1,r1,nr,nz,paint,roll:roll ?? -1,a:[nr,nz],b:[nr,nz],s,long})
      s+=long
    }
    const rows:[z:number,r:number,n:Spot,s:number,wear:number][][]=[]
    const looks:Paint[]=[]
    for(let j=0;j<strips.length;j++){
      const p=strips[j], next=strips[j+1]
      const row:typeof rows[number]=[[p.z0,p.r0,p.a,p.s,0]]
      let end:[number,number]=[p.z1,p.r1], bevel:typeof row|undefined
      if(next && Math.abs(p.z1-next.z0)<1e-6 && Math.abs(p.r1-next.r0)<1e-6 && p.r1>1e-6){
        const fold=p.nr*next.nr+p.nz*next.nz
        if(fold>.80 && p.roll<=0){
          const l=Math.hypot(p.nr+next.nr,p.nz+next.nz)
          p.b=next.a=[(p.nr+next.nr)/l,(p.nz+next.nz)/l]
        }else if((this.near && Math.min(p.long,next.long)>.0045) || p.roll>.006){
          const roll=Math.min(p.roll>0 ? p.roll : .0032,p.long*.34,next.long*.34)
          end=[p.z1-roll*(p.z1-p.z0)/p.long,p.r1-roll*(p.r1-p.r0)/p.long]
          const start:[number,number]=[next.z0+roll*(next.z1-next.z0)/next.long,next.r0+roll*(next.r1-next.r0)/next.long]
          bevel=[[end[0],end[1],[p.nr,p.nz],0,wear],[start[0],start[1],[next.nr,next.nz],roll,wear]]
          next.z0=start[0];next.r0=start[1]
        }
      }
      // An edge wears a finger's width inwards.
      const worn=this.near && wear>0 && !!p.paint.chips && p.long>.03
      if(worn && j && rows.length && rows[rows.length-1][0][4]>0){
        row[0][4]=.62*wear
        const d=Math.min(.016,p.long*.3)
        row.push([p.z0+d*(p.z1-p.z0)/p.long,p.r0+d*(p.r1-p.r0)/p.long,p.a,p.s+d,0])
      }
      if(worn && bevel){
        const d=Math.min(.016,p.long*.3)
        row.push([end[0]-d*(p.z1-p.z0)/p.long,end[1]-d*(p.r1-p.r0)/p.long,p.b,p.s+p.long-d,0])
        row.push([end[0],end[1],p.b,p.s+p.long,.62*wear])
      }else row.push([end[0],end[1],p.b,p.s+p.long,0])
      rows.push(row)
      looks.push(p.paint)
      if(bevel){
        rows.push(bevel)
        looks.push(p.paint)
      }
    }
    for(let k=0;k<rows.length;k++){
      let before=-1, tip=false
      for(const [z,r,[nr,nz],along,rub] of rows[k]){
        const first=this.count, closed=r<1e-6
        // A dome turns to its axis there; a spike keeps its slope.
        const lean:Spot=closed && Math.abs(nz)>.72 ? [0,Math.sign(nz)] : [nr,nz]
        for(let i=0;i<=n;i++){
          const a=from+(to-from)*i/n, c=Math.cos(a), q=Math.sin(a)
          this.vertex(looks[k],r*c,r*q,z,lean[0]*c,lean[0]*q,lean[1],along,a*r,rub)
        }
        if(before>=0)this.skin(before,first,n,tip,closed)
        before=first
        tip=closed
      }
    }
  }

  /** A ball, or a cap of one. */
  ball(r:number, paint:Paint, {from=0,to=Math.PI,steps}:{from?:number,to?:number,steps?:number}={}) {
    const n=steps ?? (this.near ? clamp(Math.round(r/.011),5,14) : 4)
    this.turn(Array.from({length:n+1},(_,i)=>{
      const a=from+(to-from)*i/n
      return [-r*Math.cos(a),Math.sin(a)<1e-6 ? 0 : r*Math.sin(a),paint] as const
    }),{wear:0})
  }

  /** A round bar from a to b with rolled ends. */
  rod(a:Point, b:Point, r:number, paint:Paint, more:readonly Cut[]=[]) {
    const along=new T.Vector3(...b).sub(new T.Vector3(...a)), long=along.length()
    this.facing(a,[along.x,along.y,along.z],()=>{
      this.turn([[0,0],[0,r,paint],...more,[long,r,paint],[long,0,paint]])
    })
  }

  // ---- The pipe bender ----------------------------------------------------

  /** A bar, hose or wire along a path. Smooth takes the points as places to pass through. */
  tube(path:readonly Point[], radius:number|((t:number)=>number), paint:Paint,
    {sides,smooth=false,steps,closed=false,caps=true,flat=1}:{sides?:number,smooth?:boolean,steps?:number,closed?:boolean,caps?:boolean,flat?:number}={}) {
    const round=typeof radius==='number' ? ()=>radius : radius
    let points=path.map(p=>new T.Vector3(...p))
    if(smooth){
      const curve=new T.CatmullRomCurve3(points,closed,'centripetal'), long=curve.getLength()
      const n=steps ?? (this.near ? clamp(Math.round(long/.036),6,48) : clamp(Math.round(long/.12),2,10))
      points=Array.from({length:closed ? n : n+1},(_,i)=>curve.getPointAt(i/n))
    }
    const m=points.length, n=sides ?? (this.near ? clamp(this.sides(round(.5)),6,11) : 3)
    const along=points.map((_,i)=>{
      const a=points[closed ? (i+m-1)%m : Math.max(0,i-1)], b=points[closed ? (i+1)%m : Math.min(m-1,i+1)]
      return b.clone().sub(a).normalize()
    })
    const up=Math.abs(along[0].y)<.9 ? new T.Vector3(0,1,0) : new T.Vector3(1,0,0)
    let x=new T.Vector3().crossVectors(up,along[0]).normalize()
    const turn=new T.Quaternion(), y=new T.Vector3()
    let before=-1, s=0
    const first=this.count, total=closed ? m+1 : m
    for(let k=0;k<total;k++){
      const i=k%m, p=points[i]
      if(k){
        turn.setFromUnitVectors(along[(i+m-1)%m],along[i])
        x=x.clone().applyQuaternion(turn)
        s+=p.distanceTo(points[(i+m-1)%m])
      }
      y.crossVectors(along[i],x)
      const r=round(k/(total-1)), row=this.count
      for(let j=0;j<=n;j++){
        const a=j*tau/n, c=Math.cos(a), q=Math.sin(a)*flat
        const nx=x.x*c+y.x*q, ny=x.y*c+y.y*q, nz=x.z*c+y.z*q
        this.vertex(paint,p.x+nx*r,p.y+ny*r,p.z+nz*r,nx,ny,nz,s,a*r)
      }
      if(before>=0)this.skin(before,row,n)
      before=row
    }
    if(closed || !caps)return
    for(const end of [0,1]){
      const i=end ? m-1 : 0, p=points[i], d=along[i], sign=end ? 1 : -1, ring=end ? before : first, middle=this.count
      const r=round(end)
      this.vertex(paint,p.x+d.x*sign*r*.24,p.y+d.y*sign*r*.24,p.z+d.z*sign*r*.24,d.x*sign,d.y*sign,d.z*sign)
      for(let j=0;j<n;j++){
        if(end)this.triangle(ring+j,ring+j+1,middle)
        else this.triangle(ring+j+1,ring+j,middle)
      }
    }
  }

  /** A skin laid over a grid of points, cell by cell in its own paint: cloth, a jumper, a sail. Smooth all over; inside gives it a lining that much further in. */
  drape(across:number, along:number, at:(i:number,j:number)=>Point, paint:(i:number,j:number)=>Paint, {inside=0,out=1}:{inside?:number,out?:1|-1}={}) {
    const points:T.Vector3[]=[], normals:T.Vector3[]=[], w=across+1
    for(let j=0;j<=along;j++)for(let i=0;i<=across;i++)points.push(new T.Vector3(...at(i,j)))
    const a=new T.Vector3(), b=new T.Vector3()
    for(let j=0;j<=along;j++)for(let i=0;i<=across;i++){
      a.subVectors(points[j*w+Math.min(across,i+1)],points[j*w+Math.max(0,i-1)])
      b.subVectors(points[Math.min(along,j+1)*w+i],points[Math.max(0,j-1)*w+i])
      const n=new T.Vector3().crossVectors(a,b).multiplyScalar(out)
      normals.push(n.lengthSq()>1e-16 ? n.normalize() : n.set(0,1,0))
    }
    const lay=(d:number, face:1|-1)=>{
      for(let j=0;j<along;j++)for(let i=0;i<across;i++){
        const look=paint(i,j), first=this.count
        for(const k of [j*w+i,j*w+i+1,(j+1)*w+i+1,(j+1)*w+i]){
          const p=points[k], n=normals[k]
          this.vertex(look,p.x-n.x*d,p.y-n.y*d,p.z-n.z*d,n.x*face,n.y*face,n.z*face,p.x+p.z,p.y)
        }
        if(face*out>0){this.triangle(first,first+1,first+2);this.triangle(first,first+2,first+3)}
        else {this.triangle(first,first+2,first+1);this.triangle(first,first+3,first+2)}
      }
    }
    lay(0,1)
    if(inside)lay(inside,-1)
  }

  /** A coil spring along Z. */
  coil(radius:number, wire:number, long:number, turns:number, paint:Paint) {
    const n=Math.round(turns*(this.near ? 10 : 5))
    this.tube(Array.from({length:n+1},(_,i)=>{
      const t=i/n, a=t*turns*tau
      // The end turns lie flat, as on any bought spring.
      const e=clamp((t-.5)*(turns/(turns-1.6))+.5,0,1)
      return [radius*Math.cos(a),radius*Math.sin(a),e*long] as const
    }),wire,paint,{sides:this.near ? 5 : 3})
  }

  // ---- The press ----------------------------------------------------------

  /** A plate cut to an outline in X and Y, deep in Z about its middle, with every edge rolled and any holes drilled. */
  plate(outline:readonly Spot[], deep:number, paint:Paint,
    {bevel=.003,fillet=0,holes=[],edge,wear=1}:{bevel?:number, fillet?:number|readonly number[], holes?:readonly (readonly [number,number,number])[], edge?:Paint, wear?:number}={}) {
    let area=0
    for(let i=0;i<outline.length;i++){
      const [x0,y0]=outline[i], [x1,y1]=outline[(i+1)%outline.length]
      area+=x0*y1-x1*y0
    }
    const corners=area<0 ? [...outline].reverse() : outline
    const radii=typeof fillet==='number' ? corners.map(()=>fillet) : area<0 ? [...fillet].reverse() : fillet
    // Round the corners first.
    const rim:Spot[]=[]
    corners.forEach((p,i)=>{
      const a=corners[(i+corners.length-1)%corners.length], b=corners[(i+1)%corners.length], want=radii[i] ?? 0
      const la=Math.hypot(a[0]-p[0],a[1]-p[1]), lb=Math.hypot(b[0]-p[0],b[1]-p[1])
      const ax=(a[0]-p[0])/la, ay=(a[1]-p[1])/la, bx=(b[0]-p[0])/lb, by=(b[1]-p[1])/lb
      const half=Math.acos(clamp(ax*bx+ay*by,-1,1))/2
      const cut=Math.min(want/Math.tan(half),la*.49,lb*.49)
      if(!(want>1e-5) || half>1.54 || (!this.near && want<.03)){rim.push(p);return}
      const r=cut*Math.tan(half), mx=(ax+bx), my=(ay+by), ml=Math.hypot(mx,my) || 1, d=r/Math.sin(half)
      const cx=p[0]+mx/ml*d, cy=p[1]+my/ml*d
      const from=Math.atan2(p[1]+ay*cut-cy,p[0]+ax*cut-cx)
      let sweep=Math.atan2(p[1]+by*cut-cy,p[0]+bx*cut-cx)-from
      if(sweep>Math.PI)sweep-=tau
      if(sweep<-Math.PI)sweep+=tau
      const n=this.near ? Math.max(1,Math.round(Math.abs(sweep)/(cut>.012 ? .40 : .8))) : 1
      for(let k=0;k<=n;k++)rim.push([cx+Math.abs(r)*Math.cos(from+sweep*k/n),cy+Math.abs(r)*Math.sin(from+sweep*k/n)])
    })
    const side=edge ?? paint, h=deep/2, roll=this.near || bevel>.006 ? Math.min(bevel,deep*.45) : 0
    const loops:{points:Spot[],inner:boolean}[]=[{points:rim,inner:false}]
    if(this.near)for(const [x,y,r] of holes){
      const n=Math.max(8,Math.min(20,this.sides(r)))
      loops.push({inner:true,points:Array.from({length:n},(_,i)=>[x+r*Math.cos(-i*tau/n),y+r*Math.sin(-i*tau/n)] as Spot)})
    }
    const faces=loops.map(({points:q,inner})=>{
      const n=q.length, out:Spot[]=[]
      for(let i=0;i<n;i++){
        const b=q[(i+1)%n], l=Math.hypot(b[0]-q[i][0],b[1]-q[i][1]) || 1
        out.push([(b[1]-q[i][1])/l,-(b[0]-q[i][0])/l])
      }
      // A shallow corner is part of a curve and shades round.
      const soft=out.map((o,i)=>{const a=out[(i+n-1)%n];return a[0]*o[0]+a[1]*o[1]>.76})
      const inset=(d:number)=>q.map((p,i)=>{
        const a=out[(i+n-1)%n], b=out[i], k=d/Math.max(.35,1+a[0]*b[0]+a[1]*b[1])
        return [p[0]-(a[0]+b[0])*k,p[1]-(a[1]+b[1])*k] as Spot
      })
      const normal=(i:number,edgeOf:number):Spot=>{
        if(!soft[i])return out[edgeOf]
        const a=out[(i+n-1)%n], b=out[i], l=Math.hypot(a[0]+b[0],a[1]+b[1])
        return [(a[0]+b[0])/l,(a[1]+b[1])/l]
      }
      const cap=inset(roll), worn=this.near && wear>0 && !!paint.chips && !inner && roll>0
      let s=0
      for(let i=0;i<n;i++){
        const j=(i+1)%n, l=Math.hypot(q[j][0]-q[i][0],q[j][1]-q[i][1]), na=normal(i,i), nb=normal(j,i), a=q[i], b=q[j]
        const wall=h-roll, first=this.count
        this.vertex(side,a[0],a[1],-wall,na[0],na[1],0,s,-wall,0)
        this.vertex(side,b[0],b[1],-wall,nb[0],nb[1],0,s+l,-wall,0)
        this.vertex(side,b[0],b[1],wall,nb[0],nb[1],0,s+l,wall,0)
        this.vertex(side,a[0],a[1],wall,na[0],na[1],0,s,wall,0)
        this.triangle(first,first+1,first+2)
        this.triangle(first,first+2,first+3)
        if(roll)for(const z of [1,-1] as const){
          const k=this.count, c=cap[i], d=cap[j], rub=worn ? wear : 0
          this.vertex(side,a[0],a[1],z*wall,na[0],na[1],0,s,0,rub)
          this.vertex(side,b[0],b[1],z*wall,nb[0],nb[1],0,s+l,0,rub)
          this.vertex(side,d[0],d[1],z*h,0,0,z,s+l,roll,rub)
          this.vertex(side,c[0],c[1],z*h,0,0,z,s,roll,rub)
          if(z>0){this.triangle(k,k+1,k+2);this.triangle(k,k+2,k+3)}
          else {this.triangle(k,k+2,k+1);this.triangle(k,k+3,k+2)}
        }
        s+=l
      }
      return {cap,worn,inset,inner}
    })
    const [{cap,worn,inset}]=faces, bores=faces.slice(1).map(f=>f.cap)
    let inside=cap
    // The worn rim of a broad plate: a strip that runs from bare edge to whole paint.
    if(worn && Math.abs(area)/2>.004){
      const deeper=inset(roll+.013)
      let simple=true
      for(let i=0;i<deeper.length && simple;i++){
        const j=(i+1)%deeper.length
        simple=(deeper[j][0]-deeper[i][0])*(cap[j][0]-cap[i][0])+(deeper[j][1]-deeper[i][1])*(cap[j][1]-cap[i][1])>=-1e-9
      }
      if(simple){
        for(const z of [1,-1] as const)for(let i=0;i<cap.length;i++){
          const j=(i+1)%cap.length, k=this.count
          if(Math.hypot(cap[j][0]-cap[i][0],cap[j][1]-cap[i][1])<1e-6)continue
          for(const [p,rub] of [[cap[i],.62],[cap[j],.62],[deeper[j],0],[deeper[i],0]] as const)this.vertex(paint,p[0],p[1],z*h,0,0,z,p[0],p[1],rub*wear)
          if(z>0){this.triangle(k,k+1,k+2);this.triangle(k,k+2,k+3)}
          else {this.triangle(k,k+2,k+1);this.triangle(k,k+3,k+2)}
        }
        inside=deeper
      }
    }
    const contour=inside.map(p=>new T.Vector2(...p)), bored=bores.map(b=>b.map(p=>new T.Vector2(...p)))
    const tris=T.ShapeUtils.triangulateShape(contour,bored), all=[...contour,...bored.flat()]
    for(const z of [1,-1] as const){
      const first=this.count
      for(const p of all)this.vertex(paint,p.x,p.y,z*h,0,0,z,p.x,p.y,0)
      for(const [a,b,c] of tris){
        const up=(all[b].x-all[a].x)*(all[c].y-all[a].y)-(all[b].y-all[a].y)*(all[c].x-all[a].x)
        if(Math.abs(up)<1e-12)continue
        if((up>0)===(z>0))this.triangle(first+a,first+b,first+c)
        else this.triangle(first+a,first+c,first+b)
      }
    }
  }

  /** A block about its middle: W by H by D with rolled edges. */
  block([x,y,z]:Point, [w,h,d]:Point, paint:Paint, {bevel=.004,fillet=0}:{bevel?:number,fillet?:number}={}) {
    this.at([x,y,z],()=>this.plate([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]],d,paint,
      {bevel:Math.min(bevel,w*.3,h*.3,d*.3),fillet:Math.max(fillet,this.near && Math.min(w,h)>.03 ? bevel : 0)}))
  }

  /** Bent flat bar: a ribbon of a width and thickness that follows a path in X and Y, wide in Z. */
  strap(path:readonly Spot[], wide:number, thick:number, paint:Paint, bevel=.0015) {
    const n=path.length, left:Spot[]=[], right:Spot[]=[]
    for(let i=0;i<n;i++){
      const a=path[Math.max(0,i-1)], b=path[Math.min(n-1,i+1)], l=Math.hypot(b[0]-a[0],b[1]-a[1]) || 1
      const x=-(b[1]-a[1])/l*thick/2, y=(b[0]-a[0])/l*thick/2
      left.push([path[i][0]+x,path[i][1]+y])
      right.push([path[i][0]-x,path[i][1]-y])
    }
    this.plate([...right,...left.reverse()],wide,paint,{bevel:Math.min(bevel,thick*.3)})
  }

  // ---- The box of bolts ----------------------------------------------------

  /** A bolt head on its washer, standing on the surface at the origin and facing Z. mark is a line of paint across it. */
  bolt(r:number, steel:Paint, mark?:Paint, turn=.4) {
    if(!this.near)return
    this.turn([[0,r*1.55],[r*.24,r*1.55,steel],[r*.24,r*.8,steel]],{sides:9,wear:0})
    this.at([0,0,r*.62],()=>this.plate(Array.from({length:6},(_,i)=>[r*Math.cos(turn+i*tau/6),r*Math.sin(turn+i*tau/6)] as Spot),r*.78,steel,{bevel:r*.12}))
    if(mark)this.block([r*.95,0,r*.62],[r*1.7,r*.26,r*.86],mark,{bevel:.0004})
  }
  rivet(r:number, steel:Paint) {
    if(this.near)this.turn([[0,r],[r*.42,r*.72,steel],[r*.60,0,steel]],{sides:7,wear:0})
  }
  /** A hexagon collar along Z. */
  hex(r:number, long:number, paint:Paint) {
    this.at([0,0,long/2],()=>this.plate(Array.from({length:6},(_,i)=>[r*Math.cos(i*tau/6),r*Math.sin(i*tau/6)] as Spot),long,paint,{bevel:r*.12}))
  }
  /** A band and worm screw round a hose of this radius, about Z. */
  clip(r:number, steel:Paint, wide=.013) {
    this.turn([[-wide/2,r],[-wide/2,r+.0022,steel],[wide/2,r+.0022,steel],[wide/2,r,steel]])
    if(!this.near)return
    this.block([r*.2,r+.0065,0],[.021,.010,wide*1.05],steel,{bevel:.002})
    this.facing([r*.2+.010,r+.0068,0],[1,0,0],()=>this.hex(.0048,.007,steel))
  }
  /** The end of a hose: a crimped sleeve and its nut, from the origin along Z. */
  gland(r:number, steel:Paint, nut:Paint) {
    this.hex(r*1.55,r*1.1,nut)
    this.turn([[r*1.1,r*.8],[r*1.1,r*1.3,steel],[r*1.7,r*1.32,steel],[r*1.9,r*1.18,steel],[r*2.1,r*1.32,steel],[r*2.7,r*1.32,steel],[r*2.7,r*.9,steel]])
  }
  /** A small plate with four rivets and rows of stamped lines. */
  serial(wide:number, high:number, brass:Paint, dark:Paint, steel:Paint) {
    if(!this.near)return
    // Stamped by hand, one letter at a time.
    this.at([0,0,.0010],()=>this.plate([[-wide/2,-high/2],[wide/2,-high/2],[wide/2,high/2],[-wide/2,high/2]],.002,brass,{bevel:.0006,fillet:.003}))
    for(const s of [-1,1])for(const t of [-1,1])this.at([s*(wide/2-.005),t*(high/2-.005),.0018],()=>this.rivet(.0026,steel))
    for(let i=0;i<3;i++)this.block([(i%2 ? -.06 : 0)*wide,(1-i)*high*.24,.0021],[wide*(i%2 ? .58 : .7),high*.09,.0006],dark,{bevel:.0002})
  }
  /** A bead of weld along a path. */
  weld(path:readonly Point[], r:number, paint:Paint) {
    if(!this.near)return
    this.tube(path,t=>r*(1+.16*Math.sin(t*path.length*9)),paint,{sides:5,smooth:path.length>2})
  }

  // ---- The brush ----------------------------------------------------------

  /** A sign painted on a surface: four corners in the surface's own two lengths, laid on by the map. */
  sign(corners:readonly [Spot,Spot,Spot,Spot], on:(u:number,v:number)=>readonly [Point,Point], paint:Paint, across=4, down=1) {
    const nu=this.near ? across : Math.min(2,across), nv=this.near ? down : 1, first=this.count
    const [a,b,c,d]=corners
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      const s=i/nu, t=j/nv
      const u=(a[0]*(1-s)+b[0]*s)*(1-t)+(d[0]*(1-s)+c[0]*s)*t, v=(a[1]*(1-s)+b[1]*s)*(1-t)+(d[1]*(1-s)+c[1]*s)*t
      const [p,n]=on(u,v)
      this.vertex(paint,p[0],p[1],p[2],n[0],n[1],n[2],u,v)
    }
    const one=on(a[0],a[1]), two=on(b[0],b[1]), three=on(d[0],d[1])
    const e=new T.Vector3(...two[0]).sub(new T.Vector3(...one[0])).cross(new T.Vector3(...three[0]).sub(new T.Vector3(...one[0])))
    const back=e.dot(new T.Vector3(...one[1]))<0
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
      const k=first+j*(nu+1)+i
      if(back){this.triangle(k,k+nu+2,k+1);this.triangle(k,k+nu+1,k+nu+2)}
      else {this.triangle(k,k+1,k+nu+2);this.triangle(k,k+nu+2,k+nu+1)}
    }
  }
  /** The skin of a cylinder about Z: u metres round from angle, v metres along. */
  static round(r:number, angle=Math.PI/2, z=0) {
    return (u:number,v:number):readonly [Point,Point]=>{
      const a=angle-u/r, c=Math.cos(a), s=Math.sin(a)
      return [[(r+.0009)*c,(r+.0009)*s,z+v],[c,s,0]]
    }
  }
  /** Stencilled digits: size is their height. They read along u, their feet towards +v. */
  stencil(digits:string, size:number, on:(u:number,v:number)=>readonly [Point,Point], paint:Paint) {
    if(!this.near)return
    const wide=size*.60, line=size*.18, gap=size*.045, step=wide+size*.2, whole=digits.length*step-size*.2
    // Seven strokes, as cut from a sheet of zinc.
    const lit:Record<string,string>={0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcdfg'}
    for(let i=0;i<digits.length;i++){
      const x=i*step-whole/2, l=x, r=x+wide, t=-size/2, m=0, b=size/2
      const bars:Record<string,[number,number,number,number]>={
        a:[l,t,r,t+line], d:[l,b-line,r,b], g:[l,m-line/2,r,m+line/2],
        f:[l,t+line+gap,l+line,m-line/2-gap], b:[r-line,t+line+gap,r,m-line/2-gap], e:[l,m+line/2+gap,l+line,b-line-gap], c:[r-line,m+line/2+gap,r,b-line-gap],
      }
      for(const k of lit[digits[i]] ?? ''){
        const [x0,y0,x1,y1]=bars[k]
        this.sign([[x0,y0],[x1,y0],[x1,y1],[x0,y1]],on,paint,k==='a'||k==='d'||k==='g' ? 3 : 1,1)
      }
    }
  }
}
