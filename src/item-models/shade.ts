import * as T from 'three'

// The shade that things throw on themselves: under a clamp, between two
// barrels, where a cradle meets the roof. The model is cut into small cubes
// once, when it is built, and every corner looks out into the open through
// them. The lit program dims the sky and the mirror by what it sees.

export interface Shaded {
  geometry:T.BufferGeometry
  matrix:T.Matrix4
  /** Wants its shade written. Everything in the list throws some. */
  fresh:boolean
  /** Also drawn from afar with fewer parts. */
  light?:T.BufferGeometry
}
const reach=.17
const looks:readonly (readonly [number,number,number])[]=[-1,0,1].flatMap(x=>[-1,0,1].flatMap(y=>[-1,0,1].map(z=>[x,y,z] as const)))
  .filter(([x,y,z])=>x || y || z).map(([x,y,z])=>{const l=Math.hypot(x,y,z);return [x/l,y/l,z/l] as const})

/** floor is the height below which nothing is open: the roof a thing stands on. */
export function shade(parts:readonly Shaded[], floor=-Infinity, cell=.013) {
  const box=new T.Box3(), v=new T.Vector3()
  for(const {geometry,matrix} of parts){
    const p=geometry.attributes.position
    for(let i=0;i<p.count;i++)box.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(matrix))
  }
  const {min}=box, size=box.getSize(new T.Vector3())
  while(size.x*size.y*size.z/cell**3>4e6)cell*=1.25
  const nx=Math.ceil(size.x/cell)+3, ny=Math.ceil(size.y/cell)+3, nz=Math.ceil(size.z/cell)+3
  const full=new Uint8Array(nx*ny*nz), ox=min.x-cell, oy=min.y-cell, oz=min.z-cell
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3()
  for(const {geometry,matrix} of parts){
    const p=geometry.attributes.position, index=geometry.index!
    for(let i=0;i<index.count;i+=3){
      a.fromBufferAttribute(p,index.getX(i)).applyMatrix4(matrix)
      b.fromBufferAttribute(p,index.getX(i+1)).applyMatrix4(matrix).sub(a)
      c.fromBufferAttribute(p,index.getX(i+2)).applyMatrix4(matrix).sub(a)
      const n=Math.max(1,Math.ceil(Math.max(b.length(),c.length())/(cell*.75)))
      for(let j=0;j<=n;j++)for(let k=0;k<=n-j;k++){
        const s=j/n, t=k/n
        const x=(a.x+b.x*s+c.x*t-ox)/cell | 0, y=(a.y+b.y*s+c.y*t-oy)/cell | 0, z=(a.z+b.z*s+c.z*t-oz)/cell | 0
        full[(y*nz+z)*nx+x]=1
      }
    }
  }
  const normals=new T.Matrix3(), n=new T.Vector3()
  const open=(geometry:T.BufferGeometry, matrix:T.Matrix4)=>{
    const {position:p,normal,coat}=geometry.attributes
    normals.getNormalMatrix(matrix)
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(matrix)
      n.fromBufferAttribute(normal,i).applyMatrix3(normals).normalize()
      let seen=0, all=0
      for(const [dx,dy,dz] of looks){
        const facing=dx*n.x+dy*n.y+dz*n.z
        if(facing<.12)continue
        all+=facing
        let free=1
        for(let d=cell*1.9;d<reach;d+=cell*1.05){
          const y=v.y+n.y*cell*.9+dy*d
          if(y<floor){free=Math.min(1,d/reach);break}
          const gx=(v.x+n.x*cell*.9+dx*d-ox)/cell | 0, gy=(y-oy)/cell | 0, gz=(v.z+n.z*cell*.9+dz*d-oz)/cell | 0
          if(gx<0 || gy<0 || gz<0 || gx>=nx || gy>=ny || gz>=nz)break
          if(full[(gy*nz+gz)*nx+gx]){free=d/reach*.8;break}
        }
        seen+=facing*free
      }
      coat.setW(i,all ? .10+.90*seen/all : 1)
    }
  }
  for(const part of parts)if(part.fresh){
    open(part.geometry,part.matrix)
    if(part.light)open(part.light,part.matrix)
  }
}
