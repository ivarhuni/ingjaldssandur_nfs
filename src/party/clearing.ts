import * as T from 'three'
import type { FieldContext } from '../field'
import { linePlaces } from '../farm-line'
import type { FenceTold } from '../farm-netting'
import { isDescent } from '../descent'
import { gateHalfSpan } from '../road-surface'

// What stands and hangs where the blanket would like to be: the machines and
// buildings a mission has brought, the poles of the line, and the wires over
// everybody's heads. Asked once, when it is won.

interface Box {x0:number,x1:number,z0:number,z1:number,low:number,high:number,mine:boolean}
/** Metres from the middle of the blanket that the lens needs all round on its way up, with a step to spare, and metres that it wants free round itself on the ground. */
export const orbit=5.6, elbow=2.2
/** Metres round the place where it is worth looking. */
const reach=62, cell=2
const box=new T.Box3(), whole=new T.Box3(), one=new T.Matrix4()

export class Clearing {
  private readonly boxes:Box[]=[]
  private readonly wires:[number,number,number,number][]=[]
  private readonly fences:[number,number,number,number][]=[]
  private readonly poles:{x:number,z:number}[]
  /** The gate over the road, from post to post, and the flags along it. */
  private readonly gates:[number,number,number,number][]=[]
  constructor(ctx:FieldContext,at:{x:number,z:number},without:readonly T.Object3D[],mine?:T.Object3D) {
    const near=(x:number,z:number,more=0)=>Math.hypot(x-at.x,z-at.z)<reach+more
    const add=(b:T.Box3,own:boolean)=>{
      const {min,max}=b, wide=Math.max(max.x-min.x,max.z-min.z)
      // What is as big as the valley is ground, water or air; what is flat can be stood on.
      if(!(wide<34)||max.y-min.y<.45||!near((min.x+max.x)/2,(min.z+max.z)/2,wide))return
      this.boxes.push({x0:min.x,x1:max.x,z0:min.z,z1:max.z,low:min.y,high:max.y,mine:own})
    }
    // A slide over the road, a row of houses in one piece: too big for one box, so it is asked corner by corner how high it stands on every two metres.
    const tops=new Map<number,[low:number,high:number]>(), wide=Math.ceil(reach/cell)
    const comb=(o:T.Mesh)=>{
      const p=o.geometry.attributes.position, e=o.matrixWorld.elements
      if(p.count>400000)return
      for(let i=0;i<p.count;i++) {
        const lx=p.getX(i), ly=p.getY(i), lz=p.getZ(i), a=Math.round((e[0]*lx+e[4]*ly+e[8]*lz+e[12]-at.x)/cell), b=Math.round((e[2]*lx+e[6]*ly+e[10]*lz+e[14]-at.z)/cell)
        if(a<-wide||a>wide||b<-wide||b>wide)continue
        const y=e[1]*lx+e[5]*ly+e[9]*lz+e[13], k=(a+wide)*(2*wide+1)+b+wide, was=tops.get(k)
        if(!was)tops.set(k,[y,y])
        else {if(y<was[0])was[0]=y;if(y>was[1])was[1]=y}
      }
    }
    const look=(o:T.Object3D,own=false)=>{
      if(!o.visible||without.includes(o))return
      own||=o===mine
      if(o instanceof T.Mesh&&!(o instanceof T.SkinnedMesh)) {
        const g=o.geometry as T.BufferGeometry, m=o.material as T.Material|T.Material[]
        if(!g.attributes.position)return
        if(!g.boundingBox)g.computeBoundingBox()
        if(!Array.isArray(m)&&m.transparent&&!m.depthWrite) {/* smoke, light, a shadow */}
        else if(o instanceof T.InstancedMesh)for(let i=0;i<Math.min(o.count,400);i++) {o.getMatrixAt(i,one);add(box.copy(g.boundingBox!).applyMatrix4(one.premultiply(o.matrixWorld)),own)}
        else if(!g.boundingBox!.isEmpty()) {
          const {min,max}=box.copy(g.boundingBox!).applyMatrix4(o.matrixWorld)
          if(Math.max(max.x-min.x,max.z-min.z)<34)add(box,own)
          else if(min.x<at.x+reach&&max.x>at.x-reach&&min.z<at.z+reach&&max.z>at.z-reach)comb(o)
        }
      }
      for(const child of o.children)look(child,own)
    }
    if(ctx.root.updateWorldMatrix)ctx.root.updateWorldMatrix(true,true)
    look(ctx.root)
    for(const [k,[low,high]] of tops) {
      const x=at.x+(Math.floor(k/(2*wide+1))-wide)*cell, z=at.z+(k%(2*wide+1)-wide)*cell
      if(high-ctx.ground(x,z)>.8)this.boxes.push({x0:x-cell/2,x1:x+cell/2,z0:z-cell/2,z1:z+cell/2,low,high,mine:false})
    }
    this.poles=linePlaces(ctx.track).filter(p=>near(p.x,p.z))
    const {track}=ctx, stage=isDescent(track), half=gateHalfSpan(track)
    for(const station of stage?[2.5,track.length]:[0]) {
      const {position:p,right:r}=track.at(station)
      if(!near(p.x,p.z))continue
      this.gates.push([p.x-r.x*half,p.z-r.z*half,p.x+r.x*half,p.z+r.z*half])
      for(const d of stage?[-27,-13,12,26]:[-33,-21,-11,10,22,36]) {
        const {position:f,right:side}=track.at(station+d), out=track.width/2+1.81
        this.poles.push({x:f.x-side.x*out,z:f.z-side.z*out},{x:f.x+side.x*out,z:f.z+side.z*out})
      }
    }
    // The wires of the valley and of every farm: they hang in the scene as ribbons with a direction.
    let scene:T.Object3D=ctx.root
    while(scene.parent)scene=scene.parent
    scene.traverse(o=>{
      // Nobody is thrown behind netting, and nobody lands on it.
      const {fence}=o.userData as {fence?:FenceTold}
      fence?.posts.forEach((b,i,all)=>{const a=all[i-1];if(a&&near(b.x,b.z))this.fences.push([a.x,a.z,b.x,b.z])})
      if(!(o instanceof T.Mesh))return
      const g=o.geometry as T.BufferGeometry, p=g.attributes.position, i=g.index
      if(!g.attributes.wire||!i)return
      if(!g.boundingBox)g.computeBoundingBox()
      whole.copy(g.boundingBox!).applyMatrix4(o.matrixWorld)
      if(whole.min.x>at.x+reach||whole.max.x<at.x-reach||whole.min.z>at.z+reach||whole.max.z<at.z-reach)return
      for(let k=0;k<i.count;k+=6) {
        const a=here.fromBufferAttribute(p,i.getX(k)).applyMatrix4(o.matrixWorld), b=there.fromBufferAttribute(p,i.getX(k+2)).applyMatrix4(o.matrixWorld)
        if(a.y-ctx.ground(a.x,a.z)>2.5&&near(a.x,a.z))this.wires.push([a.x,a.z,b.x,b.z])
      }
    })
  }
  /** What it costs to have somebody or the lens here. open: they are thrown up from here, so nothing may hang over it. */
  at(x:number,z:number,ground:number,open:boolean) {
    let cost=0
    for(const b of this.boxes) {
      if(b.high<ground+.45||b.low>ground+(open?30:3.4))continue
      if(x>b.x0-.9&&x<b.x1+.9&&z>b.z0-.9&&z<b.z1+.9) {cost+=16;break}
    }
    for(const p of this.poles)if(Math.hypot(p.x-x,p.z-z)<1.6) {cost+=20;break}
    for(const f of this.fences)if(off(f,x,z)<1.3) {cost+=16;break}
    if(open)for(const w of this.wires)if(off(w,x,z)<1.7) {cost+=24;break}
    // They are thrown up in front of it, and it fills the picture: a good way off.
    if(open)for(const g of this.gates)if(off(g,x,z)<13) {cost+=24;break}
    return cost
  }
  /** What it costs to throw them up from here: the lens goes round them as they fly, and looks up after them from the blanket. Nothing tall stands so near that it would come between them, or hang into that picture. */
  air(x:number,z:number,ground:number) {
    let cost=0
    for(const b of this.boxes) {
      const tall=b.high-ground, d=Math.hypot(Math.max(0,b.x0-x,x-b.x1),Math.max(0,b.z0-z,z-b.z1))
      // The machine they have climbed out of stands behind them, where the lens never is before it is high over it.
      // Five people stand round the wool, and their backs want room as well.
      if(tall>.45&&!b.mine&&b.low<ground+3.4&&d<2.7) {cost+=16;break}
      if(tall>(b.mine?6:2.2)&&d<Math.max(orbit,tall*1.15)&&d<14) {cost+=16;break}
    }
    for(const p of this.poles)if(Math.hypot(p.x-x,p.z-z)<orbit) {cost+=16;break}
    for(const g of this.gates)if(off(g,x,z)<24) {cost+=16;break}
    return cost
  }
  /** What it costs to have the lens stand or pass here, near the ground: nothing may fill its picture from the side. */
  lens(x:number,z:number,ground:number) {
    for(const b of this.boxes) {
      if(b.mine||b.high<ground+.75||b.low>ground+3.4)continue
      if(Math.hypot(Math.max(0,b.x0-x,x-b.x1),Math.max(0,b.z0-z,z-b.z1))<elbow)return 14
    }
    for(const p of this.poles)if(Math.hypot(p.x-x,p.z-z)<elbow)return 14
    return 0
  }
}
/** Metres from a place to a line from one place to another. */
function off([ax,az,bx,bz]:readonly [number,number,number,number],x:number,z:number) {
  const dx=bx-ax, dz=bz-az, u=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)))
  return Math.hypot(x-ax-dx*u,z-az-dz*u)
}
const here=new T.Vector3(), there=new T.Vector3()
