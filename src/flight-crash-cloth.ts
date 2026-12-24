import * as T from 'three'
import { fastNormals } from './fast-normals'

// Quilts, canopies, blankets and the ropes they hang in. A sheet is a grid
// whose form is a function of the time; a rope is a thin bar between two
// places. The patterns are drawn once, at load.

const bright=['#e6342f','#ffc22e','#2f8fe0','#46b04a','#ff7fb0','#8a56d6','#ff8a24','#fff6e0','#19a7a0','#f4efe2']
export function canvasTexture(size:number,draw:(c:CanvasRenderingContext2D,size:number)=>void) {
  if(typeof document==='undefined')return null
  const canvas=document.createElement('canvas'), c=(canvas.width=canvas.height=size,canvas.getContext('2d'))
  if(!c)return null
  draw(c,size)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=8
  return map
}
/** Eight by eight patches, no two neighbours alike, sewn with white thread. */
export const patchwork=()=>canvasTexture(1024,(c,size)=>{
  const n=8, s=size/n
  for(let j=0;j<n;j++)for(let i=0;i<n;i++) {
    const k=(i*3+j*7+(i*j)%4)%bright.length, base=bright[k], over=bright[(k+3+i%3)%bright.length], x=i*s, y=j*s, kind=(i*5+j*3)%6
    c.save();c.beginPath();c.rect(x,y,s,s);c.clip()
    c.fillStyle=base;c.fillRect(x,y,s,s)
    c.fillStyle=c.strokeStyle=over
    if(kind===0)for(let a=0;a<4;a++)for(let b=0;b<4;b++){c.beginPath();c.arc(x+(a+.5)*s/4,y+(b+.5)*s/4,s*.065,0,7);c.fill()}
    if(kind===1)for(let a=0;a<4;a++)c.fillRect(x+a*s/4,y,s/8,s)
    if(kind===2){c.globalAlpha=.55;for(let a=0;a<4;a++){c.fillRect(x+a*s/4,y,s/8,s);c.fillRect(x,y+a*s/4,s,s/8)}c.globalAlpha=1}
    if(kind===3){c.beginPath();const r=s*.23,X=x+s/2,Y=y+s*.47;c.moveTo(X,Y+r*1.25);c.bezierCurveTo(X-r*2.2,Y-r*.2,X-r*1.1,Y-r*1.7,X,Y-r*.55);c.bezierCurveTo(X+r*1.1,Y-r*1.7,X+r*2.2,Y-r*.2,X,Y+r*1.25);c.fill()}
    if(kind===4){c.fillStyle='#fff';const X=x+s/2,Y=y+s/2;for(const [a,b,r] of [[-.13,0,.13],[.02,-.07,.14],[.13,.02,.12],[0,.07,.13]]){c.beginPath();c.arc(X+a*s,Y+b*s,r*s,0,7);c.fill()}c.fillStyle='#1c2530';c.beginPath();c.ellipse(X-.25*s,Y-.02*s,s*.075,s*.10,.3,0,7);c.fill();for(const a of [-.1,.1])c.fillRect(X+a*s,Y+.15*s,s*.04,s*.13)}
    if(kind===5){c.lineWidth=s*.07;for(let a=-1;a<5;a++){c.beginPath();c.moveTo(x+a*s/4,y);c.lineTo(x+(a+2)*s/4,y+s/2);c.lineTo(x+a*s/4,y+s);c.stroke()}}
    // Each patch is a small cushion: lit in the middle, sunk along the seams.
    const g=c.createRadialGradient(x+s*.42,y+s*.38,s*.1,x+s/2,y+s/2,s*.75)
    g.addColorStop(0,'#ffffff38');g.addColorStop(.55,'#ffffff00');g.addColorStop(1,'#1a102055')
    c.fillStyle=g;c.fillRect(x,y,s,s)
    c.restore()
  }
  c.strokeStyle='#fffbe8';c.lineWidth=size*.0035;c.setLineDash([size*.012,size*.008])
  for(let i=0;i<=n;i++)for(const o of [-.006,.006]) {
    c.beginPath();c.moveTo((i/n+o)*size,0);c.lineTo((i/n+o)*size,size);c.moveTo(0,(i/n+o)*size);c.lineTo(size,(i/n+o)*size);c.stroke()
  }
})
/** Red and white, as every picnic wants it. */
export const gingham=()=>canvasTexture(256,(c,size)=>{
  c.fillStyle='#fffaf0';c.fillRect(0,0,size,size)
  c.fillStyle='#d6232ecc'
  const s=size/8
  for(let i=0;i<8;i+=2){c.fillRect(i*s,0,s,size);c.fillRect(0,i*s,size,s)}
})

export class Sheet {
  readonly mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  private readonly out=new T.Vector3()
  constructor(name:string,private readonly nu:number,private readonly nv:number,map:T.Texture|null,colour?:(u:number,v:number)=>number,tiles=1) {
    const n=(nu+1)*(nv+1), uv=new Float32Array(2*n), index:number[]=[], g=new T.BufferGeometry()
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++) {
      const k=j*(nu+1)+i
      uv[2*k]=i/nu*tiles;uv[2*k+1]=j/nv*tiles
      if(i<nu&&j<nv)index.push(k,k+nu+1,k+1,k+1,k+nu+1,k+nu+2)
    }
    g.setIndex(index)
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('normal',new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('uv',new T.BufferAttribute(uv,2))
    const material=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.86,...(map?{map}:{})})
    if(colour) {
      const c=new Float32Array(3*n), one=new T.Color()
      for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)one.setHex(colour(i/nu,j/nv)).toArray(c,3*(j*(nu+1)+i))
      g.setAttribute('color',new T.BufferAttribute(c,3))
      material.vertexColors=true
    }
    // Light falls through cloth: the shaded side is never black.
    material.emissive.set(0xffffff);material.emissiveIntensity=.09
    if(map)material.emissiveMap=map
    this.mesh=new T.Mesh(g,material)
    this.mesh.name='Crash | '+name
    this.mesh.castShadow=true
    this.mesh.frustumCulled=false
  }
  form(shape:(u:number,v:number,out:T.Vector3)=>void) {
    const {nu,nv,out}=this, p=this.mesh.geometry.attributes.position as T.BufferAttribute, a=p.array as Float32Array
    for(let j=0,k=0;j<=nv;j++)for(let i=0;i<=nu;i++,k+=3) {
      shape(i/nu*2-1,j/nv*2-1,out)
      a[k]=out.x;a[k+1]=out.y;a[k+2]=out.z
    }
    p.needsUpdate=true
    fastNormals(this.mesh.geometry)
    this.mesh.geometry.attributes.normal.needsUpdate=true
  }
}

const up=new T.Vector3(0,1,0), along=new T.Vector3(), q=new T.Quaternion(), size=new T.Vector3(), middle=new T.Vector3(), m=new T.Matrix4()
/** A handful of ropes, straps or bars, each from one place to another. */
export class Ropes {
  readonly mesh:T.InstancedMesh
  constructor(name:string,readonly count:number,colour:number) {
    this.mesh=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,6,1),new T.MeshStandardMaterial({color:colour,roughness:.8}),count)
    this.mesh.name='Crash | '+name
    this.mesh.frustumCulled=false
    this.mesh.castShadow=true
    for(let i=0;i<count;i++)this.none(i)
  }
  set(i:number,a:T.Vector3,b:T.Vector3,r=.012) {
    along.subVectors(b,a)
    const long=along.length()||1e-4
    q.setFromUnitVectors(up,along.multiplyScalar(1/long))
    this.mesh.setMatrixAt(i,m.compose(middle.addVectors(a,b).multiplyScalar(.5),q,size.set(r,long,r)))
    this.mesh.instanceMatrix.needsUpdate=true
  }
  none(i:number){this.mesh.setMatrixAt(i,m.makeScale(0,0,0));this.mesh.instanceMatrix.needsUpdate=true}
}
