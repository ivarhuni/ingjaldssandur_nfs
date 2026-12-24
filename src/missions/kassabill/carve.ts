import * as T from 'three'
import type { Course, Ground } from './course'
import type { landAt } from '../../terrain-height'
import { tidy } from '../../meadow-tidy'

// Digs the run into the hill, in the ground that everybody shares: grass, dust,
// stones and shadows ask the same land, so they all follow. Everything is put
// back when the race leaves the valley.

type Land=ReturnType<typeof landAt>
/** Metres beside the bank where the run's own ground dives under the hill's. */
export const apron=6
const reach=27

const smooth=(x:number,a:number,b:number)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)}

export class Carve {
  /** The hill without the run on it. */
  readonly base:Ground
  private readonly land:Land
  private readonly was:Float32Array
  private readonly edge:Land['roadEdge']
  private readonly normals=new Map<T.BufferAttribute,Float32Array>()
  private readonly moved:{mesh:T.InstancedMesh,at:number,matrix:T.Matrix4}[]=[]
  private readonly touched:number[]=[]
  private course!:Course

  constructor(land:Land) {
    this.land=land
    this.base=land.height
    this.edge=land.roadEdge
    this.was=land.positions.slice()
  }

  /** Where the hill itself is shaped, and not only built upon. */
  private dug(s:number) {
    const {course:c}=this
    return s>c.towerFoot-2&&s<c.length&&!c.gapAt(s)
  }
  /** The run's surface out to the edge of its apron; undefined beyond. Built things have no apron. */
  surface(s:number,d:number,x:number,z:number) {
    const {course:c}=this
    if(!this.dug(s))return undefined
    const edge=c.edge(s), over=Math.abs(d)-edge
    if(over<=0)return c.height(s,d)
    if(over>=apron||this.built(s))return undefined
    const hill=this.base(x,z), rim=c.height(s,Math.sign(d)*edge)
    return rim+(hill-.3-rim)*smooth(over,0,apron)
  }
  private built(s:number) {const {barn}=this.course;return s>barn.from-1&&s<barn.to}

  dig(course:Course,scene:T.Object3D) {
    this.course=course
    const {land,was,touched}=this, p=land.positions, n=p.length/3
    const cells=new Set<number>(), key=(x:number,z:number)=>Math.floor(x/32)*4096+Math.floor(z/32)
    for(let i=0;i<=course.length;i+=8)for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)cells.add(key(course.x[i]+a*32,course.z[i]+b*32))
    const old:number[]=[]
    for(let i=0;i<n;i++) {
      const x=p[3*i], z=p[3*i+2]
      if(!cells.has(key(x,z)))continue
      const near=course.near(x,z,44)
      if(!near)continue
      const {s,d}=near, c=course
      if(!this.dug(s))continue
      const edge=c.edge(s), side=Math.sign(d)||1, far=Math.abs(d)-edge, {barn,turf}=c
      if(far>reach)continue
      // Near a leap the hill keeps its own shape, or the road would get a dent.
      let firm=1
      for(const g of c.gaps)firm=Math.min(firm,Math.max(smooth(g.from-s,0,10),smooth(s-g.to,0,10)))
      if(land.nearbyRoad(x,z)<9)continue
      firm*=smooth(s,c.towerFoot-2,c.towerFoot+10)
      let floor=c.middle(s)
      if(s>turf.from-1&&s<turf.to+1)floor-=turf.high*(s<turf.to?smooth(s,turf.from,turf.ridge):0)
      const rim=floor+c.rise(s,side*edge), hill=p[3*i+1]
      let to
      if(s>barn.from-3&&s<barn.to+1)to=Math.min(hill,floor-1.3)
      else if(far<1)to=Math.min(floor,rim)-1.1
      else to=rim-.45+(hill-rim+.45)*smooth(far,1,reach)
      touched.push(i);old.push(hill)
      p[3*i+1]=hill+(to-hill)*firm
    }
    // A triangle is wider than the run in the heath: what still stands through the floor goes down.
    const {indices}=land as unknown as {indices:ArrayLike<number>}, mine=new Set(touched)
    const faces:number[]=[]
    for(let f=0;f<indices.length;f+=3)if(mine.has(indices[f])||mine.has(indices[f+1])||mine.has(indices[f+2]))faces.push(f)
    for(let pass=0;pass<4;pass++) {
      let still=false
      for(const f of faces) {
        const v=[indices[f],indices[f+1],indices[f+2]]
        const ax=p[3*v[0]], az=p[3*v[0]+2], bx=p[3*v[1]], bz=p[3*v[1]+2], cx=p[3*v[2]], cz=p[3*v[2]+2]
        const m=Math.max(2,Math.ceil(Math.max(Math.hypot(ax-bx,az-bz),Math.hypot(ax-cx,az-cz))/2))
        let over=0
        for(let a=0;a<=m;a++)for(let b=0;a+b<=m;b++) {
          const u=a/m, w=b/m, t=1-u-w, x=ax*t+bx*u+cx*w, z=az*t+bz*u+cz*w, at=course.near(x,z,16)
          if(!at||!this.dug(at.s)||Math.abs(at.d)>course.edge(at.s))continue
          const y=p[3*v[0]+1]*t+p[3*v[1]+1]*u+p[3*v[2]+1]*w
          over=Math.max(over,y-(course.height(at.s,at.d)-(this.built(at.s)?.5:.12)))
        }
        if(over<=0)continue
        still=true
        for(const i of v)if(land.nearbyRoad(p[3*i],p[3*i+2])>=9) {
          if(!mine.has(i)) {mine.add(i);touched.push(i);old.push(p[3*i+1])}
          p[3*i+1]-=over*.75
        }
      }
      if(!still)break
    }
    this.light(scene,indices,faces)
    this.settle(scene)
    const {base}=this
    land.height=(x:number,z:number)=>{
      const near=course.near(x,z,22)
      return near&&this.surface(near.s,near.d,x,z)||base(x,z)
    }
    // The run is a road for everybody who asks: no bush, no sheep and no cotton grass stands on it.
    const {edge}=this, river=course.flight
    land.roadEdge=(x:number,z:number)=>{
      const far=edge.call(land,x,z), near=course.near(x,z,22)
      return near&&!(near.s>river.from+4&&near.s<river.to-4)?Math.min(far,Math.abs(near.d)-course.edge(near.s)):far
    }
    this.sow()
  }
  /** Bushes are sown again, now that the run lies there or is gone. */
  private sow() {const p=this.course.spot(0,0);tidy.keep(p.x,p.z,.1)()}

  /** New normals where the hill moved, on every tile that draws it. */
  private light(scene:T.Object3D,indices:ArrayLike<number>,faces:number[]) {
    const p=this.land.positions, sum=new Map<number,T.Vector3>(), inner=new Set(this.touched)
    const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3()
    for(const i of inner)sum.set(i,new T.Vector3())
    for(const f of faces) {
      const v=[indices[f],indices[f+1],indices[f+2]]
      a.fromArray(p,3*v[0]);b.fromArray(p,3*v[1]).sub(a);c.fromArray(p,3*v[2]).sub(a);b.cross(c)
      for(const i of v)sum.get(i)?.add(b)
    }
    const seen=new Set<T.BufferAttribute>()
    scene.traverse(o=>{
      const g=(o as T.Mesh).geometry as T.BufferGeometry|undefined, position=g?.getAttribute('position') as T.BufferAttribute|undefined
      if(!position||position.array!==p||seen.has(position)&&seen.has(g!.getAttribute('normal') as T.BufferAttribute))return
      const normal=g!.getAttribute('normal') as T.BufferAttribute
      position.needsUpdate=true
      seen.add(position)
      if(!normal||seen.has(normal))return
      seen.add(normal)
      this.normals.set(normal,(normal.array as Float32Array).slice())
      for(const [i,v] of sum) {a.copy(v).normalize();normal.setXYZ(i,a.x,Math.abs(a.y),a.z)}
      normal.needsUpdate=true
      this.position=position
    })
  }
  private position?:T.BufferAttribute

  /** Stones, tufts and posts go down with the hill, and whatever lay on the run is gone. */
  private settle(scene:T.Object3D) {
    const {course,land,moved}=this, m=new T.Matrix4(), world=new T.Matrix4(), gone=new T.Matrix4().makeScale(0,0,0), at=new T.Vector3(), i3=new Map<number,number>()
    this.touched.forEach((i)=>i3.set(i,this.was[3*i+1]))
    scene.traverse(o=>{
      const mesh=o as T.InstancedMesh
      if(!mesh.isInstancedMesh||!mesh.count||!mesh.instanceMatrix||mesh.instanceMatrix.count<mesh.count||mesh.name.startsWith('Kassabill'))return
      mesh.updateWorldMatrix(true,false)
      let any=false
      for(let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,m)
        at.setFromMatrixPosition(world.multiplyMatrices(mesh.matrixWorld,m))
        const near=course.near(at.x,at.z,40)
        if(!near||!this.dug(near.s))continue
        const over=Math.abs(near.d)-course.edge(near.s)
        if(land.nearbyRoad(at.x,at.z)<6)continue
        if(over<3.2) {
          moved.push({mesh,at:i,matrix:m.clone()})
          mesh.setMatrixAt(i,gone);any=true
        }
      }
      if(any)mesh.instanceMatrix.needsUpdate=true
    })
  }

  dispose() {
    const {land,was}=this
    land.height=this.base;land.roadEdge=this.edge
    if(this.course)this.sow()
    land.positions.set(was)
    if(this.position)this.position.needsUpdate=true
    for(const [a,list] of this.normals) {(a.array as Float32Array).set(list);a.needsUpdate=true}
    for(const {mesh,at,matrix} of this.moved) {mesh.setMatrixAt(at,matrix);mesh.instanceMatrix.needsUpdate=true}
  }
}
