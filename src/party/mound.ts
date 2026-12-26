import * as T from 'three'
import { fastNormals } from '../fast-normals'

// Something soft that lies on the ground and has no edge: rings of corners
// from its middle out, each on the ground under it, and a rim that is nobody's
// circle and goes down into the earth. What it looks like is somebody else's.

/** Slow hills between -1 and 1. */
export const wavy=(x:number,z:number)=>.5*Math.sin(x+1.3*Math.sin(z*.7+1))+.5*Math.sin(z*1.1+1.1*Math.sin(x*.8+2))
const over=1.32, grid=36

export class Mound {
  readonly mesh:T.Mesh<T.BufferGeometry,T.Material>
  /** The height of something flat in it, for whoever shapes it. */
  level=0
  private readonly share:Float32Array
  private readonly floor:Float32Array
  constructor(readonly wide:number,rings:number,round:number,private readonly material:T.Material) {
    const n=1+rings*round, at=new Float32Array(3*n), share=this.share=new Float32Array(n), index:number[]=[]
    this.floor=new Float32Array(n)
    for(let j=1;j<=rings;j++)for(let i=0;i<round;i++) {
      const a=i/round*2*Math.PI, d=over*(j/rings)**.86, k=1+(j-1)*round+i, r=d*wide*(1+Math.min(1,d)**2*(.09*Math.sin(2*a+.6)+.06*Math.sin(3*a+2)+.030*Math.sin(5*a+4)))
      at[3*k]=Math.cos(a)*r;at[3*k+2]=Math.sin(a)*r
      share[k]=d
      const b=(i+1)%round, next=1+(j-1)*round+b
      if(j===1)index.push(0,next,k)
      else index.push(k-round,next-round,k,next-round,next,k)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(at,3).setUsage(T.DynamicDrawUsage))
    g.setIndex(index)
    fastNormals(g)
    this.mesh=new T.Mesh(g,material)
    this.mesh.castShadow=this.mesh.receiveShadow=true
    // It changes its shape and stays where it is.
    g.boundingSphere=new T.Sphere(new T.Vector3(),wide*over*1.3)
  }
  /** The ground under it, from its middle: asked for on a coarse net, because every question costs. */
  lay(ground:(x:number,z:number)=>number) {
    const {share,floor}=this, p=this.mesh.geometry.attributes.position, long=this.wide*over*1.25, net=new Float32Array((grid+1)**2)
    for(let j=0;j<=grid;j++)for(let i=0;i<=grid;i++)net[j*(grid+1)+i]=ground((i/grid*2-1)*long,(j/grid*2-1)*long)
    // Ruts are full of it: the highest of what is near counts.
    const top=net.slice(), row=grid+1
    for(let j=1;j<grid;j++)for(let i=1;i<grid;i++)for(const o of [-row-1,-row,-row+1,-1,1,row-1,row,row+1])top[j*row+i]=Math.max(top[j*row+i],net[j*row+i+o])
    net.set(top)
    for(let k=0;k<share.length;k++) {
      const u=(p.getX(k)/long+1)/2*grid, v=(p.getZ(k)/long+1)/2*grid, i=Math.max(0,Math.min(grid-1,Math.floor(u))), j=Math.max(0,Math.min(grid-1,Math.floor(v))), x=u-i, z=v-j, o=j*(grid+1)+i
      floor[k]=(net[o]*(1-x)+net[o+1]*x)*(1-z)+(net[o+grid+1]*(1-x)+net[o+grid+2]*x)*z
    }
  }
  /** d: 0 in the middle, 1 at the foot, more where it is under the ground. */
  shape(high:(x:number,z:number,d:number,floor:number)=>number) {
    const p=this.mesh.geometry.attributes.position as T.BufferAttribute, {share,floor}=this
    for(let k=0;k<share.length;k++)p.setY(k,high(p.getX(k),p.getZ(k),share[k],floor[k]))
    p.needsUpdate=true
    fastNormals(this.mesh.geometry)
    this.mesh.geometry.attributes.normal.needsUpdate=true
  }
  dye(tone:(d:number)=>number) {
    const {share}=this, c=new T.Color(), out=new Float32Array(3*share.length)
    for(let k=0;k<share.length;k++) {c.set(tone(share[k])).multiplyScalar(.9+.2*(k*.618%1));out.set([c.r,c.g,c.b],3*k)}
    this.mesh.geometry.setAttribute('color',new T.BufferAttribute(out,3))
  }
  dispose() {this.mesh.geometry.dispose();this.material.dispose()}
}
