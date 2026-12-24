import * as T from 'three'
import type { Dough } from './bakery-dough'

// The skin of the dough. Every point spreads a soft weight on a fine grid, and
// the skin lies where the sum passes a level: one corner in every cell it runs
// through, joined to its neighbours (surface nets). The same net turns any
// shape that is written as a distance into a mesh, once, while loading.

/** How far a point's weight reaches, in spacings, and the level of the skin. */
const reach=2.15, level=.62

/** The cells of a cut through a grid of numbers, one corner each. */
class Net {
  nx=0;ny=0;nz=0
  readonly corner:Int32Array
  constructor(readonly room:number) { this.corner=new Int32Array(room) }
}

export class Skin {
  readonly geometry=new T.BufferGeometry()
  readonly position:T.BufferAttribute
  readonly normal:T.BufferAttribute
  /** Where on the dough: the pattern's own place. */
  readonly home:T.BufferAttribute
  /** Flour, brown, wet, and how thin the dough is here. */
  readonly state:T.BufferAttribute
  readonly index:T.BufferAttribute
  corners=0
  /** The sum on the grid, and which point is strongest there. */
  private readonly field:Float32Array
  private readonly who:Uint16Array
  private readonly net:Net
  private readonly active:Uint8Array
  x0=0;y0=0;z0=0;cell=.01
  /** The pot it lies in, while it does: the skin never shows outside its side or below its floor. */
  wall?:{readonly x:number,readonly z:number,readonly r:number,readonly low:number,readonly rim:number}
  constructor(readonly most=16000,room=900000) {
    const attribute=(size:number)=>{const a=new T.BufferAttribute(new Float32Array(most*size),size);a.setUsage(T.DynamicDrawUsage);return a}
    this.position=attribute(3);this.normal=attribute(3);this.home=attribute(3);this.state=attribute(4)
    this.index=new T.BufferAttribute(new Uint32Array(most*6),1);this.index.setUsage(T.DynamicDrawUsage)
    this.geometry.setAttribute('position',this.position);this.geometry.setAttribute('normal',this.normal)
    this.geometry.setAttribute('home',this.home);this.geometry.setAttribute('state',this.state)
    this.geometry.setIndex(this.index)
    this.geometry.boundingSphere=new T.Sphere(new T.Vector3(),1)
    this.geometry.boundingBox=new T.Box3()
    this.field=new Float32Array(room);this.who=new Uint16Array(room);this.net=new Net(room);this.active=new Uint8Array((room>>9)+4096)
  }

  /** fine is the size of a cell in spacings. */
  wrap(d:Dough,fine=.55) {
    const {field,who,net,active}=this,{x,n,gone}=d
    let ax=1e9,ay=1e9,az=1e9,bx=-1e9,by=-1e9,bz=-1e9,alive=0
    for(let i=0;i<n;i++) {
      if(gone[i])continue
      const k=3*i
      alive++
      if(x[k]<ax)ax=x[k];if(x[k]>bx)bx=x[k]
      if(x[k+1]<ay)ay=x[k+1];if(x[k+1]>by)by=x[k+1]
      if(x[k+2]<az)az=x[k+2];if(x[k+2]>bz)bz=x[k+2]
    }
    if(!alive) {this.geometry.setDrawRange(0,0);this.corners=0;return}
    const R=reach*d.d
    let c=fine*d.d, nx=0,ny=0,nz=0
    for(;;c*=1.15) {
      nx=Math.ceil((bx-ax+2*R)/c)+3;ny=Math.ceil((by-ay+2*R)/c)+3;nz=Math.ceil((bz-az+2*R)/c)+3
      if(nx*ny*nz<=field.length)break
    }
    // The grid stands still in the world, or the skin would shimmer.
    const x0=this.x0=Math.floor((ax-R)/c)*c,y0=this.y0=Math.floor((ay-R)/c)*c,z0=this.z0=Math.floor((az-R)/c)*c
    this.cell=c
    const sx=1,sy=nx,sz=nx*ny,total=sz*nz
    field.fill(0,0,total)
    const mx=(nx>>3)+1,my=(ny>>3)+1,mz=(nz>>3)+1
    const flags=mx*my*mz<=active.length
    if(flags)active.fill(0,0,mx*my*mz)
    const inv=1/c,over=1/(R*R)
    for(let i=0;i<n;i++) {
      if(gone[i])continue
      const k=3*i,px=(x[k]-x0)*inv,py=(x[k+1]-y0)*inv,pz=(x[k+2]-z0)*inv,r=R*inv
      const i0=Math.max(0,Math.ceil(px-r)),i1=Math.min(nx-1,Math.floor(px+r)),j0=Math.max(0,Math.ceil(py-r)),j1=Math.min(ny-1,Math.floor(py+r))
      const k0=Math.max(0,Math.ceil(pz-r)),k1=Math.min(nz-1,Math.floor(pz+r)),s=c*c*over
      for(let w=k0;w<=k1;w++) {
        const dz=(w-pz)*(w-pz)*s
        for(let v=j0;v<=j1;v++) {
          const dy=dz+(v-py)*(v-py)*s
          if(dy>=1)continue
          let at=w*sz+v*sy+i0
          for(let u=i0;u<=i1;u++,at++) {
            const q=1-dy-(u-px)*(u-px)*s
            if(q<=0)continue
            const add=q*q*q,was=field[at]
            // The strongest point is the last one that alone makes up a good share.
            if(add>.24*was)who[at]=i
            field[at]=was+add
          }
        }
      }
      if(flags)for(let w=Math.max(0,k0-1)>>3;w<=k1>>3;w++)for(let v=Math.max(0,j0-1)>>3;v<=j1>>3;v++)for(let u=Math.max(0,i0-1)>>3;u<=i1>>3;u++)active[(w*my+v)*mx+u]=1
    }
    net.nx=nx;net.ny=ny;net.nz=nz
    const P=this.position.array as Float32Array,N=this.normal.array as Float32Array,H=this.home.array as Float32Array,S=this.state.array as Float32Array
    const I=this.index.array as Uint32Array,{corner}=net,{wall}=this
    let count=0,faces=0
    const box=8
    const cube=(u:number,v:number,w:number)=>{
      const at=w*sz+v*sy+u
      let mask=0
      const f0=field[at],f1=field[at+sx],f2=field[at+sy],f3=field[at+sx+sy],f4=field[at+sz],f5=field[at+sx+sz],f6=field[at+sy+sz],f7=field[at+sx+sy+sz]
      if(f0>level)mask|=1;if(f1>level)mask|=2;if(f2>level)mask|=4;if(f3>level)mask|=8
      if(f4>level)mask|=16;if(f5>level)mask|=32;if(f6>level)mask|=64;if(f7>level)mask|=128
      if(mask===0||mask===255||count>=this.most)return
      let qx=0,qy=0,qz=0,m=0
      const cut=(a:number,b:number)=>(level-a)/(b-a)
      if((mask&1)>0!==(mask&2)>0){qx+=cut(f0,f1);m++}
      if((mask&4)>0!==(mask&8)>0){qx+=cut(f2,f3);qy++;m++}
      if((mask&16)>0!==(mask&32)>0){qx+=cut(f4,f5);qz++;m++}
      if((mask&64)>0!==(mask&128)>0){qx+=cut(f6,f7);qy++;qz++;m++}
      if((mask&1)>0!==(mask&4)>0){qy+=cut(f0,f2);m++}
      if((mask&2)>0!==(mask&8)>0){qy+=cut(f1,f3);qx++;m++}
      if((mask&16)>0!==(mask&64)>0){qy+=cut(f4,f6);qz++;m++}
      if((mask&32)>0!==(mask&128)>0){qy+=cut(f5,f7);qx++;qz++;m++}
      if((mask&1)>0!==(mask&16)>0){qz+=cut(f0,f4);m++}
      if((mask&2)>0!==(mask&32)>0){qz+=cut(f1,f5);qx++;m++}
      if((mask&4)>0!==(mask&64)>0){qz+=cut(f2,f6);qy++;m++}
      if((mask&8)>0!==(mask&128)>0){qz+=cut(f3,f7);qx++;qy++;m++}
      qx/=m;qy/=m;qz/=m
      const k=3*count
      P[k]=x0+(u+qx)*c;P[k+1]=y0+(v+qy)*c;P[k+2]=z0+(w+qz)*c
      if(wall&&P[k+1]<wall.rim+.12) {
        const dx=P[k]-wall.x,dz=P[k+2]-wall.z,l=Math.hypot(dx,dz),most=wall.r+Math.max(0,P[k+1]-wall.rim)*.5
        if(l>most){P[k]=wall.x+dx/l*most;P[k+2]=wall.z+dz/l*most}
        if(P[k+1]<wall.low)P[k+1]=wall.low
      }
      // The way out is down the slope of the sum: the slope at the nearest knots, blended.
      let gx=0,gy=0,gz=0
      for(let e=0;e<8;e++) {
        const eu=e&1,ev=e>>1&1,ew=e>>2,q=at+eu+ev*sy+ew*sz
        const s=(eu?qx:1-qx)*(ev?qy:1-qy)*(ew?qz:1-qz)
        gx+=s*(field[q+1]-(q>0?field[q-1]:0));gy+=s*(field[q+sy]-(q>=sy?field[q-sy]:0));gz+=s*((q+sz<total?field[q+sz]:0)-(q>=sz?field[q-sz]:0))
      }
      const l=-1/(Math.sqrt(gx*gx+gy*gy+gz*gz)||1)
      N[k]=gx*l;N[k+1]=gy*l;N[k+2]=gz*l
      // What it is made of: the points round about, by their nearness.
      const near=who[at+(qx>.5?1:0)+(qy>.5?sy:0)+(qz>.5?sz:0)]
      let hx=0,hy=0,hz=0,sf=0,sb=0,sw=0,sc=0,sum=0,wide=0
      const many=near<n?d.nears[near]:0
      for(let e=-1;e<many;e++) {
        const i=e<0?near:d.nearOf[32*near+e]
        if(i>=n)continue
        const b=3*i,dx=x[b]-P[k],dy=x[b+1]-P[k+1],dz=x[b+2]-P[k+2],q=1-(dx*dx+dy*dy+dz*dz)*over
        if(q<=0)continue
        const g=q*q*q
        // How far it has been carried from its home, not where that is: so the pattern has no steps between two grains.
        sum+=g;wide+=q;hx+=g*(d.home[b]-x[b]);hy+=g*(d.home[b+1]-x[b+1]);hz+=g*(d.home[b+2]-x[b+2]);sf+=q*d.flour[i];sb+=g*d.brown[i];sw+=q*d.wet[i];sc+=q*d.coat[i]
      }
      if(sum>1e-6) {const g=1/sum,w=1/wide;H[k]=P[k]+hx*g;H[k+1]=P[k+1]+hy*g;H[k+2]=P[k+2]+hz*g;S[4*count]=sf*w;S[4*count+1]=sb*g;S[4*count+2]=sw*w;S[4*count+3]=sc*w}
      else {H[k]=P[k];H[k+1]=P[k+1];H[k+2]=P[k+2];S[4*count]=S[4*count+1]=S[4*count+2]=S[4*count+3]=0}
      corner[at]=count++
      const flat=faces
      if(flat+18>I.length)return
      // An edge that is cut at this cell's own knot carries one face to the three cells behind it.
      const face=(a:number,b:number,e:number,g:number,out:boolean)=>{
        if(out){I[faces++]=a;I[faces++]=b;I[faces++]=e;I[faces++]=a;I[faces++]=e;I[faces++]=g}
        else {I[faces++]=a;I[faces++]=e;I[faces++]=b;I[faces++]=a;I[faces++]=g;I[faces++]=e}
      }
      const inside=(mask&1)>0
      if(v>0&&w>0&&inside!==(mask&2)>0)face(corner[at],corner[at-sy],corner[at-sy-sz],corner[at-sz],inside)
      if(u>0&&w>0&&inside!==(mask&4)>0)face(corner[at],corner[at-sz],corner[at-sx-sz],corner[at-sx],inside)
      if(u>0&&v>0&&inside!==(mask&16)>0)face(corner[at],corner[at-sx],corner[at-sx-sy],corner[at-sy],inside)
    }
    // Whole planes in order, so that the three cells behind have their corners.
    for(let w=0;w<nz-1;w++) {
      const bw=w>>3
      for(let v=0;v<ny-1;v++) {
        const bv=v>>3
        for(let bu=0;bu<mx;bu++) {
          if(flags&&!active[(bw*my+bv)*mx+bu])continue
          const to=Math.min(nx-1,(bu+1)*box)
          for(let u=bu*box;u<to;u++)cube(u,v,w)
        }
      }
    }
    this.corners=count
    this.geometry.setDrawRange(0,faces)
    for(const [a,size] of [[this.position,3],[this.normal,3],[this.home,3],[this.state,4]] as const) {
      a.clearUpdateRanges();a.addUpdateRange(0,count*size);a.needsUpdate=true
    }
    this.index.clearUpdateRanges();this.index.addUpdateRange(0,faces);this.index.needsUpdate=true
    const s=this.geometry.boundingSphere!,half=.5
    s.center.set((ax+bx)*half,(ay+by)*half,(az+bz)*half)
    s.radius=Math.hypot(bx-ax,by-ay,bz-az)*half+R
    this.geometry.boundingBox!.min.set(ax-R,ay-R,az-R);this.geometry.boundingBox!.max.set(bx+R,by+R,bz+R)
  }

  /** A still copy: the bread as it was made. */
  still() {
    const g=new T.BufferGeometry(),{corners}=this,faces=this.geometry.drawRange.count
    for(const [name,a,size] of [['position',this.position,3],['normal',this.normal,3],['home',this.home,3],['state',this.state,4]] as const)
      g.setAttribute(name,new T.BufferAttribute((a.array as Float32Array).slice(0,corners*size),size))
    g.setIndex(new T.BufferAttribute((this.index.array as Uint32Array).slice(0,faces),1))
    g.computeBoundingSphere();g.computeBoundingBox()
    return g
  }
}

/** A shape written as a distance (below 0 inside), as a mesh. */
export function carve(shape:(x:number,y:number,z:number)=>number,low:readonly [number,number,number],high:readonly [number,number,number],cell:number) {
  const nx=Math.ceil((high[0]-low[0])/cell)+1,ny=Math.ceil((high[1]-low[1])/cell)+1,nz=Math.ceil((high[2]-low[2])/cell)+1
  const field=new Float32Array(nx*ny*nz),corner=new Int32Array(nx*ny*nz).fill(-1),position:number[]=[],index:number[]=[]
  for(let w=0,at=0;w<nz;w++)for(let v=0;v<ny;v++)for(let u=0;u<nx;u++,at++)field[at]=shape(low[0]+u*cell,low[1]+v*cell,low[2]+w*cell)
  const step=[1,nx,nx*ny]
  for(let w=0;w<nz-1;w++)for(let v=0;v<ny-1;v++)for(let u=0;u<nx-1;u++) {
    const at=u+v*nx+w*nx*ny
    let q=[0,0,0],m=0,inside=0
    for(let e=0;e<8;e++)if(field[at+(e&1)+(e>>1&1)*nx+(e>>2)*nx*ny]<0)inside++
    if(inside===0||inside===8)continue
    for(let e=0;e<8;e++)for(let axis=0;axis<3;axis++) {
      if(e>>axis&1)continue
      const a=at+(e&1)+(e>>1&1)*nx+(e>>2)*nx*ny,b=a+step[axis],fa=field[a],fb=field[b]
      if(fa<0===fb<0)continue
      const s=fa/(fa-fb)
      q=[q[0]+(e&1)+(axis===0?s:0),q[1]+(e>>1&1)+(axis===1?s:0),q[2]+(e>>2)+(axis===2?s:0)];m++
    }
    corner[at]=position.length/3
    position.push(low[0]+(u+q[0]/m)*cell,low[1]+(v+q[1]/m)*cell,low[2]+(w+q[2]/m)*cell)
    const own=field[at]<0
    const face=(a:number,b:number,c:number,d:number)=>own?index.push(a,b,c,a,c,d):index.push(a,c,b,a,d,c)
    if(v>0&&w>0&&own!==field[at+step[0]]<0)face(corner[at],corner[at-nx],corner[at-nx-nx*ny],corner[at-nx*ny])
    if(u>0&&w>0&&own!==field[at+step[1]]<0)face(corner[at],corner[at-nx*ny],corner[at-1-nx*ny],corner[at-1])
    if(u>0&&v>0&&own!==field[at+step[2]]<0)face(corner[at],corner[at-1],corner[at-1-nx],corner[at-nx])
  }
  // The true way out, from the shape itself.
  const normal=new Float32Array(position.length),e=cell*.6
  for(let i=0;i<position.length;i+=3) {
    const [x,y,z]=[position[i],position[i+1],position[i+2]]
    const a=shape(x+e,y,z)-shape(x-e,y,z),b=shape(x,y+e,z)-shape(x,y-e,z),c=shape(x,y,z+e)-shape(x,y,z-e),l=Math.hypot(a,b,c)||1
    normal[i]=a/l;normal[i+1]=b/l;normal[i+2]=c/l
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('normal',new T.BufferAttribute(normal,3))
  g.setIndex(index)
  return g
}
/** Two shapes run into each other with a soft seam k wide. */
export const melt=(a:number,b:number,k:number)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25}
export const ball=(x:number,y:number,z:number,cx:number,cy:number,cz:number,r:number)=>Math.hypot(x-cx,y-cy,z-cz)-r
/** An egg-shaped thing: a ball drawn out along the axes. Near enough a distance. */
export const egg=(x:number,y:number,z:number,cx:number,cy:number,cz:number,rx:number,ry:number,rz:number)=>{
  const k=Math.hypot((x-cx)/rx,(y-cy)/ry,(z-cz)/rz),g=Math.hypot((x-cx)/(rx*rx),(y-cy)/(ry*ry),(z-cz)/(rz*rz))
  return g<1e-9?-Math.min(rx,ry,rz):k*(k-1)/g
}
export const rod=(x:number,y:number,z:number,a:readonly number[],b:readonly number[],ra:number,rb=ra)=>{
  const bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*bx+(y-a[1])*by+(z-a[2])*bz)/(bx*bx+by*by+bz*bz)))
  return Math.hypot(x-a[0]-t*bx,y-a[1]-t*by,z-a[2]-t*bz)-ra-(rb-ra)*t
}
