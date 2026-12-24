import * as T from 'three'
import { sealShape, sealSkin } from './creatures/seals'
import { Parts, tau } from './story-machinery-parts'

// Where the machine went down somebody comes up to see what that was. She has
// found the flying goggles and a scarf, and they suit her.

const lift=1.15, nod=-1.05, big=2.05, spine=.2
const e=new T.Euler(0,0,0,'YXZ')
export class GoggleSeal {
  readonly root=new T.Group()
  private readonly head=new T.Group()
  private readonly pose:T.InstancedBufferAttribute
  private readonly kit:T.Mesh
  constructor() {
    this.root.name='Crash | seal'
    this.root.visible=false
    const shape=sealShape(), {material,depth}=sealSkin(), mesh=new T.InstancedMesh(shape,material,1)
    this.pose=new T.InstancedBufferAttribute(new Float32Array([0,-.2,0,nod]),4).setUsage(T.DynamicDrawUsage)
    shape.setAttribute('pose',this.pose)
    mesh.setColorAt(0,new T.Color(.42,.40,.38))
    mesh.setMatrixAt(0,new T.Matrix4())
    mesh.customDepthMaterial=depth
    mesh.castShadow=true
    mesh.frustumCulled=false
    mesh.name='Crash | seal'
    const p=new Parts(), leather=0x6d3f1e, brass=0xe0a63a
    // Two round glasses with brass rims, a strap round the head.
    for(const s of [-1,1]) {
      p.add(brass,new T.TorusGeometry(.062,.017,10,24).rotateY(s*.42).translate(s*.085,0,.072))
      p.add(0x7fd4f0,new T.SphereGeometry(.058,18,10).scale(1,1,.42).rotateY(s*.42).translate(s*.085,0,.070))
      p.oval(0xffffff,[.014,.020,.006],[s*.085-.020,.026,.098])
    }
    p.bar(brass,.012,[-.03,.004,.10],[.03,.004,.10],6)
    p.pipe(leather,.022,Array.from({length:13},(_,i)=>{const an=lerp_(-2.55,2.55,i/12)+Math.PI;return [Math.sin(an)*.148,.012,Math.cos(an)*.150-.055] as [number,number,number]}),40)
    this.kit=p.finish(this.head,'Crash | goggles',new T.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.15}))
    const scarf=new Parts(), red=0xe0302a
    for(const [n,r] of [.185,.200].entries())scarf.pipe(n?0xfff3d9:red,.042,Array.from({length:17},(_,i)=>{const an=i/16*tau;return [Math.sin(an)*r,-.21-.055*n,Math.cos(an)*r-.10] as [number,number,number]}),48)
    scarf.box(red,[.10,.26,.035],[.13,-.40,.10],.012,.25);scarf.box(0xfff3d9,[.102,.05,.037],[.13,-.49,.077],.01,.25)
    scarf.finish(this.head,'Crash | scarf',new T.MeshStandardMaterial({vertexColors:true,roughness:.95}))
    // Where the head is once the neck is bent level: the same bend as in the skin.
    const u=.80-.60, v=.14, k=nod/.14, c=Math.cos(nod), s=Math.sin(nod), off=.286-spine
    this.head.position.set(0,spine+(1-c)/k+(u-v)*s+off*c,.60+s/k+(u-v)*c-off*s)
    this.head.rotation.x=-nod
    this.root.add(mesh,this.head)
    this.root.scale.setScalar(big)
  }
  /** up: 0 under the water, 1 looking about. */
  show(x:number,z:number,up:number,yaw:number,t:number) {
    const {root,pose,head}=this
    root.visible=up>0
    root.position.set(x,-.5*big*.9-1.5*(1-up)+.05*Math.sin(t*2.1),z)
    e.set(-lift-.05*Math.sin(t*1.7),yaw,.07*Math.sin(t*1.3))
    root.quaternion.setFromEuler(e)
    // The body turns, the glasses with it.
    pose.setXYZW(0,0,-.2,0,nod);pose.needsUpdate=true
    head.visible=true
  }
}
const lerp_=(a:number,b:number,k:number)=>a+(b-a)*k
