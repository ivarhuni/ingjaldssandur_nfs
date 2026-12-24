import * as T from 'three'
import { wetted } from './fishing-wet'

// What hangs on the line: a float, and under it a worm on a small hook. And
// the pail of river water the fish go into.

const paint=(color:number,key='tackle',more:T.MeshStandardMaterialParameters={})=>wetted(new T.MeshStandardMaterial({color,roughness:.35,...more}),{key,gloss:'1.4',silver:'.05'})
const lathe=(points:readonly (readonly [number,number])[],n=20)=>new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),n)

export class Float {
  readonly root=new T.Group()
  constructor() {
    this.root.name='Float'
    const add=(g:T.BufferGeometry,m:T.Material)=>{const mesh=new T.Mesh(g,m);mesh.renderOrder=4;this.root.add(mesh)}
    const ball:[number,number][]=[]
    for(let i=0;i<=8;i++) {const a=i/8*Math.PI/2;ball.push([.062*Math.cos(a)+.0001,.07*Math.sin(a)])}
    add(lathe(ball,24),paint(0xff3320,'tackle',{emissive:0x5a0800}))
    add(lathe(ball.map(([r,y])=>[r,-y*1.35] as [number,number]).reverse(),24),paint(0xfffdf4))
    add(new T.TorusGeometry(.0625,.0055,8,28).rotateX(Math.PI/2),paint(0x12355c))
    add(new T.CylinderGeometry(.006,.008,.13,8).translate(0,.13,0),paint(0xffc21f,'tackle',{emissive:0x4a3000}))
    add(new T.SphereGeometry(.014,12,8).translate(0,.198,0),paint(0xffc21f,'tackle',{emissive:0x6a4400}))
  }
}

const rings=26, round=10
export const wormSize=1.35
export class Worm {
  readonly root=new T.Group()
  private readonly body:T.Mesh<T.BufferGeometry>
  constructor() {
    this.root.name='Worm'
    const g=new T.BufferGeometry(), index:number[]=[], colour:number[]=[], pink=new T.Color(0xc65a56), pale=new T.Color(0xe89a8c), saddle=new T.Color(0xf0a08a), c=new T.Color()
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(rings*round*3),3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('normal',new T.BufferAttribute(new Float32Array(rings*round*3),3).setUsage(T.DynamicDrawUsage))
    for(let i=0;i<rings;i++)for(let j=0;j<round;j++) {
      c.copy(i>=7&&i<=9?saddle:pink).lerp(pale,i%2?.30:0)
      colour.push(c.r,c.g,c.b)
      const a=i*round+j, b=i*round+(j+1)%round
      if(i+1<rings)index.push(a,b,a+round,b,b+round,a+round)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colour,3))
    g.setIndex(index)
    this.body=new T.Mesh(g,paint(0xffffff,'worm',{vertexColors:true}))
    this.body.frustumCulled=false
    this.body.renderOrder=4
    // The hook goes through his middle: an eye above, the bend below.
    const wire=new T.CatmullRomCurve3([[0,.030,0],[0,.008,0],[.002,-.016,0],[.010,-.026,0],[.019,-.018,0],[.019,-.006,0]].map(p=>new T.Vector3(...p)))
    const hook=new T.Mesh(new T.TubeGeometry(wire,24,.0012,6),paint(0xc8d2d8,'metal',{metalness:.9,roughness:.25}))
    hook.renderOrder=4
    this.root.add(this.body,hook)
    this.root.scale.setScalar(wormSize)
    this.update(0,0)
  }
  /** Only the hook is left. */
  bare(on:boolean) { this.body.visible=!on }
  /** The origin is where the hook holds him. */
  update(time:number,swing:number) {
    const position=this.body.geometry.attributes.position as T.BufferAttribute, normal=this.body.geometry.attributes.normal as T.BufferAttribute
    for(let i=0;i<rings;i++) {
      // His head looks up over the hook, the rest hangs down from it and winds.
      const u=i/(rings-1), k=u-.20, out=Math.abs(k), speed=2.2, tail=Math.max(0,k)
      spine[i].set(k<0?-.016*Math.sin(out*7.8):.020*Math.sin(time*speed-tail*8)*tail*1.5+.016*Math.sin(tail*9)+swing*tail*.03,k<0?.004+.055*out*(1-1.6*out):.004-.108*tail,.012*Math.cos(time*speed*.8-u*6)*tail*1.6)
    }
    for(let i=0;i<rings;i++) {
      const u=i/(rings-1), r=.0062*Math.min(1,Math.sqrt(Math.min(u*7,(1-u)*5)+.02))*(1+.05*Math.cos(i*Math.PI))*(i>=7&&i<=9?1.14:1)*(1-.2*u)
      a.subVectors(spine[Math.min(rings-1,i+1)],spine[Math.max(0,i-1)]).normalize()
      b.set(0,0,1).addScaledVector(a,-a.z).normalize()
      c.crossVectors(a,b)
      for(let j=0;j<round;j++) {
        const t=j/round*Math.PI*2, x=Math.cos(t), y=Math.sin(t), n=i*round+j, nx=b.x*x+c.x*y, ny=b.y*x+c.y*y, nz=b.z*x+c.z*y
        position.setXYZ(n,spine[i].x+nx*r,spine[i].y+ny*r,spine[i].z+nz*r)
        normal.setXYZ(n,nx,ny,nz)
      }
    }
    position.needsUpdate=normal.needsUpdate=true
  }
}
const spine=Array.from({length:rings},()=>new T.Vector3()), a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3()

/** A steel pail with river water in it. full: how high the water stands. */
const size=1.14
export const pail={size,full:.25*size,inside:.195*size} as const
export function makePail() {
  const root=new T.Group(), steel=new T.MeshStandardMaterial({color:0xaab4ba,metalness:.75,roughness:.38,side:T.DoubleSide}), water=new T.MeshStandardMaterial({color:0x1d4a4c,roughness:.06,metalness:0,transparent:true,opacity:.62})
  root.name='Pail'
  const add=(g:T.BufferGeometry,m:T.Material,shadow=true)=>{const mesh=new T.Mesh(g,m);mesh.castShadow=shadow;mesh.receiveShadow=true;root.add(mesh);return mesh}
  add(lathe([[.0001,.012],[.155,.012],[.162,0],[.166,.006],[.186,.13],[.190,.135],[.188,.145],[.208,.30],[.216,.305],[.216,.316],[.206,.316],[.203,.30],[.158,.018],[.0001,.018]],36),steel)
  const ears=new T.TorusGeometry(.016,.005,8,16)
  for(const s of [1,-1])add(ears.clone().translate(s*.212,.285,0),steel)
  // The handle lies down on the rim.
  const bow=new T.CatmullRomCurve3(Array.from({length:9},(_,i)=>{const t=i/8*Math.PI;return new T.Vector3(.214*Math.cos(t),.290-.03*Math.sin(t),.236*Math.sin(t))}))
  add(new T.TubeGeometry(bow,28,.0045,8),steel)
  const face=add(new T.CircleGeometry(.195,32).rotateX(-Math.PI/2).translate(0,.25,0),water,false)
  face.renderOrder=4
  root.scale.setScalar(pail.size)
  return root
}
