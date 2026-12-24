import * as T from 'three'

// Fast geometry for the tests that hold one shape against another. A mount
// has some twenty thousand triangles and there are sixteen vehicles in many
// kits, so a shape is walked once and only moved after that.

/** Every triangle of the mesh in that frame, nine numbers each. */
export function triangles(mesh:T.Mesh, m:T.Matrix4):Float32Array {
  const position=mesh.geometry.attributes.position, index=mesh.geometry.index, e=m.elements
  const moved=new Float32Array(position.count*3)
  for(let i=0;i<position.count;i++){
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i)
    moved[i*3]=e[0]*x+e[4]*y+e[8]*z+e[12]
    moved[i*3+1]=e[1]*x+e[5]*y+e[9]*z+e[13]
    moved[i*3+2]=e[2]*x+e[6]*y+e[10]*z+e[14]
  }
  if(!index)return moved.subarray(0,position.count-position.count%3 ? (position.count-position.count%3)*3 : 0)
  const count=index.count-index.count%3, out=new Float32Array(count*3)
  for(let i=0;i<count;i++){
    const from=index.getX(i)*3
    out[i*3]=moved[from]
    out[i*3+1]=moved[from+1]
    out[i*3+2]=moved[from+2]
  }
  return out
}

/** Points on every triangle, no further apart than the step. */
export function spread(t:Float32Array, step:number, visit:(x:number,y:number,z:number)=>void) {
  const reach=step*step
  for(let i=0;i<t.length;i+=9){
    const ab=(t[i]-t[i+3])**2+(t[i+1]-t[i+4])**2+(t[i+2]-t[i+5])**2
    const bc=(t[i+3]-t[i+6])**2+(t[i+4]-t[i+7])**2+(t[i+5]-t[i+8])**2
    const ca=(t[i+6]-t[i])**2+(t[i+7]-t[i+1])**2+(t[i+8]-t[i+2])**2
    const most=Math.max(ab,bc,ca)
    if(most<=reach){
      visit(t[i],t[i+1],t[i+2])
      visit(t[i+3],t[i+4],t[i+5])
      visit(t[i+6],t[i+7],t[i+8])
      continue
    }
    // Along the longest side, and across from there to the other two: a long
    // thin facet of a tube then costs a row of points, not a square of them.
    const long=most===ab ? 0 : most===bc ? 3 : 6, f=i+long, g=i+(long+3)%9, h=i+(long+6)%9
    const ux=t[g]-t[f], uy=t[g+1]-t[f+1], uz=t[g+2]-t[f+2]
    const n=Math.ceil(Math.sqrt(most)/step)
    const foot=Math.min(1-1e-6,Math.max(1e-6,((t[h]-t[f])*ux+(t[h+1]-t[f+1])*uy+(t[h+2]-t[f+2])*uz)/most))
    for(let a=0;a<=n;a++){
      const s=a/n, x=t[f]+ux*s, y=t[f+1]+uy*s, z=t[f+2]+uz*s
      const near=s<foot, k=near ? s/foot : (s-foot)/(1-foot), o=near ? f : h, d=near ? h : g
      const vx=t[o]+(t[d]-t[o])*k-x, vy=t[o+1]+(t[d+1]-t[o+1])*k-y, vz=t[o+2]+(t[d+2]-t[o+2])*k-z
      const across=Math.max(1,Math.ceil(Math.sqrt(vx*vx+vy*vy+vz*vz)/step))
      for(let b=0;b<=across;b++)visit(x+vx*b/across,y+vy*b/across,z+vz*b/across)
    }
  }
}

/** Where a mesh stands in the frame of its root. */
export function standing(mesh:T.Object3D, root:T.Object3D) {
  return new T.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld)
}

const grain=.01
const skins=new Map<string,Float32Array>()
/** The mesh's surface as points about its own origin, turned and scaled as it
 * stands: the lowest true point of every centimetre of it. Kept for the next
 * vehicle, where the same part stands somewhere else. */
export function skin(mesh:T.Mesh, m:T.Matrix4):Float32Array {
  const e=m.elements, key=mesh.geometry.uuid+[0,1,2,4,5,6,8,9,10].map(i=>e[i].toFixed(5)).join()
  let points=skins.get(key)
  if(points)return points
  const lowest=new Map<number,number>(), found:number[]=[]
  spread(triangles(mesh,m.clone().setPosition(0,0,0)),grain*1.4,(x,y,z)=>{
    const cell=((Math.floor(x/grain)+1024)*2048+Math.floor(y/grain)+1024)*2048+Math.floor(z/grain)+1024
    const at=lowest.get(cell)
    if(at===undefined){
      lowest.set(cell,found.length)
      found.push(x,y,z)
    } else if(y<found[at+1]){
      found[at]=x
      found[at+1]=y
      found[at+2]=z
    }
  })
  skins.set(key,points=new Float32Array(found))
  return points
}

/** Lines of sight that all look down -z, each from its eye to something far
 * beyond the shapes. Which of them does a shape cut? */
export class Sight {
  private readonly fans:{eye:T.Vector3, first:number, u:Float64Array, v:Float64Array, box:[number,number,number,number], cells:number[][]}[]=[]
  count=0
  add(eye:T.Vector3, targets:readonly T.Vector3[]) {
    const u=new Float64Array(targets.length), v=new Float64Array(targets.length)
    targets.forEach((p,i)=>{
      u[i]=(p.x-eye.x)/(eye.z-p.z)
      v[i]=(p.y-eye.y)/(eye.z-p.z)
    })
    const box:[number,number,number,number]=[Math.min(...u)-1e-6,Math.max(...u)+1e-6,Math.min(...v)-1e-6,Math.max(...v)+1e-6]
    const cells:number[][]=Array.from({length:side*side},()=>[])
    for(let i=0;i<u.length;i++)cells[slot(v[i],box[2],box[3])*side+slot(u[i],box[0],box[1])].push(i)
    this.fans.push({eye,first:this.count,u,v,box,cells})
    this.count+=targets.length
  }
  /** Marks every line that a triangle cuts. */
  cut(t:Float32Array, marks=new Uint8Array(this.count)) {
    for(const {eye,first,u,v,box,cells} of this.fans)for(let i=0;i<t.length;i+=9){
      const da=1/(eye.z-t[i+2]), db=1/(eye.z-t[i+5]), dc=1/(eye.z-t[i+8])
      if(!(da>0 && db>0 && dc>0))continue
      const av=(t[i+1]-eye.y)*da, bv=(t[i+4]-eye.y)*db, cv=(t[i+7]-eye.y)*dc
      const low=Math.min(av,bv,cv), high=Math.max(av,bv,cv)
      if(high<box[2] || low>box[3])continue
      const au=(t[i]-eye.x)*da, bu=(t[i+3]-eye.x)*db, cu=(t[i+6]-eye.x)*dc
      const left=Math.min(au,bu,cu), right=Math.max(au,bu,cu)
      if(right<box[0] || left>box[1])continue
      const x0=slot(left,box[0],box[1]), x1=slot(right,box[0],box[1]), y1=slot(high,box[2],box[3])
      for(let y=slot(low,box[2],box[3]);y<=y1;y++)for(let x=x0;x<=x1;x++)for(const k of cells[y*side+x]){
        if(marks[first+k])continue
        const p=u[k], q=v[k]
        const a=(bu-au)*(q-av)-(bv-av)*(p-au), b=(cu-bu)*(q-bv)-(cv-bv)*(p-bu), c=(au-cu)*(q-cv)-(av-cv)*(p-cu)
        if((a>=0 && b>=0 && c>=0) || (a<=0 && b<=0 && c<=0))marks[first+k]=1
      }
    }
    return marks
  }
}
const side=48
const slot=(x:number, from:number, to:number)=>Math.max(0,Math.min(side-1,Math.floor((x-from)/(to-from)*side)))

/** Points in space that others must keep their distance from. */
export class Cloud {
  private readonly bins=new Map<number,number[]>()
  private readonly wide:number
  private readonly close:Uint8Array
  constructor(private readonly reach:number, half=3) {
    this.wide=Math.ceil(half*2/reach)
    this.close=new Uint8Array(this.wide**3)
  }
  private cell(x:number) {return Math.floor(x/this.reach+this.wide/2)}
  private slot(i:number, j:number, k:number) {
    const n=this.wide
    return i<0 || j<0 || k<0 || i>=n || j>=n || k>=n ? -1 : (i*n+j)*n+k
  }
  add(x:number, y:number, z:number) {
    const i=this.cell(x), j=this.cell(y), k=this.cell(z), own=this.slot(i,j,k)
    if(own<0)return
    const bin=this.bins.get(own)
    if(bin){
      bin.push(x,y,z)
      return
    }
    this.bins.set(own,[x,y,z])
    this.around(i,j,k,s=>{this.close[s]=1})
  }
  private around(i:number, j:number, k:number, visit:(slot:number)=>void) {
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){
      const s=this.slot(i+a,j+b,k+c)
      if(s>=0)visit(s)
    }
  }
  near(x:number, y:number, z:number) {
    const i=this.cell(x), j=this.cell(y), k=this.cell(z), own=this.slot(i,j,k)
    if(own<0 || !this.close[own])return false
    let hit=false
    this.around(i,j,k,s=>{
      const bin=hit ? undefined : this.bins.get(s)
      if(bin)for(let n=0;n<bin.length && !hit;n+=3)hit=(bin[n]-x)**2+(bin[n+1]-y)**2+(bin[n+2]-z)**2<this.reach*this.reach
    })
    return hit
  }
}
