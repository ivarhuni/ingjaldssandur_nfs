import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { box, men, over, type Man } from './play'
import type { Pose } from './line'

// What lies on the meadow: three red plates and three fan boxes. A box is as low
// as a kerb with a ramp all round, so a car goes over it from any side.

type Ground=(x:number,z:number)=>number
/** The height of the plate, metres, and how far it goes down under a wheel. */
const thick=.09, sinks=.065

export class Things {
  readonly root=new T.Group()
  /** What no grass grows through. */
  readonly solid:T.Object3D[]=[]
  private readonly plates:T.Object3D[]
  private readonly down=men.map(()=>0)
  private readonly made:{dispose():void}[]=[]
  constructor(private readonly ground:Ground,private readonly at:readonly Pose[]) {
    this.root.name='Vindkarlinn · plates and fans'
    const paint=(name:string,color:number,roughness:number,metalness=0)=>{const m=new T.MeshStandardMaterial({name:'Vindkarlinn · '+name,color,roughness,metalness});this.made.push(m);return m}
    const red=paint('plate',0xc4170f,.42),rim=paint('rim',0xe9e4d8,.6),steel=paint('fan box',0xb4b7b3,.5,.25),rubber=paint('apron',0x23262a,.92),dark=paint('fan',0x14171a,.8)
    const disc=this.keep(new T.CylinderGeometry(1.42,1.5,thick,56)),edge=this.keep(new T.CylinderGeometry(1.66,1.8,thick*.7,56))
    this.plates=at.map(p=>{
      const g=new T.Group(),top=new T.Mesh(disc,red),foot=new T.Mesh(edge,rim)
      top.position.y=thick*.85;foot.position.y=thick*.25
      for(const m of [top,foot]){m.castShadow=m.receiveShadow=true;g.add(m)}
      g.position.set(p.x,ground(p.x,p.z),p.z);this.lean(g,p);this.root.add(g);this.solid.push(foot)
      return top
    })
    for(const m of men) {
      const body=new T.Mesh(this.keep(this.fan(m)),[steel,rubber]);body.receiveShadow=true;this.root.add(body);this.solid.push(body)
      const g=new T.Group(),r=Math.max(.75,box.half*m.size)*.86
      const hole=new T.Mesh(this.keep(new T.CircleGeometry(r,48).rotateX(-Math.PI/2)),dark);g.add(hole)
      for(let i=1;i<5;i++){const ring=new T.Mesh(this.keep(new T.TorusGeometry(r*i/4,.014+.002*m.size,6,48).rotateX(-Math.PI/2)),steel);ring.position.y=.012;g.add(ring)}
      g.position.set(m.x,ground(m.x,m.z)+box.high+.012,m.z);this.lean(g,m);this.root.add(g)
    }
  }
  private keep<G extends T.BufferGeometry>(g:G) {this.made.push(g);return g}
  private lean(o:T.Object3D,{x,z}:{x:number,z:number}) {
    const {ground}=this,up=new T.Vector3(ground(x-.8,z)-ground(x+.8,z),1.6,ground(x,z-.8)-ground(x,z+.8)).normalize()
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),up)
  }
  /** The box as the car feels it: a flat top and a ramp on every side. */
  private fan(m:Man) {
    const half=Math.max(.75,box.half*m.size),ramp=[1,.75,.5,.25,0].map(u=>half+u*box.rim)
    const cuts=[...ramp.map(v=>-v),-half*.5,0,half*.5,...ramp.reverse()],n=cuts.length,at:number[]=[],index:number[]=[]
    for(const z of cuts)for(const x of cuts){const X=m.x+x,Z=m.z+z,edge=Math.max(Math.abs(x),Math.abs(z))>half+box.rim-.01;at.push(X,this.ground(X,Z)+over(m,X,Z)+(edge?-.12:.004),Z)}
    // The top first, then the apron all round it.
    const top=(i:number)=>i>=ramp.length-1&&i<n-ramp.length;let inner=0
    for(const part of [true,false]){for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){if((top(i)&&top(j))!==part)continue;const p=j*n+i;index.push(p,p+n,p+1,p+1,p+n,p+n+1)}if(part)inner=index.length}
    const g=new T.BufferGeometry();g.addGroup(0,inner,0);g.addGroup(inner,index.length-inner,1);g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setIndex(index)
    return fastNormals(g)
  }
  /** pressed: it has been driven over, and stays down. */
  update(dt:number,pressed:(i:number)=>boolean) {
    this.plates.forEach((p,i)=>{const d=this.down[i]+=((pressed(i)?1:0)-this.down[i])*(1-Math.exp(-dt*14));p.position.y=thick*.85-sinks*d})
  }
  dispose() {for(const m of this.made)m.dispose()}
}
