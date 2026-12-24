import * as T from 'three'
import { mix, type Course } from './course'
import type { Cart } from './cart'
// Kleinur in rows along the way. The rows show the good line: up the banks,
// over the waves and through the air.
export interface Treat {s:number,d:number,h:number,taken:boolean}
const v0=new T.Vector3(), up=new T.Vector3(0,1,0), one=new T.Vector3(1,1,1), q0=new T.Quaternion(), m4=new T.Matrix4(), nothing=new T.Matrix4().makeScale(0,0,0)
const most=260
/** How large a kleina is drawn, by its way and the way of the car to the lens: nothing nearer than the car. */
export const beside=(way:number,car:number)=>Math.max(0,Math.min(1,(way-car+.4)/1.4))
export class Treats {
  readonly list:Treat[]=[]
  readonly root=new T.Group()
  private readonly twists:T.InstancedMesh
  private course!:Course
  constructor(course:Course) {
    this.root.name='Kleinur'
    const twist=new T.TorusKnotGeometry(.2,.075,64,8,2,3).scale(1,1,.72), gold=new T.MeshStandardMaterial({color:0xd08a3c,roughness:.55,emissive:0x6a3608,emissiveIntensity:.5})
    gold.name='Kleina'
    this.twists=new T.InstancedMesh(twist,gold,most);this.twists.name='Kassabill kleinur'
    this.twists.frustumCulled=false;this.twists.castShadow=true;this.root.add(this.twists)
    this.lay(course)
  }
  lay(course:Course) {
    this.course=course
    const list=this.list;list.length=0
    const row=(s:number,n:number,gap:number,d:(i:number)=>number,h:(i:number)=>number=()=>.75)=>{for(let i=0;i<n;i++)list.push({s:s+i*gap,d:d(i),h:h(i),taken:false})}
    const m=(name:string,by=0)=>course.mark(name,by), wave=(k:number,a:number,by=0)=>(i:number)=>a*Math.sin(i*k+by), g=course.flight
    row(110,6,4,i=>-2.4+i*.95);row(m('brink',2),5,4.5,()=>0,i=>1.6+2.3*Math.sin(i/4*Math.PI))
    row(m('rollers',-14),6,8.2,()=>0,()=>1.7);row(course.barn.from+4,5,3.6,i=>i%2?1.6:-1.6);row(course.turf.from+4,5,3.4,()=>0);row(course.turf.to+2,4,3.4,()=>0,i=>3.4-i*.7)
    for(const gap of course.gaps)if(gap!==g)row(gap.from+2,5,(gap.to-gap.from-2)/4,()=>0,()=>2)
    // Arcs between the hoops in the sky.
    for(let k=0,n=Math.floor((g.to-g.from-80)/46);k<n;k++)row(g.from+36+k*46,6,4.4,i=>(k%2?-1:1)*(6-(k%5)*.8)*Math.sin((i+1)/7*Math.PI)+((k%5)-2)*1.2)
    row(m('finish',-60),8,5,()=>0)
    if(course.name==='heath') {
      row(160,6,4,i=>2.6-i*.9);row(m('chute',-70),6,4,wave(.5,3));row(m('chute',40),8,4,i=>-3.6+i*.4);row(m('runout',20),6,4,()=>2.8);row(m('wash',34),6,4,i=>2.6*Math.cos(i*.7))
      row(m('shelf',20),7,4,i=>-3+i);row(m('shelf',120),7,4,i=>3-i);row(m('shelf',210),6,4,()=>-2);row(m('valley',30),8,5,wave(.6,5))
    } else {
      // Up one wall of the gully, over and up the other.
      const wall=(s:number,n:number,k:number,by=0)=>row(s,n,4,i=>7.2*Math.sin(i*k+by))
      row(m('brink',40),8,5,wave(.45,3));wall(m('chute',20),12,.42);wall(m('chute',130),12,.42,1.4);wall(m('runout',-20),13,.4)
      row(m('lip1',56),7,4,wave(.6,3));row(m('valley',30),8,5,wave(.6,4.4));row(m('brook',44),9,5,wave(.55,5))
    }
  }
  /** Everything above s is gone already. */
  skip(s:number) {for(const o of this.list)if(o.s<s)o.taken=true}
  reset() {for(const o of this.list)o.taken=false}
  at(o:Treat,out:T.Vector3) {
    const {course}=this, p=course.spot(o.s,o.d,out), g=course.gapAt(o.s)
    if(g)p.y=g===course.flight?course.glide(o.s)+.4:mix(course.middle(g.from-.5),course.middle(g.to+1),(o.s-g.from)/(g.to-g.from))+.6
    out.y=p.y+o.h
    return out
  }
  /** eye and car: whatever comes between the lens and the car shrinks away. */
  update(t:number,from:number,seen:boolean,eye?:T.Vector3,car?:T.Vector3) {
    let a=0
    const far=eye&&car?eye.distanceTo(car):0
    for(const o of this.list) {
      if(!seen||o.taken||o.s<from-12||o.s>from+190)continue
      this.at(o,v0);v0.y+=.1*Math.sin(t*3+o.s)
      const size=eye?beside(eye.distanceTo(v0),far):1
      if(size<=0)continue
      m4.compose(v0,q0.setFromAxisAngle(up,t*2.4+o.s*.3),one.setScalar(size))
      if(a<most)this.twists.setMatrixAt(a++,m4)
    }
    // At least one stays in the drawing, so nothing has to be made ready later.
    if(!a)this.twists.setMatrixAt(a++,nothing)
    this.twists.count=a
    this.twists.instanceMatrix.needsUpdate=true
  }
  /** What the cart drives through now. */
  take(cart:Cart,got:(o:Treat,at:T.Vector3)=>void) {
    for(const o of this.list) {
      if(o.taken||o.s<cart.s-1.4||o.s>cart.s+1.4||Math.abs(o.d-cart.d)>1.25)continue
      this.at(o,v0)
      if(Math.abs(v0.y-cart.y-.6)>2)continue
      o.taken=true
      got(o,v0)
    }
  }
  dispose() {const {twists}=this;twists.geometry.dispose();(twists.material as T.Material).dispose();twists.dispose()}
}
