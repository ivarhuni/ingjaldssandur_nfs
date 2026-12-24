import * as T from 'three'
import type { terrainFor } from './terrain-height'
import { streamBeds } from './water/streams'

// Áin as anglers know it. Two ways to say where something is:
// the whole river, s metres up from the sea and c metres to the right of
// somebody who wades upstream; and one place on it, in metres from the stone
// two people stand on. A place is a flat frame: +z runs out along the water,
// +x is to the LEFT of whoever looks out, y is 0 on the surface.
type Sample={x:number,y:number,z:number}
/** The water as it is drawn, point by point: xyz, and how far across and how far up the river. */
interface Skin { readonly places:Float32Array, readonly lies:Float32Array, readonly banks:Float32Array }

export class River {
  private readonly far:number[]=[0]
  private readonly nx:number[]=[]
  private readonly nz:number[]=[]
  readonly length:number
  constructor(private readonly points:readonly Sample[],readonly ground:(x:number,z:number)=>number=()=>0,private readonly skin?:Skin) {
    for(let i=0;i<points.length;i++) {
      const a=points[Math.max(0,i-1)], b=points[Math.min(points.length-1,i+1)], span=Math.hypot(b.x-a.x,b.z-a.z)||1
      this.nx.push(-(b.z-a.z)/span)
      this.nz.push((b.x-a.x)/span)
      if(i)this.far.push(this.far[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z))
    }
    this.length=this.far.at(-1)!
  }
  static of(land:ReturnType<typeof terrainFor>) { return new River(land.streams[0].points,land.height,streamBeds(land)) }
  private seat(s:number):[number,number] {
    const {far}=this
    let lo=0, hi=far.length-1
    while(hi-lo>1) {
      const m=(lo+hi)>>1
      if(far[m]<=s)lo=m
      else hi=m
    }
    return [lo,Math.max(0,Math.min(1,(s-far[lo])/(far[hi]-far[lo]||1)))]
  }
  /** The surface, c metres right of midstream for somebody who looks upstream. */
  at(s:number,c:number,out:T.Vector3) {
    const [i,t]=this.seat(s), {points,nx,nz}=this, a=points[i], b=points[i+1]
    let x=nx[i]+(nx[i+1]-nx[i])*t, z=nz[i]+(nz[i+1]-nz[i])*t
    const n=Math.hypot(x,z)||1
    x/=n
    z/=n
    return out.set(a.x+(b.x-a.x)*t+x*c,a.y+(b.y-a.y)*t+.04,a.z+(b.z-a.z)*t+z*c)
  }
  /** The middle of the water that is drawn from one s to another, point by point in p. */
  water(from:number,to:number,p:T.Vector3,each:()=>void) {
    if(!this.skin)return
    const {places,lies,banks}=this.skin
    // This river is the first of the streams.
    for(let i=0;i<places.length/3&&banks[i*4+3]===0;i++) {
      if(Math.abs(lies[i*4])>2.6||lies[i*4+1]<from||lies[i*4+1]>to)continue
      p.fromArray(places,i*3)
      each()
    }
  }
  level(s:number) {
    const [i,t]=this.seat(s), a=this.points[i], b=this.points[i+1]
    return a.y+(b.y-a.y)*t+.04
  }
  /** The way upstream. */
  up(s:number,out:T.Vector3) {
    const [i,t]=this.seat(s), {nx,nz}=this
    return out.set(nz[i]+(nz[i+1]-nz[i])*t,0,-(nx[i]+(nx[i+1]-nx[i])*t)).normalize()
  }
  /** Where along the river a point lies, looked for near a first guess. */
  locate(x:number,z:number,near:number,reach=60) {
    const [from]=this.seat(near-reach), [to]=this.seat(near+reach)
    let best=Infinity, s=near, c=0
    for(let i=from;i<=to&&i+1<this.points.length;i++) {
      const a=this.points[i], b=this.points[i+1], dx=b.x-a.x, dz=b.z-a.z, l=dx*dx+dz*dz||1
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/l)), px=x-a.x-dx*t, pz=z-a.z-dz*t, d=px*px+pz*pz
      if(d>=best)continue
      best=d
      s=this.far[i]+t*Math.sqrt(l)
      c=Math.sqrt(d)*Math.sign(px*-dz+pz*dx||1)
    }
    return {s,c}
  }
}

export interface Spot {
  readonly id:string
  /** Metres up from the sea. */
  readonly s:number
  /** 1 looks upstream, -1 downstream. */
  readonly dir:1|-1
  /** The bank they stand on: 1 is the left side of the picture. */
  readonly bank:1|-1
  /** How far the stone lies from midstream. */
  readonly out?:number
}

export class Place {
  /** Hang everything in the metres of the place on this. */
  readonly frame=new T.Group()
  /** Midstream beside the stone, and how it wanders farther out. */
  private readonly mids:number[]=[]
  /** Which way the current runs along z, metres a second. */
  readonly current:number
  readonly stand:number
  constructor(readonly river:River,readonly spot:Spot) {
    const {s,dir}=spot, near=river.at(s,0,new T.Vector3()), far=river.at(s+dir*20,0,new T.Vector3())
    const along=far.clone().sub(near), x=new T.Vector3(along.z,0,-along.x).normalize()
    this.frame.name='Áin | '+spot.id
    this.frame.matrixAutoUpdate=false
    // Lean the frame with the river, so that a float lies on the water out there too.
    const lean=()=>{
      along.subVectors(far,near).normalize()
      this.frame.matrix.makeBasis(x,along.clone().cross(x).normalize(),along).setPosition(near)
    }
    lean()
    // The water that one sees lies in pools between sills, not on the plain line of
    // the river: the level line through it, as far out as the worm goes.
    const p=new T.Vector3(), flat=this.frame.matrix.clone().invert()
    let n=0, z=0, y=0, zz=0, zy=0
    river.water(s-20,s+20,p,()=>{
      p.applyMatrix4(flat)
      if(p.z<-2||p.z>pool)return
      n++
      z+=p.z
      y+=p.y
      zz+=p.z*p.z
      zy+=p.z*p.y
    })
    if(n>9) {
      const fall=(n*zy-z*y)/(n*zz-z*z), rise=(y-fall*z)/n
      near.y+=rise
      far.y+=rise+fall*20
      lean()
    }
    this.frame.updateMatrixWorld(true)
    this.current=-dir*.9
    this.stand=spot.bank*(spot.out??5.1)
    const back=this.frame.matrix.clone().invert()
    for(let a=-12;a<=44;a+=2)this.mids.push(river.at(s+dir*a,0,p).applyMatrix4(back).x)
  }
  /** Midstream z metres out. */
  mid(z:number) {
    const i=Math.max(0,Math.min(this.mids.length-1.001,(z+12)/2)), k=Math.floor(i)
    return this.mids[k]+(this.mids[k+1]-this.mids[k])*(i-k)
  }
  /** Metres of the place to metres of the valley. */
  world(p:T.Vector3) { return p.applyMatrix4(this.frame.matrix) }
  local(p:T.Vector3) { return p.applyMatrix4(this.back) }
  private readonly back_=new T.Matrix4()
  private get back() { return this.back_.copy(this.frame.matrix).invert() }
  /** The ground above the water there, in metres. */
  ground(x:number,z:number) {
    const p=this.world(probe.set(x,0,z)), y=this.river.ground(p.x,p.z)
    return y-p.y
  }
}
const probe=new T.Vector3()
/** Metres of water in front of the stone that everything lies on. */
const pool=11

/** Takes loose stones of the land away: those that would come through the stone they stand on, and those that lie where the line goes. Returns what puts them back. */
export function looseStones(land:T.Object3D,places:readonly Place[]) {
  const back:(()=>void)[]=[], m=new T.Matrix4(), p=new T.Vector3()
  land.traverse(o=>{
    if(!(o instanceof T.InstancedMesh)||!/^(Worn rock|Áin \| (stones in the stream|boulders|shingle fans|contact shade))$/.test(o.name))return
    o.updateWorldMatrix(true,false)
    const was:[number,T.Matrix4][]=[]
    for(let i=0;i<o.count;i++) {
      o.getMatrixAt(i,m)
      for(const place of places) {
        place.local(p.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld))
        const {x,y,z}=p, b=place.spot.bank
        if(Math.abs(y)>2||((x-place.stand-b*.45)/3.1)**2+((z+.1)/2.6)**2>1&&(z<0||z>13||Math.abs(x-place.mid(z))>3.6))continue
        was.push([i,m.clone()])
        break
      }
    }
    if(!was.length)return
    for(const [i,w] of was)o.setMatrixAt(i,m.copy(w).scale(none))
    o.instanceMatrix.needsUpdate=true
    back.push(()=>{
      for(const [i,w] of was)o.setMatrixAt(i,w)
      o.instanceMatrix.needsUpdate=true
    })
  })
  return ()=>{for(const b of back.splice(0))b()}
}
const none=new T.Vector3(0,0,0)
