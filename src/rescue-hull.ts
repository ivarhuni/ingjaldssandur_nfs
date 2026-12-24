import * as T from 'three'

// The skin of TF-LÓA: lofts through sections, and the way from a place on the
// skin to a place on the sheet it is painted on (src/rescue-livery.ts). Metres,
// wheels on y 0, forward is -Z, right is +X, the mast stands at z 0.

/** z, half width, keel, roof, how square the section is, where its widest line lies between keel and roof. */
export type Station=readonly [z:number,w:number,b:number,t:number,n:number,e?:number]

export const fuselage:readonly Station[]=[
  [-6.02,.05,1.46,1.62,2,.5],[-5.97,.27,1.29,1.84,2.05,.45],[-5.82,.52,1.14,2.02,2.1,.43],[-5.5,.80,.98,2.26,2.2,.42],
  [-5.0,1.02,.86,2.60,2.35,.42],[-4.4,1.16,.79,2.92,2.6,.43],[-3.7,1.24,.75,3.11,2.9,.45],[-2.9,1.28,.74,3.18,3.2,.46],
  [-1.5,1.30,.74,3.20,3.4,.47],[.4,1.30,.74,3.20,3.4,.47],[2.0,1.29,.76,3.20,3.2,.48],[2.9,1.20,.90,3.18,2.9,.5],
  [3.6,1.00,1.26,3.14,2.6,.52],[4.4,.74,1.72,3.08,2.4,.52],[5.3,.55,2.06,3.02,2.25,.5],[6.4,.44,2.28,2.97,2.15,.5],
  [7.6,.36,2.42,2.94,2.1,.5],[8.7,.29,2.52,2.95,2.05,.5],[9.25,.16,2.62,2.98,2,.5],[9.45,.03,2.76,2.92,2,.5],
]
/** The housing of the two engines and the gearbox on the roof. */
export const cowling:readonly Station[]=[
  [-2.85,.34,3.02,3.12,2.2,.3],[-2.6,.62,2.98,3.36,2.3,.3],[-2.1,.82,2.95,3.66,2.5,.32],[-1.3,.92,2.95,3.92,2.7,.35],
  [-.2,.96,2.95,4.06,2.8,.36],[.9,.96,2.95,4.05,2.8,.36],[2.0,.90,2.95,3.90,2.7,.36],[3.0,.74,2.95,3.64,2.5,.36],
  [4.0,.50,2.93,3.36,2.3,.36],[4.9,.26,2.90,3.13,2.2,.36],[5.3,.08,2.92,3.02,2,.36],
]
/** The bulge on each side that swallows a main wheel; x is laid off from its own middle. */
export const sponson:readonly Station[]=[
  [-.35,.06,.98,1.10,2,.5],[-.1,.26,.80,1.24,2.2,.5],[.4,.42,.66,1.36,2.6,.5],[1.2,.47,.62,1.40,2.8,.5],[2.2,.45,.64,1.38,2.8,.5],
  [2.9,.34,.74,1.30,2.5,.5],[3.4,.16,.90,1.18,2.2,.5],[3.6,.04,1.0,1.08,2,.5],
]
const cr=(a:number,b:number,c:number,d:number,t:number)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t)
const samples=96

/** One loft: a place on it by z and v, v running round the right side from the keel (0) to the roof (1) in equal lengths. */
export class Loft {
  readonly from:number
  readonly to:number
  private readonly cache=new Map<number,Float64Array>()
  constructor(readonly stations:readonly Station[]) {
    this.from=stations[0][0]
    this.to=stations[stations.length-1][0]
  }
  /** Half width, keel, roof, squareness and widest line at z. */
  at(z:number) {
    const s=this.stations
    let i=0
    while(i<s.length-2&&s[i+1][0]<z)i++
    const k=(j:number)=>s[Math.max(0,Math.min(s.length-1,j))]
    const t=Math.max(0,Math.min(1,(z-s[i][0])/(s[i+1][0]-s[i][0])))
    // Stations stand at uneven steps, so the slopes are weighed by them.
    const [a,b,c,d]=[k(i-1),k(i),k(i+1),k(i+2)], step=c[0]-b[0]
    return [1,2,3,4,5].map(j=>{
      const p0=a[j]??.5,p1=b[j]??.5,p2=c[j]??.5,p3=d[j]??.5
      const before=b[0]-a[0]||step, after=d[0]-c[0]||step
      return cr(p2-(p2-(p1-(p1-p0)*step/before)),p1,p2,p2+(p3-p2)*step/after,t)
    }) as [w:number,b:number,t:number,n:number,e:number]
  }
  /** x, y and the length so far of each sample of the right side, keel to roof. */
  private ring(z:number) {
    const key=Math.round(z*2000)
    let r=this.cache.get(key)
    if(r)return r
    const [w,b,t,n,e]=this.at(z), mid=b+(t-b)*e
    r=new Float64Array(3*(samples+1))
    let length=0
    for(let i=0;i<=samples;i++) {
      const a=i/samples*Math.PI, c=Math.cos(a), s=Math.sin(a)
      const x=Math.max(0,w)*Math.abs(s)**(2/n), y=mid-(c>0?mid-b:t-mid)*Math.sign(c)*Math.abs(c)**(2/n)
      if(i)length+=Math.hypot(x-r[3*i-3],y-r[3*i-2])
      r[3*i]=x
      r[3*i+1]=y
      r[3*i+2]=length
    }
    for(let i=0;i<=samples;i++)r[3*i+2]/=length||1
    this.cache.set(key,r)
    return r
  }
  point(z:number,v:number,out:[number,number]=[0,0]) {
    const r=this.ring(z), k=Math.max(0,Math.min(1,v))
    let lo=0,hi=samples
    while(hi-lo>1) {const m=lo+hi>>1;if(r[3*m+2]<=k)lo=m;else hi=m}
    const f=(k-r[3*lo+2])/(r[3*hi+2]-r[3*lo+2]||1)
    out[0]=r[3*lo]+(r[3*hi]-r[3*lo])*f
    out[1]=r[3*lo+1]+(r[3*hi+1]-r[3*lo+1])*f
    return out
  }
  /** Which v lies at height y on the outside there. */
  v(z:number,y:number) {
    const r=this.ring(z)
    if(y<=r[1])return 0
    for(let i=1;i<=samples;i++)if(r[3*i+1]>=y) {
      const f=(y-r[3*i-2])/(r[3*i+1]-r[3*i-2]||1)
      return r[3*i-1]+(r[3*i+2]-r[3*i-1])*f
    }
    return 1
  }
  /** A point on the skin of one side, lifted off it by out. */
  skin(z:number,y:number,side:number,out=0):[number,number,number] {
    const [x]=this.point(z,this.v(z,y))
    return [side*(x+out),y,z]
  }
}

/** Where a loft is painted: a rectangle of the sheet for each side, in pixels of a sheet of 4096 x 2048. */
export interface Region {x:number, y:number, w:number, h:number}
export const sheet={w:4096,h:2048}

export interface Patch {zs?:readonly [number,number], vs?:readonly [number,number], sides?:readonly number[], out?:number, rows?:number, columns?:number, middle?:readonly [number,number]
  /** Paint this side with the sheet of the other. */
  borrow?:boolean}

/** Triangles of a loft or a part of it, with smooth normals and its place on the sheet. */
export function shell(loft:Loft,regions:readonly [right:Region,left:Region],{zs=[loft.from,loft.to],vs=[0,1],sides=[1,-1],out=0,rows,columns=36,middle=[0,0],borrow=false}:Patch={}) {
  const R=rows??Math.max(4,Math.round((zs[1]-zs[0])/.115)), C=columns, whole=vs[0]===0&&vs[1]===1
  const count=sides.length*(R+1)*(C+1), P=new Float32Array(3*count), N=new Float32Array(3*count), U=new Float32Array(2*count)
  const index:number[]=[], p:[number,number]=[0,0], q:[number,number]=[0,0]
  let n=0
  const h=.012
  for(const side of sides) {
    const region=regions[(side>0)!==borrow?0:1], base=n
    for(let i=0;i<=R;i++) {
      const z=zs[0]+(zs[1]-zs[0])*i/R
      for(let j=0;j<=C;j++,n++) {
        const v=vs[0]+(vs[1]-vs[0])*j/C
        loft.point(z,v,p)
        // Slopes round the ring and along the body; past keel and roof the other side goes on.
        const around=(k:number)=>{loft.point(z,Math.abs(k>1?2-k:k),q);return [k<0||k>1?-q[0]:q[0],q[1]]}
        const [ax,ay]=around(v-h), [bx,by]=around(v+h)
        const za=Math.max(loft.from,z-.03), zb=Math.min(loft.to,z+.03)
        loft.point(za,v,q)
        const [cx,cy]=q
        loft.point(zb,v,q)
        const tx=bx-ax,ty=by-ay, sx=q[0]-cx,sy=q[1]-cy,sz=zb-za
        // tangent round x tangent along, turned outwards.
        let nx=ty*sz, ny=-tx*sz, nz=tx*sy-ty*sx
        const l=Math.hypot(nx,ny,nz)||1
        nx/=l;ny/=l;nz/=l
        const m=Math.max(0,middle[0])
        P[3*n]=side*(p[0]+nx*out+m)
        P[3*n+1]=p[1]+ny*out+middle[1]
        P[3*n+2]=z+nz*out
        N[3*n]=side*nx
        N[3*n+1]=ny
        N[3*n+2]=nz
        U[2*n]=(region.x+(z-loft.from)/(loft.to-loft.from)*region.w)/sheet.w
        U[2*n+1]=1-(region.y+(1-v)*region.h)/sheet.h
      }
    }
    for(let i=0;i<R;i++)for(let j=0;j<C;j++) {
      const a=base+i*(C+1)+j,b=a+C+1
      if(side>0)index.push(a,a+1,b,a+1,b+1,b)
      else index.push(a,b,a+1,a+1,b,b+1)
    }
  }
  void whole
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(P,3))
  g.setAttribute('normal',new T.BufferAttribute(N,3))
  g.setAttribute('uv',new T.BufferAttribute(U,2))
  g.setIndex(index)
  return g
}
